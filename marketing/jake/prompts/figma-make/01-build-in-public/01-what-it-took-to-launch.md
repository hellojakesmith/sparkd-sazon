# LinkedIn Post — "What It Actually Took to Launch an iPhone App"

Drop the entire block below into Figma Make.

---

Design a 10-slide LinkedIn carousel titled **"What it actually took to launch an iPhone app."** Author: Jake Smith, founder of Nutra Vida — a nutrition tracking iPhone app I just shipped to the App Store. Behind-the-scenes, no-fluff post for founders and operators who think launching an app is "just code." Tone: candid, specific, mildly self-deprecating, zero hype.

## Format & canvas
- 10 slides, each **1080 × 1350 px** (LinkedIn portrait carousel).
- Export as a multi-frame Figma file, frames labeled `01 Hook` through `10 CTA`.
- Safe margins: 80 px all sides.
- Slide counter ("01 / 10" …) bottom-right of every slide, 14 px, `#ADADAD`.
- Thin 1 px footer rule at `#EDE6DF` 64 px above the bottom edge, with "Jake Smith • Nutra Vida" left, slide counter right.

## Brand system (Nutra Vida tokens — use exactly)
- Page: `#FFFFFF`. Primary: `#2F5D50`. Pressed: `#1F3D35`. Accents: Clay `#B06A4E`, Moss `#7A8F6A`, Olive `#8A9A5B`.
- Tints: Green `#EDF4F2`, Clay `#FDF1EC`, Olive `#F4F6EC`, Neutral `#F7F4EC`.
- Border `#EDE6DF` (1 px on every card). Text primary `#1A1A1A`, secondary `#6B7280`, muted `#ADADAD`.
- Typography: **Inter**. Eyebrows 12 px `font-bold uppercase tracking-widest` `#2F5D50`. Headings 56–64 px `font-black tracking-tight`. Body 22 px `font-medium`. Stats 80–96 px `font-black`.
- Cards: white, 1 px `#EDE6DF`, 24 px radius, 2–4 px shadow `rgba(20,20,20,0.04)`. Buttons: pill, `#2F5D50`, white text, matching colored drop shadow.
- Vibe: App Store editorial. Generous whitespace. No emoji, no stock photos, no gradients, no 3D renders.

## Slide-by-slide

**01 — Hook.** Eyebrow `A NUTRA VIDA STORY`. Headline: "What it actually took to launch an iPhone app." Subhead `#6B7280`: "Not the highlight reel. The receipts." Bottom-left green-tint pill: `10-slide read · ~90 sec`.

**02 — Why I built it.** Eyebrow `WHY I BUILT IT`. Body: "I wanted a nutrition app that didn't feel like a spreadsheet. Calm, beautiful, fast — something I'd actually open in line at the grocery store. Nothing on my phone qualified, so I built Nutra Vida." Green-tint detail card: "Target user: people who care how their tools look."

**03 — The stack.** Eyebrow `WHAT I SHIPPED ON`. Headline: "The stack." 2×2 tinted tile grid: Green — **Frontend** "React 18 · TypeScript · Tailwind v4 · Vite"; Clay — **Native shell** "Capacitor · Xcode · iOS 17+"; Olive — **Backend** "Node · Express · MongoDB"; Neutral — **Infra** "Vercel · JWT · OpenAI". Footnote: "Web-first codebase, wrapped native. One repo, two surfaces."

**04 — Design came first.** Eyebrow `DESIGN`. Headline: "I designed the app before I wrote a line of it." Body: "A 17-section style guide. One brand green (`#2F5D50`). Four macro tints. Rounded everything. Bold hierarchy. If a screen wasn't screenshot-worthy, it wasn't done." Right side: tiny stylized phone frame mock — 24 px white card with a forest-green header bar and four tinted macro tiles. No real screenshot.

**05 — The unsexy middle.** Eyebrow `THE PART NOBODY POSTS ABOUT`. 2×2 stat tiles: Green `7 mo` "from first commit to TestFlight"; Clay `41` "design revisions to the dashboard alone"; Olive `3` "rewrites of the food-logging flow"; Neutral `0` "of these were on the original roadmap". Footnote: "The roadmap is a lie you tell yourself in month one."

**06 — Apple is its own boss fight.** Eyebrow `THE APP STORE`. Headline: "Apple is its own boss fight." Bullet list (`#2F5D50` square bullets): "Apple Developer account, certs, provisioning, bundle IDs."; "App Store Connect: screenshots at three sizes, privacy label, age rating, support URL, marketing URL."; "TestFlight → external testers → review queue → rejection → fix → resubmit."; "Three review cycles before approval. Each one is a 24–48 hour silence." Clay-tint callout: "Budget 2 weeks for 'just submitting,' not 2 days."

**07 — What I underestimated.** Eyebrow `THE STUFF I UNDERESTIMATED`. Three stacked white cards: "Onboarding." — "The first 60 seconds decide everything. I rebuilt it 4 times."; "Empty states." — "A blank dashboard is a churn event."; "Copy." — "Microcopy is product. 'Log meal' vs 'Add what you ate' is not the same app."

**08 — What moved the needle.** Eyebrow `WHAT WORKED`. Body with green-bold key phrases: "**Shipping ugly drafts to 5 friends** beat 3 weeks of polish."; "**Writing the App Store description first** clarified the product more than any spec."; "**One brand color** stopped me from designing 9 different apps."; "**A style guide in the repo** kept my AI tools on-brand."

**09 — If I did it again.** Eyebrow `IF I DID IT AGAIN`. Big quote-style block, 48 px `font-black tracking-tight`: "Pick the smallest version of the app that's still embarrassing to ship — and ship that." Attribution `#6B7280` 16 px: "— Me, to me, 7 months ago."

**10 — CTA.** Eyebrow `NUTRA VIDA IS LIVE`. Headline: "Nutra Vida is on the App Store." Body: "Beautiful nutrition tracking for people who care how their apps look. If you're building something and want to compare notes — my DMs are open." Primary pill button: "Search 'Nutra Vida' in the App Store". Secondary link `#2F5D50` underlined: "Follow for the next build →". Footer: "Jake Smith · Founder, Nutra Vida".

## Hard constraints
- No emoji. No stock photography. No gradients. No 3D. No more than one accent color per slide besides forest green. Every card has the `#EDE6DF` border. No body copy under 18 px. Don't invent metrics beyond slide 05.
