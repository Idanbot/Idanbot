# Profile scheduler worker

Cron-only Cloudflare Worker that reliably triggers
[`.github/workflows/daily-profile.yml`](../.github/workflows/daily-profile.yml)
via GitHub's `workflow_dispatch` API at minute 5 of every UTC hour (`5 * * * *`).

`workers_dev` and `preview_urls` are disabled, so the Worker exposes no public
HTTP endpoint.

## Required tokens

Add these to the repository root `.env` (gitignored; see [`.env.example`](../.env.example)):

1. **`CLOUDFLARE_API_TOKEN`** — Cloudflare API token with:
   - `Account` -> `Workers Scripts` -> `Edit`
   - `Account` -> `Account Settings` -> `Read`
2. **`GITHUB_DISPATCH_TOKEN`** — Fine-grained GitHub PAT scoped **only** to `Idanbot/Idanbot` with:
   - `Repository permissions` -> `Actions` -> `Read and write`
   - (No code/contents write access is needed.)
3. **`CLOUDFLARE_ACCOUNT_ID`** *(optional)* — Only needed if your Cloudflare token has access to multiple accounts.

## Deploy

From the repository root:

```sh
node scripts/deploy-scheduler.mjs
```

This deploys the Worker via Wrangler and automatically uploads
`GITHUB_DISPATCH_TOKEN` as an encrypted Worker secret (over stdin).

Other commands:

```sh
node scripts/deploy-scheduler.mjs --dry-run       # Bundle and validate locally
node scripts/deploy-scheduler.mjs --secret-only   # Rotate GITHUB_DISPATCH_TOKEN only
node scripts/deploy-scheduler.mjs --tail          # Stream live Worker logs
```

## Test locally

```sh
cd worker
npx wrangler dev --test-scheduled
# In another terminal:
curl "http://localhost:8787/cdn-cgi/local/scheduled"
```

(Put `GITHUB_DISPATCH_TOKEN=...` in `worker/.dev.vars` if testing live dispatch locally.)
