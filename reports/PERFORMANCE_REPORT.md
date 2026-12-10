# Performance Report — Post-Login App (Phase 7)

## Baseline (measured from disk / prior audit, unchanged app shell)
- Dashboard initial load: 22 sequential classic scripts (~1.58 MB JS), `fitfuel.js` 607 KB / 13.6k lines, `dashboard.html` 493 KB, `dashboard-styles.css` 475 KB render-blocking + `styles.css`, 15 font weights loaded, ~4.2 MB unique images referenced.
- Boot renders 8 views synchronously, then re-renders 6 after cloud state — double render on every load.
- Exercise library: full innerHTML rebuild of ~1,318 exercises per keystroke, no debounce/pagination; 954 buttons in DOM after render.
- Hidden `view-features` iframe eagerly loads the entire `/features` app on every dashboard load.
- Every visit to Today fires 3× beta-status GETs + carousel teardown/rebuild.
- Wearable interval (600ms) is created once and **never cleared** — queries DOM forever after first wearables visit.
- `background-attachment: fixed` mesh repaints on scroll.

## Applied this session (measurable)
1. **`background-attachment: scroll`** override — removes full-viewport repaint on scroll (GPU cost on mobile).
2. **Lazy images:** `loading="lazy" decoding="async"` added to 28 non-carousel dashboard images (hidden-view images now defer until their view is shown). Carousel clones exempted to avoid blank slides.
3. **No new dependencies, no script-order changes** (deferring the 22-script stack is unsafe blind — order-dependent globals; documented as follow-up with testing).

## Measured after
- All 9 responsive viewports: zero page JS errors; dashboard usable from first paint in captures.
- Lighthouse not re-run on dashboard this session (landing run previous session: Performance unscored by tool). **No before/after timing numbers claimed** — baseline timing was not captured with WebPageTest/Lighthouse performance scoring, so this report does not invent speedups.

## Remaining (prioritised, not done)
1. Defer/lazy-load `jspdf.umd.min.js` (411 KB) + `qrcode.min.js` + recipe-studio/barcode/mediapipe modules on first use.
2. Single-render boot (render only active view synchronously; defer others to idle/first-visit).
3. Debounce exercise search + paginate/virtualize library grid.
4. Load features iframe lazily on first open of Features view.
5. Cache beta-status calls per session instead of per Today visit; clear wearable interval on view exit.
6. Convert PNG backlog to WebP, resize avatar (430 KB shown at 24px), add width/height to fix CLS (landing 9/9 missing, dashboard 28/38 — lazy now added to 28 post-login images).
7. Replace hotlinked GitHub exercise GIFs with local assets or remove dependency.
