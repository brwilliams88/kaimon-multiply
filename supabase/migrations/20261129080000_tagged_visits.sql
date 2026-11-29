-- Tagged visits (v1.2.2). A link like playkaimon.com/?src=newsletter tags the
-- open row of that visit. For a new device the tag is its source, as before
-- (refs). A device seen before now also sends the tag, with d.back = 1, so
-- 'refs' skips those rows (it stays "where new players came from") and a new
-- 'visits' list counts returning devices that opened a tagged link.
-- Only usage_summary_ changes, edited in place so nothing else in it moves.
do $mig$
declare
  f text := pg_get_functiondef('public.usage_summary_(integer)'::regprocedure);
  a text := E'from w x where x.ref is not null group by 1, 2\n';
  a2 text := E'from w x where x.ref is not null and x.d ->> ''back'' is null group by 1, 2\n'
    || E'    union all select ''visits'', x.ref, count(distinct x.device) from w x where x.ref is not null and x.d ->> ''back'' is not null group by 1, 2\n';
  b text := $q$'os', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'devices', t.devices) order by t.devices desc, t.name), '[]'::jsonb) from (select * from top where what = 'os'$q$;
  b2 text := $q$'visits', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'devices', t.devices) order by t.devices desc, t.name), '[]'::jsonb) from (select * from top where what = 'visits' order by devices desc, name limit 10) t),
    $q$;
begin
  if position('''visits''' in f) > 0 then return; end if; -- already applied
  if position(a in f) = 0 or position(b in f) = 0 then raise exception 'usage_summary_ changed; update this migration'; end if;
  f := replace(f, a, a2);
  f := replace(f, b, b2 || b);
  execute f;
end
$mig$;
