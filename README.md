# RAHEEQ · رحيق الدار

An Arabic-first storefront for a small Egyptian honey producer: a hand-built RTL front end, a Cloudflare Workers API, a Postgres order pipeline, and an in-store AI assistant that answers visitors and helps them choose.

[![Live demo](https://img.shields.io/badge/live_demo-online-6B8E23?style=flat-square)](https://store.raheeq.workers.dev)
![Runtime](https://img.shields.io/badge/runtime-Cloudflare_Workers-F38020?style=flat-square)
![Front end](https://img.shields.io/badge/front_end-vanilla_JS-f7df1e?style=flat-square&labelColor=222)
![Tests](https://img.shields.io/badge/tests-node_test-4B8BBE?style=flat-square)

**Live site: <https://store.raheeq.workers.dev>**

---

## Screenshots

**The storefront.** A single RTL page with the product catalogue, the custom-weight request form and the order form, plus the assistant launcher in the corner.

![Storefront hero with the assistant launcher and its greeting](docs/screenshots/hero-with-assistant.png)

**The assistant.** It answers in Egyptian Arabic from a curated knowledge bank, quotes live prices with their unit, and recommends a product for how the visitor actually uses honey.

![The in-store assistant answering a recommendation question](docs/screenshots/assistant-chat.png)

**The campaign poster.** The square artwork used for social and print, with the store QR code.

<img src="docs/screenshots/store-poster.png" width="440" alt="RAHEEQ square poster with a honey jar, the store QR code and the assistant greeting">

---

## Features

**Arabic RTL storefront.** One page, no framework, no build step. Hero, about, how it works, why us, products, custom order, order form and reviews, with Cairo and Amiri self-hosted as `woff2`. An intro animation runs once per session, respects `prefers-reduced-motion`, and can be skipped with `?intro=off`.

**Product catalogue with server-owned prices.** Eight products in `lib/catalog.js`, which is the only place a price lives. The browser sends `id`, `size` and `qty`; the server resolves every price. `test/catalog.test.js` fails if the copy in `public/app.js` drifts from the server catalogue. The owner can override selling prices from the dashboard, and `GET /api/prices` publishes the current set to the storefront.

**Cart.** Persisted in `localStorage`, with quantity steppers and per-size pricing. Besides the listed sizes, a visitor can ask for a custom weight (a quarter kilo up to five kilos, gram sizes for royal jelly) and the price is computed proportionally from the product's base size.

**Checkout.** Name, phone, address and notes. Egyptian and Saudi numbers are normalised from any local spelling, with an international country picker for everything else, and Arabic-Indic digits are accepted. A `requestId` makes a retried submit idempotent, and the server caps the cart at 20 lines and 99 units per line, strips control characters, and rejects anything it cannot price.

**Order notifications.** Each order is posted to the shop's Telegram chat. Orders carry a `notified_at` marker and a retry queue, so a Telegram outage does not lose an order: the next admin load re-sends the pending ones.

**Admin dashboard** at `/admin`. Order list with status (new, confirmed, delivered, cancelled), per-line price overrides for orders that came in as "price on request", collected-cash amounts, manual orders taken by phone, product price and cost editing, an expense ledger, and a re-notify action. It is gated server-side, not in the browser.

**Month view on the dashboard.** The overview is built around a month, not a rolling 30-day window. A picker at the top offers the current month (the default) and the three before it, and every card follows the selection: orders, revenue, net profit after expenses and conversion rate. The month-on-month difference is on the cards themselves as an amount and a percentage, on the chart as a dashed line for the same days of the previous month, and as a per-product change on the top-sellers list. Revenue, the orders chart and the top-sellers list all read from the same month aggregate in `public/admin.js`, so they cannot disagree.

**All-time totals.** A «من البداية» card sums the same figures over every order: total sales with the order count, total profit after recorded expenses with the arithmetic shown (`order profit − expenses`), the recorded expense total, and the date of the first order so "since the beginning" is a real date. It uses the dashboard's existing profit model (revenue − product cost − per-unit and per-order overhead − recorded expenses) rather than a second definition. When the numbers are incomplete it says so instead of showing a confident profit: no expenses recorded, orders missing a product cost, or an order list that hit the cap all get an explicit note on the card.

The dashboard loads the last 500 orders and 130 days of visit counters from `GET /api/admin` (`api/admin.js`), so the four months in the picker and the all-time card are computed from real data rather than the 200-order window the list used to fetch. Past 500 orders the all-time card says «الأرقام من آخر 500 طلب بس» instead of quietly under-reporting, and a true all-time total would need a server-side sum.

**In-store AI assistant** ("نحلة رحيق الدار"). A chat widget that answers visitors in Egyptian Arabic from a curated knowledge bank plus live prices. The model is not allowed to invent: it receives the bank and the catalogue and returns structured intents, and the system prompt forbids a price without its unit, any medical or dosage claim, and collecting personal data inside the chat. Sensitive questions are answered verbatim from the bank. Order intent is drafted into the cart, but only the visitor's own submit places the order, and the widget says so.

**Anonymous analytics.** `/api/track` counts visits, add-to-order and WhatsApp clicks as daily counters. No IP addresses, no cookies, no visitor identifiers.

**Newsletter.** `/api/subscribe` validates an email and forwards it to the shop's Telegram chat. Nothing is stored.

**Hardening.** `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on every response, `X-Frame-Options: DENY` and `no-store` on the dashboard, a constant-time password compare, per-IP and global login lockouts stored in Postgres so they survive Worker restarts, and a deliberate delay on a failed login.

---

## Tech stack

| Layer | What it actually is |
| --- | --- |
| Front end | Plain HTML, CSS and vanilla JavaScript in `public/`. No framework, no bundler, no build step. |
| Runtime | Cloudflare Workers with `nodejs_compat`, serving `public/` through the `ASSETS` binding and routing `/api/*` and `/admin*` to the Worker first (`wrangler.jsonc`). |
| API | Six handlers in `api/`, written against a small `(req, res)` shape and adapted to `fetch` by a shim in `worker/worker.js`. The same handlers run under the local dev server. |
| Database | PostgreSQL. Neon serverless over HTTP in production (`@neondatabase/serverless`), plain `pg` in a Node environment, and PGlite for tests. The schema is created on demand from `lib/store.js`. |
| Assistant | Any OpenAI-compatible chat-completions endpoint, or Gemini, chosen by `ASSISTANT_PROVIDER` and `ASSISTANT_MODEL` over plain `fetch`. |
| Notifications | Telegram Bot API. |
| Tests | `node:test` with PGlite, 13 suites under `test/`. |
| Tooling | Wrangler 4, Node 20 or newer. |

---

## Project structure

```
.
├── api/                  One handler per endpoint
│   ├── order.js          POST /api/order       validate, price, store, notify
│   ├── assistant.js      POST /api/assistant   grounded chat
│   ├── admin.js          /api/admin            dashboard API, password-gated
│   ├── prices.js         GET  /api/prices      current selling prices
│   ├── track.js          POST /api/track       anonymous daily counters
│   └── subscribe.js      POST /api/subscribe   newsletter to Telegram
├── lib/                  Domain logic, shared by the handlers and the tests
│   ├── catalog.js        The single source of prices
│   ├── order.js          Validation, pricing, idempotency hash
│   ├── store.js          Postgres schema and queries
│   ├── knowledge.js      Loads the assistant's knowledge bank
│   ├── notify.js         Telegram delivery
│   ├── phone.js          Egyptian and Saudi phone normalisation
│   ├── service.js        Order placement and the retry queue
│   ├── staging.js        Preview mode, reads live prices
│   └── runtime.js        Environment check
├── worker/worker.js      Worker entry: routes, security headers, store wiring
├── public/               The storefront, served as static assets
│   ├── index.html        The RTL page
│   ├── app.js            Catalogue, cart, checkout, live prices
│   ├── assistant.js      Chat widget
│   ├── assistant-order.js Order maths shared by the widget and the tests
│   ├── admin.html        Dashboard shell
│   ├── admin.js          Dashboard client
│   ├── styles.css        Storefront styles
│   ├── skin.css          v7 skin on top of styles.css: layout, cards, forms, motion
│   ├── intro.js          The once-per-session intro
│   ├── assets/           Brand marks, product cut-outs, hero art, OG image
│   └── fonts/            Self-hosted Cairo and Amiri woff2 files
├── data/knowledge-bank.json  Everything the assistant is allowed to say
├── test/                 node:test suites and a local dev server
├── docs/screenshots/     Images used in this README
└── wrangler.jsonc        Worker configuration
```

---

## Running locally

```bash
npm ci
npm test
```

The dev server needs no database and no credentials. It runs the real handlers against an in-memory PGlite database and a fake Telegram client:

```bash
node test/devserver.js ok 8123
# store on http://localhost:8123
```

Or run it under the real Workers runtime, which needs the secrets below:

```bash
npx wrangler dev
```

---

## Configuration

Production reads its configuration from Worker secrets and variables. Nothing is committed to this repository.

| Name | Required | What it does |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. Without it the API answers `503`. |
| `TELEGRAM_BOT_TOKEN` | yes | Bot that receives new orders and newsletter signups. |
| `TELEGRAM_CHAT_ID` | yes | Chat the shop listens on. |
| `ADMIN_PASSWORD` | yes | Dashboard password, 12 characters or more. |
| `ASSISTANT_API_KEY` | for the assistant | Key for the assistant provider. |
| `ASSISTANT_PROVIDER` | no | `openai` (default) or `gemini`. |
| `ASSISTANT_MODEL` | no | Model name for the provider. |
| `ASSISTANT_BASE_URL` | no | Override the provider base URL. |
| `PRICES_API` | no | Read prices from another deployment, used by the preview worker. |
| `ORDER_STAGING` | no | `1` runs the whole order flow without writing to the database or notifying anyone. Preview only. |

Set them once with Wrangler; they survive every deploy:

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put ASSISTANT_API_KEY
```

---

## Deployment

```bash
npm ci
npx wrangler login                 # or CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID
npx wrangler deploy                # publishes the "store" worker from wrangler.jsonc
```

The Worker name, the assets directory and the `run_worker_first` routes live in `wrangler.jsonc`. A deploy to the same account and name keeps the existing secrets and the live URL.

### Stage

`env.stage` in `wrangler.jsonc` is a separate worker, `store-stage`, with its own URL:

```bash
npm run dev:stage                  # local, on http://localhost:8787
npm run deploy:stage               # publishes "store-stage", never "store"
```

It runs with `ORDER_STAGING=1`: an order is validated and priced, but not stored and not sent to Telegram. Prices come from the live `store` worker through the `PRICES_API` service binding, so both workers must be in the same Cloudflare account. Without secrets, `/admin` and the newsletter answer `503`, and so does the assistant until you run `npx wrangler secret put ASSISTANT_API_KEY --env stage`. Never point stage at the production `DATABASE_URL` or Telegram chat: the dashboard and the newsletter do not check `ORDER_STAGING`.

### Release flow

1. Push work to `stage`. GitHub Actions runs the tests and deploys `store-stage`.
2. Try it on the stage URL.
3. Merge `stage` into `main` with a merge commit. The tests run again and `store` (production) is deployed.

The workflow is `.github/workflows/deploy.yml`. It needs two repository secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; without them it only runs the tests.

---

## Notes on this repository

- No secrets, keys or tokens are in this tree, and no `node_modules` or build output. The only key-shaped strings are fixtures in `test/`.
- The dashboard is protected by `ADMIN_PASSWORD` on the server. Its client code being public gives nothing away: every admin request is authorised in `api/admin.js` before it touches data.
- The Arabic notes for the shop owner are in [README-AR.md](README-AR.md).

---

Built by [Hussein Salah](https://github.com/codebyhussein) · [store.raheeq.workers.dev](https://store.raheeq.workers.dev)
