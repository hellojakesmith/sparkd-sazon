# Nutra Vida Nutrition App — Style Guidelines (Modern Nutrition Pop Theme 🍓)

## Overview

This document defines the complete design system for the Nutra Vida Nutrition App using the **Modern Nutrition Pop** theme.

This system is designed for:

* Mass adoption
* Beginner-friendly onboarding
* Visually engaging food tracking
* Positive, motivating user experience

The product should feel:

* Bright
* Energetic
* Approachable
* Effortless to use

---

# 1. Design Principles

## 1.1 Core Philosophy

* Make healthy choices feel easy
* Reduce intimidation around nutrition
* Encourage consistency through visual feedback
* Prioritize clarity and speed

## 1.2 UX Goals

* Logging food should feel fast and satisfying
* Macros should be easy to understand at a glance
* Visuals should reinforce positive behavior

---

# 2. Color System

## 2.1 Primary Palette

* Base White: #FFFFFF
* Soft Background: #FFF8F6
* Light Neutral: #F3F4F6

## 2.2 Fruit Accent Colors

* Strawberry (Primary): #FF4D6D
* Mango: #FFB703
* Blueberry: #4361EE
* Kiwi: #4CC9A6
* Grape: #9D4EDD

## 2.3 Neutral Palette

* Gray 900: #111111
* Gray 700: #374151
* Gray 500: #6B7280
* Gray 300: #D1D5DB
* Gray 100: #F3F4F6

## 2.4 Semantic Colors

* Success: #4CC9A6
* Warning: #FFB703
* Error: #FF4D6D
* Info: #4361EE

## 2.5 Usage Rules

* Use white as the primary background (80% of UI)
* Use fruit colors sparingly for emphasis
* Assign colors to macros consistently:

  * Protein: Strawberry
  * Carbs: Mango
  * Fat: Blueberry

---

# 3. Typography System

## 3.1 Font Family

* Primary: Inter

## 3.2 Scale

### Display

* 42–48px / Bold

### Heading 1

* 28–32px / Bold

### Heading 2

* 22–24px / SemiBold

### Heading 3

* 18px / Medium

### Body

* 16px / Regular

### Caption

* 14px / Regular

### Micro

* 12px / Medium

## 3.3 Numeric Emphasis

* Calories/macros:

  * 32–40px
  * Bold
  * Use accent color sparingly

## 3.4 Rules

* Keep typography light and breathable
* Avoid dense blocks of text

---

# 4. Spacing System

## 4.1 Base Unit

* 8px grid system

## 4.2 Scale

* 4px
* 8px
* 12px
* 16px
* 24px
* 32px
* 48px

## 4.3 Layout Rules

* Minimum padding: 16px
* Section spacing: 24–48px

---

# 5. Layout System

## 5.1 Grid

* Mobile-first
* 4-column flexible grid

## 5.2 Card System

* Radius: 20–24px
* Padding: 16–20px
* Background: White
* Border: 1px solid #F3F4F6

## 5.3 Depth

* Very soft shadows only
* Avoid heavy elevation

---

# 6. Components

## 6.1 Buttons

### Primary

* Background: Strawberry (#FF4D6D)
* Text: White
* Radius: 20px
* Height: 48–52px

### Secondary

* Background: #F3F4F6
* Text: #111111

### Ghost

* No background
* Text: Accent color

### States

* Hover: Slight scale (1.02)
* Active: Scale (0.97)
* Disabled: Opacity 0.5

---

## 6.2 Inputs

* Background: #F9FAFB
* Border: 1px solid #E5E7EB
* Radius: 16px
* Padding: 12–16px

---

## 6.3 Cards

* Soft shadow (y: 2, blur: 8)
* Rounded corners (20px)
* Light hover lift

---

## 6.4 Macro Progress Bars

* Height: 10–12px
* Rounded full pill shape
* Color-coded by macro

---

## 6.5 Food Items

* Include:

  * Name
  * Calories
  * Macro summary
* Optional food icon or color tag

---

# 7. Motion & Animation

## 7.1 Philosophy

* Playful but subtle
* Reinforce actions
* Never distracting

## 7.2 Timing

* Fast: 120ms
* Standard: 200ms
* Smooth: 300ms

## 7.3 Easing

* ease-out
* cubic-bezier(0.4, 0, 0.2, 1)

## 7.4 Core Animations

### Tap Feedback

* Scale: 0.97
* Duration: 120ms

### Card Interaction

* Lift: -3px
* Shadow increase

### Modal Entry

* Fade + slight upward motion

### Progress Fill

* Smooth animated fill

### Delight Animations

* Confetti burst when hitting goals (subtle)
* Pulse effect on completed macros

---

# 8. AI Interaction Design

## 8.1 AI Presence

* Friendly, helpful tone
* Presented as cards or chat

## 8.2 Behavior

* Suggest foods based on remaining macros
* Adjust portions automatically

## 8.3 UI Patterns

* Chat bubbles
* Suggestion chips
* Highlighted insights

---

# 9. Data Visualization

## 9.1 Principles

* Simple, colorful, easy to scan

## 9.2 Charts

* Line charts for progress
* Donut charts for macros

## 9.3 Rules

* Use color sparingly
* Highlight only key metrics

---

# 10. Iconography

## 10.1 Style

* Rounded
* Friendly
* Slightly playful

## 10.2 Usage

* Support quick scanning

---

# 11. Navigation

## 11.1 Structure

* Bottom navigation:

  * Home
  * Log
  * Recipes
  * AI
  * Progress

## 11.2 Behavior

* Clear active states
* Minimal transitions

---

# 12. Feedback States

## 12.1 Success

* Green accent
* Optional celebratory animation

## 12.2 Error

* Red highlight
* Friendly messaging

## 12.3 Empty States

* Encouraging tone
* Simple CTA

---

# 13. Performance Guidelines

* Keep animations lightweight
* Prioritize responsiveness
* Use skeleton loaders

---

# 14. Accessibility

* Maintain contrast ratios
* Minimum tap size: 44px
* Support dynamic text scaling

---

# 15. Tone & Messaging

## Voice

* Friendly
* Encouraging
* Simple

## Examples

* "You’re doing great"
* "Let’s hit your protein goal"
* "Add your next meal"

---

# 16. Do / Don’t

## Do

* Keep UI light and breathable
* Use color intentionally
* Make interactions feel rewarding

## Don’t

* Overuse bright colors
* Overcomplicate tracking
* Overload with data

---

# Final Note

This theme transforms nutrition tracking into a visually enjoyable, low-friction experience. Every interaction should feel positive, simple, and motivating—helping users stay consistent without feeling overwhelmed.
