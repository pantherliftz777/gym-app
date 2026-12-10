# UI/UX Audit (Agent 2 forensic + Agent 6 a11y/perf, merged)

Method: source inspection of `public/` + live browser inspection (in-app browser + headless Chrome/Puppeteer) at 855px, 390px, 360px, 768px, 1440px, 1920px. Screenshots: `reports/after/`, `reports/responsive/`.

## Page-by-page findings

### Landing (`public/index.html`)
- **Hero (before):** oversized headline (clamp to 6.8rem) overlapped the athlete PNG which itself contained baked-in promo text and third-party brand logos (Adidas/Puma/North Face visible). Floating metric cards overlapped image edges. → **Fixed:** clean gym photograph card (`fitfuel-workout-action.jpg`), headline clamp reduced, photo-mask removed. See `reports/after/landing-desktop-855w.jpg`.
- **Mobile header (before):** at 390px the Contact/Get Started/Demo buttons overflowed and were clipped on the right. → **Fixed:** ≤600px hides Contact/Demo (still in drawer). Verified screenshot `reports/responsive/landing-mobile-390x844.png`.
- **Mobile drawer (before):** closed drawer (`right:-100%`) contributed ~598px scrollWidth at 390px → horizontal overflow; drawer links also keyboard-focusable while invisible. → **Fixed:** `visibility:hidden` when closed + `overflow-x:hidden` ≤900px. Re-verified: 0 overflow at all 5 viewports.
- **1RM calculator was dead:** `app.js:142` looked up `#epleyResult`, HTML id is `#calc1RMVal`; result frozen at static text. → **Fixed** (fallback ID chain). Verified live: 100kg×10 → "133 kg".
- Prefilled demo credentials in landing auth form source (`value="jordan.davis@fitfuel.ai"`, `value="Password123!"`) — landing gate is fake (any submit sets `fitfuel_auth=true`). Dashboard auth is real (`FF.login`). **Residual:** landing form should not ship credential-shaped defaults.

### Dashboard (`public/dashboard.html` + `fitfuel.js`, 18 views / 32 modals)
- Duplicate contradictory greetings side by side ("Good evening, Jordan" live-clock vs "Good Morning, Jordan Davis!… Oct 24" static) plus fabricated weather ("20°C Partly Cloudy Delhi") and a hardcoded demo persona in preview mode. Honest-state issue: preview should label sample data as sample.
- Persona-switcher toolbar ("Test As: …") renders on localhost only (hostname-gated in `persona-switcher.js:9-17`) — verified production-safe, but confusing in local QA. Keep gated.
- Mobile bottom nav has two buttons to the same destination ("Workout" alias `workouts→exercise-library` + "Workouts").
- Only 2 of 32 modals had dialog semantics; `openModal` had **no focus move/trap/Escape/restore**. → **Fixed centrally** in `openModal/closeModal` (role/aria-modal, focus-first, Tab trap, Escape, focus restore). Verified in browser: focus lands inside modal, Escape closes.
- 20 icon-only buttons relied on `title` only for a name; ~30 close buttons expose only "×". → **Partially fixed:** boot-time `labelIconButtons()` promotes title→aria-label and names close buttons. Generated-content buttons still need per-template labels.
- Fake tablists (plain buttons, no tab semantics); carousel dots misuse `role=tab`; no skip link; `aria-current` never set; view switch doesn't move focus or update `document.title`. **Residual.**
- Contrast failures measured (light mode): `#38BDF8` 2.14:1, `#16C79A` 2.17:1, `#F59E0B` 2.15:1, `#94A3B8` 2.56:1 on white. **Residual** — needs token-level darkening for small text.
- Focus visibility: dashboard buttons had no `:focus-visible` (20 `outline:none` rules). → **Fixed globally** (appended `:focus-visible` rules in both stylesheets).
- Reduced motion: landing claimed support but had **zero** media queries; dashboard only 2 blocks. → **Fixed globally** (appended `prefers-reduced-motion` blocks both sheets).
- Emoji-as-icon: ~250 pictographic occurrences across public HTML/JS while sidebar already uses inline SVG. **Residual** (needs template-level sweep).
- Lighthouse (landing, in-app browser): **Accessibility 91, Best Practices 100, SEO 100**, Performance not scored by this tool. Failures: `aria-hidden-focus`, color-contrast. Raw: `reports/browser-tests/lighthouse-landing.json`.

## Performance (measured from disk)
- Dashboard initial: ~1.58 MB JS (22 parser-blocking classic scripts, none deferred), 505 KB CSS render-blocking, 481 KB HTML, 15 font weights across 3 families. `fitfuel.js` alone 607 KB / 13,648 lines; boot renders 8 views synchronously twice.
- Images: 86 files / 13.15 MB, 0 WebP/AVIF; worst `fitfuel-coach-avatar.png` 430 KB shown at ~24–48px; landing hero now uses `fitfuel-workout-action.jpg` (693 KB — resize/WebP conversion still pending).
- Exercise GIFs hotlinked from a third-party GitHub repo — external dependency, uncached.

## DOM contracts preserved during fixes
All edits respected: view IDs, modal IDs/classes, 814 JS-referenced IDs, global handler names. No IDs renamed except none. `fitfuel.js` remained a classic sloppy-mode script.
