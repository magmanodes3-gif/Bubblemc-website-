# Deploy BubbleMC on a Google Cloud VM, behind Cloudflare

Cloudflare handles DNS, HTTPS and attack protection. The VM runs the site.

## 1. Create the VM (Google Cloud Console → Compute Engine)
- Region **asia-south1 (Mumbai)**, machine type **e2-small**, Ubuntu 24.04 LTS, 20 GB disk.
- Allow HTTP and HTTPS traffic when creating it.
- VPC network → IP addresses → promote the VM's external IP to **static** (otherwise it changes on restart).
- Write down the external IP. DNS needs it.

## 2. Install the software (click SSH on the VM, then run)
```bash
sudo apt update && sudo apt install -y git curl debian-keyring debian-archive-keyring apt-transport-https
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy.list
sudo apt update && sudo apt install -y caddy
```

## 3. Get the code
```bash
sudo mkdir -p /opt/bubblemc && sudo chown $USER /opt/bubblemc
git clone https://github.com/magmanodes3-gif/Bubblemc-website-.git /opt/bubblemc
cd /opt/bubblemc && npm ci --omit=dev
cp deploy/env.example .env && nano .env     # fill in values, save with Ctrl+O, exit Ctrl+X
chmod 600 .env
```

## 4. Run it as a service
```bash
sudo tee /etc/systemd/system/bubblemc.service >/dev/null <<'EOF'
[Unit]
Description=BubbleMC website
After=network.target
[Service]
WorkingDirectory=/opt/bubblemc
EnvironmentFile=/opt/bubblemc/.env
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server/index.js
Restart=always
User=ubuntu
[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload && sudo systemctl enable --now bubblemc
sudo systemctl status bubblemc --no-pager
```
(If your VM user is not `ubuntu`, change `User=`.) The database lives in `/opt/bubblemc/data/`.

## 5. HTTPS with Caddy
```bash
sudo tee /etc/caddy/Caddyfile >/dev/null <<'EOF'
store.bubblemc.xyz {
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Forwarded-For {header.CF-Connecting-IP}
    }
}
EOF
sudo systemctl reload caddy
```

## 6. Cloudflare
- DNS → add record: **A**, name `store`, value = the VM's static IP, **Proxied (orange cloud)**.
- SSL/TLS → set mode to **Full (strict)**.
- Optional hardening: in the Google Cloud firewall, allow ports 80/443 only from Cloudflare's IP ranges (cloudflare.com/ips), so nobody can bypass Cloudflare.

## 7. First login
- Open `https://store.bubblemc.xyz/#/login`, sign in with the admin user from `.env`.
- Admin → Settings: set **Order WhatsApp number**, rank benefits, coin packages.
- Admin → Backups: run a manual backup once and confirm it succeeds.
- Then remove `BUBBLEMC_ADMIN_PASS` from `.env`.

## Updating later
```bash
cd /opt/bubblemc && git pull && npm ci --omit=dev && sudo systemctl restart bubblemc
```

## Do not
- Do not proxy (orange cloud) the **game server** record for `bubblemc.xyz`. Keep it DNS-only (grey).
- Do not commit `.env`.
