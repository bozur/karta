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

fs.mkdirSync('c:/karta/ikone/12', { recursive: true });

// 0.png: дрво-запис (зелена чиода са старим храстом и урезаним крстом на стаблу)
{
  const c = createPin('#dcf2e1', '#1f6f3b');
  // Oak canopy (3 overlapping circles)
  c.circle(16.0, 11.4, 5.2, '#1f6f3b');
  c.circle(11.6, 13.8, 4.1, '#2a8549');
  c.circle(20.4, 13.8, 4.1, '#2a8549');
  c.circle(16.0, 13.2, 4.4, '#247840');
  // Trunk & roots
  c.rect(13.8, 16.5, 4.4, 8.2, '#5c3a1e');
  c.poly([[11.8, 24.7], [13.8, 21.8], [18.2, 21.8], [20.2, 24.7]], '#5c3a1e');
  // Carved light cross on trunk
  c.rect(15.4, 18.2, 1.2, 4.6, '#f6ebd4');
  c.rect(14.1, 19.6, 3.8, 1.1, '#f6ebd4');
  fs.writeFileSync('c:/karta/ikone/12/0.png', c.toPng());
}

// 1.png: црквиште / манастириште (теракота чиода са старом црквицом / лучним остатком и крстом)
{
  const c = createPin('#fae2dc', '#9c3626');
  // Base plinth
  c.rect(7.2, 22.8, 17.6, 1.8, '#6e2217');
  // Church nave walls & roof
  c.rect(9.0, 14.5, 14.0, 8.3, '#8c2d1f');
  c.poly([[7.8, 14.8], [16.0, 9.6], [24.2, 14.8]], '#6e2217');
  // Cross on top
  c.rect(15.3, 6.2, 1.4, 4.0, '#6e2217');
  c.rect(13.8, 7.3, 4.4, 1.2, '#6e2217');
  // Arched doorway
  c.circle(16.0, 18.6, 2.2, '#fae2dc');
  c.rect(13.8, 18.6, 4.4, 4.2, '#fae2dc');
  fs.writeFileSync('c:/karta/ikone/12/1.png', c.toPng());
}

// 2.png: оброчни крст / свети камен (сива чиода са каменим оброчним крстом на постољу)
{
  const c = createPin('#e6e9ed', '#434d59');
  // Stone pedestal
  c.rect(8.5, 22.4, 15.0, 2.2, '#2d353e');
  c.rect(10.5, 20.6, 11.0, 1.8, '#434d59');
  // Thick stone votive cross (оброчни крст)
  c.rect(13.8, 8.0, 4.4, 12.6, '#2d353e');
  c.rect(9.5, 11.4, 13.0, 4.0, '#2d353e');
  // Inner carved cross highlight
  c.rect(15.3, 9.6, 1.4, 9.4, '#d9dfe6');
  c.rect(11.4, 12.7, 9.2, 1.4, '#d9dfe6');
  fs.writeFileSync('c:/karta/ikone/12/2.png', c.toPng());
}

// 3.png: свети извор / водица (светлоплава чиода са капи воде и таласима извора)
{
  const c = createPin('#d9f0fc', '#1a6899');
  // Water droplet
  c.circle(16.0, 16.4, 4.5, '#1a6899');
  c.poly([[11.6, 15.6], [16.0, 7.6], [20.4, 15.6]], '#1a6899');
  // Light shine inside droplet
  c.circle(14.5, 16.0, 1.3, '#8fd0f5');
  // Spring ripples below
  c.rect(8.2, 22.0, 15.6, 1.3, '#1a6899');
  c.rect(10.5, 24.0, 11.0, 1.1, '#2e8bc2');
  fs.writeFileSync('c:/karta/ikone/12/3.png', c.toPng());
}

// 4.png: свето брдо / светилиште (златна чиода са два планинска врха и сунцем са стране у горњем десном углу)
{
  const c = createPin('#f9ecd2', '#9e6b1b');
  // Small sun offset in upper-right sky (clearly separate from peaks)
  c.circle(22.0, 9.6, 2.2, '#e08e16');
  // Main taller peak on left
  c.poly([[6.2, 23.6], [12.2, 10.6], [18.8, 23.6]], '#5c3c0e');
  // Subtle light ridge on left peak
  c.poly([[10.5, 14.4], [12.2, 10.6], [14.0, 14.4], [12.2, 13.4]], '#f9ecd2');
  // Secondary lower peak on right
  c.poly([[14.4, 23.6], [20.0, 14.2], [25.8, 23.6]], '#7d5214');
  // Ground line
  c.rect(6.2, 23.4, 19.6, 1.3, '#5c3c0e');
  fs.writeFileSync('c:/karta/ikone/12/4.png', c.toPng());
}

// 5.png: предање / литија (љубичасто-шљиваста чиода са гуслама, исто као код тема 10 и 11)
{
  const c = createPin('#ede0f5', '#6b3fa0');
  c.circle(12.2, 20.4, 4.1, '#422269');
  c.poly([[9.0, 18.2], [14.5, 13.6], [16.2, 19.2], [12.2, 24.0]], '#422269');
  c.circle(12.2, 20.4, 2.7, '#e6d6f2');
  c.poly([[10.5, 18.5], [14.0, 15.2], [14.8, 19.2]], '#e6d6f2');
  c.poly([[13.4, 15.0], [15.2, 16.3], [20.4, 9.2], [18.6, 7.9]], '#422269');
  c.circle(20.6, 8.0, 1.5, '#422269');
  c.poly([[18.0, 9.8], [21.6, 11.4], [21.1, 12.2], [17.5, 10.6]], '#6b3fa0');
  c.poly([[7.2, 15.4], [8.0, 14.3], [20.2, 22.6], [19.4, 23.7]], '#6b3fa0');
  c.poly([[7.8, 15.8], [19.4, 23.6], [19.0, 24.1], [7.4, 16.3]], '#422269');
  fs.writeFileSync('c:/karta/ikone/12/5.png', c.toPng());
}

console.log('Generated 6 distinct orthogonal icons in c:/karta/ikone/12/');
