import { html, raw, mount, esc, $, $$, api, toast, copyText, icon, brand, zeyronLogo, zeyronLockup, paintNight, usd, n0, when, rankIcon, coinIcon, paintScene } from './lib.js';

const S = { settings: {}, ranks: [], packages: [], announcements: [], user: null };
const main = $('#main');

/* ---------- boot ---------- */
async function boot() {
  try {
    Object.assign(S, await api('/bootstrap'));
  } catch (e) {
    mount(main, html`<div class="empty"><h2>Site unavailable</h2><p>${e.message}</p></div>`);
    return;
  }
  document.title = S.settings.server_name;
  renderChrome();
  route();
}

/* ---------- chrome ---------- */
const NAV = [['/', 'Home'], ['/store', 'Store'], ['/ranks', 'Ranks'], ['/coins', 'Coins'], ['/status', 'Server status'], ['/hosting', 'Hosting']];
const logoSvg = raw('<svg viewBox="0 0 8 8" shape-rendering="crispEdges"><path fill="#62d26f" d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z"/><path fill="#b6f0bb" d="M2 2h2v1h-1v1h-1z"/></svg>');

function renderChrome() {
  const s = S.settings, u = S.user;
  const cur = location.hash.replace(/^#/, '') || '/';
  mount($('#nav'), html`<div class="nav-in">
    <a class="logo" href="#/">${logoSvg}${s.server_name}</a>
    <nav class="links" aria-label="Main">
      ${NAV.map(([p, t]) => html`<a href="#${p}" ${isCurrent(cur, p) ? raw('aria-current="page"') : ''}>${t}</a>`)}
      ${u?.role === 'admin' ? html`<a href="#/admin" ${cur.startsWith('/admin') ? raw('aria-current="page"') : ''}>Admin</a>` : ''}
    </nav>
    <div class="nav-r">
      <a class="btn ghost sm discord-btn" href="${s.discord_url}" target="_blank" rel="noopener">${brand('discord')}Discord</a>
      ${u?.role === 'admin' ? html`<button class="btn sm" data-act="logout">${icon('out')}Log out</button>` : ''}
      <button class="btn ghost sm menu-btn" data-act="menu" aria-label="Menu">${icon('menu')}</button>
    </div></div>`);
  $('#nav').classList.remove('open');

  const dev = [['WhatsApp', s.dev_whatsapp, brand('whatsapp')], ['Discord', s.dev_discord, brand('discord')], ['Website', s.dev_website, icon('globe')]].filter(([, h]) => h);
  mount($('#footer'), html`<div class="wrap foot">
      <div><a class="logo" href="#/">${logoSvg}${s.server_name}</a>
        <p class="about">${s.footer_note || 'A Minecraft server. Purchases are checked and delivered by staff.'}</p></div>
      <div><h4>Store</h4><ul><li><a href="#/ranks">Ranks</a></li><li><a href="#/coins">Coins</a></li></ul></div>
      <div><h4>Network</h4><ul><li><a href="#/status">Server status</a></li><li><a class="with-ico" href="#/hosting">${zeyronLogo('zc-mini')}Minecraft hosting</a></li><li><a class="with-ico" href="${s.discord_url}" target="_blank" rel="noopener">${brand('discord')}Discord</a></li></ul></div>
      <div><h4>Join</h4><ul><li class="mono">${s.server_ip}:${s.server_port}</li><li><button class="btn sm" data-copy="${s.server_ip}:${s.server_port}">${icon('copy')}Copy IP</button></li></ul></div>
    </div>
    <div class="wrap credit"><span>Main Development by <b>Zeyron Development Services</b></span>
      <span class="links2">${dev.length ? dev.map(([t, h, ic]) => html`<a class="with-ico" href="${h}" target="_blank" rel="noopener">${ic}${t}</a>`) : raw('')}</span></div>`);
}
const isCurrent = (cur, p) => p === '/' ? cur === '/' : cur.startsWith(p);

/* ---------- events ---------- */
document.addEventListener('click', async (e) => {
  const cp = e.target.closest('[data-copy]');
  if (cp) {
    await copyText(cp.dataset.copy);
    const old = cp.innerHTML;
    cp.innerHTML = cp.dataset.done || 'Copied';
    toast('Copied to clipboard');
    setTimeout(() => (cp.innerHTML = old), 1600);
    return;
  }
  const cx = e.target.closest('[data-cancel]');
  if (cx) {
    if (!confirm('Cancel this order? If you already paid, contact staff on Discord before cancelling.')) return;
    cx.disabled = true;
    try { await api(`/orders/${cx.dataset.cancel}/cancel`, { method: 'POST' }); toast('Order cancelled'); route(); }
    catch (er) { toast(er.message, true); cx.disabled = false; }
    return;
  }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  if (a.dataset.act === 'menu') $('#nav').classList.toggle('open');
  if (a.dataset.act === 'logout') {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    S.user = null; renderChrome(); location.hash = '#/';
  }
});
window.addEventListener('hashchange', () => { renderChrome(); route(); });

/* ---------- router ---------- */
const routes = [
  [/^\/?$/, viewHome], [/^\/store$/, viewStore], [/^\/ranks$/, viewRanks], [/^\/coins$/, viewCoins],
  [/^\/status$/, viewStatus], [/^\/hosting$/, viewHosting], [/^\/login$/, () => viewAuth('login')], [/^\/register$/, () => viewAuth('register')],
  [/^\/forgot$/, viewForgot], [/^\/reset$/, viewReset], [/^\/checkout\/(rank|coins)\/(\d+)$/, () => { location.hash = '#/store'; }],[/^\/account$/, viewAccount], [/^\/admin$/, viewAdmin]
];
let routeToken = 0;
async function route() {
  const path = (location.hash.replace(/^#/, '').split('?')[0]) || '/';
  const token = ++routeToken;
  window.scrollTo(0, 0);
  $$('dialog').forEach((d) => d.close());
  for (const [re, fn] of routes) {
    const m = path.match(re);
    if (m) {
      try { await fn(m, token); } catch (e) { if (token === routeToken) mount(main, html`<div class="wrap section"><div class="empty"><h2>Something went wrong</h2><p>${e.message}</p></div></div>`); }
      if (token === routeToken) { main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); }
      return;
    }
  }
  mount(main, html`<div class="wrap section"><div class="empty"><h2>Page not found</h2><a class="btn" href="#/">Back home</a></div></div>`);
}
const needLogin = () => {
  if (S.user) return false;
  sessionStorage.setItem('next', location.hash);
  location.hash = '#/login';
  return true;
};

/* ---------- shared blocks ---------- */
const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);

/** WhatsApp link with the order typed in. Falls back to Discord until an order number is set in Admin. */
function orderLink(what) {
  const raw = String(S.settings.order_whatsapp || '');
  const num = (raw.match(/wa\.me\/(\d+)/) || [])[1] || raw.replace(/\D/g, '');
  if (num.length < 8) return S.settings.discord_url;
  const text = `Hi ${S.settings.server_name}, I want to buy ${what}.\nMy Minecraft username: `;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

// starter text from a fresh install is never shown to visitors
const PLACEHOLDER = /^(benefit (one|two)|edit this rank description and its benefits in the admin panel\.)$/i;
const real = (t) => (PLACEHOLDER.test(String(t).trim()) ? '' : t);

function rankCard(r, i, compact = false) {
  const desc = real(r.description), perks = lines(r.benefits).filter(real);
  return html`<article class="rank notch" style="--c:${r.color}">
    <div class="slot">${rankIcon(i)}</div>
    <h3>${r.name}</h3>
    <div class="price">${usd(r.price_cents)}</div>
    <p class="desc">${desc || (perks.length ? '' : 'Ask staff what this rank includes')}</p>
    <ul>${perks.map((b) => html`<li>${icon('check')}<span>${b}</span></li>`)}</ul>
    <a class="btn" href="${orderLink(`the ${r.name} rank (${usd(r.price_cents)})`)}" target="_blank" rel="noopener">${brand('whatsapp')}Order ${r.name}</a>
  </article>`;
}
const ranksGrid = (compact) => S.ranks.length
  ? html`<div class="ranks ${compact ? 'compact' : ''}">${S.ranks.map((r, i) => rankCard(r, i, compact))}</div>`
  : html`<div class="empty card">No ranks are for sale right now.</div>`;


const packsGrid = () => S.packages.length
  ? html`<div class="coins">${S.packages.map((p, i) => html`<article class="pack notch">
      <div class="slot">${coinIcon(i)}</div>
      <div class="amt">${n0(p.coins)}</div><div class="nm">${p.name}</div>
      <div class="pr">${usd(p.price_cents)}</div>
      <a class="btn" href="${orderLink(`${n0(p.coins)} coins (${usd(p.price_cents)})`)}" target="_blank" rel="noopener">${brand('whatsapp')}Order coins</a></article>`)}</div>`
  : html`<div class="empty card">No coin packages are for sale right now.</div>`;

const howItWorks = () => html`<div class="steps">
  <div class="step"><h3>Choose</h3><p>Pick a rank or coin package and tap Order.</p></div>
  <div class="step"><h3>Message us</h3><p>WhatsApp opens with your order typed in. Add your Minecraft username and send it.</p></div>
  <div class="step"><h3>Pay</h3><p>Staff reply with the payment details for your country. Send the payment and share the proof in the chat.</p></div>
  <div class="step"><h3>Get it in game</h3><p>Staff check the payment and deliver your purchase by hand.</p></div></div>`;

const statusDot = (on) => raw(`<span class="dot ${on ? 'on' : 'off'}"></span>`);

/* ---------- home ---------- */
async function viewHome() {
  const s = S.settings, addr = `${s.server_ip}:${s.server_port}`;
  mount(main, html`
    <section class="hero"><canvas id="scene" aria-hidden="true"></canvas>
      <div class="wrap hero-in"><div class="hero-copy">
        <h1>${s.hero_title}</h1><p>${s.hero_sub}</p>
        <div class="ipbox notch"><div class="addr"><small>Server address</small><b>${addr}</b></div>
          <button class="btn primary" data-copy="${addr}">${icon('copy')}Copy IP</button></div>
        <div class="hero-actions"><a class="btn light lg" href="#/store">Open the store</a><a class="btn ghost lg" href="${s.discord_url}" target="_blank" rel="noopener">${brand('discord')}Join Discord</a></div>
      </div></div></section>
    <div class="statusband"><div class="wrap stats" id="live">
      <div class="stat"><small>Status</small><b>Checking…</b></div><div class="stat"><small>Players online</small><b>–</b></div>
      <div class="stat"><small>Version</small><b>–</b></div><div class="stat"><small>Latency</small><b>–</b></div></div></div>
    ${S.announcements.length ? html`<section class="section tight"><div class="wrap"><div class="head"><h2>Announcements</h2></div>
      <div class="ann">${S.announcements.map((a) => html`<div class="ann-item"><time>${when(a.created_at)}</time><h3>${a.title}</h3><p class="t2">${a.body}</p></div>`)}</div></div></section>` : ''}
    <section class="section"><div class="wrap">
      <div class="head"><div><h2>Ranks</h2><p>One-time ranks, from Knight to King.</p></div><a class="btn ghost" href="#/ranks">Compare ranks</a></div>
      ${ranksGrid(true)}</div></section>
    <section class="section tight"><div class="wrap">
      <div class="head"><div><h2>How buying works</h2><p>${s.store_note}</p></div></div>${howItWorks()}</div></section>
    <section class="section tight"><div class="wrap"><div class="cta zc-cta"><div>${zeyronLockup()}<h2>Need a server of your own</h2>
      <p>Our hosting partner runs Minecraft servers. Orders happen on their site, not here.</p></div>
      <div class="cta-btns"><a class="btn light" href="#/hosting">Minecraft hosting</a></div></div></div></section>`);
  paintScene($('#scene'));
  try {
    const st = await api('/status/self');
    const live = $('#live'); if (!live) return;
    mount(live, st.online ? html`
      <div class="stat"><small>Status</small><b>${statusDot(true)}Online</b></div>
      <div class="stat"><small>Players online</small><b>${n0(st.players.online)} / ${n0(st.players.max)}</b></div>
      <div class="stat"><small>Version</small><b>${st.version}</b></div>
      <div class="stat"><small>Latency</small><b>${st.latency != null ? st.latency + ' ms' : '–'}</b></div>` : html`
      <div class="stat"><small>Status</small><b>${statusDot(false)}Offline</b></div>
      <div class="stat"><small>Players online</small><b>–</b></div>
      <div class="stat"><small>Version</small><b>–</b></div><div class="stat"><small>Latency</small><b>–</b></div>`);
  } catch { /* leave placeholders */ }
}

/* ---------- store / ranks / coins ---------- */
function viewStore() {
  mount(main, html`<div class="wrap"><div class="page-head"><h1>Store</h1><p>${S.settings.store_note}</p></div>
    <section class="section tight" style="padding-top:0"><div class="head"><h2>Ranks</h2></div>${ranksGrid(false)}</section>
    <section class="section tight"><div class="head"><h2>Coins</h2></div>${packsGrid()}</section>
    <section class="section tight"><div class="head"><h2>How it works</h2></div>${howItWorks()}</section></div>`);
}
function viewRanks() {
  mount(main, html`<div class="wrap"><div class="page-head"><h1>Ranks</h1><p>Prices are in US dollars. Staff tell you the amount in your local currency on WhatsApp.</p></div>
    ${ranksGrid(false)}<section class="section tight"><div class="notice">${S.settings.store_note}</div></section></div>`);
}
function viewCoins() {
  mount(main, html`<div class="wrap"><div class="page-head"><h1>Coins</h1><p>Coins are added by staff after they verify your payment.</p></div>
    ${packsGrid()}<section class="section tight"><div class="notice">${S.settings.store_note}</div></section></div>`);
}

/* ---------- server status ---------- */
const MC_COLORS = { 0: '#7a7a7a', 1: '#6f6fff', 2: '#3fbf3f', 3: '#3fbfbf', 4: '#ff6b6b', 5: '#c26fff', 6: '#ffaa00', 7: '#c8c8c8', 8: '#8a8a8a', 9: '#8f8fff', a: '#6fff6f', b: '#6fffff', c: '#ff8f8f', d: '#ff8fff', e: '#ffff6f', f: '#ffffff' };
function motdHtml(s) {
  let out = '', color = null, open = false;
  for (const part of String(s).split(/(§.)/)) {
    const m = part.match(/^§(.)$/i);
    if (m) {
      const k = m[1].toLowerCase();
      if (MC_COLORS[k]) { if (open) out += '</span>'; color = MC_COLORS[k]; out += `<span style="color:${color}">`; open = true; }
      else if (k === 'r') { if (open) out += '</span>'; open = false; }
    } else out += esc(part);
  }
  return raw(out + (open ? '</span>' : ''));
}

function viewStatus() {
  mount(main, html`<div class="wrap"><div class="page-head"><h1>Server status</h1><p>Check any Minecraft server. We ping it live from our side, nothing is cached for more than 20 seconds.</p></div>
    <form class="checker" id="chk"><input class="input" name="host" placeholder="play.example.com or play.example.com:25565" required aria-label="Server address" maxlength="260">
      <select class="input" name="type" aria-label="Edition"><option value="auto">Auto detect</option><option value="java">Java</option><option value="bedrock">Bedrock</option></select>
      <button class="btn primary" style="height:44px">Check</button></form>
    <p class="hint" style="margin-top:8px">Leave out the port to use the default (25565 for Java, 19132 for Bedrock). <button type="button" class="btn sm ghost" id="mine">Check ${S.settings.server_name}</button></p>
    <div id="res" class="result"></div></div>`);
  const form = $('#chk'), res = $('#res');
  const run = async (host, type) => {
    mount(res, html`<div class="loading">Pinging ${host}…</div>`);
    try {
      const [h, p] = host.includes(':') ? host.split(':') : [host, ''];
      const r = await api(`/status?host=${encodeURIComponent(h)}${p ? '&port=' + encodeURIComponent(p) : ''}&type=${type}`);
      mount(res, r.online ? html`<div class="card"><div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:24px">
          <h3 style="font-size:22px">${statusDot(true)}${r.host}</h3><span class="badge">${r.edition === 'bedrock' ? 'Bedrock' : 'Java'} · port ${r.port}</span></div>
          <div class="motd" style="margin-bottom:24px">${motdHtml(r.motd || '')}</div>
          <div class="kv"><div class="stat"><small>Status</small><b>Online</b></div>
          <div class="stat"><small>Players</small><b>${n0(r.players.online)} / ${n0(r.players.max)}</b></div>
          <div class="stat"><small>Version</small><b style="font-size:18px">${r.version}</b></div>
          <div class="stat"><small>Latency</small><b>${r.latency != null ? r.latency + ' ms' : 'n/a'}</b></div></div></div>`
        : html`<div class="card"><h3 style="font-size:22px">${statusDot(false)}${r.host} is offline</h3>
          <p class="t2" style="margin-top:8px">No Java or Bedrock server answered. Check the address and port, and that the server is running.</p></div>`);
    } catch (e) { mount(res, html`<div class="card"><p class="neg">${e.message}</p></div>`); }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); run(form.host.value.trim(), form.type.value); });
  $('#mine').addEventListener('click', () => { form.host.value = `${S.settings.server_ip}:${S.settings.server_port}`; run(form.host.value, 'auto'); });
}

/* ---------- hosting ---------- */
function viewHosting() {
  const s = S.settings;
  const out = (href, label, ic, cls = '') => href ? html`<a class="btn ${cls} lg" href="${href}" target="_blank" rel="noopener">${ic === 'phone' ? brand('whatsapp') : ic === 'chat' ? brand('discord') : icon(ic)}${label}</a>` : '';
  mount(main, html`<div class="wrap"><div class="zc-hero">
      <div><div class="eyebrow">Hosting partner</div>
      <h1>Minecraft hosting by ZeyronCloud</h1>
      <p class="t2" style="margin-top:16px;max-width:46ch">BubbleMC does not sell hosting. Every hosting order and question goes to ZeyronCloud directly.</p>
      <div class="hero-actions" style="margin-top:24px">${out(s.zeyroncloud_url, 'Visit ZeyronCloud', 'ext', 'zc')}${out(s.zeyroncloud_whatsapp, 'WhatsApp', 'phone')}${out(s.zeyroncloud_discord, 'Discord', 'chat')}</div></div>
      <div class="zc-art notch" aria-hidden="true"><canvas id="night"></canvas>${zeyronLogo('zc-big')}</div></div>
    <section class="split section tight">
      <div class="open"><h2 style="margin-bottom:8px">Why a partner</h2><p class="t2">We would rather send you to people who run hosting every day than build a half-finished host inside a Minecraft store.</p>
        <ul class="chk">${lines(s.hosting_features).map((f) => html`<li>${icon('check')}<span>${f}</span></li>`)}</ul></div>
      <div class="open"><h2 style="margin-bottom:16px">How to order</h2><ol class="chk" style="list-style:none;counter-reset:o">
        <li>${icon('ext')}<span>Open ZeyronCloud and pick a plan there.</span></li>
        <li>${icon('chat')}<span>Ask anything about plans, locations or setup on their WhatsApp or Discord.</span></li>
        <li>${icon('check')}<span>Pay and manage the server with ZeyronCloud. BubbleMC is not involved in the payment.</span></li></ol></div>
    </section>
    <section class="section tight"><div class="cta zc-cta"><div>${zeyronLockup()}<h2>Ready to start</h2><p>You will leave BubbleMC and continue on zeyroncloud.com.</p></div>
      <div class="cta-btns">${out(s.zeyroncloud_url, 'Go to ZeyronCloud', 'ext', 'zc')}</div></div></section></div>`);
  paintNight($('#night'));
}

/* ---------- auth ---------- */
function viewAuth(mode) {
  const lite = S.features?.accounts === false; // Cloudflare version: staff login only
  if (S.user) { location.hash = lite ? '#/admin' : '#/account'; return; }
  const reg = !lite && mode === 'register';
  mount(main, html`<div class="auth"><h1>${reg ? 'Create account' : lite ? 'Staff log in' : 'Log in'}</h1>
    <p class="sub">${reg ? 'Use your Minecraft username so staff can deliver your purchases.' : lite ? 'Edit ranks, coin packages and website text' : 'See your orders, invoices and coin balance.'}</p>
    <form class="form" id="f" novalidate>
      <label class="f">${reg ? 'Minecraft username' : lite ? 'Username' : 'Username or email'}<input class="input" name="username" autocomplete="username" required maxlength="64"></label>
      ${reg ? html`<label class="f">Email<input class="input" type="email" name="email" autocomplete="email" required maxlength="120"></label>` : ''}
      <label class="f">Password<input class="input" type="password" name="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="${reg ? 8 : 1}" maxlength="72"></label>
      ${reg ? html`<p class="hint">At least 8 characters.</p>` : ''}
      <div class="err" id="err" role="alert"></div>
      <button class="btn primary lg block">${reg ? 'Create account' : 'Log in'}</button></form>
    <p class="alt" ${lite ? raw('hidden') : ''}>${reg ? html`Already registered? <a href="#/login">Log in</a>` : html`New here? <a href="#/register">Create an account</a>`}
      ${!reg && S.features?.passwordReset ? html`<br><a href="#/forgot">Forgot your password?</a>` : ''}</p></div>`);
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, btn = $('button', f); btn.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(f));
      const r = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body });
      S.user = r.user; renderChrome();
      const next = sessionStorage.getItem('next'); sessionStorage.removeItem('next');
      location.hash = next && next.startsWith('#/') ? next : (lite ? '#/admin' : '#/account');
    } catch (er) { $('#err').textContent = er.message; btn.disabled = false; }
  });
}

/* ---------- password reset ---------- */
function viewForgot() {
  if (S.user) { location.hash = '#/account'; return; }
  if (!S.features?.passwordReset) {
    mount(main, html`<div class="auth"><h1>Reset password</h1><p class="sub">Password reset by email is not available right now. Ask a staff member on <a href="${S.settings.discord_url}" target="_blank" rel="noopener" style="text-decoration:underline">Discord</a> and they will reset it for you.</p><p class="alt"><a href="#/login">Back to log in</a></p></div>`);
    return;
  }
  mount(main, html`<div class="auth"><h1>Reset password</h1><p class="sub">Enter the email on your account. If it matches, we send a link that works for 1 hour.</p>
    <form class="form" id="f"><label class="f">Email<input class="input" type="email" name="email" required maxlength="120" autocomplete="email"></label>
      <div class="err" id="err" role="alert"></div><button class="btn primary lg block">Send reset link</button></form>
    <p class="alt"><a href="#/login">Back to log in</a></p></div>`);
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button', e.target); btn.disabled = true;
    try {
      await api('/auth/forgot', { method: 'POST', body: { email: e.target.email.value } });
      mount($('.auth'), html`<h1>Check your email</h1><p class="sub">If that email has an account, a reset link is on its way. It works for 1 hour. Check your spam folder too.</p><p class="alt"><a href="#/login">Back to log in</a></p>`);
    } catch (er) { $('#err').textContent = er.message; btn.disabled = false; }
  });
}

function viewReset() {
  const token = new URLSearchParams(location.hash.split('?')[1] || '').get('token');
  if (token) history.replaceState(null, '', '#/reset'); // keep the token out of the address bar and history
  if (!token) {
    mount(main, html`<div class="auth"><h1>Link not valid</h1><p class="sub">This reset link is missing or incomplete.</p><a class="btn primary" href="#/forgot">Request a new link</a></div>`);
    return;
  }
  mount(main, html`<div class="auth"><h1>Choose a new password</h1><p class="sub">At least 8 characters. You will be signed out everywhere.</p>
    <form class="form" id="f"><label class="f">New password<input class="input" type="password" name="password" minlength="8" maxlength="72" autocomplete="new-password" required></label>
      <label class="f">Repeat it<input class="input" type="password" name="again" minlength="8" maxlength="72" autocomplete="new-password" required></label>
      <div class="err" id="err" role="alert"></div><button class="btn primary lg block">Save password</button></form></div>`);
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, err = $('#err');
    if (f.password.value !== f.again.value) { err.textContent = 'The two passwords do not match'; return; }
    const btn = $('button', f); btn.disabled = true;
    try {
      await api('/auth/reset', { method: 'POST', body: { token, password: f.password.value } });
      toast('Password changed. Log in with the new one.');
      location.hash = '#/login';
    } catch (er) {
      err.innerHTML = '';
      mount(err, html`${er.message} <a href="#/forgot" style="text-decoration:underline">Request a new link</a>`);
      btn.disabled = false;
    }
  });
}

/* ---------- checkout ---------- */
async function viewCheckout(m) {
  if (needLogin()) return;
  const [, type, id] = m;
  const item = (type === 'rank' ? S.ranks : S.packages).find((x) => x.id === Number(id));
  if (!item) { mount(main, html`<div class="wrap section"><div class="empty card"><h2>Item not available</h2><a class="btn" href="#/store">Back to store</a></div></div>`); return; }
  const methods = await api('/payment-methods');
  const countries = [...new Set(methods.map((x) => x.country))];
  const pay = (mt) => { const v = (item.price_cents / 100) * mt.rate; return mt.currency === 'USD' || mt.rate === 1 ? v.toFixed(2) : String(Math.ceil(v)); };
  mount(main, html`<div class="wrap"><div class="page-head"><h1>Checkout</h1><p>Pay first, then submit your proof. Your order stays pending until staff verify it.</p></div>
    <div class="checkout"><form class="form card" id="co" enctype="multipart/form-data" novalidate>
      <h3>1. Country and payment method</h3>
      <div class="row"><label class="f">Country<select class="input" name="country" id="country">${countries.map((c) => html`<option>${c}</option>`)}</select></label>
      <label class="f">Method<select class="input" name="method_id" id="method"></select></label></div>
      <div id="paybox"></div>
      <h3 style="margin-top:8px">2. Submit your payment proof</h3>
      <div class="row"><label class="f">Minecraft username<input class="input" name="mc_username" value="${S.user.username}" required maxlength="16"></label>
      <label class="f">Transaction ID<input class="input" name="txn_id" required minlength="4" maxlength="64" autocomplete="off"></label></div>
      <label class="f">Payment screenshot<input class="input" type="file" name="screenshot" accept="image/png,image/jpeg,image/webp" required><span class="hint">PNG, JPG or WebP, up to 5 MB. Show the amount, date and transaction ID.</span></label>
      <label class="f">Note for staff (optional)<textarea class="input" name="note" maxlength="500"></textarea></label>
      <div class="err" id="err" role="alert"></div>
      <button class="btn primary lg" id="submit">Submit order</button></form>
      <aside class="card sum"><h3>Order summary</h3>
        <div class="line"><span class="t2">${type === 'rank' ? 'Rank' : 'Coins'}</span><span>${item.name}${type === 'coins' ? ` · ${n0(item.coins)}` : ''}</span></div>
        <div class="line tot"><span>Total</span><span class="num">${usd(item.price_cents)}</span></div>
        <p class="hint">No automatic payment or delivery. A staff member checks your payment and delivers by hand.</p></aside></div></div>`);
  const cSel = $('#country'), mSel = $('#method'), box = $('#paybox');
  const fillMethods = () => {
    const list = methods.filter((x) => x.country === cSel.value);
    mount(mSel, html`${list.map((x) => html`<option value="${x.id}">${x.name}</option>`)}`);
    showPay();
  };
  const showPay = () => {
    const mt = methods.find((x) => x.id === Number(mSel.value));
    if (!mt) { mount(box, html`<p class="hint">No methods for this country.</p>`); return; }
    mount(box, html`<div class="paybox"><div><small class="muted">Send exactly</small><div class="pay-amt">${mt.currency} ${Number(pay(mt)).toLocaleString('en-US')}</div>
      ${mt.currency !== 'USD' ? html`<small class="muted">${usd(item.price_cents)} at ${mt.rate} ${mt.currency} per USD</small>` : ''}</div>
      ${mt.account_value ? html`<div><small class="muted">${mt.account_label || 'Pay to'}</small><div class="big"><span>${mt.account_value}</span>
        <button type="button" class="btn sm" data-copy="${mt.account_value}">${icon('copy')}Copy</button></div></div>`
        : html`<p class="hint">Payment account not published yet. Contact staff on Discord before paying.</p>`}
      ${mt.instructions ? html`<p>${mt.instructions}</p>` : ''}</div>`);
  };
  cSel.addEventListener('change', fillMethods); mSel.addEventListener('change', showPay);
  fillMethods();
  $('#co').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, err = $('#err'), btn = $('#submit');
    err.textContent = '';
    if (!mSel.value) { err.textContent = 'Choose a payment method'; return; }
    const fd = new FormData(f);
    fd.set('item_type', type); fd.set('item_id', id);
    if (!fd.get('screenshot')?.size) { err.textContent = 'Upload a screenshot of your payment'; return; }
    btn.disabled = true; btn.textContent = 'Submitting…';
    try {
      await api('/orders', { method: 'POST', form: fd });
      toast('Order placed. It is pending payment verification.');
      sessionStorage.setItem('acctTab', 'orders');
      location.hash = '#/account';
    } catch (er) { err.textContent = er.message; btn.disabled = false; btn.textContent = 'Submit order'; }
  });
}

/* ---------- account ---------- */
const STATUS_LABEL = { pending: 'Pending payment', approved: 'Approved', completed: 'Delivered', rejected: 'Rejected', cancelled: 'Cancelled' };
const VERIFY = { pending: 'Payment awaiting verification', approved: 'Payment verified', completed: 'Payment verified', rejected: 'Payment rejected', cancelled: 'Cancelled' };

async function viewAccount() {
  if (S.features?.accounts === false) { location.hash = S.user ? '#/admin' : '#/'; return; }
  if (needLogin()) return;
  let tab = sessionStorage.getItem('acctTab') || 'orders';
  const draw = async () => {
    const [orders, coins] = await Promise.all([api('/orders'), api('/me/coins')]);
    const paid = orders.filter((o) => ['approved', 'completed'].includes(o.status));
    mount(main, html`<div class="wrap"><div class="page-head"><h1>${S.user.username}</h1><p>${S.user.email}</p></div>
      <div class="stat-row"><div class="card"><small>Coin balance</small><b>${n0(coins.balance)}</b></div>
        <div class="card"><small>Orders</small><b>${orders.length}</b></div>
        <div class="card"><small>Total spent (verified)</small><b>${usd(paid.reduce((a, o) => a + o.amount_cents, 0))}</b></div></div>
      <div class="tabs" role="tablist">${[['orders', 'Orders and invoices'], ['coins', 'Coin history'], ['security', 'Password']].map(([k, t]) =>
        html`<button role="tab" data-tab="${k}" aria-selected="${String(k === tab)}">${t}</button>`)}</div>
      <div id="tab" style="padding-bottom:48px"></div></div>`);
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; sessionStorage.setItem('acctTab', tab); draw(); }));
    const t = $('#tab');
    if (tab === 'orders') mount(t, orders.length ? html`<div class="orders">${orders.map(orderCard)}</div>`
      : html`<div class="empty card"><p>No orders yet.</p><a class="btn primary" href="#/store">Visit the store</a></div>`);
    if (tab === 'coins') mount(t, coins.ledger.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Reason</th><th class="r">Change</th><th class="r">Balance</th></tr></thead><tbody>
      ${coins.ledger.map((l) => html`<tr><td class="mono">${when(l.created_at)}</td><td>${l.reason}</td><td class="r num ${l.delta >= 0 ? 'pos' : 'neg'}">${l.delta >= 0 ? '+' : ''}${n0(l.delta)}</td><td class="r num">${n0(l.balance_after)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty card"><p>No coin activity yet.</p></div>`);
    if (tab === 'security') {
      mount(t, html`<form class="form card" id="pw" style="max-width:440px"><label class="f">Current password<input class="input" type="password" name="current" autocomplete="current-password" required></label>
        <label class="f">New password<input class="input" type="password" name="next" autocomplete="new-password" minlength="8" maxlength="72" required></label>
        <div class="err" id="err"></div><button class="btn primary">Change password</button></form>`);
      $('#pw').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await api('/auth/password', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Password changed'); e.target.reset(); }
        catch (er) { $('#err').textContent = er.message; }
      });
    }
  };
  await draw();
}

function orderCard(o) {
  const ok = ['approved', 'completed'].includes(o.status);
  return html`<article class="card order"><div class="order-top"><div><h3>${o.item_name}${o.item_type === 'coins' ? html` <span class="muted">· ${n0(o.coins_amount)} coins</span>` : ''}</h3>
      <div class="meta"><span class="mono">${o.invoice_no}</span><span>${when(o.created_at)}</span><span>${o.method_name}</span><span class="num">${usd(o.amount_cents)}${o.pay_currency !== 'USD' ? ` · ${o.pay_currency} ${n0(o.pay_amount)}` : ''}</span></div></div>
      <div style="text-align:right;display:grid;gap:8px;justify-items:end"><span class="badge ${o.status}">${STATUS_LABEL[o.status]}</span><small class="muted">${VERIFY[o.status]}</small></div></div>
    <ul class="timeline">${o.events.map((e) => html`<li><time>${when(e.created_at)}</time><span>${e.note || STATUS_LABEL[e.status]}</span></li>`)}</ul>
    <div class="order-actions">${ok ? html`<a class="btn sm" href="/api/orders/${o.id}/invoice" target="_blank" rel="noopener">${icon('file')}View invoice</a>
      <a class="btn sm ghost" href="/api/orders/${o.id}/invoice?download=1">${icon('down')}Download</a>`
      : o.status === 'pending' ? html`<span class="hint">Your invoice appears here once the payment is verified.</span>` : ''}
      ${o.status === 'pending' ? html`<button class="btn sm ghost" data-cancel="${o.id}">Cancel order</button>` : ''}</div></article>`;
}

/* ---------- admin ---------- */
async function viewAdmin() {
  if (!S.user) { needLogin(); return; }
  if (S.user.role !== 'admin') { mount(main, html`<div class="wrap section"><div class="empty card"><h2>Admins only</h2></div></div>`); return; }
  mount(main, html`<div class="loading">Loading admin…</div>`);
  const mod = await import('./admin.js');
  mod.renderAdmin(main, S);
}

boot();

