begin;
select plan(3);

do $$
declare
  v_user uuid := tests.create_user('adfree_user');
  v_cost int := (public.ad_free_offer()->>'cost')::int;
  v_days int := (public.ad_free_offer()->>'days')::int;
  v_short jsonb;
  v_first jsonb;
  v_second jsonb;
begin
  -- One point short of the offer: refused, nothing debited.
  insert into public.point_events (user_id, amount, reason) values (v_user, v_cost - 1, 'pgtap_seed_short');
  perform tests.as_user(v_user);
  v_short := public.redeem_ad_free();
  reset role;

  -- Enough for two redeems: the second extends from the first expiry.
  insert into public.point_events (user_id, amount, reason) values (v_user, v_cost + 1, 'pgtap_seed_top_up');
  perform tests.as_user(v_user);
  v_first := public.redeem_ad_free();
  v_second := public.redeem_ad_free();
  reset role;

  perform set_config('test.short_ok', coalesce(v_short->>'ok', ''), true);
  perform set_config('test.first_days',
    round(extract(epoch from ((v_first->>'ad_free_until')::timestamptz - now())) / 86400)::text, true);
  perform set_config('test.diff_days',
    round(extract(epoch from ((v_second->>'ad_free_until')::timestamptz - (v_first->>'ad_free_until')::timestamptz)) / 86400)::text, true);
  perform set_config('test.offer_days', v_days::text, true);
end;
$$;

select is(current_setting('test.short_ok'), 'false', 'redeem_ad_free refuses one point short of the cost');
select is(current_setting('test.first_days'), current_setting('test.offer_days'), 'first redeem grants the offer''s days');
select is(current_setting('test.diff_days'), current_setting('test.offer_days'), 'second redeem extends from the first expiry');

select * from finish();
rollback;
