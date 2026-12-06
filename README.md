# BubbleMC website

Node 22.13+ (uses the built-in `node:sqlite`). No build step.

```
npm install
npm start          # http://localhost:3000
```

On first run an admin account is created and its login is written to `data/FIRST-ADMIN-LOGIN.txt`
(or set `BUBBLEMC_ADMIN_USER` / `BUBBLEMC_ADMIN_PASS` before the first start). Log in, change the password, delete the file.

## Environment

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (default 3000) |
| `TRUST_PROXY` | Set to `1` behind nginx/Cloudflare so rate limits and Secure cookies use the real client |
| `DATA_DIR` | Where the database and payment screenshots live (default `./data`) |

### Order notifications (optional)

| Variable | Purpose |
|---|---|
| `DISCORD_WEBHOOK_URL` | Staff alert in a Discord channel for every new order (Channel settings → Integrations → Webhooks). Keep it secret. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Emails players when their order is placed, approved, delivered, rejected or cancelled. Port 465 uses TLS, other ports use STARTTLS. |
| `SITE_URL` | Public address, e.g. `https://bubblemc.xyz`. Used for links in alerts and emails. |

Both are best effort: if Discord or the mail server is down, the order still goes through and the error is logged.
Use Admin → Website content → Order notifications to send a test.

**Payment screenshots.** When `DISCORD_WEBHOOK_URL` is set, the screenshot a player uploads is sent straight to that Discord channel with the order details and is **not stored on the server** (nothing to back up or fill the disk). If Discord rejects it, the order is refused and the player is asked to retry, so staff never get an order without proof. Without a webhook the file is saved on disk as before. Use a private staff channel: screenshots can show phone numbers and account details.

**Password reset.** The "Forgot your password?" link only appears when `SMTP_HOST`, `MAIL_FROM` and `SITE_URL` are all set. Links are built from `SITE_URL` (never from request headers), expire after 1 hour, work once, and sign the player out everywhere when used.

**Cancelling orders.** Players can cancel their own orders while they are still pending. Once staff approve or reject an order it can no longer be cancelled by the player.

### Backups to Cloudflare R2 (recommended)

Nothing is stored on the server's disk. Each day the site uploads a compressed database snapshot and any new payment
screenshots to a private R2 bucket, and keeps the newest 30 snapshots.

1. Cloudflare dashboard → R2 → create a bucket (keep it **private**, no public access).
2. R2 → Manage API tokens → create a token with **Object Read & Write** for that bucket only.
3. Set on the server, then restart:

| Variable | Value |
|---|---|
| `R2_ACCOUNT_ID` | Your Cloudflare account ID (shown on the R2 page) |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | From the token |
| `R2_BUCKET` | The bucket name |
| `BACKUP_EVERY_HOURS`, `BACKUP_KEEP` | Optional. Defaults 24 and 30 |

Admin → Website content → Backups shows the last backup and has a "Back up now" button.

**Restore** (stop the site first, same `R2_*` variables set):

```
node scripts/restore.js            # newest snapshot + any missing screenshots
node scripts/restore.js <db-key>   # a specific snapshot from the bucket
```

Serve it over HTTPS in production. Back up `DATA_DIR`: it holds orders, invoices and screenshots.

## Admin panel (`/#/admin`)

Orders (approve, reject, mark delivered, view screenshot and invoice) · players and coins (add, remove, set, history,
suspend, reset password) · ranks · coin packages · payment methods (JazzCash, UPI, UAE, other, with currency and rate) ·
announcements · website content (IP, Discord, hosting links, developer credit) · admin activity log.

Every admin mutation is written to the audit log; every order status change is written to the order timeline the player sees.

## Notes

- Approving a coin order credits the player's recorded coin balance; rejecting or cancelling it later reverses that. Delivery in game is manual.
- Payment screenshots are stored outside the public folder and are only served to the order owner and admins.
- The server status checker blocks private/local addresses (SSRF protection).
