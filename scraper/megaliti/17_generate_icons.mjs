import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure Node.js RGBA PNG encoder (zero external dependencies)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcBuf), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter None
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// 4x supersampled canvas (128x148 -> downsampled to 32x37)
const W = 32, H = 37, SS = 4;
const SW = W * SS, SH = H * SS;

function createPinCanvas(bgHex, borderHex) {
  const buf = new Uint8ClampedArray(SW * SH * 4);
  const bg = hexToRgb(bgHex);
  const bd = hexToRgb(borderHex);

  // Classic Maps Icons Collection pin shape (in 32x37 coordinate space):
  // Rounded rect [2..30, 2..29] with radius 3.5 + bottom pointer triangle (11,29)-(16,35)-(21,29)
  function insidePin(x, y, inset = 0) {
    const x1 = 2 + inset, x2 = 30 - inset;
    const y1 = 2 + inset, y2 = 29 - inset;
    const r = Math.max(0.5, 3.5 - inset * 0.5);
    // Check rounded rect
    let inRect = false;
    if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
      inRect = true;
      if (x < x1 + r && y < y1 + r) inRect = Math.hypot(x - (x1 + r), y - (y1 + r)) <= r;
      else if (x > x2 - r && y < y1 + r) inRect = Math.hypot(x - (x2 - r), y - (y1 + r)) <= r;
      else if (x < x1 + r && y > y2 - r) inRect = Math.hypot(x - (x1 + r), y - (y2 - r)) <= r;
      else if (x > x2 - r && y > y2 - r) inRect = Math.hypot(x - (x2 - r), y - (y2 - r)) <= r;
    }
    if (inRect) return true;
    // Pointer triangle
    const tipY = 35.5 - inset * 1.4;
    const halfBase = 5.5 - inset * 0.9;
    if (y >= y2 - 1 && y <= tipY) {
      const t = (y - (y2 - 1)) / Math.max(0.1, tipY - (y2 - 1));
      if (Math.abs(x - 16) <= halfBase * (1 - t)) return true;
    }
    return false;
  }

  for (let py = 0; py < SH; py++) {
    const y = (py + 0.5) / SS;
    for (let px = 0; px < SW; px++) {
      const x = (px + 0.5) / SS;
      const idx = (py * SW + px) * 4;
      if (insidePin(x, y, 2.0)) {
        // Subtle vertical gradient inside pin
        const g = (y - 4) / 25;
        buf[idx] = Math.min(255, Math.max(0, bg[0] - g * 12));
        buf[idx + 1] = Math.min(255, Math.max(0, bg[1] - g * 10));
        buf[idx + 2] = Math.min(255, Math.max(0, bg[2] - g * 8));
        buf[idx + 3] = 255;
      } else if (insidePin(x, y, 0)) {
        buf[idx] = bd[0];
        buf[idx + 1] = bd[1];
        buf[idx + 2] = bd[2];
        buf[idx + 3] = 255;
      }
    }
  }

  const draw = {
    rect(x, y, w, h, hex) {
      const c = hexToRgb(hex);
      const x0 = Math.max(0, Math.floor(x * SS)), x1 = Math.min(SW, Math.ceil((x + w) * SS));
      const y0 = Math.max(0, Math.floor(y * SS)), y1 = Math.min(SH, Math.ceil((y + h) * SS));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const i = (py * SW + px) * 4;
          buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
        }
      }
    },
    circle(cx, cy, r, hex) {
      const c = hexToRgb(hex);
      const x0 = Math.max(0, Math.floor((cx - r) * SS)), x1 = Math.min(SW, Math.ceil((cx + r) * SS));
      const y0 = Math.max(0, Math.floor((cy - r) * SS)), y1 = Math.min(SH, Math.ceil((cy + r) * SS));
      for (let py = y0; py < y1; py++) {
        const y = (py + 0.5) / SS;
        for (let px = x0; px < x1; px++) {
          const x = (px + 0.5) / SS;
          if (Math.hypot(x - cx, y - cy) <= r) {
            const i = (py * SW + px) * 4;
            buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
          }
        }
      }
    },
    poly(pts, hex) {
      const c = hexToRgb(hex);
      for (let py = 0; py < SH; py++) {
        const y = (py + 0.5) / SS;
        for (let px = 0; px < SW; px++) {
          const x = (px + 0.5) / SS;
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
            if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
          }
          if (inside) {
            const i = (py * SW + px) * 4;
            buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
          }
        }
      }
    },
    toPngBuffer() {
      const out = Buffer.alloc(W * H * 4);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          let r = 0, g = 0, b = 0, a = 0;
          for (let sy = 0; sy < SS; sy++) {
            for (let sx = 0; sx < SS; sx++) {
              const i = ((y * SS + sy) * SW + (x * SS + sx)) * 4;
              const pa = buf[i + 3] / 255;
              r += buf[i] * pa; g += buf[i + 1] * pa; b += buf[i + 2] * pa; a += pa;
            }
          }
          const oi = (y * W + x) * 4;
          if (a > 0) {
            out[oi] = Math.round(r / a);
            out[oi + 1] = Math.round(g / a);
            out[oi + 2] = Math.round(b / a);
            out[oi + 3] = Math.round((a / (SS * SS)) * 255);
          }
        }
      }
      return encodePng(W, H, out);
    },
  };
  return draw;
}

fs.mkdirSync('c:/karta/ikone/8', { recursive: true });
fs.mkdirSync('c:/karta/ikone/9', { recursive: true });

// --- THEME 8: СТЕЋЦИ ---
// 8/0.png: гробље (3 stećci - central sljemenjak + 2 side sanduci on pale stone-blue)
{
  const c = createPinCanvas('#dbe9f4', '#2c4157');
  // Ground line
  c.rect(6, 23.2, 20, 1.5, '#52687e');
  // Left sanduk
  c.rect(6.5, 16, 5.5, 7.2, '#3d5166');
  c.rect(6, 15, 6.5, 1.5, '#2c4157');
  // Right sanduk
  c.rect(20, 16.5, 5.5, 6.7, '#3d5166');
  c.rect(19.5, 15.5, 6.5, 1.5, '#2c4157');
  // Center sljemenjak (gable-roofed stećak)
  c.poly([[11.2, 13.5], [16, 9], [20.8, 13.5], [20.8, 23.2], [11.2, 23.2]], '#1f3042');
  // Small white cross on central stećak
  c.rect(15.3, 14.2, 1.4, 5.2, '#dbe9f4');
  c.rect(13.6, 15.8, 4.8, 1.4, '#dbe9f4');
  fs.writeFileSync('c:/karta/ikone/8/0.png', c.toPngBuffer());
}

// 8/1.png: појединачни (1 prominent stećak sljemenjak on light warm stone-gray)
{
  const c = createPinCanvas('#e8ebef', '#38414c');
  // Plinth / base
  c.rect(8.5, 22.2, 15, 2.2, '#5a6572');
  // Main stećak sljemenjak
  c.poly([[10.5, 12.2], [16, 7.5], [21.5, 12.2], [21.5, 22.2], [10.5, 22.2]], '#26303b');
  // Cross + crescent detail
  c.rect(15.2, 13.2, 1.6, 5.8, '#e8ebef');
  c.rect(13.2, 15.0, 5.6, 1.5, '#e8ebef');
  fs.writeFileSync('c:/karta/ikone/8/1.png', c.toPngBuffer());
}

// --- THEME 9: МЕГАЛИТИ ---
// 9/0.png: долмени и гробнице (classic dolmen: 2 uprights + thick capstone on warm sand-stone)
{
  const c = createPinCanvas('#efe7d8', '#4d3e30');
  // Ground
  c.rect(6.5, 23.2, 19, 1.4, '#7a6856');
  // Left & right upright orthostats
  c.poly([[8.5, 14.5], [12.5, 14.5], [12.0, 23.2], [8.0, 23.2]], '#3c3025');
  c.poly([[19.5, 14.5], [23.5, 14.5], [24.0, 23.2], [20.0, 23.2]], '#3c3025');
  // Inner chamber shadow
  c.rect(12.3, 15.2, 7.4, 8.0, '#b5a48e');
  // Portal hole
  c.circle(16, 20.0, 2.0, '#2a2119');
  // Massive slightly tilted capstone
  c.poly([[6.5, 11.2], [25.5, 10.2], [24.8, 15.0], [7.2, 15.2]], '#2c231a');
  fs.writeFileSync('c:/karta/ikone/9/0.png', c.toPngBuffer());
}

// 9/1.png: клесане стене и светилишта (carved rock peak with notch + golden sun on pale sky-blue)
{
  const c = createPinCanvas('#d9ecf8', '#294c6b');
  // Golden sun rising in the rock notch (Kokino / sanctuary motif)
  c.circle(16, 11.2, 3.2, '#d98a1c');
  // Carved rocky sanctuary peak with central notch
  c.poly([[6.5, 24], [8.5, 14.5], [13.2, 12.5], [14.2, 15.5], [17.8, 15.5], [18.8, 12.5], [23.5, 15.0], [25.5, 24]], '#2d3f50');
  // Carved steps / throne highlight
  c.rect(12.0, 18.5, 8.0, 1.5, '#59738a');
  c.rect(10.5, 21.0, 11.0, 1.5, '#59738a');
  fs.writeFileSync('c:/karta/ikone/9/1.png', c.toPngBuffer());
}

// 9/2.png: мегалитски бедеми (interlocking cyclopean stone blocks wall on cool ash-gray)
{
  const c = createPinCanvas('#e2e6eb', '#303842');
  // Row 1 (bottom massive blocks)
  c.poly([[6.5, 19.2], [14.8, 18.8], [14.4, 24.0], [6.5, 24.0]], '#2d353f');
  c.poly([[15.8, 19.0], [25.5, 19.2], [25.5, 24.0], [15.4, 24.0]], '#3f4955');
  // Row 2 (middle polygonal blocks)
  c.poly([[6.5, 13.5], [11.8, 13.8], [12.4, 18.0], [6.5, 18.2]], '#46515e');
  c.poly([[12.8, 13.4], [20.5, 13.0], [20.2, 18.0], [13.2, 18.0]], '#252c34');
  c.poly([[21.5, 13.6], [25.5, 13.8], [25.5, 18.2], [21.2, 18.0]], '#46515e');
  // Row 3 (top blocks)
  c.poly([[8.0, 8.8], [16.5, 8.4], [16.0, 12.4], [7.5, 12.6]], '#333c47');
  c.poly([[17.5, 8.8], [24.2, 9.2], [24.5, 12.6], [17.0, 12.4]], '#4c5765');
  fs.writeFileSync('c:/karta/ikone/9/2.png', c.toPngBuffer());
}

// 9/3.png: менхири и кругови (tall standing menhir + side stones on soft sage-stone)
{
  const c = createPinCanvas('#dfebe3', '#2d4b3b');
  // Ground arc
  c.rect(6.5, 23.0, 19, 1.5, '#597565');
  // Left & right flanking circle stones
  c.poly([[7.8, 16.5], [10.6, 15.8], [11.0, 23.0], [7.5, 23.0]], '#476353');
  c.poly([[21.4, 16.0], [24.2, 16.8], [24.5, 23.0], [21.0, 23.0]], '#476353');
  // Tall central menhir
  c.poly([[13.5, 8.2], [16.2, 6.8], [18.8, 8.8], [19.4, 23.0], [12.6, 23.0]], '#1f362a');
  fs.writeFileSync('c:/karta/ikone/9/3.png', c.toPngBuffer());
}

// 9/4.png: пирамиде и монументални маузолеји (3D two-tone pyramid on warm desert-gold)
{
  const c = createPinCanvas('#f6ebd1', '#6e4a1a');
  // Ground line
  c.rect(6.0, 23.2, 20.0, 1.4, '#8c6630');
  // Smaller background pyramid on right
  c.poly([[17.5, 23.2], [21.8, 14.2], [25.6, 23.2]], '#9e763c');
  c.poly([[21.8, 14.2], [25.6, 23.2], [21.8, 23.2]], '#6b4a1d');
  // Main foreground pyramid (sunlit left face + shaded right face)
  c.poly([[6.4, 23.2], [15.2, 8.0], [16.5, 23.2]], '#b8822e');
  c.poly([[15.2, 8.0], [23.2, 23.2], [16.5, 23.2]], '#5c3d14');
  // Subtle stone course lines on sunlit face
  c.rect(12.2, 13.8, 3.3, 0.7, '#8f6320');
  c.rect(10.0, 17.5, 5.7, 0.7, '#8f6320');
  c.rect(8.0, 20.8, 8.0, 0.7, '#8f6320');
  fs.writeFileSync('c:/karta/ikone/9/4.png', c.toPngBuffer());
}

console.log('Generated all 7 icons in c:/karta/ikone/8/ and c:/karta/ikone/9/');
