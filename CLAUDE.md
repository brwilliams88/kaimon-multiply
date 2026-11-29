# Kaimon Multiply: project brief

Times tables flashcard game for Kai (8, Blair's son), shared with his friends. Installed as a PWA on iPad, iPhones and a Chromebook. Hosted on GitHub Pages from this public repo (brwilliams88/kaimon-multiply).

## Product rules
- The point is multiplication practice. About 90% of time should be answering cards. Every reward comes from answering. Battles exist only as flashcard battles (every move is an answer). No trading, maps or leaderboards.
- Original creatures only. Never use Pokémon names, designs, the Poké Ball look, or the word Pokémon anywhere in the app, repo or share text.
- Kaimon "core" (creatures, balls, Kaidex, trainers) is reusable for future games (Kaimon Divide). Subject logic lives in `js/core/facts.js`.
- Kai is the hero trainer. Kai's mythic line always holds the highest Kaidex numbers: #059 Kairo (id stays `mythic`), seen in cameos all game and caught last, after beating Boss Papa; and #060 Kairos, its future form (id `kairos`), hidden in the Kaidex (an ordinary empty sleeve) until spotted. Kairos cameos can start 6 months after a trainer starts, and Kairo evolves into it on its own a year after it is caught.
- Starters: Kaizo (flagship, Dragon; id stays `kaimo`; renamed from Kaimo on Nov 15, 2026 because it was too close to Kaimon; line: Kaizo, Kaizen, Kaizenith), Kaiko (Fire), Kipbun (Grass). Villains: Boss Papa (trench coat, black flat-brim trucker hat with red P) and Team Papa (white jackets, red P, train at Papa's Gym: squats, deadlifts, snatches, kettlebell swings, never tire flips), with Papazilla as his Kaimon. They always tell kid-friendly dad jokes (js/data/dadjokes.js).
- Each times table has a Gym Leader who gives a badge (Little Leader Nozomi runs the 1s). Papa's Gym is the final gym (and a CrossFit gym) where Boss Papa battles; the Hundred Tower is where legendaries live. Kai's teacher appears as Teacher K (never her full name; Blair approved using K on Nov 15, 2026). She is the mentor: she gives the buddy, teaches the tricks on wrong answers, introduces How to play, gives the Good Work Stamp and runs a weekly Pop Quiz battle built from each trainer's trickiest facts.
- Player trainers: Kai is the default look. The trainer creator offers 14 more anime trainers (assets/trainers/p01 to p14, diverse on purpose) whose key-green jackets the browser repaints in 9 colors (js/ui/avatars.js). Kai keeps his red jacket.
- Kaidex data is keyed by species id, never by number.
- The grown-ups area is behind a parent PIN. The Good Work Stamp lives there.
- Long-term play: fact levels need correct, fast answers on separate days (Bronze 2, Silver 5, Gold 10, Star 20).
- Friends play as local guests. Family sync uses Supabase project `kaimon` (qabevoqmalqjvesqzuse) with RLS. Since Nov 15, 2026 any grown-up's email can start its own family from Grown-ups (rpc ensure_family; table family_members maps email to family); the welcome screen and PIN reset only accept emails that already have a family. Each family sees only its own rows; guest progress never leaves the device. Exception (decided Nov 19, 2026): a Times Two friend (first name, picked look, fact levels, catches, friendship) is saved with the host trainer and syncs with the host's family only; never in usage analytics. News emails (decided Nov 15, 2026): the grown-up who starts family sync is on the news list by default via a visible pre-checked box they can uncheck; off switch in Grown-ups; every news email has an unsubscribe button (unsubscribe.html?t=<token>, deletes the row). Table updates_list. Emails typed in by someone else (report recipients) are never added. Usage analytics (decided Nov 14, 2026): a random device ID, trainer names, device/browser, rough location (IP looked up, not stored) and play events may be sent to Supabase for Blair's dashboard; no real names, emails or photos; Grown-ups shows what's collected and has an off switch. Progress changes are events (js/core/actions.js) synced as an append-only log (js/core/sync.js).
- Times Two (co-op on one device, js/core/coop.js, js/ui/coop*.js): Catch Party and Gym Rush. Public since 1.2.0 (Nov 22, 2026): shows on Home after a trainer's first game, with a one-time launch splash and Teacher K intro.
- Web address (decided Nov 28, 2026): playkaimon.com is an easy front door, a Cloudflare 302 to the github.io address that keeps the path and query (set up and tested by Blair; don't touch Cloudflare). github.io stays the game's real, permanent home: no custom domain in Pages, no CNAME, no changes to the manifest, service worker scope or Supabase URLs for it. Every link the game builds uses APP_URL (js/core/urls.js); playkaimon.com (SHORT_TEXT) is only words on screen. Link tags: ?src=<tag> or ?ref=<tag> (src wins); a returning device's tagged visit shows as Tagged visits in the dashboard. Moving the home to playkaimon.com is an optional roadmap item that needs a migration plan.
- Running cost must stay $0. Image generation happens offline at build time only.

## Art direction (locked)
- Friendly anime: soft rounded vinyl-toy shapes, anime cel shading (one hard shadow tone plus a glossy highlight), big sparkly anime eyes, heroic not scary. Clean navy line art. Trainers in the same anime style, made from family photos. Never copy an existing franchise character.
- UI polish bar is high: crisp typography, a deliberate palette, consistent spacing, real motion design. Every screen should look professionally designed.

## Style
- Chunky sticker look: navy ink outlines (#14213D), press-down buttons, Fredoka font (self-hosted), sky field (#CFE8FF). Type colors per region in `js/data/creatures.js`. Type names: Dragon, Grass, Water, Fire, Flying, Electric, Rock, Ice, Steel, Shadow, Cosmic (keys stay leaf/spark/stone/frost/metal/wind).
- Writing: plain, short, kid-readable. No em dashes.

## Versioning
- `1.0.0` = public launch. `0.MINOR.0` = a roadmap phase milestone (v0.4 art direction, v0.5 art production, v0.6 polish and share).
- `0.x.PATCH` = every shipped change a player or parent could notice, even a one-line text change. Ship each request as its own patch when practical instead of batching.
- Every release: bump `VERSION`, add entries to `js/data/changelog.js` and `CHANGELOG.md`, run gen-sw, commit, push, publish a GitHub release tagged `vX.Y.Z`, add a line to the roadmap doc's progress tracker log, and refresh the Kaimon Multiply build stats dashboard (Claude artifact).

## Workflow
- Bump `VERSION` and add an entry in `js/data/changelog.js` and `CHANGELOG.md` for every release.
- Run `node tools/gen-sw.mjs` before committing so offline caching picks up changes.
- Tag releases `vX.Y.Z`: GitHub does this itself. After each push to main, `.github/workflows/release.yml` tags the commit and publishes the release from the version in `js/data/changelog.js` and its notes in `CHANGELOG.md` (older missing ones come from `tools/releases.json`). Check the Actions tab if a release is missing. Test at iPhone (390x844), iPad portrait (820x1180) and landscape (1180x820).
- Art: originals live on Blair's Mac in ~/kaimon-art/final (never in the repo). Web copies are WebP in `assets/`: `kaimon/NNN.webp` (shiny/ and mega/ beside it), `trainers/<id>/{base,talking,won,lost,face}.webp`, `balls/<kind>-{closed,open}.webp`, `badges/N.webp`, `items/`, `types/`, `fx/`, `ui/`, `scenes/` (region number, `papa`, `tower`, `training`; `thumb/` copies; `gyms/N` outside each gym, `gyms/inside/N` its battle hall), `title/`, `brand/`. File names are only built in `js/core/assets.js` and `js/core/art.js`.
- Ball tiers get cooler as they get stronger: Capture blue, Super emerald and white, Mega gold, Legend prismatic diamond. Never red-and-white or red-over-blue.
- The service worker keeps art in its own `kaimon-art` cache keyed by content hash, so updates only download changed art.
