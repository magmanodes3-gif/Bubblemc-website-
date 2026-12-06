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

/* ---------- pixel emblems for ranks and coin packs ---------- */
const ART = {
  sword: ['........ll', '.......l##', '......l##d', '.....l##d.', '....l##d..', '.d.l##d...', '.dd##d....', '..dd#.....', '.d#dd.....', 'd##.......'],
  shield: ['.########.', '##llll####', '#l######d#', '#l######d#', '#l######d#', '#l######d#', '.#l####d#.', '..#l##d#..', '...####...', '....##....'],
  helm: ['...####...', '..#llll#..', '.#l#####d.', '.#######d.', '.#ddddddd.', '.#d.dd.dd.', '.#d.dd.dd.', '.#######d.', '..##..##..', '..##..##..'],
  gem: ['...####...', '..#llll#..', '.#l####d#.', '##########', '#l######d#', '.#l####d#.', '..#l##d#..', '...#ld#...', '....##....', '..........'],
  crown: ['..........', '#...##...#', '##..##..##', '###.##.###', '##########', '#l########', '##########', '#dddddddd#', '##########', '..........']
};
const ORDER = ['sword', 'shield', 'helm', 'gem', 'crown'];
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)))));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}
export function emblem(name, color, cls = 'emb') {
  const rows = ART[name] || ART.gem;
  const c = { '#': color, l: shade(color, .35), d: shade(color, -.35) };
  let r = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (c[ch]) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c[ch]}"/>`; }));
  return raw(`<svg class="${cls}" viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`);
}
export const emblemFor = (i) => ORDER[i % ORDER.length];

/* ---------- Minecraft-style item icons (16x16, original pixel art, fixed colours) ---------- */
const N = 16;
const blank = () => Array.from({ length: N }, () => Array(N).fill('.'));
const put = (g, x, y, ch) => { if (x >= 0 && x < N && y >= 0 && y < N) g[y][x] = ch; };
const rows = (list) => { const g = blank(); list.forEach(([y, off, s]) => [...s].forEach((ch, i) => put(g, off + i, y, ch))); return g; };
function outline(g) {
  const o = g.map((r) => [...r]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (g[y][x] !== '.') continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy]?.[x + dx] ?? '.') !== '.')) o[y][x] = 'k';
  }
  return o;
}
function sword(blade, bladeLight) {
  const g = blank();
  for (let i = 6; i <= 14; i++) { put(g, i, 15 - i, bladeLight); put(g, i - 1, 15 - i, blade); }
  put(g, 14, 1, bladeLight); // tip
  for (let j = -2; j <= 2; j++) put(g, 5 + j, 10 + j, 'y');
  for (let i = 2; i <= 4; i++) put(g, i, 15 - i, 'b');
  put(g, 1, 14, 'y');
  return g;
}
function shield(base, trim) {
  const g = blank();
  for (let y = 1; y <= 14; y++) {
    const hw = y <= 9 ? 6 : Math.max(0, 6 - (y - 9) * 1.3);
    for (let x = 0; x < N; x++) { const d = Math.abs(x - 7.5); if (d <= hw) put(g, x, y, d > hw - 1 || y === 1 ? trim : base); }
  }
  for (let y = 3; y <= 11; y++) { put(g, 7, y, 'y'); put(g, 8, y, 'y'); }
  for (let x = 5; x <= 10; x++) { put(g, x, 5, 'y'); put(g, x, 6, 'y'); }
  return g;
}
const helmet = (c, l, d) => rows([
  [2, 4, 'llcccccc'], [3, 3, 'lllccccccd'], [4, 2, 'llllcccccddd'], [5, 2, 'lcccccccccdd'], [6, 2, 'cccccccccccd'],
  [7, 2, 'cckkkkkkkkcd'], [8, 2, 'cckkkkkkkkcd'], [9, 2, 'ccc......ccd'], [10, 2, 'ccc......ccd'], [11, 2, 'cdd......ddd']
]).map((r) => r.map((ch) => ({ c, l, d }[ch] ?? ch)));
const gemstone = (c, l, d) => rows([
  [2, 5, 'llllcc'], [3, 3, 'lllllccccd'], [4, 2, 'llllcccccddd'], [5, 2, 'lllcccccccdd'], [6, 3, 'lcccccccdd'],
  [7, 4, 'ccccccdd'], [8, 5, 'ccccdd'], [9, 6, 'ccdd'], [10, 7, 'cd']
]).map((r) => r.map((ch) => ({ c, l, d }[ch] ?? ch)));
const crown = () => rows([
  [3, 2, 'y....yy....y'], [4, 2, 'yy..yyyy..yy'], [5, 2, 'yyyyyyyyyyyy'], [6, 2, 'ylyyyyyyyyyo'], [7, 2, 'yyyyyyyyyyyo'],
  [8, 2, 'yyyrryyrryyo'], [9, 2, 'oooooooooooo']
]);
const ICONS = [
  () => sword('s', 'w'), () => shield('i', 'q'), () => helmet('#37c6c0', '#9ff2ee', '#1b7f7a'),
  () => gemstone('#2fbf5f', '#8cf0a8', '#177a3a'), crown
];
const PAL = { k: '#1b1b22', y: '#f4c542', o: '#b8860b', l: '#fff3b0', b: '#7a4b22', r: '#e04a4a', s: '#aeb7c0', w: '#e6ebef', i: '#8d99a6', q: '#c9d2da' };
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
    const d = Math.hypot(x + .5 - cx - .5, y + .5 - cy - .5);
    if (d > rad) continue;
    g[y][x] = d > rad - 1.1 ? 'o' : (x + y < cx + cy - rad * .6 ? 'l' : 'y');
    if (rad > 6 && Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 3 && d < rad - 2) g[y][x] = 'o';
  }
  return svgOf(g, cls);
}

/* ---------- hero scene: a small pixel landscape painted on a canvas ---------- */
export function paintScene(canvas) {
  const W = 192, H = 108;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const mix = (a, b, t) => {
    const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
    const ch = [16, 8, 0].map((s) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t));
    return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  // sky: stepped bands with a dithered seam between bands
  const bands = 14, top = '#070b13', hor = '#22384f';
  const bayer = [[0, 2], [3, 1]];
  for (let y = 0; y < H * 0.78; y++) {
    const t = y / (H * 0.78) * bands;
    const k = Math.floor(t), frac = t - k;
    for (let x = 0; x < W; x++) {
      const step = k + (frac > (bayer[y & 1][x & 1] + 0.5) / 4 ? 1 : 0);
      px(x, y, mix(top, hor, Math.min(1, step / bands)));
    }
  }
  // stars
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H * 0.5);
    px(x, y, rnd() > .8 ? '#e9eef5' : '#6c7b8f');
  }
  // moon
  px(112, 10, '#e8edf2', 9, 9); px(114, 12, '#cfd7df', 3, 3); px(118, 15, '#cfd7df', 2, 2);
  // far ridge
  const ridge = (x) => 64 + Math.sin(x / 17) * 5 + Math.sin(x / 7.3) * 2;
  for (let x = 0; x < W; x++) px(x, Math.round(ridge(x)), '#16273a', 1, H);
  // near terrain: low on the left (where the headline sits), higher on the right
  const height = (x) => {
    const slope = 74 - Math.max(0, x - 70) * 0.2;
    return Math.round(slope + Math.sin(x / 11) * 2 + Math.sin(x / 4.1) * 1);
  };
  for (let x = 0; x < W; x++) {
    const h = height(x);
    px(x, h, '#4aa655');
    px(x, h + 1, '#3a8a46');
    px(x, h + 2, '#2f6f3a');
    for (let y = h + 3; y < h + 8; y++) px(x, y, (x + y) % 5 === 0 ? '#4d3a2a' : '#5a4331');
    for (let y = h + 8; y < H; y++) px(x, y, (x * 7 + y * 3) % 9 === 0 ? '#2b3036' : '#343a41');
  }
  // trees
  [14, 30, 52, 96, 111, 188].forEach((x) => {
    const h = height(x), th = 4 + (x % 3);
    px(x, h - th, '#4d3a2a', 1, th);
    px(x - 2, h - th - 3, '#2d6a3a', 5, 3);
    px(x - 1, h - th - 4, '#3a8a46', 3, 1);
  });
  // castle on the right hill
  const cx = 138, base = height(cx + 20);
  const wall = '#46505a', wallL = '#56626d', dark = '#323a42';
  px(cx, base - 18, wall, 40, 18); px(cx, base - 18, wallL, 40, 1);
  for (let i = 0; i < 40; i += 4) px(cx + i, base - 21, wall, 2, 3);
  px(cx + 6, base - 36, wall, 10, 18); px(cx + 26, base - 30, wall, 10, 12);
  for (let i = 0; i < 10; i += 4) { px(cx + 6 + i, base - 39, wall, 2, 3); px(cx + 26 + i, base - 33, wall, 2, 3); }
  px(cx + 17, base - 9, dark, 6, 9);
  [[9, -31], [9, -25], [29, -25]].forEach(([dx, dy]) => px(cx + dx, base + dy, '#f0b050', 2, 3));
  px(cx + 3, base - 12, '#f0b050', 2, 3); px(cx + 33, base - 12, '#f0b050', 2, 3);
  // flag
  px(cx + 10, base - 46, '#2a3138', 1, 7); px(cx + 11, base - 46, '#c9503e', 4, 3);
  // torches along the path
  [[104, 0], [120, 0]].forEach(([x]) => { const h = height(x); px(x, h - 4, '#6a5238', 1, 4); px(x, h - 6, '#f0b050', 1, 2); });
}

