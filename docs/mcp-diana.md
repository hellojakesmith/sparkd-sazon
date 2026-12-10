# Spark'd Sazon MCP for Diana's Claude

Diana talks to Claude; Claude uses these tools to **run the menus** and
**see what her clients are doing**. It is a real MCP server (official
`@modelcontextprotocol/sdk`), not a config stub:

- **Remote:** stateless Streamable HTTP at `POST /mcp` in the existing
  backend (`backend/src/mcp/http.js`), so it uses the same database and the
  same recipe service/engine as the app and coach panel.
- **Local:** a stdio entry (`backend/src/mcp/stdio.js`) for Jake's Claude
  Code / Claude Desktop testing only — see the warning below.
- **Auth:** a revocable coach API token, `Authorization: Bearer <token>`,
  verified on every request. No OAuth server is needed for this: Claude's
  custom connectors support an API key / fixed request header (verified
  against Anthropic's docs, 2026-12-10 — links at the bottom).

**Diana is not connected yet.** The backend still has to be deployed on a
public HTTPS host, her coach account and token created, and the connector
added in her Claude. Exact remaining steps are at the bottom.

## What Claude can do

Menus and recipes (writes go through `services/sazon/sazonService`, so
validation, server-computed macros and scaling are the app's own):

| Tool | What it does |
| --- | --- |
| `get_menu` | All three client tabs (Breakfasts, Lunch / Dinners, Snacks) or one, in exact client order, drafts separated |
| `search_foods`, `get_food` | Real food-database records; ingredient IDs must come from here |
| `search_ingredients` | Canonical catalog: aisle, raw/cooked, default role, conversions, retail packages, purchase form, grams-only flag |
| `validate_ingredient_completeness` | What is missing before publishing shops well (no catalog / no package = grams-only) |
| `upsert_ingredient_catalog` | Coach-only create/update of catalog metadata; never invent a package |
| `list_recipes`, `get_recipe` | Compact rows / full recipe with computed macros |
| `validate_recipe` | Full check + scaling preview, writes nothing |
| `create_recipe_draft` | One draft, idempotent with an `externalId` |
| `update_recipe` | Edit fields/ingredients; status untouched |
| `preview_recipe_scaling` | Portions and fit for sample targets/meal counts |
| `publish_recipe` / `unpublish_recipe` | Put a dish on / take it off the menu |
| `reorder_menu` | Client order for one tab (client menu respects it; best-fit badge still computed per client) |
| `update_menu` | Bulk on/off change, **preview by default** (`dryRun=true`); nothing applies if any recipe has a problem |
| `import_recipes` | Batch import as drafts, idempotent by `externalId`, per-item success/error, optional dry run |

Clients, **read-only** (demo/dev accounts always excluded):

| Tool | What it does |
| --- | --- |
| `get_user_overview` | Total/new/active/inactive, setup completion, days planned/completed, menu vs off-menu, adherence, consistency, planner usage |
| `list_clients` | Searchable (name/email/referral code/Instagram/phone), paginated; own referral code, who referred them, required phone, Instagram if shared, setup, subscription status/plan, recent adherence |
| `get_client_summary` | One client: referral code/attribution, required phone, Instagram if shared, targets, subscription, planner, adherence |
| `get_client_days` | Day-by-day slots, recipe snapshots, off-menu logs, actual vs target |
| `get_client_progress` | Adherence in 7-day buckets + planner usage |
| `get_menu_analytics` | Real picks by tab/category, most/least, unique/repeat clients, off-menu by slot |
| `clients_needing_attention` | Transparent flags with evidence: no setup, inactive N days, repeated incomplete days, repeated large calorie variance |

Coupons (our database, never Stripe promo codes; free access with no card,
never burns the 7-day trial):

| Tool | What it does |
| --- | --- |
| `list_coupons` | Codes, free duration, limits, window, active, redemption count |
| `create_coupon` | New code worth N days/months/years or a lifetime free; confirm with Diana first |
| `update_coupon` / `deactivate_coupon` | Edit limits/window, or stop new redemptions (grants are never revoked) |
| `list_coupon_redemptions` | Who redeemed what, free-until or lifetime |

29 tools total. Plus server instructions, resources (`sazon://coach/guide`,
`sazon://coach/schema`) and prompts (`update_the_menu`,
`import_recipe_batch`, `weekly_client_check`).

### Rules the server enforces (not just the prompt)

- Recipes start as **drafts**. Publishing is separate and explicit.
- **No delete tool.** Taking a dish off the menu unpublishes it; the recipe
  is kept and days clients already planned keep their snapshot.
- Ingredients must resolve to active database foods with a
  protein/carb/fat/fixed tag. **Macros are computed server-side** — the
  strict schemas reject hand-typed totals, status and photo URLs.
- Photos are uploaded in the coach control panel. No arbitrary URL fetching.
- Client tools cannot change targets, plans, logs, subscriptions or
  accounts. Ranges are capped at 92 days; lists are paginated.
- Referral codes are attribution only (who brought whom, entered optionally
  at signup; no rewards — coupons are the separate coach tool above). Phone is required at signup
  (legacy accounts may still lack one); Instagram appears only when the
  client chose to share it. Marketing text opt-in and email opt-out status
  is shown too — only opted-in clients may get marketing texts. Both appear only in these
  coach tools — no client endpoint exposes another client, and a client's
  own auth response never names their referrer.
- Never exposed: passwords/hashes, auth or push tokens, Stripe customer /
  subscription / price IDs, receipts, device IDs, location. Subscription is
  status + plan (monthly/yearly) + period end only.
- Every tool call is audit-logged (coach, token id, tool, read/write,
  success, target record id, duration — **no arguments or client payloads**),
  kept 365 days.

### Honest data limits (tools say these too)

- Day plans snapshot their setup, but MCP adherence is computed against the
  client's **current** targets and meal counts (the tools say so);
  `targetsSource` (coach|calculated) is shown with the setup.
- There is no event log: menu views, clicks, swaps/clears and scaling fit at
  pick time are **not tracked**. A "pick" is a recipe snapshot still on a day
  plan in the range.
- Planner/grocery is current state only (one planner per client: 1/7/30-day
  horizon, selections with portion counts, checked items). No history.
- No weight/activity/health tracking (Planner replaced Progress); optional
  macro-calculator body stats may sit on a profile, and the MCP never reads
  them.

## Tokens (Jake)

Run where `MONGODB_URI` points at the right database:

```bash
cd backend
npm run mcp:token -- create --email <diana's coach email> --name "Diana Claude"
npm run mcp:token -- list   --email <diana's coach email>
npm run mcp:token -- revoke --id <token id from list>
npm run mcp:token -- revoke --email <diana's coach email> --all
```

The plaintext token prints **once**; only its SHA-256 hash is stored. Give it
to Diana over a private channel, never commit it or paste it into a chat log
you don't control. A token only works while its user is an active coach —
demoting/deactivating her account or revoking the token stops it on the next
request. Client app logins (JWTs) are never accepted here, and this token is
not accepted by the app API. `--expires-days 365` is available if wanted.

Optional env hardening (see `backend/.env.example`): `MCP_ALLOWED_HOSTS`
(DNS-rebinding protection), `MCP_RATE_LIMIT_PER_MINUTE` (default 300/IP),
`MCP_EXCLUDED_CLIENT_EMAILS` (extra dev accounts to hide from insights).

## Connect Diana's Claude (once deployed)

Production URL will be:

```
https://<backend-host>/mcp
```

It must be public HTTPS on port 443 — Claude's custom connectors call from
Anthropic's cloud, not from Diana's laptop, so a private/localhost server
cannot be a claude.ai connector.

### claude.ai / Claude Desktop (the normal route for Diana)

1. In Claude: **Customize → Connectors → Add → Add custom connector**.
   (Team/Enterprise: an Owner adds it under Organization settings →
   Connectors first. Free plans get one custom connector; Pro/Max and up
   are fine.)
2. Name: `Spark'd Sazon`. MCP server URL: `https://<backend-host>/mcp`.
3. Authentication: choose **API key** if the dialog offers it, paste Diana's
   token, and under **Send as** pick **Authorization: Bearer** (Claude adds
   the `Bearer ` prefix, so enter the token alone).
   If the dialog has no API key option: choose **No sign-in** and add a
   **Request header** (sometimes under Advanced): name `Authorization`,
   value `Bearer <token>` — here the word `Bearer` and one space ARE part
   of the value. "No sign-in" only skips OAuth; the header still
   authenticates every request, and the server rejects anyone without it.
4. Save, then in a chat open **+ → Connectors**, turn Spark'd Sazon on, and
   ask: "Show me the current menus." That first `get_menu` is the smoke test.

Auth settings can't be edited after saving — to rotate a token, remove the
connector and add it again with the new token.

### Claude Code

```bash
export SAZON_MCP_TOKEN='<diana or jake coach token>'
claude mcp add --transport http sparkd-sazon https://<backend-host>/mcp \
  --header 'Authorization: Bearer ${SAZON_MCP_TOKEN}'
claude mcp list
```

## Local development (Jake)

```bash
cd backend
# .env with a local MONGODB_URI; seed demo data and a coach if needed
npm run seed:sazon-dev
npm run mcp:token -- create --email <coach email> --name "local"
npm start                      # MCP at http://localhost:8000/mcp
```

Claude Code can use that local HTTP URL the same way as above. The stdio
entry is the other local option:

```bash
MONGODB_URI=<local uri> SAZON_MCP_TOKEN=<token> npm run mcp:stdio
```

**Stdio is for Jake's testing only.** It needs database credentials on the
machine, and those never go to a coach's laptop. Diana always uses the
remote HTTPS endpoint with her coach token.

Tests (real SDK client over HTTP + stdio, local Mongo, own throwaway DB):

```bash
SAZON_TEST_MONGODB_URI=mongodb://127.0.0.1:27099/sazon-test npm test
```

## Example prompts for Diana

Menus:

- "Show me the current breakfast menu, and what's still in drafts."
- "Add these three dinners: … Resolve every ingredient from the food
  database, show me the dry-run macros and warnings first, import them as
  drafts, and don't publish until I say go."
- "Take the salmon off Lunch/Dinners and swap in the new chicken bowl.
  Preview the change first."
- "Reorder breakfasts so the egg dishes come first, then show me the tab the
  way clients see it."
- "Check my drafts — which ones are missing instructions or a photo, and how
  does each scale for an 1,800-calorie client?"

Clients:

- "How did my clients do this week? Active, adherence, menu vs off-menu."
- "Who has gone quiet or never finished setup? Show me the evidence."
- "Which dishes get picked most and least this month, and where do people go
  off-menu?"
- "How is Ana doing over the last month — days completed, adherence trend,
  and is she using the planner?"
- "Who's on monthly vs yearly, and whose subscription is past due?"

## Privacy note before launch

These tools disclose client names, emails, referral attribution, any
phone number and any Instagram handle the client shared, targets, meal plans, logs,
planner and subscription status to Diana **through Claude/Anthropic**. The
app's privacy/onboarding copy should say plainly that her coach can see this
data, including through the AI tools she uses to run the program, before
real clients are on it. There is no health/HealthKit data in this product,
so no health-data consent flag is involved.

## Remaining steps (not done here)

1. Deploy the backend on a public HTTPS host (port 443) with the production
   database; set `MCP_ALLOWED_HOSTS` to that host.
2. Create Diana's real coach account (role `coach`), then her MCP token.
3. Add the custom connector in her Claude (plan check: one connector on
   Free, Owner-added on Team/Enterprise) and run the `get_menu` smoke test.
4. Privacy/onboarding copy covering coach + AI-tool disclosure (above).
5. Optional later, only if needed: OAuth instead of a fixed token (worth it
   if there are ever several coaches), an event log for views/swaps/fit, and
   planner history. None of those exist today and the tools don't fake them.

## Sources checked (2026-12-10)

- Anthropic, add a connector that isn't in the directory (custom connectors,
  API key / request headers, plans):
  https://claude.com/docs/connectors/custom/add-unlisted
- Anthropic support, custom connectors using remote MCP (public HTTPS 443,
  called from Anthropic's cloud):
  https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
- Claude Code MCP docs (`claude mcp add --transport http`, headers):
  https://code.claude.com/docs/en/mcp?usecase=brainstorming
