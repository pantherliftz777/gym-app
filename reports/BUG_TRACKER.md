# Bug Tracker — Master Audit

Status key: FIXED (verified) · PARTIAL · OPEN · BLOCKED (owner/external)

## Fixed & verified this audit
| ID | Sev | Bug | Fix |
|---|---|---|---|
| B-01 | P0 | Hardcoded Turso token in `server.js` + `wrangler.toml` | Env-only; wrangler comments → `secret put`. **Rotation still BLOCKED (owner, Turso dashboard).** |
| B-02 | P0 | `?demo=1`/`?admin=1`/`x-user-role`/`x-user-id` unauthenticated admin/impersonation | Loopback-only (Host + socket) gating. Verified 403 spoofed / 200 localhost. |
| B-03 | P0 | Email-based admin auto-promotion + hardcoded claim secret + login demoting claimed admins | Promotion removed; claim needs env `ADMIN_SECRET` (503 unset) + rate limit; login preserves DB flag. |
| B-04 | P0 | `serveStatic` repo-root fallback served `/.env`, `/server.js` | public/-only allowlist + dot-segment 404. Verified. |
| B-05 | P1 | `POST /api/ai-coach` 500 ReferenceError (`effectiveSystemPrompt`) | Defined from body/default. Verified live 200. |
| B-06 | P1 | Beta feedback list public (emails exposed) | Admin-only on both GET paths. Verified 403. |
| B-07 | P1 | Beta status IDOR via `?userId=` | Session-derived identity for non-admins. Verified. |
| B-08 | P1 | Beta apply body-userId impersonation | Session identity forced when logged in. |
| B-09 | P1 | Body-scan unauthenticated `user_id=0` shared bucket | Session required (localhost demo excepted). Verified 401/200. |
| B-10 | P1 | `new Function` eval fallback on AI output (`api.js`) | Removed. JSON.parse-only. |
| B-11 | P1 | XSS sinks: chat markdown unescaped; food name/image/avatar unescaped | `escapeHtml` at formatChatMarkdown + audited templates. |
| B-12 | P1 | Modals: no focus in/trap/Escape/restore | Implemented centrally. Verified in browser. |
| B-13 | P1 | Landing 1RM calculator dead (`#epleyResult` ≠ `#calc1RMVal`) | ID fallback. Verified 133 kg. |
| B-14 | P1 | Landing mobile horizontal overflow (598px @390) | Drawer visibility + overflow-x guard. Verified 5/5 viewports. |
| B-15 | P2 | No `:focus-visible`; no reduced-motion (landing claimed it, had none) | Global rules in both stylesheets. |
| B-16 | P2 | SW precache atomic-fail; activate purged hot assets; offline fallback served landing for dashboard; manifest 192 icon actually 80×80 | All fixed (non-atomic precache, purge narrowed, path-aware fallback, real 512 icon entry). |
| B-17 | P2 | `fitfuel.db` + server logs tracked in git | `git rm --cached` (files kept locally). |
| B-18 | P2 | Schema drift live error (`users has no column named role`) | Column-reconciliation ALTERs in `initDatabaseSchema`. |
| B-19 | P2 | Password compare non-constant-time; unbounded password length; NULL-salt crash path | timingSafeEqual + type/length validation + guarded compare. |
| B-20 | P2 | Sessions never expire; pile-up of old tokens | 30-day expiry via `created_at`; single active session on login. |

## Partially fixed / residual OPEN
| ID | Sev | Issue | Remainder |
|---|---|---|---|
| R-01 | P1 | In-memory rate limiter (per-instance on serverless); XFF first-hop trusted | Move to Turso/KV durable limiter; trust platform IP (`cf-connecting-ip` / Vercel hop). |
| R-02 | P1 | AI endpoints callable by guests with server keys (rate-limited only) | Decide policy: auth-required vs BYO-key for guests. |
| R-03 | P1 | `PUT /api/state` delete-all+reinsert; loadState silent truncation (90 weights/300 workouts) | Transactional diff-upsert + pagination/`hasMore`. |
| R-04 | P1 | Schema INTEGER vs TEXT user ids; three feature-flag systems; beta_applications vs beta_entitlements dual-write | One canonical migration set + one flag system (owner decision). |
| R-05 | P1 | Tokens plaintext at rest in `sessions` | Hash-at-rest migration (invalidates existing sessions — owner timing decision). |
| R-06 | P1 | Dashboard mobile overflow masked by `overflow-x:hidden !important` | Fix inner grids with `minmax(0,…)` at source; verify 320px views. |
| R-07 | P1 | Contrast failures light mode (sky/mint/amber/slate small text ≤2.6:1) | Darken small-text tokens to ≥4.5:1. |
| R-08 | P2 | 107 innerHTML sites; inline `onclick` with interpolated names (7 sites) | Escape/delegate sweep per template. |
| R-09 | P2 | Fake tablists, no aria-current, no skip link, view switch doesn't move focus/title | Semantic pass on dashboard chrome. |
| R-10 | P2 | Emoji-as-icon ~250 occurrences; 20+ title-only buttons (boot pass covers static only) | SVG icon sweep incl. generated templates. |
| R-11 | P2 | Performance: 1.58 MB JS dashboard boot, double render, eager jspdf/qrcode, 0 WebP, hotlinked GIFs | Lazy-load heavy modules on first use; defer non-active view renders; WebP-ify images. |
| R-12 | P2 | Hero carousel: 1.8s autoplay, no pause control, baked fake-UI imagery | Pause button + focus pause; replace promo renders with real photos. |
| R-13 | P2 | CORS `*`; no security headers; most routes still embed `e.message` in 500s; readBody overflow → 500 not 413 | Origin allowlist + headers; per-route error opacity; byte-counted limits. |
| R-14 | P2 | Landing fake auth gate + prefilled demo credentials | Remove defaults; label preview honestly or wire to real auth endpoint. |
| R-15 | P2 | Preview/demo sample data unlabelled (Jordan Davis, fake weather/date contradictions) | Label demo data as sample; single source for greeting/date. |
| R-16 | P2 | Repo bloat: 590 scripts/, 163 test screenshots (57 MB), .agents/, 3.4 MB PDF, dual snapshots in scripts/ | Archive/prune pass (keep CI-referenced scripts). |
| R-17 | P2 | CI runs `test_v5_suite.js` + smoke, not `npm test`; tsconfig excludes App/views/lib from typecheck; vite build not in CI | Align CI: `npm test` + `tsc` + `vite build`. |
| R-18 | P2 | Missing `LICENSE` file despite README link; Node version mismatch (≥20 vs ≥22.5 badge vs CI 22) | Add LICENSE; pick one Node floor. |

## BLOCKED (needs owner)
| ID | Item |
|---|---|
| X-01 | Rotate/revoke leaked Turso token in Turso dashboard (value is in git history). |
| X-02 | Set env vars in Vercel (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ADMIN_SECRET`, `OPENROUTER_API_KEY`, `PORT` unset) — code now fails closed without them. |
| X-03 | Confirm a real admin row exists in Turso (`is_admin=1`); claim flow needs `ADMIN_SECRET` set by owner. |
| X-04 | Canonical frontend decision (vanilla production vs React demo) before deleting either tree. |
| X-05 | Deploy approval (nothing pushed/deployed by this audit). |
