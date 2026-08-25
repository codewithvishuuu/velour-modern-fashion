# VELOUR

**VELOUR | Modern Fashion** — a production-ready fashion e-commerce application built with Next.js and [InsForge](https://insforge.dev): real accounts, a Postgres-backed catalog and order system, trusted server-side pricing, and live PayPal payments.

Live website: **https://n5qeuai3.insforge.site**

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![React](https://img.shields.io/badge/React-19-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Screenshots

| | |
|---|---|
| ![Homepage](docs/screenshots/homepage.png) | ![Women's listing](docs/screenshots/womens-listing.png) |
| *Homepage* | *Women's listing with URL-driven filters* |
| ![Product detail](docs/screenshots/detail.png) | ![Cart](docs/screenshots/cart.png) |
| *Product detail* | *Cart with free-shipping meter* |

<p align="center">
  <img src="docs/screenshots/checkout.png" alt="Checkout" width="600"><br>
  <em>Checkout with server-computed order summary</em>
</p>

<p align="center">
  <img src="docs/screenshots/mobile-homepage.png" alt="Mobile homepage" width="300"><br>
  <em>Mobile — fully responsive from 360px to 2560px</em>
</p>

---

## Features

- **Accounts** — email/password sign-up with OTP email verification, sign-in/out, Google OAuth (PKCE), password reset, profile management
- **Catalog** — men's and women's listings, URL-driven filters and sorting, search overlay and `/search` page, product detail pages with gallery and size selection, related products, featured / new / trending sections
- **Wishlist** — client-persisted wishlist
- **Cart** — persistent shopping bag with free-shipping threshold meter and cart drawer
- **Trusted checkout** — orders are priced entirely server-side from database prices; the browser can never set an amount
- **PayPal payments (live)** — full Orders API v2 flow with server-side capture, amount/currency verification, and webhook reconciliation
- **Order history & cancellation** — customers track orders in `/profile` and can cancel eligible orders under a strict state machine
- **Transactional email** — order confirmation/cancellation emails with idempotent delivery logging, plus scheduled abandoned-cart reminders
- **Polished UI** — custom CSS design system (no UI framework), reduced-motion support, keyboard-accessible overlays, ARIA labelling, responsive down to 360px

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js](https://nextjs.org) 16 (App Router, Turbopack), React 19 |
| Language | TypeScript 5 |
| Backend | [InsForge](https://insforge.dev) — Postgres, auth, storage, edge functions, schedules, transactional email |
| SDK | `@insforge/sdk` |
| Payments | PayPal Orders API v2 (REST) |
| Styling | Custom CSS design system (`app/globals.css`), `next/font/google` (Cormorant Garamond + Inter) |
| Images | `next/image` with WebP output |

## Architecture

```mermaid
flowchart LR
    B[Browser] -->|Server Actions / RSC| N[Next.js app]
    N -->|anon key + RLS| DB[(InsForge Postgres)]
    N -->|admin key, guarded writes| DB
    N -->|Orders API v2, server-side| PP[PayPal]
    PP -->|webhook POST| N
    F[Scheduled edge function] -->|admin client| DB
```

All privileged work (pricing, PayPal calls, payment confirmation) happens in server-only modules (`lib/paypal.ts` is marked `"server-only"` and enforced at build time). The browser only ever sends product references and shipping details — never prices.

### Authentication

Implemented on top of InsForge Auth:

- Email/password sign-up with OTP verification and password reset via emailed code
- Google OAuth using PKCE; the code verifier is created and stored server-side in an httpOnly cookie and never touches client JavaScript
- Sessions use httpOnly refresh cookies on the app's own domain, restored through the same-origin `/api/auth/refresh` route
- All mutations run as Server Actions (`lib/auth-actions.ts`); client components only read results

### Catalog

Products live in Postgres and are served through `lib/catalogue.ts` / `lib/api.ts`. Filtering and sorting state lives in the URL so any view is shareable:

```
/women?sub=dresses&sort=price-low
/men?sub=jackets&sort=newest
```

Supported sort values: `featured`, `price-low`, `price-high`, `newest`.

A local import pipeline (`import-listings.mjs`, run via `npm run import-listings`) regenerates `lib/generated-products.ts` from CSV + images — it is not part of the public repository.

### Cart & Checkout

- Cart persists client-side (`localStorage`) and syncs to the account when signed in
- On checkout the server authenticates the caller, re-reads authoritative product prices from the database, recomputes line totals / subtotal / shipping / total, and inserts the order itself — direct client inserts are blocked at the database level (see Security)

### PayPal Payment Flow

```mermaid
sequenceDiagram
    participant C as Customer
    participant A as VELOUR server
    participant P as PayPal

    C->>A: Pay with PayPal (order id)
    A->>P: Create PayPal order (amount = stored DB total)
    P-->>A: Approval URL
    A-->>C: Redirect to PayPal approval
    C->>P: Approves payment
    P-->>C: Redirect back to /payment/return
    C->>A: Return page requests capture
    A->>P: Capture (server-side)
    P-->>A: Capture result (id, amount, currency)
    A->>A: Verify amount + currency + order state
    A->>A: Mark order paid/confirmed (guarded write)
    P--)A: PAYMENT.CAPTURE.COMPLETED webhook (async reconciliation)
```

Key properties:

- The payment amount always comes from the database order row, never the client
- The PayPal order id used for capture is the one stored on the VELOUR order during approval, never a client-supplied value
- Capture is idempotent: repeated captures, replays, or webhook races are no-ops against the `pending/unpaid → confirmed/paid` transition
- Declines and unverifiable captures leave the order pending/unpaid
- **All PayPal credentials remain server-side.** `PAYPAL_CLIENT_ID` / `PAYPAL_CLIENT_SECRET` are read only inside server-only modules and never reach the browser

### Webhook & Verification Model

`POST /api/webhooks/paypal` receives PayPal events and is **POST-only**:

1. Every delivery is verified against PayPal's official `verify-webhook-signature` API using `PAYPAL_WEBHOOK_ID`
2. Unverifiable events are rejected (HTTP 400) and never applied
3. Processing is idempotent — duplicates are no-ops
4. Captured amounts and currency are re-checked against the database total before any reconciliation

### Orders & Account

- `/profile` shows order history and status
- Customers may cancel pending/paid orders; the allowed transition is enforced by a database trigger plus tight RLS policies (users can never move an order to shipped/delivered or otherwise rewrite status)

### Email System

- Order confirmation and cancellation templates rendered server-side (`lib/emails/templates.ts`)
- Every send attempt is logged in an `email_logs` table keyed by `(email_type, reference_id)` so retries never duplicate mail
- An InsForge edge function (`functions/abandoned-cart-reminder.ts`) sends up to two abandoned-cart reminders per abandonment cycle (~2h and ~24h), gated by idempotent timestamps

> Note: the `/contact` page form currently performs client-side validation only and does **not** submit to a backend — it is presentational.

## Getting Started

Prerequisites:

- Node.js 20+
- An [InsForge](https://insforge.dev) project (database, auth, storage)
- A [PayPal Developer](https://developer.paypal.com) application (use sandbox locally)

```bash
npm install

# configure .env.local (see table below)

npx -y @insforge/cli link                        # link your InsForge project
npx -y @insforge/cli db migrations up --all      # apply schema migrations

npm run dev                                      # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start
```

Other scripts: `npm run lint` (ESLint).

## Environment Variables

Copy `.env.example` to `.env.local` and fill in values. Names and purposes only — **never commit real values**.

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_INSFORGE_BASE_URL` | public | InsForge backend URL |
| `NEXT_PUBLIC_INSFORGE_ANON_KEY` | public | InsForge anon key (client-safe by design; access controlled by RLS) |
| `INSFORGE_API_KEY` | **server-only** | InsForge admin key — used exclusively in guarded, server-side writes |
| `PAYPAL_CLIENT_ID` | **server-only** | PayPal REST client ID |
| `PAYPAL_CLIENT_SECRET` | **server-only** | PayPal REST client secret — must never be exposed client-side |
| `PAYPAL_ENVIRONMENT` | **server-only** | `sandbox` or `live` |
| `PAYPAL_WEBHOOK_ID` | **server-only** | Webhook ID used to verify PayPal webhook signatures |
| `NEXT_PUBLIC_APP_URL` | public | Canonical app origin used for PayPal return/cancel URLs and webhooks |

## Database Migrations

Schema lives in [`migrations/`](migrations) and is applied with the InsForge CLI:

```bash
npx -y @insforge/cli db migrations new <name>   # create a migration
npx -y @insforge/cli db migrations up --all     # apply pending migrations
```

Highlights: order-cancellation hardening (guard trigger + tightened policies), payment fields for the PayPal Orders API, removal of direct order-insert grants, transactional-email idempotency tables, and abandoned-cart tracking.

## Deployment

VELOUR deploys to InsForge hosting from the project root:

```bash
npx -y @insforge/cli deployments deploy .
```

Persistent environment variables are configured once through the InsForge deployments environment configuration and applied automatically to every deployment. Edge functions deploy separately:

```bash
npx -y @insforge/cli functions deploy abandoned-cart-reminder --file functions/abandoned-cart-reminder.ts
```

## Project Structure

```
app/                  # App Router pages, layouts, API route handlers
components/           # Navbar, Footer, ProductCard, overlays, forms, etc.
lib/                  # Auth, catalogue, cart store, pricing, PayPal client,
                      # email templates, InsForge clients (public/server/admin)
functions/            # InsForge edge functions (abandoned-cart reminders)
migrations/           # SQL schema migrations
public/images/        # Product & editorial imagery
proxy.ts              # Proxy/middleware entry
insforge.toml         # InsForge project configuration
next.config.ts        # Image optimization config
package.json
```

## Security Notes

- **No client-trusted money.** Prices, totals, and shipping are computed server-side; clients cannot insert orders directly (insert grants removed + RLS).
- **Guarded writes.** Payment-related updates are constrained by `status='pending' AND payment_status='unpaid'`, making the paid transition idempotent.
- **RLS everywhere.** Row-level security scopes order reads/writes to their owners; sensitive tables (e.g., email logs) have no user policies at all.
- **Secret isolation.** PayPal and admin credentials exist only in server-only modules, enforced with `"server-only"` imports at build time.
- **Webhook verification.** Every PayPal webhook delivery is signature-verified before processing.

## Contributing

Issues and pull requests are welcome. For significant changes, please open an issue first to discuss what you would like to change. Run `npm run lint` and `npm run build` before submitting.

## License

Released under the [MIT License](LICENSE).
