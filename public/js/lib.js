/* Shared helpers: safe templating, API client, icons, pixel art, hero scene */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
const val = (v) => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : v == null || v === false ? '' : esc(v);
/** Tagged template that escapes every interpolation unless it is another html`` result. */
export const html = (strs, ...vals) => new Raw(strs.reduce((a, s, i) => a + s + (i < vals.length ? val(vals[i]) : ''), ''));
export const mount = (el, tpl) => { el.innerHTML = tpl.s; return el; };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const usd = (c) => `$${(c / 100).toFixed(2)}`;
export const n0 = (n) => Number(n).toLocaleString('en-US');
export const when = (s) => {
  const d = new Date(String(s).replace(' ', 'T') + 'Z');
  return isNaN(d) ? s : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/* ---------- api ---------- */
export async function api(path, { method = 'GET', body, form } = {}) {
  const opt = { method, headers: { 'X-Requested-With': 'bubblemc' }, credentials: 'same-origin' };
  if (form) opt.body = form;
  else if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api' + path, opt); } catch { throw new Error('Network error, check your connection'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Something went wrong'); e.status = res.status; throw e; }
  return data;
}

export function toast(msg, isErr = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (isErr ? ' err' : '');
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 4200);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
}

/* ---------- icons (line, 1.5 stroke) ---------- */
const P = {
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>'
};
export const icon = (n) => raw(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`);

/* ---------- official brand marks (Simple Icons, CC0) ---------- */
const BRANDS = {
  discord: 'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z',
  whatsapp: 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z'
};
/** Filled brand logo in its official colour (Discord #5865F2, WhatsApp #25D366). */
export const brand = (n) => raw(`<svg class="brand brand-${n}" viewBox="0 0 24 24" aria-hidden="true"><path d="${BRANDS[n]}"/></svg>`);

/* ---------- ZeyronCloud partner branding (pixel Z mark, violet #7c3aed) ---------- */
export const zeyronLogo = (cls = 'zc-logo') => raw(`<svg class="${cls}" viewBox="0 -1.5 17.5 11.5" shape-rendering="crispEdges" aria-hidden="true"><path fill="#5b2bc9" d="M12 0l1.5 -1.5V0.5L12 2ZM14 2l1.5 -1.5V3.5L14 5ZM16 5l1.5 -1.5V7.5L16 9ZM14 9l1.5 -1.5V8.5L14 10Z"/><path fill="#c9b8ff" d="M4 0l1.5 -1.5H13.5L12 0ZM2 2l1.5 -1.5H5.5L4 2ZM12 2l1.5 -1.5H15.5L14 2ZM0 4l1.5 -1.5H3.5L2 4ZM14 5l1.5 -1.5H17.5L16 5Z"/><path fill="#8b5cf6" d="M4 0L12 0L12 2L14 2L14 5L16 5L16 9L14 9L14 10L2 10L2 9L0 9L0 4L2 4L2 2L4 2Z"/><path fill="#fff" d="M5 2L11 2L11 5L10 5L10 6L9 6L9 7L11 7L11 9L5 9L5 7L6 7L6 6L7 6L7 5L8 5L8 4L5 4Z"/></svg>`);
export const zeyronLockup = () => raw(`<span class="zc-lockup">${zeyronLogo().s}<b>ZeyronCloud</b></span>`);

/** Small violet night scene: stars, pixel clouds and a grassy ridge. */
export function paintNight(canvas) {
  const W = 120, H = 80;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const top = [12, 9, 31], bot = [52, 33, 116];
  for (let y = 0; y < H; y++) {
    const t = Math.floor((y / H) * 10) / 10;
    px(0, y, `rgb(${top.map((v, i) => Math.round(v + (bot[i] - v) * t)).join(',')})`, W, 1);
  }
  for (let i = 0; i < 40; i++) px(Math.floor(rnd() * W), Math.floor(rnd() * H * 0.6), rnd() > .75 ? '#efe9ff' : '#8f80c9');
  px(94, 8, '#f3e9c6', 8, 8); px(96, 10, '#dccf9d', 2, 2);
  [[10, 18], [74, 30], [40, 10]].forEach(([x, y]) => { px(x, y + 2, '#c9c1ea', 12, 3); px(x + 3, y, '#c9c1ea', 6, 2); });
  for (let x = 0; x < W; x++) {
    const h = 62 + Math.round(Math.sin(x / 9) * 3 + Math.sin(x / 3.3));
    px(x, h, '#5fbf6a'); px(x, h + 1, '#3f9a4d');
    for (let y = h + 2; y < H; y++) px(x, y, y < h + 6 ? '#5a4331' : '#2d2a3d');
  }
}

/* ---------- Minecraft-style item icons (16x16, original pixel art, fixed colours) ---------- */
const N = 16;
const blank = () => Array.from({ length: N }, () => Array(N).fill('.'));
const put = (g, x, y, ch) => { if (x >= 0 && x < N && y >= 0 && y < N) g[y][x] = ch; };
const fromRows = (top, list, map = {}) => {
  const g = blank();
  list.forEach((row, i) => [...row].forEach((ch, x) => { if (ch !== '.') put(g, x, top + i, map[ch] || ch); }));
  return g;
};
function outline(g) {
  const o = g.map((r) => [...r]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (g[y][x] !== '.') continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy]?.[x + dx] ?? '.') !== '.')) o[y][x] = 'k';
  }
  return o;
}
function sword() {
  const g = blank();
  for (let y = 2; y <= 9; y++) { put(g, 13 - y, y, 'w'); put(g, 14 - y, y, 's'); put(g, 15 - y, y, 'i'); }
  put(g, 12, 1, 'w'); put(g, 13, 1, 'w'); put(g, 14, 1, 's'); put(g, 14, 2, 'i');
  [[2, 7], [3, 7], [3, 8], [4, 8], [4, 9], [5, 9], [5, 10], [6, 10], [6, 11], [7, 11], [7, 12], [8, 12]].forEach(([x, y]) => put(g, x, y, y % 2 ? 'y' : 'o'));
  [[4, 11], [3, 11], [3, 12], [2, 12], [2, 13]].forEach(([x, y]) => put(g, x, y, 'b'));
  put(g, 1, 13, 'y'); put(g, 1, 14, 'o'); put(g, 2, 14, 'y');
  return g;
}
function shield() {
  const g = blank();
  for (let y = 1; y <= 14; y++) {
    const hw = y <= 8 ? 6 : Math.max(0.5, 6 - (y - 8) * 1.05);
    for (let x = 0; x < N; x++) {
      const d = Math.abs(x - 7.5);
      if (d <= hw) put(g, x, y, d > hw - 1 || y === 1 ? (x < 8 ? 'q' : 'i') : (x < 8 ? 'g' : 'h'));
    }
  }
  for (let y = 3; y <= 11; y++) { put(g, 7, y, 'y'); put(g, 8, y, 'o'); }
  for (let x = 4; x <= 11; x++) { put(g, x, 5, 'y'); put(g, x, 6, x < 8 ? 'y' : 'o'); }
  return g;
}
const chestplate = () => fromRows(2, [
  '..llc......cdd..', '..lccc....cccd..', '..lcccccccccdd..', '..lcclllccccdd..', '..dd.lccccd.dd..',
  '.....lccccd.....', '.....lccccd.....', '....lccccccd....', '....lccccccd....', '....lcccccdd....', '....dddddddd....'
], { l: '#a6f4ee', c: '#35c4bd', d: '#1c807b' });
const emerald = () => fromRows(2, [
  '......llcc......', '.....llcccd.....', '....llccccdd....', '...llccllccdd...', '...lccllcccdd...',
  '...lccclccddd...', '...lcccccccdd...', '....ccccccdd....', '.....cccddd.....', '......cddd......'
], { l: '#9df5b6', c: '#2fbf5f', d: '#16753a' });
const crown = () => fromRows(2, [
  '.......yy.......', '..y....yy....y..', '..yy..yyyy..yo..', '..yyyyyyyyyyyo..', '..ylyyyyyyyyyo..',
  '..ylyrryyeeyyo..', '..yyyrryyeeyyo..', '..oooooooooooo..', '..yyyyyyyyyyyo..'
]);
const ICONS = [sword, shield, chestplate, emerald, crown];
const PAL = { k: '#15151b', y: '#f4c542', o: '#b8860b', l: '#fff3b0', b: '#7a4b22', r: '#e04a4a', e: '#4cc3f0', s: '#c3ccd4', w: '#f2f5f7', i: '#7f8c99', q: '#d3dbe2', g: '#5d6a78', h: '#48535f' };
function svgOf(g, cls) {
  let r = '';
  outline(g).forEach((row, y) => row.forEach((ch, x) => { if (ch !== '.') r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[ch] || ch}"/>`; }));
  return raw(`<svg class="${cls}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`);
}
export const rankIcon = (i, cls = 'emb') => svgOf(ICONS[i % ICONS.length](), cls);

/* coin stack: 1 to 4 gold coins depending on the package position */
export function coinIcon(i, cls = 'gem') {
  const spots = [[[8, 8, 7]], [[5, 5.5, 5.5], [10, 10, 5.5]], [[4.5, 10.5, 5], [11, 10.5, 5], [8, 4.5, 5]], [[4.5, 4.5, 4.7], [11, 4.5, 4.7], [4.5, 11, 4.7], [11, 11, 4.7]]][Math.min(i, 3)];
  const g = blank();
  for (const [cx, cy, rad] of spots) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > rad) continue;
    g[y][x] = d > rad - 1.1 ? 'o' : (x + y < cx + cy - rad * .6 ? 'l' : 'y');
    if (rad > 6 && Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 3 && d < rad - 2) g[y][x] = 'o';
  }
  return svgOf(g, cls);
}

/* ---------- hero scene: a blocky night in the overworld, painted on a canvas ---------- */
export function paintScene(canvas) {
  const W = 320, H = 180, B = 6;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const mix = (a, b, t) => {
    const A = parseInt(a.slice(1), 16), C = parseInt(b.slice(1), 16);
    const ch = [16, 8, 0].map((s) => Math.round(((A >> s) & 255) * (1 - t) + ((C >> s) & 255) * t));
    return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const pick = (list) => list[Math.floor(rnd() * list.length)];

  // sky: stepped bands with a dithered seam
  const bands = 18, bayer = [[0, 2], [3, 1]];
  for (let y = 0; y < H; y++) {
    const t = Math.min(1, y / 140) * bands, k = Math.floor(t), frac = t - k;
    for (let x = 0; x < W; x++) {
      const step = k + (frac > (bayer[y & 1][x & 1] + 0.5) / 4 ? 1 : 0);
      px(x, y, mix('#070b13', '#2b4a68', Math.min(1, step / bands)));
    }
  }
  for (let i = 0; i < 150; i++) px(Math.floor(rnd() * W), Math.floor(rnd() * 100), rnd() > .85 ? '#eef3f8' : '#5f7189');
  [[96, 30], [214, 36], [300, 28], [150, 62]].forEach(([x, y]) => { px(x - 1, y, '#9fb2c8', 3, 1); px(x, y - 1, '#9fb2c8', 1, 3); px(x, y, '#ffffff'); });

  // square moon, as in the game
  px(160, 28, 'rgba(190,210,235,.07)', 34, 34); px(165, 33, 'rgba(190,210,235,.10)', 24, 24);
  px(169, 37, '#e9eef4', 16, 16); px(172, 40, '#cbd5e0', 4, 4); px(179, 45, '#cbd5e0', 3, 3); px(173, 48, '#d6dee7', 2, 2);

  // flat clouds
  const cloud = (x, y, w) => { px(x, y, 'rgba(160,185,215,.11)', w, 5); px(x + 8, y - 4, 'rgba(160,185,215,.11)', w - 20, 4); };
  cloud(20, 52, 54); cloud(112, 74, 40); cloud(262, 46, 46);

  // far mountains with snow, then a pine ridge
  const stair = (v, s) => Math.round(v / s) * s;
  for (let x = 0; x < W; x += 4) {
    const h = stair(112 - Math.abs(Math.sin(x / 41)) * 28 - Math.sin(x / 13) * 5, 4);
    px(x, h, '#1d344e', 4, H - h);
    if (h < 92) px(x, h, '#37557a', 4, 2);
  }
  for (let x = 0; x < W; x += 2) px(x, stair(124 + Math.sin(x / 29) * 7, 2), '#122638', 2, H);
  for (let x = 3; x < W; x += 7 + Math.floor(rnd() * 5)) {
    const base = 126 + Math.sin(x / 29) * 7, th = 8 + Math.floor(rnd() * 9);
    for (let i = 0; i < th; i += 2) { const w = 1 + Math.floor(i / 2.4); px(x - w, Math.round(base - th + i), '#0f2131', w * 2 + 1, 2); }
  }

  // blocky foreground
  const surface = (x) => (x < 96 ? 168 : x < 120 ? 156 : x < 144 ? 150 : x < 174 ? 144 : x < 198 ? 138 : x < 204 ? 132 : x < 300 ? 126 : 132);
  const block = (x, y, tones) => {
    px(x, y, tones[0], B, B);
    for (let i = 0; i < 6; i++) px(x + Math.floor(rnd() * B), y + Math.floor(rnd() * B), pick(tones));
    px(x, y + B - 1, 'rgba(0,0,0,.16)', B, 1); px(x + B - 1, y, 'rgba(0,0,0,.14)', 1, B);
  };
  for (let x = 0; x < W; x += B) {
    const top = surface(x);
    for (let y = top; y < H; y += B) {
      const depth = (y - top) / B;
      if (x < 96) block(x, y, ['#7d7050', '#8c7e59', '#6c6146']);
      else if (depth < 2) block(x, y, ['#5b432f', '#6a4f38', '#4c3827']);
      else {
        block(x, y, ['#363d45', '#404850', '#2d333a']);
        const ore = rnd();
        if (ore > .955) { const c = ore > .978 ? '#35c4bd' : '#d9ae3a'; px(x + 1, y + 1, c, 2, 2); px(x + 3, y + 3, c); }
      }
    }
    if (x >= 96) {
      px(x, top, '#57b862', B, 2); px(x, top + 2, '#3f9a4b', B, 1);
      for (let i = 0; i < B; i++) if (rnd() > .55) px(x + i, top + 3, '#3f9a4b', 1, 1 + Math.floor(rnd() * 2));
      if (rnd() > .6) px(x + Math.floor(rnd() * B), top - 2, '#57b862', 1, 2);
    }
  }
  // lake with ripples
  px(0, 156, 'rgba(30,80,128,.88)', 96, 12); px(0, 156, '#5b8fbf', 96, 1);
  for (let i = 0; i < 26; i++) px(Math.floor(rnd() * 88), 158 + Math.floor(rnd() * 9), 'rgba(160,205,240,.35)', 3 + Math.floor(rnd() * 6), 1);

  // oak trees
  const tree = (x, ground, h) => {
    px(x, ground - h, '#4a3524', 4, h); px(x, ground - h, '#3a291c', 1, h);
    const leaf = (lx, ly, w, hh) => {
      px(lx, ly, '#27603a', w, hh);
      for (let i = 0; i < (w * hh) / 5; i++) px(lx + Math.floor(rnd() * w), ly + Math.floor(rnd() * hh), pick(['#347a47', '#1d4c2e', '#3f9152']));
    };
    leaf(x - 8, ground - h - 8, 20, 10); leaf(x - 4, ground - h - 14, 12, 6);
  };
  tree(126, 150, 12); tree(186, 138, 16); tree(308, 132, 14);

  // castle
  const brick = (x, y, w, h) => {
    px(x, y, '#525d69', w, h);
    for (let row = 0; row < h; row += 4) {
      px(x, y + row + 3, '#404a55', w, 1);
      for (let c = (row / 4) % 2 ? 3 : 7; c < w; c += 8) px(x + c, y + row, '#404a55', 1, 3);
    }
    px(x, y, '#6a7684', w, 1); px(x + w - 3, y, 'rgba(0,0,0,.22)', 3, h);
  };
  const merlons = (x, y, w) => { for (let i = 0; i + 4 <= w; i += 7) brick(x + i, y - 5, 4, 5); };
  const roof = (x, y, w) => { for (let i = 0; i * 2 < w; i++) { px(x + i, y - 3 * (i + 1), '#8a403a', w - i * 2, 3); px(x + i, y - 3 * (i + 1), '#a8554a', w - i * 2, 1); } };
  const flag = (x, y) => { px(x, y - 12, '#8b97a3', 1, 12); px(x + 1, y - 12, '#62d26f', 9, 3); px(x + 1, y - 9, '#47a854', 6, 2); };
  const windowAt = (x, y) => {
    px(x - 2, y - 2, 'rgba(246,181,82,.16)', 8, 11);
    px(x - 1, y - 1, '#2a3038', 6, 9); px(x, y, '#f8bd58', 4, 7); px(x, y, '#ffe09a', 4, 2); px(x, y + 3, '#2a3038', 4, 1);
  };
  brick(222, 98, 66, 28); merlons(224, 98, 64);
  brick(240, 72, 30, 54); merlons(240, 72, 30);
  brick(210, 84, 18, 42); roof(208, 84, 22);
  brick(282, 90, 18, 36); roof(280, 90, 22);
  flag(219, 51); flag(255, 67); flag(291, 57);
  windowAt(217, 92); windowAt(217, 108); windowAt(289, 98); windowAt(246, 80); windowAt(260, 80); windowAt(253, 92);
  windowAt(231, 106); windowAt(274, 106);
  // gate with torches
  px(247, 110, '#161b21', 16, 16); px(249, 108, '#161b21', 12, 2); px(250, 112, '#3b2a1c', 10, 14); px(255, 112, '#1f1610', 1, 14);
  const torch = (x, ground) => {
    px(x - 5, ground - 16, 'rgba(246,181,82,.10)', 12, 14); px(x - 2, ground - 13, 'rgba(246,181,82,.18)', 6, 8);
    px(x, ground - 7, '#6a5238', 2, 7); px(x, ground - 10, '#f8bd58', 2, 3); px(x, ground - 10, '#ffe9ad', 1, 1);
  };
  torch(242, 126); torch(266, 126); torch(163, 144); torch(204, 126);

  // fireflies
  [[112, 142], [135, 128], [152, 134], [178, 124], [198, 118], [310, 108]].forEach(([x, y]) => px(x, y, '#d8f27a'));
}
