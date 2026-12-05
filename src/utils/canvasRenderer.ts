import { THEMES, type ThemeId, type WrappedState } from '../types/wrapped';

export const CW = 791;
export const CH = 1300;
export const SWH = 610;
export const CARD_X = (1080 - CW) / 2;
export const CARD_Y = 370;
export const CARD_EXPORT_H = Math.round((CH * 1080) / CW);
const L = 53;
const R = 411;
const COLW = 338;

export interface LoadedMedia {
  photo: HTMLImageElement | null;
  photoGray: HTMLCanvasElement | null;
  collage: HTMLImageElement[];
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function ss(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(h: string, a: number): string {
  const [r, g, b] = hexToRgb(h);
  return `rgba(${r},${g},${b},${a})`;
}

export function getInitials(name: string): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length) {
    return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
  }
  return 'IN';
}

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed: number) {
  const rnd = mulberry32(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];

  const grad = (h: number, x: number, y: number) => {
    switch (h & 7) {
      case 0:
        return x + y;
      case 1:
        return -x + y;
      case 2:
        return x - y;
      case 3:
        return -x - y;
      case 4:
        return x;
      case 5:
        return -x;
      case 6:
        return y;
      default:
        return -y;
    }
  };
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

  return (x: number, y: number) => {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const xf = x - X;
    const yf = y - Y;
    const xi = X & 255;
    const yi = Y & 255;
    const u = fade(xf);
    const v = fade(yf);
    const aa = p[p[xi] + yi];
    const ab = p[p[xi] + yi + 1];
    const ba = p[p[xi + 1] + yi];
    const bb = p[p[xi + 1] + yi + 1];
    const x1 = grad(aa, xf, yf) + (grad(ba, xf - 1, yf) - grad(aa, xf, yf)) * u;
    const x2 = grad(ab, xf, yf - 1) + (grad(bb, xf - 1, yf - 1) - grad(ab, xf, yf - 1)) * u;
    return x1 + (x2 - x1) * v;
  };
}

function paletteLUT(stops: Array<[number, string]>): Uint8ClampedArray {
  const s = stops.map(([pos, hex]) => [pos, hexToRgb(hex)] as const);
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const u = i / 255;
    let k = 0;
    while (k < s.length - 2 && u > s[k + 1][0]) k++;
    const [p0, c0] = s[k];
    const [p1, c1] = s[k + 1];
    const f = clamp01((u - p0) / (p1 - p0));
    for (let j = 0; j < 3; j++) out[i * 3 + j] = c0[j] + (c1[j] - c0[j]) * f;
  }
  return out;
}

const swirlCache = new Map<string, HTMLCanvasElement>();

function buildSwirl(themeId: ThemeId, seed: number): HTMLCanvasElement {
  const key = `${themeId}|${seed}`;
  const cached = swirlCache.get(key);
  if (cached) return cached;

  const t = THEMES[themeId];
  const lw = 240;
  const lh = Math.round((lw * SWH) / CW);
  const noise = makeNoise(seed);
  const rnd = mulberry32(seed * 7919 + 13);
  const ox = rnd() * 60;
  const oy = rnd() * 60;
  const k = 1.7 + rnd() * 0.7;
  const ph = rnd();
  const sc = 1.05 / lw;
  const pal = paletteLUT(t.swirl);
  const bg = hexToRgb(t.card);

  const fbm = (x: number, y: number) => {
    let v = 0;
    let a = 0.6;
    let f = 1;
    for (let o = 0; o < 2; o++) {
      v += a * noise(x * f, y * f);
      f *= 2.02;
      a *= 0.35;
    }
    return v;
  };

  const low = document.createElement('canvas');
  low.width = lw;
  low.height = lh;
  const lx = low.getContext('2d')!;
  const im = lx.createImageData(lw, lh);
  const d = im.data;

  for (let j = 0; j < lh; j++) {
    const yN = j / (lh - 1);
    for (let i = 0; i < lw; i++) {
      const x = ox + i * sc;
      const y = oy + j * sc;
      const q1 = fbm(x, y);
      const q2 = fbm(x + 5.2, y + 1.3);
      const r1 = fbm(x + 2.2 * q1 + 1.7, y + 2.2 * q2 + 9.2);
      const r2 = fbm(x + 2.2 * q1 + 8.3, y + 2.2 * q2 + 2.8);
      const f = fbm(x + 1.8 * r1, y + 1.8 * r2);
      let tt = f * k + q1 * 0.5 + ph;
      tt -= Math.floor(tt);
      const u = Math.abs(tt * 2 - 1);
      const pi = (u * 255) | 0;
      const dark = ss(0.04, -0.3, fbm(x * 0.8 + 20, y * 0.8 + 11)) * 0.85;
      const edge = 0.8 + 0.13 * noise((i / lw) * 2.2 + 31, 4.4);
      const keep = (1 - dark) * ss(edge + 0.05, edge - 0.3, yN);
      const o = (j * lw + i) * 4;
      d[o] = bg[0] + (pal[pi * 3] - bg[0]) * keep;
      d[o + 1] = bg[1] + (pal[pi * 3 + 1] - bg[1]) * keep;
      d[o + 2] = bg[2] + (pal[pi * 3 + 2] - bg[2]) * keep;
      d[o + 3] = 255;
    }
  }
  lx.putImageData(im, 0, 0);

  const out = document.createElement('canvas');
  out.width = CW;
  out.height = SWH;
  const ox2 = out.getContext('2d')!;
  ox2.imageSmoothingEnabled = true;
  ox2.imageSmoothingQuality = 'high';
  ox2.drawImage(low, 0, 0, CW, SWH);

  const g = ox2.getImageData(0, 0, CW, SWH);
  const gd = g.data;
  for (let p = 0; p < gd.length; p += 4) {
    const n = (Math.random() - 0.5) * 30;
    gd[p] += n;
    gd[p + 1] += n;
    gd[p + 2] += n;
  }
  ox2.putImageData(g, 0, 0);

  swirlCache.set(key, out);
  if (swirlCache.size > 12) {
    const firstKey = swirlCache.keys().next().value;
    if (firstKey) swirlCache.delete(firstKey);
  }
  return out;
}

let grainTile: HTMLCanvasElement | null = null;

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number) {
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 220;
    const g = grainTile.getContext('2d')!;
    const im = g.createImageData(220, 220);
    const d = im.data;
    for (let p = 0; p < d.length; p += 4) {
      const v = Math.random() * 255;
      d[p] = d[p + 1] = d[p + 2] = v;
      d[p + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'overlay';
  const pattern = ctx.createPattern(grainTile, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

const FAM = {
  body: '"Figtree", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  display: '"Archivo", "Helvetica Neue", Arial, sans-serif',
};

function font(
  ctx: CanvasRenderingContext2D,
  weight: number,
  size: number,
  fam: 'body' | 'display' = 'body',
  stretch: CanvasFontStretch = 'normal',
) {
  ctx.font =
    stretch !== 'normal'
      ? `${weight} ${stretch} ${size}px ${FAM[fam]}`
      : `${weight} ${size}px ${FAM[fam]}`;
  if ('fontStretch' in ctx) {
    ctx.fontStretch = stretch;
  }
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (!line || ctx.measureText(test).width <= maxW) {
      line = test;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function ellipsize(ctx: CanvasRenderingContext2D, s: string, maxW: number): string {
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) {
    s = s.slice(0, -1);
  }
  return `${s.trimEnd()}…`;
}

function clampLines(ctx: CanvasRenderingContext2D, lines: string[], max: number, maxW: number): string[] {
  let out = lines;
  if (lines.length > max) {
    out = lines.slice(0, max - 1).concat(lines.slice(max - 1).join(' '));
  }
  return out.map((l) => ellipsize(ctx, l, maxW));
}

function fit(
  ctx: CanvasRenderingContext2D,
  text: string,
  o: {
    weight: number;
    fam?: 'body' | 'display';
    stretch?: CanvasFontStretch;
    max: number;
    min: number;
    maxW: number;
    maxLines: number;
  },
) {
  const fam = o.fam || 'body';
  const st: CanvasFontStretch = o.stretch || 'normal';
  for (let s = o.max; s >= o.min; s -= 2) {
    font(ctx, o.weight, s, fam, st);
    const lines = wrap(ctx, text, o.maxW);
    if (lines.length <= o.maxLines && lines.every((l) => ctx.measureText(l).width <= o.maxW)) {
      return { size: s, lines };
    }
  }
  font(ctx, o.weight, o.min, fam, st);
  return { size: o.min, lines: clampLines(ctx, wrap(ctx, text, o.maxW), o.maxLines, o.maxW) };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  src: HTMLImageElement | HTMLCanvasElement,
  x: number,
  y: number,
  S: number,
) {
  const sw = src instanceof HTMLImageElement ? src.naturalWidth || src.width : src.width;
  const sh = src instanceof HTMLImageElement ? src.naturalHeight || src.height : src.height;
  if (!sw || !sh) return;
  const side = Math.min(sw, sh);
  const sx = (sw - side) / 2;
  const sy = sh > sw ? (sh - side) * 0.3 : (sh - side) / 2;
  ctx.drawImage(src, sx, sy, side, side, x, y, S, S);
}

function drawMonogram(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, S: number) {
  const g = ctx.createLinearGradient(x, y, x + S, y + S);
  g.addColorStop(0, '#dedcda');
  g.addColorStop(1, '#a8a6a4');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, S, S);
  const r = fit(ctx, getInitials(name), {
    weight: 800,
    fam: 'display',
    stretch: 'expanded',
    max: Math.round(S * 0.36),
    min: 30,
    maxW: S * 0.8,
    maxLines: 1,
  });
  ctx.fillStyle = '#161616';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(r.lines[0] || '', x + S / 2, y + S / 2 + S * 0.02);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
}

function portraitSource(state: WrappedState, media: LoadedMedia) {
  return media.photo ? (state.bw ? media.photoGray : media.photo) : null;
}

function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  font(ctx, 400, 28);
  ctx.fillStyle = color;
  ctx.fillText(ellipsize(ctx, String(text || '').trim(), COLW), x, y);
}

function drawList(
  ctx: CanvasRenderingContext2D,
  items: string[],
  x: number,
  top: number,
  bottom: number,
  color: string,
) {
  const list = items.map((s) => String(s || '').trim()).filter(Boolean);
  if (!list.length) return;

  const layoutAt = (size: number) => {
    font(ctx, 600, size);
    const numW = ctx.measureText('5').width + size * 0.5;
    const lay = list.map((t) => clampLines(ctx, wrap(ctx, t, COLW - numW), 2, COLW - numW));
    const h = lay.reduce((a, ls) => a + ls.length * size * 1.04, 0) + (list.length - 1) * size * 0.3;
    return { lay, numW, h, size };
  };

  let L1 = layoutAt(35);
  for (let s = 35; s >= 22; s--) {
    L1 = layoutAt(s);
    if (L1.h <= bottom - top) break;
  }

  font(ctx, 600, L1.size);
  ctx.fillStyle = color;
  let y = top;
  L1.lay.forEach((ls, i) => {
    const base = y + L1.size * 0.8;
    ctx.fillText(String(i + 1), x, base);
    ls.forEach((ln, j) => ctx.fillText(ln, x + L1.numW, base + j * L1.size * 1.04));
    y += ls.length * L1.size * 1.04 + L1.size * 0.3;
  });
}

function drawInfinity(ctx: CanvasRenderingContext2D, x: number, top: number, color: string) {
  const a = 68;
  const cx = x + a + 9;
  const cy = top + 44;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 17;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 240; i++) {
    const t = (i / 240) * Math.PI * 2;
    const s = Math.sin(t);
    const c = Math.cos(t);
    const dd = 1 + s * s;
    const X = cx + (a * c) / dd;
    const Y = cy + ((a * s * c) / dd) * 1.3;
    if (i) ctx.lineTo(X, Y);
    else ctx.moveTo(X, Y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawBigValue(ctx: CanvasRenderingContext2D, value: string, x: number, top: number, color: string) {
  const v = String(value || '').trim();
  if (!v) return;
  if (v === '∞') {
    drawInfinity(ctx, x, top, color);
    return;
  }
  const r = fit(ctx, v, { weight: 800, max: 62, min: 30, maxW: COLW, maxLines: 2 });
  ctx.fillStyle = color;
  r.lines.forEach((ln, i) => ctx.fillText(ln, x, top + r.size * 0.8 + i * r.size * 1.0));
}

function drawRich(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return;
  let size = 27;
  let widths: number[] = [];
  const measure = (s: number) => {
    let tot = 0;
    widths = words.map((w) => {
      font(ctx, /\d/.test(w) ? 800 : 400, s);
      const ww = ctx.measureText(w).width;
      tot += ww;
      return ww;
    });
    font(ctx, 400, s);
    tot += ctx.measureText(' ').width * (words.length - 1);
    return tot;
  };
  while (size > 18 && measure(size) > COLW) size -= 1;
  measure(size);
  font(ctx, 400, size);
  const space = ctx.measureText(' ').width;
  ctx.fillStyle = color;
  let cx = x;
  words.forEach((w, i) => {
    font(ctx, /\d/.test(w) ? 800 : 400, size);
    ctx.fillText(w, cx, y);
    cx += widths[i] + space;
  });
}

function drawFooter(ctx: CanvasRenderingContext2D, state: WrappedState, accent: string, cardBg: string) {
  const cx = 73;
  const cy = 1233;
  const r = 37;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  const ini = getInitials(state.name);
  font(ctx, 800, ini.length > 1 ? 28 : 32);
  ctx.fillStyle = cardBg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ini, cx, cy + 1);
  ctx.textBaseline = 'alphabetic';

  const url = String(state.link || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '')
    .toUpperCase();
  if (url) {
    const f = fit(ctx, url, { weight: 700, max: 32, min: 18, maxW: 560, maxLines: 1 });
    ctx.fillStyle = accent;
    ctx.textAlign = 'right';
    ctx.fillText(f.lines[0], 753, cy + 11);
  }
  ctx.textAlign = 'left';
}

function drawCardBase(ctx: CanvasRenderingContext2D, state: WrappedState, idx: 0 | 1, x: number, y: number) {
  const c = idx === 0 ? state.c1 : state.c2;
  const t = THEMES[c.theme];
  ctx.save();
  ctx.translate(x, y);
  roundRect(ctx, 0, 0, CW, CH, 6);
  ctx.fillStyle = t.card;
  ctx.fill();
  ctx.clip();
  ctx.drawImage(buildSwirl(c.theme, c.seed), 0, 0);
  return t;
}

const COLLAGE: Record<number, Array<[number, number, number]>> = {
  1: [[185.5, 72, 420]],
  2: [
    [130, 70, 280],
    [381, 250, 280],
  ],
  3: [
    [120, 50, 240],
    [431, 110, 240],
    [275, 300, 240],
  ],
  4: [
    [228, 44, 225],
    [468, 109, 225],
    [99, 262, 225],
    [341, 322, 225],
  ],
};

function drawCard1(ctx: CanvasRenderingContext2D, state: WrappedState, media: LoadedMedia, accent: string, cardBg: string) {
  const c = state.c1;
  const S = 460;
  const px = (CW - S) / 2;
  const py = 57;
  const src = portraitSource(state, media);
  if (src) drawCover(ctx, src, px, py, S);
  else drawMonogram(ctx, state.name, px, py, S);

  drawLabel(ctx, c.listA.label, L, 634, accent);
  drawLabel(ctx, c.listB.label, R, 634, accent);
  drawList(ctx, c.listA.items, L, 660, 928, accent);
  drawList(ctx, c.listB.items, R, 660, 928, accent);
  drawLabel(ctx, c.statA.label, L, 974, accent);
  drawLabel(ctx, c.statB.label, R, 974, accent);
  drawBigValue(ctx, c.statA.value, L, 998, accent);
  drawBigValue(ctx, c.statB.value, R, 998, accent);
  drawFooter(ctx, state, accent, cardBg);
}

function drawCard2(ctx: CanvasRenderingContext2D, state: WrappedState, media: LoadedMedia, accent: string, cardBg: string) {
  const c = state.c2;
  let imgs: Array<HTMLImageElement | HTMLCanvasElement> = media.collage.filter(Boolean);
  const pSrc = portraitSource(state, media);
  if (!imgs.length && pSrc) imgs = [pSrc];
  if (imgs.length) {
    COLLAGE[imgs.length].forEach(([x, y, s], i) => drawCover(ctx, imgs[i], x, y, s));
  } else {
    const [x, y, s] = COLLAGE[1][0];
    drawMonogram(ctx, state.name, x, y, s);
  }

  const pos: Array<[number, number]> = [
    [L, 735],
    [R, 735],
    [L, 1000],
    [R, 1000],
  ];
  c.blocks.forEach((b, i) => {
    const [x, y] = pos[i];
    drawLabel(ctx, b.label, x, y, accent);
    let last = y + 8;
    const v = String(b.value || '').trim();
    if (v) {
      const r = fit(ctx, v, { weight: 800, max: 46, min: 28, maxW: COLW, maxLines: 2 });
      ctx.fillStyle = accent;
      r.lines.forEach((ln, j) => {
        last = y + 18 + r.size * 0.8 + j * r.size * 1.02;
        ctx.fillText(ln, x, last);
      });
    }
    drawRich(ctx, b.sub, x, last + 48, accent);
  });
  drawFooter(ctx, state, accent, cardBg);
}

function drawCard(ctx: CanvasRenderingContext2D, state: WrappedState, media: LoadedMedia, idx: 0 | 1, x: number, y: number) {
  const t = drawCardBase(ctx, state, idx, x, y);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (idx === 0) drawCard1(ctx, state, media, t.accent, t.card);
  else drawCard2(ctx, state, media, t.accent, t.card);
  ctx.restore();
}

function drawHeader(ctx: CanvasRenderingContext2D, state: WrappedState) {
  ctx.save();
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(84, 126);
  ctx.lineTo(60, 150);
  ctx.lineTo(84, 174);
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(986, 140);
  ctx.lineTo(998, 140);
  ctx.lineTo(1014, 125);
  ctx.lineTo(1014, 175);
  ctx.lineTo(998, 160);
  ctx.lineTo(986, 160);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1014, 150, 18, -0.95, 0.95);
  ctx.stroke();

  const head = String(state.header || '').trim();
  const nm = String(state.name || '').trim();
  const eqW = 31;
  const gap = 18;
  let size = 38;
  let w1 = 0;
  let w2 = 0;
  let nameText = nm ? ` · ${nm}` : '';

  for (; size >= 24; size -= 2) {
    font(ctx, 700, size);
    w1 = ctx.measureText(head).width;
    font(ctx, 400, size);
    w2 = nameText ? ctx.measureText(nameText).width : 0;
    if (eqW + gap + w1 + w2 <= 800) break;
  }

  if (eqW + gap + w1 + w2 > 800 && nameText) {
    font(ctx, 400, size);
    nameText = ellipsize(ctx, nameText, Math.max(60, 800 - eqW - gap - w1));
    w2 = ctx.measureText(nameText).width;
  }

  let x = 540 - (eqW + gap + w1 + w2) / 2;
  const base = 150 + size * 0.36;
  [0.62, 1, 0.42].forEach((h, i) => {
    const bh = size * 0.9 * h;
    ctx.fillRect(x + i * 12, base - bh, 7, bh);
  });
  x += eqW + gap;
  font(ctx, 700, size);
  ctx.fillText(head, x, base);
  if (nameText) {
    font(ctx, 400, size);
    ctx.fillText(nameText, x + w1, base);
  }
  ctx.restore();
}

function drawTitle(ctx: CanvasRenderingContext2D, state: WrappedState, idx: 0 | 1) {
  const c = idx === 0 ? state.c1 : state.c2;
  const t = THEMES[c.theme];
  const text = String(c.title || '').trim();
  if (!text) return;
  const r = fit(ctx, text, {
    weight: 600,
    fam: 'display',
    stretch: 'expanded',
    max: 62,
    min: 34,
    maxW: 960,
    maxLines: 1,
  });
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '-1px';
  }
  ctx.fillStyle = t.accent;
  ctx.textAlign = 'center';
  ctx.fillText(r.lines[0], 540, 312);
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  }
}

function drawGlow(ctx: CanvasRenderingContext2D, glow: [string, string, string]) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const R0 = 900;
  const k = 0.5;
  const offs = [-270, 0, 270];
  const dy = [14, -6, 14];
  glow.forEach((c, i) => {
    ctx.save();
    ctx.translate(540 + offs[i], 1838 + dy[i] + R0 * k);
    ctx.scale(1, k);
    const g = ctx.createRadialGradient(0, 0, R0 - 150, 0, 0, R0 + 90);
    g.addColorStop(0, rgba(c, 0.1));
    g.addColorStop(0.6, rgba(c, 0.85));
    g.addColorStop(0.78, rgba(c, 0.3));
    g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R0 + 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

export function renderWrappedCanvasForCard(
  canvas: HTMLCanvasElement,
  state: WrappedState,
  cardIndex: 0 | 1,
  media: LoadedMedia,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const H = state.format === 'story' ? 1920 : CARD_EXPORT_H;
  if (canvas.width !== 1080 || canvas.height !== H) {
    canvas.width = 1080;
    canvas.height = H;
  }

  if (state.format === 'story') {
    const W = 1080;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#151515';
    ctx.fillRect(0, 0, W, 1920);
    const v = ctx.createRadialGradient(540, 820, 80, 540, 820, 1150);
    v.addColorStop(0, 'rgba(255,255,255,0.05)');
    v.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, 1920);

    const other: 0 | 1 = cardIndex === 0 ? 1 : 0;
    const peekX = cardIndex === 0 ? CARD_X + CW + 42 : CARD_X - 42 - CW;
    ctx.save();
    ctx.globalAlpha = 0.85;
    drawCardBase(ctx, state, other, peekX, CARD_Y);
    ctx.restore();
    ctx.restore();

    drawCard(ctx, state, media, cardIndex, CARD_X, CARD_Y);
    drawHeader(ctx, state);
    drawTitle(ctx, state, cardIndex);
    [0, 1].forEach((i) => {
      ctx.fillStyle = i === cardIndex ? '#ffffff' : '#4a4a4a';
      ctx.beginPath();
      ctx.arc(520 + i * 40, 1712, 10, 0, Math.PI * 2);
      ctx.fill();
    });
    const activeTheme = THEMES[(cardIndex === 0 ? state.c1 : state.c2).theme];
    drawGlow(ctx, activeTheme.glow);
    grain(ctx, W, 1920, 0.16);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 1080, CARD_EXPORT_H);
    ctx.save();
    ctx.scale(1080 / CW, 1080 / CW);
    drawCard(ctx, state, media, cardIndex, 0, 0);
    ctx.restore();
    grain(ctx, 1080, CARD_EXPORT_H, 0.14);
  }
}

export function renderWrappedCanvas(
  canvas: HTMLCanvasElement,
  state: WrappedState,
  media: LoadedMedia,
): void {
  renderWrappedCanvasForCard(canvas, state, state.active, media);
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Failed to load image'));
    img.src = src;
  });
}

export function toGrayscaleCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  const a = d.data;
  for (let p = 0; p < a.length; p += 4) {
    const v = (0.299 * a[p] + 0.587 * a[p + 1] + 0.114 * a[p + 2] - 128) * 1.12 + 132;
    a[p] = a[p + 1] = a[p + 2] = v;
  }
  x.putImageData(d, 0, 0);
  return c;
}

export async function fileToDataUrl(file: File, maxDim: number): Promise<string> {
  const u = URL.createObjectURL(file);
  try {
    const img = await loadImage(u);
    const s = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * s));
    c.height = Math.max(1, Math.round(img.naturalHeight * s));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(u);
  }
}
