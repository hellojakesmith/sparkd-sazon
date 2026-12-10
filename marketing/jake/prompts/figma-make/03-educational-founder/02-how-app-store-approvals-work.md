# LinkedIn Post — "How App Store Approvals Actually Work"

Drop the entire block below into Figma Make.

---

Design a 10-slide LinkedIn carousel titled **"How App Store approvals actually work."** Author: Jake Smith, founder of Nutra Vida. The honest walkthrough of submitting to Apple — the pipeline, the rejection reasons, the timing. Built for first-time submitters who think it's just an upload button. Tone: practical, slightly battle-worn, no sponsored-content positivity.

## Format & canvas
- 10 slides at **1080 × 1350 px**. Frames `01 Hook` through `10 CTA`. Safe margins 80 px. Slide counter bottom-right 14 px `#ADADAD`. `#EDE6DF` footer rule.

## Brand system (Nutra Vida tokens)
- `#FFFFFF` page. Primary `#2F5D50`. Accents Clay `#B06A4E`, Moss `#7A8F6A`, Olive `#8A9A5B`. Tints Green `#EDF4F2`, Clay `#FDF1EC`, Olive `#F4F6EC`, Neutral `#F7F4EC`. Border `#EDE6DF`. Text `#1A1A1A` / `#6B7280` / `#ADADAD`.
- Inter throughout. Eyebrow 12 px bold uppercase tracking-widest `#2F5D50`. Heading 56–64 px font-black tracking-tight. Body 22 px font-medium. Stats 80–96 px font-black.
- Cards white, 1 px border, 24 px radius, 2–4 px shadow. Buttons pill forest green. No emoji, no stock, no gradients, no 3D, no Apple logo or trademarked imagery.

## Slide-by-slide

**01 — Hook.** Eyebrow `FOUNDER FIELD NOTES`. Headline: "How App Store approvals actually work." Subhead `#6B7280`: "Spoiler: it's not just an upload button." Green-tint pill: `10-slide read · ~90 sec`.

**02 — The pipeline.** Eyebrow `THE PIPELINE`. Headline: "5 stops before your app is live." Vertical step diagram (numbered cards, alternating green/neutral tint): `01. Apple Developer Program enrollment ($99/yr)`; `02. Certificates + provisioning profiles in Xcode`; `03. Archive + upload build to App Store Connect`; `04. Submit metadata + screenshots + privacy info for review`; `05. Apple review (typically 24–72 hrs)`. Footnote `#6B7280`: "Stops 2 and 4 are where most first-timers stall for weeks."

**03 — What Apple is actually checking.** Eyebrow `WHAT THEY CHECK`. 2×2 tinted tile grid: Green — **Crashes** "Does the app launch and stay launched on every test device?"; Clay — **Guidelines** "Does it follow the App Review Guidelines (4.3, 5.1.1, etc.)?"; Olive — **Permissions** "Every permission you request needs a real reason in plain English."; Neutral — **Metadata** "Screenshots, description, age rating, privacy label — all must match the app." Footnote: "It's not a code review. It's a 'does this match what you told us' review."

**04 — Top 5 rejection reasons.** Eyebrow `WHY APPS GET REJECTED`. Bullet list with `#B06A4E` square bullets: "**4.3 — Spam/duplicate.** Your app looks too similar to something already there."; "**5.1.1 — Permissions/privacy.** Vague permission strings or asking for data you don't need."; "**2.1 — Performance.** It crashed on the reviewer's device."; "**4.2 — Minimum functionality.** It's a website in a wrapper with no native value."; "**Metadata mismatch.** Screenshots showing features the app doesn't have." Clay-tint callout: "Most rejections are wording, not code."

**05 — The timeline reality.** Eyebrow `THE REAL TIMELINE`. 2×2 stat tiles: Green `~48 hrs` "typical review time once submitted"; Clay `2–3` "rejection cycles is normal for a first app"; Olive `~2 weeks` "total submission-to-live for a first-timer"; Neutral `0` "of those days are 'just upload it'". Footnote: "If you plan for one submission, you'll be late."

**06 — What you need before you submit.** Eyebrow `THE PRE-FLIGHT CHECKLIST`. Three stacked white cards with small green squares: "**Assets.**" — "Screenshots at every required device size. App icon at every size. Optional preview video."; "**Legal copy.**" — "Privacy policy URL. Terms URL. Support URL. All live and reachable."; "**Privacy label.**" — "Every API, SDK, and analytics tool you use, declared in App Store Connect."

**07 — TestFlight is your friend.** Eyebrow `BEFORE THE STORE`. Headline: "Ship to TestFlight first. Always." Body: "Internal TestFlight lets your team install builds in minutes. External TestFlight is a smaller review (often hours) and lets you test with real users before the big submission. Almost every shippable bug is found here, not in production." Olive-tint detail card: "1 week of TestFlight saves 2 rejection cycles."

**08 — How to handle a rejection.** Eyebrow `WHEN YOU GET REJECTED`. Bullet list with `#2F5D50` square bullets: "Don't argue first. Read the guideline they cited."; "Reply through Resolution Center — calm, specific, with screenshots."; "If you genuinely disagree, request an App Review Board appeal."; "Most rejections are resolved with a metadata change, not a code change."; "Don't resubmit the same build — make the change, then resubmit."

**09 — The honest take.** Eyebrow `THE HONEST TAKE`. Big quote-style block, 48 px font-black tracking-tight: "App Review is a tax on shipping. Budget for it like rent — and it stops being a surprise." Attribution `#6B7280` 16 px: "— Said with no bitterness, after three review cycles."

**10 — CTA.** Eyebrow `NUTRA VIDA IS LIVE`. Headline: "I survived review. I'll save you the lessons." Body: "If you're queued up for your first submission and want a sanity check — my DMs are open. Nutra Vida is on the App Store, proof you can get through it." Primary pill button: "Search 'Nutra Vida' in the App Store". Secondary link: "Follow for more founder field notes →". Footer: "Jake Smith · Founder, Nutra Vida".

## Hard constraints
- No emoji, no stock, no gradients, no 3D, no Apple logo or trademarked imagery. One accent per slide besides forest green. Every card has `#EDE6DF` border. No body under 18 px. Don't invent numbers beyond slides 02 and 05.
