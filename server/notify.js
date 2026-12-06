/**
 * Order notifications: a Discord webhook message for staff and emails for players.
 * Both are best effort. A failure is logged and never blocks or fails an order.
 * Secrets (webhook URL, SMTP password) come from environment variables, never from
 * the settings table, because settings are public.
 */
import nodemailer from 'nodemailer';
import { getSettings, db } from './db.js';

const WEBHOOK = process.env.DISCORD_WEBHOOK_URL || '';
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;

const WEBHOOK_OK = /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const webhookValid = WEBHOOK_OK.test(WEBHOOK);
if (WEBHOOK && !webhookValid) console.warn('DISCORD_WEBHOOK_URL is set but does not look like a Discord webhook URL. Ignoring it.');

let transport = null;
if (SMTP_HOST && MAIL_FROM) {
  transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000
  });
}

export const notifyStatus = () => ({ discord: webhookValid, email: !!transport });

const usd = (c) => `$${(c / 100).toFixed(2)}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => String(s ?? '').slice(0, n);

/* ---------- Discord (staff) ---------- */
async function discord(embed) {
  if (!webhookValid) return false;
  const r = await fetch(WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'BubbleMC Store', allowed_mentions: { parse: [] }, embeds: [embed] }),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error(`Discord webhook returned ${r.status}`);
  return true;
}

/** True when payment screenshots can be delivered to Discord instead of being stored on this server. */
export const proofToDiscord = () => webhookValid;

/**
 * Sends the new-order alert with the payment screenshot attached.
 * Rejects if Discord does not accept it, so the caller can refuse the order instead of losing the proof.
 */
export async function sendOrderWithProof(o, file) {
  const name = `payment-${o.invoice_no}.${file.ext}`;
  const embed = {
    title: `New order ${o.invoice_no}`,
    description: 'Waiting for payment verification. The payment screenshot is attached.',
    color: 0xd9a441,
    url: SITE_URL ? `${SITE_URL}/#/admin` : undefined,
    fields: [
      { name: 'Player', value: clip(o.mc_username, 64), inline: true },
      { name: 'Item', value: clip(o.item_type === 'coins' ? `${o.item_name} (${o.coins_amount} coins)` : o.item_name, 128), inline: true },
      { name: 'Amount', value: `${usd(o.amount_cents)} (${o.pay_currency} ${o.pay_amount})`, inline: true },
      { name: 'Method', value: clip(`${o.method_name} · ${o.country}`, 128), inline: true },
      { name: 'Transaction ID', value: clip(o.txn_id, 64), inline: true }
    ],
    image: { url: `attachment://${name}` },
    timestamp: new Date().toISOString()
  };
  const form = new FormData();
  form.set('payload_json', JSON.stringify({ username: 'BubbleMC Store', allowed_mentions: { parse: [] }, embeds: [embed], attachments: [{ id: 0, filename: name }] }));
  form.set('files[0]', new Blob([file.buffer], { type: file.ext === 'jpg' ? 'image/jpeg' : `image/${file.ext}` }), name);
  const r = await fetch(WEBHOOK, { method: 'POST', body: form, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Discord webhook returned ${r.status}`);
}

export function notifyNewOrder(o) {
  if (!webhookValid) return;
  discord({
    title: `New order ${o.invoice_no}`,
    description: 'Waiting for payment verification.',
    color: 0xd9a441,
    url: SITE_URL ? `${SITE_URL}/#/admin` : undefined,
    fields: [
      { name: 'Player', value: clip(o.mc_username, 64), inline: true },
      { name: 'Item', value: clip(o.item_type === 'coins' ? `${o.item_name} (${o.coins_amount} coins)` : o.item_name, 128), inline: true },
      { name: 'Amount', value: `${usd(o.amount_cents)} (${o.pay_currency} ${o.pay_amount})`, inline: true },
      { name: 'Method', value: clip(`${o.method_name} · ${o.country}`, 128), inline: true },
      { name: 'Transaction ID', value: clip(o.txn_id, 64), inline: true }
    ],
    timestamp: new Date().toISOString()
  }).catch((e) => console.error('[notify] discord:', e.message));
}

/* ---------- email (players) ---------- */
const STATUS_COPY = {
  pending: ['We received your order', 'Your order is waiting for a staff member to verify the payment.'],
  approved: ['Payment verified', 'Your payment was verified. Staff will deliver your purchase in game.'],
  completed: ['Order delivered', 'Your purchase has been delivered. Enjoy!'],
  rejected: ['Payment could not be verified', 'We could not verify your payment.'],
  cancelled: ['Order cancelled', 'Your order was cancelled.']
};

async function email(to, subject, lines, orderLink, label = 'View your orders') {
  if (!transport) return false;
  const s = getSettings();
  const text = `${lines.join('\n')}\n\n${orderLink ? `${label}: ${orderLink}\n\n` : ''}${s.server_name}`;
  const body = lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join('');
  await transport.sendMail({
    from: MAIL_FROM, to, subject,
    text,
    html: `<div style="font:15px/1.5 system-ui,Segoe UI,sans-serif;color:#171a1d;max-width:520px">${body}${orderLink ? `<p><a href="${esc(orderLink)}">${esc(label)}</a></p>` : ''}<p style="color:#5d6770">${esc(s.server_name)}</p></div>`
  });
  return true;
}

export function notifyOrderStatus(orderId, status, note) {
  const o = db.prepare('SELECT o.*, u.email FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=?').get(orderId);
  if (!o || !o.email || o.email.endsWith('@admin.local')) return;
  const [title, intro] = STATUS_COPY[status] || [`Order ${status}`, ''];
  const lines = [
    `Hi ${o.mc_username},`, intro,
    `Order: ${o.invoice_no} · ${o.item_name} · ${usd(o.amount_cents)}`,
    ...(note && status !== 'pending' ? [`Message from staff: ${note}`] : [])
  ];
  if (status === 'approved' || status === 'completed') lines.push('Your invoice is available in your account.');
  email(o.email, `${title} (${o.invoice_no})`, lines, SITE_URL ? `${SITE_URL}/#/account` : '')
    .catch((e) => console.error('[notify] email:', e.message));
}

/** Password reset links need both a mail server and a trusted public address (never taken from request headers). */
export const canEmail = () => !!transport && !!SITE_URL;

export function sendPasswordReset(user, token) {
  const link = `${SITE_URL}/#/reset?token=${encodeURIComponent(token)}`;
  email(user.email, 'Reset your BubbleMC password', [
    `Hi ${user.username},`,
    'Someone asked to reset the password for your account. Use the link below within 1 hour to choose a new password.',
    'If this was not you, ignore this email and your password stays the same.'
  ], link, 'Reset your password').catch((e) => console.error('[notify] reset email:', e.message));
}

export function notifyOrderCancelledByPlayer(o) {
  if (!webhookValid) return;
  discord({
    title: `Order ${o.invoice_no} cancelled by the player`,
    color: 0x7a858e,
    fields: [
      { name: 'Player', value: clip(o.mc_username, 64), inline: true },
      { name: 'Item', value: clip(o.item_name, 128), inline: true },
      { name: 'Transaction ID', value: clip(o.txn_id, 64), inline: true }
    ],
    timestamp: new Date().toISOString()
  }).catch((e) => console.error('[notify] discord:', e.message));
}

/* ---------- admin test buttons ---------- */
export async function sendTests(to) {
  const out = { discord: 'not configured', email: 'not configured' };
  if (webhookValid) {
    try { await discord({ title: 'Test message', description: 'Order alerts are working.', color: 0x62d26f }); out.discord = 'sent'; }
    catch (e) { out.discord = `failed: ${e.message}`; }
  }
  if (transport) {
    if (!to) out.email = 'enter an address to send the test to';
    else {
      try { await email(to, 'BubbleMC test email', ['Order emails are working.'], ''); out.email = `sent to ${to}`; }
      catch (e) { out.email = `failed: ${e.message}`; }
    }
  }
  return out;
}
