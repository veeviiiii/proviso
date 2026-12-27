# Proviso

Deals that run themselves. Paste a chat, upload screenshots of it, or say what you want. AI turns it into parts, Stripe (test mode) holds the money for each part, AI checks the submitted work, and the money moves when the work is done.

## Run it

```
npm install
npm run build
npm start
```

Needs Node 22 or newer. It runs as one Node server.

| Variable | What it does |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe **test** key. Without it, payments are simulated and labelled so. Live keys are refused. |
| `STRIPE_PAGE` | Set to `off` to skip Stripe's payment page and hold on Stripe's own test card. |
| `GEMINI_API_KEY` | Without it, only the sample chat, sample pages and sample sentence work. |
| `GEMINI_MODEL` | Main AI model. Default `gemini-3.8-flash`. If it is busy or slow, two lighter models are asked too. |
| `DATA_DIR` | Folder for `db.json` and photos. Default `./data`. Keep it on a disk that survives restarts. |
| `PORT` | Set by the host. Default 3000. |

On your own computer, put the keys in `.env.local`, which is never committed.

## Holding the money

"Agree and hold" opens Stripe's own page (Stripe Checkout), where the payer enters a card. In test mode use `4242 4242 4242 4242`, any future date and any CVC. Back in the app, the server asks Stripe whether the money is held, and only then can the work start. A Stripe hold can be taken only once, so for a deal with several parts it is swapped for one hold per part.

## Install it like an app

Installing works only on HTTPS or localhost (on a phone over `http://<LAN-IP>` it will not): in Chrome use the menu, then Install app; in Safari use Share, then Add to Home Screen. The mic has the same limit.

## Voice

Tap the mic once, because browsers ask for that. After that, say "Hey Proviso" and then what you want. The words beside the mic always say what works right now.

- **Sign in:** "register me" or "sign me in". It asks for your name, mobile number and PIN, and fills in the form as you speak. Say "change the number" if it heard you wrong.
- **Deals:** "pay Akshat 500 when he sends the poster", "hold the money", "open the camera", "submit it", "what's next".
- **Moving around:** "open history", "scroll down", "go back", "dark mode", "read it", or the name of any button or link on the page.
- **Typing:** "write a note ..." and "the link is my shop dot com" fill in their boxes while you speak.

Anything with money is read back first and needs a clear yes. A spoken PIN is shown as dots, never said back, never sent to the AI, and goes only to the app's own sign-in, with the same limit on wrong tries.

"Hey Proviso" uses the speech recognition built into Chrome and Edge, which sends the sound to Google or Microsoft while voice is on and the tab is open. In browsers without it, tap the mic for each sentence, and type your PIN. If the browser's recognition isn't available, a recording goes to Gemini instead.

## Where things are

- `lib/` has all the rules. Only `lib/engine.ts` changes a deal, only `lib/stripe.ts` calls Stripe, only `lib/ai.ts` calls Gemini.
- `components/` only shows things. Colours are all in `app/globals.css`.
- `components/scene/` is the 3D coin and ticket on the front page (three.js). If a device has no 3D, the page still shows every step in words.
- `lib/ledger.ts` works out History, People and the weekly graph from the deals. Sample deals never count.
- `scripts/make-icons.mjs` rebuilds the icons from `app/icon.svg`.

## Checks

```
DIST_DIR=.next-check npm run build
node scripts/check.mjs            # core flow, uses the Stripe test key
node scripts/check-accounts.mjs   # accounts and the handshake
node scripts/check-voice.mjs      # voice rules; add "real" to send spoken audio to Gemini
node scripts/check-phrases.mjs    # spoken phrases matched in code
node scripts/check-pages.mjs      # two browsers go through every page
node --env-file=.env.local scripts/check-stripe.mjs  # Stripe's own page, with a test card
node scripts/check-handsfree.mjs  # a whole deal by voice, with scripted words
node scripts/check-ai.mjs         # real Gemini answers
node scripts/check-install.mjs    # asks Chrome whether the app can be installed
```
