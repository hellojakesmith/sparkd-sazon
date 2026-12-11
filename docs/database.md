# Spark'd Sazon database

MongoDB via Mongoose; models in `backend/src/models/` (plus MCP token/audit in
`backend/src/mcp/`). This describes what is implemented, not a wish list.
Boot connects, backfills legacy users (`$unset` of null/'' `referralCode` /
`username`, which would collide on the unique indexes), and builds **all**
model indexes before listening — an index failure is a loud boot failure, not
a runtime surprise. `MONGODB_URI`, `JWT_SECRET` and `JWT_REFRESH_SECRET` are
required to boot.

Tenancy: user-scoped records carry `tenantId`; food/catalog collections are
global. Dates a client plans are `YYYY-MM-DD` strings (the client's date),
never server timestamps.

## Accounts and setup

- **users** — email (unique per tenant), password hash, name, `role`
  (client/coach), `isDemoAccount`, refresh tokens, password-reset hash/expiry
  (select:false), required-at-signup `phoneNumber` (E.164; legacy may lack
  one), optional Instagram handle, marketing-consent record (texts
  opt-in with number/text/version/timestamp/source/IP/UA; email opt-out),
  own `referralCode` (unique, 8 chars), `referredBy` (attribution only —
  never in a client response), `stripeCustomerId` (sparse index),
  `trialUsed` / `trialUsedAt` (the once-per-user 7-day trial; survives
  customer deletion), profile-photo GridFS refs. The embedded
  `users.subscription` is **deprecated: unread and unwritten** —
  subscriptions + coupon redemptions are the truth. No diet preference.
- **userprofiles** — one per (tenant, user), unique. Daily targets
  (`dailyCalories` + macros), meal counts, and `targetsSource`
  (`coach` | `calculated`; absent on pre-calculator profiles = coach).
  Optional calculator inputs (height/weight/age/gender/activity/goal) are
  stored here **only when a calculated setup is saved**; the calculator
  preview writes nothing, and coach insights never read body stats.
  Legacy step/active/exercise/sleep goal fields remain in the schema, unused.
- **usersettings** — one per (tenant, user), unique. **streaks** — per user.

## Menu and foods

- **coachrecipes** — Diana's recipes: category/eligible categories, tagged
  ingredients (protein/carb/fat/fixed, food-database IDs), instructions,
  photo, `status` draft|published (create is always draft; publish validates
  foods first), menu order, `externalId` (unique per coach where a string —
  book+page ID for the seeded menu, so re-seeding is idempotent and
  insert-only by default). Indexes on (status, category, name) and
  (status, eligibleCategories). Macros are computed server-side, never stored
  hand-typed. A recipe whose food vanished is skipped and flagged
  (`unavailable[]` in menu, `broken:true` in the panel), never crashed on.
- **getsparkdfoods** — the verified food database, global, unique `gsId`,
  text/name/barcode indexes. `npm run seed:foods` upserts it (the coach food
  picker is DB-only, so run it; client search merges in-memory `gs-*` foods
  when the DB has no seed).
- **ingredientcatalogs** — canonical ingredient metadata, unique `foodId`:
  aisle, raw/cooked, conversions, retail packages, purchase form/yields,
  grams-only flag (see docs/menu.md).
- **dailyfooddatasets** — global imported dataset (CSV not in repo).
- **recipes** — legacy personal-recipe API kept with the Nutra Vida base; no
  client UI, account deletion still covers it.

## Days, logs, planner

- **sazondayplans** — one per (tenant, user, date), unique; plus (user, date)
  for insights/recents. Selections are **snapshots** (scaled ingredients,
  macros, name, photo, instructions as chosen), so editing/unpublishing a
  recipe never rewrites a planned day. `setupSnapshot` (targets + meal
  counts) is stored at first write and refreshed while the day is
  today/future (or via a setup save carrying the client date); a **past date
  computes from its snapshot**. Absent on pre-snapshot plans, which compute
  from current setup; meal-only days with no plan also use current setup.
- **meals** — logged (off-menu) food, the source of truth, never copied into
  the day plan: food snapshot, quantity, `sazonDate` / `sazonSlotId` (null
  slot = unassigned, still deducted), GridFS photo refs. Indexes
  (tenant, user, timestamp), (tenant, user, sazonDate), (user, sazonDate),
  (user, timestamp).
- **sazonplanners** — one per client, unique (user, tenant): horizon
  1/3/7 days (a legacy 30-day row migrates on read to 7, counts
  re-derived, selections kept), selections with portion counts, recents,
  checked grocery items, setup fingerprint. Current state only — no planner history. Dual
  lunch/dinner dishes pool lunch+dinner occasions; explicit stepper counts
  reserve occasions first.

## Billing (Stripe + our coupons)

Entitlement is one decision (`backend/src/services/entitlement.js`): coach,
or **any** entitled Stripe subscription (active/trialing; `past_due` = no
access), or an unexpired coupon grant. When `PAYWALL_ENABLED=true` it gates
`/sazon`, `/meals`, `/foods`, `/ai` and legacy `/recipes`;
profile/settings/billing stay open.

- **subscriptions** — Stripe state synced by signed webhooks (and own-user
  `POST /api/v1/billing/resync`): customer/subscription/price IDs
  (`stripeSubscriptionId` unique where a string), plan, Stripe's 8 statuses
  verbatim, period start/end, `willCancelAtPeriodEnd`, canceled/cancel-at/
  ended, `trialStart` / `trialEnd`, amount (minor units) / currency /
  interval, and the out-of-order guard (`lastEventCreated/Id/Type`,
  `lastSyncedAt`). Trial: new subscribers only, 7 days, card required,
  once per user (`trialUsed` or any prior subscription = no trial).
- **appsettings** — ONE singleton (`key: 'app'`, unique): the Stripe Price
  IDs the coach pasted in the panel Billing section
  (`stripePriceMonthly` / `stripePriceYearly`, null = unset), `updatedBy`,
  timestamps. Read on every billing call (no cache, no restart); a stored ID
  overrides the `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_YEARLY` env fallback,
  clearing it returns to env. IDs are verified against Stripe on save when
  a secret key is configured (active, recurring, right interval; amount
  mismatch = warning). Price IDs are not secrets — Stripe secret/webhook
  keys are env only and never stored here.
- **stripewebhookevents** — idempotency ledger, unique `eventId`:
  processing → processed | failed, attempts, last error. Failed or
  stale-processing events are reclaimable on Stripe retry; unknown-user
  events return 503 so Stripe retries instead of losing them.
  `customer.deleted` cancels the rows and detaches the customer, keeping
  `trialUsed` and history.
- **coupons** — **our DB, never Stripe promo codes**: unique
  code (3–40 chars), description, duration amount × days|months|years or
  lifetime (amount null). One real code is ensured at boot ($setOnInsert, so
  deactivation/edits stick): `TITILOVESJAKE`, lifetime, unlimited, 1/person.
  SAMPLE codes for every use case live only in the dev seed
  (`backend/scripts/sampleCoupons.js`), never production,
  `maxRedemptions` (null = unlimited), `perUserLimit`, valid window,
  `active`, `newUsersOnly`, `redemptionCount`, createdBy. Coach panel /
  `/api/v1/billing/coupons` / MCP coupon tools manage them.
- **couponredemptions** — one free-access grant: user, coupon, code snapshot,
  `freeFrom` / `freeUntil` (UTC calendar math, day clamped; `lifetime:true`
  with `freeUntil:null` for lifetime grants), source
  (registration|paywall|settings|api), claim `slot` with unique
  (coupon, user, slot) — race-safe per-user limit; the global cap is an
  atomic conditional increment. Coupons stack from the current free-until,
  are blocked while Stripe is active/trialing (free time would be wasted),
  deactivation never revokes a grant, and coupon expiry leaves the 7-day
  trial available if the user never subscribed.

## MCP

- **coachapitokens** — SHA-256 hash only, revocable, optional expiry.
- **mcpauditlogs** — coach, token id, tool, read/write, success, target id,
  duration; no arguments or client payloads; kept 365 days.

## Not stored

No event log (menu views/clicks/swaps are not tracked), no planner history,
no weight/activity/health tracking (optional calculator body stats on the
profile are the only exception, above), no card data (hosted Stripe Checkout),
no SMS sends (consent capture only).
