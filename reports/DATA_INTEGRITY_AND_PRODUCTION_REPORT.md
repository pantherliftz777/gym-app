# Production Data Integrity, UI Repair, Performance & Deployment Report

## GitHub status
- Branch: `main` · Remote: `https://github.com/pantherliftz777/gym-app.git`
- At audit start: local == remote == `4e82da5`, clean tree. **PASS**
- This batch committed + pushed after verification (see commit hashes in FINAL summary / git log).

## Production status — BLOCKED (linkage mismatch)
- Configured platform in repo: Vercel (`vercel.json`, outputDirectory `public`, `/api/*` → `api/index.js`) and Cloudflare (`wrangler.toml`) both defined.
- Live probe: `https://gym-app.vercel.app/` and `/api/health` return a **644-byte create-react-app shell**, not FitFuel. The hash-prefixed preview URL from earlier screenshots returns 404 on `/api/health`.
- Conclusion: the production domain is **not serving this repo's latest code** (different/old Vercel project or disconnected). No Vercel credentials available to this agent.
- **Required owner action:** in Vercel dashboard, confirm the `gym-app` project is connected to `pantherliftz777/gym-app`, root = repo root, and set env vars `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (rotated), `ADMIN_SECRET`, `OPENROUTER_API_KEY`. Until then live verification = **BLOCKED**, and code now fails closed without env (by design).
- Localhost verification (below) is **NOT** production verification.

## Data integrity — fake values found & fixed this batch
| Source | Was | Now |
|---|---|---|
| Notifications modal | Static "3 active alerts", hardcoded cards with fake 42-min workout | Computed from real water/steps/workouts; cards hide when goal met/done; summary counts visible reminders. Verified in browser. |
| Body-comp card (Today) | Static 16.5% body fat / 58.2kg / 62.1% water presented as user's | `—` until a real scan sets profile values; sublabels honest ("Run a body scan"). Verified. |
| Weight card | Static −0.8kg trend chip, "Target: 70.0 kg" | Trend from real weight log (hidden if <2 entries); target from profile or "Set a target in Profile". Verified (hidden, target from profile). |
| Period pills (Today/Week/Month) | Wrote hardcoded 1,850/1,980/2,040 kcal etc. to wrong ID | Re-render real totals. Verified week/month no longer fake. |
| Barcode scanner | Built-in catalog with invented mfg/expiry dates + unverified "Dairy-Free/Gluten-Free" claims; offline fallback invented a whole product (185 kcal, dates, "Gluten-Free" allergen claim) | Dates "Not listed" (or real OFF fields when present); free-from claims removed; unknown barcode returns honest not-found state (no inspection render, manual-entry guidance). |
| Server demo seeds | Fake users/applications/feedback seeded into any DB incl. production | Guarded: skipped when `NODE_ENV=production` (both schema.js and server.js seed paths). |
| Features iframe | Full second app loaded eagerly on every dashboard load | `about:blank` until Features view first opens (renderFeaturesView), then loads. Verified src transition + inner title. |
| Today search in food modal | Query written to non-existent `#foodModalSearch` (silently dropped) | Fixed to `#foodSearchInput`. |

Previously fixed (still true): dashboard metric fallbacks, static Oct chart, duplicate greeting/date, GPS fabrication, pedometer 7,420 default, posture simulation labelling, wearable fake vitals, meal-prep fake export, hero carousel fake-UI images.

## Remaining known honesty gaps (documented, not hidden)
- AI fallbacks: server returns provider-labelled deterministic fallbacks when AI keys/models fail; client local fallbacks exist when server unreachable. UI does not yet surface "offline estimate" labelling on every path — **NOT VERIFIED** as fully disclosed.
- Preview/demo persona ("Jordan Davis") is explicitly banner-labelled "Preview session · Sign in to save" — demo state is identified, acceptable per data rules; logged-in users see their own name.
- Posture live landmark accuracy + BLE pairing + real GPS walk: **BLOCKED** (needs physical devices/camera/person — see BATCH_B_FIXES.md).
- Default goals (2100 kcal if no profile cal, water goal from weight formula) are product defaults shown as goals, not measurements.

## UI dimensions / hover / consistency
- Uniform control heights: buttons min-height 38px (32px small), text inputs/selects 40px (appended layer, dashboard-styles.css).
- Nested panels flattened (`.panel .panel` no shadow/lift; panel hover lift removed) — the "box inside box on hover" effect came from stacked panel hover transforms/shadows.
- Notification modal header squeeze fixed (title shortened, card widened to min(520px,92vw), button nowrap). Verified no overlap.
- Mobile Today search pill capped at 150px ≤600px.
- Login modal dimensions from previous batch retained.

## CSS consolidation (bounded, regression-checked)
- Duplicate `:root` text-token block removed (identical values); `--glass-font-family` consolidated into master `:root`.
- Append-only design/dimension layers used instead of rewriting the 13k-line stylesheet. Full Tailwind-blob removal + `--ff-*`/`--glass-*` unification remains a follow-up requiring per-view screenshot diffs — **NOT VERIFIED** as safe to do blind.

## Performance
- Exercise search debounced (180ms): typing no longer rebuilds the full grid per keystroke. Verified: search "squat" still filters correctly (74 cards).
- Features iframe lazy (above).
- Wearable 600ms interval now self-clears when view inactive and no device connected.
- Previously: 28 images lazy-loaded, fixed-background repaint removed.
- Not done: server-side pagination (dataset is a local 1,318-exercise JSON — client filter is appropriate; debounce + existing filter engine retained), script deferral (order-dependent, needs staged testing), jspdf/qrcode lazy load. **NOT VERIFIED** improvements beyond the above — no timing claims invented.

## Testing (actual outcomes)
- `node --check`: server.js, schema.js, fitfuel.js, barcode-scanner.js — PASS
- `tests/gated_beta_approvals.test.js` — PASS · `tests/anthropometrics.test.js` — PASS
- Browser (logged-in test account, deleted after): all views switch with zero JS errors; notifications/body-comp/weight-trend/chart show real/empty states; features iframe lazy-loads on open; exercise search works after debounce.
- Responsive (Puppeteer, dashboard): 320/360/390/430/768/1024/1366/1440/1920 — **PASS** no overflow at any width (post-change re-run).
- Full `npm test` (12 suites) — **NOT VERIFIED** (subset run, listed above).
- Live production website — **BLOCKED** (domain serves unrelated CRA shell; see Production status).

## Labels summary
- GitHub push: PASS (verified ls-remote after push)
- Localhost functional verification: PASS
- Responsive: PASS
- Production deployment matches repo: **FAIL/BLOCKED** — owner must fix Vercel linkage + env vars, then re-verify live.
