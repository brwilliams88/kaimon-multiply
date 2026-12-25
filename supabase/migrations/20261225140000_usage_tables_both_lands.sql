-- APPLIED to the live project on Dec 25, 2026 (2.0 launch day).
--
-- The usage summary's "tables" list also counts Dividia tables (round keys d1 to d10).
-- Multiply tables keep their number form (7); Dividia tables come as text ("d7"), which the
-- weekly usage email already understands (usageTag_ in tools/apps-script/News.gs).
-- Only usage_summary_ changes; no table changes. It patches the live definition in place so
-- nothing else in that long function can drift.
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.usage_summary_(integer)'::regprocedure);

  a := 'select kv.key::int as tb, sum(';
  if position(a in d) = 0 then raise exception 'part 1 not found'; end if;
  d := replace(d, a, 'select kv.key as tb, sum(');

  a := $r$kv.key ~ '^([1-9]|10)$'$r$;
  if position(a in d) = 0 then raise exception 'part 2 not found'; end if;
  d := replace(d, a, $r$kv.key ~ '^d?([1-9]|10)$'$r$);

  a := $r$jsonb_agg(jsonb_build_object('table', t.tb, 'answers', t.answers) order by t.answers desc, t.tb)$r$;
  if position(a in d) = 0 then raise exception 'part 3 not found'; end if;
  b := $r$jsonb_agg(jsonb_build_object('table', case when t.tb ~ '^[0-9]+$' then to_jsonb(t.tb::int) else to_jsonb(t.tb) end, 'answers', t.answers) order by t.answers desc, (t.tb ~ '^d')::int, regexp_replace(t.tb, '[^0-9]', '', 'g')::int)$r$;
  d := replace(d, a, b);

  execute d;
end
$do$;
