# FitFuel on Cloudflare — Deploy Runbook

Architecture on Cloudflare: **Workers** (`worker.js` → `server.js` API) + **Static Assets** (`public/`) + **Turso** (libsql) database.
Bundle verified locally: `npx wrangler deploy --dry-run` → PASS (574 KiB upload / 115 KiB gzip, ASSETS + TURSO_DATABASE_URL bindings recognized).

## ⚠️ BEFORE DEPLOYING — rotate the Turso token
An old Turso token was committed in git history (`server.js`/`wrangler.toml` before commit `3914ecc`).
1. Turso dashboard → your database → Settings → **Rotate token** (creates a new auth token; old one stops working).
2. Use the NEW token in step 3 below. Never paste the token into git/files/chat — only into `wrangler secret put` prompts or the Cloudflare dashboard.

## Step 1 — Log in to Cloudflare (browser OAuth, by you)
```bash
cd "D:\gym app"
npx wrangler login
```
A browser window opens — sign in to your Cloudflare account and click **Allow**. Command-line will confirm logged in. (Agent cannot do this step: it needs your credentials/OAuth approval.)

## Step 2 — Set secrets (values go into Cloudflare, never into files)
```bash
npx wrangler secret put TURSO_AUTH_TOKEN
# paste the NEW rotated Turso token when prompted

npx wrangler secret put ADMIN_SECRET
# choose a strong secret, e.g. a long random passphrase. This replaces the old
# hardcoded 'fitfuel-admin-2026' claim secret (removed from code).

npx wrangler secret put OPENROUTER_API_KEY
# optional but recommended for AI features; paste your OpenRouter key.
# (Without it, AI endpoints use built-in deterministic fallbacks.)
```
`TURSO_DATABASE_URL` is already set as a plain `[vars]` entry in `wrangler.toml`
(non-secret): `libsql://gym-app-pantherliftz777.aws-ap-south-1.turso.io`.
If you later create a different Turso DB, update that value or override with a secret of the same name.

## Step 3 — Deploy
```bash
npx wrangler deploy
```
Expected: upload succeeds, deployment URL printed like `https://gym-app.<your-subdomain>.workers.dev`.
Verify:
```bash
curl https://gym-app.<your-subdomain>.workers.dev/api/health
# expect: {"status":"healthy","database":"connected", ...}
```

## Step 4 — Attach your purchased domain (custom domain)
Pick ONE path:
- **Domain already on Cloudflare DNS:** Dashboard → Workers & Pages → `gym-app` → Settings → Domains & Routes → Add → Custom Domain → enter your domain (e.g. `fitfuel.<domain>` or apex). Cloudflare provisions the cert + DNS record automatically.
- **Domain at another registrar:** Dashboard → Add a domain (free zone) → Cloudflare gives you 2 nameservers → at your registrar replace the nameservers with Cloudflare's → wait for Active status → then add the custom domain as above.

Either way you need: **(a)** the exact domain name, **(b)** where you bought it (registrar), **(c)** whether its DNS is already on Cloudflare. Share those and the exact DNS clicks can be listed for your case.

## Step 5 — Post-deploy verification (run through)
1. Open `https://<your-domain>/` — landing loads, hero photo visible.
2. `Get Started` → sign in with a real account (register first via *Create an account*).
3. Confirm dashboard shows your name/date; log a food item; refresh page — item persists.
4. `curl https://<domain>/api/health` → healthy/connected.
5. If login fails with server error: `npx wrangler tail` shows live logs — check for `TURSO_DATABASE_URL is not configured` (missing var) or auth-token errors (rotate again + re-put secret).

## Deployment order note
Code changes pushed to GitHub do **not** auto-deploy to Cloudflare (no Git integration configured here). Every update = `npx wrangler deploy` from this repo after `git pull`. Vercel is no longer needed; `gym-app.vercel.app` currently serves an unrelated CRA shell and can be ignored/deleted in that dashboard.

## Known platform notes
- Password hashing: scrypt on Node; Workers without `scryptSync` fall back to PBKDF2 (`pbkdf2$`-marked hashes) — login verifies both formats.
- Rate limiting is in-memory per isolate (best-effort on Workers); real client IP now comes from `cf-connecting-ip`.
- `beta-features.js` writes `config/beta-features.json` via fs — on Workers this silently no-ops (DB flags remain authoritative); no crash.
- Static assets: everything under `public/` is deployed (incl. the 3.4 MB catalog PDF and images). Trimming assets later reduces upload size.
