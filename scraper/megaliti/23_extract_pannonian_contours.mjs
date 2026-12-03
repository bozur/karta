import fs from 'node:fs';
import zlib from 'node:zlib';

const Z = 6;
const XS = [34, 35, 36];
const YS = [21, 22, 23];

function decodePng(buf) {
  let pos = 8, w = 0, h = 0, colorType = 2;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); colorType = data[9]; }
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = w * bpp;
  const out = Buffer.alloc(w * h * bpp);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)], rowOff = y * (stride + 1) + 1, outOff = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[rowOff + i];
      const a = i >= bpp ? out[outOff + i - bpp] : 0;
      const b = y > 0 ? out[outOff - stride + i] : 0;
      const c = (y > 0 && i >= bpp) ? out[outOff - stride + i - bpp] : 0;
      let v = x;
      if (filter === 1) v = (x + a) & 255;
      else if (filter === 2) v = (x + b) & 255;
      else if (filter === 3) v = (x + ((a + b) >> 1)) & 255;
      else if (filter === 4) v = (x + paeth(a, b, c)) & 255;
      out[outOff + i] = v;
    }
  }
  return { w, h, bpp, data: out };
}

const tile2lon = (x, z) => (x / Math.pow(2, z)) * 360 - 180;
const tile2lat = (y, z) => {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

const TW = 256, TH = 256, GW = XS.length * TW, GH = YS.length * TH;
const elev = new Float32Array(GW * GH);

for (let yi = 0; yi < YS.length; yi++) {
  for (let xi = 0; xi < XS.length; xi++) {
    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${XS[xi]}/${YS[yi]}.png`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const png = decodePng(Buffer.from(await res.arrayBuffer()));
    for (let py = 0; py < TH; py++) {
      for (let px = 0; px < TW; px++) {
        const pi = (py * png.w + px) * png.bpp;
        elev[(yi * TH + py) * GW + (xi * TW + px)] = (png.data[pi] * 256 + png.data[pi + 1] + png.data[pi + 2] / 256) - 32768;
      }
    }
  }
}

const pxToLonLat = (gx, gy) => [tile2lon(XS[0] + gx / TW, Z), tile2lat(YS[0] + gy / TH, Z)];
const lonLatToPx = (lon, lat) => {
  const tx = ((lon + 180) / 360) * Math.pow(2, Z);
  const rad = (lat * Math.PI) / 180;
  const ty = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * Math.pow(2, Z);
  return [Math.round((tx - XS[0]) * TW), Math.round((ty - YS[0]) * TH)];
};

function simplify(pts, eps) {
  if (pts.length <= 4) return pts;
  let maxD = 0, idx = 0;
  const [x1, y1] = pts[0], [x2, y2] = pts[pts.length - 1];
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
    const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > eps) return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
  return [pts[0], pts[pts.length - 1]];
}

function traceBoundary(binMask, sx, sy, eps) {
  const dirs = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
  const ringPx = [];
  let cx = sx, cy = sy, backDir = 0;
  for (let step = 0; step < 30000; step++) {
    ringPx.push([cx, cy]);
    let found = false;
    for (let k = 0; k < 8; k++) {
      const d = (backDir + k) % 8;
      const nx = cx + dirs[d][0], ny = cy + dirs[d][1];
      if (nx >= 0 && nx < GW && ny >= 0 && ny < GH && binMask[ny * GW + nx]) {
        cx = nx; cy = ny; backDir = (d + 5) % 8; found = true; break;
      }
    }
    if (!found || (cx === sx && cy === sy && step > 10)) break;
  }
  const ringLonLat = ringPx.map(([x, y]) => {
    const [lo, la] = pxToLonLat(x, y);
    return [+lo.toFixed(4), +la.toFixed(4)];
  });
  const simp = simplify(ringLonLat, eps);
  if (simp.length > 2) simp.push(simp[0]);
  return simp;
}

// 1. Flood-fill 100m water mask from Szeged
const [seedX, seedY] = lonLatToPx(20.1, 46.25);
const [minX, minY] = lonLatToPx(15.2, 48.9);
const [maxX, maxY] = lonLatToPx(22.25, 43.2);

let water = new Uint8Array(GW * GH);
const q = new Int32Array(GW * GH);
let head = 0, tail = 0;
water[seedY * GW + seedX] = 1;
q[tail++] = seedY * GW + seedX;
while (head < tail) {
  const cur = q[head++], x = cur % GW, y = (cur - x) / GW;
  for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
    if (nx <= minX || nx >= maxX || ny <= minY || ny >= maxY) continue;
    const ni = ny * GW + nx;
    if (!water[ni] && elev[ni] <= 100) { water[ni] = 1; q[tail++] = ni; }
  }
}

// Light smoothing on water mask (preserve islands like Fruška Gora!)
function smooth(src) {
  const dst = new Uint8Array(GW * GH);
  for (let y = minY + 1; y < maxY - 1; y++) {
    for (let x = minX + 1; x < maxX - 1; x++) {
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (src[(y + dy) * GW + (x + dx)]) cnt++;
      dst[y * GW + x] = cnt >= 5 ? 1 : 0;
    }
  }
  return dst;
}
water = smooth(water);

// 2. Find outer ring
let sx = -1, sy = -1;
outer: for (let y = minY; y <= maxY; y++)
  for (let x = minX; x <= maxX; x++)
    if (water[y * GW + x]) { sx = x; sy = y; break outer; }
const outerRing = traceBoundary(water, sx, sy, 0.035);

// 3. Find exterior dry land (flood-fill non-water starting from outside the bounding box)
const outside = new Uint8Array(GW * GH);
head = 0; tail = 0;
for (let x = minX; x <= maxX; x++) {
  if (!water[minY * GW + x]) { outside[minY * GW + x] = 1; q[tail++] = minY * GW + x; }
  if (!water[maxY * GW + x]) { outside[maxY * GW + x] = 1; q[tail++] = maxY * GW + x; }
}
for (let y = minY; y <= maxY; y++) {
  if (!water[y * GW + minX]) { outside[y * GW + minX] = 1; q[tail++] = y * GW + minX; }
  if (!water[y * GW + maxX]) { outside[y * GW + maxX] = 1; q[tail++] = y * GW + maxX; }
}
while (head < tail) {
  const cur = q[head++], x = cur % GW, y = (cur - x) / GW;
  for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
    if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
    const ni = ny * GW + nx;
    if (!outside[ni] && !water[ni]) { outside[ni] = 1; q[tail++] = ni; }
  }
}

// 4. Connected components of INTERIOR dry pixels (!water && !outside) = REAL ISLANDS (Fruška Gora, Mecsek, etc.)!
const visited = new Uint8Array(GW * GH);
const holes = [];
for (let y = minY + 1; y < maxY; y++) {
  for (let x = minX + 1; x < maxX; x++) {
    const idx = y * GW + x;
    if (water[idx] || outside[idx] || visited[idx]) continue;
    // BFS this island
    const compMask = new Uint8Array(GW * GH);
    head = 0; tail = 0;
    visited[idx] = 1; compMask[idx] = 1; q[tail++] = idx;
    let minIx = x, minIy = y, sumLon = 0, sumLat = 0;
    while (head < tail) {
      const cur = q[head++], cx = cur % GW, cy = (cur - cx) / GW;
      const [lo, la] = pxToLonLat(cx, cy);
      sumLon += lo; sumLat += la;
      if (cy < minIy || (cy === minIy && cx < minIx)) { minIy = cy; minIx = cx; }
      for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
        const ni = ny * GW + nx;
        if (!water[ni] && !outside[ni] && !visited[ni]) {
          visited[ni] = 1; compMask[ni] = 1; q[tail++] = ni;
        }
      }
    }
    if (tail >= 18) { // Keep significant islands (>= ~18 px, e.g. Fruška Gora, Mecsek, hills)
      const ring = traceBoundary(compMask, minIx, minIy, 0.02);
      if (ring.length >= 5) {
        holes.push(ring);
        console.log(`Island hole: px=${tail}, center=(${(sumLat / tail).toFixed(2)}N, ${(sumLon / tail).toFixed(2)}E), pts=${ring.length}`);
      }
    }
  }
}

const polyCoords = [outerRing, ...holes];
fs.writeFileSync('c:/karta/scraper/megaliti/pannonian_100m_with_islands.json', JSON.stringify(polyCoords, null, 2), 'utf8');
console.log(`Saved Pannonian 100m polygon with ${holes.length} real islands (outer pts=${outerRing.length})`);
