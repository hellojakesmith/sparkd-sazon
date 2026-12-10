# Style / Design Audit — April 10, 2026

## Recommended Changes

- Update the global theme tokens to align with the current style guide: page background should be `#FFFFFF` (not sand), and card/popover/input backgrounds should use white / `#F5F5F5` according to the new surface model. (`src/styles/theme.css` currently defines `--background: #F4EFEA`, `--card: #FAF9F7`, and `--input-background: #FAF9F7`).
- Replace retired off-white/sand usage (`#F4EFEA`, `#FAF9F7`) across screens/components with the new white-canvas + tinted-subsurface system from the guide.
- Replace all remaining retired border token usage (`#F0F0F0`) with `#EDE6DF` to match the new default border/divider token.
- Normalize text colors away from Tailwind gray shorthands (`text-gray-*`) toward explicit design tokens (`#1A1A1A`, `#6B7280`, `#ADADAD`) for visual consistency.
- Bring primary card styling into the standard pattern (`bg-white`, `border-[#EDE6DF]`, `shadow-[0_2px_8px_rgba(0,0,0,0.05)]`): some cards currently use gradients and non-token shadow/border styles that diverge from the guide.
- Update navigation shell treatment to keep the app on a white canvas even on larger breakpoints (current desktop frame/background colors are off-guide and should use white + tokenized border/shadow treatment).
- Standardize heading hierarchy to match the “bold hierarchy” rule: section labels should be uppercase tracking-wide labels, and card/section titles should prefer `font-black`/`font-bold` instead of multiple `font-semibold` title usages.
- Align button sizing and touch targets with Apple HIG targets in the guide: ensure all primary CTAs are `h-14`, standard actions `h-12`, inputs `h-11`, and icon buttons consistently hit the 40–44px minimum interaction footprint.
- Refactor macro progress presentation on key screens to use the signature tinted macro tile system (`calories/protein/carbs/fat` tiles) instead of mixed progress bars/ring-only presentations where appropriate.
- Convert AI suggestion cards from gradient-heavy styling to the approved “white card + token tint accent” pattern for consistency with the rest of the feed cards.
- Add/normalize subtle card elevation (`0_1px_4px` to `0_4px_16px` depending on prominence) and remove inconsistent ad-hoc shadow values that produce a mixed depth language.
- Audit and centralize repeated hardcoded hex values into shared token usage (theme vars or reusable class patterns) to reduce drift and simplify future style updates.

## Key Evidence Reviewed

- `src/styles/theme.css`
- `src/app/Layout.tsx`
- `src/app/components/BottomNav.tsx`
- `src/app/components/AISuggestionCard.tsx`
- `src/app/components/CoachWorkoutsTabs.tsx`
- `src/app/components/ProgressSection.tsx`
- `src/app/screens/Progress.tsx`
- `src/app/screens/Onboarding.tsx`
- `src/app/screens/MealPlanner.tsx`
