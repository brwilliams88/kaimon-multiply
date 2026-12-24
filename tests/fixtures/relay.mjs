// Rooms in memory for two-device tests. Every message is turned to text and back, as on the wire.
export function relay() {
  const rooms = new Map();
  const R = { sent: [], lose: () => false, down: new Set() };
  R.open = ({ room, me, onMsg, onState, onPeers }) => {
    const all = rooms.get(room) || rooms.set(room, new Set()).get(room);
    const x = { me, onMsg, up: false, dead: false };
    const seen = () => { const ids = [...all].filter((y) => y.up).map((y) => y.me); for (const y of all) if (y.up) y.onPeers(ids.filter((i) => i !== y.me)); };
    x.onPeers = onPeers;
    x.go = (up) => { if (x.dead || x.up === up) return; x.up = up; onState(up ? 'on' : 'retry'); seen(); if (up) while (x.wait.length) x.put(x.wait.shift()); };
    x.wait = [];
    x.put = (m) => { const s = JSON.stringify(m); R.sent.push([room, m.t, s.length, m]); if (R.lose(m)) return; for (const y of [...all]) if (y !== x) setTimeout(() => { if (y.up && !y.dead) y.onMsg(JSON.parse(s)); }, 40); };
    all.add(x);
    setTimeout(() => x.go(true), 30);
    x.link = { send: (m) => (x.up ? x.put(m) : x.wait.push(m)), kick() { x.go(true); }, close() { x.dead = true; x.up = false; all.delete(x); seen(); } };
    (R.ends || (R.ends = [])).push(x);
    return x.link;
  };
  R.end = (id) => R.ends.findLast((e) => e.me === id);
  return R;
}
