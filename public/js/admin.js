import { html, raw, mount, $, $$, api, toast, icon, usd, n0, when } from './lib.js';

const STATUS_LABEL = { pending: 'Pending', approved: 'Approved', completed: 'Delivered', rejected: 'Rejected', cancelled: 'Cancelled' };
const FLOW = {
  pending: [['approved', 'Approve payment', 'primary'], ['rejected', 'Reject', 'danger'], ['cancelled', 'Cancel', 'ghost']],
  approved: [['completed', 'Mark delivered', 'primary'], ['rejected', 'Reject', 'danger'], ['cancelled', 'Cancel', 'ghost']],
  completed: [['approved', 'Back to approved', 'ghost'], ['rejected', 'Reject', 'danger']],
  rejected: [['pending', 'Reopen', 'ghost']],
  cancelled: [['pending', 'Reopen', 'ghost']]
};

/* ---------- generic dialog ---------- */
function dialog(title, body, onMount) {
  const d = document.createElement('dialog');
  mount(d, html`<div class="dlg"><div class="dlg-head"><h3>${title}</h3><button class="x" aria-label="Close" data-x>${icon('x')}</button></div><div id="dbody"></div></div>`);
  mount($('#dbody', d), body);
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-x]')) d.close(); });
  d.showModal();
  onMount?.(d);
  return d;
}

const guard = async (fn) => { try { await fn(); } catch (e) { toast(e.message, true); } };

/* ---------- crud config ---------- */
const CRUD = {
  ranks: {
    title: 'Ranks', path: 'ranks', singular: 'rank',
    fields: [
      { k: 'name', l: 'Name', t: 'text', max: 24, req: 1 }, { k: 'color', l: 'Color', t: 'color' },
      { k: 'price_cents', l: 'Price (USD)', t: 'money' }, { k: 'sort', l: 'Order (left to right)', t: 'int' },
      { k: 'description', l: 'Description', t: 'area', max: 600 }, { k: 'benefits', l: 'Benefits (one per line)', t: 'area', max: 2000 },
      { k: 'active', l: 'Visible in store', t: 'bool' }
    ],
    defaults: { color: '#9db0c4', price_cents: 500, sort: 10, active: 1, description: '', benefits: '' },
    cols: [['Order', (r) => r.sort], ['Rank', (r) => html`<span class="swatch" style="background:${r.color}"></span>${r.name}`], ['Price', (r) => usd(r.price_cents)], ['Visible', (r) => (r.active ? 'Yes' : 'No')]]
  },
  packages: {
    title: 'Coin packages', path: 'packages', singular: 'package',
    fields: [
      { k: 'name', l: 'Name', t: 'text', max: 40, req: 1 }, { k: 'coins', l: 'Coins', t: 'int' },
      { k: 'price_cents', l: 'Price (USD)', t: 'money' }, { k: 'sort', l: 'Order', t: 'int' }, { k: 'active', l: 'Visible in store', t: 'bool' }
    ],
    defaults: { coins: 1000, price_cents: 199, sort: 10, active: 1 },
    cols: [['Order', (r) => r.sort], ['Name', (r) => r.name], ['Coins', (r) => n0(r.coins)], ['Price', (r) => usd(r.price_cents)], ['Visible', (r) => (r.active ? 'Yes' : 'No')]]
  },
  'payment-methods': {
    title: 'Payment methods', path: 'payment-methods', singular: 'method',
    fields: [
      { k: 'name', l: 'Method name', t: 'text', max: 40, req: 1 }, { k: 'country', l: 'Country (as shown to players)', t: 'text', max: 40, req: 1 },
      { k: 'currency', l: 'Currency code', t: 'text', max: 6 }, { k: 'rate', l: 'Rate (units per 1 USD)', t: 'float' },
      { k: 'account_label', l: 'Account label (e.g. JazzCash number)', t: 'text', max: 40 }, { k: 'account_value', l: 'Account details players pay to', t: 'text', max: 300 },
      { k: 'instructions', l: 'Instructions shown at checkout', t: 'area', max: 1200 }, { k: 'sort', l: 'Order', t: 'int' }, { k: 'active', l: 'Available', t: 'bool' }
    ],
    defaults: { currency: 'USD', rate: 1, sort: 10, active: 1, account_label: '', account_value: '', instructions: '' },
    cols: [['Method', (r) => r.name], ['Country', (r) => r.country], ['Currency', (r) => `${r.currency} @ ${r.rate}`], ['Account', (r) => r.account_value || html`<span class="muted">not set</span>`], ['On', (r) => (r.active ? 'Yes' : 'No')]]
  },
  announcements: {
    title: 'Announcements', path: 'announcements', singular: 'announcement',
    fields: [{ k: 'title', l: 'Title', t: 'text', max: 80, req: 1 }, { k: 'body', l: 'Text', t: 'area', max: 1000 }, { k: 'active', l: 'Shown on home page', t: 'bool' }],
    defaults: { active: 1, body: '' },
    cols: [['Title', (r) => r.title], ['Posted', (r) => when(r.created_at)], ['Shown', (r) => (r.active ? 'Yes' : 'No')]]
  }
};

function fieldHtml(f, v) {
  const id = `f_${f.k}`;
  if (f.t === 'bool') return html`<label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="${f.k}" ${v ? raw('checked') : ''}>${f.l}</label>`;
  if (f.t === 'area') return html`<label class="f">${f.l}<textarea class="input" name="${f.k}" maxlength="${f.max}">${v ?? ''}</textarea></label>`;
  if (f.t === 'color') return html`<label class="f">${f.l}<input class="input" type="color" name="${f.k}" value="${v}" style="padding:4px"></label>`;
  if (f.t === 'money') return html`<label class="f">${f.l}<input class="input" type="number" step="0.01" min="0" name="${f.k}" value="${(v / 100).toFixed(2)}" required></label>`;
  if (f.t === 'int') return html`<label class="f">${f.l}<input class="input" type="number" step="1" name="${f.k}" value="${v ?? 0}" required></label>`;
  if (f.t === 'float') return html`<label class="f">${f.l}<input class="input" type="number" step="any" min="0" name="${f.k}" value="${v ?? 1}" required></label>`;
  return html`<label class="f">${f.l}<input class="input" name="${f.k}" value="${v ?? ''}" maxlength="${f.max}" ${f.req ? raw('required') : ''}></label>`;
}
function readForm(cfg, form) {
  const out = {};
  for (const f of cfg.fields) {
    const el = form.elements[f.k];
    if (f.t === 'bool') out[f.k] = el.checked ? 1 : 0;
    else if (f.t === 'money') out[f.k] = Math.round(Number(el.value) * 100);
    else out[f.k] = el.value;
  }
  return out;
}

async function crudTab(el, key, reload) {
  const cfg = CRUD[key];
  const rows = await api(`/admin/${cfg.path}`);
  mount(el, html`<div class="adm-top"><h2>${cfg.title}</h2><button class="btn primary sm" data-new>${icon('plus')}Add ${cfg.singular}</button></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr>${cfg.cols.map(([h]) => html`<th>${h}</th>`)}<th></th></tr></thead><tbody>
    ${rows.map((r) => html`<tr>${cfg.cols.map(([, fn]) => html`<td>${fn(r)}</td>`)}<td><div class="acts">
      <button class="btn sm" data-edit="${r.id}">${icon('edit')}Edit</button><button class="btn sm danger" data-del="${r.id}" aria-label="Delete">${icon('trash')}</button></div></td></tr>`)}
    ${rows.length ? '' : html`<tr><td colspan="${cfg.cols.length + 1}" class="t2">Nothing here yet.</td></tr>`}</tbody></table></div>`);
  const open = (row) => {
    const isNew = !row; row = row || cfg.defaults;
    dialog(`${isNew ? 'Add' : 'Edit'} ${cfg.singular}`, html`<form class="form" id="cf">${cfg.fields.map((f) => fieldHtml(f, row[f.k]))}<div class="err" id="cerr"></div><button class="btn primary">Save</button></form>`, (d) => {
      $('#cf', d).addEventListener('submit', (e) => {
        e.preventDefault();
        guard(async () => {
          try {
            await api(`/admin/${cfg.path}${isNew ? '' : '/' + row.id}`, { method: isNew ? 'POST' : 'PUT', body: readForm(cfg, e.target) });
          } catch (er) { $('#cerr', d).textContent = er.message; return; }
          d.close(); toast('Saved'); reload();
        });
      });
    });
  };
  $('[data-new]', el).addEventListener('click', () => open());
  $$('[data-edit]', el).forEach((b) => b.addEventListener('click', () => open(rows.find((r) => r.id === Number(b.dataset.edit)))));
  $$('[data-del]', el).forEach((b) => b.addEventListener('click', () => guard(async () => {
    const r = rows.find((x) => x.id === Number(b.dataset.del));
    if (!confirm(`Delete "${r.name || r.title}"? Existing orders keep their saved item name.`)) return;
    await api(`/admin/${cfg.path}/${r.id}`, { method: 'DELETE' }); toast('Deleted'); reload();
  })));
}

/* ---------- orders ---------- */
async function ordersTab(el, reload) {
  let status = sessionStorage.getItem('admStatus') ?? 'pending', q = '';
  const draw = async () => {
    const orders = await api(`/admin/orders?status=${status}&q=${encodeURIComponent(q)}`);
    $('#ol', el).innerHTML = '';
    mount($('#ol', el), html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Invoice</th><th>Player</th><th>Item</th><th class="r">USD</th><th>Method</th><th>Status</th><th>Date</th><th></th></tr></thead><tbody>
      ${orders.map((o) => html`<tr><td class="mono">${o.invoice_no}</td><td>${o.mc_username}<br><small class="muted">@${o.account}</small></td><td>${o.item_name}</td><td class="r num">${usd(o.amount_cents)}</td>
        <td>${o.method_name}<br><small class="muted">${o.pay_currency} ${n0(o.pay_amount)}</small></td><td><span class="badge ${o.status}">${STATUS_LABEL[o.status]}</span></td>
        <td class="mono">${when(o.created_at)}</td><td><button class="btn sm" data-view="${o.id}">Review</button></td></tr>`)}
      ${orders.length ? '' : html`<tr><td colspan="8" class="t2">No orders match.</td></tr>`}</tbody></table></div>`);
    $$('[data-view]', el).forEach((b) => b.addEventListener('click', () => guard(() => openOrder(Number(b.dataset.view), async () => { await draw(); reload(true); }))));
  };
  mount(el, html`<div class="adm-top"><h2>Orders</h2><div class="tools">
    <select class="input" id="st"><option value="">All statuses</option>${Object.entries(STATUS_LABEL).map(([k, v]) => html`<option value="${k}" ${k === status ? raw('selected') : ''}>${v}</option>`)}</select>
    <input class="input" id="q" placeholder="Search player, invoice, txn" maxlength="40"></div></div><div id="ol"></div>`);
  $('#st', el).value = status;
  $('#st', el).addEventListener('change', (e) => { status = e.target.value; sessionStorage.setItem('admStatus', status); draw(); });
  let t; $('#q', el).addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value; draw(); }, 300); });
  await draw();
}

async function openOrder(id, after) {
  const o = await api(`/admin/orders/${id}`);
  dialog(`Order ${o.invoice_no}`, html`
    <div style="display:grid;gap:24px">
      <dl class="kvl"><dt>Status</dt><dd><span class="badge ${o.status}">${STATUS_LABEL[o.status]}</span></dd>
        <dt>Player</dt><dd>${o.mc_username} (account ${o.account}, ${o.email})</dd>
        <dt>Item</dt><dd>${o.item_name}${o.item_type === 'coins' ? ` · ${n0(o.coins_amount)} coins` : ''}</dd>
        <dt>Amount</dt><dd>${usd(o.amount_cents)} USD · expected ${o.pay_currency} ${n0(o.pay_amount)}</dd>
        <dt>Method</dt><dd>${o.method_name} · ${o.country}</dd>
        <dt>Transaction ID</dt><dd class="mono">${o.txn_id}</dd>
        <dt>Customer note</dt><dd>${o.customer_note || '–'}</dd><dt>Placed</dt><dd>${when(o.created_at)}</dd></dl>
      ${o.screenshot ?html`<a href="/api/orders/${o.id}/screenshot" target="_blank" rel="noopener"><img class="shot" src="/api/orders/${o.id}/screenshot" alt="Payment screenshot"></a>`
        : html`<p class="t2">The payment screenshot was sent to the staff Discord channel (look for ${o.invoice_no}). It is not stored on the website.</p>`}
      <ul class="timeline">${o.events.map((e) => html`<li><time>${when(e.created_at)}</time><span><b>${STATUS_LABEL[e.status]}</b>${e.actor ? ` by ${e.actor}` : ''}${e.note ? ` · ${e.note}` : ''}</span></li>`)}</ul>
      <form class="form" id="of"><label class="f">Message to the player (required when rejecting)<textarea class="input" name="note" maxlength="500"></textarea></label>
        <div class="order-actions">${FLOW[o.status].map(([s, label, cls]) => html`<button class="btn ${cls}" value="${s}">${label}</button>`)}
        <a class="btn ghost" href="/api/orders/${o.id}/invoice" target="_blank" rel="noopener">${icon('file')}Invoice</a></div></form>
    </div>`, (d) => {
    $('#of', d).addEventListener('submit', (e) => {
      e.preventDefault();
      const status = e.submitter?.value; if (!status) return;
      guard(async () => {
        await api(`/admin/orders/${o.id}/status`, { method: 'POST', body: { status, note: e.target.note.value } });
        d.close(); toast(`Order marked ${STATUS_LABEL[status].toLowerCase()}`); after();
      });
    });
  });
}

/* ---------- players & coins ---------- */
async function playersTab(el) {
  let q = '';
  const draw = async () => {
    const users = await api(`/admin/users?q=${encodeURIComponent(q)}`);
    mount($('#ul', el), html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Player</th><th>Email</th><th class="r">Coins</th><th class="r">Orders</th><th>Joined</th><th></th></tr></thead><tbody>
      ${users.map((u) => html`<tr><td>${u.username} ${u.role === 'admin' ? html`<span class="badge">admin</span>` : ''}${u.banned ? html` <span class="badge rejected">suspended</span>` : ''}</td>
        <td>${u.email}</td><td class="r num">${n0(u.coins)}</td><td class="r num">${u.orders}</td><td class="mono">${when(u.created_at)}</td>
        <td><button class="btn sm" data-u="${u.id}">Manage</button></td></tr>`)}
      ${users.length ? '' : html`<tr><td colspan="6" class="t2">No players match.</td></tr>`}</tbody></table></div>`);
    $$('[data-u]', el).forEach((b) => b.addEventListener('click', () => guard(() => openUser(Number(b.dataset.u), draw))));
  };
  mount(el, html`<div class="adm-top"><h2>Players and coins</h2><div class="tools"><input class="input" id="uq" placeholder="Search username or email" maxlength="32"></div></div><div id="ul"></div>`);
  let t; $('#uq', el).addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value; draw(); }, 300); });
  await draw();
}

async function openUser(id, after) {
  const u = await api(`/admin/users/${id}`);
  const d = dialog(`${u.username}`, html`<div style="display:grid;gap:24px">
    <div class="stat-row" style="margin:0;grid-template-columns:1fr 1fr"><div class="card"><small>Coin balance</small><b>${n0(u.coins)}</b></div><div class="card"><small>Email</small><b style="font-size:16px;word-break:break-all">${u.email}</b></div></div>
    <form class="form card" id="cf"><h3>Adjust coins</h3><div class="row"><label class="f">Action<select class="input" name="mode"><option value="add">Add coins</option><option value="remove">Remove coins</option><option value="set">Set balance to</option></select></label>
      <label class="f">Amount<input class="input" type="number" name="amount" min="0" step="1" required></label></div>
      <label class="f">Reason (saved in history)<input class="input" name="reason" maxlength="200" required></label><div class="err" id="cerr"></div><button class="btn primary">Apply</button></form>
    <form class="form card" id="af"><h3>Account</h3>
      <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="banned" ${u.banned ? raw('checked') : ''}>Suspended (cannot log in)</label>
      <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="admin" ${u.role === 'admin' ? raw('checked') : ''}>Administrator</label>
      <button class="btn">Save account</button></form>
    <form class="form card" id="pf"><h3>Reset password</h3><label class="f">New password<input class="input" type="password" name="password" minlength="8" maxlength="72" autocomplete="new-password" required></label><button class="btn danger">Reset and sign out</button></form>
    <div><h3 style="margin-bottom:12px">Coin history</h3>${u.ledger.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Reason</th><th class="r">Change</th><th class="r">Balance</th><th>By</th></tr></thead><tbody>
      ${u.ledger.map((l) => html`<tr><td class="mono">${when(l.created_at)}</td><td>${l.reason}</td><td class="r num ${l.delta >= 0 ? 'pos' : 'neg'}">${l.delta >= 0 ? '+' : ''}${n0(l.delta)}</td><td class="r num">${n0(l.balance_after)}</td><td>${l.admin || 'system'}</td></tr>`)}</tbody></table></div>` : html`<p class="t2">No coin activity.</p>`}</div>
    <div><h3 style="margin-bottom:12px">Orders</h3>${u.orderList.length ? html`<div class="tbl-wrap"><table class="tbl"><tbody>${u.orderList.map((o) => html`<tr><td class="mono">${o.invoice_no}</td><td>${o.item_name}</td><td class="num">${usd(o.amount_cents)}</td><td><span class="badge ${o.status}">${STATUS_LABEL[o.status]}</span></td></tr>`)}</tbody></table></div>` : html`<p class="t2">No orders.</p>`}</div>
  </div>`, (d) => {
    $('#cf', d).addEventListener('submit', (e) => { e.preventDefault(); const f = e.target;
      guard(async () => { try { await api(`/admin/users/${id}/coins`, { method: 'POST', body: { mode: f.mode.value, amount: f.amount.value, reason: f.reason.value } }); } catch (er) { $('#cerr', d).textContent = er.message; return; }
        d.close(); toast('Coins updated'); after(); openUser(id, after); }); });
    $('#af', d).addEventListener('submit', (e) => { e.preventDefault(); const f = e.target;
      guard(async () => { await api(`/admin/users/${id}`, { method: 'PUT', body: { banned: f.banned.checked, role: f.admin.checked ? 'admin' : 'user' } }); d.close(); toast('Account saved'); after(); }); });
    $('#pf', d).addEventListener('submit', (e) => { e.preventDefault();
      guard(async () => { await api(`/admin/users/${id}/password`, { method: 'POST', body: { password: e.target.password.value } }); toast('Password reset'); e.target.reset(); }); });
  });
}

/* ---------- history tabs ---------- */
async function ledgerTab(el) {
  let q = '';
  const draw = async () => {
    const rows = await api(`/admin/ledger?q=${encodeURIComponent(q)}`);
    mount($('#ll', el), html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Player</th><th>Reason</th><th class="r">Change</th><th class="r">Balance</th><th>By</th></tr></thead><tbody>
      ${rows.map((l) => html`<tr><td class="mono">${when(l.created_at)}</td><td>${l.username}</td><td>${l.reason}</td><td class="r num ${l.delta >= 0 ? 'pos' : 'neg'}">${l.delta >= 0 ? '+' : ''}${n0(l.delta)}</td><td class="r num">${n0(l.balance_after)}</td><td>${l.admin || 'system'}</td></tr>`)}
      ${rows.length ? '' : html`<tr><td colspan="6" class="t2">No coin transactions.</td></tr>`}</tbody></table></div>`);
  };
  mount(el, html`<div class="adm-top"><h2>Coin transactions</h2><div class="tools"><input class="input" id="lq" placeholder="Search player" maxlength="32"></div></div><div id="ll"></div>`);
  let t; $('#lq', el).addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value; draw(); }, 300); });
  await draw();
}
async function auditTab(el) {
  const rows = await api('/admin/audit');
  mount(el, html`<div class="adm-top"><h2>Admin activity</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Admin</th><th>Action</th><th>Details</th></tr></thead><tbody>
    ${rows.map((a) => html`<tr><td class="mono">${when(a.created_at)}</td><td>${a.admin_name}</td><td class="mono">${a.action}</td><td>${a.details}</td></tr>`)}
    ${rows.length ? '' : html`<tr><td colspan="4" class="t2">No activity yet.</td></tr>`}</tbody></table></div>`);
}

/* ---------- settings ---------- */
const SETTINGS = [
  ['Server', [['server_name', 'Server name'], ['server_ip', 'Server IP'], ['server_port', 'Port'], ['store_dns', 'Store DNS (reference only)'], ['discord_url', 'Discord invite URL'], ['order_whatsapp', 'Order WhatsApp number (with country code, e.g. 923001234567)']]],
  ['Home page', [['hero_title', 'Hero title'], ['hero_sub', 'Hero text', 'area'], ['store_note', 'Store notice', 'area'], ['footer_note', 'Footer text', 'area']]],
  ['ZeyronCloud hosting page', [['zeyroncloud_url', 'Website URL'], ['zeyroncloud_whatsapp', 'WhatsApp link (https://wa.me/...)'], ['zeyroncloud_discord', 'Discord link'], ['hosting_features', 'Feature list (one per line)', 'area']]],
  ['Developer credit (footer)', [['dev_whatsapp', 'WhatsApp link'], ['dev_discord', 'Discord link'], ['dev_website', 'Website link']]]
];
async function settingsTab(el, S) {
  const lite = S.features?.accounts === false;
  const [cur, nt, bk] = lite ? [await api('/admin/settings'), {}, {}] : await Promise.all([api('/admin/settings'), api('/admin/notifications'), api('/admin/backup')]);
  mount(el, html`<div class="adm-top"><h2>Website content</h2></div>
    <div ${lite ? raw('hidden') : ''}><div class="card form" style="max-width:720px;margin-bottom:24px"><h3>Backups</h3>
      ${bk.configured ? html`<p class="t2">Daily copies of the database and payment screenshots go to Cloudflare R2. The newest ${bk.keep} database copies are kept.
        ${bk.lastOkAt ? html`Last successful backup: <b>${when(bk.lastOkAt)}</b>.` : 'No backup has run yet.'}
        ${bk.last?.action === 'backup.failed' ? html`<br><span class="neg">Last attempt failed: ${bk.last.details}</span>` : ''}</p>
        <div><button class="btn" id="bk">Back up now</button> <span class="hint" id="bkres" role="status"></span></div>`
        : html`<p class="t2">Backups are off.<br><span class="hint">Set <span class="mono">R2_ACCOUNT_ID</span>, <span class="mono">R2_ACCESS_KEY_ID</span>, <span class="mono">R2_SECRET_ACCESS_KEY</span> and <span class="mono">R2_BUCKET</span> on the server, then restart. See the README.</span></p>`}</div>
    <div class="card form" style="max-width:720px;margin-bottom:24px"><h3>Order notifications</h3>
      <p class="t2">${nt.discord ? 'Discord alerts for new orders are on.' : 'Discord alerts are off.'} ${nt.email ? 'Player emails are on.' : 'Player emails are off.'}
        ${nt.discord && nt.email ? '' : html`<br><span class="hint">Set <span class="mono">DISCORD_WEBHOOK_URL</span> and the <span class="mono">SMTP_*</span> / <span class="mono">MAIL_FROM</span> variables on the server, then restart. See the README.</span>`}</p>
      ${nt.discord || nt.email ? html`<form id="tf" class="row" style="align-items:end"><label class="f">Send a test email to ${nt.discord ? '(leave empty for Discord only)' : ''}<input class="input" type="email" name="to" maxlength="120" placeholder="you@example.com"></label><button class="btn">Send test</button></form><div class="hint" id="tres" role="status"></div>` : ''}</div></div>
    <form class="form" id="sf" style="max-width:720px">
    ${SETTINGS.map(([title, fields]) => html`<div class="card form"><h3>${title}</h3>${fields.map(([k, l, t]) => t === 'area'
      ? html`<label class="f">${l}<textarea class="input" name="${k}" maxlength="2000">${cur[k]}</textarea></label>`
      : html`<label class="f">${l}<input class="input" name="${k}" value="${cur[k]}" maxlength="300"></label>`)}</div>`)}
    <div class="err" id="serr"></div><div><button class="btn primary">Save content</button></div></form>`);
  $('#bk', el)?.addEventListener('click', (e) => {
    e.target.disabled = true; $('#bkres', el).textContent = 'Backing up…';
    guard(async () => {
      try { const r = await api('/admin/backup/run', { method: 'POST' }); $('#bkres', el).textContent = `Done: ${r.detail}`; }
      catch (er) { $('#bkres', el).textContent = `Failed: ${er.message}`; }
      finally { e.target.disabled = false; }
    });
  });
  $('#tf', el)?.addEventListener('submit', (e) => {
    e.preventDefault();
    guard(async () => {
      $('#tres', el).textContent = 'Sending…';
      const r = await api('/admin/notifications/test', { method: 'POST', body: { to: e.target.to.value } });
      $('#tres', el).textContent = `Discord: ${r.discord}. Email: ${r.email}.`;
    });
  });
  $('#sf', el).addEventListener('submit', (e) => {
    e.preventDefault();
    guard(async () => {
      try { await api('/admin/settings', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); } catch (er) { $('#serr', el).textContent = er.message; return; }
      Object.assign(S.settings, await api('/bootstrap').then((b) => b.settings));
      toast('Saved. Reload the page to see changes everywhere.');
    });
  });
}

/* ---------- shell ---------- */
const ALL_TABS = [
  ['orders', 'Orders'], ['players', 'Players and coins'], ['ledger', 'Coin transactions'], ['ranks', 'Ranks'], ['packages', 'Coin packages'],
  ['payments', 'Payment methods'], ['announcements', 'Announcements'], ['settings', 'Website content'], ['audit', 'Admin activity']
];
const LITE_TABS = ['ranks', 'packages', 'announcements', 'settings', 'audit'];

export async function renderAdmin(main, S) {
  // The Cloudflare Worker version has no accounts or orders (orders go through WhatsApp)
  const lite = S.features?.accounts === false;
  const TABS = lite ? ALL_TABS.filter(([k]) => LITE_TABS.includes(k)) : ALL_TABS;
  let tab = sessionStorage.getItem('admTab');
  if (!TABS.some(([k]) => k === tab)) tab = TABS[0][0];
  const stats = await api('/admin/stats');
  const shell = async (refreshStats) => {
    if (refreshStats) Object.assign(stats, await api('/admin/stats'));
    mount(main, html`<div class="wrap"><div class="adm"><nav class="adm-nav" aria-label="Admin">
      ${TABS.map(([k, t]) => html`<button data-t="${k}" aria-selected="${String(k === tab)}">${t}${k === 'orders' && stats.pending ? html`<span class="cnt">${stats.pending}</span>` : ''}</button>`)}</nav>
      <section><div class="stat-row" style="grid-template-columns:repeat(3,1fr)">
        ${lite ? html`<div class="card"><small>Ranks for sale</small><b>${stats.ranks}</b></div><div class="card"><small>Coin packages</small><b>${stats.packages}</b></div><div class="card"><small>Announcements shown</small><b>${stats.announcements}</b></div>`
          : html`<div class="card"><small>Pending orders</small><b>${stats.pending}</b></div><div class="card"><small>Verified revenue</small><b>${usd(stats.revenueCents)}</b></div><div class="card"><small>Players</small><b>${n0(stats.users)}</b></div>`}</div>
      <div id="pane"><div class="loading">Loading…</div></div></section></div></div>`);
    $$('[data-t]', main).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; sessionStorage.setItem('admTab', tab); shell(true); }));
    const pane = $('#pane', main);
    const reload = (stat) => (stat === true ? shell(true) : load());
    const load = () => guard(async () => {
      if (tab === 'orders') await ordersTab(pane, reload);
      else if (tab === 'players') await playersTab(pane);
      else if (tab === 'ledger') await ledgerTab(pane);
      else if (tab === 'ranks') await crudTab(pane, 'ranks', load);
      else if (tab === 'packages') await crudTab(pane, 'packages', load);
      else if (tab === 'payments') await crudTab(pane, 'payment-methods', load);
      else if (tab === 'announcements') await crudTab(pane, 'announcements', load);
      else if (tab === 'settings') await settingsTab(pane, S);
      else if (tab === 'audit') await auditTab(pane);
    });
    load();
  };
  shell(false);
}
