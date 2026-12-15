// Remap-based distortion effects: waves, radial warps, twirl, ripple, tunnel,
// kaleidoscope, noise displacement and polar coordinates.
import { TAU, clamp, remap, valNoise, fbm, hashInt } from './fxutil.js';

const amountK = (p) => clamp((p.amount ?? 50) / 100, 0, 1) * clamp((p.strength ?? 100) / 100, 0, 1.5);

export function wave(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  const t = time * 2.1;
  const mode = rec.mode || 'wave';
  const cx = W / 2, cy = H / 2;
  return remap(src, (x, y, res) => {
    let dx = 0, dy = 0;
    const u = x / W, v = y / H;
    switch (mode) {
      case 'flag':
        dx = Math.sin(v * TAU * 2.4 + t * 1.8) * 0.03 * a * W;
        dy = Math.sin(u * TAU * 2.6 + v * 1.5 + t * 2.3) * 0.085 * a * H * (0.35 + 0.65 * u);
        break;
      case 'liquid':
        dx = Math.sin(v * TAU * 2 + t * 1.5 + u * 3.2) * 0.075 * a * W;
        dy = Math.cos(u * TAU * 2 + t * 1.2 + v * 2.4) * 0.055 * a * H;
        break;
      case 'underwater':
        dx = Math.sin(v * TAU * 4 + t * 2.4) * 0.05 * a * W + Math.sin(v * 15 + u * 4 + t) * 0.01 * a * W;
        dy = Math.sin(u * TAU * 3 + t * 2) * 0.04 * a * H;
        break;
      case 'heat':
        dx = Math.sin(v * 28 + t * 0.7) * 0.005 * a * W;
        dy = Math.sin(u * TAU * 7 + Math.sin(v * 13) * 1.6 + t * 3.2) * 0.05 * a * H;
        break;
      case 'gelatin':
        dx = Math.sin(v * TAU * 2 + t * 2.2) * 0.065 * a * W * Math.sin(v * Math.PI);
        dy = Math.sin(u * TAU * 2 + t * 1.9) * 0.055 * a * H * Math.sin(u * Math.PI);
        break;
      case 'smoke': {
        const s = Math.floor(time * 2) * 9;
        dx = (fbm(u * 3 + time * 0.15, v * 3, 11 + s) * 2 - 1) * 0.12 * a * W;
        dy = (fbm(u * 3, v * 3 - time * 0.2, 23 + s) * 2 - 1) * 0.09 * a * H;
        break;
      }
      case 'squeeze':
        dx = -(x - cx) * 0.28 * a * Math.cos(Math.PI * (v - 0.5));
        dy = (y - cy) * 0.05 * a * Math.cos(Math.PI * u);
        break;
      case 'stretch':
        dx = (x - cx) * (0.22 * a * Math.cos((v - 0.5) * Math.PI) - 0.06 * a);
        dy = (y - cy) * (-0.16 * a);
        break;
      case 'warp': {
        const k = Math.max(1, W * 0.09);
        dx = (fbm(x / k + time * 0.2, y / k, 3) * 2 - 1) * 0.12 * a * W;
        dy = (fbm(x / k, y / k + time * 0.2, 19) * 2 - 1) * 0.12 * a * H;
        break;
      }
      case 'morphLeft':
      case 'morphRight': {
        const dir = mode === 'morphLeft' ? -1 : 1;
        dx = Math.sin(v * TAU * 3 + t * 2 + u * 3) * 0.09 * a * W * dir;
        dy = Math.sin(u * TAU * 2 + t * 1.5) * 0.05 * a * H;
        break;
      }
      default:
        dx = Math.sin(v * TAU * 3 + t * 2.2) * 0.05 * a * W;
        dy = Math.cos(u * TAU * 2 + t * 1.8) * 0.03 * a * H;
    }
    res[0] = x + dx;
    res[1] = y + dy;
    return true;
  });
}

export function radial(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  if (a <= 0.001) return src;
  const cx = W / 2, cy = H / 2;
  const mode = rec.mode || 'bulge';
  const t = time * 1.6;
  return remap(src, (x, y, res) => {
    const nx = (x - cx) / (W * 0.5), ny = (y - cy) / (H * 0.5);
    const r = Math.hypot(nx, ny);
    if (r < 0.0001) { res[0] = cx; res[1] = cy; return true; }
    let f = 1;
    switch (mode) {
      case 'bulge': f = 1 - 0.55 * a * Math.pow(1 - Math.min(1, r), 2); break;
      case 'pinch': f = 1 + 0.9 * a * Math.pow(1 - Math.min(1, r), 1.6); break;
      case 'fisheye': f = 0.62 + 0.38 * Math.min(1.5, r) + 0.18 * a * Math.sin(Math.min(1, r) * Math.PI); break;
      case 'magnify': f = 1 - 0.45 * a * Math.max(0, 1 - r * 1.4); break;
      case 'sphere': f = 1 - 0.62 * a * Math.max(0, 1 - r * r); break;
      case 'dimple': f = 1 + 0.5 * a * Math.exp(-Math.pow(r * 3, 2)); break;
      case 'inner': f = 1 - 0.55 * a * Math.sin(Math.PI * Math.min(1, r)); break;
      case 'lens': f = r * (1 - 0.28 * a + 0.34 * a * r); break;
      case 'ring': f = r + 0.1 * a * Math.sin(r * 16 - t * 2); break;
      case 'droplet': f = 1 - 0.55 * a * Math.exp(-Math.pow(r * 2.4, 2)); break;
      default: f = 1 - 0.45 * a * (1 - Math.min(1, r));
    }
    res[0] = cx + nx * f * W * 0.5;
    res[1] = cy + ny * f * H * 0.5;
    return true;
  });
}

export function twirl(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  const cx = W / 2, cy = H / 2;
  const dir = 1;
  const power = rec.vortex ? 3.2 : 2.2;
  return remap(src, (x, y, res) => {
    const nx = (x - cx) / (W * 0.5), ny = (y - cy) / (H * 0.5);
    const r = Math.hypot(nx, ny);
    if (r < 0.0001) { res[0] = cx; res[1] = cy; return true; }
    let th = Math.atan2(ny, nx);
    const inside = Math.min(1, r);
    th += dir * a * power * Math.pow(1 - inside, 2);
    if (rec.vortex) th += time * 1.3;
    res[0] = cx + Math.cos(th) * r * (W * 0.5);
    res[1] = cy + Math.sin(th) * r * (H * 0.5);
    return true;
  });
}

export function ripple(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  const cx = W / 2, cy = H / 2;
  return remap(src, (x, y, res) => {
    const nx = (x - cx) / (W * 0.5), ny = (y - cy) / (H * 0.5);
    const r = Math.hypot(nx, ny);
    const f = 1 + 0.14 * a * Math.sin(r * 18 - time * 3.5) * Math.min(1, r * 2.5);
    res[0] = cx + nx * f * (W * 0.5);
    res[1] = cy + ny * f * (H * 0.5);
    return true;
  });
}

export function tunnel(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  const cx = W / 2, cy = H / 2;
  return remap(src, (x, y, res) => {
    const nx = (x - cx) / (W * 0.5), ny = (y - cy) / (H * 0.5);
    const r = Math.max(0.04, Math.hypot(nx, ny));
    const ang = Math.atan2(ny, nx) + time * 0.4;
    const rr = (0.16 + 0.1 * a) / r;
    res[0] = cx + Math.cos(ang) * rr * W * 0.5;
    res[1] = cy + Math.sin(ang) * rr * H * 0.5;
    return true;
  });
}

export function kaleido(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  const cx = W / 2, cy = H / 2;
  const seg = 6;
  const wedge = TAU / seg;
  const rot = time * 0.25;
  return remap(src, (x, y, res) => {
    const dx = x - cx, dy = y - cy;
    const r = Math.hypot(dx, dy) / (Math.min(W, H) * 0.5);
    let ang = Math.atan2(dy, dx) + rot;
    let m = ((ang % wedge) + wedge) % wedge;
    if (m > wedge / 2) m = wedge - m;
    const scale = 0.5 + 0.25 * a;
    res[0] = cx + Math.cos(m * 2 - Math.PI / 2) * r * scale * W * 0.5;
    res[1] = cy + Math.sin(m * 2 - Math.PI / 2) * r * scale * H * 0.5;
    return true;
  });
}

export function noiseWarp(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  const mode = rec.mode || 'displace';
  const step = Math.floor(time * 2) * 13;
  const sc = 1 / Math.max(24, Math.min(W, H) * 0.16);
  return remap(src, (x, y, res) => {
    const u = x * sc, v = y * sc;
    let dx = 0, dy = 0;
    if (mode === 'random') {
      const cell = 9;
      dx = (valNoise(Math.floor(x / cell) * 1.7, Math.floor(y / cell) * 1.7, 5 + step) * 2 - 1) * 0.09 * a * W;
      dy = (valNoise(Math.floor(x / cell) * 1.7, Math.floor(y / cell) * 1.7, 17 + step) * 2 - 1) * 0.09 * a * H;
    } else if (mode === 'turbulent') {
      dx = (fbm(u * 2.2 + time * 0.3, v * 2.2, step + 2, 4) * 2 - 1) * 0.2 * a * W;
      dy = (fbm(u * 2.2, v * 2.2 + time * 0.3, step + 9, 4) * 2 - 1) * 0.2 * a * H;
    } else if (mode === 'fractal') {
      dx = (fbm(u * 1.3 + time * 0.25, v * 1.3 - time * 0.15, 31 + step, 4) * 2 - 1) * 0.22 * a * W;
      dy = (fbm(u * 1.3 + 5.2, v * 1.3 + 1.7, 47 + step, 4) * 2 - 1) * 0.22 * a * H;
    } else if (mode === 'mosh') {
      const band = Math.floor(y / Math.max(6, H * 0.05));
      dx = (hashInt(band, Math.floor(time * 5), 7) - 0.5) * 0.25 * a * W + (valNoise(u * 3, v * 3, step) * 2 - 1) * 0.04 * a * W;
      dy = (hashInt(band, Math.floor(time * 5), 13) - 0.5) * 0.06 * a * H;
    } else if (mode === 'noise') {
      dx = (valNoise(u * 2 + time * 0.4, v * 2, 3 + step) * 2 - 1) * 0.16 * a * W;
      dy = (valNoise(u * 2, v * 2 + time * 0.4, 7 + step) * 2 - 1) * 0.16 * a * H;
    } else {
      dx = (valNoise(u * 1.8 + time * 0.3, v * 1.8, 11 + step) * 2 - 1) * 0.14 * a * W;
      dy = (valNoise(u * 1.8, v * 1.8 - time * 0.3, 29 + step) * 2 - 1) * 0.14 * a * H;
    }
    res[0] = x + dx;
    res[1] = y + dy;
    return true;
  });
}

export function polar(src, rec, p, time) {
  const W = src.width, H = src.height;
  const a = amountK(p);
  const cx = W / 2, cy = H / 2;
  if (rec.mode === 'displace') {
    return remap(src, (x, y, res) => {
      const nx = (x - cx) / (W * 0.5), ny = (y - cy) / (H * 0.5);
      const r = Math.hypot(nx, ny), ang = Math.atan2(ny, nx);
      const rr = r + 0.2 * a * Math.sin(ang * 6 + time * 2);
      res[0] = cx + Math.cos(ang) * rr * W * 0.5;
      res[1] = cy + Math.sin(ang) * rr * H * 0.5;
      return true;
    });
  }
  // Polar Coordinates: destination x = angle, y = radius.
  return remap(src, (x, y, res) => {
    const ang = (x / W) * TAU + time * 0.3;
    const r = (y / H) * (0.4 + 0.2 * a);
    res[0] = cx + Math.cos(ang) * r * W * 0.5;
    res[1] = cy + Math.sin(ang) * r * H * 0.5;
    return true;
  });
}
