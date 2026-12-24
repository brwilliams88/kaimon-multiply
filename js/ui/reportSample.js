// A small sample of the weekly report for the Save panel, so a parent sees what the email is
// worth. Made from the report's own pieces and made-up numbers for a made-up kid.
import { briefWords } from '../core/report.js';
import { landsHTML, strongerHTML, nextHTML } from './reportPanel.js';

const SAMPLE = {
  lands: [{ land: 'mul', cards: 124, minutes: 41, accuracy: 93, prev: 88 }, { land: 'div', cards: 60, minutes: 20, accuracy: 78, prev: null }],
  up: { n: 5, tables: [{ t: 7, n: 3 }, { t: 'd2', n: 2 }], facts: [] }, heart: [], cheer: null,
  twin: { f: '42/7', knows: '6x7', more: 0 }, tricky: [], tip: { k: 'keep' }, trend: [],
};
export function sampleHTML() {
  const w = briefWords(SAMPLE);
  return `<figure class="sv-sample"><figcaption>Sample report</figcaption><div class="sv-paper"><p class="sv-paper-h">Ada’s week</p>${landsHTML(w)}${strongerHTML(w)}${nextHTML(w, true)}</div></figure>`;
}
