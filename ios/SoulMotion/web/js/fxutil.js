// Shared helpers for the canvas effects engine.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function copyCanvas(src) {
  const c = mk(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

// Integer hash -> [0, 1). Stable across frames.
export function hashInt(x, y, seed = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth value noise in [0, 1].
export function valNoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hashInt(xi, yi, seed), b = hashInt(xi + 1, yi, seed);
  const c = hashInt(xi, yi + 1, seed), d = hashInt(xi + 1, yi + 1, seed);
  const top = a + (b - a) * sx;
  const bot = c + (d - c) * sx;
  return top + (bot - top) * sy;
}

export function fbm(x, y, seed = 0, oct = 3) {
  let v = 0, amp = 0.5, f = 1, sum = 0;
  for (let i = 0; i < oct; i++) {
    v += valNoise(x * f, y * f, seed + i * 17) * amp;
    sum += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return v / sum;
}

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Reads the average colour of a canvas (used to tint generated visuals).
export function avgColor(src) {
  const c = mk(8, 8);
  const x = c.getContext('2d');
  x.drawImage(src, 0, 0, 8, 8);
  let r = 0, g = 0, b = 0, a = 0;
  try {
    const d = x.getImageData(0, 0, 8, 8).data;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i] * d[i + 3]; g += d[i + 1] * d[i + 3]; b += d[i + 2] * d[i + 3]; a += d[i + 3];
    }
  } catch (e) { /* ignore */ }
  if (!a) return [40, 60, 110];
  return [Math.round(r / a), Math.round(g / a), Math.round(b / a)];
}

export const rgb = (c, al = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${al})`;
export function mixc(a, b, t) {
  return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
}

// Remaps every destination pixel to a source coordinate with bilinear filtering.
// mapFn(x, y, res) must set res[0], res[1] (source x, y) and return true.
// Outside samples are clamped to the edge by default.
export function remap(src, mapFn, clampEdge = true) {
  const w = src.width, h = src.height;
  // Warps run at up to 960 px wide for speed; the effects engine scales back to the canvas size.
  if (w > 960) {
    const sw = 960, sh = Math.max(2, Math.round(h * 960 / w));
    const small = mk(sw, sh);
    const sc = small.getContext('2d');
    sc.imageSmoothingEnabled = true;
    sc.drawImage(src, 0, 0, sw, sh);
    const map2 = (x, y, res) => {
      if (!mapFn(Math.round(x * w / sw), Math.round(y * h / sh), res)) return false;
      res[0] *= sw / w;
      res[1] *= sh / h;
      return true;
    };
    return remap(small, map2, clampEdge);
  }
  const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = mk(w, h);
  const octx = out.getContext('2d');
  const od = octx.createImageData(w, h);
  const dd = od.data;
  const res = [0, 0];
  const maxX = w - 1, maxY = h - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mapFn(x, y, res)) continue;
      let sx = res[0], sy = res[1];
      if (sx < 0 || sy < 0 || sx > maxX || sy > maxY) {
        if (!clampEdge) continue;
        sx = clamp(sx, 0, maxX);
        sy = clamp(sy, 0, maxY);
      }
      const x0 = sx | 0, y0 = sy | 0;
      const fx = sx - x0, fy = sy - y0;
      const x1 = x0 + 1 <= maxX ? x0 + 1 : x0;
      const y1 = y0 + 1 <= maxY ? y0 + 1 : y0;
      const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4;
      const i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const o = (y * w + x) * 4;
      dd[o] = sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11;
      dd[o + 1] = sd[i00 + 1] * w00 + sd[i10 + 1] * w10 + sd[i01 + 1] * w01 + sd[i11 + 1] * w11;
      dd[o + 2] = sd[i00 + 2] * w00 + sd[i10 + 2] * w10 + sd[i01 + 2] * w01 + sd[i11 + 2] * w11;
      dd[o + 3] = sd[i00 + 3] * w00 + sd[i10 + 3] * w10 + sd[i01 + 3] * w01 + sd[i11 + 3] * w11;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

// Returns an ImageData copy of the source canvas and a matching output.
export function pixData(src) {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = mk(w, h);
  const octx = out.getContext('2d');
  const od = octx.createImageData(w, h);
  return { w, h, sd, dd: od.data, out, octx, od };
}

export function luma(r, g, b) { return (r * 0.299 + g * 0.587 + b * 0.114) / 255; }
