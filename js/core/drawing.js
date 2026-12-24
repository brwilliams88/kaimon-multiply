// "Send your Kaimon": the rules for a kid's drawing that a grown-up sends in.
// The form and the sending are in ui/sendKaimon.js. A drawing goes to the maker by email
// and nowhere else: no table, no family log, no usage counts.
import { TYPES } from '../data/creatures.js';
import { cleanEmail, validEmail } from './mailer.js';

export const YES_TEXT = 'I am this child’s grown-up. It is OK to use this drawing and first name in Kaimon.';
export const HONEST_TEXT = 'We read every one. Some drawings may join the game.';
export const PER_DAY = 3;        // drawings one device can send in a day (Code.gs has the same number)
export const NAME_MAX = 20, KID_MAX = 20, LINE_MAX = 120;
// The mailer takes at most 400,000 characters in one message, so the picture stays well under.
export const PIC = { side: 1280, goal: 280000, max: 300000, tries: 8 };
// Types a kid can pick. Legendary, Papa and Mythic belong to the story.
export const DRAW_TYPES = Object.keys(TYPES).filter((k) => !['legend', 'papa', 'mythic'].includes(k));

const plain = (x, n) => String(x || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
// First name only: "maxwell smith" and "maxwell.s@example.com" both become "Maxwell".
export function firstName(x) {
  const w = (String(x || '').normalize('NFC').match(/\p{L}[\p{L}\p{M}'’-]*/u) || [''])[0].slice(0, KID_MAX).replace(/['’-]+$/, '');
  return w.charAt(0).toUpperCase() + w.slice(1);
}

export const cleanDrawing = (f = {}) => ({
  pic: /^[A-Za-z0-9+/]+=*$/.test(f.pic || '') && f.pic.length < PIC.max ? f.pic : '',
  name: plain(f.name, NAME_MAX),
  n: Number.isInteger(+f.n) && +f.n >= 1 && +f.n <= 10 ? +f.n : 0,
  op: ['mul', 'div'].includes(f.op) ? f.op : '',
  type: DRAW_TYPES.includes(f.type) ? f.type : '',
  kid: firstName(f.kid),
  email: validEmail(cleanEmail(f.email)) ? cleanEmail(f.email) : '',
  line: plain(f.line, LINE_MAX),
  yes: f.yes === true,
});

// What still has to be filled in, top to bottom: [[field, words], ...]. Empty means ready to send.
export function missing(f) {
  const d = cleanDrawing(f);
  return [
    [!d.pic, 'pic', 'Add a picture of the drawing first.'],
    [!d.name, 'name', 'Your Kaimon needs a name.'],
    [!d.n, 'n', 'Pick the number it loves.'],
    [!d.op, 'op', 'Does it multiply or divide? Pick one.'],
    [!d.type, 'type', 'Pick its type.'],
    [!d.kid, 'kid', 'Add the first name of the kid who drew it.'],
    [!d.email, 'email', String(f?.email || '').trim() ? 'That email doesn’t look right.' : 'Add a grown-up’s email, so we can write back.'],
    [!d.yes, 'yes', 'A grown-up needs to check the box to say yes.'],
  ].filter(([bad]) => bad).map(([, field, words]) => [field, words]);
}

// The email's words. A mailer from before drawings shows these as a plain "Feedback" note
// with the picture attached, so nothing is lost if the new one is not live yet.
export const drawingText = (d) => ['A kid’s own Kaimon, sent in by a grown-up.', '',
  `Name: ${d.name}`, `Loves the number: ${d.n}, and it ${d.op === 'div' ? 'divides' : 'multiplies'}`, `Type: ${TYPES[d.type].name}`,
  ...(d.line ? [`What it does: ${d.line}`] : []), `Drawn by: ${d.kid}`, `Grown-up’s email: ${d.email}`, '', `The grown-up checked: "${YES_TEXT}"`].join('\n');

// One message for the mailer, or null when something is missing (above all, the yes).
export function drawingMail(f, { device, version = '', os = '' } = {}) {
  if (missing(f).length) return null;
  const d = cleanDrawing(f);
  return { type: 'feedback', kind: 'drawing', stars: 0, text: drawingText(d), name: d.kid, from: d.email, version, where: 'drawing', os, device, shot: d.pic,
    drawing: { name: d.name, n: d.n, op: d.op, type: d.type, line: d.line, yes: true }, v: 1 };
}
