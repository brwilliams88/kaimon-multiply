// The game's web addresses, in one place.
//
// APP_URL is the game's real, permanent home. Every link the game makes (share
// links, class links, QR codes, sign-in redirects) is built from it, so installed
// home-screen apps, saved progress and sign-ins never move.
//
// SHORT_URL is the easy address for people to read or type. It is a redirect run
// outside this repo (Cloudflare): playkaimon.com/<path>?<query> goes to
// APP_URL<path>?<query>. Use it only as words on screen, never as a link the
// game builds, so nothing breaks if the domain ever lapses.
//
// To move the game's home later, change APP_URL here, then the copies that can't
// import this file: the canonical and og: tags in index.html, install.html,
// privacy.html and classroom.html, README.md, supabase/templates/, and APP_URL /
// NEWS_APP in tools/apps-script/. tests/urls.test.mjs lists any that drift.
export const APP_URL = 'https://brwilliams88.github.io/kaimon-multiply/';
export const SHORT_URL = 'https://playkaimon.com';

// The redirect adds ?src=playkaimon to every visit, ahead of any tag in the link
// itself (playkaimon.com/?src=newsletter arrives as ?src=playkaimon&src=newsletter).
// Analytics keeps the more specific tag, or this one when there is no other.
export const SHORT_TAG = 'playkaimon';

// The short address as words: "playkaimon.com".
export const SHORT_TEXT = SHORT_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');

// The query without src= and ref= pairs, every other pair exactly as it was, and
// no leftover "?" or "&" ('?src=playkaimon&' -> '', '?code=X&src=a' -> '?code=X').
export function dropTags(search) {
  const keep = String(search || '').replace(/^\?/, '').split('&').filter((pair) => {
    if (!pair) return false;
    let k = pair.split('=')[0];
    try { k = decodeURIComponent(k.replace(/\+/g, ' ')); } catch { /* keep as typed */ }
    return k !== 'src' && k !== 'ref';
  });
  return keep.length ? '?' + keep.join('&') : '';
}
