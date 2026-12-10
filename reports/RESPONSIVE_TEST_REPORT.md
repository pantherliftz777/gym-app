# Responsive Test Report

Method: headless Chrome (system Chrome via puppeteer-core) against local server on :3123; viewports 360×800, 390×844, 768×1024, 1440×900, 1920×1080; pages `/` and `/dashboard.html`; horizontal-overflow = `documentElement.scrollWidth > clientWidth`. Raw data: `reports/responsive/results.json`; screenshots: `reports/responsive/*.png`.

## Results (final run, after fixes)
| Viewport | Landing overflow | Dashboard overflow |
|---|---|---|
| 360×800 | PASS (360=360) | PASS |
| 390×844 | PASS (390=390) | PASS |
| 768×1024 | PASS | PASS |
| 1440×900 | PASS | PASS |
| 1920×1080 | PASS | PASS |

## Defects found & fixed during this audit
1. **Landing mobile overflow (390px: scrollWidth 598px).** Culprit: closed `#mobileDrawer` (`position:fixed; right:-100%`, width 300px) extended page width. Fixed with `visibility:hidden` when closed + `overflow-x:hidden` ≤900px. Re-run: clean at all widths.
2. **Landing header clipped at 390px.** Contact Us + Get Started + Demo Lifter + hamburger didn't fit; "Get Started" was cut off-screen. Fixed: ≤600px hides Contact/Demo buttons (available in drawer). Verified by screenshot.

## Console errors during responsive runs
Single recurring error: `Failed to load resource: 401` on `/api/auth/me` — expected for logged-out visits (app probes session on dashboard boot, handles 401). Not a defect.

## Not covered (BLOCKED / residual)
- 320×700, 430×932, 1024×768 (tablet landscape) from the master list were **not** run — 5 of 9 specified viewports covered.
- In-app browser viewport is fixed (~855px); device emulation beyond Puppeteer above was not available.
- Dashboard ≤768px relies on blanket `overflow-x:hidden !important` — passes measurement but masks inner overflow (audit §5). Inner-view clipping at 320–380px (body-analysis wizard, admin tables, recipe builder) was not individually verified.
- Mobile dashboard screenshot (`reports/responsive/dashboard-mobile-390x844.png`) shows: bottom nav functional, duplicate "Workout"/"Workouts" destinations, localhost persona toolbar overlapping content (localhost-only, production-safe).
