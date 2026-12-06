const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (c) => `$${(c / 100).toFixed(2)}`;

const PAYMENT_STATUS = {
  pending: 'Pending verification',
  approved: 'Payment verified',
  completed: 'Payment verified, delivered',
  rejected: 'Payment rejected',
  cancelled: 'Cancelled'
};

export function invoiceHtml(o, settings, customerEmail) {
  const local = o.pay_currency === 'USD' ? '' : `<tr><th>Paid in</th><td>${esc(o.pay_currency)} ${esc(Number(o.pay_amount).toLocaleString('en-US', { maximumFractionDigits: 2 }))}</td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Invoice ${esc(o.invoice_no)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#eceff1;color:#171a1d;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
.sheet{max-width:720px;margin:32px auto;background:#fff;padding:48px;border-radius:4px}
header{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;border-bottom:2px solid #171a1d;padding-bottom:24px}
h1{font-size:28px;margin:0;font-weight:600}.muted{color:#5d6770}.num{font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;margin-top:24px}th,td{text-align:left;padding:12px 0;border-bottom:1px solid #dfe3e6;vertical-align:top}
th{width:38%;font-weight:500;color:#5d6770}.total td,.total th{font-size:18px;font-weight:600;color:#171a1d;border-bottom:0}
.badge{display:inline-block;padding:2px 10px;border:1px solid #171a1d;border-radius:4px;font-size:13px}
footer{margin-top:32px;font-size:13px;color:#5d6770}
.actions{max-width:720px;margin:24px auto 0;text-align:right}.actions button{font:inherit;padding:8px 16px;border:0;background:#171a1d;color:#fff;border-radius:4px;cursor:pointer}
@media print{body{background:#fff}.sheet{margin:0;padding:0}.actions{display:none}}
</style></head><body>
<div class="actions"><button onclick="window.print()">Print or save as PDF</button></div>
<div class="sheet">
<header><div><h1>${esc(settings.server_name)}</h1><div class="muted">${esc(settings.server_ip)}</div></div>
<div style="text-align:right"><div class="muted">Invoice</div><div style="font-size:20px;font-weight:600" class="num">${esc(o.invoice_no)}</div></div></header>
<table>
<tr><th>Customer</th><td>${esc(o.mc_username)}${customerEmail ? `<br><span class="muted">${esc(customerEmail)}</span>` : ''}</td></tr>
<tr><th>Item</th><td>${esc(o.item_name)}${o.item_type === 'coins' ? ` <span class="muted">(${Number(o.coins_amount).toLocaleString('en-US')} coins)</span>` : ' <span class="muted">(rank)</span>'}</td></tr>
<tr><th>Order date</th><td class="num">${esc(o.created_at)} UTC</td></tr>
<tr><th>Payment method</th><td>${esc(o.method_name)} · ${esc(o.country)}</td></tr>
<tr><th>Transaction ID</th><td class="num">${esc(o.txn_id)}</td></tr>
${local}
<tr><th>Payment status</th><td><span class="badge">${esc(PAYMENT_STATUS[o.status] || o.status)}</span></td></tr>
<tr class="total"><th>Amount paid</th><td class="num">${usd(o.amount_cents)} USD</td></tr>
</table>
<footer>Payments are verified and delivered manually by ${esc(settings.server_name)} staff. Keep this invoice as your receipt.</footer>
</div></body></html>`;
}
