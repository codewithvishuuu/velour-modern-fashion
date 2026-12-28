# VELOUR

**VELOUR | Modern Fashion** — a production-ready fashion e-commerce application built with Next.js and [Supabase](https://supabase.com): real accounts, a Postgres-backed catalog and order system, trusted server-side pricing, and live PayPal payments.

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![React](https://img.shields.io/badge/React-19-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth%20%2B%20Storage-3ecf8e)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Screenshots

| | |
|---|---|
| ![Homepage](docs/screenshots/homepage.png) | ![Women's listing](docs/screenshots/womens-listing.png) |
| *Homepage* | *Women's listing with URL-driven filters* |
| ![Product detail](docs/screenshots/detail.png) | ![Cart](docs/screenshots/cart.png) |
| *Product detail* | *Cart with free-shipping meter* |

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
| Runtime / hosting | [Vercel](https://vercel.com) — Next.js UI + API route handlers |
| Database | [Supabase Postgres](https://supabase.com/database) with Row Level Security |
| Auth | Supabase Auth (`@supabase/ssr` cookie sessions) |
| Storage | Supabase Storage (public `product-images` bucket) |
| SDK | `@supabase/supabase-js` + `@supabase/ssr` |
| Payments | PayPal Orders API v2 (REST) |
| Email | [Resend](https://resend.com) REST API (optional; server-only) |
| Styling | Custom CSS design system (`app/globals.css`), `next/font/google` (Cormorant Garamond + Inter) |
| Images | `next/image` with WebP output |

## Architecture

**Vercel runs the Next.js frontend and all server code.** **Supabase stores the data and manages auth and file storage.** There are no separate Supabase Edge Functions; the abandoned-cart job is a Next.js route handler triggered by Vercel Cron.

```mermaid
flowchart LR
    B[Browser] -->|Server Actions / RSC| V[Vercel: Next.js app]
    V -->|anon key + RLS| DB[(Supabase Postgres)]
    V -->|service-role key, server-only| DB
    V -->|Auth API| AU[Supabase Auth]
    V -->|public bucket URLs| ST[Supabase Storage]
    V -->|Orders API v2, server-side| PP[PayPal]
    PP -->|webhook POST| V
    VC[Vercel Cron] -->|CRON_SECRET| V
    V -->|Resend API| EM[Resend]
```

All privileged work (pricing, PayPal calls, payment confirmation, admin reads/writes, cron) happens in server-only modules (`lib/supabase/admin.ts`, `lib/emails/sender.ts`, `lib/paypal.ts` use `import "server-only"`). The browser only ever sends product references and shipping details — never prices.

### Authentication

Implemented on top of Supabase Auth:

- Email/password sign-up with 6-digit OTP verification and password reset via emailed code
- Google OAuth using PKCE; the verifier is stored server-side in a cookie and exchanged at `/api/auth/callback`
- Sessions are stored in cookies on the app's own domain via `@supabase/ssr`
- `proxy.ts` refreshes the session server-side on page requests
- All mutations run as Server Actions (`lib/auth-actions.ts`); client components only read results

### Catalog

Products live in Supabase Postgres (`public.products`) and are served through `lib/catalogue.ts` / `lib/api.ts`. If Supabase is not configured (or a read fails), `lib/api.ts` falls back to the committed local catalogue so offline builds still work. Filtering and sorting state lives in the URL so any view is shareable:

```
/women?sub=dresses&sort=price-low
/men?sub=jackets&sort=newest
```

Supported sort values: `featured`, `price-low`, `price-high`, `newest`.

> Checkout always reads authoritative prices from the `products` table. Apply `supabase/seed.sql` (or insert your own rows) after the schema so checkout can price products.

### Cart & Checkout

- Cart persists client-side (`localStorage`) and syncs to `public.carts` when signed in
- On checkout the server authenticates the caller, re-reads authoritative product prices from the database, recomputes line totals / subtotal / shipping / total, and inserts the order via the service-role key — direct client inserts are blocked at the database level (see Security)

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
- Customers may cancel pending/confirmed orders; the allowed transition and immutable fields are enforced by a database trigger (`guard_order_cancellation`) plus tight RLS policies

### Email System

- Order confirmation and cancellation templates rendered server-side (`lib/emails/templates.ts`)
- Every send attempt is logged in `public.email_logs`, keyed by `(email_type, reference_id)`, so retries never duplicate mail
- `app/api/cron/abandoned-cart/route.ts` (Vercel Cron, once daily on Hobby) sends up to two abandoned-cart reminders per abandonment cycle (~2h and ~24h), gated by idempotent timestamps. It requires `CRON_SECRET`.
- Delivery uses Resend (`RESEND_API_KEY`, `EMAIL_FROM`). Without it, emails are recorded as failed with code `EMAIL_SERVICE_UNAVAILABLE`; orders and payments are unaffected.

> Note: the `/contact` page form currently performs client-side validation only and does **not** submit to a backend — it is presentational.

## Getting Started

Prerequisites:

- Node.js 20+
- A [Supabase](https://supabase.com) project (Free tier works)
- A [PayPal Developer](https://developer.paypal.com) application (use sandbox locally)

### 1. Create the Supabase project and apply the schema

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql). This creates `products`, `carts`, `orders`, `email_logs`, `cart_abandonments`, RLS policies, the order-cancellation trigger, and the public `product-images` storage bucket.
3. Run [`supabase/seed.sql`](supabase/seed.sql) to load the starter catalogue into `products` (or insert your own rows).
4. In **Project Settings → API**, copy the Project URL, `anon` key, and `service_role` key.

### 2. Configure Supabase Auth

In **Authentication**:

- **Providers → Email**: enabled. Set **Email OTP Length** to 6 (the login UI expects a 6-digit code).
- **Email Templates → Confirm signup** and **Reset password**: include `{{ .Token }}` in the template body so users receive the 6-digit code (e.g. `Your VELOUR code is {{ .Token }}`).
- **Providers → Google** (optional): enable and add your Google OAuth client ID/secret. Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
- **URL Configuration**:
  - Site URL: `http://localhost:3000` locally, your production origin on Vercel.
  - Redirect URLs: `http://localhost:3000/api/auth/callback`, `https://<your-domain>/api/auth/callback`, and `http://localhost:3000/**` / `https://<your-domain>/**` as needed by Supabase email links.

### 3. Configure Storage

`schema.sql` creates the public-read `product-images` bucket (5 MB/image, JPEG/PNG/WebP/AVIF). Upload product images from **Storage** (or with the service-role key). Public URLs look like:

```
https://<project-ref>.supabase.co/storage/v1/object/public/product-images/<file>
```

Store those URLs in `products.images` as `{"primary": "...", "hover": "..."}`. No anonymous write policy is created.

### 4. Run locally

```bash
npm install
cp .env.example .env.local     # fill in values (see table below)
npm run dev                    # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start
```

Other scripts: `npm run lint` (ESLint).

## Environment Variables

Copy `.env.example` to `.env.local` (local) and add the same variables in **Vercel → Project → Settings → Environment Variables** (Production/Preview/Development). Never commit real values.

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon key (client-safe; access controlled by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server-only** | Supabase service-role key — bypasses RLS; used only in guarded server-side code |
| `PAYPAL_CLIENT_ID` | **server-only** | PayPal REST client ID |
| `PAYPAL_CLIENT_SECRET` | **server-only** | PayPal REST client secret — must never be exposed client-side |
| `PAYPAL_ENVIRONMENT` | **server-only** | `sandbox` or `live` |
| `PAYPAL_WEBHOOK_ID` | **server-only** | Webhook ID used to verify PayPal webhook signatures |
| `NEXT_PUBLIC_APP_URL` | public | Canonical app origin used for PayPal return/cancel URLs, email links, and OAuth |
| `RESEND_API_KEY` | **server-only** | Optional Resend API key for transactional email |
| `EMAIL_FROM` | **server-only** | Optional verified sender, e.g. `VELOUR <orders@yourdomain.com>` |
| `CRON_SECRET` | **server-only** | Bearer secret protecting `/api/cron/abandoned-cart`; Vercel Cron sends it automatically |

## Database Schema

Everything lives in [`supabase/schema.sql`](supabase/schema.sql) (plus [`supabase/seed.sql`](supabase/seed.sql)). Apply by pasting into the Supabase SQL Editor, or with the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Highlights:

- `products` — public read-only catalog (id, name, category, price, sizes, images JSONB, flags)
- `carts` — per-user cart lines, unique on `(user_id, product_id, size)`, owner-only RLS
- `orders` — server-created orders with PayPal fields; RLS allows owners to read and cancel only; `guard_order_cancellation` blocks illegal transitions and protects immutable/money fields
- `email_logs` — idempotent email audit log, no user policies/grants
- `cart_abandonments` — reminder cycle state, no user policies/grants
- Storage bucket `product-images` — public read, no anon writes

## Deployment (Vercel + Supabase)

Vercel hosts only the Next.js app (UI + API routes). Supabase stays the managed backend.

1. Push this repository to GitHub.
2. In Vercel, **Add New → Project** and import the repository (framework preset: Next.js; no build overrides needed).
3. Add the environment variables from the table above for Production, Preview, and Development. Set `NEXT_PUBLIC_APP_URL` to your production origin (e.g. `https://your-domain.vercel.app`).
4. Deploy (`npx vercel --prod` or via the dashboard).
5. Update Supabase Auth **Site URL** and **Redirect URLs** to include your Vercel production domain (and preview domains if needed).
6. In the PayPal Developer Dashboard, create/update the webhook endpoint:
   - URL: `https://<your-domain>/api/webhooks/paypal`
   - Event: `PAYMENT.CAPTURE.COMPLETED`
   - Put the webhook ID in `PAYPAL_WEBHOOK_ID` and redeploy.
7. Cron: [`vercel.json`](vercel.json) schedules `GET /api/cron/abandoned-cart` daily at 09:00 UTC. On the Vercel Hobby plan, cron jobs can run at most once per day; reminder thresholds (~2h/~24h) are evaluated against the actual run time, and duplicate runs are safe. Ensure `CRON_SECRET` is set in Vercel. Manual runs:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/abandoned-cart
```

## Project Structure

```
app/                  # App Router pages, layouts, API route handlers
  api/auth/callback/  # OAuth PKCE code exchange
  api/cron/abandoned-cart/ # Cron-triggered abandoned-cart reminders
  api/webhooks/paypal/# PayPal webhook receiver
components/           # Navbar, Footer, ProductCard, overlays, forms, etc.
lib/                  # Auth, catalogue, cart store, pricing, PayPal client,
                      # email sender/templates, Supabase clients (browser/server/admin/public)
supabase/             # schema.sql (tables, RLS, trigger, storage) + seed.sql
public/images/        # Product & editorial imagery
proxy.ts              # Session refresh proxy (Next.js 16 middleware)
vercel.json           # Vercel Cron schedule
next.config.ts        # Image optimization config
package.json
```

## Security Notes

- **No client-trusted money.** Prices, totals, and shipping are computed server-side; clients cannot insert orders directly (no INSERT policy or grant + RLS).
- **Guarded writes.** Payment-related updates are constrained by `status='pending' AND payment_status='unpaid'`, making the paid transition idempotent.
- **RLS everywhere.** Row-level security scopes order and cart access to owners; `email_logs` and `cart_abandonments` have no user policies and no anon/authenticated grants.
- **Secret isolation.** Supabase service-role, PayPal, Resend, and cron secrets exist only in server-only modules, enforced with `"server-only"` imports at build time.
- **Webhook verification.** Every PayPal webhook delivery is signature-verified before processing.
- **Cron protection.** `/api/cron/abandoned-cart` fails closed when `CRON_SECRET` is missing and requires a constant-time bearer match.

## Contributing

Issues and pull requests are welcome. For significant changes, please open an issue first to discuss what you would like to change. Run `npm run lint` and `npm run build` before submitting.

## License

Released under the [MIT License](LICENSE).
