import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();

// Palette: Sky Blue, Emerald, Golden Orange, Coral Red — ZERO purple.
const SKY = [14, 165, 233];       // #0EA5E9
const EMERALD = [16, 185, 129];   // #10B981
const AMBER = [245, 158, 11];     // #F59E0B
const CORAL = [244, 63, 94];      // #F43F5E
const SLATE = [15, 23, 42];       // #0F172A
const WHITE = [255, 255, 255];

const SKY_MIST = [240, 249, 255];   // #F0F9FF
const MINT_MIST = [236, 253, 245];  // #ECFDF5
const PEACH_MIST = [255, 247, 237]; // #FFF7ED

// Minimal PNG encoder (RGBA 8-bit) using Node's built-in zlib.
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, {level: 9});
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpColor(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function blendPixel(buf, idx, r, g, b, a) {
  if (a <= 0) return;
  const srcA = clamp01(a);
  const dstR = buf[idx];
  const dstG = buf[idx + 1];
  const dstB = buf[idx + 2];
  const dstA = buf[idx + 3] / 255;

  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 1e-6) {
    buf[idx] = buf[idx + 1] = buf[idx + 2] = buf[idx + 3] = 0;
    return;
  }
  buf[idx] = Math.round((r * srcA + dstR * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + dstG * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + dstB * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

// Signed distance to a rounded box centered at (cx, cy) with half-sizes (hx, hy) and corner radius r.
function sdRoundedBox(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - hx + r;
  const qy = Math.abs(py - cy) - hy + r;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  );
}

// Signed distance to a segment from (ax, ay) to (bx, by).
function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay || 1;
  const h = clamp01((pax * bax + pay * bay) / denom);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

// Signed distance to an arc centered at (cx, cy) of radius R between angles a0 and a1 (radians), with stroke half-width w.
function sdArc(px, py, cx, cy, R, a0, a1, w) {
  const dx = px - cx;
  const dy = py - cy;
  let ang = Math.atan2(dy, dx);
  // Normalize relative to midpoint of [a0, a1].
  const mid = (a0 + a1) * 0.5;
  const halfSpan = Math.abs(a1 - a0) * 0.5;
  while (ang - mid > Math.PI) ang -= Math.PI * 2;
  while (ang - mid < -Math.PI) ang += Math.PI * 2;

  if (Math.abs(ang - mid) <= halfSpan) {
    return Math.abs(Math.hypot(dx, dy) - R) - w;
  }
  const x0 = cx + Math.cos(a0) * R;
  const y0 = cy + Math.sin(a0) * R;
  const x1 = cx + Math.cos(a1) * R;
  const y1 = cy + Math.sin(a1) * R;
  return Math.min(Math.hypot(px - x0, py - y0), Math.hypot(px - x1, py - y1)) - w;
}

// Signed distance to triangle (ax,ay), (bx,by), (cx,cy) with rounded corners r.
function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay;
  const e1x = cx - bx, e1y = cy - by;
  const e2x = ax - cx, e2y = ay - cy;

  const v0x = px - ax, v0y = py - ay;
  const v1x = px - bx, v1y = py - by;
  const v2x = px - cx, v2y = py - cy;

  const t0 = clamp01((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y));
  const t1 = clamp01((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y));
  const t2 = clamp01((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y));

  const pq0x = v0x - e0x * t0, pq0y = v0y - e0y * t0;
  const pq1x = v1x - e1x * t1, pq1y = v1y - e1y * t1;
  const pq2x = v2x - e2x * t2, pq2y = v2y - e2y * t2;

  const s = Math.sign(e0x * e2y - e0y * e2x);
  const d0 = pq0x * pq0x + pq0y * pq0y;
  const d1 = pq1x * pq1x + pq1y * pq1y;
  const d2 = pq2x * pq2x + pq2y * pq2y;

  const s0 = s * (v0x * e0y - v0y * e0x);
  const s1 = s * (v1x * e1y - v1y * e1x);
  const s2 = s * (v2x * e2y - v2y * e2x);

  const minD = Math.min(d0, d1, d2);
  const minS = Math.min(s0, s1, s2);
  return -Math.sqrt(minD) * (minS > 0 ? 1 : -1);
}

// Fill soft sky-mint-peach gradient background.
function drawLightGradientBg(buf, width, height, c1 = SKY_MIST, c2 = MINT_MIST, c3 = PEACH_MIST) {
  for (let y = 0; y < height; y++) {
    const ny = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const nx = x / Math.max(1, width - 1);
      const t = clamp01(nx * 0.55 + ny * 0.45);
      const col =
        t < 0.5
          ? lerpColor(c1, c2, t * 2)
          : lerpColor(c2, c3, (t - 0.5) * 2);
      // Subtle radial glow near center-top.
      const dx = nx - 0.35;
      const dy = ny - 0.3;
      const glow = Math.exp(-(dx * dx + dy * dy) * 5.0) * 0.25;
      const idx = (y * width + x) * 4;
      buf[idx] = Math.round(col[0] + (255 - col[0]) * glow);
      buf[idx + 1] = Math.round(col[1] + (255 - col[1]) * glow);
      buf[idx + 2] = Math.round(col[2] + (255 - col[2]) * glow);
      buf[idx + 3] = 255;
    }
  }
}

/**
 * Draw the crisp AltStream Play-Wave emblem centered at (cx, cy) with outer radius R.
 * Features:
 * - Optional frosted white squircle card behind the emblem
 * - 4 vibrant sweeping stream wave arcs: Sky Blue (#0EA5E9), Emerald (#10B981),
 *   Golden Orange (#F59E0B), Coral Red (#F43F5E)
 * - Bold rounded central Play triangle with Sky -> Emerald gradient + inner highlight
 */
function drawAltStreamEmblem(buf, width, height, cx, cy, R, options = {}) {
  const {withCard = true, cardColor = WHITE, cardAlpha = 0.94, aa = 1.4} = options;

  // Bounding box to avoid looping over empty pixels on huge canvases.
  const pad = Math.ceil(R * 1.25);
  const xMin = Math.max(0, Math.floor(cx - pad));
  const xMax = Math.min(width - 1, Math.ceil(cx + pad));
  const yMin = Math.max(0, Math.floor(cy - pad));
  const yMax = Math.min(height - 1, Math.ceil(cy + pad));

  // Triangle vertices (slightly shifted right visually for optical center).
  const triShift = R * 0.04;
  const ax = cx - R * 0.16 + triShift;
  const ay = cy - R * 0.26;
  const bx = cx - R * 0.16 + triShift;
  const by = cy + R * 0.26;
  const tx = cx + R * 0.29 + triShift;
  const ty = cy;
  const triRadius = R * 0.055;

  const arcCenterX = cx - R * 0.02;
  const arcCenterY = cy;

  const waves = [
    // Outer sweeping arcs around the play core
    {r: R * 0.72, a0: -2.42, a1: -0.72, w: R * 0.068, c0: CORAL, c1: AMBER},
    {r: R * 0.72, a0: 0.72, a1: 2.42, w: R * 0.068, c0: EMERALD, c1: SKY},
    {r: R * 0.52, a0: -0.92, a1: 0.92, w: R * 0.066, c0: AMBER, c1: CORAL},
    {r: R * 0.52, a0: Math.PI - 0.92, a1: Math.PI + 0.92, w: R * 0.066, c0: SKY, c1: EMERALD},
  ];

  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * width + x) * 4;

      if (withCard) {
        const cardDist = sdRoundedBox(px, py, cx, cy, R * 0.96, R * 0.96, R * 0.30);
        // Soft sky-tinted drop shadow
        if (cardDist > -aa && cardDist < R * 0.18) {
          const shadowDist = sdRoundedBox(px, py - R * 0.03, cx, cy, R * 0.96, R * 0.96, R * 0.30);
          if (shadowDist > 0) {
            const sAlpha = Math.exp(-shadowDist / (R * 0.065)) * 0.14;
            blendPixel(buf, idx, 14, 116, 144, sAlpha);
          }
        }
        const cardCov = smoothstep(aa, -aa, cardDist);
        if (cardCov > 0) {
          // Subtle inner sheen on card
          const sheenT = clamp01(((px - (cx - R)) + (py - (cy - R))) / (4 * R));
          const c = lerpColor(cardColor, [240, 249, 255], sheenT * 0.45);
          blendPixel(buf, idx, c[0], c[1], c[2], cardCov * cardAlpha);

          // Crisp hairline border
          const borderCov =
            smoothstep(aa, -aa, Math.abs(cardDist + R * 0.012) - R * 0.012);
          if (borderCov > 0) {
            blendPixel(buf, idx, 255, 255, 255, borderCov * 0.9);
          }
        }
      }

      // Draw stream wave arcs
      for (const wave of waves) {
        const d = sdArc(px, py, arcCenterX, arcCenterY, wave.r, wave.a0, wave.a1, wave.w);
        const cov = smoothstep(aa, -aa, d);
        if (cov > 0) {
          let ang = Math.atan2(py - arcCenterY, px - arcCenterX);
          const mid = (wave.a0 + wave.a1) * 0.5;
          while (ang - mid > Math.PI) ang -= Math.PI * 2;
          while (ang - mid < -Math.PI) ang += Math.PI * 2;
          const t = clamp01((ang - wave.a0) / (wave.a1 - wave.a0));
          const col = lerpColor(wave.c0, wave.c1, t);
          blendPixel(buf, idx, col[0], col[1], col[2], cov);
        }
      }

      // Central rounded Play triangle (Sky Blue -> Emerald gradient)
      const triDist = sdTriangle(px, py, ax, ay, bx, by, tx, ty) - triRadius;
      const triCov = smoothstep(aa, -aa, triDist);
      if (triCov > 0) {
        const t = clamp01((px - ax) / (tx - ax) * 0.65 + (py - ay) / (by - ay) * 0.35);
        const col = lerpColor(SKY, EMERALD, t);
        blendPixel(buf, idx, col[0], col[1], col[2], triCov);
      }
    }
  }
}

// Smooth SDF stroke wordmark renderer for "AltStream"
// Each glyph is defined on a 10x14 normalized grid with line segments and arcs.
const VECTOR_GLYPHS = {
  A: {
    w: 9.5,
    segs: [
      [1.0, 13.0, 4.75, 1.5],
      [4.75, 1.5, 8.5, 13.0],
      [2.2, 9.2, 7.3, 9.2],
    ],
  },
  l: {
    w: 3.4,
    segs: [[1.7, 1.2, 1.7, 13.0]],
  },
  t: {
    w: 5.6,
    segs: [
      [2.6, 2.2, 2.6, 11.4],
      [0.8, 5.2, 4.6, 5.2],
    ],
    arcs: [[4.0, 11.4, 1.4, Math.PI * 0.45, Math.PI]],
  },
  S: {
    w: 8.4,
    arcs: [
      [4.2, 4.3, 2.8, Math.PI * 0.5, Math.PI * 1.85],
      [4.2, 9.9, 2.9, -Math.PI * 0.5, Math.PI * 0.85],
    ],
  },
  r: {
    w: 5.4,
    segs: [[1.6, 5.2, 1.6, 13.0]],
    arcs: [[3.6, 7.2, 2.0, Math.PI, Math.PI * 1.85]],
  },
  e: {
    w: 8.0,
    segs: [[1.4, 9.0, 6.7, 9.0]],
    arcs: [[4.1, 9.1, 3.0, 0.28, Math.PI * 1.98]],
  },
  a: {
    w: 8.0,
    segs: [[6.6, 5.4, 6.6, 13.0]],
    arcs: [[3.9, 9.2, 2.9, 0, Math.PI * 2]],
  },
  m: {
    w: 11.2,
    segs: [
      [1.5, 5.2, 1.5, 13.0],
      [5.6, 7.0, 5.6, 13.0],
      [9.7, 7.0, 9.7, 13.0],
    ],
    arcs: [
      [3.55, 7.2, 2.05, Math.PI, Math.PI * 2],
      [7.65, 7.2, 2.05, Math.PI, Math.PI * 2],
    ],
  },
};

function drawWordmark(buf, width, height, text, centerX, topY, unitScale, color = SLATE) {
  const strokeW = unitScale * 0.92;
  const charGap = unitScale * 1.1;
  const chars = [...text];
  const totalW =
    chars.reduce((acc, ch) => acc + (VECTOR_GLYPHS[ch]?.w ?? 5) * unitScale, 0) +
    charGap * (chars.length - 1);
  let cursorX = centerX - totalW / 2;
  const aa = Math.max(0.9, unitScale * 0.35);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const g = VECTOR_GLYPHS[ch];
    const isStreamPart = i >= 3; // "Alt" in Deep Slate, "Stream" in Sky -> Emerald
    const col = isStreamPart
      ? lerpColor(SKY, EMERALD, clamp01((i - 3) / 5))
      : color;

    if (g) {
      const gw = g.w * unitScale;
      const gh = 14.5 * unitScale;
      const x0 = Math.max(0, Math.floor(cursorX - strokeW - 2));
      const x1 = Math.min(width - 1, Math.ceil(cursorX + gw + strokeW + 2));
      const y0 = Math.max(0, Math.floor(topY - strokeW - 2));
      const y1 = Math.min(height - 1, Math.ceil(topY + gh + strokeW + 2));

      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const lx = (px + 0.5 - cursorX) / unitScale;
          const ly = (py + 0.5 - topY) / unitScale;
          let minD = 1e9;
          if (g.segs) {
            for (const [ax, ay, bx, by] of g.segs) {
              minD = Math.min(minD, sdSegment(lx, ly, ax, ay, bx, by) - 0.92);
            }
          }
          if (g.arcs) {
            for (const [acx, acy, ar, a0, a1] of g.arcs) {
              minD = Math.min(minD, sdArc(lx, ly, acx, acy, ar, a0, a1, 0.92));
            }
          }
          const dPx = minD * unitScale;
          const cov = smoothstep(aa, -aa, dPx);
          if (cov > 0) {
            blendPixel(buf, (py * width + px) * 4, col[0], col[1], col[2], cov);
          }
        }
      }
      cursorX += gw + charGap;
    } else {
      cursorX += 5 * unitScale + charGap;
    }
  }
}

function drawMonochromeNotificationIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const R = size * 0.42;
  const aa = Math.max(0.8, size / 48);

  const triShift = R * 0.04;
  const ax = cx - R * 0.16 + triShift;
  const ay = cy - R * 0.26;
  const bx = cx - R * 0.16 + triShift;
  const by = cy + R * 0.26;
  const tx = cx + R * 0.29 + triShift;
  const ty = cy;
  const triRadius = R * 0.06;

  const waves = [
    {r: R * 0.72, a0: -2.42, a1: -0.72, w: R * 0.075},
    {r: R * 0.72, a0: 0.72, a1: 2.42, w: R * 0.075},
    {r: R * 0.52, a0: -0.92, a1: 0.92, w: R * 0.072},
    {r: R * 0.52, a0: Math.PI - 0.92, a1: Math.PI + 0.92, w: R * 0.072},
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * size + x) * 4;
      let cov = smoothstep(aa, -aa, sdTriangle(px, py, ax, ay, bx, by, tx, ty) - triRadius);
      for (const wave of waves) {
        cov = Math.max(cov, smoothstep(aa, -aa, sdArc(px, py, cx - R * 0.02, cy, wave.r, wave.a0, wave.a1, wave.w)));
      }
      if (cov > 0) {
        blendPixel(buf, idx, 255, 255, 255, cov);
      }
    }
  }
  return encodePng(size, size, buf);
}

function writePng(relPath, width, height, buf) {
  const out = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(out), {recursive: true});
  fs.writeFileSync(out, encodePng(width, height, buf));
  console.log(`wrote ${relPath} (${width}x${height})`);
}

function writeRawPng(relPath, pngBuf) {
  const out = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(out), {recursive: true});
  fs.writeFileSync(out, pngBuf);
  console.log(`wrote ${relPath}`);
}

// 1. assets/icon.png (1024x1024 fallback app icon)
{
  const S = 1024;
  const buf = Buffer.alloc(S * S * 4);
  drawLightGradientBg(buf, S, S);
  drawAltStreamEmblem(buf, S, S, S * 0.5, S * 0.5, S * 0.38, {withCard: true, aa: 1.5});
  writePng('assets/icon.png', S, S, buf);
}

// 2. assets/adaptive_icon.png (1024x1024 transparent foreground safely inside 66% zone)
{
  const S = 1024;
  const buf = Buffer.alloc(S * S * 4);
  // Safe zone is 66% diameter (~338px radius). Emblem radius 315px stays comfortably inside!
  drawAltStreamEmblem(buf, S, S, S * 0.5, S * 0.5, S * 0.305, {withCard: true, aa: 1.5});
  writePng('assets/adaptive_icon.png', S, S, buf);
}

// 3. assets/adaptive_icon_background.png (1024x1024 bright sky-mint-peach gradient)
{
  const S = 1024;
  const buf = Buffer.alloc(S * S * 4);
  drawLightGradientBg(buf, S, S);
  writePng('assets/adaptive_icon_background.png', S, S, buf);
}

// 4. Bootsplash logos (transparent emblem + "AltStream" wordmark)
function makeSplashLogo(width, height) {
  const buf = Buffer.alloc(width * height * 4);
  const emblemR = Math.min(width, height) * 0.30;
  drawAltStreamEmblem(buf, width, height, width * 0.5, height * 0.40, emblemR, {
    withCard: true,
    aa: Math.max(1.0, width / 400),
  });
  const unitScale = width / 120;
  drawWordmark(buf, width, height, 'AltStream', width * 0.5, height * 0.755, unitScale);
  return encodePng(width, height, buf);
}

writeRawPng('assets/bootsplash/logo.png', makeSplashLogo(200, 200));
writeRawPng('assets/bootsplash/logo@1,5x.png', makeSplashLogo(300, 300));
writeRawPng('assets/bootsplash/logo@2x.png', makeSplashLogo(400, 400));
writeRawPng('assets/bootsplash/logo@3x.png', makeSplashLogo(600, 600));
writeRawPng('assets/bootsplash/logo@4x.png', makeSplashLogo(800, 800));

const densities = [
  ['mdpi', 288],
  ['hdpi', 432],
  ['xhdpi', 576],
  ['xxhdpi', 864],
  ['xxxhdpi', 1152],
];
for (const [density, size] of densities) {
  const png = makeSplashLogo(size, size);
  writeRawPng(`assets/bootsplash/android/drawable-${density}/bootsplash_logo.png`, png);
  for (const variant of ['white', 'blue', 'gray', 'tomato']) {
    writeRawPng(`assets/bootsplash/android/drawable-${density}/bootsplash_logo_${variant}.png`, png);
  }
  // Clean up old lavender variant PNG if present
  const oldLavender = path.join(ROOT, `assets/bootsplash/android/drawable-${density}/bootsplash_logo_lavender.png`);
  if (fs.existsSync(oldLavender)) fs.unlinkSync(oldLavender);
}

// 5. TV banners (320x180 light sky-mint-peach gradient + emblem + AltStream wordmark)
function makeTvBanner(c1, c2, c3) {
  const W = 320, H = 180;
  const buf = Buffer.alloc(W * H * 4);
  drawLightGradientBg(buf, W, H, c1, c2, c3);
  drawAltStreamEmblem(buf, W, H, 66, H * 0.5, 42, {withCard: true, aa: 1.1});
  drawWordmark(buf, W, H, 'AltStream', 208, H * 0.5 - 16, 2.25);
  return encodePng(W, H, buf);
}

writeRawPng('assets/tv-banner.png', makeTvBanner(SKY_MIST, MINT_MIST, PEACH_MIST));
writeRawPng('assets/tv-banners/tv_banner_white.png', makeTvBanner(SKY_MIST, MINT_MIST, PEACH_MIST));
writeRawPng('assets/tv-banners/tv_banner_blue.png', makeTvBanner([224, 242, 254], SKY_MIST, MINT_MIST));
writeRawPng('assets/tv-banners/tv_banner_gray.png', makeTvBanner([241, 245, 249], [226, 232, 240], SKY_MIST));
writeRawPng('assets/tv-banners/tv_banner_tomato.png', makeTvBanner([255, 228, 230], PEACH_MIST, SKY_MIST));
const oldTvLavender = path.join(ROOT, 'assets/tv-banners/tv_banner_lavender.png');
if (fs.existsSync(oldTvLavender)) fs.unlinkSync(oldTvLavender);

// 6. Notification icons (pure white silhouette on transparent background)
for (const [sub, sz] of [
  ['drawable', 36],
  ['drawable-mdpi', 24],
  ['drawable-hdpi', 36],
  ['drawable-xhdpi', 48],
  ['drawable-xxhdpi', 72],
  ['drawable-xxxhdpi', 96],
]) {
  writeRawPng(`assets/android/notification/${sub}/ic_notification.png`, drawMonochromeNotificationIcon(sz));
}

// 7. Update assets/bootsplash/manifest.json (bright light sky-mist background)
fs.writeFileSync(
  path.join(ROOT, 'assets/bootsplash/manifest.json'),
  JSON.stringify({background: '#F0F9FF', logo: {width: 200, height: 200}}, null, 2) + '\n',
);
console.log('updated assets/bootsplash/manifest.json');
