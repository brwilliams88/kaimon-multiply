// The bits around the game: the update bar waits for the round to end, and Home's Offline
// chip fits on a phone. Reward lines and the help pages, too. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('css/app.css'), app = read('js/app.js');

test('the update bar is out of sight on every screen that counts as busy, and wherever there is a keypad', () => {
  const rule = css.match(/body:is\(([^{]*)\) \.update-bar \{ display: none; \}/)[1];
  const hidden = [...rule.matchAll(/data-screen="(\w+)"/g)].map((m) => m[1]);
  const busy = app.match(/isBusy: \(\) => inRoom\(\) \|\| \[([^\]]*)\]/)[1].match(/\w+/g);
  for (const s of [...busy, 'coopDuo']) assert.ok(hidden.includes(s), s);
  for (const s of ['home', 'kaidex', 'trainer', 'grownups', 'welcome', 'isle', 'nozomi']) assert.ok(!hidden.includes(s), s);
  const screens = app.slice(app.indexOf('const SCREENS = {'), app.indexOf('};', app.indexOf('const SCREENS = {')));
  for (const s of hidden) assert.match(screens, new RegExp(`\\b${s}\\b`), s);
  assert.match(css, /^body:has\(\.key\) \.update-bar \{ display: none; \}$/m, 'its own rule, for a pad in a sheet');
});
test('on a phone the Offline chip is a whole icon that still has its label', () => {
  assert.match(css, /@media \(max-width: 480px\) \{ \.topbar \.offline-chip \{[^}]*width: 44px;[^}]*\} \.topbar \.offline-chip \.oc-short \{ display: none; \} \}/);
  assert.match(css, /@media \(max-width: 899px\) \{ \.topbar \.offline-chip \{ flex: none; \} \}/);
  assert.match(read('js/ui/offline.js'), /data-offline-chip aria-label="\$\{offlineLine\(p\)\}"/);
});

test('a reward line keeps its drawn ÷ in the sentence, and nothing says beta any more', () => {
  const css = read('css/systems.css');
  assert.match(css, /\.rw-pop li > span \{ display: flex; flex-direction: column;/);
  assert.doesNotMatch(css, /\.rw-pop li span \{/, 'it would stack the sign on its own line');
  for (const f of ['classroom.html', 'privacy.html', 'install.html', 'my-kaimon.html', 'unsubscribe.html', 'reports.html']) assert.doesNotMatch(read(f).replace(/classBeta/g, ''), /\bbeta\b/i, f);
});

test('the class page is true about two-device play, and a class link says Welcome, not Beta', () => {
  const page = read('classroom.html');
  assert.doesNotMatch(page, /contact each other|send anything to each other/);
  assert.equal(page.match(/only with a code one of them shares/g).length, 3); // the short version, privacy, the letter
  assert.match(read('js/ui/onboarding.js'), /class="beta-note" role="note"><span class="beta-tag">Welcome<[^`]*data-betafb>Send feedback</);
  assert.doesNotMatch(read('js/ui/onboarding.js'), /first to try|>Beta</);
});
