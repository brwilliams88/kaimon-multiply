// A tiny stage for the Times Two screens, so whole games can run in Node: just enough of a
// page (elements, selectors, events), a clock that only moves when told, and seeded luck.
// Used by the tests that pin one-device play and by the two-device games.
const VOID = new Set(['img', 'br', 'input', 'path', 'rect', 'circle', 'meta', 'hr']);

// ---------- the clock ----------
export function makeClock(start = Date.UTC(2026, 11, 24, 20)) {
  let t = 0, seq = 0;
  const q = new Map();
  const add = (fn, ms, every = 0) => { const id = ++seq; q.set(id, { id, at: t + Math.max(0, +ms || 0), fn, every }); return id; };
  const clear = (id) => { q.delete(id); };
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  return {
    now: () => t,
    date: () => start + Math.round(t),
    setTimeout: (fn, ms) => add(fn, ms), clearTimeout: clear,
    setInterval: (fn, ms) => add(fn, ms, Math.max(1, ms)), clearInterval: clear,
    settle,
    async run(ms) {
      const end = t + ms;
      await new Promise(setImmediate); // lets Node report a promise that failed
      await settle();
      for (;;) {
        let next = null;
        for (const x of q.values()) if (x.at <= end && (!next || x.at < next.at || (x.at === next.at && x.id < next.id))) next = x;
        if (!next) break;
        t = Math.max(t, next.at);
        if (next.every) next.at += next.every; else q.delete(next.id);
        next.fn(t);
        await settle();
      }
      t = end;
    },
  };
}

// ---------- the page ----------
const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

class El {
  constructor(tag, page) {
    this.tagName = tag.toUpperCase(); this.page = page; this.attrs = {}; this.kids = []; this.parentNode = null; this.on = {};
    this.dataset = {}; this.disabled = false; this.hidden = false; this.value = ''; this._html = '';
    const cls = this.cls = new Set();
    this.classList = {
      add: (...a) => a.forEach((x) => cls.add(x)), remove: (...a) => a.forEach((x) => cls.delete(x)), contains: (x) => cls.has(x),
      toggle: (x, on = !cls.has(x)) => { on ? cls.add(x) : cls.delete(x); return on; },
    };
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
    this.scrollHeight = this.clientHeight = this.offsetWidth = this.offsetHeight = this.scrollWidth = this.clientWidth = 0;
  }
  get className() { return [...this.cls].join(' '); }
  set className(v) { this.cls.clear(); words(v).forEach((x) => this.cls.add(x)); }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = v; }
  set src(v) { this.attrs.src = v; } get src() { return this.attrs.src || ''; }
  get children() { return this.kids.filter((k) => k instanceof El); }
  get parentElement() { return this.parentNode; }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children.at(-1) || null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.page.root; }
  get textContent() { return this.kids.map((k) => (k instanceof El ? k.textContent : k)).join(''); }
  set textContent(v) { this.kids.forEach((k) => { if (k instanceof El) k.parentNode = null; }); this.kids = v ? [String(v)] : []; this.page.log?.('text', this, String(v)); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this.kids.forEach((k) => { if (k instanceof El) k.parentNode = null; }); this.kids = []; this._html = String(v); this.insertAdjacentHTML('beforeend', v, true); this.page.log?.('html', this, this._html); }
  insertAdjacentHTML(where, html, quiet) { parse(String(html), this, this.page); if (!quiet) this._html += html; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = v; if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v); if (k === 'disabled') this.disabled = true; if (k === 'hidden') this.hidden = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'disabled') this.disabled = false; if (k === 'hidden') this.hidden = false; }
  hasAttribute(k) { return k in this.attrs; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  appendChild(n) { n.remove?.(); n.parentNode = this; this.kids.push(n); return n; }
  append(...a) { a.forEach((x) => this.appendChild(x)); }
  after(n) { const p = this.parentNode; n.remove?.(); n.parentNode = p; p.kids.splice(p.kids.indexOf(this) + 1, 0, n); }
  prepend(n) { n.remove?.(); n.parentNode = this; this.kids.unshift(n); }
  remove() { const p = this.parentNode; if (p) { p.kids = p.kids.filter((k) => k !== this); this.parentNode = null; } }
  replaceWith(n) { const p = this.parentNode; if (p) { n.parentNode = p; p.kids = p.kids.map((k) => (k === this ? n : k)); this.parentNode = null; } }
  cloneNode() { const n = new El(this.tagName.toLowerCase(), this.page); Object.assign(n.attrs, this.attrs); n.className = this.className; return n; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  find(all, list, out) { for (const k of this.kids) if (k instanceof El) { if (list.some((s) => fits(k, s))) { out.push(k); if (!all) return out; } k.find(all, list, out); if (!all && out.length) return out; } return out; }
  matches(sel) { return parts(sel).some((s) => fits(this, s)); }
  closest(sel) { for (let n = this; n; n = n.parentNode) if (n.matches?.(sel)) return n; return null; }
  querySelectorAll(sel) { return this.find(true, parts(sel), []); }
  querySelector(sel) { return this.find(false, parts(sel), [])[0] || null; }
  addEventListener(t, fn) { (this.on[t] || (this.on[t] = [])).push(fn); }
  removeEventListener(t, fn) { this.on[t] = (this.on[t] || []).filter((x) => x !== fn); }
  fire(type, more = {}) {
    let stop = false;
    const ev = { type, target: this, detail: 0, button: 0, preventDefault() {}, stopPropagation() { stop = true; }, ...more };
    for (let n = this; n && !stop; n = n.parentNode) for (const fn of [...(n.on[type] || [])]) fn(ev);
  }
  click() { if (!this.disabled) this.fire('click'); }
  focus() {} blur() {} select() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
  getClientRects() { return [1]; }
  animate(_, o) { return { finished: new Promise((r) => setTimeout(r, o?.duration || 0)), cancel() {} }; }
}
// 'a.b > c [d="e"]:not(.f)' as [{ comb, tag, cls, attrs, not }], last part first.
const cache = new Map(), lists = new Map();
const parts = (sel) => { let l = lists.get(sel); if (!l) lists.set(sel, l = sel.split(',').map((s) => steps(s.trim()))); return l; };
function steps(sel) {
  if (cache.has(sel)) return cache.get(sel);
  const out = [];
  let comb = ' ';
  for (const tok of sel.replace(/\s*>\s*/g, ' > ').match(/(?:\[[^\]]*\]|[^\s[])+/g) || []) {
    if (tok === '>') { comb = '>'; continue; }
    const st = { comb, tag: '', id: '', cls: [], attrs: [], not: [] };
    let s = tok.replace(/:not\(([^)]*)\)/g, (_, x) => { st.not.push(x); return ''; });
    s = s.replace(/\[([\w-]+)(?:([\^]?)=["']?([^"'\]]*)["']?)?\]/g, (_, k, op, v) => { st.attrs.push([k, op, v]); return ''; });
    s = s.replace(/\.([\w-]+)/g, (_, c) => { st.cls.push(c); return ''; }).replace(/#([\w-]+)/g, (_, c) => { st.id = c; return ''; });
    st.tag = s.replace(/:[\w-]+/g, '').replace('*', '').toUpperCase();
    out.push(st); comb = ' ';
  }
  out.reverse(); cache.set(sel, out);
  return out;
}
const one = (n, s) => (!s.tag || n.tagName === s.tag) && (!s.id || n.id === s.id) && s.cls.every((c) => n.cls.has(c)) && s.attrs.every(([k, op, v]) => n.hasAttribute(k) && (v === undefined || (op === '^' ? n.attrs[k].startsWith(v) : n.attrs[k] === v))) && !s.not.some((x) => n.matches(x));
function fits(n, st, i = 0) {
  if (!one(n, st[i])) return false;
  if (i === st.length - 1) return true;
  for (let p = n.parentNode; p; p = p.parentNode) { if (p.tagName && fits(p, st, i + 1)) return true; if (st[i].comb === '>') return false; }
  return false;
}
function parse(html, into, page) {
  let at = into;
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g)) {
    if (m[5] !== undefined) { if (m[5].trim() || at !== into) at.kids.push(unesc(m[5])); continue; }
    if (m[1]) { for (let n = at; n && n !== into; n = n.parentNode) if (n.tagName === m[1].toUpperCase()) { at = n.parentNode; break; } continue; }
    if (!m[2]) continue;
    const n = new El(m[2].toLowerCase(), page);
    for (const a of (m[3] || '').matchAll(/([\w:-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) n.setAttribute(a[1], unesc(a[2] ?? a[3] ?? a[4] ?? ''));
    n.parentNode = at; at.kids.push(n);
    if (!m[4] && !VOID.has(m[2].toLowerCase())) at = n;
  }
}

export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Puts the stage in place of the browser. Call it before importing any screen.
export function setStage({ seed = 1, clock = makeClock() } = {}) {
  const page = { log: null };
  page.root = new El('html', page);
  const body = page.root.appendChild(new El('body', page));
  const mem = {};
  const store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const g = globalThis;
  g.localStorage = store; g.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const doc = page.root;
  g.document = {
    body, documentElement: page.root, activeElement: body, visibilityState: 'visible', title: '', baseURI: 'http://localhost/',
    createElement: (t) => new El(t, page), createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ width: 0 }) }),
    querySelector: (s) => doc.querySelector(s), querySelectorAll: (s) => doc.querySelectorAll(s), getElementById: (id) => doc.querySelector('#' + id),
    addEventListener: (t, fn) => doc.addEventListener(t, fn), removeEventListener: (t, fn) => doc.removeEventListener(t, fn),
  };
  g.window = g; g.addEventListener = () => {}; g.removeEventListener = () => {}; g.scrollTo = () => {}; g.scrollY = 0;
  g.innerWidth = 390; g.innerHeight = 844; g.devicePixelRatio = 1;
  g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  g.getComputedStyle = () => ({ fontSize: '16px', paddingBottom: '0px', paddingLeft: '0px', paddingRight: '0px' });
  g.Image = class { set src(v) { this._s = v; } get src() { return this._s; } };
  g.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  g.MutationObserver = class { observe() {} disconnect() {} };
  g.CSS = { escape: (s) => s };
  g.setTimeout = clock.setTimeout; g.clearTimeout = clock.clearTimeout; g.setInterval = clock.setInterval; g.clearInterval = clock.clearInterval;
  g.requestAnimationFrame = (fn) => clock.setTimeout(() => fn(clock.now()), 16); g.cancelAnimationFrame = clock.clearTimeout;
  Object.defineProperty(g, 'performance', { value: { now: clock.now }, configurable: true, writable: true });
  // new Date() must follow the test's clock too, or these games change with the real day.
  const Real = globalThis.Date.Real || globalThis.Date;
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(clock.date()); } static now() { return clock.date(); } };
  globalThis.Date.Real = Real;
  Math.random = seeded(seed);
  page.newApp = () => { body.querySelector('#app')?.remove(); const a = new El('main', page); a.id = 'app'; body.appendChild(a); return a; };
  return (globalThis.kaimonStage = { page, body, clock, mem });
}
