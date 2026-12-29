# VELOUR — Modern Fashion E-Commerce

A production-ready fashion e-commerce application built with Next.js, Supabase, and PayPal. It includes a responsive storefront, authentication, a database-backed catalogue, server-priced checkout, order history, and payment webhooks.

**Live Demo:** [https://velour-modern-fashion.vercel.app](https://velour-modern-fashion.vercel.app)

![VELOUR storefront](docs/screenshots/homepage.png)

## Features

- Responsive storefront with men's and women's collections, search, filters, and sorting
- Product detail pages with image gallery and size selection
- Persistent shopping bag with free-shipping meter
- Email/password authentication with OTP verification, password reset, and Google OAuth
- Server-side order pricing and PayPal Orders API checkout
- Order history and cancellation with owner-only Row Level Security
- Transactional emails via Resend (optional) with idempotent delivery logs
- Scheduled abandoned-cart reminders secured with a cron secret

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Actions, Route Handlers) |
| UI | React 19, custom CSS design system |
| Language | TypeScript 5 |
| Database | Supabase Postgres with Row Level Security |
| Auth | Supabase Auth (`@supabase/ssr`) |
| Storage | Supabase Storage (public `product-images` bucket) |
| Payments | PayPal Orders API v2 |
| Email | Resend API (optional) |
| Deployment | Vercel (with Vercel Cron) |

## Architecture

The repository is split into a `frontend/` folder deployed on Vercel and a `backend/` folder containing the Supabase database definitions. In production, Vercel runs the Next.js App Router pages and server-side API routes; Supabase provides managed Postgres, authentication, and file storage.

```text
.
├── frontend/                     Next.js app — Vercel Root Directory
│   ├── app/                      App Router pages and layouts
│   │   └── api/                  Server route handlers
│   │       ├── auth/callback/    Supabase OAuth PKCE callback
│   │       ├── search/           Catalogue search endpoint
│   │       ├── webhooks/paypal/  PayPal webhook verification
│   │       └── cron/abandoned-cart/  Protected reminder job
│   ├── components/               Reusable UI components
│   ├── lib/                      Auth, cart, pricing, payments, email, catalogue
│   │   └── supabase/             Browser, server, admin, and public clients
│   ├── public/                   Static assets and product imagery
│   ├── proxy.ts                  Supabase session refresh
│   ├── next.config.ts            Next.js image configuration
│   ├── package.json              Frontend dependencies and scripts
│   └── vercel.json               Vercel Cron schedule
├── backend/
│   └── supabase/
│       ├── schema.sql            Tables, RLS policies, trigger, storage bucket
│       └── seed.sql              Starter product catalogue
├── docs/                         Screenshots and documentation assets
├── .gitignore
├── README.md
└── LICENSE
```

**Frontend (`frontend/`):** Next.js App Router UI, API route handlers, server actions, Supabase clients, static assets, and deployment configuration.

**Backend (`backend/`):** Supabase SQL definitions for the database schema, Row Level Security, storage bucket, and seed data. Apply these in the Supabase SQL Editor; they are not bundled with the Vercel deployment.

Privileged operations such as pricing, payment confirmation, and email delivery run only in server-side modules using the Supabase service-role key. Browser code uses the public anon key and is constrained by Row Level Security.

## Local Setup

Requirements: Node.js 20+, npm, and a Supabase project.

```bash
git clone https://github.com/codewithvishuuu/velour-modern-fashion.git
cd velour-modern-fashion/frontend
npm install
cp .env.example .env.local
```

Fill in `frontend/.env.local`, then initialize Supabase from the repository root:

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In the SQL Editor, run `backend/supabase/schema.sql`, then `backend/supabase/seed.sql`.
3. In Authentication → Providers, enable Email and set the OTP length to 6.
4. In Authentication → Email Templates, include `{{ .Token }}` in the confirm-signup and reset-password templates.
5. Copy the project URL, anon key, and service-role key into `frontend/.env.local`.

Start the development server from `frontend/`:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Available scripts (run inside `frontend/`):

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Create a production build |
| `npm run start` | Run the production build |
| `npm run lint` | Run ESLint |

## Environment Variables

Copy `frontend/.env.example` to `frontend/.env.local` and configure the same variables in Vercel for production.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon key, protected by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Supabase service-role key for privileged server operations |
| `PAYPAL_CLIENT_ID` | Server only | PayPal REST client ID |
| `PAYPAL_CLIENT_SECRET` | Server only | PayPal REST client secret |
| `PAYPAL_ENVIRONMENT` | Server only | `sandbox` or `live` |
| `PAYPAL_WEBHOOK_ID` | Server only | PayPal webhook ID used to verify signatures |
| `NEXT_PUBLIC_APP_URL` | Public | App origin used for redirects, email links, and OAuth callbacks |
| `RESEND_API_KEY` | Server only, optional | Resend API key for transactional email |
| `EMAIL_FROM` | Server only, optional | Verified sender address for transactional email |
| `CRON_SECRET` | Server only | Bearer secret protecting `/api/cron/abandoned-cart` |

## Deployment

The live site runs on Vercel:

- Production URL: [https://velour-modern-fashion.vercel.app](https://velour-modern-fashion.vercel.app)
- **Vercel Root Directory: `frontend`** (Project Settings → Build & Deployment → Root Directory)
- PayPal webhook: `https://velour-modern-fashion.vercel.app/api/webhooks/paypal` (`PAYMENT.CAPTURE.COMPLETED`)
- Supabase Auth Site URL: `https://velour-modern-fashion.vercel.app`
- Supabase redirect URL: `https://velour-modern-fashion.vercel.app/api/auth/callback`
- Vercel Cron: `GET /api/cron/abandoned-cart` daily at 09:00 UTC (from `frontend/vercel.json`)

> **Required when deploying this structure:** set Vercel's Root Directory to `frontend` before the next deployment so Vercel finds `package.json`, `vercel.json`, and the Next.js app. The `backend/supabase` SQL files stay in the repository for Supabase and are not part of the Vercel build.

## License

Released under the [MIT License](LICENSE).
