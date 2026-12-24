// What saving with a grown-up's email is called, in one place. Change it here and every
// screen follows, and the help pages too (fillNames). Three copies can't import this file:
// SAVE_NAME in tools/apps-script/Code.gs (used by News.gs), the words between the
// data-savename tags in the help pages (what shows without scripts) and the sign-in email
// (run tools/apps-script/signin-template.mjs). tests/familysave.test.mjs lists any that drift.
export const SAVE_NAME = 'Family Save';

// What it is, said right by the name wherever it is new to someone (data-saveline in the pages).
export const SAVE_LINE = 'A cloud backup of your progress';
export const SAVE_BTN = 'Back up with your email';
export const SIGN_IN_LINE = 'Already backed up? Restore with your email';

// privacy.html, install.html, classroom.html and unsubscribe.html
export function fillNames(doc) {
  doc.querySelectorAll('[data-savename]').forEach((el) => { el.textContent = SAVE_NAME; });
  doc.querySelectorAll('[data-saveline]').forEach((el) => { el.textContent = SAVE_LINE; });
  doc.querySelectorAll('[data-signin]').forEach((el) => { el.textContent = SIGN_IN_LINE; });
}
