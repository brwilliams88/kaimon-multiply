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
export const isPreviewHost = (host) => String(host || '').toLowerCase() !== LIVE_HOST;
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
export const previewBanner = () => (IS_PREVIEW ? `<p class="preview-banner" role="note">${PREVIEW_LABEL}</p>` : '');
