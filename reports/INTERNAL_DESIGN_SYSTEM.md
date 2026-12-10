# Internal Design System — Authenticated App (Phase 3)

Status: **target spec + partially applied layer.** Applied rules are marked ✅; the rest is the migration target. Nothing here renames DOM IDs/classes that `fitfuel.js` depends on (814 IDs, `.view.active`, `.modal-backdrop.open`, inline-handler globals).

## Tokens (target)
- **Colour:** one accent (blue `#2563eb` on light, sky-tinted on dark); semantic success/warn/danger/info. Bright hues are large-text/dark-bg only. Small text ≥4.5:1 in both themes.
- **Surfaces:** page bg solid/very subtle gradient, **no fixed attachment** ✅ (applied); panels flat white/card with 1px hairline + one soft shadow (applied to `.panel`, `.metric-card-v2`); glass reserved for header, modals, popovers only.
- **Radius:** 10px controls, 14px cards ✅ (applied), 16px modals ✅ (applied), pill only for chips/avatars.
- **Type:** Plus Jakarta Sans (dashboard) — one family, weights 400/600/700/800; scale 12/14/16/20/24/32. Landing keeps Syne+Outfit. (Migration pending — loaded-font cleanup not yet done.)
- **Spacing:** 4px base (4/8/12/16/24/32). Inline styles (1,615 in dashboard.html) migrate opportunistically.
- **Motion:** ≤300ms ease-out; `prefers-reduced-motion` disables animation ✅ (applied globally previous session); carousel autoplay needs pause control (residual).
- **Focus:** `:focus-visible` 2px outline everywhere ✅ (applied).

## Components
- **Sidebar nav:** flat rows, 10px radius ✅, active = filled soft tint + left indicator dot (existing), labels = user words (Today/Training/Nutrition…) — the word "Accounts" for Profile is vague; rename when touching nav (residual, JS SECTION_VIEW_MAP keys depend on view ids, not labels — label-only change is safe but was left for a dedicated nav pass).
- **Mobile nav:** 4 items (Today / Workout / Nutrition / More) ✅ (duplicate removed); 44px+ targets; safe-area padding.
- **Metric cards:** number first, label small caps, delta only when real. No fabricated deltas.
- **Charts:** only from real log/profile data ✅ (7-day calorie chart now real; donut goals from profile).
- **Buttons:** `.solid-button` flat 10px radius ✅; emoji never as sole icon — text or SVG.
- **Forms/modals:** labelled controls, inline errors (role=alert), pending/disabled states, Enter submits — pattern now used by auth modal; apply to food/profile forms in follow-up.
- **Empty states:** honest copy + next action (e.g. chart "No logged days yet" ✅).

## Breakpoints
≤600 phone (bottom nav, single column), ≤900 tablet (drawer sidebar), ≥1024 desktop (sidebar + content max-width). Verified: no horizontal overflow 320→1920 ✅.

## Residual migration (not done here)
Delete Tailwind line-1 blob + duplicate `--glass-*` token blocks after verifying zero visual regression per view; unify `--accent` collisions; font-load diet; radius/shadow/hash-colour sweeps via codemod + screenshot diff per view.
