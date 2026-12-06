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
