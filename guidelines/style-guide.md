# Nutra Vida Design & Style Guide

> Living document. Frontend: React 18 + TypeScript + Tailwind CSS v4. Target: **iPhone-first web app** used by health-conscious, social-media-forward women.

---

## Table of Contents

1. [Design Philosophy](#1-design-philosophy)
2. [Design Tokens & Colors](#2-design-tokens--colors)
3. [Typography](#3-typography)
4. [Spacing, Sizing & Touch Targets](#4-spacing-sizing--touch-targets)
5. [Elevation — Borders, Shadows & Surfaces](#5-elevation--borders-shadows--surfaces)
6. [Component Patterns](#6-component-patterns)
7. [Animation & Motion](#7-animation--motion)
8. [Project Structure](#8-project-structure)
9. [Naming Conventions](#9-naming-conventions)
10. [TypeScript Conventions](#10-typescript-conventions)
11. [API & Services Layer](#11-api--services-layer)
12. [State Management](#12-state-management)
13. [Backend Conventions](#13-backend-conventions)
14. [Database Models](#14-database-models)
15. [Internationalization](#15-internationalization)
16. [Error Handling](#16-error-handling)
17. [Git & Branching](#17-git--branching)

---

## 1. Design Philosophy

Nutra Vida is a **social-media-forward fitness & nutrition app** used primarily by women who care about how things look. The experience should feel as polished and share-worthy as their Instagram feed.

### Core Principles

**Beautiful first.** Every screen should look like it belongs in the App Store editorial. If you'd screenshot it, it's done right.

**White is the canvas.** Page backgrounds are always `#FFFFFF`. Cards sit on that white with a border and a whisper of shadow — not a sandstone backdrop.

**Tinted macro tiles, not plain text.** Calories, Protein, Carbs, and Fat each live in their own softly tinted rounded tile. This is the single most recognizable pattern in the app — use it consistently.

**Shadows give depth.** Cards have a 2–4px natural shadow. Primary CTAs have a colored drop shadow matching the button color. This is deliberate and intentional — not a bug.

**One primary green.** `#2F5D50` (forest green) is the brand accent. It appears on primary buttons, active/selected states, key data labels, and avatar rings. Secondary surfaces use a 10–15% tint of this green.

**Rounded, friendly, not clinical.** Border radiuses are generous (18–24px for cards, 12–14px for inputs). This makes the app feel warm and approachable, not like a medical dashboard.

**Bold hierarchy.** Section headings use `font-black` + `tracking-tight`. Labels use `font-bold uppercase tracking-widest`. Body uses `font-medium` or `font-semibold`. Nothing feels thin or wispy.

**Mobile thumb zones.** Buttons are tall (h-11 to h-14), corners are rounded to full pill shapes for primary CTAs. Interactive elements are always ≥ 44px touch target.

---

## 2. Design Tokens & Colors

The single source of truth is `src/styles/theme.css`. All CSS custom properties are defined there.

### Brand Palette

| Name | Hex | Usage |
|---|---|---|
| Forest Green | `#2F5D50` | Primary buttons, active states, protein macro, avatar rings, brand accent |
| Deep Forest | `#1F3D35` | Pressed/hover state on forest green |
| Clay | `#B06A4E` | Carbs macro, accent highlights, destructive-light |
| Moss | `#7A8F6A` | Fat macro, secondary accents |
| Olive | `#8A9A5B` | Fat macro (alternate), tertiary accent |

### Backgrounds & Surfaces

| Name | Hex | Tailwind | Usage |
|---|---|---|---|
| Page | `#FFFFFF` | `bg-white` | Every screen background — always |
| Card | `#FFFFFF` | `bg-white` | Card surfaces (differentiated by border + shadow, not tint) |
| Input / Chip | `#F5F5F5` | `bg-[#F5F5F5]` | Input fields, pill chips, inactive tab bg, toggle tracks |
| Subtle | `#F5F5F5` | `bg-[#F5F5F5]` | Stat tiles, section chips |
| Green tint | `#EDF4F2` | `bg-[#EDF4F2]` | Protein macro tile bg, AI suggestions, success badges |
| Clay tint | `#FDF1EC` | `bg-[#FDF1EC]` | Carbs macro tile bg |
| Olive tint | `#F4F6EC` | `bg-[#F4F6EC]` | Fat macro tile bg |
| Neutral tint | `#F7F4EC` | `bg-[#F7F4EC]` | Calorie / neutral stat tile bg |

### Borders

| Name | Hex | Tailwind | Usage |
|---|---|---|---|
| Default border | `#EDE6DF` | `border-[#EDE6DF]` | **All cards, inputs, and dividers** |
| Active border | `#2F5D50` | `border-[#2F5D50]` | Focused inputs, selected cards |
| Divider | `#EDE6DF` | `divide-[#EDE6DF]` | List separators inside cards |

> **Note:** The old `#F0F0F0` border token is retired. Use `#EDE6DF` everywhere.

### Text

| Role | Hex | Tailwind | Usage |
|---|---|---|---|
| Primary | `#1A1A1A` | `text-[#1A1A1A]` | Headings, body, labels |
| Secondary | `#6B7280` | `text-[#6B7280]` | Supporting text, subtitles |
| Muted | `#ADADAD` | `text-[#ADADAD]` | Placeholders, disabled, timestamps |
| Brand | `#2F5D50` | `text-[#2F5D50]` | Brand accent text, active labels |
| Clay | `#B06A4E` | `text-[#B06A4E]` | Carbs labels, warm accents |

### Macro Color System

These are fixed. Never reassign them.

```tsx
const MACRO_COLORS = {
  calories: { text: '#1A1A1A', bg: '#F5F5F5' },   // neutral
  protein:  { text: '#2F5D50', bg: '#EDF4F2' },   // forest green
  carbs:    { text: '#B06A4E', bg: '#FDF1EC' },   // clay
  fat:      { text: '#8A9A5B', bg: '#F4F6EC' },   // olive
} as const;
```

---

## 3. Typography

**Font:** `Inter, -apple-system, "SF Pro Display", "Helvetica Neue", sans-serif`

**Base size:** 17px (Apple HIG minimum — prevents iOS auto-zoom on focus)

| Role | Size | Weight | Class | Example usage |
|---|---|---|---|---|
| Display / hero | 26–30px | 900 | `text-[26px] font-black tracking-tight` | Screen titles, recipe name overlays |
| Heading 1 | 20–22px | 800 | `text-[20px] font-black tracking-tight` | Section headings (Today's Log, Meal Planning) |
| Heading 2 | 16–18px | 700 | `text-[16px] font-bold` | Card headings, modal titles |
| Body strong | 14–15px | 600 | `text-[14px] font-semibold` | Food item names, ingredient names |
| Body | 13–14px | 500 | `text-[13px] font-medium` | Descriptions, supporting body copy |
| Label / cap | 10–11px | 700–900 | `text-[10px] font-black uppercase tracking-widest` | Section labels, macro category labels |
| Micro | 9px | 600–700 | `text-[9px] font-bold` | Macro unit labels inside tiles |

**Rules:**
- Section labels above cards: `text-[10px] font-black uppercase tracking-widest text-[#6B7280]`
- Card titles: `font-black` or `font-bold` — never `font-semibold` for headings
- Body copy inside cards: `font-medium` minimum
- Placeholders: `placeholder:text-[#ADADAD]`
- Brand wordmark: `nutra` in `text-[#2F5D50] font-black`, `vida` in `text-[#7BA05B] font-black`

---

## 4. Spacing, Sizing & Touch Targets

### Touch Targets (Apple HIG)

| Element | Min height | Notes |
|---|---|---|
| Primary CTA | `h-14` (56px) | Full-width bottom bar buttons |
| Standard button | `h-12` (48px) | Inline action buttons |
| Input field | `h-11` (44px) | Standard input height |
| Icon button | `w-10 h-10` (40px) | Back buttons, close buttons |
| Tab items | `py-2.5` | Enough padding for comfortable tap |

### Page Layout

```
px-4          horizontal screen padding (16px) — never less on mobile
pt-4 to pt-6  top spacing after status bar / header
pb-28 to pb-32 bottom padding above nav bar
max-w-sm      container max-width on all screens
mx-auto       center the container
```

### Card Padding

```
p-4           standard card interior (16px)
p-4 to p-5   featured / hero cards
px-4 py-3.5  card header rows (with border-b divider)
px-4 py-3    list item rows inside cards
```

### Gaps Between Cards

```
space-y-3    tight stacks (related cards, same section)
space-y-4    standard vertical rhythm between sections
space-y-6    large break between major page sections
gap-2        between buttons or chips in a row
gap-3        between cards in a grid
```

### Border Radius Scale

| Value | Class | Usage |
|---|---|---|
| 10px | `rounded-[10px]` | Tiny chips, inline tags, quantity pills |
| 12px | `rounded-[12px]` | Small action buttons, unit inputs |
| 14px | `rounded-[14px]` | Inputs, form fields, small cards |
| 18–20px | `rounded-[18px]` / `rounded-[20px]` | Standard cards, list containers |
| 22–24px | `rounded-[22px]` / `rounded-[24px]` | Featured cards, modal sheets, hero cards |
| full | `rounded-full` | Pill buttons, avatar circles, macro pills, badge chips |

---

## 5. Elevation — Borders, Shadows & Surfaces

Nutra Vida uses **both** borders and subtle shadows. They work together to create depth without looking heavy.

### The Three Surface Levels

```
Page: bg-white
  └── Card: bg-white + border border-[#EDE6DF] + shadow-[0_2px_8px_rgba(0,0,0,0.05)]
        └── Input: bg-[#F5F5F5] + border-transparent (focus → border-[#EDE6DF])
              └── Chip / badge: bg-[#F5F5F5] or tinted bg, no border
```

### Card Shadow Scale

| Prominence | Shadow | When to use |
|---|---|---|
| Subtle | `shadow-[0_1px_4px_rgba(0,0,0,0.04)]` | Secondary cards, form sections |
| Standard | `shadow-[0_2px_8px_rgba(0,0,0,0.05)]` | Default cards, list containers |
| Elevated | `shadow-[0_4px_16px_rgba(0,0,0,0.08)]` | Featured cards, recipe cards |

### Primary Button Shadow

Primary CTA buttons get a **colored shadow** matching the button fill — this makes them pop off the page:

```tsx
// Forest green CTA
className="bg-[#2F5D50] text-white shadow-[0_4px_16px_rgba(47,93,80,0.30)]"

// On pressed/disabled
className="disabled:opacity-50 active:opacity-90"
```

### Floating / Header Elements

Floating headers, close buttons, and overlays use frosted glass:

```tsx
className="bg-white/90 backdrop-blur-sm border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.10)]"
```

---

## 6. Component Patterns

### Primary CTA Button (full-width)

Used as the main action at the bottom of a screen or sheet:

```tsx
<button
  className="w-full h-14 rounded-full bg-[#2F5D50] text-white text-[15px] font-black
             flex items-center justify-center gap-2
             shadow-[0_4px_20px_rgba(47,93,80,0.32)]
             disabled:opacity-50 active:opacity-90 transition-opacity"
>
  Save Recipe
</button>
```

### Secondary Button (full-width, outlined)

```tsx
<button
  className="w-full h-12 rounded-full border-2 border-[#EDE6DF] bg-white
             text-[#1A1A1A] text-[14px] font-bold
             active:bg-[#F5F5F5] transition-colors disabled:opacity-50"
>
  Cancel
</button>
```

### Inline Action Button Row (e.g. Log + Share)

```tsx
<div className="flex gap-2.5">
  <button className="flex-1 h-11 rounded-full bg-[#2F5D50] text-white text-[13px] font-bold
                     flex items-center justify-center gap-1.5
                     shadow-[0_2px_8px_rgba(47,93,80,0.25)] active:opacity-80">
    <UtensilsCrossed className="w-4 h-4" /> Log
  </button>
  <button className="flex-1 h-11 rounded-full border border-[#EDE6DF] bg-white
                     text-[#2F5D50] text-[13px] font-bold
                     flex items-center justify-center gap-1.5
                     active:bg-[#F5F5F5] transition-colors">
    <Share2 className="w-4 h-4" /> Share
  </button>
</div>
```

### Small Pill Button / Chip

```tsx
// Active chip
<button className="h-8 px-3.5 rounded-full bg-[#2F5D50] text-white text-[11px] font-bold
                   shadow-sm active:opacity-80">
  + Add
</button>

// Inactive chip
<button className="h-8 px-3.5 rounded-full bg-[#F5F5F5] text-[#6B7280] text-[11px] font-bold
                   active:bg-[#EDE6DF] transition-colors">
  Clear
</button>
```

### Standard Card

```tsx
<div className="bg-white rounded-[20px] border border-[#EDE6DF]
                shadow-[0_2px_8px_rgba(0,0,0,0.05)] overflow-hidden">
  {/* Card header with label */}
  <div className="px-4 py-3.5 border-b border-[#EDE6DF]">
    <span className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">
      Ingredients
    </span>
  </div>
  {/* Card body */}
  <div className="px-4 py-4">...</div>
</div>
```

### Tappable Card (navigates or opens sheet)

```tsx
<div
  onClick={handleTap}
  className="bg-white rounded-[22px] border border-[#EDE6DF]
             shadow-[0_4px_16px_rgba(0,0,0,0.07)]
             cursor-pointer active:scale-[0.99] transition-transform overflow-hidden"
>
```

### Macro Stat Tiles (4-column grid)

The signature pattern of the app. Four tiles, each with a tinted background matching its macro color:

```tsx
<div className="grid grid-cols-4 gap-2">
  {[
    { label: 'Calories', value: 320,   unit: 'kcal', color: '#1A1A1A', bg: '#F5F5F5'  },
    { label: 'Protein',  value: 28,    unit: 'g',    color: '#2F5D50', bg: '#EDF4F2'  },
    { label: 'Carbs',    value: 42,    unit: 'g',    color: '#B06A4E', bg: '#FDF1EC'  },
    { label: 'Fat',      value: 8,     unit: 'g',    color: '#8A9A5B', bg: '#F4F6EC'  },
  ].map(({ label, value, unit, color, bg }) => (
    <div key={label}
      className="rounded-[16px] border border-[#EDE6DF] px-1.5 py-3.5
                 flex flex-col items-center gap-1"
      style={{ backgroundColor: bg }}
    >
      <span className="text-[17px] font-black leading-none" style={{ color }}>
        {value}
      </span>
      <span className="text-[9px] font-medium" style={{ color: color + 'AA' }}>
        {unit}
      </span>
      <span className="text-[8px] font-black uppercase tracking-widest" style={{ color }}>
        {label}
      </span>
    </div>
  ))}
</div>
```

### Macro Pill Badges (inside food list items)

Compact color-coded pills for protein/carbs/fat:

```tsx
<div className="flex flex-col gap-1.5 flex-shrink-0">
  <div className="flex items-center gap-1.5 bg-[#EDF4F2] rounded-full px-2.5 py-0.5">
    <span className="text-[10px] font-black text-[#2F5D50]">28g</span>
    <span className="text-[9px] font-semibold text-[#2F5D50]/70">P</span>
  </div>
  <div className="flex items-center gap-1.5 bg-[#FDF1EC] rounded-full px-2.5 py-0.5">
    <span className="text-[10px] font-black text-[#B06A4E]">42g</span>
    <span className="text-[9px] font-semibold text-[#B06A4E]/70">C</span>
  </div>
  <div className="flex items-center gap-1.5 bg-[#F4F6EC] rounded-full px-2.5 py-0.5">
    <span className="text-[10px] font-black text-[#8A9A5B]">8g</span>
    <span className="text-[9px] font-semibold text-[#8A9A5B]/70">F</span>
  </div>
</div>
```

### Input Field

```tsx
<Input
  className="bg-[#F5F5F5] border-transparent h-11 rounded-[14px]
             text-[14px] text-[#1A1A1A] placeholder:text-[#ADADAD]
             focus:border-[#EDE6DF] focus:bg-white transition-colors"
/>

// Inside a white card (gets #F5F5F5 bg to contrast)
<textarea
  className="w-full bg-[#F5F5F5] border border-transparent rounded-[12px]
             px-3.5 py-2.5 text-[14px] text-[#1A1A1A] placeholder:text-[#ADADAD]
             resize-none focus:outline-none focus:border-[#EDE6DF] focus:bg-white
             transition-colors"
/>
```

### Selection Chips / Meal Type Selector

Stacked emoji + label, 4-column grid, active = green with shadow:

```tsx
<button
  className={`flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-[14px] border
              transition-all ${
    isActive
      ? 'bg-[#2F5D50] border-[#2F5D50] text-white shadow-[0_2px_8px_rgba(47,93,80,0.25)]'
      : 'bg-[#F5F5F5] border-transparent text-[#6B7280] active:bg-[#EDE6DF]'
  }`}
>
  <span className="text-[18px] leading-none">🌅</span>
  <span className={`text-[10px] font-bold leading-none ${isActive ? 'text-white' : 'text-[#6B7280]'}`}>
    Breakfast
  </span>
</button>
```

### Avatar with Gradient Ring

Profile avatars get a green→moss→clay gradient ring:

```tsx
<div
  className="w-[86px] h-[86px] rounded-full p-[3px]"
  style={{ background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)' }}
>
  <img
    src={avatarUrl}
    className="w-full h-full rounded-full object-cover border-2 border-white"
  />
</div>
```

### Floating Close / Back Button (over photo)

Used on recipe detail, modal overlays, etc.:

```tsx
<button
  className="w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm
             border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.12)]
             flex items-center justify-center active:bg-[#F5F5F5] transition-colors"
>
  <X className="w-4 h-4 text-[#1A1A1A]" />
</button>
```

### Hero Photo with Gradient Overlay and Title

Edge-to-edge photo, gradient at the bottom, title overlaid:

```tsx
<div className="relative w-full bg-[#EDE6DF]" style={{ aspectRatio: '4/3' }}>
  <img src={photoUrl} className="w-full h-full object-cover" />
  {/* Gradient overlay */}
  <div className="absolute inset-x-0 bottom-0 h-32
                  bg-gradient-to-t from-black/65 to-transparent" />
  {/* Title overlay */}
  <div className="absolute bottom-0 left-0 right-0 px-5 pb-4">
    <span className="text-[10px] font-bold uppercase tracking-widest text-white/75">
      {category}
    </span>
    <h2 className="text-[22px] font-black text-white leading-tight drop-shadow-sm">
      {recipeName}
    </h2>
  </div>
</div>
```

### Tab Bar (underline style)

```tsx
<div className="sticky top-0 z-10 bg-white border-b border-[#EDE6DF]">
  <div className="flex px-4 gap-1">
    {tabs.map((tab) => (
      <button
        key={tab.key}
        className={`flex-1 py-3.5 text-[13px] font-bold transition-all relative
                    ${activeTab === tab.key ? 'text-[#2F5D50]' : 'text-[#6B7280]'}`}
      >
        {tab.label}
        {activeTab === tab.key && (
          <span className="absolute bottom-0 left-2 right-2 h-[2.5px]
                           bg-[#2F5D50] rounded-full" />
        )}
      </button>
    ))}
  </div>
</div>
```

### Mode Tab Switcher (segmented control)

```tsx
<div className="flex bg-[#F5F5F5] rounded-[18px] p-1 gap-1">
  {tabs.map(({ key, icon: Icon, label }) => {
    const active = mode === key;
    return (
      <button
        key={key}
        className={`flex-1 flex flex-col items-center justify-center gap-1
                    pt-2.5 pb-2 rounded-[12px] transition-all relative
                    ${active ? 'bg-white' : 'active:bg-black/5'}`}
      >
        <Icon className={`w-[18px] h-[18px] ${active ? 'text-[#2F5D50]' : 'text-[#6B7280]'}`}
              strokeWidth={active ? 2.5 : 1.75} />
        <span className={`text-[10px] font-bold ${active ? 'text-[#2F5D50]' : 'text-[#6B7280]'}`}>
          {label}
        </span>
        {active && (
          <span className="absolute bottom-1 left-1/2 -translate-x-1/2
                           w-4 h-[2.5px] rounded-full bg-[#2F5D50]" />
        )}
      </button>
    );
  })}
</div>
```

### Ingredient / Food List Row (inside a card)

```tsx
<div className="divide-y divide-[#EDE6DF]">
  {items.map((item, i) => (
    <div key={i} className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-1.5 h-1.5 rounded-full bg-[#2F5D50]/40 flex-shrink-0" />
        <span className="text-[14px] font-medium text-[#1A1A1A] leading-snug">
          {item.name}
        </span>
      </div>
      <span className="text-[12px] font-semibold text-[#6B7280] flex-shrink-0
                       bg-[#EDE6DF] rounded-full px-2.5 py-0.5">
        {item.quantity} {item.unit}
      </span>
    </div>
  ))}
</div>
```

### Empty State

```tsx
<div className="flex flex-col items-center justify-center py-16 gap-3">
  <div className="w-14 h-14 rounded-full bg-[#F5F5F5] border border-[#EDE6DF]
                  flex items-center justify-center">
    <ChefHat className="w-6 h-6 text-[#B06A4E]" />
  </div>
  <p className="text-[13px] font-medium text-[#6B7280]">No recipes yet</p>
</div>
```

### Section List Button (Protein Shakes, Browse Recipes, etc.)

```tsx
<button className="w-full bg-white rounded-[18px] p-4 border border-[#EDE6DF]
                   text-left flex items-center justify-between
                   shadow-[0_1px_4px_rgba(0,0,0,0.04)] active:bg-[#F5F5F5] transition-colors">
  <div className="flex items-center gap-3">
    <div className="w-9 h-9 rounded-full bg-[#EDF4F2] flex items-center justify-center">
      <BookOpen className="w-4 h-4 text-[#2F5D50]" />
    </div>
    <span className="font-bold text-[#1A1A1A] text-[14px]">Browse Recipes</span>
  </div>
  <ChevronRight className="w-4 h-4 text-[#6B7280]" />
</button>
```

### Photo Upload Dropzone

```tsx
<button className="w-full flex items-center justify-center gap-2 py-3
                   rounded-[14px] border-2 border-dashed border-[#D1C9C0]
                   text-[13px] text-[#6B7280] font-semibold
                   active:bg-[#F5F5F5] transition-colors">
  <Camera className="w-4 h-4" />
  Add photos
</button>
```

### Sticky Bottom Action Bar

Always uses `bg-white/95 backdrop-blur-sm` so content scrolling underneath is readable:

```tsx
<div className="flex-shrink-0 px-4 pb-5 pt-3
                bg-white/95 backdrop-blur-sm border-t border-[#EDE6DF]">
  {/* Buttons go here */}
</div>
```

---

## 7. Animation & Motion

Use **Motion** (`motion/react`) for all UI animations.

```tsx
// Page enter
<motion.div
  initial={{ opacity: 0, y: 12 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.3 }}
/>

// Card tap feedback
<motion.div whileTap={{ scale: 0.99 }}>

// List stagger
const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } };
```

**Rules:**
- Micro-interactions: 0.15–0.25s
- Page transitions: 0.25–0.35s
- Never animate `width`, `height`, `top`, `left` — use `transform` equivalents
- Respect `prefers-reduced-motion`
- Use `active:scale-[0.98]` or `active:scale-[0.99]` on tappable cards (Tailwind, no JS needed for static presses)

---

## 8. Project Structure

```
/
├── src/                          # Frontend (React + TypeScript)
│   ├── app/
│   │   ├── screens/              # Full-page views (one file per route)
│   │   ├── components/
│   │   │   ├── ui/               # Primitive UI (button, input, dialog — no business logic)
│   │   │   └── *.tsx             # Feature components (FoodListItem, MacroProgressBar…)
│   │   ├── services/             # API client layer (one file per domain)
│   │   ├── context/              # React Context providers (AppContext, AuthContext)
│   │   ├── data/                 # Static types, seed shapes, mock data
│   │   └── utils/                # Pure utility functions
│   ├── styles/
│   │   ├── theme.css             # CSS custom properties — single source of truth
│   │   ├── index.css             # Stylesheet entry point
│   │   ├── fonts.css             # Font-face declarations
│   │   └── tailwind.css          # Tailwind directives
│   └── i18n/                     # Translation files
│
├── backend/                      # Express API
│   └── src/
│       ├── server.js
│       ├── routes/
│       ├── controllers/
│       ├── models/
│       ├── services/
│       ├── middleware/
│       └── config/
│
├── guidelines/                   # This directory — project documentation
└── ios/                          # Capacitor iOS project
```

**Rules:**
- Screens live in `screens/` — never nest a screen inside another screen
- `ui/` components are **generic and stateless** — no API calls, no context reads
- Feature components outside `ui/` may contain domain logic but stay composable

---

## 9. Naming Conventions

| Category | Convention | Example |
|---|---|---|
| Screen files | `PascalCase.tsx` | `Home.tsx`, `LogFood.tsx` |
| Feature components | `PascalCase.tsx` | `FoodListItem.tsx` |
| UI primitives | `PascalCase.tsx` | `button.tsx` *(lowercase for shadcn compat)* |
| Services | `camelCase + Service.ts` | `recipeService.ts` |
| Hooks | `use` prefix | `useApp()`, `useAuth()` |
| Context files | `PascalCase + Context.tsx` | `AppContext.tsx` |
| Constants | `UPPER_SNAKE_CASE` | `LOG_MEAL_TYPE_OPTIONS` |
| Variables / functions | `camelCase` | `userProfile`, `handleSave` |
| Types / interfaces | `PascalCase` | `FoodItem`, `MealType` |

---

## 10. TypeScript Conventions

- **Prefer `interface` for object shapes, `type` for unions/intersections**
- **Never use `any`** — use `unknown` and narrow
- **Explicit return types** on public service functions; infer elsewhere
- **Avoid non-null assertion (`!`)** — use optional chaining

```ts
// Preferred
const name = user?.profile?.displayName ?? 'Anonymous';

// Avoid
const name = user!.profile!.displayName;
```

---

## 11. API & Services Layer

One service file per domain. Services are plain objects with async methods:

```ts
export const recipeService = {
  async getRecipes(): Promise<Recipe[]> {
    const res = await apiClient.get<Recipe[]>('/recipes');
    return res.data ?? [];
  },
};
```

**Response shape:**
```json
{ "success": true, "data": { ... }, "message": "optional" }
```

---

## 12. State Management

- **Global state:** React Context (`AppContext`, `AuthContext`) — truly app-wide data only
- **Server state:** `useEffect` → local `useState` in screens
- **Ephemeral UI state:** `useState` local to the component
- **No Redux / Zustand** — keep the stack minimal

---

## 13. Backend Conventions

Routes are thin — they define verb, path, middleware, and delegate to a controller:

```js
router.get('/recipes',    protect, recipeController.getAll);
router.post('/recipes',   protect, recipeController.create);
```

Controllers always use try-catch + `next(err)`. Never write DB queries in a controller — use a service.

---

## 14. Database Models

```js
const RecipeSchema = new mongoose.Schema(
  {
    userId:   { type: String, required: true, index: true },
    name:     { type: String, required: true },
    category: { type: String, enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
  },
  { timestamps: true }
);
```

**Rules:**
- Always include `timestamps: true`
- Use `enum` on fields with a fixed value set
- Add compound indexes for field pairs queried together

---

## 15. Internationalization

All user-visible strings must go through `t()`:

```tsx
const { t } = useTranslation();
<h1>{t('logFood.title')}</h1>
```

Keys: `screen.element` or `common.action` dot notation.

---

## 16. Error Handling

**Frontend:**
```ts
try {
  await recipeService.save(payload);
} catch (err) {
  toast.error(err instanceof Error ? err.message : 'Something went wrong');
}
```

- User-facing errors: `toast.error()` (Sonner)
- Background failures: fail silently, `console.warn`
- Form validation: React Hook Form inline errors

**Backend:**
- All routes: `try { ... } catch (err) { next(err) }`
- Global error handler formats responses
- Never expose stack traces in production

---

## 17. Git & Branching

- **Main:** `main` — always deployable
- **Feature branches:** `claude/branch-name` (AI) or `feature/short-description`
- **Hotfixes:** `hotfix/short-description`

Commit message format:
```
feat(recipes): add hero photo gradient overlay on view screen
fix(auth): handle expired refresh token gracefully
style(food-logger): update macro tiles to tinted backgrounds
```

- PRs require summary + test plan
- Never force-push `main`
- Rebase onto `main` before opening a PR
