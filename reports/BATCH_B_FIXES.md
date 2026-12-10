# Batch B — Stub/Fake Feature Fixes (Option B)

Follows `POST_LOGIN_AUDIT.md` residuals. Each item: what was fake/broken → what it does now → how it was verified.

## 1. Posture camera — real pose detection wired
- **Before:** MediaPipe module loaded but never called; `window.Pose` CDN never loaded; live loop always drew a simulated skeleton with oscillating knee angle regardless of camera; save score floored at 80.
- **Now:** dashboard loads `@mediapipe/pose` from jsDelivr; `startPostureCamera` initialises `FitFuelPostureAI.initPosePipeline` with a frame callback feeding the real knee angle into the existing squat state machine; the rAF loop sends real video frames (`sendFrame`, one in flight) and MediaPipe draws the skeleton from landmarks. If Pose is unavailable, the HUD explicitly says **"SIMULATION"** / "Pose AI unavailable — showing simulated skeleton". Demo mode remains clearly labelled demo. Score: no 80 floor (0 when no frames captured), avg angle 0 (not fake 92), notes flag demo/no-frames.
- **Files:** `public/dashboard.html` (CDN script), `public/modules/mediapipe-posture.js` (`sendFrame`/`stopPose`), `public/fitfuel.js` (init in start, loop branch, stop cleanup, honest scoring).
- **Verified:** `window.Pose === true`, `FitFuelPostureAI.sendFrame/stopPose` exist, Start Camera click produces no crash and no fake-live claim. **BLOCKED:** live landmark accuracy could not be verified — no camera/person available in the verification environment (permission pending). Requires a real device test by the owner.

## 2. Wearables — real Web Bluetooth heart-rate
- **Before:** toggle faked "✓ Connected (Apple Watch Ultra 2)", BPM 152/HRV 68 invented, 600ms interval randomized BPM/ECG forever, static HTML claimed connected.
- **Now:** button reads "Connect Heart-Rate Device"; click calls `navigator.bluetooth.requestDevice({filters:[{services:['heart_rate']}]})`, connects GATT, subscribes to `heart_rate_measurement`, parses BPM (uint8/uint16 per flags) and RR intervals for HRV display. Disconnect button toggles off cleanly; device-initiated disconnect resets state. Errors are honest toasts (no device selected / Bluetooth unavailable / connection failed). ECG bars animate only while a real device is connected, scaled from live BPM; interval early-returns otherwise. Initial state shows `--` (no fabricated vitals).
- **Verified:** logged-in browser shows BPM `--`, HRV `--`, neutral button; `navigator.bluetooth` present. **BLOCKED:** pairing with a physical device could not be tested in this environment (no BLE hardware) — code path is standard Web Bluetooth HR service; owner should test with a real strap/watch on Chrome/HTTPS or localhost.
- Note: Apple Watch does not expose the standard HR GATT service to web apps; Android/Whoop/strap devices that expose `heart_rate` will work. Label no longer promises Apple Watch specifically.

## 3. Meal Prep export — real file download
- **Before:** button claimed "exported to Instacart basket" (toast only, nothing exported).
- **Now:** generates a real `fitfuel-grocery-list.txt` Blob download from the currently displayed meals (protein-scaled), button relabelled "Download grocery list".
- **Verified:** in browser, export click created a 689-byte Blob via `URL.createObjectURL`; 4 meals stored from the slider render.

## 4. GPS fabrication removed
- **Before:** on geolocation error or stationary, `simulateGpsStep()` fabricated a Mumbai route every 3s while toasting "Live GPS activity started!"; pedometer defaulted to 7,420 fake steps; QA card claimed "8,432 steps".
- **Now:** no simulated coordinates anywhere (function deleted). Permission denied → status pill reads "GPS unavailable — check location permission", toast says no route is being recorded; no-fix → "GPS recording started — waiting for a location fix…", flipping to "Live GPS Recording" only on first real fix. Finishing with zero recorded coordinates refuses to save with an honest toast. Pedometer defaults to 0; manual +500 button now labelled manual entry (no sensor); QA card reports the real stored count. Static placeholder "28.6139° N, 77.2090° E" replaced with "— (no fix yet)".
- **Verified:** stubbed geolocation denial in browser → status text correct, zero fake coordinates recorded.

## 5. Hero carousel — real photography
- **Before:** 4 AI promo renders with baked-in fake UI numbers (1,850 kcal, 75%, etc.) as dashboard hero slides.
- **Now:** slides use existing clean repo photography — `fitfuel-workout-action.jpg` (training), `salmon-bowl.jpg` (nutrition), `greek-yogurt.jpg` (daily tracking), `workout-rdl.jpg` (form/muscle activation). All 8 slide <img> tags (incl. clones), the preload link, and SW precache entries updated; zero `hero-carousel/hero-*.png` references remain.
- **Verified:** dashboard screenshot shows real photos; no baked stats visible. (Rejected candidates `fitfuel-workout-seated.jpg` and `fitfuel-stronger-you-hero-light.jpg` also contain baked fake UI — left unused.)

## 6. CSS token consolidation (safe subset)
- **Before:** two identical-value `:root` text-token blocks (master glass system + a later duplicate).
- **Now:** `--glass-font-family` moved into the master `:root`; duplicate block deleted. Dark-mode `!important` enforcement block intentionally kept (load-bearing). The Tailwind line-1 blob and full `--ff-*`/`--glass-*` unification were **not** done blind — deleting the blob risks unknown utility-class usage in generated templates; tracked as follow-up with per-view screenshot diffing.

## Regression
- `node --check`: fitfuel.js, mediapipe-posture.js, sw.js — exit 0.
- `tests/gated_beta_approvals.test.js` PASS · `tests/beta_access_e2e.test.js` **31/31 PASS** (localhost demo flows intact).
- Browser: zero JS console errors across posture/wearables/meal-prep/activity checks (only expected 401 auth probe when logged out).

## Still blocked / owner device tests
- Real camera landmark accuracy (needs webcam + person).
- Real BLE heart-rate pairing (needs hardware).
- Real-world GPS walk (needs device with location; logic verified via stubbed denial).
