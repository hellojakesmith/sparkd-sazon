# LinkedIn Post — "How AI APIs Actually Work"

Drop the entire block below into Figma Make.

---

Design a 10-slide LinkedIn carousel titled **"How AI APIs actually work."** Author: Jake Smith, founder of Nutra Vida. A plain-English explainer for non-engineer founders who are about to integrate "AI" into their product and don't know the difference between a prompt, a token, and a context window. Tone: teacher-mode, accurate, no jargon left unexplained.

## Format & canvas
- 10 slides at **1080 × 1350 px**. Frames `01 Hook` through `10 CTA`. Safe margins 80 px. Slide counter bottom-right 14 px `#ADADAD`. `#EDE6DF` footer rule.

## Brand system (Nutra Vida tokens)
- `#FFFFFF` page. Primary `#2F5D50`. Accents Clay `#B06A4E`, Moss `#7A8F6A`, Olive `#8A9A5B`. Tints Green `#EDF4F2`, Clay `#FDF1EC`, Olive `#F4F6EC`, Neutral `#F7F4EC`. Border `#EDE6DF`. Text `#1A1A1A` / `#6B7280` / `#ADADAD`.
- Inter throughout. Eyebrow 12 px bold uppercase tracking-widest `#2F5D50`. Heading 56–64 px font-black tracking-tight. Body 22 px font-medium. Stats 80–96 px font-black.
- Cards white, 1 px border, 24 px radius, 2–4 px shadow. Buttons pill forest green. No emoji, no stock, no gradients, no 3D, no robot/AI/circuit imagery.

## Slide-by-slide

**01 — Hook.** Eyebrow `FOUNDER FIELD NOTES`. Headline: "How AI APIs actually work." Subhead `#6B7280`: "In plain English. No jargon you'll have to Google later." Green-tint pill: `10-slide read · ~90 sec`.

**02 — The mental model.** Eyebrow `THE MENTAL MODEL`. Headline: "An AI API is a vending machine for sentences." Body: "Your app sends a request with instructions and context. The model returns a response. You pay per request, by length. That's the whole game. Everything else is dialing knobs on that one transaction." Neutral-tint detail card: "Send words. Get words. Pay per word."

**03 — The four words to learn.** Eyebrow `THE VOCABULARY`. 2×2 tinted tile grid: Green — **Prompt** "What you send. The instructions + the user's question + any context."; Clay — **Token** "A chunk of text (~4 characters). Pricing is per token, both in and out."; Olive — **Context window** "How much the model can hold in mind at once. Bigger = more expensive."; Neutral — **Model** "Which 'brain' you're calling. Bigger models cost more and reason better." Footnote: "Learn these four. The rest is configuration."

**04 — A real request, drawn out.** Eyebrow `WHAT A CALL LOOKS LIKE`. Vertical step diagram (4 numbered cards, alternating green/clay tint): `01. Your app builds a prompt — system rules + user message`; `02. Send to the model's API endpoint with your API key`; `03. Model returns text + token counts + a stop reason`; `04. Your app charges the user (or eats the cost) and renders the answer`. Footnote `#6B7280`: "Round trip is usually 1–10 seconds. Streamed responses feel instant."

**05 — How pricing actually works.** Eyebrow `THE PRICING`. Headline: "You pay twice on every call." Body: "Once for the tokens you sent (input). Once for the tokens the model wrote back (output). Output is usually 3–5× more expensive than input. Big context windows cost the same whether you fill them or not — only what you send counts." Clay-tint callout: "Sending 'all the docs every time' is the #1 way founders blow their AI budget."

**06 — The latency tradeoff.** Eyebrow `LATENCY VS QUALITY`. 2-column layout. Left green-tint: **Smaller/faster model** — "~1 second response. Great for autocomplete, classification, light Q&A. Pennies per call." Right clay-tint: **Larger model** — "~5–10 seconds. Real reasoning, multi-step plans, code. Dollars per call." Footnote: "Most production apps route between both based on the task."

**07 — Where founders go wrong.** Eyebrow `COMMON MISTAKES`. Three stacked white cards with small clay squares: "**Sending the kitchen sink.**" — "Every byte you include is a byte you pay for, on every call."; "**No retry/timeout logic.**" — "APIs fail. Plan for it or your UX shows a spinner forever."; "**Treating output as truth.**" — "Models confidently invent things. Validate, ground, or cite — always."

**08 — Six things every AI feature needs.** Eyebrow `THE PRODUCTION CHECKLIST`. Bullet list with `#2F5D50` square bullets: "A system prompt that defines tone, scope, and refusal."; "A token budget per call (cap it, log it, alert on it)."; "A grounding strategy — RAG, structured tools, or a fixed knowledge base."; "Streaming responses so the UI feels alive."; "Logging of inputs + outputs (sanitized) for debugging."; "A fallback path when the API is down."

**09 — The honest take.** Eyebrow `THE HONEST TAKE`. Big quote-style block, 48 px font-black tracking-tight: "AI APIs are simple. AI products are not. The model is the easy part — what you wrap around it is the product." Attribution `#6B7280` 16 px: "— From the trenches of Nutra Vida's AI coach."

**10 — CTA.** Eyebrow `NUTRA VIDA IS LIVE`. Headline: "I ship AI features in production. Happy to compare notes." Body: "Nutra Vida's AI coach runs on these exact patterns. If you're adding AI to your product and want to skip the expensive mistakes — my DMs are open." Primary pill button: "Search 'Nutra Vida' in the App Store". Secondary link: "Follow for more founder field notes →". Footer: "Jake Smith · Founder, Nutra Vida".

## Hard constraints
- No emoji, no stock, no gradients, no 3D, no robot/AI/circuit imagery. One accent per slide besides forest green. Every card has `#EDE6DF` border. No body under 18 px. Don't name specific model vendors or prices — keep it model-agnostic.
