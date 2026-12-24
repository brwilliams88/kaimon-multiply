// A family log written by 2.0 play, and the same trainer as real older versions left it.
// upgrade.json was made once, by the released code, and is checked in:
//   node tests/fixtures/upgrade.mjs <folder with v1.2.2> <folder with v1.2.3> > tests/fixtures/upgrade.json
// Only make it again if the log below needs to change, and always with those two versions.
process.env.TZ = 'UTC';
const DAY = 86400000;
export const NOW = Date.UTC(2027, 1, 10, 18);

// What another family device sent over three weeks: both lands, a missing-number answer,
// new Kaimon with XP, a Mega, a Dividia gym win with its crystal, and prizes.
export function log() {
  const rows = []; let n = 0;
  const add = (k, d, back) => rows.push({ id: 'log-' + n, seq: ++n, profile_id: 'pKai', device: 'ipad', t: NOW - back * DAY + n * 1000, k, d });
  const DIV = ['42/6', '48/6', '6/6', '56/7', '12/2'];
  for (let back = 20; back > 0; back--) {
    for (let i = 0; i < 4; i++) add('a', { f: DIV[(back + i) % 5], ok: (back + i) % 7 ? 1 : 0, ms: 1800, via: 'pad', x: (back + i) % 7 ? 20 : 0, b: 'kaimo', s: ['slipocroc'] }, back);
    add('a', { f: '6x7', ok: 1, ms: 2100, via: 'pad', x: 20, b: 'kaimo' }, back);
    if (back % 4 === 0) add('a', { f: '6x7', ok: 1, ms: 2500, via: 'pad', x: 20, b: 'slipocroc', q: 'miss' }, back);
    add('sess', { ms: 300000, best: 5 }, back);
    if (back === 18) { add('seen', { n: 'slipocroc' }, back); add('catch', { n: 'slipocroc', s: 0, g: 0, lv: 29 }, back); add('bud', { k: 'slipocroc' }, back); }
    if (back === 15) add('catch', { n: 'octobuddy', s: 1, g: 0, lv: 9 }, back);
    if (back === 12) { add('battle', { o: 'champ', tb: 'd6', w: 1, b: 'slipocroc', x: 60, s: ['octobuddy', 'kaimo'] }, back); add('prize', { r: 'd:mega:6', g: [['i', 'megaCrystal', 1]] }, back); add('prize', { r: 'd:gym:6', g: [['i', 'snack', 1]] }, back); }
    if (back === 10) add('mega', { n: 'octobuddy', u: 1 }, back);
    if (back === 9) add('prize', { r: 'd:silver:6', g: [['i', 'lantern', 1]] }, back);
    if (back === 6) add('catch', { n: 'slipocroc', s: 0, g: 0, lv: 29, dup: 1 }, back);
  }
  return rows;
}
// The older device read this far before it got 2.0.
export const READ = 110;
export const row = () => ({ id: 'pKai', name: 'Kai', avatar: 0, settings: { starter: 'kaimo', tables: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], fastMs: 5000, divTables: ['d6', 'd7'], setAt: { divTables: 5 } }, created_at: NOW - 60 * DAY, updated_at: NOW - 30 * DAY, deleted: false });

// The family server, as far as sync.js needs it.
export function server(rows, limitTo = Infinity) {
  const reply = (x) => ({ ok: true, status: 200, text: async () => JSON.stringify(x ?? null) });
  return async (url, { method = 'GET' } = {}) => {
    const u = new URL(url), q = u.searchParams;
    if (method === 'POST') return reply(null);
    if (u.pathname.endsWith('/profiles')) return reply([row()]);
    let out = rows.filter((r) => r.seq <= limitTo);
    for (const c of q.getAll('seq')) { const v = +c.slice(c.indexOf('.') + 1); out = out.filter((r) => (c.startsWith('gt.') ? r.seq > v : r.seq <= v)); }
    if (q.get('k')) out = out.filter((r) => 'eq.' + r.k === q.get('k'));
    return reply(JSON.parse(JSON.stringify(out.slice(0, 1000))));
  };
}
export const signedIn = () => ({ email: 'x', access: 'a', refresh: 'r', exp: NOW + 9e8, family: 'f', lastSeq: 0, lastSync: 0 });

async function leftBy(dir) {
  const store = await import(dir + '/js/core/store.js'), sync = await import(dir + '/js/core/sync.js');
  globalThis.fetch = server(log(), READ);
  store.setSyncState(signedIn());
  if (await sync.syncNow() !== true) throw new Error('sync failed');
  return JSON.parse(JSON.stringify({ profile: store.profileById('pKai'), sync: store.syncState() }));
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  Date.now = () => NOW;
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  console.log(JSON.stringify({ '1.2.2': await leftBy(process.argv[2]), '1.2.3': await leftBy(process.argv[3]) }));
}
