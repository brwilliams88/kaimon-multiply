-- NOT APPLIED YET (written Dec 24, 2026). Apply on launch day, before sendNewsInvites runs with
-- the Script Property NEWS_INVITES_JOIN = yes (tools/apps-script/News.gs).
--
-- What it does: adds one function, news_add(key, address). It puts an address that Blair
-- pasted in on the news list and returns its unsubscribe token. It changes no table and no
-- other function, and nothing in the game calls it.
--   on the list already   keeps that row and returns its token
--   opted out before      (updates_optout) returns null and adds nothing
--   not an address, or the wrong key: returns null
-- It uses what the live project already has: updates_list, updates_optout, email_hash_ (all
-- made before this folder began) and secret_ok_ (20261116120000). Checked on the live project,
-- Dec 24, 2026: unsubscribe(t) and set_updates(false) both write updates_optout and delete the
-- row in updates_list, so pasting the same address again never brings back someone who left.

create or replace function public.news_add(key text, address text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare a text := lower(trim(address)); t uuid;
begin
  if not public.secret_ok_('news', key) then return null; end if;
  if a is null or length(a) > 254 or a !~ '^[^[:space:]@,;:<>()"\\]+@[^[:space:]@,;:<>()"\\]+\.[a-z]{2,}$' then return null; end if;
  if exists (select 1 from public.updates_optout o where o.email_hash = public.email_hash_(a)) then return null; end if;
  insert into public.updates_list (email) values (a) on conflict (email) do nothing;
  select u.token into t from public.updates_list u where u.email = a;
  return t;
end $$;
revoke all on function public.news_add(text, text) from public, anon, authenticated;
grant execute on function public.news_add(text, text) to anon; -- like news_recipients: useless without the key
