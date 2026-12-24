// Pages with no game on them (privacy, install, classroom): take the link tags
// (?src=, ?ref=) off the address bar so the page isn't copied or bookmarked with
// them. The game itself does this in analytics.js, which also counts the visit.
// It also writes the name of saving with an email (names.js) where the page says it.
import { dropTags } from './urls.js';
import { fillNames } from './names.js';

fillNames(document);

try {
  const s = dropTags(location.search);
  if (s !== location.search) history.replaceState(history.state, '', location.pathname + s + location.hash);
} catch { /* never block the page */ }
