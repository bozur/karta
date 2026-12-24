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

// Clean old 6.png
for (const old of ['c:/karta/ikone/10/6.png']) {
  if (fs.existsSync(old)) fs.unlinkSync(old);
}

// 0.png: Троја (теракота-црвена чиода са античком цитаделом – двојне куле, бедеми и Скејска врата)
{
  const c = createPin('#fae0dc', '#a83228');
  // Ground plinth
  c.rect(6.5, 22.8, 19.0, 1.8, '#a83228');
  // Left & right massive bastion towers
  c.rect(7.2, 11.2, 5.2, 11.6, '#6b1c15');
  c.rect(19.6, 11.2, 5.2, 11.6, '#6b1c15');
  // Tower battlements (merlons)
  c.rect(6.8, 9.4, 2.0, 2.2, '#6b1c15');
  c.rect(10.6, 9.4, 2.0, 2.2, '#6b1c15');
  c.rect(19.4, 9.4, 2.0, 2.2, '#6b1c15');
  c.rect(23.2, 9.4, 2.0, 2.2, '#6b1c15');
  // Central citadel wall & upper acropolis keep
  c.rect(12.2, 13.8, 7.6, 9.0, '#85241b');
  c.rect(13.2, 10.6, 5.6, 3.4, '#a83228');
  c.rect(13.2, 9.0, 1.8, 1.8, '#a83228');
  c.rect(17.0, 9.0, 1.8, 1.8, '#a83228');
  // Arched Scaean Gate opening (light background)
  c.circle(16.0, 18.6, 2.3, '#fae0dc');
  c.rect(13.7, 18.6, 4.6, 4.2, '#fae0dc');
  // Tiny arrow-slit windows on towers
  c.rect(9.2, 14.0, 1.2, 3.0, '#fae0dc');
  c.rect(21.6, 14.0, 1.2, 3.0, '#fae0dc');
  fs.writeFileSync('c:/karta/ikone/10/0.png', c.toPng());
}

// 1.png: назив (пешчано-златна чиода са античким свитком)
{
  const c = createPin('#f8ebd4', '#9e6b21');
  c.rect(9.5, 9.0, 13.0, 14.5, '#593b10');
  c.rect(11.0, 10.5, 10.0, 11.5, '#f8ebd4');
  // Top & bottom scroll rolls
  c.rect(8.2, 8.2, 15.6, 2.5, '#7a5216');
  c.rect(8.2, 21.8, 15.6, 2.5, '#7a5216');
  // Text lines on scroll
  c.rect(12.2, 12.5, 7.6, 1.4, '#8a5d1c');
  c.rect(12.2, 15.2, 6.2, 1.4, '#8a5d1c');
  c.rect(12.2, 17.9, 7.0, 1.4, '#8a5d1c');
  fs.writeFileSync('c:/karta/ikone/10/1.png', c.toPng());
}

// 2.png: природна одлика (светлоплава чиода са планином и таласима мора)
{
  const c = createPin('#d9eefc', '#1e6091');
  // Sun
  c.circle(21.0, 10.5, 2.3, '#e0911f');
  // Mountain peaks
  c.poly([[6.5, 20.0], [12.5, 10.8], [17.8, 20.0]], '#2b4d66');
  c.poly([[14.0, 20.0], [19.2, 13.5], [25.0, 20.0]], '#3f6a8a');
  // Sea waves at bottom
  c.rect(6.5, 20.2, 19.0, 1.6, '#1e6091');
  c.rect(7.5, 22.8, 17.0, 1.4, '#2e86c1');
  fs.writeFileSync('c:/karta/ikone/10/2.png', c.toPng());
}

// 3.png: археолошки траг (светлосива чиода са античким стубом/храмом)
{
  const c = createPin('#e5e8ec', '#3e4752');
  // Pediment & base
  c.poly([[7.5, 11.5], [16.0, 7.2], [24.5, 11.5]], '#2b323b');
  c.rect(7.5, 11.5, 17.0, 1.6, '#2b323b');
  c.rect(7.5, 22.4, 17.0, 2.0, '#2b323b');
  // 3 columns
  c.rect(9.2, 13.1, 2.6, 9.3, '#4c5764');
  c.rect(14.7, 13.1, 2.6, 9.3, '#4c5764');
  c.rect(20.2, 13.1, 2.6, 9.3, '#4c5764');
  fs.writeFileSync('c:/karta/ikone/10/3.png', c.toPng());
}

// 4.png: путања (смарагдно-зелена чиода са античким бродом)
{
  const c = createPin('#d9f2e4', '#1d7a4f');
  // Mast & billowing sail
  c.rect(15.3, 8.2, 1.4, 11.5, '#114d31');
  c.poly([[16.5, 9.0], [22.8, 12.2], [21.8, 17.5], [16.5, 17.2]], '#289e67');
  c.poly([[15.3, 10.0], [10.8, 13.0], [11.5, 17.0], [15.3, 17.0]], '#1b6e47');
  // Hull
  c.poly([[7.5, 18.8], [24.5, 18.8], [22.0, 22.8], [10.0, 22.8]], '#114d31');
  // Water line
  c.rect(7.5, 23.6, 17.0, 1.2, '#289e67');
  fs.writeFileSync('c:/karta/ikone/10/4.png', c.toPng());
}

// 5.png: предање (љубичасто-шљиваста чиода са гуслама правог врата и гудалом по узору на референцу)
{
  const c = createPin('#ede0f5', '#6b3fa0');
  // Straight diagonal axis from (11.5, 22.0) to (20.8, 8.2)
  // Pear-shaped soundbox (bottom-left)
  c.circle(12.2, 20.4, 4.1, '#422269');
  c.poly([[9.0, 18.2], [14.5, 13.6], [16.2, 19.2], [12.2, 24.0]], '#422269');
  // Light parchment soundboard
  c.circle(12.2, 20.4, 2.7, '#e6d6f2');
  c.poly([[10.5, 18.5], [14.0, 15.2], [14.8, 19.2]], '#e6d6f2');
  // Straight slender neck from (14.2, 15.6) to (19.8, 8.6)
  c.poly([[13.4, 15.0], [15.2, 16.3], [20.4, 9.2], [18.6, 7.9]], '#422269');
  // Small pegbox & scroll at top-right
  c.circle(20.6, 8.0, 1.5, '#422269');
  c.poly([[18.0, 9.8], [21.6, 11.4], [21.1, 12.2], [17.5, 10.6]], '#6b3fa0');
  // Straight bow (гудало) crossing perpendicularly across soundbox
  c.poly([[7.2, 15.4], [8.0, 14.3], [20.2, 22.6], [19.4, 23.7]], '#6b3fa0');
  c.poly([[7.8, 15.8], [19.4, 23.6], [19.0, 24.1], [7.4, 16.3]], '#422269');
  fs.writeFileSync('c:/karta/ikone/10/5.png', c.toPng());
}

console.log('Generated 6 distinct orthogonal icons in c:/karta/ikone/10/');
