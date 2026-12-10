# Backend Audit (Agent 5 + Agent 8 merged) — with fix status

## P0 — Critical
| # | Issue | Status |
|---|---|---|
| P0-1 | Hardcoded Turso token fallback `server.js:50` + `wrangler.toml` `[vars]` | **Code fixed** (env-only). **BLOCKED for owner:** token exists in git history → must rotate/revoke in Turso dashboard, then set `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` in Vercel env. |
| P0-2 | Unauthenticated admin via `?demo=1`/`?admin=1`/`x-user-role`/`x-user-id` (`betaRouter.js`, `server.js` beta routes) | **Fixed:** demo/header shortcuts honoured only for genuine loopback requests (localhost Host header **and** loopback socket). Verified: spoofed Host → 403; real localhost demo still works (existing e2e suites pass). |
| P0-3 | Email-based admin auto-promotion (`admin@fitfuel.app` in getUser/register/login) + hardcoded claim-secret fallback | **Fixed:** promotion removed; login no longer writes `is_admin`; claim requires env `ADMIN_SECRET` (fail-closed 503 if unset) + rate-limited 5/15min. **Owner action:** set `ADMIN_SECRET` in `.env`/Vercel; ensure a real admin row exists in Turso (`is_admin=1`). |
| P0-4 | `serveStatic` fell back to repo root → `/.env`, `/server.js` disclosure locally | **Fixed:** serves only `public/`, dot-segments → 404, traversal → 403/404. Verified by API tests. |

## P1 — High
| # | Issue | Status |
|---|---|---|
| P1-1 | Beta feedback list public; beta-status IDOR via `?userId=`; beta-apply body userId impersonation | **Fixed:** feedback GET admin-only (both paths, via `extractAuthUser` so localhost demo still works); status identity from session for non-admins; apply forces session identity when logged in. Guest apply-by-email retained (documented residual). |
| P1-2 | Body-scan unauthenticated shared `user_id=0` bucket; unauthenticated paid AI analysis | **Fixed:** all body-scan routes require session, except genuine localhost demo (uid 0). Verified 401 off-localhost / 200 on localhost. |
| P1-3 | Unauthenticated expensive AI endpoints; in-memory rate limiter; spoofable XFF | **Partially fixed:** rate limits added to `/api/ai-coach`, `/api/ai-plan`, `/api/admin/claim`, `/api/nutrition/analyze-food` (30/10min). **Residual:** limiter still in-memory (per-instance on serverless); XFF first-hop trusted; AI guest access retained for demo — durable limiter (Turso/KV) recommended. |
| P1-7 | `POST /api/ai-coach` ReferenceError (`effectiveSystemPrompt` undefined) | **Fixed + verified live** (200 via OpenRouter cascade). |
| Schema drift | `init_turso.js` vs `server/db/schema.js` users; missing complaints columns; seed error observed live (`table users has no column named role`) | **Partially fixed:** `initDatabaseSchema` now ALTER-adds missing users/complaints columns (caught per-column). **Residual:** INTEGER vs TEXT id mismatch and seed FK issues remain — needs one canonical migration set (owner decision). |
| Sessions | No expiry, plaintext tokens, logout ignores cookie path, multiple sessions | **Partially fixed:** 30-day expiry enforced via `created_at` cutoff in `getUser`; login deletes prior sessions. **Residual:** tokens still plaintext at rest; logout still Bearer-only (server never sets cookies, so cookie path is unused in practice). |
| State sync | `PUT /api/state` delete-all+reinsert; `loadState` silent LIMIT truncation | **Not changed** (behavioural risk). Documented: last-write-wins between devices; weights>90/workouts>300 silently truncated on read. Recommend transactional diff-upsert + pagination. |

## P2 — Medium (status)
- Password compare now `timingSafeEqual`; password type/length (≤128) validated; NULL-salt accounts return 401 instead of crashing. ✅
- Register still returns 409 for existing email (enumeration by design); scryptSync blocks event loop. Residual.
- Top-level error handler no longer leaks `e.message` (generic 500 + server log). Many routes still embed `e.message` in 500 bodies. Partial.
- CORS still `*` (PATCH added to Allow-Methods). No security headers (CSP/HSTS). Residual.
- `readBody` 16 MB char cap surfaces as 500 not 413; per-route caps missing except complaints (partially capped). Residual.
- SQL parameterization: **clean** — no user-input interpolation found; only hardcoded table-name arrays concatenated.
- IDOR verdicts: plans/activity/posture/data correct; complaints admin-gated; body-scan + beta endpoints were broken → now fixed as above.

## Verification
`reports/API_VERIFICATION_REPORT.md` (22/22 checks) + existing suites: gated-beta-approvals PASS, beta-access-e2e 31/31 PASS, beta-feedback PASS, feature-engine PASS — localhost demo flows preserved.
