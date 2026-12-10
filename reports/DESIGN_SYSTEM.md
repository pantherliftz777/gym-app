# Design System — FitFuel (consolidated specification)

Purpose: one visual language for landing + dashboard. This documents the **target system** and what was actually applied this audit. Existing CSS has three stacked token systems (`--ff-*`, `--glass-*`, Tailwind v4 oklch blob on line 1 of dashboard-styles.css) plus `--accent` collisions between `styles.css` and `dashboard-styles.css`. **Do not add a fourth.** Pick one (recommendation: keep `--ff-*` as canonical, alias `--glass-*` to it, delete the third override block) — that consolidation is **not done yet** (see Residual) because 1,862 `!important` rules make blind deletion risky.

## Typography
- Display: Syne 700/800 (landing_open only). Body/UI: Plus Jakarta Sans (dashboard) / Outfit (landing). Currently 15 weights loaded across 3 families; target ≤2 families, ≤4 weights per page. Dashboard custom CSS uses Plus Jakarta exclusively (`--glass-font-family`); Syne/Outfit loads on dashboard are dead weight.
- Scale target: 12/14/16/20/24/32/48 — today 185 distinct font-size values exist in dashboard CSS (33 below 11px). Migrate gradually; do not mass-replace.

## Colour
- Brand accent: landing lime `#CEFF1A` (dark) / `#0E9F6E` (light); dashboard blue `#2563eb`, mint `#16C79A`. **Three primaries is the core inconsistency** — long-term pick one accent and demote others to semantic roles (success/info).
- Contrast rule: bright hues (`#38BDF8`, `#16C79A`, `#F59E0B`, `#94A3B8`) are **large-text/decorative/dark-background only** (fail ≤2.6:1 on white). Small text on light surfaces must be ≥4.5:1.
- Semantic: success green, warning amber (darkened for light bg), danger red, info sky (darkened for light bg).

## Spacing / radius / elevation
- Spacing: 4px base scale (4/8/12/16/24/32/48). No tokens exist today; 1,615 inline styles in dashboard.html bypass any scale.
- Radius: adopt existing `--ff-radius-sm…xl` scale; stop at 4 values (8/12/16/24 + pill). Today: 42 distinct values.
- Elevation: 3-step shadow scale. Today: 242 distinct shadow values. Avoid glow borders; glass only on header/modals/menus/popovers (today 215 backdrop-filters — restraint target).

## Components (rules for future work)
- Buttons: one primary, one ghost, one danger style per surface; min touch target 44px on coarse pointers; every icon-only button gets `aria-label` (boot helper `labelIconButtons()` in fitfuel.js covers static ones).
- Focus: `:focus-visible { outline: 2px solid accent; outline-offset: 2px }` — **applied globally this audit** in both stylesheets.
- Motion: transitions ≤300ms ease-out; **all animation respects `prefers-reduced-motion`** — **applied globally this audit**. No autoplaying carousels without pause control (hero carousel still 1.8s autoplay — residual).
- Modals: `role=dialog aria-modal`, focus in, Tab trap, Escape close, focus restore — **implemented centrally in openModal/closeModal this audit**. Beta modals still use bespoke display toggling — reconcile later.
- Icons: inline SVG (Lucide-style set already used in sidebar). Emoji only as content glyphs (✓/★), never as the sole icon in controls.
- Imagery: real photography preferred; no baked-in text or third-party logos in hero assets. WebP/AVIF + width/height + lazy below-fold is the target (currently 0 WebP, 6/38 lazy on dashboard).

## Responsive rules
- Breakpoints: ≤600 (phone), ≤900 (tablet/nav collapse), ≥1024 (desktop). Mobile is designed, not scaled-down desktop: bottom nav (dashboard), drawer nav (landing), header actions pruned ≤600px (**applied**).
- No horizontal overflow at any width (verified 360→1920 this audit). Overflow must be fixed at the element, not masked with `overflow-x:hidden` (dashboard still masks at ≤768px — residual debt).

## What was applied this audit (CSS layer only, DOM contracts untouched)
1. Landing hero: smaller clamp heading, clean photo card (no baked text/logos).
2. Global `:focus-visible` in `styles.css` + `dashboard-styles.css`.
3. Global `prefers-reduced-motion` in both stylesheets.
4. Mobile drawer `visibility:hidden` when closed (AT/keyboard + overflow fix).
5. ≤600px header pruning on landing.

## Residual (not done, needs dedicated passes)
Token consolidation (one of `--ff-*`/`--glass-*`), radius/shadow scale migration, light-mode contrast token darkening, emoji→SVG sweep in generated templates, image WebP conversion + dimensions/lazy audit, typography load reduction (drop unused families per page).
