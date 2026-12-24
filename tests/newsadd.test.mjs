// news_add (supabase/migrations/20261224230000_news_add.sql) on a real, throwaway Postgres:
// a private one on a socket in a temp folder, never the live project. Skipped where Postgres
// isn't installed. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const lib = '/usr/lib/postgresql';
const bin = existsSync(lib) ? readdirSync(lib).sort((a, b) => b - a).map((v) => join(lib, v, 'bin')).find((b) => existsSync(join(b, 'initdb'))) : null;
// Postgres won't run as root, so it runs as the postgres user there.
const isRoot = process.getuid?.() === 0, asUser = isRoot ? ['runuser', '-u', 'postgres', '--'] : [];
const can = bin && (!isRoot || spawnSync('id', ['postgres']).status === 0);
const sh = (cmd, args, input) => {
  const [c, ...a] = [...asUser, join(bin, cmd), ...args];
  const r = spawnSync(c, a, { input, encoding: 'utf8', cwd: '/' });
  if (r.status !== 0) throw new Error(`${cmd}: ${r.stderr || r.error}`);
  return r.stdout.trim();
};

test('news_add: adds once, keeps a token, and refuses opt-outs, bad addresses and wrong keys', { skip: !can && 'no Postgres here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'kaimon-pg-'));
  chmodSync(dir, 0o777);
  const data = join(dir, 'data');
  const sql = (q) => sh('psql', ['-h', dir, '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'], q);
  try {
    sh('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
    sh('pg_ctl', ['-D', data, '-w', '-l', join(dir, 'log'), '-o', `-c listen_addresses='' -k ${dir}`, 'start']);
    // The live project's own pieces, as its schema has them. email_hash_ is a stand-in.
    const KEY = 'k'.repeat(40), before = readFileSync(new URL('supabase/migrations/20261116120000_growth_usage_and_news.sql', root), 'utf8');
    const piece = (from, to) => before.slice(before.indexOf(from), before.indexOf(to));
    sql(`create role anon; create role authenticated;
      create table public.updates_list (email text primary key, token uuid not null default gen_random_uuid() unique, joined_at timestamptz not null default now());
      create table public.updates_optout (email_hash text primary key, at timestamptz);
      create function public.email_hash_(e text) returns text language sql immutable as $$ select md5(lower(trim(e))) $$;
      revoke all on public.updates_list, public.updates_optout from public;
      ${piece('create table if not exists public.app_secrets', '-- Makes a new random key')}
      ${piece('create or replace function public.secret_ok_', '-- ------------------------------------------------------------------ news list')}
      ${piece('create or replace function public.news_recipients', '-- ------------------------------------------------------------------ usage')}
      insert into public.app_secrets (name, hash) values ('news', encode(sha256(convert_to('${KEY}', 'UTF8')), 'hex'));`);
    sql(readFileSync(new URL('supabase/migrations/20261224230000_news_add.sql', root), 'utf8'));
    const add = (a, key = KEY) => sql(`set role anon; select coalesce(public.news_add('${key}', ${a === null ? 'null' : `'${a}'`})::text, 'null');`);

    const t = add('  Ann@Example.org ');
    assert.match(t, /^[0-9a-f-]{36}$/);
    assert.equal(add('ann@example.org'), t, 'the same person keeps one row and one token');
    assert.equal(sql('select count(*), min(email) from public.updates_list'), '1|ann@example.org');
    assert.equal(sql(`set role anon; select email, token from public.news_recipients('${KEY}')`), `ann@example.org|${t}`);

    sql("insert into public.updates_optout values (public.email_hash_('no@example.org'), now())");
    assert.equal(add('No@example.org'), 'null');
    for (const bad of ['', 'nope', 'a@b', 'a b@example.org', 'a@@example.org', 'a@example.org,b@example.org', 'a\\b@example.org', `${'x'.repeat(250)}@example.org`, null]) assert.equal(add(bad), 'null', String(bad));
    assert.equal(add('bob@example.org', 'x'.repeat(40)), 'null');
    assert.equal(add('bob@example.org', ''), 'null');
    assert.equal(sql('select count(*) from public.updates_list'), '1');
    assert.throws(() => sql('set role anon; select * from public.updates_list'), /permission denied/);
    assert.throws(() => sql("set role authenticated; select public.news_add('x', 'y')"), /permission denied/);
  } finally {
    try { sh('pg_ctl', ['-D', data, '-m', 'immediate', 'stop']); } catch { /* it never started */ }
    rmSync(dir, { recursive: true, force: true });
  }
});
