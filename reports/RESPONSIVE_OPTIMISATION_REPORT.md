# Responsive Optimisation Report — Post-Login App (Phase 6)

Method: headless Chrome (Puppeteer) against local server :3123, all 9 required viewports, `/dashboard.html`. Overflow = `scrollWidth > clientWidth`. Raw: `reports/responsive/postlogin-results.json`. Screenshots: `reports/responsive/dashboard-postlogin-{320x700,768x1024,1920x1080}.png`, copies in `reports/mobile|tablet|desktop/`.

## Results (final run)
| Viewport | Overflow | Bottom nav | Mobile buttons |
|---|---|---|---|
| 320×700 | PASS (320=320) | visible | 4 |
| 360×800 | PASS | visible | 4 |
| 390×844 | PASS | visible | 4 |
| 430×932 | PASS | visible | 4 |
| 768×1024 | PASS | visible | 4 |
| 1024×768 | PASS | hidden (sidebar layout) | — |
| 1366×768 | PASS | hidden | — |
| 1440×900 | PASS | hidden | — |
| 1920×1080 | PASS | hidden | — |

Zero page errors at every viewport. Duplicate mobile "Workout/Workouts" button removed this session (was 5 buttons, 2 same destination) → 4.

## Visual checks
- **320px:** topbar stacks correctly; greeting single; carousel + cards fit; bottom nav labels readable; persona toolbar (localhost-only) overlaps content in local dev — not present in production (hostname-gated).
- **768px:** bottom nav still shown (≤768 breakpoint) with sidebar available via hamburger — acceptable tablet pattern.
- **1920px:** sidebar + content use width well; metric row spans container; chart cards align. No stretched hero distortion.
- Previous in-app-browser captures at 855px (logged in) also clean.

## Residual risks (not measured, honest)
- Dashboard ≤768px relies on blanket `overflow-x:hidden !important` in legacy CSS — page-level overflow passes, but *inner* clipping in dense views (body-analysis wizard, admin tables, recipe builder) at 320px was not individually screenshot-verified this session.
- Content inside hidden views (display:none) still downloads images — mitigated by lazy-loading added this session (28 images), carousel clones exempted.
- Tablet-landscape screenshots not captured (measurement only).
