// The game's home stays on github.io; playkaimon.com is only words on screen.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.history = { state: null, replaceState() {} };
globalThis.location = { hostname: 'brwilliams88.github.io' }; // usage counts only run in the real game (env.js)

const { APP_URL, SHORT_URL, SHORT_TEXT } = await import('../js/core/urls.js');
const { GAME_URL, classLink } = await import('../js/core/classBeta.js');
const an = await import('../js/core/analytics.js');

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['.git', 'node_modules', 'art-src', 'assets', 'fonts', 'icons', 'docs']);
function files(dir = ROOT, out = []) {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n)) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) files(p, out); else out.push(p);
  }
  return out;
}

test('the one config', () => {
  assert.equal(APP_URL, 'https://brwilliams88.github.io/kaimon-multiply/');
  assert.equal(SHORT_TEXT, 'playkaimon.com');
  assert.equal(GAME_URL, APP_URL);
  assert.equal(classLink('abc'), APP_URL + '?ref=class-abc');
});

test('no CNAME, so GitHub Pages keeps serving github.io', () => {
  const found = files().filter((p) => /(^|\/)CNAME$/i.test(p));
  assert.deepEqual(found, []);
  assert.ok(!existsSync(join(ROOT, 'CNAME')));
});

test('every hardcoded copy of the address matches APP_URL', () => {
  const host = new URL(APP_URL).host;
  for (const p of files().filter((f) => /\.(js|mjs|html|webmanifest|json|gs|md)$/.test(f) && !/CHANGELOG|releases\.json|tests\//.test(f))) {
    const s = readFileSync(p, 'utf8');
    for (const m of s.matchAll(new RegExp('https://' + host.replace(/\./g, '\\.') + '/[^/"\'\\s)<]*', 'g'))) {
      assert.ok(m[0].startsWith(APP_URL.replace(/\/$/, '')), `${p}: ${m[0]}`);
    }
  }
});

test('the game never builds a link to the short address', () => {
  const host = new URL(SHORT_URL).host.replace(/\./g, '\\.');
  const bad = new RegExp(`(href|src|url|redirect_to|start_url|scope)\\s*[=:(]\\s*['"\`]?https?://(www\\.)?${host}`, 'i');
  for (const p of files().filter((f) => /\.(js|html|webmanifest)$/.test(f) && !f.endsWith('js/core/urls.js'))) {
    assert.ok(!bad.test(readFileSync(p, 'utf8')), p);
  }
  const mf = JSON.parse(readFileSync(join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.ok(!JSON.stringify(mf).includes('playkaimon'));
});

test('the address bar loses only the tags', () => {
  const d = an.dropTags;
  assert.equal(d('?src=playkaimon&'), '');
  assert.equal(d('?src=playkaimon'), '');
  assert.equal(d('?code=X&src=playkaimon'), '?code=X');
  assert.equal(d('?src=playkaimon&code=a%20b&'), '?code=a%20b');
  assert.equal(d('?src=playkaimon&src=newsletter&ref=x'), '');
  assert.equal(d('?code=X&&tab=2'), '?code=X&tab=2');
  assert.equal(d(''), '');
});

test('?src= tags a new device, and a returning one only for this visit', () => {
  mem.clear();
  const loc = (q) => ({ href: 'https://brwilliams88.github.io/kaimon-multiply/' + q, host: 'brwilliams88.github.io', pathname: '/kaimon-multiply/' });
  assert.equal(an.readRef(loc('?src=Newsletter'), ''), 'newsletter');
  assert.equal(JSON.parse(mem.get('kaimon.ref')).ref, 'newsletter');
  // through playkaimon.com: the redirect's tag, or the link's own tag when it has one
  mem.clear();
  assert.equal(an.readRef(loc('?src=playkaimon&'), ''), 'playkaimon');
  assert.equal(JSON.parse(mem.get('kaimon.ref')).host, 'playkaimon.com');
  mem.clear();
  assert.equal(an.readRef(loc('?src=playkaimon&src=newsletter'), ''), 'newsletter');
  assert.equal(JSON.parse(mem.get('kaimon.ref')).host, 'playkaimon.com');
  // a plain ?src= link is not counted as playkaimon.com
  mem.clear();
  an.readRef(loc('?src=newsletter'), '');
  assert.equal(JSON.parse(mem.get('kaimon.ref')).host, null);
  // src wins over ref
  mem.clear();
  assert.equal(an.readRef(loc('?ref=whatsapp&src=newsletter'), ''), 'newsletter');
  // a device seen before keeps its first source
  mem.clear();
  mem.set('kaimon.analyticsId', 'aabcdefghijk');
  assert.equal(an.readRef(loc('?src=newsletter'), ''), 'newsletter');
  assert.equal(mem.get('kaimon.ref'), undefined);
  // off switch: nothing kept
  mem.clear(); mem.set('kaimon.analytics', 'off');
  an.readRef(loc('?src=newsletter'), '');
  assert.equal(mem.get('kaimon.ref'), undefined);
});
