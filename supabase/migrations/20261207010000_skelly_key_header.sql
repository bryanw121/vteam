-- The first live import through Skelly's API (#601, Dec 7 2026) was answered as an anonymous
-- caller: the Authorization header never reached Skelly from the database's http calls, so the
-- key was ignored, the window was cut to 7 days and the second city got a 429. Skelly also reads
-- the key from x-api-key, which does arrive. And the city list is /v1, not /v1/ (that 404'd).
-- Guard: supabase/tests/skelly_partner_key.test.sql checks the header and the address.

/** GET https://skellyevents.com/v1/<path> with the key: the answer as jsonb, or an exception. */
create or replace function public.skelly_v1(path text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  res extensions.http_response;
  url constant text := 'https://skellyevents.com/v1' || case when path = '' then '' else '/' || path end;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
  select * into res from extensions.http((
    'GET', url, array[extensions.http_header('x-api-key', public.skelly_api_key())], null, null
  )::extensions.http_request);
  if res.status <> 200 then
    raise exception 'skelly /v1: HTTP % from %', res.status, regexp_replace(url, '\?.*$', '');
  end if;
  return res.content::jsonb;
end;
$$;
revoke all on function public.skelly_v1(text) from public, anon, authenticated;

select public.note_migration('20261207010000_skelly_key_header.sql');
