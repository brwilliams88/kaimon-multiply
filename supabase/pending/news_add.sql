-- NOT APPLIED, and not a migration yet. Only needed if Blair wants the people he invites to
-- stay on the news list (Script Property NEWS_INVITES_JOIN = yes, tools/apps-script/News.gs).
-- Without it sendNewsInvites sends one-time notes and never touches the database.
--
-- Before applying: updates_list was made before supabase/migrations began, so check there that
-- token and joined_at have defaults and that nothing else is required. Also check how
-- ensure_updates remembers a grown-up who said "no news", and refuse those here too. Someone who
-- used Unsubscribe is deleted from the list, so this can't tell they were ever on it.
-- To apply: move this file to supabase/migrations/<timestamp>_news_add.sql and run it.

-- Puts one address on the news list and returns its unsubscribe token. An address that is
-- there already keeps its row. Returns null unless key matches the 'news' secret.
create or replace function public.news_add(key text, address text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare a text := lower(trim(address)); t uuid;
begin
  if not public.secret_ok_('news', key) then return null; end if;
  if a is null or length(a) > 254 or a !~ '^[^[:space:]@,;:<>()"]+@[^[:space:]@,;:<>()"]+\.[a-z]{2,}$' then return null; end if;
  perform pg_advisory_xact_lock(hashtext('news_add:' || a)); -- two calls at once make one row
  select u.token into t from public.updates_list u where lower(u.email) = a limit 1;
  if t is null then insert into public.updates_list (email) values (a) returning token into t; end if;
  return t;
end $$;
revoke all on function public.news_add(text, text) from public, anon, authenticated;
grant execute on function public.news_add(text, text) to anon; -- like news_recipients: useless without the key
