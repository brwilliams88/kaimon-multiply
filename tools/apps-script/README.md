# Weekly report emails (Google Apps Script)

Kaimon Math can email grown-ups a short report each Sunday. The game sends
the week's numbers here, and this script builds the email and sends it from the
Kaimon Gmail account. It costs nothing to run.

Until it is set up, the game's Grown-ups area says the sender is not set up yet
and offers **Copy report** instead.

## What it does

- **Say yes first.** When a grown-up adds an email in the game, that person gets one
  "Say yes" email. Reports only go to people who tapped **Yes, send me reports**.
  Every report has a link that stops it, by trainer name ("Stop Kai's weekly report").
- **The grown-up who saved the trainer skips the "say yes" email.** They typed a 6-digit
  code from that inbox moments before. The game sends `{ type: 'owner' }` with its
  short-lived Supabase sign-in pass, and `passEmail_` asks Supabase (`/auth/v1/user`)
  whose it is. Only the same, confirmed email passes. The pass is never saved, logged or
  sent back. Someone who tapped Stop stays stopped. Up to 30 checks a day per device.
- **Builds the email itself.** The game sends numbers only (minutes, cards, facts,
  Kaimon). The script checks every value and makes the HTML here. It never accepts
  HTML or text to send, so it can't be used to send someone else's message.
- **Limits.** Up to 5 grown-ups per trainer, 20 emails a day per device, 80 a day
  in total (Gmail allows 100), 25 "say yes" emails a day, one "say yes" email per
  address per day, one weekly report per trainer per week. The trainer picture
  must be a small PNG (under 140 KB).
- **Keeps very little.** Script Properties hold: who said yes (email address plus
  a random trainer id), waiting yes links (deleted after 14 days), which weeks were
  sent, and today's email counts. No progress, names or pictures are stored.

## Set it up (about 10 minutes)

1. Sign in to Google as the **Kaimon Gmail account** (the one emails should come from).
2. Go to [script.google.com](https://script.google.com) and click **New project**.
   Name it `Kaimon weekly report`.
3. Delete the starter code in `Code.gs`, then paste in everything from
   `tools/apps-script/Code.gs` in this repo. Click **Save**.
4. Pick **setup** in the function menu at the top and click **Run**. Google asks for
   permission to send email as you and to keep script data. Click
   **Review permissions**, choose the Kaimon account, then **Advanced** and
   **Go to Kaimon weekly report** (it says "unsafe" because the script is yours and
   not reviewed by Google), then **Allow**.
5. Click **Deploy > New deployment**. Click the gear next to "Select type" and choose
   **Web app**. Set:
   - Description: `Kaimon weekly report`
   - Execute as: **Me** (the Kaimon account)
   - Who has access: **Anyone**
   Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
6. In the game code, open `js/core/mailer.js` and paste the URL:
   ```js
   export const REPORT_ENDPOINT = 'https://script.google.com/macros/s/.../exec';
   ```
   Then ship a release as usual (VERSION, changelog, gen-sw, commit, push).
7. Try it: in Grown-ups, add your own email under **Weekly report**, tap **Yes** in
   the email that arrives, then tap **Send a test report**.

## Updating the script

After changing `Code.gs`, paste it in again, then **Deploy > Manage deployments**,
click the pencil on the existing deployment, pick **Version: New version** and
**Deploy**. This keeps the same URL, so the game needs no change. (A brand new
deployment would get a new URL.)

### Deploying the 2.0 version (Family Save)

The game works before and after this step, in any order. Until the new script is live the
old one answers `bad-request` to `owner`, and the game sends the usual "say yes" email.

1. Paste in the new `Code.gs`, then the new `News.gs` (it uses `SAVE_NAME` from `Code.gs`, so
   paste both before deploying). **Save**.
2. Run `setup` once. If Google asks for permission to "connect to an external service",
   allow it: that is the question to Supabase.
3. **Deploy > Manage deployments**, pencil, **Version: New version**, **Deploy**. Same URL.
4. Check: on the live game, save a trainer with your own email. Under Weekly report it says
   **Said yes** right away and no "say yes" email arrives. Then **Send a test report** and
   look at the stop link at the bottom.
5. Paste `supabase/templates/sign-in.html` into Supabase again (see the end of this file).
   Only the name in it changed.

What changes in the report itself: the new script also reads `report.brief` (both lands, what
is getting stronger, what to work on next, a times fact whose division twin gets away, and
four weeks in rows) and shows it in place of the older "What to practice next". The game
already sends it. The old script ignores it and keeps showing its times tables report, with
division counted in the totals only. The new script still shows the older cards for a game
from before 2.0. Nothing is emailed for a week with no cards: the game doesn't send one, and
the new script turns one away (`empty: true`) if an older game does.

After step 3, check the **Send a test report** email on a phone: every division sign should
read as division at a glance.

### Known gap

Reports to the email a trainer was saved with have no overall daily cap of their own.
The sign-in checks are capped per device only (30 a day), and once confirmed, those
reports share the one limit of 80 emails a day with everything else. With many families
on the same Sunday they could use it all up, and the rest wait for a later try. Add a
separate total for owner checks and reports before that happens.

### Kid drawings ("Send your Kaimon")

The same new `Code.gs` also knows `kind: 'drawing'`: a kid's own Kaimon, sent in by a
grown-up. Nothing else to set up, and no new permission. It goes to `FEEDBACK_TO`.

- Until the new script is live, the old one mails a drawing as a plain **Feedback** note with
  every answer in the text and the picture attached, so none are lost. It counts toward the
  5 notes a device can send in a day.
- The new script shows the drawing big with its answers, names the file
  `kaimon-drawing.jpg`, allows 3 drawings a device each day (`DRAWING_DEVICE_DAILY`), and
  turns away a drawing without the grown-up's yes.
- If the script says no (the daily limit), the game keeps the drawing on the device and tries
  again the next day.
- Drawings are only in the email. They are not in the feedback table or the dashboard. To
  delete one, delete the email in the `FEEDBACK_TO` inbox and in the Kaimon account's Sent.
- Check after deploying: `sendTestEmails` sends one [Test] drawing with the others. Then send
  one from the live game, from Grown-ups, Help, **Send your Kaimon**.

## Preview the email

```sh
node tools/apps-script/preview.mjs
```

This writes `preview.html` (both lands), `preview-multiply.html` (one land), `preview-empty.html`
(a test report in a week with no play), `preview-invite.html` and `preview-release.html`
(the big release news email) next to this file, using the same template code as the script and the game's own
`weeklyReport()` on sample play. Open them through the local test server so the
pictures in `assets/email/` load.

## Notes

- The game posts with a `text/plain` body because Apps Script can't answer a CORS
  preflight. The reply still comes back as JSON.
- Pictures in emails load from `https://brwilliams88.github.io/kaimon-multiply/assets/email/`
  (PNG and JPG, since some email apps can't show WebP). They are kept out of the
  game's offline cache (see `tools/gen-sw.mjs`).
- The trainer picture is sent by the device as a small PNG and attached inline, so
  repainted jacket colors show correctly. If it's missing or too big, the email
  uses Kai's picture.
- To see who said yes or to reset everything: **Project Settings > Script Properties**.
- Gmail's daily limit for a regular account is 100 recipients. If a send hits the
  limit, the game tries again a few hours later.

## News emails, the weekly digest and test emails (News.gs)

`News.gs` sits in the same Apps Script project (click **+ > Script**, name it `News`,
paste in `tools/apps-script/News.gs`). It sends "What's new" emails to the news list,
the weekly stats digest to you, and holds the sign-in code email. Setup:

1. Apply `supabase/migrations/20261116120000_growth_usage_and_news.sql`, then in the
   Supabase SQL editor run `select public.rotate_secret('news');` and copy the result.
2. In **Project Settings > Script Properties** add `NEWS_KEY` (that result) and
   `USAGE_TO` (where the weekly digest goes). `FEEDBACK_TO` gets feedback notices and
   all test emails. Optional: `NEWS_LAUNCH` (YYYY-MM-DD), otherwise the date of
   version 1.0.0 in the changelog.
3. Run `sendTestEmails` (in Code.gs): one [Test] copy of every email goes to
   `FEEDBACK_TO`: invite, weekly report, two feedback notices, a kid's drawing,
   news, the weekly digest and the sign-in code. The first run asks for permission to
   fetch URLs (for the changelog and Supabase).
4. Run `previewNews` (sends nothing), then `scheduleNews` once. That adds `newsDaily`
   (every day at 10 am) and `sendUsageSummary` (Mondays at 7 am), California time.

`newsDaily` sends only when there are new versions: weekly for the first 3 weeks
after launch, then monthly. It sends at most 80 a day and always leaves 20 of Gmail's
quota for reports and invites, then carries on the next day. The very first news
email shows the top 4 updates and "lots more". `sendNews` sends right away. Every
news email has its own Unsubscribe button.

### Launch day: the 2.0 news email

The entry for 2.0.0 in `js/data/changelog.js` is marked `big: true`, so its news email leads
with a story and pictures instead of the list. The words are in `newsStory_` in `News.gs`,
the pictures in `assets/email/news-2.0/`. Today the news list has one address (the maker's).

**Before you publish 2.0:** open **Triggers** (the clock) in the Apps Script project. If
`newsDaily` is there, delete it for now. It sends by itself at 10 am when an email is due,
with whichever `News.gs` is pasted in, and does not wait for you to say so.

1. Publish 2.0 and check that the live game says v2.0.0. The words come from `News.gs`, but
   the version list and the pictures load from the live site.
2. Paste in the new `Code.gs`, then the new `News.gs`. **Save**.
3. Run `previewNews`. It sends nothing. The log should say
   `Would send "Kaimon Multiply grew up. Meet Kaimon Math"` and to how many people. If it
   says 0 updates or a different subject, stop.
4. Run `sendNewsTest`. One [Test] copy goes to `FEEDBACK_TO`, your own address.
   (`sendTestEmails` in Code.gs sends every other test email too, so don't use it here.)
5. Open it on a phone. Look at the pictures, tap **Play Kaimon Math**, and read it to the
   end. The Unsubscribe link in a test copy is a dummy.
6. Only when you are happy: run `sendNews`. **This is the one that sends to the whole list.**
   It has no "are you sure?". Run `newsStatus` after it to see that it is done.
7. If you deleted the trigger, run `scheduleNews` once to turn the daily check back on.

#### The same email to families Blair knows play

`sendNewsInvites` adds the addresses you paste in to the news list, until they unsubscribe, and
sends each one the release email. It says at the top that you added them, and has the usual
Unsubscribe button. Anyone who opted out before is skipped. It runs only by hand and shares the 80
a day limit.

1. Finish step 6 above first (`newsStatus` says nothing is in progress). It refuses until then, so
   nobody gets two copies.
2. Apply `supabase/migrations/20261224230000_news_add.sql` (once).
3. In **Project Settings > Script Properties** add `NEWS_INVITES_JOIN` = `yes`, and `NEWS_INVITES`
   with the addresses: one per line, or with commas or semicolons. `Name <address>` is fine. Up to
   about 300 at a time. The pasted list is kept only there, never in this repo.
4. Run `previewNewsInvites`. It sends nothing. It logs how many would get the email and why
   anyone is skipped. Addresses in the log look like `b***@gmail.com`.
5. Run `sendNewsInviteTest`: one [Test] copy to `FEEDBACK_TO`. Read the first line and the end.
6. Run `sendNewsInvites`. **This one sends.** If it says `paused`, run it again the next day.
   Nobody gets it twice, even if you paste the same list again.
7. When it says `done`, run `clearNewsInvites` to delete the pasted addresses.

Without `NEWS_INVITES_JOIN` = `yes`, each person gets a one-time note instead and is not added to
the list.

For a later big release: add `big: true` to its changelog entry, add its story to
`newsStory_`, put its pictures in a new folder in `assets/email/`, and run
`node tools/apps-script/preview.mjs` to look at `preview-release.html`.

The digest's charts are drawn when it is sent, with Apps Script's built-in Charts
service, and attached as pictures (no outside services).

The sign-in code email is sent by Supabase. Paste `supabase/templates/sign-in.html`
(made by `node tools/apps-script/signin-template.mjs`) into Supabase >
Authentication > Email Templates, for both **Magic Link** and **Confirm signup**,
with the subject `Your Kaimon sign-in code`.
