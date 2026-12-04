# 🌲 Đà Lạt Trip Planner

A shared trip planner. Anyone with the link can create trips and add plans (places, food, times, costs, notes) day by day.

- **Frontend:** React + TypeScript + Vite
- **Backend:** two Vercel Functions ([`api/data.ts`](api/data.ts), [`api/upload.ts`](api/upload.ts))
- **Database:** Postgres on **Supabase** (free plan)
- **Photos:** **Vercel Blob** (free on the Hobby plan)

Both are connected from Vercel's **Storage** tab.

Features:

- Trips with dates; plans grouped by day, plus an "Ideas, no date yet" list
- Categories, Google Maps links, estimated cost per day and per trip
- A checkbox on every plan in the schedule to tick off the places you've been: ticked plans turn green, and everyone sees the ticks
- Money boxes (cost, deposits) only take numbers
- Voting on ideas: tap **Want to go** on the places you'd like to visit, see who voted, and sort ideas by **Most votes**
- Photos on every plan (receipts, bills, bank QR codes) so settling up is easy. Phone photos are shrunk before upload.
- **Split costs:** add the people on the trip, then mark who paid each plan and who shares it. The **Split costs** tab shows what each person pays for the trip, who owes whom, and the fewest payments to settle up, with a **Copy summary** button for the group chat.
- **Deposits:** enter how much each person put into a group fund and who holds it, pay plans from the fund, and see who has to add money and who gets some back.
- "Added by …" on every plan (each person sets their name once, no accounts needed)
- Picks up other people's changes automatically (every 30 s) and has a share-link button
- Works on phones, with light and dark mode

---

## 1. Run it locally

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open http://localhost:5173. With no database configured the app runs in **demo mode**: data stays in your browser, and you start with an empty trip list.

---

## 2. Deploy to Vercel with a free database

### a) Put the project on Vercel

Pick one:

- **From GitHub (recommended, redeploys on every push):** push this folder to a GitHub repo. In https://vercel.com/new, import the repo. Vercel detects **Vite**, so keep the defaults and click **Deploy**.
- **From your computer (no GitHub needed):** in this folder, run `npx vercel` and follow the prompts (log in, create a project).

**Production branch:** with GitHub, every push to the production branch updates the live site, and pushes to other branches become Preview deployments. This repo uses `develop` as its production branch. Vercel picks the repo's default branch when you import, and on GitHub that is `develop`. To check or change it, go to **Settings → Environments → Production → Branch Tracking**. Production environment variables are the ones `develop` deploys use.

The first deployment shows "Couldn't load trips / No database is connected". That's expected; the next step fixes it.

### b) Add the database

1. In the Vercel dashboard, open your project → **Storage** → **Create Database**.
2. Choose **Supabase** → pick the **Free** plan → create it.
3. Connect it to the project for all environments. Vercel adds `POSTGRES_URL` (plus a few other `POSTGRES_*` / `SUPABASE_*` variables); the app uses `POSTGRES_URL`.
4. Put the functions in the same region as the database: **Settings → Functions → Function Region**. For example, Supabase `ap-southeast-1` (Singapore) goes with Vercel `sin1`; the database's region is in its host name (`aws-0-ap-southeast-1.pooler.supabase.com`). Every round trip to the database crosses that distance, and connecting takes several, so a function on another continent can make a request take a second or more instead of a few milliseconds.
5. Redeploy so the function picks up the variable: **Deployments → ⋯ → Redeploy**, or run `npx vercel --prod`.

**Already have a Supabase project** (made on supabase.com, not through Vercel)? Link it instead of steps 1–3:

1. Supabase dashboard → your **organization** → **Integrations** → **Vercel** → **Install**, and finish the install in Vercel. Choose **Specific Projects** and pick this Vercel project.
2. Back on Supabase's Integrations page: **Add new project connection** → select your Supabase project and this Vercel project. Leave preview branching off: it isn't needed.
3. In Vercel, open **Settings → Environment Variables** and check that `POSTGRES_URL` is there and not empty for **Production** and **Preview**. Pushes to branches other than the production branch are Preview deployments, so they need it too. Supabase adds a few more variables (`SUPABASE_URL`, keys…). The app doesn't use them, and none of them reach the browser.
4. Make sure `DATABASE_URL` is **not** set in Vercel: it would take priority over the linked `POSTGRES_URL`. Then continue with step 4 above.

If the link doesn't work out (some people report the synced values arriving empty), set `DATABASE_URL` yourself: copy the **Transaction pooler** string from Supabase → **Connect** into a file named `.env.production.local` as `DATABASE_URL=…`. That file is git-ignored and never uploaded by `npx vercel`. Then in Vercel use **Settings → Environment Variables → Import .env**, tick **Production** and **Preview**, and save.

Open your site. The tables are created automatically on the first visit. 🎉

### c) Add photo storage

1. Project → **Storage** → **Create Database** → **Blob** → create it (Vercel's own storage, free on Hobby).
2. Connect it to the project. Vercel adds `BLOB_READ_WRITE_TOKEN`.
3. Redeploy.

Until this is done, everything else works but adding a photo shows "Photo storage is not connected".

### d) Use the real database locally (optional)

```bash
npx vercel link                 # connect this folder to your Vercel project (once)
npx vercel env pull .env.local  # downloads POSTGRES_URL and BLOB_READ_WRITE_TOKEN
npm run dev
```

Or paste the values into `.env.local` yourself (see [.env.example](.env.example)). `npm run dev` serves `/api` itself, so you don't need `vercel dev`. In demo mode (no database), photos are stored in the browser.

> Local dev and the live site then share the **same database**. To keep test data separate, add `DATABASE_SCHEMA=dev` to `.env.local` (see [e)](#e-a-second-site-with-its-own-data-optional)), or create a second Supabase project and put its **Transaction pooler** connection string (port 6543) in `DATABASE_URL` in `.env.local`; `DATABASE_URL` takes priority over `POSTGRES_URL`. In the copied string, replace `[YOUR-PASSWORD]` with the database password, URL-encoding any `/` or `?` in it. `sslmode` is optional: SSL is on by default, except for `localhost`.

### e) A second site with its own data (optional)

Several deployments can share one Supabase database and still keep their trips apart: each one keeps its tables in its own Postgres **schema**, picked by `DATABASE_SCHEMA`. Without it, the tables live in `public`, so the first site needs no change.

1. In https://vercel.com/new, import the **same GitHub repo** again as a new project. Don't just add the new domain to the existing project: settings belong to a project, so both domains would share the same data.
2. Link the same Supabase project to the new Vercel project (Supabase → **Integrations** → **Vercel** → **Add new project connection**), as in b). Set the **Function Region** too.
3. In the new project's **Settings → Environment Variables**, add `DATABASE_SCHEMA` with a name of your own, e.g. `site2` (lowercase letters, digits and `_`), for **Production** and **Preview**.
4. Connect a Blob store, as in c). A new store keeps the photos apart too. Sharing the existing one also works: photo URLs are unique, and each site only deletes the photos its own plans point to.
5. Add your domain under **Settings → Domains**, and redeploy.

The first visit creates the schema and its tables. In the Supabase **Table Editor**, pick the schema from the drop-down above the table list to see that site's data. Changing `DATABASE_SCHEMA` later doesn't move any data: the site starts from an empty schema.

---

## How it works

```
Browser (React) ──▶ /api/data    (server/dataApi.ts)   ──▶ Supabase Postgres   trips, plans
                └─▶ /api/upload  (server/uploadApi.ts) ──▶ Vercel Blob         photos
```

- [`server/dataApi.ts`](server/dataApi.ts) holds the API: read everything, insert, update, delete. It validates input, uses parameterized SQL only, and creates or updates the tables on startup. Each request is a single SQL statement (one round trip to the database); a function that starts cold adds one quick check that the tables are up to date.
- The database URL and `BLOB_READ_WRITE_TOKEN` stay on the server; they are never sent to the browser.
- Deleting a trip deletes its plans (`ON DELETE CASCADE`).
- **Loading:** `index.html` starts reading the data before the app's code has downloaded. Each browser keeps the data of its last sync, so on later visits the trips show at once while the newest data loads. To see where the time goes, open the browser's network panel → the `/api/data` request → **Timing**: `app` is the time spent in the function, database included. Far above ~50 ms usually means the function and the database are in different regions (step 4 of the deploy).
- **Photos:** the browser shrinks each photo to at most 1600 px as a JPEG (a 5 MB phone photo becomes roughly 200–600 KB), then uploads it. The server accepts only real JPG/PNG/WebP/GIF files (it checks the bytes) up to 4 MB, and stores at most 6 per plan. A photo removed from a plan, or belonging to a deleted plan or trip, is deleted from storage too.

### Splitting costs

- A plan's **cost is the total for the group**, not per person.
- Each plan with a cost is split equally between the members ticked under **Split between**: everyone by default, including people added later. Leave someone out of a plan they skip.
- **What each person pays** is their part of every plan with a cost, paid or not. Without deposits, **Settle up** uses only the plans that have a **Paid by**, and lists the fewest payments that make everyone even.
- **Deposits** (the Deposits tab): enter what each person put into the group fund, and who holds the money. A plan paid with that money uses **Paid by → Deposit fund**. Once there are deposits, everyone settles with the fund: *deposit + what they paid themselves − their share*. A positive result is money back from the fund; a negative one is what they still have to add. Plans not paid yet count as paid from the fund, so the numbers are the expected end result.
- Amounts are rounded to whole đồng (or cents for currencies that have them) once per person, so the parts always add up to the total.
- A member who paid for or shares a plan, has a deposit, or holds the money can't be removed until that is changed, so no money silently disappears. Renaming someone is fine: plans and deposits refer to members by id.

Tables:

| Table | Columns |
|---|---|
| `trips` | id, name, destination, start_date, end_date, description, members (JSON list of `{id, name}`), deposits (JSON `{holder, amounts: {memberId: amount}}`), created_by, created_at, updated_by, updated_at |
| `plans` | id, trip_id → trips.id, date, time, title, location, category, cost, paid_by (member id, `@fund` = paid from the deposits, empty = not paid yet), split_with (JSON list of member ids, empty = everyone), notes, images (JSON list of photo URLs), created_by, created_at, updated_by, updated_at |

New columns are added to existing tables automatically on the next request after a deploy.

You can browse or edit the data in the Supabase dashboard (**Table Editor** / **SQL Editor**).

### Settings

| Variable | Where | |
|---|---|---|
| `POSTGRES_URL` | server | Postgres connection string (set by the Vercel ↔ Supabase integration) |
| `DATABASE_URL` | server | Optional: a connection string you set yourself; used instead of `POSTGRES_URL` |
| `DATABASE_SCHEMA` | server | Optional: the Postgres schema for this site's tables, so several sites can share one database (default: `public`). See [e)](#e-a-second-site-with-its-own-data-optional) |
| `BLOB_READ_WRITE_TOKEN` | server | Photo storage access (set when you connect a Vercel Blob store) |
| `VITE_APP_TITLE` | build | Title in the header and browser tab, the same in every language (default: translated, `Lịch trình Đà Lạt` / `Đà Lạt Trip Planner`) |
| `VITE_CURRENCY` | build | Any ISO currency code (default `VND`) |
| `VITE_REFRESH_SECONDS` | build | How often to pull others' changes (default `30`) |
| `VITE_BACKEND` | build | Force `api` or `local` (demo) |

`VITE_*` values are baked into the page at build time, so redeploy after changing them on Vercel. Never give the database URL or Blob token a `VITE_` prefix: that would expose them in the browser.

### Languages

The app is in **Vietnamese** by default, with English available from the **VI | EN** switch in the header. Each browser remembers its choice. Dates and amounts follow the language too (`150.000 ₫` / `₫150,000`).

All text lives in [`src/i18n/`](src/i18n/): `en.tsx` defines every message, and `vi.tsx` must provide each of them, so a missing translation fails `npm run typecheck`. To add a language, copy `vi.tsx`, translate it, and list it in `LOCALES` in [`src/i18n/index.ts`](src/i18n/index.ts). Server errors that people may see carry a `code`, and the browser shows its own translation of it.

---

## Is it free?

Yes, for a group trip planner. Free-tier limits at the time of writing (check [Supabase pricing](https://supabase.com/pricing) and [Vercel Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) for current numbers):

| Service | Free allowance | What that means here |
|---|---|---|
| Supabase Postgres (Free plan) | 500 MB database; projects are paused after a week without activity | Trips and plans are tiny text rows, so thousands of trips fit. If nobody uses the app for a week, restore the project from the Supabase dashboard. |
| Vercel Blob (Hobby) | 1 GB storage, 10 GB transfer and about 2,000 uploads per month | Roughly 2,000–4,000 shrunk photos. If you ever hit a limit, Hobby doesn't charge you: Blob simply pauses until the next period. |
| Vercel Hosting (Hobby) | Free for personal, non-commercial use | |

---

## Security notes

- There are no accounts: **anyone who has the site URL can add, edit and delete trips.** That's the idea for a group trip, but share the link only with your group. If you want, a shared passcode can be added.
- Photos are stored at public, unguessable URLs (like an "anyone with the link" Google Drive file). Bank QR codes and receipts are fine; don't upload ID cards or passports.
- Inputs are validated and size-limited on the server, and all SQL is parameterized.
- The API turns on **row level security** (with no policies) for `trips` and `plans`, so Supabase's auto-generated REST API, which anyone with the project's public anon key can call, can't read or write them. The app's server connects as the tables' owner, so the app and the dashboard's Table Editor are unaffected. Don't add RLS policies or turn RLS off.

## Project structure

```
api/data.ts, api/upload.ts      Vercel Functions → /api/data, /api/upload
server/
  dataApi.ts                    data API: validation, SQL, auto-created tables, photo cleanup
  uploadApi.ts                  photo upload: size and file-type checks
  db.ts                         Supabase Postgres connection
  storage.ts                    Vercel Blob (save / delete photos)
  http.ts                       JSON responses and errors
src/
  config.ts                     settings, picks database or demo mode
  i18n/                         translations (vi = default, en) and the language switch state
  data/
    tables.ts                   table/column definitions (shared by browser and server)
    apiBackend.ts               browser client for /api/data and /api/upload
    localBackend.ts             demo mode (localStorage)
  lib/images.ts                 shrinks photos in the browser before upload
  lib/split.ts                  cost splitting: each person's share, deposits, balances, settle-up payments
  state/                        data sync (optimistic updates + polling), toasts, user name
  components/                   UI: trip list, trip view, Deposits and Split costs tabs, forms, photo picker and viewer…
vite.config.ts                  also serves /api during `npm run dev`, and adds the early data request to index.html
vercel.json                     long browser caching for the built JS/CSS (their file names change with every build)
```
