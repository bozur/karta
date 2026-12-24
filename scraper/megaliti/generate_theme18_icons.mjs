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
    line(x1, y1, x2, y2, thickness, hex) {
      const c = hexToRgb(hex);
      const half = thickness / 2;
      const minX = Math.max(0, Math.floor((Math.min(x1, x2) - half - 1) * SS));
      const maxX = Math.min(SW, Math.ceil((Math.max(x1, x2) + half + 1) * SS));
      const minY = Math.max(0, Math.floor((Math.min(y1, y2) - half - 1) * SS));
      const maxY = Math.min(SH, Math.ceil((Math.max(y1, y2) + half + 1) * SS));
      const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
      for (let py = minY; py < maxY; py++) {
        const y = (py + 0.5) / SS;
        for (let px = minX; px < maxX; px++) {
          const x = (px + 0.5) / SS;
          const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
          const dist = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
          if (dist <= half) {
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

fs.mkdirSync('c:/karta/ikone/18', { recursive: true });

// 0.png: насеље / подручје (теракота чиода са праисторијском кућом и археолошким слојевима)
{
  const c = createPin('#faebdc', '#a34822');
  // Archaeological strata base
  c.rect(7.0, 21.4, 18.0, 2.2, '#6e2b10');
  c.rect(8.0, 19.2, 16.0, 2.2, '#c26938');
  // Main prehistoric gabled house (Винча / Лепенски Вир)
  c.poly([[8.4, 15.2], [16.0, 7.6], [23.6, 15.2]], '#7a2f12');
  c.rect(10.0, 15.0, 12.0, 6.4, '#a34822');
  // Doorway + side window
  c.rect(14.3, 17.2, 3.4, 4.2, '#faebdc');
  c.circle(16.0, 12.2, 1.3, '#faebdc');
  fs.writeFileSync('c:/karta/ikone/18/0.png', c.toPng());
}

// 1.png: гробница / некропола (тамнобордо чиода са тумулом / гробном комором и лучним улазом)
{
  const c = createPin('#f4e5ea', '#6e273c');
  // Ground line
  c.rect(6.4, 22.0, 19.2, 2.0, '#4a1726');
  // Burial mound (тумул) dome
  c.poly([
    [6.8, 22.0], [8.2, 16.2], [11.4, 11.4], [16.0, 9.6],
    [20.6, 11.4], [23.8, 16.2], [25.2, 22.0]
  ], '#6e273c');
  // Stone dromos / lintel frame
  c.rect(11.6, 14.2, 8.8, 1.8, '#d9b5c0');
  c.rect(12.2, 16.0, 7.6, 6.0, '#4a1726');
  // Arched tomb opening
  c.circle(16.0, 18.4, 2.1, '#f4e5ea');
  c.rect(13.9, 18.4, 4.2, 3.6, '#f4e5ea');
  fs.writeFileSync('c:/karta/ikone/18/1.png', c.toPng());
}

// 2.png: натпис / писмо (лапис-плава чиода са каменом/глиненом плочицом и урезаним знацима)
{
  const c = createPin('#e4eef8', '#1f4e7a');
  // Stele / clay tablet body with rounded top, centered with margin
  c.rect(9.4, 12.6, 13.2, 11.4, '#1f4e7a');
  c.circle(16.0, 12.6, 6.6, '#1f4e7a');
  // Inner tablet surface
  c.rect(10.9, 13.2, 10.2, 9.4, '#e4eef8');
  c.circle(16.0, 13.2, 5.1, '#e4eef8');
  // Incised script lines & symbols
  c.line(13.0, 11.4, 19.0, 11.4, 1.4, '#1f4e7a');
  c.line(12.2, 14.3, 16.4, 14.3, 1.4, '#1f4e7a');
  c.line(18.0, 14.3, 19.8, 14.3, 1.4, '#1f4e7a');
  c.line(12.2, 17.2, 19.8, 17.2, 1.4, '#1f4e7a');
  c.line(12.2, 20.1, 17.4, 20.1, 1.4, '#1f4e7a');
  // Small dot / wedge sign
  c.circle(19.3, 20.1, 0.9, '#c98a1a');
  fs.writeFileSync('c:/karta/ikone/18/2.png', c.toPng());
}

// 3.png: рудник / металургија (бакарно-бронзана чиода са укрштеним рударским пијуком и чекићем)
{
  const c = createPin('#f7ecdf', '#8f4f19');
  // Crossed wooden handles
  c.line(9.0, 22.8, 22.6, 9.6, 2.3, '#6b3810');
  c.line(23.0, 22.8, 9.4, 9.6, 2.3, '#6b3810');
  // Pickaxe curved head (top-left)
  c.poly([
    [7.2, 13.2], [9.8, 8.6], [14.8, 7.6], [13.2, 10.2], [10.4, 11.2]
  ], '#3b3b3b');
  // Hammer head (top-right)
  c.poly([
    [18.8, 8.4], [22.0, 6.8], [24.8, 11.4], [21.6, 13.2]
  ], '#3b3b3b');
  // Copper ore nugget accent at bottom
  c.circle(16.0, 21.8, 2.2, '#c96f24');
  c.circle(16.0, 21.8, 1.0, '#f2b866');
  fs.writeFileSync('c:/karta/ikone/18/3.png', c.toPng());
}

// 4.png: предмет / алат / уметност (златно-окер чиода са античком посудом / артефактом)
{
  const c = createPin('#fbf3db', '#9e7012');
  // Amphora / artifact body
  c.circle(16.0, 17.2, 4.8, '#9e7012');
  c.poly([[12.2, 18.8], [19.8, 18.8], [17.5, 24.0], [14.5, 24.0]], '#9e7012');
  // Neck & flared rim
  c.rect(14.1, 9.2, 3.8, 4.4, '#6e4c09');
  c.rect(12.2, 8.0, 7.6, 1.8, '#6e4c09');
  // Twin handles
  c.ring(11.9, 13.6, 2.7, 1.3, '#6e4c09');
  c.ring(20.1, 13.6, 2.7, 1.3, '#6e4c09');
  // Bright gold decorative band & motif
  c.rect(11.4, 16.2, 9.2, 2.0, '#f5d061');
  c.circle(16.0, 17.2, 0.9, '#6e4c09');
  fs.writeFileSync('c:/karta/ikone/18/4.png', c.toPng());
}

// 5.png: светилиште / обредно место (смарагдно-маслинаста чиода са обредним олтаром и пламеном)
{
  const c = createPin('#e5f2ea', '#275e42');
  // Sacred stone altar / stepped base
  c.rect(7.6, 21.4, 16.8, 2.4, '#1b422e');
  c.rect(9.8, 16.0, 12.4, 5.4, '#275e42');
  c.rect(8.4, 14.4, 15.2, 2.0, '#1b422e');
  // Inner carved niche on altar
  c.rect(14.2, 17.4, 3.6, 4.0, '#e5f2ea');
  // Ritual flame / sun emblem above altar
  c.poly([
    [16.0, 6.8], [19.4, 11.4], [18.2, 14.2], [13.8, 14.2], [12.6, 11.4]
  ], '#d97a1e');
  c.poly([
    [16.0, 9.2], [17.7, 12.0], [17.0, 14.0], [15.0, 14.0], [14.3, 12.0]
  ], '#f7d154');
  fs.writeFileSync('c:/karta/ikone/18/5.png', c.toPng());
}

console.log('Generated 6 icons for theme 18 in c:/karta/ikone/18/0.png .. 5.png');
