# Deploy BubbleMC on Cloudflare (no server)

The site runs as a Cloudflare Worker with a D1 database. Orders go through WhatsApp links,
so there are no accounts, orders or uploads to store.

What works: store pages, admin panel (ranks, coin packages, announcements, website content,
activity log), live Java status checker, Bedrock status (through mcstatus.io, because Workers cannot send UDP).

## One-time setup (run in the project folder)
```powershell
npm install
npx wrangler login
npx wrangler d1 create bubblemc
```
Copy the `database_id` it prints into `wrangler.jsonc` (replace `REPLACE_WITH_ID_FROM_wrangler_d1_create`).

```powershell
npx wrangler d1 execute bubblemc --remote --file worker/schema.sql
npx wrangler secret put ADMIN_USER
npx wrangler secret put ADMIN_PASS
npx wrangler deploy
```
`ADMIN_USER` and `ADMIN_PASS` are the admin login. Use a long random password. Change it any time by
running `npx wrangler secret put ADMIN_PASS` again (existing sessions stay valid up to 14 days; to cut them off, run
`npx wrangler d1 execute bubblemc --remote --command "DELETE FROM sessions"`).

## Domain
Cloudflare dashboard → Workers & Pages → `bubblemc-store` → Settings → Domains & Routes → Add → Custom domain →
`store.bubblemc.xyz`. Cloudflare creates the DNS record and HTTPS certificate itself.
Keep the game server's DNS record DNS-only (grey cloud).

## First login
Open `https://store.bubblemc.xyz/#/login`, sign in, then Admin → Website content:
set **Order WhatsApp number**, then edit ranks (benefits) and coin packages.

## Updating
```powershell
git pull; npx wrangler deploy
```
Or connect the GitHub repo under Workers & Pages → Settings → Builds so every push to `main` deploys.
The Node version in `server/` is kept for local use and is not needed on Cloudflare.

## Backups
D1 keeps 30 days of point-in-time history (`npx wrangler d1 time-travel info bubblemc`).
For a file copy: `npx wrangler d1 export bubblemc --remote --output backup.sql`.

## Local test
Create `.dev.vars` with `ADMIN_USER=...` and `ADMIN_PASS=...`, then:
```powershell
npx wrangler d1 execute bubblemc --local --file worker/schema.sql
npx wrangler dev
```

## Good to know
- Login attempts are limited per IP (10 per 15 minutes). For stronger protection add a Cloudflare rate-limiting rule on `/api/auth/login`.
- Settings defaults live in two places: `server/db.js` and `worker/defaults.js`. Keep them the same.
