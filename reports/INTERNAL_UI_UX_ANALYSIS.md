# Internal UI/UX Analysis (Phase 2 — forensic review of authenticated app)

Evidence: logged-in browser screenshots at 855px (`reports/after/`, `reports/qa/`), Puppeteer captures at 320/768/1920 (`reports/mobile|tablet|desktop/`), source analysis of `dashboard-styles.css` (13,442 lines).

## Why it looked unprofessional
1. **Sediment, not a system:** dashboard CSS stacks a minified Tailwind blob (line 1) + `--ff-*` tokens + `--glass-*` tokens redefining the same values 2–4× + 1,862 `!important`. `styles.css` loads *after* and redefines `--accent` by cascade luck. 236 variables, 457 definitions.
2. **Glass everywhere:** 215 `backdrop-filter` declarations, 403 "glass" mentions, fixed-attachment gradient mesh on `body` → expensive repaints and text sitting on blur over gradients (contrast varies with background).
3. **Shape chaos:** 451 border-radius declarations / 42 distinct values; 335 box-shadow declarations / 242 distinct. Every surface is a large rounded pillowy card with glow.
4. **Colour chaos:** 280 distinct hex in CSS + 659 in inline styles. Three competing brand primaries (landing lime `#CEFF1A`, dashboard blue `#2563eb` ×124, mint `#16C79A`). Light-mode small text fails WCAG badly (sky 2.14:1, mint 2.17:1, amber 2.15:1, slate-400 2.56:1 on white).
5. **Typography without scale:** 185 distinct font sizes; 15 font weights loaded across 3 families; dashboard loads Syne/Outfit but uses only Plus Jakarta Sans (dead loads). 33 declarations under 11px.
6. **Template tells:** hero carousel of AI promo renders with baked-in fake UI numbers; duplicate greetings; four streak widgets showing three different numbers; two search boxes doing two different things; two notification bells; hub sub-navs repeating sidebar destinations on 12 views; emoji used as icons in generated buttons while sidebar uses proper SVG.
7. **Density inversion:** the Today view leads with a ~460px decorative carousel before any user data; real metrics are below the fold. Exercise library renders 954 buttons into DOM.

## Page-by-page notes
- **Today:** greeting duplication (fixed), fake chart + fake metric fallbacks (fixed), carousel dominance ← residual (images are the feature's visual identity; replacing all 4 promo renders with real photography is a content task, tracked in BUG_TRACKER R-12).
- **Sidebar:** section labels inconsistent ("Labs (Beta)" vs "Accounts" for Profile), active state is a pill+dot (fine), duplicate hamburger affordances (sidebar toggle appears twice in screenshot at 855px: header button + sidebar's own button).
- **Topbar:** search truncates ("...or as|"), weather chip is real data (Open-Meteo) ✓, sync pill honest ✓.
- **Modals (32):** only 2 had dialog semantics before previous session's central fix; bespoke beta modals still bypass `openModal` (residual).
- **Forms:** labels mostly wrapping (valid) but only 14 `label[for]`; 29 controls unlabelled (searches, chat, file inputs, API keys) — boot-time aria pass helps buttons only.
- **Mobile:** bottom nav duplicated Workout (fixed), persona toolbar (localhost-only) overlaps bottom nav on small screens during dev — production-safe but confusing in local QA.

## What "good" looks like here (target)
Flat, hairline-separated surfaces on a calm background; one accent; 12–16px radii; single soft shadow step; dense-but-readable data (tables/lists for library & logs, charts only where data is real); greeting once; metrics above the fold; carousel demoted or replaced with real photography.

## Applied this session
Design-layer CSS overrides (see INTERNAL_DESIGN_SYSTEM.md) + content fixes (greetings, metrics, chart, pills, search ID, duplicate nav/ID, emoji prefixes). Full token consolidation (deleting the Tailwind blob / duplicate token sets) is **not** safe to do blindly due to `!important` sediment — tracked as residual R-06/R-11 in BUG_TRACKER.
