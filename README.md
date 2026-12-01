# The Coop Ledger

A farm's egg business as a phone app: what the hens laid, what's in the pantry, who bought what, and what it all earned.

**[Try it: the-coop-ledger.vercel.app](https://the-coop-ledger.vercel.app)**

You don't need an account. Visitors get their own demo farm and can log eggs, record sales and edit anything.

<p>
  <img src="./docs/screenshots/overview.png" width="19%" alt="Overview: net result for the month, pantry stock and recent entries" />
  <img src="./docs/screenshots/sales.png" width="19%" alt="Sales: recording a sale of 10 eggs" />
  <img src="./docs/screenshots/eggs.png" width="19%" alt="Egg log: eggs collected today and a chart of the last 14 days" />
  <img src="./docs/screenshots/ledger.png" width="19%" alt="Ledger: net result for the year and the form for a new entry" />
  <img src="./docs/screenshots/backup.png" width="19%" alt="Menu: backup of all records with a count per table" />
</p>

<sub>The live app, in use at the Brandeshof. Names and email address are blurred.</sub>

## What you can do in the demo

When you open the site without signing in, you get a **demo farm**: 45 days of egg logs, a list of sales and expenses, a small flock and three earlier years. It lives only in your browser, so you can change anything without affecting anyone else.

- **Log the day's eggs.** Count them by colour, note how many were packed into boxes, and the rest go into the pantry as loose eggs.
- **Record a sale or a gift.** One form takes the eggs out of the pantry, adds the sale and books the income. If you sell more than there is, the app warns you but lets you continue, because counts are sometimes off in real life.
- **Change your mind.** Editing or deleting a sale moves the pantry and the ledger along with it.
- **Follow the laying.** A chart over 14 days up to 12 months, with the average, the lay rate per hen and the revenue per egg.
- **Keep the books.** Income and expenses by category, a running balance, search and filters, and a result per month, year or all time.
- **Manage the flock.** Birds by breed, with band number, age and notes, and an archive with the reason a bird left.
- **Look back.** A yearly report that combines the app's own data with totals from before it existed.
- **Install it.** It's a Progressive Web App, made for one thumb: swipe between screens, big buttons, sheets that slide up from the bottom.

When the farm signs in, the same screens show the real records instead.

## How a sale stays consistent

The idea behind most of the code is that **a number on screen must never be quietly wrong**. One sale touches three things: the sale itself, the pantry and the ledger.

1. **The pantry is read first.** If that fails, nothing is saved. A failed read is never treated as "zero eggs".
2. **Eggs are taken in a fixed order.** Full boxes first, then loose eggs, opening a box if needed. The pantry stops at 0, never below, and personal boxes are never sold.
3. **A double tap saves once,** also on a slow connection.
4. **Half-saved is said out loud.** If the sale is saved but the pantry or the income isn't, the app says exactly what's missing, what to correct, and not to record the sale again.
5. **"Success" is checked.** The database reports success even when an update changed no rows. The app asks for the changed row back and treats nothing as a failure.

## Decisions & trade-offs

- **A demo for visitors instead of real data.** A portfolio project should be something people can try. Demo data is generated in the browser and kept in `localStorage`; demo mode never reads from or writes to the database.
- **Losing the session is not the same as signing out.** To the auth library, both look like "no session", so an expired session while offline used to drop the farmer into the demo, where new entries would have gone nowhere. Now the app asks to sign in again, with what was typed still there. Data requests without a session are refused in the client, because the database would answer them with an empty list that looks like real zeros.
- **A failed load never looks like an empty list.** Screens say what couldn't be loaded and offer Retry. After a failed refresh, the older data stays on most screens, marked as older.
- **Updates wait for permission.** A new version used to reload the page by itself, even in the middle of a form. Now it's downloaded in the background and offered.
- **Amounts are never guessed.** `6,50` and `6.50` both work. `1.234` is refused, since it could mean two very different prices.
- **Dates follow the farm, not UTC.** "Today" is the phone's local date. A form left open past midnight moves on to the new day, unless something was already filled in.
- **A backup that is complete or doesn't exist.** The download reads every table in pages and compares each with the database's own row count. If anything is missing, there is no file.
- **Every screen stays mounted.** Switching tabs is instant and keeps what you typed. To keep startup fast, hidden screens are built one at a time while the phone is idle.
- **No UI library.** Custom React components with Tailwind CSS, and a hand-built egg chart. More work, but full control over the look and the size of the app.

## Testing

- **Unit tests (Vitest)** for the rules: pantry arithmetic, money, dates, chart ranges, backup.
- **Browser tests (Playwright)** for the demo, and for the signed-in app against an in-memory stand-in for Supabase. The stand-in can fail on purpose, so the tests cover half-saved sales, lost sessions and failed loads without touching the real database.
- **Testing the tests.** To see whether they notice mistakes, a copy of the app was broken in 31 ways, such as a pantry that isn't updated. They caught 30. The one they missed exposed a test that proved nothing, which is now fixed.
- **GitHub Actions** runs lint, unit tests and the build on every pull request.

## Built with

React 19 and TypeScript · Vite · Tailwind CSS 4 · Supabase (Auth + Postgres with row-level security) · `vite-plugin-pwa` · Vitest and Playwright · hosted on Vercel.

## How I built it

I built this with AI assistance (Claude in VS Code). I set the product requirements and made the design decisions, such as warning about overselling instead of blocking it, and I reviewed the generated changes and merged them one topic at a time.

## Run it locally

```bash
npm install
npm run dev
```

The app needs two settings in a `.env` file: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. To try only the demo, any web address and any text will do, for example `http://127.0.0.1:54321` and `demo`.

```bash
npm test                          # unit tests
npx playwright install chromium   # once
npm run test:e2e                  # browser tests
```

## Known limitations

- It's built around one farm, not separate accounts for many users.
- A sale is saved in three steps. The app reports a half-saved new sale, but the steps aren't yet one database transaction. That's the next change.
- Editing or deleting a daily log doesn't correct the pantry yet.
- The app opens offline, but the farm's own records need a connection.
- A backup can be downloaded, but restoring one is manual.
