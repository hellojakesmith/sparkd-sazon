# LinkedIn Post — "What It Actually Took to Launch an iPhone App"

Drop the entire block below into Figma Make. It's written as a single prompt
so Make can generate a complete LinkedIn carousel in one pass.

---

Design a 10-slide LinkedIn carousel titled **"What it actually took to launch an iPhone app."** Author: Jake Smith, founder of Nutra Vida — a nutrition tracking iPhone app I just shipped to the App Store. The carousel is a behind-the-scenes, no-fluff post for founders and operators who think launching an app is "just code." Tone: candid, specific, mildly self-deprecating, zero hype.

## Format & canvas
- 10 slides, each **1080 × 1350 px** (LinkedIn portrait carousel).
- Export as a multi-frame Figma file with each slide on its own frame, labeled `01 Hook` through `10 CTA`.
- Safe margins: 80 px all sides. Keep all text inside the safe area so LinkedIn's UI chrome never clips it.
- Slide counter ("01 / 10", "02 / 10", …) in the bottom-right corner of every slide, 14 px, `#ADADAD`.
- A thin 1 px footer rule at `#EDE6DF` 64 px above the bottom edge, with "Jake Smith • Nutra Vida" on the left and the slide counter on the right.

## Brand system (use exactly — these are Nutra Vida's tokens)
- Page background: `#FFFFFF`
- Primary / brand accent: Forest Green `#2F5D50`
- Deep Forest (pressed/hover): `#1F3D35`
- Accent — Clay: `#B06A4E`
- Accent — Moss: `#7A8F6A`
- Accent — Olive: `#8A9A5B`
- Tinted surfaces (use these instead of plain gray for callout cards):
  - Green tint `#EDF4F2`
  - Clay tint `#FDF1EC`
  - Olive tint `#F4F6EC`
  - Neutral tint `#F7F4EC`
- Borders: `#EDE6DF` (1 px on every card)
- Text — primary `#1A1A1A`, secondary `#6B7280`, muted `#ADADAD`
- Typography: **Inter** throughout.
  - Eyebrow labels: 12 px, `font-bold uppercase tracking-widest`, `#2F5D50`
  - Slide headings: 56–64 px, `font-black tracking-tight`, `#1A1A1A`
  - Body: 22 px, `font-medium`, `#1A1A1A`
  - Stats: 80–96 px, `font-black`, color matches the tile (green / clay / olive / neutral)
- Card style: white fill, 1 px `#EDE6DF` border, **24 px** radius, soft 2–4 px shadow (`rgba(20,20,20,0.04)`).
- Buttons: pill-shaped, `#2F5D50` fill, white text, subtle colored drop shadow that matches the fill.
- Vibe: feels like an App Store editorial. Generous whitespace. No stock illustrations, no gradients, no emoji, no drop-shadow-on-text effects.

## Slide-by-slide content

**01 — Hook**
- Eyebrow: `A NUTRA VIDA STORY`
- Headline (huge, two lines): "What it actually took to launch an iPhone app."
- Subhead (22 px, `#6B7280`): "Not the highlight reel. The receipts."
- Bottom-left: small pill chip in green tint reading `10-slide read · ~90 sec`.

**02 — The setup**
- Eyebrow: `WHY I BUILT IT`
- Body: "I wanted a nutrition app that didn't feel like a spreadsheet. Calm, beautiful, fast — something I'd actually open in line at the grocery store. Nothing on my phone qualified, so I built Nutra Vida."
- Small detail card (green tint): one line, "Target user: people who care how their tools look."

**03 — The stack (be specific)**
- Eyebrow: `WHAT I SHIPPED ON`
- Headline: "The stack."
- Render a 2-column list of tinted tile cards (Nutra Vida's signature pattern):
  - Green tint tile — **Frontend** — "React 18 · TypeScript · Tailwind v4 · Vite"
  - Clay tint tile — **Native shell** — "Capacitor · Xcode · iOS 17+"
  - Olive tint tile — **Backend** — "Node · Express · MongoDB"
  - Neutral tint tile — **Infra** — "Vercel · JWT auth · OpenAI"
- Footnote (`#6B7280`, 16 px): "Web-first codebase, wrapped native. One repo, two surfaces."

**04 — Design came first**
- Eyebrow: `DESIGN`
- Headline: "I designed the app before I wrote a line of it."
- Body: "A 17-section style guide. One brand green (`#2F5D50`). Four macro tints. Rounded everything. Bold hierarchy. Mobile thumb zones. If a screen wasn't screenshot-worthy, it wasn't done."
- Right side: a tiny stylized phone frame mockup (just a 24 px rounded white card with a forest-green header bar and four tinted macro tiles) — no real screenshot, just the visual rhythm.

**05 — The unsexy middle (stats slide)**
- Eyebrow: `THE MIDDLE PART NOBODY POSTS ABOUT`
- Big stat tiles in a 2×2 grid, each in a different tint with a huge number:
  - Green: `7 mo` — "from first commit to TestFlight"
  - Clay: `41` — "design revisions to the dashboard alone"
  - Olive: `3` — "rewrites of the food-logging flow"
  - Neutral: `0` — "of these were on the original roadmap"
- Footnote: "The roadmap is a lie you tell yourself in month one."

**06 — Apple is its own boss fight**
- Eyebrow: `THE APP STORE`
- Headline: "Apple is its own boss fight."
- Bulleted list (no emoji, use a small `#2F5D50` square bullet):
  - "Apple Developer account, certificates, provisioning profiles, bundle IDs."
  - "App Store Connect: screenshots at three device sizes, privacy nutrition label, age rating, support URL, marketing URL."
  - "TestFlight build → external testers → review queue → rejection → fix → resubmit."
  - "Three review cycles before approval. Each one is a 24–48 hour silence."
- Bottom callout in clay tint: "Budget 2 weeks for 'just submitting,' not 2 days."

**07 — What I underestimated**
- Eyebrow: `THE STUFF I UNDERESTIMATED`
- Three stacked cards (white, 1 px border), each with a small green icon-square + a one-line headline + a one-line body:
  - "Onboarding." — "The first 60 seconds decide everything. I rebuilt it 4 times."
  - "Empty states." — "A blank dashboard is a churn event. Every empty state earned its own design."
  - "Copy." — "Microcopy is product. 'Log meal' vs 'Add what you ate' is not the same app."

**08 — What actually moved the needle**
- Eyebrow: `WHAT WORKED`
- Headline: "What actually moved the needle."
- Body, 22 px, with green-bold key phrases:
  - "**Shipping ugly drafts to 5 friends** beat 3 weeks of polish."
  - "**Writing the App Store description first** clarified the product more than any spec doc."
  - "**One brand color** stopped me from designing 9 different apps."
  - "**A style guide in the repo** meant the AI tools I built with stayed on-brand."

**09 — What I'd tell past me**
- Eyebrow: `IF I DID IT AGAIN`
- Big quote-style block (no quote marks), 48 px, `font-black tracking-tight`:
  - "Pick the smallest version of the app that's still embarrassing to ship — and ship that."
- Attribution line under it, 16 px `#6B7280`: "— Me, to me, 7 months ago."

**10 — CTA**
- Eyebrow: `NUTRA VIDA IS LIVE`
- Headline: "Nutra Vida is on the App Store."
- Body: "Beautiful nutrition tracking for people who care how their apps look. If you're building something and want to compare notes — my DMs are open."
- Primary pill button (`#2F5D50`, white text): "Search 'Nutra Vida' in the App Store"
- Secondary text link (`#2F5D50`, underlined): "Follow for the next build →"
- Small footer: "Jake Smith · Founder, Nutra Vida"

## Hard constraints
- No emoji anywhere.
- No stock photography. No 3D renders. No gradient backgrounds.
- No more than one accent color per slide besides forest green.
- Every card gets the `#EDE6DF` 1 px border. Every card.
- Text must remain readable at LinkedIn's in-feed preview size (assume the slide is rendered at ~360 px wide on mobile) — no body copy under 18 px in the source file.
- Do not invent metrics beyond the ones listed in slide 05. Do not add testimonials, logos, or press mentions.
