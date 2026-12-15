import fs from 'node:fs';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}
function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const W = 32, H = 37, SS = 4, SW = W * SS, SH = H * SS;

function createPin(bgHex, bdHex) {
  const buf = new Uint8ClampedArray(SW * SH * 4);
  const bg = hexToRgb(bgHex), bd = hexToRgb(bdHex);
  function insidePin(x, y, inset = 0) {
    const x1 = 2 + inset, x2 = 30 - inset, y1 = 2 + inset, y2 = 29 - inset, r = Math.max(0.5, 3.5 - inset * 0.5);
    let inR = false;
    if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
      inR = true;
      if (x < x1 + r && y < y1 + r) inR = Math.hypot(x - (x1 + r), y - (y1 + r)) <= r;
      else if (x > x2 - r && y < y1 + r) inR = Math.hypot(x - (x2 - r), y - (y1 + r)) <= r;
      else if (x < x1 + r && y > y2 - r) inR = Math.hypot(x - (x1 + r), y - (y2 - r)) <= r;
      else if (x > x2 - r && y > y2 - r) inR = Math.hypot(x - (x2 - r), y - (y2 - r)) <= r;
    }
    if (inR) return true;
    const tipY = 35.5 - inset * 1.4, halfBase = 5.5 - inset * 0.9;
    if (y >= y2 - 1 && y <= tipY) {
      const t = (y - (y2 - 1)) / Math.max(0.1, tipY - (y2 - 1));
      if (Math.abs(x - 16) <= halfBase * (1 - t)) return true;
    }
    return false;
  }
  for (let py = 0; py < SH; py++) {
    const y = (py + 0.5) / SS;
    for (let px = 0; px < SW; px++) {
      const x = (px + 0.5) / SS, i = (py * SW + px) * 4;
      if (insidePin(x, y, 2.0)) {
        const g = (y - 4) / 25;
        buf[i] = Math.min(255, Math.max(0, bg[0] - g * 12));
        buf[i + 1] = Math.min(255, Math.max(0, bg[1] - g * 10));
        buf[i + 2] = Math.min(255, Math.max(0, bg[2] - g * 8));
        buf[i + 3] = 255;
      } else if (insidePin(x, y, 0)) {
        buf[i] = bd[0]; buf[i + 1] = bd[1]; buf[i + 2] = bd[2]; buf[i + 3] = 255;
      }
    }
  }
  return {
    rect(x, y, w, h, hex) {
      const c = hexToRgb(hex);
      for (let py = Math.max(0, Math.floor(y * SS)); py < Math.min(SH, Math.ceil((y + h) * SS)); py++)
        for (let px = Math.max(0, Math.floor(x * SS)); px < Math.min(SW, Math.ceil((x + w) * SS)); px++) {
          const i = (py * SW + px) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
        }
    },
    circle(cx, cy, r, hex) {
      const c = hexToRgb(hex);
      for (let py = Math.max(0, Math.floor((cy - r) * SS)); py < Math.min(SH, Math.ceil((cy + r) * SS)); py++) {
        const y = (py + 0.5) / SS;
        for (let px = Math.max(0, Math.floor((cx - r) * SS)); px < Math.min(SW, Math.ceil((cx + r) * SS)); px++) {
          if (Math.hypot((px + 0.5) / SS - cx, y - cy) <= r) {
            const i = (py * SW + px) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
          }
        }
      }
    },
    ring(cx, cy, rOuter, rInner, hex, angleFilter = null) {
      const c = hexToRgb(hex);
      for (let py = Math.max(0, Math.floor((cy - rOuter) * SS)); py < Math.min(SH, Math.ceil((cy + rOuter) * SS)); py++) {
        const y = (py + 0.5) / SS;
        for (let px = Math.max(0, Math.floor((cx - rOuter) * SS)); px < Math.min(SW, Math.ceil((cx + rOuter) * SS)); px++) {
          const x = (px + 0.5) / SS;
          const d = Math.hypot(x - cx, y - cy);
          if (d <= rOuter && d >= rInner) {
            if (angleFilter && !angleFilter(Math.atan2(y - cy, x - cx))) continue;
            const i = (py * SW + px) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
          }
        }
      }
    },
    poly(pts, hex) {
      const c = hexToRgb(hex);
      for (let py = 0; py < SH; py++) {
        const y = (py + 0.5) / SS;
        for (let px = 0; px < SW; px++) {
          const x = (px + 0.5) / SS; let ins = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
            if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
          }
          if (ins) { const i = (py * SW + px) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255; }
        }
      }
    },
    toPng() {
      const out = Buffer.alloc(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * SW + (x * SS + sx)) * 4, pa = buf[i + 3] / 255;
          r += buf[i] * pa; g += buf[i + 1] * pa; b += buf[i + 2] * pa; a += pa;
        }
        const oi = (y * W + x) * 4;
        if (a > 0) { out[oi] = Math.round(r / a); out[oi + 1] = Math.round(g / a); out[oi + 2] = Math.round(b / a); out[oi + 3] = Math.round((a / (SS * SS)) * 255); }
      }
      return encodePng(W, H, out);
    },
  };
}

fs.mkdirSync('c:/karta/ikone/17', { recursive: true });

// 0.png: престоница (царско-пурпурна чиода са златном круном и крстом/орлом)
{
  const c = createPin('#f6e6f0', '#6e1948');
  // Base band of imperial crown
  c.rect(8.0, 19.6, 16.0, 3.6, '#b88214');
  c.rect(8.6, 20.4, 14.8, 1.8, '#e3b23c');
  // Crown peaks
  c.poly([
    [8.0, 19.6], [7.2, 11.4], [11.6, 15.6],
    [16.0, 9.2], [20.4, 15.6], [24.8, 11.4],
    [24.0, 19.6]
  ], '#c9931b');
  // Inner gold highlight
  c.poly([
    [9.2, 19.0], [8.8, 13.5], [12.0, 16.8],
    [16.0, 11.2], [20.0, 16.8], [23.2, 13.5],
    [22.8, 19.0]
  ], '#ebb93f');
  // Jewels / tips
  c.circle(7.4, 11.0, 1.3, '#6e1948');
  c.circle(16.0, 8.8, 1.5, '#6e1948');
  c.circle(24.6, 11.0, 1.3, '#6e1948');
  c.circle(12.2, 21.3, 0.9, '#6e1948');
  c.circle(16.0, 21.3, 1.0, '#6e1948');
  c.circle(19.8, 21.3, 0.9, '#6e1948');
  fs.writeFileSync('c:/karta/ikone/17/0.png', c.toPng());
}

// 1.png: град / насеље (теракота-пешчана чиода са античким градом, куполом и бедемом)
{
  const c = createPin('#faebdc', '#a34822');
  // Back basilica/dome + buildings
  c.circle(16.0, 13.2, 4.2, '#b85328');
  c.rect(11.8, 13.2, 8.4, 6.2, '#8c3b19');
  // Left & right city houses with terracotta roofs
  c.rect(7.2, 15.0, 5.2, 8.2, '#a34822');
  c.poly([[6.6, 15.0], [9.8, 11.8], [13.0, 15.0]], '#6e2b10');
  c.rect(19.6, 15.0, 5.2, 8.2, '#a34822');
  c.poly([[19.0, 15.0], [22.2, 11.8], [25.4, 15.0]], '#6e2b10');
  // Foreground city wall + gate arch
  c.rect(7.0, 18.8, 18.0, 4.8, '#6e2b10');
  c.circle(16.0, 21.2, 2.0, '#faebdc');
  c.rect(14.0, 21.2, 4.0, 2.4, '#faebdc');
  // Windows
  c.rect(8.8, 16.4, 1.6, 1.6, '#faebdc');
  c.rect(21.6, 16.4, 1.6, 1.6, '#faebdc');
  fs.writeFileSync('c:/karta/ikone/17/1.png', c.toPng());
}

// 2.png: палата / храм / арена (мермерно-бордо чиода са античким храмом)
{
  const c = createPin('#f6e4e4', '#851d24');
  // Pediment (тимпанон)
  c.poly([[6.8, 12.2], [16.0, 7.2], [25.2, 12.2]], '#631318');
  c.poly([[10.2, 11.5], [16.0, 8.6], [21.8, 11.5]], '#d99a9e');
  // Architrave & stylobate
  c.rect(7.2, 12.2, 17.6, 1.8, '#631318');
  c.rect(7.0, 22.0, 18.0, 2.2, '#631318');
  // 4 fluted columns
  c.rect(8.6, 14.0, 2.3, 8.0, '#851d24');
  c.rect(12.8, 14.0, 2.3, 8.0, '#851d24');
  c.rect(16.9, 14.0, 2.3, 8.0, '#851d24');
  c.rect(21.1, 14.0, 2.3, 8.0, '#851d24');
  fs.writeFileSync('c:/karta/ikone/17/2.png', c.toPng());
}

// 3.png: пут / мост / аквадукт (камено-златна чиода са двоспратним римским аквадуктом/мостом)
{
  const c = createPin('#f5efe0', '#87621d');
  // Top deck
  c.rect(6.4, 10.6, 19.2, 2.2, '#5e4210');
  // Main stone body
  c.rect(6.8, 12.8, 18.4, 10.8, '#87621d');
  // 3 classic Roman arches cut out in background color
  for (const cx of [10.4, 16.0, 21.6]) {
    c.circle(cx, 17.8, 2.1, '#f5efe0');
    c.rect(cx - 2.1, 17.8, 4.2, 5.8, '#f5efe0');
  }
  // Upper smaller stone cornice line
  c.rect(6.4, 14.2, 19.2, 1.0, '#5e4210');
  // Water / road base line
  c.rect(6.8, 23.2, 18.4, 1.4, '#3b7ea1');
  fs.writeFileSync('c:/karta/ikone/17/3.png', c.toPng());
}

// 4.png: лимес / каструм / утврђење (челично-бронзана чиода са кулом и грудобраном)
{
  const c = createPin('#e5e9ed', '#374756');
  // Tower shaft
  c.rect(10.0, 11.4, 12.0, 12.6, '#374756');
  // Battlements (мерлони)
  c.rect(8.6, 8.2, 3.2, 3.6, '#232f3a');
  c.rect(14.4, 8.2, 3.2, 3.6, '#232f3a');
  c.rect(20.2, 8.2, 3.2, 3.6, '#232f3a');
  c.rect(8.6, 11.2, 14.8, 1.8, '#232f3a');
  // Side limes walls extending left & right
  c.rect(6.2, 17.8, 4.0, 6.2, '#506478');
  c.rect(21.8, 17.8, 4.0, 6.2, '#506478');
  // Arched fortress gate + arrow slit
  c.circle(16.0, 20.6, 2.2, '#e5e9ed');
  c.rect(13.8, 20.6, 4.4, 3.4, '#e5e9ed');
  c.rect(15.2, 14.2, 1.6, 3.0, '#e5e9ed');
  fs.writeFileSync('c:/karta/ikone/17/4.png', c.toPng());
}

// 5.png: цар (место рођења) (пурпурно-златна чиода са ловоровим венцем и царским профилом/звездом)
{
  const c = createPin('#f2e6fa', '#59207a');
  // Golden laurel wreath (open at top)
  c.ring(16.0, 16.2, 8.4, 5.6, '#b88414', (a) => !(a > -1.95 && a < -1.19));
  // Leaves accent dots around wreath
  const leafAngles = [-2.3, -2.75, 3.05, 2.55, 2.05, 1.1, 0.55, 0.05, -0.4, -0.85];
  for (const a of leafAngles) {
    c.circle(16.0 + Math.cos(a) * 7.0, 16.2 + Math.sin(a) * 7.0, 1.35, '#dfa824');
  }
  // Imperial purple medallion in center
  c.circle(16.0, 16.2, 4.3, '#59207a');
  // Gold bust/star emblem inside medallion
  c.circle(16.0, 14.8, 1.8, '#f5d061');
  c.poly([[12.8, 19.6], [14.2, 16.8], [17.8, 16.8], [19.2, 19.6]], '#f5d061');
  fs.writeFileSync('c:/karta/ikone/17/5.png', c.toPng());
}

// 6.png: рудник / терме / остало (маслинасто-бронзана чиода са античком амфором / термалним извором)
{
  const c = createPin('#e6f0e6', '#375e3c');
  // Amphora body
  c.circle(16.0, 16.8, 4.6, '#375e3c');
  c.poly([[12.4, 18.6], [19.6, 18.6], [17.4, 23.6], [14.6, 23.6]], '#375e3c');
  // Neck & rim
  c.rect(14.2, 9.2, 3.6, 4.2, '#244028');
  c.rect(12.6, 8.2, 6.8, 1.6, '#244028');
  // Handles
  c.ring(12.2, 13.4, 2.6, 1.3, '#244028');
  c.ring(19.8, 13.4, 2.6, 1.3, '#244028');
  // Decorative gold band on amphora
  c.rect(11.8, 16.0, 8.4, 1.8, '#d4a238');
  fs.writeFileSync('c:/karta/ikone/17/6.png', c.toPng());
}

console.log('Generated 7 icons for theme 17 in c:/karta/ikone/17/0.png .. 6.png');
