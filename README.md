# Spark'd Sazon

Diana's coach recipe and macro mini app.

Diana uploads her own recipes by category (breakfast, lunch, dinner, snacks) in a coach
control panel. Her clients already know their daily calorie and macro targets: they enter
those targets, set how many breakfasts, lunches, dinners, and snacks they eat, and pick
meals from three menu tabs — **Breakfasts**, **Lunch / Dinners**, and **Snacks**. A chosen
recipe is scaled to that meal's share of the day, and the macros still remaining are
redistributed across the meals left that day. Wake up, pick a breakfast, eat exactly that
portion; come back later and pick a lunch the same way.

Nutra Vida's food logger is kept, not cut: food search, AI describe, barcode scan, and
quick add stay in the app for off-menu food. Logged food and chosen Sazon recipes share
one daily macro ledger, so anything a client logs comes out of the same remaining macros
the recipe menu redistributes across the meals left that day. Progress, Metrics, weight,
activity, and Apple Health are also kept. Whether the subscription/paywall stays is still
undecided, and the rest of the keep-or-cut list is being decided separately — nothing was
removed in this foundation port.

## Status: foundation port, features not built yet

This repo is a clean snapshot port of the Nutra Vida app
(`hellojakesmith/GetSparkd-Eating`, `main` at
`10a08e87a72007e002143898cde1c2496ad1cb3a`), created 2026-12-10 as the starting point.
History was deliberately not copied. The original repo is untouched.

The port was disconnected from Nutra Vida production before the first commit:

- No production MongoDB URI or credentials (seed scripts that hardcoded one now fall back to
  `mongodb://localhost:27017/sparkd-sazon`, and the server reads `MONGODB_URI` from the env).
- No production API URL: the frontend reads `VITE_API_URL`, defaulting to
  `http://localhost:8000/api/v1`.
- Nutra Vida Stripe product/price IDs replaced with `sparkd_sazon_product_*` /
  `sparkd_sazon_price_*` placeholders (relationships between them preserved); the hardcoded
  coupon fallback removed, so coupons fail closed unless `COUPON_CODE` is set.
- Sentry and Mixpanel are env-gated and no-op when unset. No Vercel project linkage
  (`vercel.json` is only SPA routing). iOS associated-domain entitlement removed.
- Identity: display name **Spark'd Sazon**, bundle/app ID `com.getsparkd.sazon`
  (Capacitor, Xcode project, Info.plist, StoreKit), packages `sparkd-sazon` /
  `sparkd-sazon-backend`. Internal code identifiers, screens, legal pages, and marketing
  assets still carry Nutra Vida naming until the new UI replaces them.

**Inherited and working as a foundation:** React + Vite + TypeScript + Tailwind/Radix UI,
Capacitor iOS shell, Node/Express + Mongoose backend, JWT auth (register/login/refresh,
biometric unlock), user profiles/settings, the food logger (search, AI describe, barcode
scan, quick add), Recipe/Meal/food models and routes, Progress/Metrics, weight and
activity, Apple Health, AI provider plumbing, Stripe and Apple IAP plumbing, email
(Resend), i18n.

**Still to build (the actual Spark'd Sazon product):**

1. Coach control panel: Diana uploads/edits recipes by category, with ingredients tagged so
   portions can scale (protein / carb / fat / fixed) instead of scaling the whole recipe.
2. Client setup: known daily targets (calories, protein, carbs, fat) and meal quantities.
3. Today screen: meal slots with reserved macro budgets, remaining macros at a glance.
4. Three-tab menu (Breakfasts, Lunch / Dinners, Snacks) with portions scaled per client.
5. Macro engine: reserve a budget per meal slot, deduct actuals on selection, redistribute
   what's left across remaining slots on add/swap/remove — on the same daily ledger as the
   kept food logger, so off-menu logged food reduces what the remaining meals get.
6. Apply the keep-or-cut decisions for the other inherited Nutra Vida surfaces once they are
   settled (food logger, Progress, Metrics, weight, activity, and Apple Health are kept;
   subscription/paywall undecided), and replace legal/marketing copy and app icon.

Customer-facing design is being done in Figma first.

## Running it

Prereqs: Node 18+, a MongoDB you own (local is fine).

Backend (port 8000):

```bash
cd backend
cp .env.example .env   # then fill in at least MONGODB_URI, JWT_SECRET, JWT_REFRESH_SECRET
npm install
npm run dev            # or: npm start
```

Frontend (port 5173):

```bash
cp .env.example .env   # VITE_API_URL defaults to http://localhost:8000/api/v1
npm install
npm run dev
npm run build          # production build into dist/
npm run ios            # build + Capacitor sync + open Xcode (macOS)
```

## Environment variables

Frontend (`.env`): `VITE_API_URL`, `VITE_STRIPE_PUBLISHABLE_KEY` (only if payments return).

Backend (`backend/.env`, see `backend/.env.example`): `NODE_ENV`, `PORT`, `API_VERSION`,
`MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRE`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRE`,
`CORS_ORIGIN`, `INTERNAL_API_KEY`, `PUBLIC_API_BASE_URL`, `PUBLIC_WEB_URL`, `EMAIL_FROM`,
`RESEND_API_KEY`, `COUPON_CODE` (optional; unset disables coupons).

Optional, inherited integrations — leave unset unless that feature is revived, and use new
Spark'd Sazon values, never Nutra Vida's: `AI_PROVIDER`, `ANTHROPIC_API_KEY`,
`OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `RUNTYPE_API_KEY` and the
`*_RUNTYPE*` flags, `USDA_FDC_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`,
`STRIPE_APP_PRODUCT_ID`, `STRIPE_WEBHOOK_SECRET`, `APPLE_SHARED_SECRET`, `APP_SCHEME`,
`SENTRY_DSN`, `MIXPANEL_TOKEN`.

## Values still needed before this can ship

- A new MongoDB database and `MONGODB_URI`, new JWT/internal secrets.
- A deployed backend URL for `VITE_API_URL` (and `PUBLIC_WEB_URL` / `EMAIL_FROM` domain).
- App Store Connect app + products under `com.getsparkd.sazon` if it ships native
  (StoreKit/IAP IDs here are renamed placeholders), new app icon and legal pages.
- New Stripe/Sentry/Mixpanel/Resend values only if those features are kept.
