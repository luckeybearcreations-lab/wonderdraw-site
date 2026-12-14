# WonderDraw site: Nov 23 update (tap cards)

Unzip into a NEW folder, then double-click **deploy.bat** (or run `npx wrangler deploy` there). About 2 minutes.
Nothing here charges anyone, emails customers or changes Stripe. Built on the Nov 21 site ($19 Club, gifts).

What's new:
- **Help me pick** on the home page: 3 quick tap questions, then our pick with its button (Spark, Magic Reveal,
  Bundle, Club or Gift the Club). Same checkout links as before.
- **Keepsakes**: tap Canvas, Mug or Both, then "Request this keepsake" carries the pick to the contact form.
- **Contact**: the "What's it about?" dropdown is now tap cards. Picking keepsake shows Canvas / Mug / Both /
  Not sure yet, and your email says which one ("Keepsake: mug").
- Kept as a checkbox on purpose: the parent/guardian consent box on the upload page.
- Offline test: `node test/run.mjs` (29 checks).

Then open https://wonderdraw.shopluckybears.com and /contact to look.

---

# WonderDraw site: Nov 21 update (Club is now 4 drawings a month, $19)

Deploy it the same way as before: unzip, open a terminal in the folder, run `npx wrangler deploy`.
(Windows: in the folder's address bar type `cmd` and press Enter.)
Nothing here charges anyone or emails customers by itself.

What's new:
- **Club: up to 4 drawings a month for $19/month** (was 1 for $12). Each drawing gets its own proof and 1 round of changes.
  The monthly upload link now takes up to 4 drawings, one at a time, and says how many are left.
- **Join the Club** button now goes to the new $19 Stripe link. First month is still **$6** through Dec 31.
- **Gift the Club**: 3 months $57, 6 months $114, 12 months $190 (one payment, no renewal), 4 drawings each month.
- Home, Club, Gift, gift guide, terms and the /fair page all updated. Welcome, monthly and gift emails say "up to 4".
- The old $12 link still works for anyone already on it (1 drawing a month), so nothing breaks.
- Also included from Nov 20: Gift the Club page, CLUB6 through Dec 31.

**Right after you deploy, tell Claude "deployed".** Claude then moves the CLUB6 and FAIR6 codes onto the new
$6-first-month discount. Until that's done (a minute or two), those codes won't apply on the new $19 checkout.

Then:
1. Open https://wonderdraw.shopluckybears.com/club and /gift and check the prices.
2. Optional (1 minute): Stripe > Developers > Webhooks > "WonderDraw Club emails..." > add the event
   `checkout.session.async_payment_succeeded`. Only matters if someone pays for a gift by bank transfer.
3. To stop or refund a gift, refund it in Stripe and tell Claude, who will mark it done so no more months go out.

Offline test: `node test/run.mjs` (28 checks).

---

# Put the new WonderDraw site live

About 5 minutes. Nothing here charges anyone or emails customers.

## 1. Deploy (on your PC)
1. Unzip **WonderDraw-Site.zip** into a folder.
2. Open a terminal in that folder (Windows: click the folder's address bar, type `cmd`, press Enter).
3. First time only: `npx wrangler login` and click Allow in the browser.
4. Run: `npx wrangler deploy`
5. When it says "Deployed wonderdraw", open https://wonderdraw.shopluckybears.com and you should see the new cream-and-crayon site.

Needs Node.js (nodejs.org, the LTS button) if `npx` isn't found.
Your keys and settings already saved in Cloudflare stay as they are.

## 2. Stripe name (1 minute)
Stripe Dashboard > Settings > Public details > Business name: change "Lucky Bear Creations" to **Luckey Bear Creations**.

## 3. Email safety record (2 minutes)
Cloudflare > shopluckybears.com > DNS > Add record:
- Type: TXT
- Name: `_dmarc`
- Content: `v=DMARC1; p=none; rua=mailto:hello@shopluckybears.com`

## 4. wonderdraw.net (where you bought the domain)
wonderdraw.net still shows the old MadeThis site. Easiest fix: in the place you bought wonderdraw.net, turn on
**domain forwarding / redirect** to `https://wonderdraw.shopluckybears.com` (permanent, 301).
(Or move it to Cloudflare; the new site already redirects wonderdraw.net once its DNS points here.)

## After you deploy
Tell Claude "deployed". Claude then turns on the Stripe webhook (Club welcome and monthly upload emails)
and checks every page live.

## For later
- Offline test: `node test/run.mjs` (28 checks, no network, no money).
- Rebuild pages after editing `tools/build.py`: `python3 tools/build.py`
