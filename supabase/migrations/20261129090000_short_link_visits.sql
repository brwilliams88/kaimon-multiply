-- Visits from playkaimon.com (v1.2.2). The redirect adds ?src=playkaimon, and the
-- game sends ref_host = 'playkaimon.com' on that visit's open row (even when the
-- link had its own tag, like ?src=newsletter). usage_summary_ gains 'short':
-- new = new devices that first came through playkaimon.com, back = devices seen
-- before that opened it again, visits = open rows through it. In place, like
-- 20261129080000_tagged_visits.sql.
do $mig$
declare
  f text := pg_get_functiondef('public.usage_summary_(integer)'::regprocedure);
  b text := $q$'os', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'devices', t.devices) order by t.devices desc, t.name), '[]'::jsonb) from (select * from top where what = 'os'$q$;
  b2 text := $q$'short', jsonb_build_object(
      'new', (select count(distinct x.device) from w x where x.k = 'open' and x.ref_host = 'playkaimon.com' and x.d ->> 'back' is null),
      'back', (select count(distinct x.device) from w x where x.k = 'open' and x.ref_host = 'playkaimon.com' and x.d ->> 'back' is not null),
      'visits', (select count(*) from w x where x.k = 'open' and x.ref_host = 'playkaimon.com')),
    $q$;
begin
  if position('''short''' in f) > 0 then return; end if; -- already applied
  if position(b in f) = 0 then raise exception 'usage_summary_ changed; update this migration'; end if;
  execute replace(f, b, b2 || b);
end
$mig$;
