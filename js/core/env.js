// Is this the real game, or a private test copy?
//
// The real game lives at one address. Anywhere else (a preview site, this computer)
// is a test copy, and nothing done there may reach real players or real data:
//   usage counts     never collected or sent        (analytics.js isOn)
//   emails           no reports, invites or feedback (mailer.js, ui/feedback.js)
//   news list        never changed                  (sync.js)
//   family sync      may read, never writes         (sync.js api, syncNow, joinFamily)
// One exception, for trying two-device play (duo.js, link.js): a test copy may open rooms
// whose names start with "test:", so it never meets a real game. Messages there pass
// through and are not stored.
// A grown-up can copy the family's progress into the test copy once (copyFamilyHere
// in sync.js). From then on the copy is its own: nothing goes back.
export const LIVE_HOST = 'brwilliams88.github.io';
// A host may be written with one final dot (brwilliams88.github.io.): still the live game.
export const isPreviewHost = (host) => String(host || '').toLowerCase().replace(/\.$/, '') !== LIVE_HOST;
export const IS_PREVIEW = isPreviewHost(globalThis.location?.hostname);

// The only family server calls a test copy may make: signing in and reading.
const READS = new Set(['my_family', 'get_updates', 'is_admin', 'usage_summary']);
export function readOnlyCall(path, method = 'GET') {
  const p = String(path).split('?')[0];
  if (p.startsWith('/auth/v1/')) return true;
  if (p.startsWith('/rest/v1/rpc/')) return READS.has(p.slice('/rest/v1/rpc/'.length));
  return p.startsWith('/rest/v1/') && method === 'GET';
}

// The thin banner Home shows on a test copy ('' in the real game).
export const PREVIEW_LABEL = 'Private test copy';
export function previewBanner() {
  if (!IS_PREVIEW) return '';
  const n = dayOffset();
  return `<p class="preview-banner" role="note">${PREVIEW_LABEL}${n ? `. Test day +${n} <button type="button" data-test-today>Back to today</button>` : ''}</p>`;
}

// Test copies only: "Pretend it is tomorrow" (js/ui/testPanel.js) moves the day that
// today() in store.js gives. The device clock is not touched. The real game never reads it.
export const DAY_KEY = 'kaimon.test.dayOffset';
export function dayOffset() {
  if (!IS_PREVIEW) return 0;
  try { const n = Math.floor(Number(localStorage.getItem(DAY_KEY))); return n > 0 && n < 1000 ? n : 0; } catch { return 0; }
}
export function setDayOffset(n) {
  if (!IS_PREVIEW) return;
  try { if (n > 0) localStorage.setItem(DAY_KEY, String(n)); else localStorage.removeItem(DAY_KEY); } catch { /* private mode */ }
}
if (IS_PREVIEW) globalThis.document?.addEventListener?.('click', (e) => {
  if (e.target.closest?.('[data-test-today]')) { setDayOffset(0); globalThis.location.reload(); }
});
