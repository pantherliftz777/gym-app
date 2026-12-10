# FitFuel — Project Architecture

**Repo:** https://github.com/pantherliftz777/gym-app · **Branch:** main @ 8d0b348 (+ master-audit fixes, uncommitted)
**Checkpoint before audit work:** branch/tag `checkpoint-before-master-audit(-8d0b348)`

## Serving map (what actually runs where)

| Entrypoint | Serves | Evidence |
|---|---|---|
| Vanilla `public/` (**production**) | Landing `public/index.html`, dashboard `public/dashboard.html` (18 views, 32 modals), features/pricing/product/catalog/admin pages | `vercel.json:2` outputDirectory=public; `server.js` serveStatic; `wrangler.toml` assets=./public |
| React/Vite root app (**dev-only demo**) | `index.html`→`main.tsx`→`App.tsx`, 17 views, mock localStorage API (`lib/api.ts` has zero real `/api` fetches except FoodLogView) | `package.json` dev/build = vite; Vercel/CF ignore `dist/` |
| Node monolith | `server.js` (~2,935 lines): 59 API routes + Turso DB + static serving | `routes` object `server.js:344` |
| Adapters | Vercel: `api/index.js` (5 lines → server.js). Cloudflare: `worker.js` mocks Node req/res into server.js | `api/index.js:1-5`, `worker.js:20,36-94` |

**Local vs prod routing drift:** local `serveStatic` maps `/app/*`→dashboard; Vercel rewrite `/app/:path*`→`/index.html` (landing). Same URL, different page per platform.

## Frontend inventory (vanilla, production)
- Landing: header/nav, hero, inspire, sets-apart, courses, interactive demo (1RM calc, hydration), role tabs, pricing preview, footer, auth modal (`#authOverlay`).
- Dashboard: sidebar (Overview/Training/Nutrition/AI Coach/Progress/Labs Beta/Accounts/Features/Admin), 18 views (`view-today` … `view-meal-prep`), 32 modals, 22 classic scripts (~1.58 MB JS initial load).
- Modules: gym-planner, recipe-studio, barcode-scanner, beta-manager, social-card (PR export), voice-coach, mediapipe-posture, pwa-sync, hero-carousel, persona-switcher (localhost-gated).
- **DOM contract is frozen:** 814 IDs referenced by `fitfuel.js`, `.view.active` switching, `.modal-backdrop.open` modals, 69 `window.*` globals used by inline `onclick` strings. `fitfuel.js` is sloppy-mode classic script — wrapping in a module/`use strict` without converting inline handlers will break the app.

## Backend / data
- Node `http` + `@libsql/client/web` → Turso. Auth: scrypt+salt, bearer sessions in `sessions` table, localStorage token client-side.
- Tables: users, sessions, profile, plans, settings, water, log_entries, custom_foods, saved_plans, weights, workouts_done, activity_sessions, posture_sessions, body_assessments, complaints, beta_applications, beta_entitlements, beta_feedback, feature_flags, feature_waitlist.
- **Three competing schema sources:** `scripts/init_turso.js`, `server/db/schema.js` (runtime), inline DDL in `server.js`. `users` defined incompatibly (INTEGER+pass_hash vs TEXT+role).
- Three parallel feature-flag systems: `beta-features.js` (DB+JSON file+memory), `shared/featureRegistry.js`, `shared/featureStatus.js` (+ drifted copy in `public/shared/`).

## Duplication verdict
`shared/betaAccess.js` ≡ `public/shared/betaAccess.js` and `nutritionAdvisor` copies are byte-identical (manual sync). `featureStatus.js` copies have **drifted** (server reads stale root copy, browser reads public copy). `.ts` twins of server files are dead code — only `.js` is required at runtime.

## Recommendation (owner decision, not done here)
Pick **one canonical frontend**. Production already ships vanilla `public/` on both Vercel and Cloudflare; the React tree is an unwired demo. Either freeze/delete React or repoint both deploy configs at a clean `dist` with a Vite proxy + real API wiring. Single-source `shared/*` via a build copy step. One ordered migration set.
