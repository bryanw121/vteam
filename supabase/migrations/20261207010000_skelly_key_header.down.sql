-- Back to the Authorization header (20261207000000_skelly_partner_key.sql).
/** GET https://skellyevents.com/v1/<path> with the key: the answer as jsonb, or an exception. */
create or replace function public.skelly_v1(path text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  res extensions.http_response;
  url constant text := 'https://skellyevents.com/v1/' || path;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
  select * into res from extensions.http((
    'GET', url, array[extensions.http_header('authorization', 'Bearer ' || public.skelly_api_key())], null, null
  )::extensions.http_request);
  if res.status <> 200 then
    raise exception 'skelly /v1: HTTP % from %', res.status, regexp_replace(url, '\?.*$', '');
  end if;
  return res.content::jsonb;
end;
$$;
revoke all on function public.skelly_v1(text) from public, anon, authenticated;

select public.unnote_migration('20261207010000_skelly_key_header.sql');
