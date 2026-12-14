// Stormhaven — canvas UI. Isometric sky-island tactics: big characterful units,
// painted terrain, cinematic skies, and a HUD that stays out of the picture.
import { HEROES, FOES, TERRAIN, CHAPTERS, BOONS, SKIES } from './data.js';
import * as E from './engine.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '7', 10);

// ---------- campaign save ----------
const saveKey = 'stormhaven-save-v1';
let save = { unlocked: 1, stars: {}, gold: 40, potions: 2, boons: [], deployed: HEROES.slice(0, 6).map(h => h.id), chapter: 0 };
try { const s = JSON.parse(localStorage.getItem(saveKey)); if (s && s.deployed) save = { ...save, ...s }; } catch (e) { /* fresh */ }
function persist() { try { localStorage.setItem(saveKey, JSON.stringify(save)); } catch (e) { /* private mode */ } }
function boonMods() {
  const m = { atk: 0, hp: 0, def: 0, move: 0, range: 0, shield: 0, cdFast: 0 };
  for (const b of save.boons) {
    if (b === 'whet') m.atk += 2; if (b === 'heart') m.hp += 6; if (b === 'boots') m.move += 1;
    if (b === 'aegis') m.def += 1; if (b === 'lens') m.range += 1; if (b === 'swift') m.cdFast += 1;
    if (b === 'ward') m.shield += 8;
  }
  return m;
}

// ---------- UI state ----------
let screen = 'cover';           // cover | battle | victory | defeat
let battle = null;
let selected = null;            // selected hero unit
let mode = 'move';              // move | ability index number | potion
let hover = null;               // {x,y}
let buttons = [];
let fx = [];                    // particles, slashes, rings
let floaters = [];              // damage numbers
let banner = null;              // {text, sub, t}
let helpOpen = false;
let busy = false;               // enemy phase animating
let undoMove = null;
let victoryInfo = null;
let muted = false;
let mouse = { x: 0, y: 0 };
const t0 = performance.now();
const now = () => SHOT ? 2.4 : (performance.now() - t0) / 1000;

// ---------- tiny synth ----------
let AC = null;
function beep(f, d = 0.08, type = 'triangle', g = 0.05) {
  if (muted || SHOT) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), gn = AC.createGain();
    o.type = type; o.frequency.value = f;
    gn.gain.setValueAtTime(g, AC.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d);
    o.connect(gn).connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
  } catch (e) { /* no audio */ }
}

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function ellipse(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
function poly(pts) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); }
function text(s, x, y, size, color, align = 'left', weight = 700, font = 'Georgia, "Times New Roman", serif') {
  ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function shadowText(s, x, y, size, color, align = 'center', weight = 800) {
  ctx.save(); ctx.shadowColor = 'rgba(10,8,30,.55)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  text(s, x, y, size, color, align, weight); ctx.restore();
}
function seeded(n) { const r = E.mulberry(n * 2654435761 >>> 0); return r; }
function lerp(a, b, t) { return a + (b - a) * t; }

// ---------- sky & scenery ----------
function drawSky(skyKey, t, opts = {}) {
  const sky = SKIES[skyKey] || SKIES.dawn;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, sky.top); g.addColorStop(0.55, sky.mid); g.addColorStop(1, sky.low);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun / moon glow
  const sx = opts.sunX ?? 1050, sy = opts.sunY ?? 130;
  const sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, 340);
  sg.addColorStop(0, sky.sun); sg.addColorStop(0.18, sky.sun + 'cc'); sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg; ctx.fillRect(sx - 360, sy - 360, 720, 720);
  circle(sx, sy, 46); ctx.fillStyle = sky.sun; ctx.fill();
  // stars for dark skies
  if (['void', 'aurora', 'dusk'].includes(skyKey)) {
    const r = seeded(99);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * 340; circle(x, y, r() * 1.6 + 0.4); ctx.fill(); }
  }
  if (skyKey === 'aurora') {
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) {
        const y = 90 + band * 46 + Math.sin(x / 190 + t * 0.4 + band) * 34;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${band === 1 ? '140,240,200' : '90,220,190'},${0.20 - band * 0.05})`;
      ctx.lineWidth = 34 - band * 8; ctx.stroke();
    }
  }
  // distant floating isles (parallax silhouettes)
  const r = seeded(skyKey.length * 17 + 5);
  for (let i = 0; i < 7; i++) {
    const ix = r() * W, iy = 90 + r() * 300, iw = 70 + r() * 150;
    const bob = Math.sin(t * 0.35 + i * 1.7) * 5;
    ctx.fillStyle = sky.far; ctx.globalAlpha = 0.16 + r() * 0.2;
    ellipse(ix, iy + bob, iw / 2, iw / 7); ctx.fill();
    poly([[ix - iw / 2.4, iy + bob + 4], [ix + iw / 2.4, iy + bob + 4], [ix, iy + bob + iw / 2.1]]); ctx.fill();
    // tiny pine silhouettes
    ctx.fillRect(ix - 2, iy + bob - iw / 6, 4, iw / 7);
    poly([[ix - iw / 11, iy + bob - iw / 14], [ix + iw / 11, iy + bob - iw / 14], [ix, iy + bob - iw / 4.4]]); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // drifting clouds
  for (let i = 0; i < 9; i++) {
    const cr = seeded(i * 31 + 7);
    const cx = ((cr() * (W + 420) + t * (7 + i * 2.2)) % (W + 420)) - 210;
    const cy = 40 + cr() * 560, cs = 0.6 + cr() * 1.5;
    ctx.fillStyle = sky.cloud; ctx.globalAlpha = 0.55;
    ellipse(cx, cy, 74 * cs, 21 * cs); ctx.fill();
    ellipse(cx - 44 * cs, cy + 7 * cs, 46 * cs, 15 * cs); ctx.fill();
    ellipse(cx + 48 * cs, cy + 6 * cs, 52 * cs, 16 * cs); ctx.fill();
    ellipse(cx + 4 * cs, cy - 13 * cs, 44 * cs, 17 * cs); ctx.fill(); ctx.globalAlpha = 1;
  }
  // birds
  ctx.strokeStyle = 'rgba(20,24,48,.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const bx = ((i * 230 + t * 26) % (W + 120)) - 60, by = 90 + i * 34 + Math.sin(t * 2 + i) * 6;
    const flap = Math.sin(t * 7 + i * 2) * 5;
    ctx.beginPath(); ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx, by + 4, bx + 1, by);
    ctx.quadraticCurveTo(bx + 3, by + 4, bx + 13, by - flap); ctx.stroke();
  }
}

function drawAirship(x, y, s, t, flip = 1) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 0.8) * 6); ctx.scale(s * flip, s);
  // balloon
  const bg = ctx.createLinearGradient(0, -120, 0, -20);
  bg.addColorStop(0, '#c8452c'); bg.addColorStop(0.5, '#e8875a'); bg.addColorStop(1, '#a63d2a');
  ellipse(0, -78, 118, 52); ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,190,.75)'; ctx.lineWidth = 7;
  for (const off of [-62, -21, 21, 62]) { ctx.beginPath(); ctx.moveTo(off, -126); ctx.quadraticCurveTo(off * 1.35, -78, off, -32); ctx.stroke(); }
  ctx.fillStyle = '#f4c95d'; ellipse(0, -78, 120, 10); ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
  // rigging
  ctx.strokeStyle = 'rgba(60,40,24,.8)'; ctx.lineWidth = 2.4;
  for (const off of [-88, -40, 40, 88]) { ctx.beginPath(); ctx.moveTo(off, -44); ctx.lineTo(off * 0.62, 6); ctx.stroke(); }
  // hull
  const hg = ctx.createLinearGradient(0, 0, 0, 52);
  hg.addColorStop(0, '#8a5a34'); hg.addColorStop(1, '#5e3c1f');
  poly([[-92, 2], [96, 2], [70, 40], [18, 54], [-46, 48], [-80, 30]]); ctx.fillStyle = hg; ctx.fill();
  ctx.fillStyle = '#f4c95d'; ctx.fillRect(-92, -2, 188, 7);
  // portholes + stern lantern
  ctx.fillStyle = '#ffe9a8';
  for (const off of [-58, -28, 2, 32]) { circle(off, 22, 6); ctx.fill(); }
  circle(-98, 8, 7); ctx.fillStyle = '#ffd166'; ctx.fill();
  const lg = ctx.createRadialGradient(-98, 8, 2, -98, 8, 42);
  lg.addColorStop(0, 'rgba(255,209,102,.8)'); lg.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = lg; ctx.fillRect(-142, -36, 88, 88);
  // mast + sail + flag
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(6, 2); ctx.lineTo(6, -34); ctx.stroke();
  poly([[8, -32], [58, -16], [8, -2]]); ctx.fillStyle = '#f7ead2'; ctx.fill();
  const wave = Math.sin(t * 6) * 4;
  poly([[6, -36], [44, -31 + wave], [6, -24]]); ctx.fillStyle = '#b03a2e'; ctx.fill();
  ctx.restore();
}

// ---------- isometric board ----------
const TW = 104, TH = 52, OX = 408, OY = 92;
const iso = (x, y) => ({ x: OX + (x - y) * TW / 2, y: OY + (x + y) * TH / 2 });
function tileDiamond(x, y, inset = 0) {
  const c = iso(x, y);
  return [[c.x, c.y - TH / 2 + inset], [c.x + TW / 2 - inset * 2, c.y], [c.x, c.y + TH / 2 - inset], [c.x - TW / 2 + inset * 2, c.y]];
}
const TILE_COLORS = {
  '.': ['#7fae4e', '#67913e'], 'T': ['#4e7d43', '#3c6534'], '^': ['#a89a7d', '#8a7c60'],
  'c': ['#eef4f8', '#cfdde8'], '*': ['#5e7a8a', '#47616f'], '#': ['#8d8578', '#6e665a'],
  '=': ['#b08355', '#8f683f'], 'v': ['#6e4a3a', '#54382c'], '+': ['#a8b86a', '#8a9a52'],
  '~': ['#241a44', '#170f30'],
};
function drawTile(s, x, y, t) {
  const code = E.tileAt(s, x, y);
  const c = iso(x, y);
  const [c1, c2] = TILE_COLORS[code];
  const g = ctx.createLinearGradient(c.x, c.y - TH / 2, c.x, c.y + TH / 2);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  poly(tileDiamond(x, y)); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,24,.28)'; ctx.lineWidth = 1.4; ctx.stroke();
  // seeded texture speckles
  const r = seeded(x * 73 + y * 149 + s.chapter * 31);
  ctx.fillStyle = 'rgba(255,255,255,.13)';
  for (let i = 0; i < 5; i++) { const px = c.x + (r() - 0.5) * 62, py = c.y + (r() - 0.5) * 26; ellipse(px, py, 5 + r() * 7, 2 + r() * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,.10)';
  for (let i = 0; i < 4; i++) { const px = c.x + (r() - 0.5) * 70, py = c.y + (r() - 0.5) * 30; ellipse(px, py, 4 + r() * 6, 2); ctx.fill(); }
  // terrain props
  if (code === 'T') {
    for (const [ox, oy, sc] of [[-20, 2, 0.8], [16, -4, 1], [2, 10, 0.62]]) drawPine(c.x + ox, c.y + oy, sc, t);
  } else if (code === '^') {
    poly([[c.x - 30, c.y + 8], [c.x - 6, c.y - 30], [c.x + 14, c.y + 8]]); ctx.fillStyle = '#7d6f55'; ctx.fill();
    poly([[c.x - 6, c.y - 30], [c.x + 14, c.y + 8], [c.x + 34, c.y + 10], [c.x + 16, c.y - 18]]); ctx.fillStyle = '#96876a'; ctx.fill();
    poly([[c.x - 13, c.y - 19], [c.x - 6, c.y - 30], [c.x + 2, c.y - 18], [c.x - 4, c.y - 13]]); ctx.fillStyle = '#f4f0e6'; ctx.fill();
  } else if (code === '*') {
    for (const [ox, hh, col] of [[-18, 34, '#8fe3d4'], [4, 48, '#b8a9e8'], [24, 28, '#8fd0e8']]) {
      poly([[c.x + ox - 9, c.y + 10], [c.x + ox, c.y + 10 - hh], [c.x + ox + 9, c.y + 10]]);
      ctx.fillStyle = col; ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1;
      poly([[c.x + ox, c.y + 10 - hh], [c.x + ox + 9, c.y + 10], [c.x + ox, c.y + 10]]);
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
    }
    const pulse = 0.25 + Math.sin(t * 3 + x) * 0.12;
    const cg = ctx.createRadialGradient(c.x, c.y - 16, 2, c.x, c.y - 16, 52);
    cg.addColorStop(0, `rgba(160,240,220,${pulse})`); cg.addColorStop(1, 'rgba(160,240,220,0)');
    ctx.fillStyle = cg; ctx.fillRect(c.x - 54, c.y - 70, 108, 108);
  } else if (code === '#') {
    ctx.fillStyle = '#7a7264'; ctx.fillRect(c.x - 26, c.y - 44, 16, 52); ctx.fillRect(c.x + 12, c.y - 34, 15, 42);
    ctx.fillStyle = '#948b7a'; ctx.fillRect(c.x - 29, c.y - 50, 22, 8); ctx.fillRect(c.x + 9, c.y - 40, 21, 8);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(c.x - 26, c.y - 22, 16, 3); ctx.fillRect(c.x + 12, c.y - 16, 15, 3);
    poly([[c.x - 34, c.y + 10], [c.x + 34, c.y + 10], [c.x + 18, c.y - 6], [c.x - 14, c.y - 8]]);
    ctx.fillStyle = '#6e665a'; ctx.fill();
  } else if (code === '=') {
    ctx.strokeStyle = 'rgba(70,45,22,.65)'; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(c.x + i * 17 - 13, c.y + i * 8.5 + 7); ctx.lineTo(c.x + i * 17 + 13, c.y + i * 8.5 - 7); ctx.stroke(); }
    ctx.fillStyle = '#6e4a28'; circle(c.x - 34, c.y - 4, 4); ctx.fill(); circle(c.x + 34, c.y + 4, 4); ctx.fill();
  } else if (code === 'v') {
    ellipse(c.x, c.y + 4, 30, 13); ctx.fillStyle = '#3a241c'; ctx.fill();
    ellipse(c.x, c.y + 3, 22, 9); ctx.fillStyle = '#e85a24'; ctx.fill();
    ellipse(c.x, c.y + 2, 12, 5); ctx.fillStyle = '#ffb347'; ctx.fill();
    for (let i = 0; i < 4; i++) {
      const ph = (t * 0.7 + i * 0.27 + x * 0.13) % 1;
      circle(c.x + Math.sin(i * 9 + t * 3) * 12, c.y - ph * 52, 3.4 - ph * 2);
      ctx.fillStyle = `rgba(255,${140 + ph * 80 | 0},60,${1 - ph})`; ctx.fill();
    }
  } else if (code === '+') {
    ctx.strokeStyle = '#5e4a28'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(c.x, c.y + 10); ctx.lineTo(c.x, c.y - 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(c.x - 14, c.y - 34); ctx.lineTo(c.x + 14, c.y - 34); ctx.stroke();
    for (const ox of [-14, 14]) {
      const flick = 0.75 + Math.sin(t * 9 + ox) * 0.2;
      const lg = ctx.createRadialGradient(c.x + ox, c.y - 24, 2, c.x + ox, c.y - 24, 34);
      lg.addColorStop(0, `rgba(255,214,120,${0.75 * flick})`); lg.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = lg; ctx.fillRect(c.x + ox - 36, c.y - 60, 72, 72);
      rr(c.x + ox - 6, c.y - 32, 12, 16, 3); ctx.fillStyle = '#ffd97a'; ctx.fill();
      ctx.strokeStyle = '#5e4a28'; ctx.lineWidth = 2; ctx.stroke();
    }
  } else if (code === 'c') {
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ellipse(c.x - 16, c.y, 30, 12); ctx.fill(); ellipse(c.x + 18, c.y + 3, 34, 13); ctx.fill();
    ellipse(c.x + 2, c.y - 9, 26, 12); ctx.fill();
  } else if (code === '~') {
    const sw = Math.sin(t * 2.4 + x * 1.3 + y) * 5;
    ellipse(c.x, c.y + 2, 32, 14); ctx.fillStyle = '#0d0822'; ctx.fill();
    ctx.strokeStyle = 'rgba(184,169,232,.8)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(c.x, c.y + 2, 24 + sw, 9 + sw * 0.3, 0, 0.4, Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(143,227,212,.55)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y + 2, 14 - sw * 0.5, 5.5, 0, Math.PI, Math.PI * 2.3); ctx.stroke();
  } else if (code === '.') {
    const r2 = seeded(x * 41 + y * 97);
    if (r2() > 0.45) { // flowers / grass tufts
      ctx.strokeStyle = 'rgba(40,80,30,.7)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const px = c.x + (r2() - 0.5) * 56, py = c.y + (r2() - 0.5) * 22;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 3, py - 9); ctx.moveTo(px, py); ctx.lineTo(px + 3, py - 10); ctx.stroke();
      }
      ctx.fillStyle = ['#ffd166', '#f2a7c3', '#ffffff'][x % 3];
      for (let i = 0; i < 3; i++) { circle(c.x + (r2() - 0.5) * 60, c.y + (r2() - 0.5) * 24, 2.6); ctx.fill(); }
    }
  }
}
function drawPine(x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#5e4028'; ctx.fillRect(-3, -6, 6, 14);
  const sway = Math.sin(t * 1.4 + x * 0.05) * 1.6;
  for (const [w, yy, col] of [[34, -4, '#2f5c38'], [27, -22, '#38704a'], [19, -39, '#44855a']]) {
    poly([[-w / 2, yy], [w / 2, yy], [sway, yy - 24]]); ctx.fillStyle = col; ctx.fill();
  }
  ctx.restore();
}
// Island underside: rock cone + waterfalls under the board's front edges.
function drawIslandBase(s, t) {
  const front = [];
  for (let x = 0; x < 10; x++) front.push([x, 6]);
  for (let y = 5; y >= 0; y--) front.push([9, y]);
  // rock skirt
  ctx.beginPath();
  const pts = front.map(([x, y]) => iso(x, y));
  ctx.moveTo(pts[0].x - TW / 2, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y + TH / 2);
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x + TW / 2, last.y);
  ctx.lineTo(640, 668); ctx.closePath();
  const g = ctx.createLinearGradient(0, 430, 0, 680);
  g.addColorStop(0, '#7a6248'); g.addColorStop(0.5, '#5c4834'); g.addColorStop(1, '#3a2c20');
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  // strata + hanging roots/crystals
  const r = seeded(4242);
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const yy = 500 + i * 24, spread = 330 - i * 42;
    ctx.beginPath(); ctx.moveTo(640 - spread, yy + r() * 8);
    ctx.quadraticCurveTo(640, yy + 16, 640 + spread, yy + r() * 8); ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const px = 360 + r() * 560, py = 500 + r() * 110;
    poly([[px - 5, py], [px + 5, py], [px, py + 20 + r() * 22]]);
    ctx.fillStyle = i % 3 ? 'rgba(143,227,212,.75)' : 'rgba(184,169,232,.8)'; ctx.fill();
  }
  ctx.restore();
  // waterfalls off both front corners
  for (const [wx, wy] of [[iso(0, 6).x - 30, iso(0, 6).y + 16], [iso(9, 0).x + 34, iso(9, 0).y + 14], [iso(5, 6).x + 8, iso(5, 6).y + 26]]) {
    const wg = ctx.createLinearGradient(0, wy, 0, wy + 210);
    wg.addColorStop(0, 'rgba(210,240,255,.85)'); wg.addColorStop(1, 'rgba(210,240,255,0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(wx - 9, wy); ctx.lineTo(wx + 9, wy);
    ctx.lineTo(wx + 15, wy + 210); ctx.lineTo(wx - 15, wy + 210); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const off = (t * 130 + i * 70) % 200;
      ctx.beginPath(); ctx.moveTo(wx - 5 + i * 5, wy + off); ctx.lineTo(wx - 5 + i * 5, wy + off + 26); ctx.stroke();
    }
  }
}

// ---------- character art ----------
// One painterly figure rig, dressed per class/foe-kind: capes, hats, weapons,
// wings, hoods. Units stand ~86px tall on a 104px tile — characters, not pawns.
function drawFigure(u, px, py, scale, t, pose = {}) {
  const s = scale * (u.big ? 1.28 : 1);
  const bob = Math.sin(t * 2.6 + (u.uid || 0) * 1.7) * 2.2;
  const lunge = pose.lunge || 0;
  const face = pose.face || (u.side === 'foe' ? -1 : 1);
  ctx.save();
  ctx.translate(px + lunge * face * 26, py + bob - (u.flying ? 14 + Math.sin(t * 3.4 + u.uid) * 5 : 0));
  ctx.scale(s * face, s);
  if (pose.flash) ctx.globalAlpha = 0.55;
  const coat = u.coat, trim = u.trim, cape = u.cape || coat, skin = u.skin || '#e8b08a';
  const kind = u.kind || 'hero';
  // cape (behind body, fluttering)
  if (kind === 'hero' || kind === 'boss' || kind === 'lancer' || kind === 'acolyte') {
    const fl = Math.sin(t * 5 + u.uid) * 5;
    poly([[-6, -62], [-30 - fl, -16], [-20, -2], [-2, -10]]);
    ctx.fillStyle = cape; ctx.fill();
    poly([[-6, -62], [-30 - fl, -16], [-24, -14], [-8, -34]]);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
  }
  // harpy / wraith wings
  if (kind === 'harpy' || kind === 'wraith') {
    const flap = Math.sin(t * 7 + u.uid * 2) * 9;
    for (const dir of [-1, 1]) {
      ctx.save(); ctx.scale(dir, 1);
      poly([[2, -56], [38, -78 - flap], [30, -52], [42, -46 - flap * 0.6], [16, -34], [2, -38]]);
      ctx.fillStyle = kind === 'harpy' ? '#9d4a78' : 'rgba(160,220,240,.75)'; ctx.fill();
      poly([[6, -52], [30, -66 - flap], [22, -46], [8, -40]]);
      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill();
      ctx.restore();
    }
  }
  // legs & boots (wraith = ghost tail, brood = many legs)
  if (kind === 'wraith') {
    poly([[-13, -34], [13, -34], [8, 2 + Math.sin(t * 6) * 3], [0, -8], [-8, 2 - Math.sin(t * 6) * 3]]);
    ctx.fillStyle = 'rgba(150,210,235,.8)'; ctx.fill();
  } else if (kind === 'brood') {
    ctx.strokeStyle = '#2c4429'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) for (const dir of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(dir * 10, -22 + i * 4);
      ctx.lineTo(dir * (26 + i * 3), -14 + i * 5); ctx.lineTo(dir * (30 + i * 4), 0); ctx.stroke();
    }
    ellipse(0, -26, 24, 19); ctx.fillStyle = coat; ctx.fill();
    ellipse(-4, -32, 13, 9); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill();
    ctx.fillStyle = trim;
    for (const [ox, oy] of [[-12, -22], [2, -16], [13, -26]]) { circle(ox, oy, 4.4); ctx.fill(); }
  } else {
    const stride = pose.moving ? Math.sin(t * 13) * 7 : 0;
    ctx.fillStyle = '#3a3230';
    rr(-13 + stride, -26, 10, 24, 4); ctx.fill();
    rr(4 - stride, -26, 10, 24, 4); ctx.fill();
    ctx.fillStyle = '#241d1a';
    rr(-15 + stride, -6, 14, 7, 3); ctx.fill();
    rr(3 - stride, -6, 14, 7, 3); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-13 + stride, -27, 10, 3.4); ctx.fillRect(4 - stride, -27, 10, 3.4);
  }
  // torso: coat with skirt, belt, chest trim
  const tw = kind === 'brute' ? 27 : kind === 'boss' ? 22 : 17;
  const torso = ctx.createLinearGradient(0, -66, 0, -18);
  torso.addColorStop(0, coat); torso.addColorStop(1, shade(coat, -34));
  poly([[-tw, -64], [tw, -64], [tw - 3, -20], [tw + 4, -8], [-tw - 4, -8], [-tw + 3, -20]]);
  ctx.fillStyle = torso; ctx.fill();
  poly([[0, -64], [tw, -64], [tw - 3, -20], [tw + 4, -8], [0, -8]]);
  ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fill();
  ctx.fillStyle = trim; ctx.fillRect(-tw + 2, -40, tw * 2 - 4, 5);           // belt
  ctx.fillStyle = '#2b2118'; rr(-5, -41.5, 10, 8, 2); ctx.fill();
  ctx.fillStyle = '#ffd166'; circle(0, -37.5, 2.6); ctx.fill();
  poly([[-7, -64], [7, -64], [0, -48]]); ctx.fillStyle = trim; ctx.fill();   // chest V
  if (kind === 'brute' || kind === 'boss') {                                  // pauldrons
    circle(-tw - 2, -62, 11); ctx.fillStyle = shade(coat, 26); ctx.fill();
    circle(tw + 2, -62, 11); ctx.fill();
    ctx.fillStyle = trim; circle(-tw - 2, -65, 4); ctx.fill(); circle(tw + 2, -65, 4); ctx.fill();
  }
  // arms
  const armSwing = pose.attack ? -0.9 : Math.sin(t * 2.6 + u.uid) * 0.08;
  ctx.strokeStyle = shade(coat, -16); ctx.lineWidth = kind === 'brute' ? 13 : 9.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-tw + 3, -58); ctx.lineTo(-tw - 7, -34); ctx.stroke();
  circle(-tw - 8, -31, 5.4); ctx.fillStyle = skin; ctx.fill();
  const hx = tw + 9 + Math.sin(armSwing) * 12, hy = -38 - (pose.attack ? 20 : 0);
  ctx.beginPath(); ctx.moveTo(tw - 3, -58); ctx.lineTo(hx, hy); ctx.stroke();
  circle(hx, hy, 5.4); ctx.fillStyle = skin; ctx.fill();
  // weapon in front hand
  drawWeapon(u, hx, hy, t, pose);
  if (u.weapon === 'shield') { // Marta's tower shield on the back arm
    rr(-tw - 17, -66, 21, 46, 9); ctx.fillStyle = '#aeb8c8'; ctx.fill();
    ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 3.4; ctx.stroke();
    poly([[-tw - 6.5, -58], [-tw - 1, -44], [-tw - 6.5, -30], [-tw - 12, -44]]);
    ctx.fillStyle = '#b03a2e'; ctx.fill();
  }
  // head
  const hyy = -76;
  circle(0, hyy, 14.5); ctx.fillStyle = skin; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ellipse(-5, hyy - 6, 6, 4); ctx.fill();
  // eyes (determined brows)
  ctx.fillStyle = '#241d1a';
  circle(5.5, hyy + 1, 2.1); ctx.fill(); circle(-4.5, hyy + 1, 2.1); ctx.fill();
  ctx.strokeStyle = '#241d1a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(2, hyy - 4.6); ctx.lineTo(9, hyy - 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, hyy - 3); ctx.lineTo(-1.5, hyy - 4.6); ctx.stroke();
  ctx.beginPath(); ctx.arc(1, hyy + 8, 4, 0.25, Math.PI - 0.7); ctx.stroke(); // grin
  ctx.fillStyle = 'rgba(240,130,110,.5)'; circle(10, hyy + 6, 3.6); ctx.fill(); circle(-9, hyy + 6, 3.6); ctx.fill();
  drawHeadgear(u, hyy, t);
  ctx.restore();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}
function drawHeadgear(u, hy, t) {
  const kind = u.kind || 'hero';
  if (kind === 'husk' || kind === 'acolyte') {           // hood + void mask
    poly([[-16, hy + 12], [-13, hy - 16], [0, hy - 23], [14, hy - 15], [16, hy + 12], [8, hy + 4], [-8, hy + 4]]);
    ctx.fillStyle = shade(u.coat, -14); ctx.fill();
    ellipse(0, hy + 1, 9.5, 11); ctx.fillStyle = '#e8e2f2'; ctx.fill();
    ctx.fillStyle = '#191926'; ellipse(-4, hy - 1, 2.6, 4); ctx.fill(); ellipse(4.5, hy - 1, 2.6, 4); ctx.fill();
    ctx.strokeStyle = '#191926'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-3, hy + 7); ctx.lineTo(3.5, hy + 7); ctx.stroke();
    if (kind === 'acolyte') { ctx.fillStyle = u.trim; circle(0, hy - 19, 3.6); ctx.fill(); }
    return;
  }
  if (kind === 'boss') {                                  // horned crown / admiral hat
    ctx.fillStyle = u.hair || '#222'; ellipse(0, hy - 8, 15, 9); ctx.fill();
    poly([[-14, hy - 8], [-12, hy - 24], [-5, hy - 13], [0, hy - 27], [5, hy - 13], [12, hy - 24], [14, hy - 8]]);
    ctx.fillStyle = '#f4c95d'; ctx.fill();
    ctx.fillStyle = '#b03a2e'; circle(0, hy - 13, 3.6); ctx.fill();
    ctx.strokeStyle = '#e8e2f2'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-13, hy - 10); ctx.quadraticCurveTo(-24, hy - 18, -22, hy - 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13, hy - 10); ctx.quadraticCurveTo(24, hy - 18, 22, hy - 30); ctx.stroke();
    return;
  }
  if (kind === 'brute') {
    ctx.fillStyle = '#2b2118'; ellipse(0, hy - 9, 14, 7); ctx.fill();
    ctx.strokeStyle = '#e8e2f2'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, hy - 6); ctx.quadraticCurveTo(-21, hy - 12, -19, hy - 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, hy - 6); ctx.quadraticCurveTo(21, hy - 12, 19, hy - 22); ctx.stroke();
    ctx.fillStyle = '#fff'; poly([[-6, hy + 9], [-3, hy + 15], [0, hy + 9]]); ctx.fill();
    poly([[3, hy + 9], [6, hy + 15], [8, hy + 9]]); ctx.fill();
    return;
  }
  if (kind === 'harpy') {
    ctx.fillStyle = '#3a1f33'; ellipse(0, hy - 7, 15, 10); ctx.fill();
    poly([[-13, hy - 6], [-19, hy + 16], [-7, hy + 8]]); ctx.fill();
    poly([[13, hy - 6], [19, hy + 16], [7, hy + 8]]); ctx.fill();
    ctx.fillStyle = u.trim;
    for (let i = -1; i <= 1; i++) { poly([[i * 8 - 3, hy - 14], [i * 8 + 3, hy - 14], [i * 8, hy - 27]]); ctx.fill(); }
    return;
  }
  if (kind === 'lancer') {
    ellipse(0, hy - 6, 15.5, 11); ctx.fillStyle = '#98a6c2'; ctx.fill();
    ctx.fillStyle = '#6e7d9e'; ctx.fillRect(-15.5, hy - 8, 31, 4);
    const wave = Math.sin(t * 6) * 3;
    poly([[0, hy - 17], [26, hy - 12 + wave], [2, hy - 6]]); ctx.fillStyle = '#b03a2e'; ctx.fill();
    return;
  }
  if (kind === 'cannon' || kind === 'sapper') {
    ctx.fillStyle = kind === 'cannon' ? '#4a3826' : '#5c2418';
    ellipse(0, hy - 9, 15, 8); ctx.fill(); ctx.fillRect(-16, hy - 11, 32, 4.6);
    circle(0, hy - 16, 5); ctx.fillStyle = u.trim; ctx.fill();
    return;
  }
  if (kind === 'wraith') {
    ctx.fillStyle = 'rgba(220,245,255,.9)'; ellipse(0, hy - 8, 15, 9); ctx.fill();
    poly([[-14, hy - 6], [-18, hy + 18], [-6, hy + 8]]); ctx.fill();
    poly([[14, hy - 6], [18, hy + 18], [6, hy + 8]]); ctx.fill();
    return;
  }
  // heroes: hair by id
  const hair = u.hair;
  ctx.fillStyle = hair;
  ellipse(0, hy - 8, 15, 9.5); ctx.fill();
  if (u.id === 'wren' || u.id === 'odessa' || u.id === 'marta') {   // long hair
    poly([[-14, hy - 8], [-18, hy + 26], [-6, hy + 16], [-7, hy - 2]]); ctx.fill();
    poly([[14, hy - 8], [17, hy + 22], [7, hy + 14], [7, hy - 2]]); ctx.fill();
  }
  if (u.id === 'sable') { poly([[-13, hy - 10], [-4, hy - 26], [2, hy - 12]]); ctx.fill();
    poly([[2, hy - 12], [10, hy - 25], [14, hy - 9]]); ctx.fill(); }
  if (u.id === 'kael') { ctx.fillStyle = '#f4c95d'; ctx.fillRect(-15, hy - 11, 30, 4.4); circle(0, hy - 9, 3.4); ctx.fill(); }
  if (u.id === 'ilya') { poly([[-12, hy - 12], [0, hy - 30], [12, hy - 12]]); ctx.fillStyle = '#4a6fa5'; ctx.fill();
    ctx.fillStyle = '#dbeafe'; circle(0, hy - 30, 4.4); ctx.fill(); }
  if (u.id === 'bram') { ctx.fillStyle = '#8a5a2b'; ellipse(0, hy - 10, 15.5, 7); ctx.fill();
    ctx.fillStyle = '#ffd166'; circle(-8, hy - 13, 4.6); ctx.fill(); circle(8, hy - 13, 4.6); ctx.fill();
    ctx.strokeStyle = '#5e3c1a'; ctx.lineWidth = 2.4;
    circle(-8, hy - 13, 4.6); ctx.stroke(); circle(8, hy - 13, 4.6); ctx.stroke();
    ctx.fillStyle = hair; ellipse(0, hy + 11, 10, 7); ctx.fill(); }   // beard
  if (u.id === 'fen') { poly([[-13, hy - 10], [-8, hy - 24], [-2, hy - 12]]); ctx.fill();
    poly([[13, hy - 10], [8, hy - 24], [2, hy - 12]]); ctx.fill(); }   // wolf-ear hood
}
function drawWeapon(u, hx, hy, t, pose) {
  const w = u.weapon;
  ctx.save(); ctx.translate(hx, hy);
  if (pose.attack) ctx.rotate(-0.7);
  ctx.lineCap = 'round';
  if (w === 'sabre' || u.kind === 'boss' || u.kind === 'lancer') {
    const len = u.kind === 'boss' ? 58 : u.kind === 'lancer' ? 66 : 46;
    ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -8); ctx.stroke();
    ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, -8); ctx.stroke();
    const bg = ctx.createLinearGradient(0, -8, 0, -8 - len);
    bg.addColorStop(0, '#c9d6e8'); bg.addColorStop(1, '#f4f8ff');
    poly([[-3.4, -8], [3.4, -8], [1.6, -8 - len], [-1.6, -8 - len]]);
    ctx.fillStyle = bg; ctx.fill();
    if (u.kind === 'lancer') { poly([[-6, -8 - len + 14], [6, -8 - len + 14], [0, -8 - len - 4]]); ctx.fillStyle = '#e8eef7'; ctx.fill(); }
  } else if (w === 'bow') {
    ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.arc(4, -16, 30, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.8;
    const p1x = 4 + Math.cos(-1.25) * 30, p1y = -16 + Math.sin(-1.25) * 30;
    const p2x = 4 + Math.cos(1.25) * 30, p2y = -16 + Math.sin(1.25) * 30;
    ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(pose.attack ? -8 : 0, -16); ctx.lineTo(p2x, p2y); ctx.stroke();
    if (pose.attack) { ctx.strokeStyle = '#e8dcc2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-8, -16); ctx.lineTo(34, -16); ctx.stroke();
      poly([[34, -20], [44, -16], [34, -12]]); ctx.fillStyle = '#f4f8ff'; ctx.fill(); }
  } else if (w === 'staff' || u.kind === 'acolyte') {
    ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(3, -52); ctx.stroke();
    const pulse = 1 + Math.sin(t * 4 + u.uid) * 0.14;
    const og = ctx.createRadialGradient(4, -58, 2, 4, -58, 26 * pulse);
    og.addColorStop(0, 'rgba(190,250,255,.95)'); og.addColorStop(0.4, u.trim); og.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = og; circle(4, -58, 26 * pulse); ctx.fill();
    circle(4, -58, 8.5); ctx.fillStyle = u.trim; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; circle(1, -61, 3); ctx.fill();
  } else if (w === 'orb') {
    const bob = Math.sin(t * 3.2) * 4;
    const og = ctx.createRadialGradient(6, -34 + bob, 2, 6, -34 + bob, 30);
    og.addColorStop(0, 'rgba(230,245,255,.95)'); og.addColorStop(0.45, '#7ec8e8'); og.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = og; circle(6, -34 + bob, 30); ctx.fill();
    circle(6, -34 + bob, 10); ctx.fillStyle = '#a8dcf2'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(6, -34 + bob, 16, 6, -0.5 + t * 1.6, 0, Math.PI * 2); ctx.stroke();
  } else if (w === 'daggers') {
    for (const [ox, rot] of [[0, 0], [-30, 0.5]]) {
      ctx.save(); ctx.translate(ox, ox ? 6 : 0); ctx.rotate(rot);
      ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -5); ctx.stroke();
      poly([[-3, -5], [3, -5], [0, -30]]); ctx.fillStyle = '#dfe9f7'; ctx.fill();
      ctx.restore();
    }
  } else if (w === 'wrench') {
    ctx.strokeStyle = '#8d99ae'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(4, -26); ctx.stroke();
    ctx.strokeStyle = '#aeb8c8'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(5, -32, 9, 0.7, Math.PI * 1.85); ctx.stroke();
  } else if (w === 'spear') {
    ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(-4, 22); ctx.lineTo(10, -56); ctx.stroke();
    poly([[4, -50], [16, -52], [12, -72]]); ctx.fillStyle = '#e8eef7'; ctx.fill();
    poly([[10, -56], [26, -48], [11, -44]]); ctx.fillStyle = '#5b7f3c'; ctx.fill();
  } else if (w === 'shield') {
    ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -6); ctx.stroke();
    poly([[-3.4, -6], [3.4, -6], [1.6, -38], [-1.6, -38]]); ctx.fillStyle = '#e8eef7'; ctx.fill();
  } else if (u.kind === 'cannon') {
    ctx.save(); ctx.translate(-4, -14); ctx.rotate(-0.32);
    rr(-8, -11, 52, 22, 8); ctx.fillStyle = '#3a3f4a'; ctx.fill();
    rr(30, -13, 14, 26, 5); ctx.fillStyle = '#565e6e'; ctx.fill();
    circle(44, 0, 8); ctx.fillStyle = '#14161c'; ctx.fill();
    ctx.fillStyle = '#f4c95d'; ctx.fillRect(2, -11, 5, 22);
    ctx.restore();
  } else if (u.kind === 'sapper') {
    circle(4, -20, 13); ctx.fillStyle = '#2b2b33'; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.4)'; ellipse(0, -25, 5, 3.4); ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(8, -31); ctx.quadraticCurveTo(16, -40, 13, -46); ctx.stroke();
    const sp = 1 + Math.sin(t * 16) * 0.4;
    circle(13, -47, 4 * sp); ctx.fillStyle = '#ffb347'; ctx.fill();
  } else if (u.kind === 'brute') {
    ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(6, -30); ctx.stroke();
    poly([[0, -52], [30, -44], [26, -18], [4, -24]]); ctx.fillStyle = '#8d99ae'; ctx.fill();
    poly([[0, -52], [30, -44], [28, -34], [2, -38]]); ctx.fillStyle = '#c9d6e8'; ctx.fill();
  } else if (u.kind === 'husk' || u.kind === 'wraith' || u.kind === 'harpy') {
    ctx.strokeStyle = u.kind === 'wraith' ? 'rgba(220,245,255,.9)' : '#c9c2d8'; ctx.lineWidth = 3.6;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * 5, 0); ctx.quadraticCurveTo(i * 8 + 6, -12, i * 6 + 12, -20); ctx.stroke();
    }
  }
  ctx.restore();
}
// Giant sky leviathan: serpent body arcing over its tile, fins, glowing lure.
function drawLeviathan(u, px, py, t, pose = {}) {
  ctx.save(); ctx.translate(px, py);
  const sway = Math.sin(t * 1.8) * 7;
  ellipse(0, 4, 62, 16); ctx.fillStyle = 'rgba(10,20,30,.35)'; ctx.fill();
  // tail coils
  for (let i = 0; i < 3; i++) {
    ellipse(-38 + i * 30, -6 - i * 4, 30 - i * 4, 15 - i * 2);
    ctx.fillStyle = i % 2 ? '#27657c' : '#1f4a5c'; ctx.fill();
  }
  // arched neck
  ctx.strokeStyle = '#1f4a5c'; ctx.lineWidth = 44; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(18, -14);
  ctx.quadraticCurveTo(66 + sway, -86, 30 + sway, -142); ctx.stroke();
  ctx.strokeStyle = '#2e7d96'; ctx.lineWidth = 30;
  ctx.beginPath(); ctx.moveTo(16, -16);
  ctx.quadraticCurveTo(60 + sway, -84, 27 + sway, -138); ctx.stroke();
  // belly plates
  ctx.strokeStyle = 'rgba(190,240,230,.65)'; ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    const tt = i / 5, bx = lerp(24, 34 + sway, tt) + Math.sin(tt * 2.6) * 26, by = lerp(-34, -128, tt);
    ctx.beginPath(); ctx.moveTo(bx - 13, by); ctx.quadraticCurveTo(bx, by + 7, bx + 13, by); ctx.stroke();
  }
  // dorsal fins
  ctx.fillStyle = 'rgba(143,227,212,.8)';
  for (let i = 0; i < 4; i++) {
    const tt = i / 4, bx = lerp(2, 14 + sway, tt) + Math.sin(tt * 2.6) * 30, by = lerp(-40, -130, tt);
    poly([[bx, by], [bx - 30, by - 16], [bx - 4, by - 26]]); ctx.fill();
  }
  // head
  const hx = 28 + sway, hy = -150;
  ellipse(hx, hy, 34, 24); ctx.fillStyle = '#27657c'; ctx.fill();
  ellipse(hx + 16, hy + 10, 24, 13); ctx.fillStyle = '#2e7d96'; ctx.fill();   // jaw
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) { poly([[hx + 2 + i * 9, hy + 12], [hx + 6 + i * 9, hy + 12], [hx + 4 + i * 9, hy + 22]]); ctx.fill(); }
  circle(hx + 8, hy - 8, 7); ctx.fillStyle = '#ffd166'; ctx.fill();
  circle(hx + 9, hy - 8, 3.2); ctx.fillStyle = '#14161c'; ctx.fill();
  ctx.strokeStyle = '#12303e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(hx - 2, hy - 18); ctx.lineTo(hx + 17, hy - 13); ctx.stroke();
  // horns + lure
  ctx.strokeStyle = '#e8e2f2'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(hx - 18, hy - 16); ctx.quadraticCurveTo(hx - 40, hy - 34, hx - 34, hy - 54); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx - 4, hy - 22); ctx.quadraticCurveTo(hx - 16, hy - 44, hx - 6, hy - 60); ctx.stroke();
  const lx = hx + 34, ly = hy - 44 + Math.sin(t * 2.6) * 6;
  ctx.strokeStyle = 'rgba(230,250,255,.8)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(hx + 12, hy - 20); ctx.quadraticCurveTo(hx + 40, hy - 52, lx, ly); ctx.stroke();
  const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 40);
  lg.addColorStop(0, 'rgba(190,255,240,.95)'); lg.addColorStop(1, 'rgba(190,255,240,0)');
  ctx.fillStyle = lg; circle(lx, ly, 40); ctx.fill();
  circle(lx, ly, 7); ctx.fillStyle = '#c8fff2'; ctx.fill();
  ctx.restore();
}
function drawWolf(u, px, py, t) {
  ctx.save(); ctx.translate(px, py + Math.sin(t * 3 + u.uid) * 1.6);
  const wag = Math.sin(t * 8) * 6;
  ctx.strokeStyle = '#5c6878'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-22, -26); ctx.quadraticCurveTo(-38, -34, -40, -46 + wag); ctx.stroke();
  ctx.fillStyle = '#4a5464';
  for (const ox of [-16, 14]) { rr(ox - 4, -20, 8, 20, 3); ctx.fill(); }
  ellipse(0, -28, 27, 15); ctx.fillStyle = '#7a8699'; ctx.fill();
  ellipse(-2, -34, 18, 9); ctx.fillStyle = '#98a6ba'; ctx.fill();
  circle(26, -40, 13); ctx.fillStyle = '#7a8699'; ctx.fill();
  poly([[34, -36], [48, -31], [34, -27]]); ctx.fillStyle = '#98a6ba'; ctx.fill();
  circle(47, -31, 3.4); ctx.fillStyle = '#241d1a'; ctx.fill();
  poly([[18, -50], [22, -63], [27, -50]]); ctx.fillStyle = '#5c6878'; ctx.fill();
  poly([[28, -51], [34, -62], [37, -49]]); ctx.fill();
  circle(30, -42, 2.6); ctx.fillStyle = '#241d1a'; ctx.fill();
  ctx.fillStyle = '#b03a2e'; ctx.fillRect(16, -34, 12, 5);
  ctx.fillStyle = '#ffd166'; circle(22, -27, 3.4); ctx.fill();
  ctx.restore();
}
function drawTurret(u, px, py, t) {
  ctx.save(); ctx.translate(px, py);
  ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const dir of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(dir * 18, 0); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, 0); ctx.stroke();
  rr(-20, -52, 40, 32, 8); ctx.fillStyle = '#8a5a2b'; ctx.fill();
  ctx.strokeStyle = '#5e3c1a'; ctx.lineWidth = 3; ctx.stroke();
  rr(12, -46, 30, 11, 5); ctx.fillStyle = '#3a3f4a'; ctx.fill();
  circle(42, -40.5, 5); ctx.fillStyle = '#14161c'; ctx.fill();
  const pulse = 0.6 + Math.sin(t * 5) * 0.4;
  circle(-6, -40, 7); ctx.fillStyle = `rgba(255,209,102,${pulse})`; ctx.fill();
  circle(-6, -40, 3.4); ctx.fillStyle = '#fff3d0'; ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.fillRect(-20, -26, 40, 4);
  ctx.restore();
}

// ---------- fx ----------
function spawnFx(events) {
  for (const ev of events || []) {
    const u = ev.unit;
    if (ev.type === 'damage' && u) {
      floaters.push({ x: u.x, y: u.y, text: '-' + ev.amount, color: u.side === 'hero' ? '#ff8a7a' : '#ffe27a', t: 0, big: ev.crit });
      burst(u.x, u.y, u.side === 'hero' ? '#ff9a8a' : '#ffd166', ev.crit ? 16 : 9);
      if (ev.crit) floaters.push({ x: u.x, y: u.y - 0.4, text: 'CRIT!', color: '#ffb347', t: 0, big: true });
    }
    if (ev.type === 'miss' && u) floaters.push({ x: u.x, y: u.y, text: 'MISS', color: '#dbeafe', t: 0 });
    if (ev.type === 'heal' && u) { floaters.push({ x: u.x, y: u.y, text: '+' + ev.amount, color: '#9fe8a8', t: 0 }); burst(u.x, u.y, '#9fe8a8', 10, -1); }
    if (ev.type === 'ward' && u) { floaters.push({ x: u.x, y: u.y, text: '⛨ +' + ev.amount, color: '#a8dcf2', t: 0 }); ring(u.x, u.y, '#a8dcf2'); }
    if (ev.type === 'buff' && u) floaters.push({ x: u.x, y: u.y, text: 'ATK +' + ev.amount, color: '#ffd166', t: 0 });
    if (ev.type === 'attack' || ev.type === 'counter') {
      const a = ev.unit, b = ev.target;
      if (a && b) { a.lungeT = 0.32; a.lungeDir = Math.sign(b.x - a.x) || (a.side === 'hero' ? 1 : -1);
        fx.push({ kind: 'slash', x: b.x, y: b.y, t: 0, ttl: 0.34, dir: a.side === 'hero' ? 1 : -1 }); }
      beep(220, 0.07, 'sawtooth', 0.03);
    }
    if (ev.type === 'ability') {
      fx.push({ kind: 'ring', x: ev.x, y: ev.y, t: 0, ttl: 0.55, color: '#c9a7eb' });
      burst(ev.x, ev.y, '#c9a7eb', 14);
      if (ev.unit) ev.unit.lungeT = 0.32;
      beep(520, 0.12, 'triangle', 0.05);
    }
    if (ev.type === 'fall' && u) { burst(u.x, u.y, '#e8e2f2', 20); ring(u.x, u.y, '#ffffff'); beep(140, 0.25, 'triangle', 0.06); }
    if (ev.type === 'summon' && u) { ring(u.x, u.y, '#9fe8a8'); burst(u.x, u.y, '#9fe8a8', 14, -1); }
    if (ev.type === 'slam') { fx.push({ kind: 'slam', x: ev.x, y: ev.y, t: 0, ttl: 0.6 }); shake = 14; beep(70, 0.4, 'sine', 0.12); }
    if (ev.type === 'telegraph') banner = { text: '⚠ ' + ev.unit.name + ' rears back!', sub: 'Leave the red tiles before its next turn', t: 0 };
    if (ev.type === 'move' && u && ev.path) u.pathQ = ev.path.slice(1);
    if (ev.type === 'blink' && u) { ring(u.x, u.y, '#c9a7eb'); burst(u.x, u.y, '#c9a7eb', 12); }
  }
}
let shake = 0;
function burst(gx, gy, color, n, up = 0) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 90;
    fx.push({ kind: 'p', gx, gy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 60 + up * 40, t: 0, ttl: 0.55 + Math.random() * 0.4, color, r: 2 + Math.random() * 3.4 });
  }
}
function ring(gx, gy, color) { fx.push({ kind: 'ring', x: gx, y: gy, t: 0, ttl: 0.55, color }); }
function updateFx(dt) {
  for (const f of fx) f.t += dt;
  fx = fx.filter(f => f.t < f.ttl);
  for (const f of floaters) f.t += dt;
  floaters = floaters.filter(f => f.t < 1.25);
  if (banner) { banner.t += dt; if (banner.t > 2.6) banner = null; }
  shake = Math.max(0, shake - dt * 34);
}
function drawFx() {
  for (const f of fx) {
    const p = f.t / f.ttl;
    if (f.kind === 'p') {
      const c = iso(f.gx, f.gy);
      circle(c.x + f.vx * f.t, c.y - 40 + f.vy * f.t + 130 * f.t * f.t, f.r * (1 - p * 0.6));
      ctx.fillStyle = f.color; ctx.globalAlpha = 1 - p; ctx.fill(); ctx.globalAlpha = 1;
    } else if (f.kind === 'ring') {
      const c = iso(f.x, f.y);
      ellipse(c.x, c.y, 14 + p * 52, 7 + p * 26);
      ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - p; ctx.lineWidth = 4 - p * 2.6; ctx.stroke(); ctx.globalAlpha = 1;
    } else if (f.kind === 'slash') {
      const c = iso(f.x, f.y);
      ctx.save(); ctx.translate(c.x, c.y - 46); ctx.scale(f.dir, 1); ctx.rotate(-0.7 + p * 1.5);
      const g = ctx.createLinearGradient(0, -58, 0, 58);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,246,220,${0.95 * (1 - p)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      poly([[-4, -62], [13, 0], [-4, 62], [3, 0]]); ctx.fillStyle = g; ctx.fill();
      ctx.restore();
    } else if (f.kind === 'slam') {
      const c = iso(f.x, f.y);
      ellipse(c.x, c.y, 30 + p * 120, 15 + p * 58);
      ctx.strokeStyle = `rgba(255,120,80,${1 - p})`; ctx.lineWidth = 9 - p * 6; ctx.stroke();
      ellipse(c.x, c.y, 20 + p * 70, 10 + p * 34);
      ctx.fillStyle = `rgba(255,170,90,${0.35 * (1 - p)})`; ctx.fill();
    }
  }
  for (const f of floaters) {
    const c = iso(f.x, f.y);
    const rise = SHOT ? 26 : f.t * 52;
    ctx.save();
    ctx.globalAlpha = SHOT ? 1 : Math.min(1, 1.6 - f.t * 1.3);
    ctx.font = `900 ${f.big ? 34 : 25}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,14,40,.85)';
    const yy = c.y - 108 - rise;
    ctx.strokeText(f.text, c.x, yy); ctx.fillStyle = f.color; ctx.fillText(f.text, c.x, yy);
    ctx.restore();
  }
}

// ---------- battle setup ----------
function startBattle(chIdx) {
  battle = E.createBattle(chIdx, save.deployed, boonMods(), SEED + chIdx);
  for (const u of battle.units) { u.px = u.x; u.py = u.y; u.pathQ = []; u.lungeT = 0; }
  selected = E.alive(battle, 'hero')[0] || null;
  mode = 'move'; hover = null; undoMove = null; busy = false;
  screen = 'battle';
  const obj = { rout: 'Rout every foe', boss: 'Slay the boss', reach: 'Reach the golden lantern', survive: `Survive ${battle.ch.turns} turns` }[battle.ch.objective];
  banner = { text: battle.ch.title, sub: obj, t: 0 };
}
function heroDone(u) { return u.acted; }
function afterHeroAction() {
  if (!battle || battle.over) { maybeEndBattle(); return; }
  const heroes = E.alive(battle, 'hero');
  if (heroes.every(h => h.acted)) { endTurn(); return; }
  const next = heroes.find(h => !h.acted);
  if (next) selected = next;
  mode = 'move';
}
function maybeEndBattle() {
  if (!battle || !battle.over) return false;
  if (battle.over === 'victory') {
    const ch = battle.ch;
    const stars = 1 + (battle.falls === 0 ? 1 : 0) + (battle.turn <= ch.par ? 1 : 0);
    let gold = ch.gold + battle.kills * 6;
    if (save.boons.includes('luck')) gold = Math.round(gold * 1.5);
    save.gold += gold;
    save.stars[battle.chapter] = Math.max(save.stars[battle.chapter] || 0, stars);
    save.unlocked = Math.max(save.unlocked, Math.min(CHAPTERS.length, battle.chapter + 2));
    const r = E.mulberry(SEED * 31 + battle.chapter * 7 + save.boons.length);
    const pool = BOONS.filter(b => !save.boons.includes(b.id) || b.id === 'tonic');
    const choices = [];
    while (choices.length < Math.min(3, pool.length)) {
      const b = pool[Math.floor(r() * pool.length)];
      if (!choices.includes(b)) choices.push(b);
    }
    victoryInfo = { stars, gold, choices, chapter: battle.chapter, turns: battle.turn, falls: battle.falls, kills: battle.kills };
    persist();
    setTimeout(() => { screen = 'victory'; beep(660, 0.3, 'triangle', 0.07); setTimeout(() => beep(880, 0.4, 'triangle', 0.07), 160); }, SHOT ? 0 : 900);
  } else {
    setTimeout(() => { screen = 'defeat'; }, SHOT ? 0 : 900);
  }
  return true;
}
const sleep = ms => new Promise(r => setTimeout(r, SHOT ? 0 : ms));
let fastMode = false;
async function endTurn() {
  if (!battle || busy || battle.over) return;
  busy = true; selected = null; mode = 'move';
  banner = { text: 'VOID PHASE', sub: 'The Armada moves…', t: 0 };
  beep(180, 0.18, 'triangle', 0.05);
  await sleep(650);
  battle.phase = 'foe';
  const foes = E.alive(battle, 'foe').sort((a, b) => b.speed - a.speed);
  for (const f of foes) {
    if (battle.over) break;
    if (f.hp <= 0) continue;
    const ev = E.foeTurn(battle, f);
    spawnFx(ev);
    E.checkEnd(battle);
    await sleep(fastMode ? 150 : 460);
  }
  spawnFx(E.finishTurn(battle));
  busy = false;
  if (maybeEndBattle()) return;
  selected = E.alive(battle, 'hero').find(h => !h.acted) || null;
  banner = { text: 'TURN ' + battle.turn, sub: 'Your move, Captain', t: 0 };
  beep(440, 0.12, 'triangle', 0.05);
}

// ---------- shared UI ----------
function btn(x, y, w, h, label, action, opts = {}) {
  const hot = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  const dis = opts.disabled;
  rr(x, y, w, h, opts.r ?? 12);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (dis) { g.addColorStop(0, '#4a4a58'); g.addColorStop(1, '#36363f'); }
  else if (opts.primary) { g.addColorStop(0, hot ? '#e85a3a' : '#c8452c'); g.addColorStop(1, '#93301f'); }
  else if (opts.gold) { g.addColorStop(0, hot ? '#ffd97a' : '#f4c95d'); g.addColorStop(1, '#d9a441'); }
  else { g.addColorStop(0, hot ? 'rgba(52,48,92,.95)' : 'rgba(34,32,64,.92)'); g.addColorStop(1, 'rgba(22,20,46,.95)'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = opts.gold ? '#8a6420' : 'rgba(244,201,93,.65)'; ctx.lineWidth = 2; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size ?? 19, dis ? '#9a9aa8' : opts.gold ? '#4a3410' : '#f7ead2', 'center', 800);
  if (!dis) buttons.push({ x, y, w, h, action });
  return hot;
}
function portrait(u, cx, cy, r, opts = {}) {
  ctx.save();
  circle(cx, cy, r); ctx.clip();
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  g.addColorStop(0, shade(u.coat.startsWith('#') ? u.coat : '#555', 42));
  g.addColorStop(1, shade(u.coat.startsWith('#') ? u.coat : '#555', -30));
  ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const fig = { ...u, uid: u.uid || 3, side: u.side || 'hero', kind: u.kind || 'hero' };
  drawFigure(fig, cx, cy + r * 1.06, r / 62, now(), {});
  ctx.restore();
  circle(cx, cy, r);
  ctx.strokeStyle = opts.ring || 'rgba(244,201,93,.9)'; ctx.lineWidth = opts.ringW || 3; ctx.stroke();
}
function vignette() {
  const g = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  g.addColorStop(0, 'rgba(8,6,26,0)'); g.addColorStop(1, 'rgba(8,6,26,.42)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function hpBar(u, cx, cy, w = 48) {
  rr(cx - w / 2, cy, w, 7, 3.5); ctx.fillStyle = 'rgba(12,10,28,.78)'; ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  rr(cx - w / 2 + 1, cy + 1, (w - 2) * frac, 5, 2.5);
  ctx.fillStyle = u.side === 'hero' ? (frac > 0.35 ? '#5fd97a' : '#ffb347') : (frac > 0.35 ? '#f2604c' : '#ffb347');
  ctx.fill();
  if (u.shield > 0) { rr(cx - w / 2 + 1, cy - 4, Math.min(w - 2, u.shield * 2.2), 3.4, 1.7); ctx.fillStyle = '#a8dcf2'; ctx.fill(); }
}

// ---------- battle scene ----------
function drawBattle(t) {
  const s = battle;
  drawSky(s.ch.sky, t, { sunX: 1120, sunY: 108 });
  drawAirship(118, 214, 0.6, t);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawIslandBase(s, t);
  for (let sum = 0; sum <= 15; sum++)
    for (let x = 0; x < 10; x++) { const y = sum - x; if (y >= 0 && y < 7) drawTile(s, x, y, t); }
  // beacon beam
  if (s.beacon) {
    const c = iso(s.beacon.x, s.beacon.y);
    const bg = ctx.createLinearGradient(0, c.y - 190, 0, c.y);
    bg.addColorStop(0, 'rgba(255,217,122,0)'); bg.addColorStop(1, 'rgba(255,217,122,.75)');
    ctx.fillStyle = bg;
    poly([[c.x - 13, c.y], [c.x + 13, c.y], [c.x + 5, c.y - 190], [c.x - 5, c.y - 190]]); ctx.fill();
    circle(c.x, c.y - 26 + Math.sin(t * 3) * 4, 13); ctx.fillStyle = '#ffd97a'; ctx.fill();
    ctx.strokeStyle = '#8a6420'; ctx.lineWidth = 3; ctx.stroke();
    text('★', c.x, c.y - 25 + Math.sin(t * 3) * 4, 17, '#8a6420', 'center', 900);
  }
  // telegraph plus
  if (s.telegraph) {
    const pulse = 0.58 + Math.sin(t * 7) * 0.18;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = s.telegraph.x + dx, y = s.telegraph.y + dy;
      if (!E.inBounds(x, y)) continue;
      poly(tileDiamond(x, y, 3)); ctx.fillStyle = `rgba(232,50,40,${pulse})`; ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,190,.95)'; ctx.lineWidth = 2.6; ctx.stroke();
    }
    const c = iso(s.telegraph.x, s.telegraph.y);
    text('⚠', c.x, c.y - 4, 30, '#fff', 'center', 900);
  }
  // movement / target highlights
  if (selected && !busy && !s.over) {
    if (mode === 'move' && !selected.moved) {
      for (const [, tile] of E.reachable(s, selected)) {
        if (tile.occupied || (tile.x === selected.x && tile.y === selected.y)) continue;
        poly(tileDiamond(tile.x, tile.y, 5));
        ctx.fillStyle = 'rgba(90,180,255,.34)'; ctx.fill();
        ctx.strokeStyle = 'rgba(190,230,255,.8)'; ctx.lineWidth = 1.8; ctx.stroke();
      }
    }
    if (typeof mode === 'number') {
      const ab = selected.abilities[mode];
      for (const tg of E.abilityTargets(s, selected, ab)) {
        poly(tileDiamond(tg.x, tg.y, 5));
        ctx.fillStyle = 'rgba(201,167,235,.40)'; ctx.fill();
        ctx.strokeStyle = 'rgba(240,225,255,.9)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    if (mode === 'move' && !selected.acted) {
      for (const f of E.targetsInRange(s, selected, selected.range[0], selected.range[1], 'foe')) {
        const c = iso(f.x, f.y);
        ellipse(c.x, c.y + 4, 40, 19);
        ctx.strokeStyle = `rgba(255,84,64,${0.75 + Math.sin(t * 6) * 0.25})`; ctx.lineWidth = 3.6; ctx.stroke();
      }
    }
  }
  if (hover && E.inBounds(hover.x, hover.y)) {
    poly(tileDiamond(hover.x, hover.y, 2));
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.6; ctx.stroke();
  }
  // units sorted back-to-front
  const units = E.alive(s).sort((a, b) => (a.px + a.py) - (b.px + b.py));
  for (const u of units) {
    const c = iso(u.px, u.py);
    // team ring + shadow
    ellipse(c.x, c.y + 5, u.big ? 46 : 33, u.big ? 21 : 15);
    ctx.fillStyle = 'rgba(10,16,10,.34)'; ctx.fill();
    ellipse(c.x, c.y + 5, u.big ? 46 : 33, u.big ? 21 : 15);
    ctx.strokeStyle = u === selected ? '#ffd97a' : u.side === 'hero' ? 'rgba(95,217,122,.85)' : 'rgba(242,96,76,.85)';
    ctx.lineWidth = u === selected ? 4 : 2.6; ctx.stroke();
    const pose = { lunge: u.lungeT > 0 ? Math.sin((0.32 - u.lungeT) / 0.32 * Math.PI) : 0,
      attack: u.lungeT > 0.12, face: u.lungeDir || (u.side === 'foe' ? -1 : 1), moving: u.pathQ && u.pathQ.length > 0 };
    if (u.id === 'vesskar') drawLeviathan(u, c.x, c.y + 6, t, pose);
    else if (u.id === 'wolf') drawWolf(u, c.x, c.y + 4, t);
    else if (u.id === 'turret') drawTurret(u, c.x, c.y + 4, t);
    else drawFigure(u, c.x, c.y + 4, 0.94, t, pose);
    if (u.acted && u.side === 'hero' && !busy) {
      ctx.fillStyle = 'rgba(16,14,40,.34)';
      ellipse(c.x, c.y - 42, 30, 46); ctx.fill();
      text('✓', c.x + 26, c.y - 84, 19, '#9fe8a8', 'center', 900);
    }
    hpBar(u, c.x, c.y + 13, u.big ? 66 : 48);
    // intent bubble
    if (u.side === 'foe' && u.intent && !s.over) {
      const by = c.y - (u.id === 'vesskar' ? 196 : u.big ? 128 : 108) + Math.sin(t * 3 + u.uid) * 2.4;
      circle(c.x + 30, by, 14.5);
      ctx.fillStyle = u.intent.icon === '⚠' ? '#c22e24' : 'rgba(24,20,52,.92)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.stroke();
      text(u.intent.icon, c.x + 30, by + 1, 15, '#fff', 'center', 900);
    }
    // status pips
    const sts = Object.keys(u.statuses).filter(k => u.statuses[k] > 0);
    sts.forEach((k, i) => text({ poison: '☠', slow: '❄', root: '✿', swift: '≋' }[k] || '•', c.x - 24 + i * 17, c.y - 96, 15, '#fff', 'center', 900));
  }
  if (s.telegraph) { // red plus stays readable over the units standing in it
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = s.telegraph.x + dx, y = s.telegraph.y + dy;
      if (!E.inBounds(x, y)) continue;
      poly(tileDiamond(x, y, 3)); ctx.fillStyle = 'rgba(232,50,40,.30)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,100,.95)'; ctx.lineWidth = 3; ctx.stroke();
    }
  }
  drawFx();
  ctx.restore();
  vignette();
  drawBattleHud(t);
}
function drawBattleHud(t) {
  const s = battle;
  // top-left chapter pill
  rr(18, 16, 430, 58, 16); ctx.fillStyle = 'rgba(20,18,48,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(244,201,93,.55)'; ctx.lineWidth = 2; ctx.stroke();
  text(`Chapter ${s.chapter + 1} · ${s.ch.title}`, 38, 36, 21, '#f7ead2', 'left', 800);
  const obj = { rout: 'Rout every foe', boss: 'Slay the boss', reach: 'Reach the golden lantern ★', survive: `Survive — turn ${Math.min(s.turn, s.ch.turns)}/${s.ch.turns}` }[s.ch.objective];
  text(obj + `   ·   Foes left ${E.alive(s, 'foe').length}`, 38, 60, 15.5, '#c9d6f2', 'left', 600, 'Verdana, sans-serif');
  // top-right turn pill
  rr(1032, 16, 230, 58, 16); ctx.fillStyle = 'rgba(20,18,48,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(244,201,93,.55)'; ctx.stroke();
  text(busy ? 'VOID PHASE' : 'TURN ' + s.turn, 1147, 36, 22, busy ? '#ff9a8a' : '#ffd97a', 'center', 900);
  text(`◉ ${save.gold} gold   ✚ ${save.potions} potions`, 1147, 60, 15.5, '#c9d6f2', 'center', 600, 'Verdana, sans-serif');
  // boss bar
  const boss = E.alive(s, 'foe').find(f => f.boss);
  if (boss) {
    rr(466, 16, 438, 46, 14); ctx.fillStyle = 'rgba(30,10,26,.85)'; ctx.fill();
    ctx.strokeStyle = 'rgba(242,96,76,.8)'; ctx.lineWidth = 2; ctx.stroke();
    text('☠ ' + boss.name, 685, 31, 17, '#ffd9d0', 'center', 900);
    rr(486, 44, 398, 10, 5); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
    rr(486, 44, 398 * Math.max(0, boss.hp / boss.maxHp), 10, 5);
    const bg = ctx.createLinearGradient(486, 0, 884, 0);
    bg.addColorStop(0, '#c22e24'); bg.addColorStop(1, '#f2604c');
    ctx.fillStyle = bg; ctx.fill();
  }
  // selected hero card + abilities (bottom-left)
  if (selected && !busy) {
    const u = selected;
    rr(18, 566, 618, 136, 18); ctx.fillStyle = 'rgba(20,18,48,.88)'; ctx.fill();
    ctx.strokeStyle = 'rgba(244,201,93,.65)'; ctx.lineWidth = 2.2; ctx.stroke();
    portrait(u, 82, 634, 50);
    text(`${u.name} · ${u.cls}`, 148, 594, 21, '#f7ead2', 'left', 800);
    text(`HP ${u.hp}/${u.maxHp}${u.shield ? ' ⛨' + u.shield : ''}  ATK ${u.atk + u.buffAtk}  DEF ${u.def}  MOV ${u.move}  RNG ${u.range[0]}–${u.range[1]}`,
      148, 620, 14, '#c9d6f2', 'left', 600, 'Verdana, sans-serif');
    const terr = E.terrainAt(s, u.x, u.y);
    text(terr.name + (terr.def ? ` · cover −${terr.def}` : '') + (terr.atk ? ` · +${terr.atk} ATK` : '') + (terr.evade ? ` · ${terr.evade}% evade` : ''),
      148, 642, 14.5, '#9fe8a8', 'left', 600, 'Verdana, sans-serif');
    text(mode === 'move' ? (u.moved ? 'Click a red-ringed foe to strike, or use an ability' : 'Blue tiles = move · red rings = strike')
      : mode === 'potion' ? 'Click the hero to drink (+14 HP)'
      : 'Choose a purple target for ' + u.abilities[mode].name + ' (Esc cancels)',
      148, 676, 14.5, '#ffd97a', 'left', 600, 'Verdana, sans-serif');
    // ability buttons
    u.abilities.forEach((ab, i) => {
      const x = 400 + i * 76, y = 584;
      const cd = u.cds[ab.id] || 0;
      const hot = mouse.x >= x && mouse.x <= x + 68 && mouse.y >= y && mouse.y <= y + 62;
      rr(x, y, 68, 62, 12);
      ctx.fillStyle = mode === i ? '#6e4a9e' : cd ? 'rgba(52,50,72,.9)' : hot ? 'rgba(84,64,140,.95)' : 'rgba(44,38,88,.92)';
      ctx.fill();
      ctx.strokeStyle = mode === i ? '#e8d8ff' : 'rgba(201,167,235,.7)'; ctx.lineWidth = 2; ctx.stroke();
      text(ab.icon, x + 34, y + 21, 25, cd ? '#8a8aa0' : '#fff', 'center', 900);
      text(cd ? cd + ' turns' : (i + 1) + '', x + 34, y + 47, 13.5, cd ? '#ffb347' : '#c9d6f2', 'center', 700, 'Verdana, sans-serif');
      if (!cd && !u.acted) buttons.push({ x, y, w: 68, h: 62, action: () => { mode = mode === i ? 'move' : i; beep(600, 0.06); } });
      if (hot) { // tooltip
        rr(400, 508, 330, 66, 12); ctx.fillStyle = 'rgba(16,14,42,.95)'; ctx.fill();
        ctx.strokeStyle = 'rgba(201,167,235,.8)'; ctx.stroke();
        text(ab.name, 416, 528, 17, '#f7ead2', 'left', 800);
        text(ab.desc, 416, 552, 14, '#c9d6f2', 'left', 500, 'Verdana, sans-serif');
      }
    });
  }
  // bottom-right controls
  const pulse = 0.5 + Math.sin(t * 5) * 0.5;
  if (!busy && !s.over) {
    btn(1052, 624, 210, 62, 'END TURN ▸', () => endTurn(), { primary: true, size: 23 });
    if (E.alive(s, 'hero').every(h => h.acted) && pulse > 0.7) {
      rr(1046, 618, 222, 74, 16); ctx.strokeStyle = 'rgba(255,217,122,.9)'; ctx.lineWidth = 3; ctx.stroke();
    }
    btn(1052, 566, 100, 48, '✚ ' + save.potions, () => { if (selected && save.potions > 0) mode = 'potion'; }, { size: 18, disabled: !selected || save.potions <= 0 || selected.acted });
    btn(1162, 566, 100, 48, fastMode ? '⏩ fast' : '▶ speed', () => { fastMode = !fastMode; }, { size: 16 });
    btn(932, 624, 108, 62, '↩ undo', () => {
      if (undoMove && selected === undoMove.unit && !selected.acted) {
        selected.x = undoMove.x; selected.y = undoMove.y; selected.moved = false; undoMove = null; beep(380, 0.08);
      }
    }, { size: 17, disabled: !undoMove });
    btn(932, 566, 108, 48, '⚑ retreat', () => { screen = 'cover'; battle = null; }, { size: 16 });
  }
  // forecast card (hovering a foe while a hero is selected)
  if (selected && hover && !busy && mode === 'move') {
    const f = E.unitAt(s, hover.x, hover.y);
    if (f && f.side === 'foe') {
      const d = E.dist(selected, f);
      const inRange = d >= selected.range[0] && d <= selected.range[1] && !selected.acted;
      const fc = E.forecast(s, selected, f);
      rr(932, 92, 330, inRange ? 168 : 142, 16); ctx.fillStyle = 'rgba(24,16,44,.93)'; ctx.fill();
      ctx.strokeStyle = 'rgba(242,96,76,.85)'; ctx.lineWidth = 2.2; ctx.stroke();
      portrait(f, 976, 136, 34, { ring: 'rgba(242,96,76,.9)' });
      text(f.name, 1022, 122, 19, '#ffd9d0', 'left', 800);
      text(`HP ${f.hp}/${f.maxHp} · ATK ${f.atk} · DEF ${f.def}`, 1022, 146, 14.5, '#c9d6f2', 'left', 600, 'Verdana, sans-serif');
      text('Intent: ' + (f.intent ? f.intent.label : '—'), 952, 182, 15, '#ffb347', 'left', 700, 'Verdana, sans-serif');
      if (inRange) {
        text(`⚔ ${selected.name}: ${fc.dmg} dmg · ${fc.hit}% hit · ${fc.crit}% crit`, 952, 210, 15.5, '#ffe27a', 'left', 700, 'Verdana, sans-serif');
        text(fc.kill ? '☠ That kills it — no counter!' : fc.counter ? `Counterattack: ${fc.counter} dmg back` : 'No counterattack',
          952, 236, 15, fc.kill ? '#9fe8a8' : '#ff9a8a', 'left', 700, 'Verdana, sans-serif');
      } else {
        text(selected.acted ? selected.name + ' has acted' : 'Out of strike range — move closer', 952, 210, 15, '#c9d6f2', 'left', 600, 'Verdana, sans-serif');
      }
    }
  }
  if (banner) {
    const a = Math.min(1, banner.t * 4, (2.6 - banner.t) * 2);
    ctx.save(); ctx.globalAlpha = Math.max(0, a);
    shadowText(banner.text, 640, 498, 46, '#fff3d0');
    shadowText(banner.sub || '', 640, 540, 20, '#ffe9b0', 'center', 700);
    ctx.restore();
  }
}

// ---------- cover / campaign ----------
function drawCover(t) {
  drawSky('dawn', t, { sunX: 1080, sunY: 150 });
  drawAirship(196, 196, 1.06, t);
  // title
  ctx.save();
  ctx.shadowColor = 'rgba(30,10,50,.65)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  text('STORMHAVEN', 640, 74, 84, '#fff3d0', 'center', 900);
  ctx.restore();
  shadowText('— sky-island tactics · nine chapters · eight heroes · three great bosses —', 640, 124, 19, '#ffe9b0', 'center', 700);
  // chapter road: mini floating isles in an S-curve
  const pos = CHAPTERS.map((ch, i) => {
    const x = 150 + i * 122;
    const y = 238 + Math.sin(i / 8 * Math.PI * 1.55) * 52;
    return { x, y };
  });
  ctx.strokeStyle = 'rgba(255,243,208,.75)'; ctx.lineWidth = 3.4; ctx.setLineDash([2, 11]); ctx.lineCap = 'round';
  ctx.beginPath();
  pos.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.quadraticCurveTo((pos[i - 1].x + p.x) / 2, (pos[i - 1].y + p.y) / 2 - 16, p.x, p.y));
  ctx.stroke(); ctx.setLineDash([]);
  CHAPTERS.forEach((ch, i) => {
    const p = pos[i], bob = Math.sin(t * 1.6 + i * 1.3) * 4;
    const unlocked = i < save.unlocked, sel = save.chapter === i;
    const iw = sel ? 108 : 88;
    if (sel) { const g = ctx.createRadialGradient(p.x, p.y + bob, 8, p.x, p.y + bob, 92);
      g.addColorStop(0, 'rgba(255,217,122,.75)'); g.addColorStop(1, 'rgba(255,217,122,0)');
      ctx.fillStyle = g; circle(p.x, p.y + bob, 92); ctx.fill(); }
    // isle
    poly([[p.x - iw / 2, p.y + bob], [p.x + iw / 2, p.y + bob], [p.x + 8, p.y + bob + iw * 0.62], [p.x - 10, p.y + bob + iw * 0.5]]);
    ctx.fillStyle = unlocked ? '#6e5138' : '#4c4658'; ctx.fill();
    ellipse(p.x, p.y + bob, iw / 2, iw / 6.4);
    ctx.fillStyle = unlocked ? '#7fae4e' : '#5c6658'; ctx.fill();
    drawPine(p.x - iw / 4, p.y + bob - 2, 0.62, t);
    if (i % 3 === 2) { // boss isle: dark spire
      poly([[p.x + 12, p.y + bob - 2], [p.x + 26, p.y + bob - 44], [p.x + 38, p.y + bob - 2]]);
      ctx.fillStyle = '#35255e'; ctx.fill();
      circle(p.x + 26, p.y + bob - 40, 4); ctx.fillStyle = '#f2604c'; ctx.fill();
    }
    circle(p.x, p.y + bob - 16, sel ? 21 : 17);
    ctx.fillStyle = unlocked ? (sel ? '#c8452c' : '#2e4a7a') : '#3a3648'; ctx.fill();
    ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 2.6; ctx.stroke();
    text(unlocked ? String(i + 1) : '🔒', p.x, p.y + bob - 15, sel ? 20 : 16, '#fff', 'center', 900);
    const stars = save.stars[i] || 0;
    if (stars) text('★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), p.x, p.y + bob + iw * 0.62 + 16, 15, '#ffd97a', 'center', 900);
    if (unlocked) buttons.push({ x: p.x - 52, y: p.y - 48, w: 104, h: 104, action: () => { save.chapter = i; persist(); beep(520, 0.07); } });
  });
  // foreground island with the crew, key-art style
  const gy = 592;
  poly([[250, gy], [1030, gy], [760, 712], [520, 712]]);
  const rg = ctx.createLinearGradient(0, gy, 0, 720);
  rg.addColorStop(0, '#7a6248'); rg.addColorStop(1, '#3a2c20');
  ctx.fillStyle = rg; ctx.fill();
  ellipse(640, gy, 400, 52); ctx.fillStyle = '#7fae4e'; ctx.fill();
  ellipse(640, gy - 6, 372, 44); ctx.fillStyle = '#8fbc5c'; ctx.fill();
  drawPine(330, gy - 8, 1.5, t); drawPine(392, gy - 2, 1.05, t); drawPine(946, gy - 6, 1.35, t); drawPine(888, gy, 0.9, t);
  // lantern post
  ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(826, gy - 4); ctx.lineTo(826, gy - 92); ctx.stroke();
  const lg = ctx.createRadialGradient(826, gy - 102, 3, 826, gy - 102, 64);
  lg.addColorStop(0, 'rgba(255,217,122,.9)'); lg.addColorStop(1, 'rgba(255,217,122,0)');
  ctx.fillStyle = lg; circle(826, gy - 102, 64); ctx.fill();
  rr(812, gy - 118, 28, 34, 6); ctx.fillStyle = '#ffd97a'; ctx.fill();
  ctx.strokeStyle = '#5e4028'; ctx.lineWidth = 3; ctx.stroke();
  // crew lineup, big
  const crew = ['sable', 'wren', 'kael', 'marta', 'odessa'].map(id => HEROES.find(h => h.id === id));
  const spots = [[452, 1.3], [548, 1.44], [648, 1.66], [752, 1.46], [842, 1.28]];
  crew.forEach((h, i) => {
    const [x, sc] = spots[i];
    ellipse(x, gy + 8, 44 * sc * 0.62, 11 * sc * 0.62); ctx.fillStyle = 'rgba(20,30,16,.35)'; ctx.fill();
    drawFigure({ ...h, uid: i + 2, side: 'hero', kind: 'hero' }, x, gy + 6, sc, t, { face: i < 2 ? 1 : i > 2 ? -1 : 1, attack: h.id === 'kael' });
  });
  // selected chapter story + sail
  const ch = CHAPTERS[save.chapter];
  rr(238, 356, 804, 62, 16); ctx.fillStyle = 'rgba(20,18,48,.80)'; ctx.fill();
  ctx.strokeStyle = 'rgba(244,201,93,.55)'; ctx.lineWidth = 2; ctx.stroke();
  text(`Chapter ${save.chapter + 1}: ${ch.title}`, 640, 378, 23, '#f7ead2', 'center', 800);
  text(ch.story, 640, 402, 15.5, '#c9d6f2', 'center', 500, 'Verdana, sans-serif');
  // bottom bar: roster deploy + resources + sail
  rr(0, 640, 1280, 80, 0); ctx.fillStyle = 'rgba(16,14,40,.92)'; ctx.fill();
  ctx.fillStyle = 'rgba(244,201,93,.7)'; ctx.fillRect(0, 640, 1280, 2.4);
  text('CREW — click to deploy (6 sail)', 22, 656, 13.5, '#ffd97a', 'left', 800, 'Verdana, sans-serif');
  HEROES.forEach((h, i) => {
    const cx = 52 + i * 66, cy = 690;
    const dep = save.deployed.includes(h.id);
    portrait({ ...h, uid: i + 1 }, cx, cy, 27, { ring: dep ? '#5fd97a' : 'rgba(255,255,255,.35)', ringW: dep ? 3.6 : 2 });
    if (!dep) { circle(cx, cy, 27); ctx.fillStyle = 'rgba(10,8,30,.55)'; ctx.fill(); }
    if (dep) text('✓', cx + 22, cy - 22, 17, '#5fd97a', 'center', 900);
    buttons.push({ x: cx - 29, y: cy - 29, w: 58, h: 58, action: () => {
      if (dep) { if (save.deployed.length > 1) save.deployed = save.deployed.filter(id => id !== h.id); }
      else if (save.deployed.length < 6) save.deployed.push(h.id);
      else { save.deployed.shift(); save.deployed.push(h.id); }
      persist(); beep(560, 0.06);
    } });
    if (mouse.x >= cx - 29 && mouse.x <= cx + 29 && mouse.y >= cy - 29 && mouse.y <= cy + 29)
      text(`${h.name} · ${h.cls}`, cx, 626, 15, '#fff3d0', 'center', 800);
  });
  text(`◉ ${save.gold}`, 612, 668, 19, '#ffd97a', 'left', 800);
  text(`✚ ${save.potions} potions`, 612, 696, 16, '#c9d6f2', 'left', 700, 'Verdana, sans-serif');
  if (save.boons.length) text('Boons: ' + save.boons.map(id => BOONS.find(b => b.id === id)?.icon || '').join(' '), 732, 708, 15, '#c9a7eb', 'left', 700);
  btn(730, 652, 150, 40, '✚ buy potion · 20◉', () => {
    if (save.gold >= 20) { save.gold -= 20; save.potions++; persist(); beep(760, 0.09); }
  }, { size: 15, disabled: save.gold < 20 });
  btn(896, 652, 96, 52, helpOpen ? '✕ help' : '? help', () => { helpOpen = !helpOpen; }, { size: 17 });
  btn(1006, 646, 252, 64, save.deployed.length === 6 ? '⛵ SET SAIL ▸' : `DEPLOY ${save.deployed.length}/6`, () => startBattle(save.chapter),
    { primary: true, size: 24, disabled: save.deployed.length !== 6 });
  vignette();
}

// ---------- victory / defeat ----------
function drawVictory(t) {
  drawSky('dawn', t, { sunX: 640, sunY: 210 });
  drawAirship(170, 210, 0.9, t);
  const gy = 604;
  poly([[190, gy], [1090, gy], [790, 700], [490, 700]]);
  const rg = ctx.createLinearGradient(0, gy, 0, 720);
  rg.addColorStop(0, '#7a6248'); rg.addColorStop(1, '#3a2c20');
  ctx.fillStyle = rg; ctx.fill();
  ellipse(640, gy, 460, 56); ctx.fillStyle = '#8fbc5c'; ctx.fill();
  drawPine(300, gy - 6, 1.4, t); drawPine(972, gy - 4, 1.25, t);
  const v = victoryInfo;
  shadowText(v.chapter === CHAPTERS.length - 1 ? 'THE SKY IS FREE!' : 'VICTORY!', 640, 96, 76, '#fff3d0');
  text(`Chapter ${v.chapter + 1} cleared in ${v.turns} turns · ${v.kills} foes routed · ${v.falls} heroes fallen`, 640, 148, 20, '#ffe9b0', 'center', 700);
  for (let i = 0; i < 3; i++) {
    const x = 560 + i * 80, y = 208 + (i === 1 ? -14 : 0);
    text(i < v.stars ? '★' : '☆', x, y, 58, i < v.stars ? '#ffd97a' : 'rgba(255,255,255,.5)', 'center', 900);
  }
  rr(540, 242, 200, 40, 20); ctx.fillStyle = 'rgba(20,18,48,.82)'; ctx.fill(); ctx.strokeStyle = 'rgba(244,201,93,.7)'; ctx.lineWidth = 2; ctx.stroke();
  text(`Loot: ◉ ${v.gold} gold`, 640, 263, 21, '#ffd97a', 'center', 800);
  // celebrating crew
  save.deployed.slice(0, 6).forEach((id, i) => {
    const h = HEROES.find(x => x.id === id);
    const x = 400 + i * 96, sc = 1.14 + (i % 2) * 0.12;
    ellipse(x, gy + 6, 34, 9); ctx.fillStyle = 'rgba(20,30,16,.35)'; ctx.fill();
    drawFigure({ ...h, uid: i + 4, side: 'hero', kind: 'hero' }, x, gy + 4 - Math.abs(Math.sin(t * 3.4 + i)) * 9, sc, t, { attack: i % 2 === 0 });
  });
  // boon choice
  text('Choose a boon for the voyage ahead', 640, 316, 24, '#fff3d0', 'center', 800);
  v.choices.forEach((b, i) => {
    const x = 250 + i * 272, y = 336, w = 248, h = 122;
    const hot = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    rr(x, y, w, h, 18);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, hot ? 'rgba(84,64,140,.96)' : 'rgba(34,32,70,.94)');
    g.addColorStop(1, 'rgba(22,20,50,.96)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = hot ? '#ffd97a' : 'rgba(244,201,93,.7)'; ctx.lineWidth = hot ? 3.4 : 2.2; ctx.stroke();
    text(b.icon, x + w / 2, y + 38, 42, '#ffd97a', 'center', 900);
    text(b.name, x + w / 2, y + 76, 20, '#f7ead2', 'center', 800);
    text(b.desc, x + w / 2, y + 104, 14.5, '#c9d6f2', 'center', 500, 'Verdana, sans-serif');
    buttons.push({ x, y, w, h, action: () => {
      if (b.id === 'tonic') { save.potions += 3; save.gold += 60; }
      else if (!save.boons.includes(b.id)) save.boons.push(b.id);
      save.chapter = Math.min(CHAPTERS.length - 1, v.chapter + 1);
      persist(); screen = 'cover'; battle = null; beep(700, 0.14);
    } });
  });
  vignette();
}
function drawDefeat(t) {
  drawSky('void', t, { sunX: 640, sunY: 170 });
  drawAirship(1050, 220, 0.85, t, -1);
  shadowText('THE STORMHAVEN FALLS…', 640, 180, 58, '#e8e2f2');
  text('The Void takes this isle. The crew regroups above the clouds — try a different approach:', 640, 238, 19, '#c9d6f2', 'center', 600, 'Verdana, sans-serif');
  text('use high ground and pinewood cover · read enemy intent bubbles · leave the red telegraphs', 640, 272, 17, '#ffb347', 'center', 700, 'Verdana, sans-serif');
  const crew = save.deployed.slice(0, 4).map(id => HEROES.find(h => h.id === id));
  crew.forEach((h, i) => drawFigure({ ...h, uid: i + 2, side: 'hero', kind: 'hero' }, 470 + i * 116, 520, 1.5, t, {}));
  ellipse(640, 528, 360, 40); ctx.fillStyle = 'rgba(20,16,44,.5)'; ctx.fill();
  btn(440, 586, 190, 60, '↻ TRY AGAIN', () => startBattle(battle ? battle.chapter : save.chapter), { primary: true, size: 20 });
  btn(656, 586, 190, 60, '⚑ CAMPAIGN', () => { screen = 'cover'; battle = null; }, { size: 20 });
  vignette();
}
function drawHelp() {
  rr(290, 92, 700, 536, 22); ctx.fillStyle = 'rgba(16,14,42,.97)'; ctx.fill();
  ctx.strokeStyle = 'rgba(244,201,93,.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  text('How to play Stormhaven', 640, 140, 32, '#fff3d0', 'center', 900);
  const lines = [
    '⛵  Nine chapters across the sky-isles. Deploy 6 of your 8 heroes, then set sail.',
    '👆  Click a hero, click a blue tile to move, click a red-ringed foe to strike.',
    '✦  Each hero has 3 abilities (keys 1–3). Purple tiles show legal targets.',
    '◎  Hover a foe for the combat forecast: damage, hit %, crit, counterattack.',
    '💬  Intent bubbles show what each foe plans next: ⚔ attack, ✚ mend, ♞ summon, ⚠ SLAM.',
    '⚠  Bosses telegraph a red plus — move out before their next turn or eat the slam.',
    '🌲  Terrain matters: pinewood cover, cliff perches (+ATK), crystals (+3 ATK),',
    '      cloudbanks (evade), lantern shrines (heal), ember vents (burn), void rifts (blocked).',
    '★  Stars: win · no hero falls · beat par turns. Victory grants gold and a boon.',
    '✚  Potions heal 14. Buy them on the campaign screen for 20 gold.',
    '⌨  Tab cycles heroes · Space ends turn · Esc cancels · M mutes.',
  ];
  lines.forEach((l, i) => text(l, 340, 192 + i * 37, 17.5, '#e8e2f2', 'left', 500, 'Verdana, sans-serif'));
  btn(560, 556, 160, 48, 'CLOSE', () => { helpOpen = false; }, { primary: true, size: 18 });
}

// ---------- input ----------
function canvasPos(ev) {
  const r = cv.getBoundingClientRect();
  return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
}
function pickTile(mx, my) {
  const a = (mx - OX) / (TW / 2), b = (my - OY) / (TH / 2);
  return { x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) };
}
cv.addEventListener('mousemove', ev => {
  mouse = canvasPos(ev);
  hover = screen === 'battle' ? pickTile(mouse.x, mouse.y) : null;
});
cv.addEventListener('click', ev => {
  mouse = canvasPos(ev);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) { b.action(); return; }
  }
  if (screen !== 'battle' || busy || !battle || battle.over) return;
  const tile = pickTile(mouse.x, mouse.y);
  if (!E.inBounds(tile.x, tile.y)) return;
  const clicked = E.unitAt(battle, tile.x, tile.y);
  // ability targeting
  if (selected && typeof mode === 'number') {
    const ab = selected.abilities[mode];
    const evts = E.useAbility(battle, selected, ab, tile.x, tile.y);
    if (evts) { spawnFx(evts); undoMove = null; afterHeroAction(); }
    else beep(160, 0.08);
    return;
  }
  if (selected && mode === 'potion') {
    if (clicked === selected && save.potions > 0) {
      save.potions--; persist();
      spawnFx(E.usePotion(battle, selected));
      afterHeroAction();
    } else mode = 'move';
    return;
  }
  // select a hero
  if (clicked && clicked.side === 'hero' && !clicked.acted) {
    selected = clicked; mode = 'move'; beep(480, 0.05); return;
  }
  if (!selected || selected.acted) return;
  // strike a foe
  if (clicked && clicked.side === 'foe') {
    const d = E.dist(selected, clicked);
    if (d >= selected.range[0] && d <= selected.range[1]) {
      spawnFx(E.basicAttack(battle, selected, clicked));
      undoMove = null; afterHeroAction();
    } else beep(160, 0.08);
    return;
  }
  // move
  if (!selected.moved) {
    const from = { x: selected.x, y: selected.y };
    const evts = E.moveUnit(battle, selected, tile.x, tile.y);
    if (evts) {
      undoMove = { unit: selected, x: from.x, y: from.y };
      spawnFx(evts); beep(340, 0.06);
      if (battle.over) maybeEndBattle();
    }
  }
});
window.addEventListener('keydown', ev => {
  if (ev.key === 'm' || ev.key === 'M') muted = !muted;
  if (screen !== 'battle' || busy || !battle) return;
  if (ev.key === 'Escape') mode = 'move';
  if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); endTurn(); }
  if (ev.key === 'Tab') {
    ev.preventDefault();
    const heroes = E.alive(battle, 'hero').filter(h => !h.acted);
    if (heroes.length) { const i = heroes.indexOf(selected); selected = heroes[(i + 1) % heroes.length]; mode = 'move'; }
  }
  if (selected && ['1', '2', '3'].includes(ev.key)) {
    const i = parseInt(ev.key, 10) - 1, ab = selected.abilities[i];
    if (ab && !(selected.cds[ab.id] > 0) && !selected.acted) mode = mode === i ? 'move' : i;
  }
});

// ---------- main loop ----------
let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts;
  const t = now();
  buttons = [];
  if (!SHOT) updateFx(dt);
  if (battle) {
    for (const u of battle.units) {
      if (u.lungeT > 0) u.lungeT = Math.max(0, u.lungeT - dt);
      if (u.pathQ && u.pathQ.length) {
        const wp = u.pathQ[0];
        const dx = wp.x - u.px, dy = wp.y - u.py, d = Math.hypot(dx, dy);
        const step = dt * 5.2;
        if (d <= step) { u.px = wp.x; u.py = wp.y; u.pathQ.shift(); }
        else { u.px += dx / d * step; u.py += dy / d * step; }
      } else { u.px += (u.x - u.px) * Math.min(1, dt * 10); u.py += (u.y - u.py) * Math.min(1, dt * 10); }
    }
  }
  ctx.clearRect(0, 0, W, H);
  if (screen === 'cover') drawCover(t);
  else if (screen === 'battle' && battle) drawBattle(t);
  else if (screen === 'victory' && victoryInfo) drawVictory(t);
  else if (screen === 'defeat') drawDefeat(t);
  if (helpOpen) drawHelp();
  // mute toggle (always available, quiet corner)
  btn(screen === 'battle' ? 18 : 1218, screen === 'battle' ? 84 : 16, 46, 40, muted ? '🔇' : '🔊', () => { muted = !muted; }, { size: 17 });
  requestAnimationFrame(frame);
}

// ---------- staged screenshots (?shot=cover|battle|boss|victory) ----------
function stageShot(kind) {
  if (kind === 'cover') {
    save.unlocked = 9; save.chapter = 5; save.gold = 214; save.potions = 4;
    save.stars = { 0: 3, 1: 3, 2: 2, 3: 3, 4: 2 };
    save.boons = ['whet', 'heart', 'boots'];
    screen = 'cover';
  } else if (kind === 'battle') {
    save.deployed = ['kael', 'wren', 'odessa', 'sable', 'marta', 'ilya'];
    startBattle(3); // Crystal Reefs, aurora sky
    const place = { kael: [4, 4], wren: [5, 2], odessa: [2, 5], sable: [6, 3], marta: [5, 5], ilya: [1, 4] };
    for (const u of battle.units) {
      if (place[u.id]) { u.x = place[u.id][0]; u.y = place[u.id][1]; }
      u.px = u.x; u.py = u.y;
    }
    const wraith = battle.units.find(u => u.id === 'wraith');
    const brute = battle.units.find(u => u.id === 'brute');
    if (wraith) { wraith.x = 6; wraith.y = 1; wraith.px = 6; wraith.py = 1; wraith.hp = 9; }
    if (brute) { brute.x = 7; brute.y = 3; brute.px = 7; brute.py = 3; brute.hp = 26; }
    battle.turn = 3;
    selected = battle.units.find(u => u.id === 'wren');
    selected.moved = false;
    hover = wraith ? { x: wraith.x, y: wraith.y } : null;
    const sable = battle.units.find(u => u.id === 'sable');
    if (sable) sable.lungeT = 0.2, sable.lungeDir = 1;
    fx.push({ kind: 'slash', x: 7, y: 3, t: 0.12, ttl: 0.34, dir: 1 });
    floaters.push({ x: 7, y: 3, text: '-13', color: '#ffe27a', t: 0, big: true });
    floaters.push({ x: 4, y: 4, text: 'ATK +3', color: '#ffd166', t: 0 });
    banner = null;
    E.planIntents(battle);
  } else if (kind === 'boss') {
    save.deployed = ['kael', 'wren', 'odessa', 'bram', 'marta', 'fen'];
    startBattle(5); // Vesskar Wakes
    const place = { kael: [5, 3], wren: [2, 4], odessa: [3, 5], bram: [6, 5], marta: [6, 4], fen: [7, 4] };
    for (const u of battle.units) {
      if (place[u.id]) { u.x = place[u.id][0]; u.y = place[u.id][1]; }
      u.px = u.x; u.py = u.y;
    }
    const boss = battle.units.find(u => u.boss);
    if (boss) { boss.x = 5; boss.y = 1; boss.px = 5; boss.py = 1; boss.hp = 58; }
    battle.turn = 6;
    battle.telegraph = { uid: boss ? boss.uid : 0, x: 5, y: 4 };
    selected = battle.units.find(u => u.id === 'kael');
    const marta = battle.units.find(u => u.id === 'marta');
    if (marta) marta.shield = 12;
    fx.push({ kind: 'slash', x: 5, y: 1, t: 0.14, ttl: 0.34, dir: 1 });
    floaters.push({ x: 5, y: 1, text: '-11', color: '#ffe27a', t: 0, big: true });
    banner = { text: '⚠ Vesskar rears back!', sub: 'Leave the red tiles before its next turn', t: 0.6 };
    E.planIntents(battle);
    if (boss) boss.intent = { icon: '⚠', label: 'SLAM — leave the red!' };
  } else if (kind === 'victory') {
    save.deployed = ['kael', 'wren', 'odessa', 'sable', 'marta', 'ilya'];
    victoryInfo = { stars: 3, gold: 148, choices: [BOONS[0], BOONS[2], BOONS[5]], chapter: 2, turns: 6, falls: 0, kills: 6 };
    screen = 'victory';
  }
}
if (SHOT) stageShot(SHOT);
window.__stormhaven = { get screen() { return screen; }, get battle() { return battle; }, startBattle, save };
requestAnimationFrame(frame);
