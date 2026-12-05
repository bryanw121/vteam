-- Puts back the client-side award path (and its hole) that 20261204170000 replaced.
revoke update (display_order, display_tier) on public.user_badges from authenticated;
grant insert, update, delete, truncate, references, trigger on public.user_badges to anon, authenticated;

drop function if exists public.award_my_badges();
drop function if exists public.award_badges_for(uuid, boolean);
drop function if exists public.badge_stats(uuid);
drop function if exists public.badge_tiers();

select public.unnote_migration('20261204170000_badges_on_server.sql');
