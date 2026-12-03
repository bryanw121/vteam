#!/usr/bin/env bash
# Export to Google Cloud (Dec 2 2026), run by .github/workflows/export-google.yml.
#
#   nightly  usage history into BigQuery (project vteam-data, dataset vteam): yesterday's events
#            without account or device ids, and the hourly and daily summaries. Each run replaces
#            its partitions, so a rerun or a catch-up never doubles rows. A table that doesn't
#            exist yet is created and filled with everything live still has.
#   weekly   pg_dump of the public schema into gs://vteam-data-backups/weekly/ (deleted after
#            35 days by the bucket's lifecycle rule).
#
# Needs EXPORT_DB_URL (export_reader, read-only) and gcloud/bq signed in as vteam-export.
# Ends with note_export_run(kind), which health_problems() watches.
set -euo pipefail

KIND="${1:-nightly}"
: "${EXPORT_DB_URL:?EXPORT_DB_URL is not set}"
PROJECT="${GCP_PROJECT:-vteam-data}"
DATASET="${BQ_DATASET:-vteam}"
BUCKET="${BACKUP_BUCKET:-vteam-data-backups}"
DAY="${EXPORT_DAY:-$(date -u -d yesterday +%F)}"   # the UTC day to export
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

psql_q() { PGOPTIONS='-c timezone=UTC' psql "$EXPORT_DB_URL" -v ON_ERROR_STOP=1 -qAt "$@"; }
TS="'YYYY-MM-DD HH24:MI:SS.US'"

# table | schema | partition field:type | select for one partition (\$FROM, \$TO) | select for everything
TABLES=(
  "app_events|created_at:TIMESTAMP,name:STRING,platform:STRING,app_version:STRING,props:STRING|created_at:DAY|select to_char(created_at, $TS), name, platform, app_version, props::text from public.app_events"
  "app_events_hourly|hour:TIMESTAMP,name:STRING,platform:STRING,events:INT64,people:INT64|hour:DAY|select to_char(hour, $TS), name, platform, events, people from public.app_events_hourly"
  "app_online_hourly|hour:TIMESTAMP,peak:INT64,avg_online:NUMERIC,samples:INT64|hour:DAY|select to_char(hour, $TS), peak, avg_online, samples from public.app_online_hourly"
  "app_events_daily|day:DATE,name:STRING,platform:STRING,events:INT64,people:INT64|day:MONTH|select day, name, platform, events, people from public.app_events_daily"
  "app_online_daily|day:DATE,peak:INT64,peak_at:TIMESTAMP,avg_online:NUMERIC,samples:INT64|day:MONTH|select day, peak, to_char(peak_at, $TS), avg_online, samples from public.app_online_daily"
)

nightly() {
  local summary=()
  for row in "${TABLES[@]}"; do
    IFS='|' read -r table schema part sql <<<"$row"
    local field="${part%%:*}" unit="${part##*:}" dest="$PROJECT:$DATASET.$table" where decorator
    if [ "$unit" = MONTH ]; then
      # The whole month so far: a month partition is replaced as one.
      where="$field >= date_trunc('month', date '$DAY') and $field < date_trunc('month', date '$DAY') + interval '1 month'"
      decorator="\$$(date -u -d "$DAY" +%Y%m)"
    else
      where="$field >= date '$DAY' and $field < date '$DAY' + 1"
      decorator="\$$(date -u -d "$DAY" +%Y%m%d)"
    fi
    local replace=--replace target="$dest$decorator"
    if ! bq --project_id="$PROJECT" show "$dest" >/dev/null 2>&1; then
      bq --project_id="$PROJECT" mk --table --time_partitioning_field="$field" --time_partitioning_type="$unit" \
        --description="vteam $table (scripts/export-google.sh)" "$dest" "$schema" >/dev/null
      where="true"; replace=""; target="$dest"   # first run: everything live has
    fi
    psql_q -c "\\copy ($sql where $where) to '$WORK/$table.csv' with (format csv)"
    local n; n=$(wc -l <"$WORK/$table.csv")
    if [ "$n" -gt 0 ]; then
      bq --project_id="$PROJECT" load $replace --source_format=CSV --allow_quoted_newlines \
        "$target" "$WORK/$table.csv" "$schema" >/dev/null
    fi
    summary+=("$table $n")
    echo "| $table | $n |" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
  done
  psql_q -c "select public.note_export_run('nightly', '$DAY: ${summary[*]}')"
}

weekly() {
  local name; name="weekly/$(date -u +%Y-%m-%dT%H%MZ).dump"
  pg_dump "$EXPORT_DB_URL" --schema=public --format=custom --no-owner --no-privileges --file="$WORK/vteam.dump"
  local size; size=$(du -h "$WORK/vteam.dump" | cut -f1)
  # Upload with the JSON API, which needs only create: `gcloud storage cp` first reads the
  # destination object, and the export account may not read backups (Dec 2 2026, first run).
  # ifGenerationMatch=0: never replace an existing backup.
  curl -fsS -X POST --data-binary @"$WORK/vteam.dump" \
    -H "Authorization: Bearer $(gcloud auth print-access-token)" \
    -H "Content-Type: application/octet-stream" \
    "https://storage.googleapis.com/upload/storage/v1/b/$BUCKET/o?uploadType=media&ifGenerationMatch=0&name=$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$name")" >/dev/null
  echo "Backup gs://$BUCKET/$name ($size)" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
  psql_q -c "select public.note_export_run('weekly', '$name $size')"
}

case "$KIND" in
  nightly) echo "| Table ($DAY UTC) | Rows |" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"; echo "| --- | --- |" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"; nightly ;;
  weekly) weekly ;;
  *) echo "usage: export-google.sh nightly|weekly" >&2; exit 2 ;;
esac
