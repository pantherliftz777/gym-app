# Post-Login Audit — Authenticated Application (Phase 1)

**Method:** logged in with a disposable test account in a real browser (created via `/api/auth/register`, deleted after audit via `/api/user/delete-account`), clicked through all 17 non-admin views with `switchView`, inspected DOM/console, plus sub-agent source audit of `dashboard.html` / `fitfuel.js` / modules. Baseline commit `3914ecc` + this session's fixes marked **[FIXED]**.

## Feature inventory (status after this audit's fixes)

| View | Purpose | Backend | Status |
|---|---|---|---|
| Today (`view-today`) | Dashboard: carousel, metric cards, calorie chart, macro donut, streak, water | `/api/state`, beta status | **Working with issues → improved.** Fake metric fallbacks (1850kcal/120g/4 workouts/72.5kg/8432 steps/12 streak) **[FIXED → real 0/goals]**. Static Oct 14–20 chart **[FIXED → real 7-day log chart]**. Duplicate greeting **[FIXED → single]**. Period pills wrote fake numbers to wrong ID **[FIXED → re-render real totals]**. Carousel still uses AI promo images with baked fake UI (residual). |
| Body Analysis | 4-photo scan wizard, tape measures, history | `/api/body-scan/*` | **Partial.** Analyze fetch sent **no Authorization header** → production 401 **[FIXED]**. Error path falsely claimed "Loading comprehensive plan" **[FIXED → honest retry message]**. Sample photos are generated SVGs (labelled sample — acceptable). |
| Food Log | Meal logging, camera/barcode/recipe entry | `/api/state` (log), `/api/nutrition/analyze-food` | **Working with issues.** Cloud-sync wipe risk **[FIXED server+client]**. Dash search wrote query to non-existent `#foodModalSearch` **[FIXED → `#foodSearchInput`]**. Whole-log re-PUT per edit (residual perf). |
| Starting Load | 1RM calculator | local (`algo.js`) | **Working.** |
| Exercise Library | ~1,318 exercises, filters/search | Local JSON + engine | **Working with issues.** Full innerHTML rebuild per keystroke, no debounce (residual perf). 954 buttons in DOM. |
| My Foods | Custom foods + recipe vault | `/api/state` (custom) | **Working.** |
| Profile | Body metrics, avatar, AI plan, erase/delete | `/api/state`, `/api/ai-plan`, erase/delete | **Working with issues.** Upgrade/QR-pass/trainer-booking are toast-only fakes (residual, documented). Default fake persona only in preview mode. |
| Challenge | AI challenge plan wizard | `/api/ai/chat` + local fallback | **Working with issues.** Client patched `activeChallengePlan` key server ignored → cloud boot reset to null **[FIXED: server persists via settings, client no longer wipes]**. |
| Gym Planner | Daily planner (module-rendered) | localStorage only | **Working (local-only).** 75kg body-weight fallback when profile missing (residual). |
| Tracking | Streak/check-in/progress | local | **Partial.** No weight-entry UI exists (`FF.addWeight` dead) — but weights now sync if logged **[server FIXED]**; UI gap residual. |
| Admin | Users/complaints/beta approvals/feedback | `/api/admin/*` (admin-gated) | **Working for DB admins.** Demo-admin off-loopback now correctly rejected (previous session fix). |
| AI Coach | Chat (full page + floating widget) | `/api/ai-coach`, `/api/ai/chat` | **Working with issues.** Two chat surfaces, separate static greetings. |
| Activity/GPS | GPS walks/runs, pedometer | `/api/activity/*` | **Visually present but dishonest paths remain:** on GPS error/stationary it fabricates a Mumbai route with "Live GPS started!" toast; pedometer defaults 7,420 fake steps. **Not fixed this session (needs behaviour decision) — documented, do not trust demo GPS numbers.** |
| Posture | Camera form checker | `/api/posture/*` | **Visually present but broken:** MediaPipe module loaded but never called, `window.Pose` never loaded; live loop draws simulated oscillating skeleton; score floored at 80. **Not fixed (needs CDN/integration work) — documented.** |
| Customization | Theme/accent/unit/widget toggles | localStorage | **Partial.** 2 of 6 widget toggles dead (no JS refs); unit casing desync (`metric` vs `Metric`). Residual. |
| Features | Feature showcase iframe | `/features` embed | **Partial.** Iframe loads full second app eagerly on every dashboard load (perf residual). |
| Wearables | BLE watch sync | none (stub endpoint) | **Stub.** `navigator.bluetooth` never used; toggle fakes connection + random BPM forever (interval never cleared). Labelled simulated only in beta preview. Residual. |
| Meal Prep | AI grocery generator | none | **Stub.** 4 hardcoded meals; export button toasts fake "exported to Instacart". Residual. |

## Cross-cutting critical bug found & fixed
**Cloud-sync data loss:** client patches `weights`/`workoutsDone`/`activeChallengePlan` to `PUT /api/state`, but server `saveState` ignored those keys, while `loadState` returned empty arrays from tables nothing wrote — and `applyUserCloudState` overwrote local history with those empties on every cloud login. **Fixed both sides** (server persists all three keys; client only adopts non-empty server arrays). Verified API round-trip 6/6.

## Other verified defects fixed this session
- Duplicate greeting + wrong static date ("Thursday, Oct 24, 2026") → single greeting, real current date.
- Fake dashboard metrics & static chart (above).
- Duplicate mobile bottom-nav buttons ("Workout" + "Workouts" → same view) → removed one; now 4 items.
- Duplicate element ID `camRetakeBtn` (step-3 Retake button was dead, step-1 button had wrong handler) → renamed + bound correctly.
- Emoji prefixes removed from beta-hub buttons (💬/🛡️/⚙️).
- Weather is **real** (Open-Meteo + geolocation/IP fallback) — earlier "fake weather" suspicion was wrong; only the offline default (New Delhi coords) can mislead, noted as residual.

## Console/network during audit
All 17 views switched with **zero JS console errors**. Only expected 401 from `/api/auth/me` session probe when logged out.
