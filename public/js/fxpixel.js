// Pixel and stylize effects: pixelate, RGB split, old TV, bump, pixel sort,
// halftone, edge modes, posterize, threshold, ASCII/matrix, scan/glitch,
// hex patterns, low poly, paint, curl.
import { TAU, clamp, mk, copyCanvas, pixData, hashInt, rng, avgColor, luma, mixc } from './fxutil.js';

const K = (p) => clamp((p.amount ?? 50) / 100, 0, 1) * clamp((p.strength ?? 100) / 100, 0, 1.5);

export function pixelate(src, rec, p) {
  const W = src.width, H = src.height;
  const k = K(p);
  const base = rec.block ? 1 : 0;
  const block = Math.max(2, Math.round(Math.min(W, H) * (0.005 + (base + k * 0.085) * 0.5)));
  const out = mk(W, H);
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;
  const { sd } = pixData(src);
  for (let y = 0; y < H; y += block) {
    for (let x = 0; x < W; x += block) {
      const sx = Math.min(W - 1, x + (block >> 1)), sy = Math.min(H - 1, y + (block >> 1));
      const o = (sy * W + sx) * 4;
      octx.fillStyle = `rgba(${sd[o]},${sd[o + 1]},${sd[o + 2]},${sd[o + 3] / 255})`;
      octx.fillRect(x, y, block, block);
    }
  }
  return out;
}

export function rgbSplit(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = K(p);
  const sh = Math.max(1, Math.round(W * 0.016 * (0.4 + k)));
  const { sd, dd, out, octx, od } = pixData(src);
  const dy = Math.round(sh * 0.25);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const xr = clamp(x + sh, 0, W - 1), xb = clamp(x - sh, 0, W - 1);
      const yr = clamp(y - dy, 0, H - 1);
      const ir = (yr * W + xr) * 4, ib = (y * W + xb) * 4;
      dd[o] = sd[ir]; dd[o + 1] = sd[o + 1]; dd[o + 2] = sd[ib + 2]; dd[o + 3] = Math.max(sd[o + 3], sd[ir + 3], sd[ib + 3]);
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function oldTV(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = K(p);
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const wob = Math.max(1, W * 0.012 * k);
  for (let y = 0; y < H; y += 2) {
    const dx = Math.sin(y * 0.12 + time * 6) * wob + Math.sin(y * 0.013 + time) * wob * 1.5;
    ctx.drawImage(src, 0, y, W, 2, dx - wob * 2, y, W + wob * 4, 2);
  }
  const { sd, dd, octx, od } = pixData(out);
  const sh = Math.max(1, Math.round(W * 0.005 * (0.5 + k)));
  const noiseAmt = 26 * k;
  for (let y = 0; y < H; y++) {
    const scan = (y % 4 < 2) ? 0.78 : 1;
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const ir = (y * W + clamp(x + sh, 0, W - 1)) * 4;
      const ib = (y * W + clamp(x - sh, 0, W - 1)) * 4;
      const n = (hashInt(x, y, Math.floor(time * 12)) - 0.5) * noiseAmt;
      dd[o] = clamp((sd[ir] + n) * scan, 0, 255);
      dd[o + 1] = clamp((sd[o + 1] + n) * scan, 0, 255);
      dd[o + 2] = clamp((sd[ib + 2] + n) * scan, 0, 255);
      dd[o + 3] = sd[o + 3];
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function bump(src, rec, p) {
  const W = src.width, H = src.height;
  const k = K(p);
  const { sd, dd, out, octx, od } = pixData(src);
  const lum = new Float32Array(W * H);
  for (let i = 0, j = 0; i < sd.length; i += 4, j++) lum[j] = luma(sd[i], sd[i + 1], sd[i + 2]);
  const gain = 0.6 + k * 2.4;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const xm = x > 0 ? x - 1 : x, xp = x < W - 1 ? x + 1 : x;
      const ym = y > 0 ? y - 1 : y, yp = y < H - 1 ? y + 1 : y;
      const dx = lum[y * W + xp] - lum[y * W + xm];
      const dy = lum[yp * W + x] - lum[ym * W + x];
      const sh = clamp(1 + (dx * 0.75 + dy) * gain * 6, 0.35, 2.1);
      dd[o] = clamp(sd[o] * sh, 0, 255);
      dd[o + 1] = clamp(sd[o + 1] * sh, 0, 255);
      dd[o + 2] = clamp(sd[o + 2] * sh, 0, 255);
      dd[o + 3] = sd[o + 3];
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function pixelSort(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = K(p);
  const { sd, out, octx, od } = pixData(src);
  const dd = od.data;
  const rows = new Uint32Array(H);
  for (let x = 0; x < W; x++) {
    let n = 0;
    const thresh = 0.42 - 0.18 * k;
    for (let y = 0; y < H; y++) {
      const o = (y * W + x) * 4;
      dd[o] = sd[o]; dd[o + 1] = sd[o + 1]; dd[o + 2] = sd[o + 2]; dd[o + 3] = sd[o + 3];
      if (luma(sd[o], sd[o + 1], sd[o + 2]) > thresh) rows[n++] = o;
    }
    if (n > 2) {
      const arr = Array.from(rows.subarray(0, n));
      arr.sort((a, b) => (sd[a] + sd[a + 1] + sd[a + 2]) - (sd[b] + sd[b + 1] + sd[b + 2]));
      const shift = Math.floor((Math.sin(time + x * 0.05) * 0.5 + 0.5) * k * n * 0.5);
      for (let i = 0; i < n; i++) {
        const to = arr[(i + shift) % n];
        dd[to] = sd[arr[i]]; dd[to + 1] = sd[arr[i] + 1]; dd[to + 2] = sd[arr[i] + 2];
      }
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function halftone(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.05, K(p));
  const mode = rec.mode || 'dots';
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const sd = pixData(src).sd;
  const px = (cx, cy) => {
    const x = clamp(cx | 0, 0, W - 1), y = clamp(cy | 0, 0, H - 1), o = (y * W + x) * 4;
    return [sd[o], sd[o + 1], sd[o + 2], sd[o + 3]];
  };
  ctx.fillStyle = '#07070c';
  ctx.fillRect(0, 0, W, H);
  if (mode === 'lines') {
    const step = Math.max(2, Math.round(Math.min(W, H) * (0.012 + 0.02 * k)));
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        let r = 0, g = 0, b = 0, c = 0;
        for (let yy = y; yy < Math.min(H, y + step); yy += 2) for (let xx = x; xx < Math.min(W, x + step); xx += 2) {
          const p = px(xx, yy); r += p[0]; g += p[1]; b += p[2]; c++;
        }
        if (!c) continue;
        const L = luma(r / c, g / c, b / c);
        ctx.fillStyle = `rgb(${r / c | 0},${g / c | 0},${b / c | 0})`;
        ctx.fillRect(x, y + step * (1 - L), step, step * L);
      }
    }
    return out;
  }
  const cell = Math.max(3, Math.round(Math.min(W, H) * (0.01 + 0.022 * k)));
  if (mode === 'cmyk') {
    const cols = [[0, 170, 255], [255, 60, 160], [255, 235, 60], [20, 20, 30]];
    for (let y = 0; y < H; y += cell) {
      for (let x = 0; x < W; x += cell) {
        const c = px(x + (cell >> 1), y + (cell >> 1));
        const L = luma(c[0], c[1], c[2]);
        const ink = 1 - L;
        cols.forEach((col, i) => {
          const ang = i * 0.55;
          const ox = Math.cos(ang) * cell * 0.22, oy = Math.sin(ang) * cell * 0.22;
          ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.82)`;
          ctx.beginPath();
          ctx.arc(x + cell / 2 + ox, y + cell / 2 + oy, Math.max(0.4, cell * 0.33 * Math.sqrt(ink)), 0, TAU);
          ctx.fill();
        });
      }
    }
    return out;
  }
  for (let y = 0; y < H; y += cell) {
    for (let x = 0; x < W; x += cell) {
      const c = px(x + (cell >> 1), y + (cell >> 1));
      if (c[3] < 10) continue;
      const L = luma(c[0], c[1], c[2]);
      const r = Math.max(0.4, cell * 0.62 * Math.sqrt(L));
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`;
      ctx.beginPath();
      ctx.arc(x + cell / 2, y + cell / 2, r, 0, TAU);
      ctx.fill();
    }
  }
  return out;
}

export function edges(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = K(p);
  const mode = rec.mode || 'find';
  const { sd, dd, out, octx, od } = pixData(src);
  const lum = new Float32Array(W * H);
  for (let i = 0, j = 0; i < sd.length; i += 4, j++) lum[j] = luma(sd[i], sd[i + 1], sd[i + 2]);
  const gain = 1.2 + k * 4.5;
  const levels = 5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const xm = x > 0 ? x - 1 : x, xp = x < W - 1 ? x + 1 : x;
      const ym = y > 0 ? y - 1 : y, yp = y < H - 1 ? y + 1 : y;
      const gx = -lum[ym * W + xm] - 2 * lum[y * W + xm] - lum[yp * W + xm] + lum[ym * W + xp] + 2 * lum[y * W + xp] + lum[yp * W + xp];
      const gy = -lum[ym * W + xm] - 2 * lum[ym * W + x] - lum[ym * W + xp] + lum[yp * W + xm] + 2 * lum[yp * W + x] + lum[yp * W + xp];
      const mag = clamp(Math.hypot(gx, gy) * gain, 0, 1);
      const r = sd[o], g = sd[o + 1], b = sd[o + 2], al = sd[o + 3];
      let rr = r, gg = g, bb = b;
      if (mode === 'emboss') {
        const e = clamp(0.5 + (lum[ym * W + xm] - lum[yp * W + xp]) * (1.5 + k * 3.5), 0, 1);
        rr = gg = bb = e * 255;
      } else if (mode === 'sketch') {
        const v = clamp(1 - mag * 2.4, 0, 1) * 255;
        rr = gg = bb = v;
      } else if (mode === 'blueprint') {
        rr = 10 + mag * 180; gg = 35 + mag * 220; bb = 90 + mag * 165;
      } else if (mode === 'comics') {
        const q = (v) => Math.round(Math.round((v / 255) * levels) / levels * 255);
        const dk = mag > 0.35 ? 0.15 : 1;
        rr = q(r) * dk; gg = q(g) * dk; bb = q(b) * dk;
      } else if (mode === 'contour') {
        const band = Math.floor(lum[y * W + x] * 8) % 2;
        rr = 20 + mag * 235; gg = 20 + mag * 220 + band * 20; bb = 30 + mag * 255;
        if (mag < 0.06) { rr = r * 0.15 + 10; gg = g * 0.15 + 14; bb = b * 0.15 + 24; }
      } else if (mode === 'xray') {
        const v = clamp(0.25 + (1 - lum[y * W + x]) * 0.7 + mag * 0.5, 0, 1) * 255;
        rr = v * 0.82; gg = v * 0.95; bb = v;
      } else if (mode === 'neon') {
        const pulse = 0.75 + 0.25 * Math.sin(x * 0.03 + y * 0.04 + time * 3);
        rr = mag * 90 + r * 0.02; gg = mag * 240 * pulse + g * 0.02; bb = mag * 255 + b * 0.02;
      } else {
        const v = mag * 255;
        rr = v; gg = v; bb = v;
      }
      dd[o] = clamp(rr, 0, 255); dd[o + 1] = clamp(gg, 0, 255); dd[o + 2] = clamp(bb, 0, 255);
      dd[o + 3] = mode === 'neon' || mode === 'contour' || mode === 'find' || mode === 'blueprint' || mode === 'xray' ? 255 : al;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function posterize(src, rec, p) {
  const W = src.width, H = src.height;
  const k = K(p);
  const levels = Math.max(2, Math.round(9 - k * 6));
  const { sd, dd, out, octx, od } = pixData(src);
  const q = (v) => Math.round(Math.round((v / 255) * levels) / levels * 255);
  for (let i = 0; i < sd.length; i += 4) {
    dd[i] = q(sd[i]); dd[i + 1] = q(sd[i + 1]); dd[i + 2] = q(sd[i + 2]); dd[i + 3] = sd[i + 3];
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function threshold(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = K(p);
  const { sd, dd, out, octx, od } = pixData(src);
  const cut = 0.5 + Math.sin(time * 1.5) * 0.12 * k;
  for (let i = 0; i < sd.length; i += 4) {
    const L = luma(sd[i], sd[i + 1], sd[i + 2]);
    const v = L > cut ? 255 : 0;
    dd[i] = dd[i + 1] = dd[i + 2] = v; dd[i + 3] = sd[i + 3];
  }
  octx.putImageData(od, 0, 0);
  return out;
}

export function ascii(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.1, K(p));
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const sctx = src.getContext('2d');
  const matrix = rec.mode === 'matrix';
  const cell = Math.max(7, Math.round(Math.min(W, H) * (0.05 - 0.02 * k)));
  ctx.fillStyle = '#03040a';
  ctx.fillRect(0, 0, W, H);
  const chars = matrix ? '01<>[]{}/*+-=#' : ' .:-=+*#%@';
  ctx.font = `700 ${Math.round(cell * 1.08)}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = Math.min(W - 1, Math.floor(c * cell + cell / 2));
      const sy = Math.min(H - 1, Math.floor(r * cell + cell / 2));
      const d = sctx.getImageData(sx, sy, 1, 1).data;
      const L = luma(d[0], d[1], d[2]);
      if (matrix) {
        if (L < 0.2 && hashInt(c, r, Math.floor(time * 6)) < 0.7) continue;
        const flick = hashInt(c, r + Math.floor(time * 8), 9);
        const ch = chars[(flick * chars.length) | 0];
        ctx.fillStyle = L > 0.65 ? 'rgba(190,255,210,0.95)' : 'rgba(40,255,120,0.85)';
        ctx.fillText(ch, c * cell + cell / 2, r * cell + cell / 2);
      } else {
        if (d[3] < 10) continue;
        const ch = chars[Math.min(chars.length - 1, Math.floor(L * chars.length))];
        ctx.fillStyle = `rgba(${d[0]},${d[1]},${d[2]},${Math.min(1, 0.35 + L * 0.9)})`;
        ctx.fillText(ch, c * cell + cell / 2, r * cell + cell / 2);
      }
    }
  }
  return out;
}

export function scan(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.1, K(p));
  const mode = rec.mode || 'scan';
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const seedT = Math.floor(time * 10);

  if (mode === 'static') {
    const sctx = src.getContext('2d');
    const sd = sctx.getImageData(0, 0, W, H).data;
    const d = ctx.getImageData(0, 0, W, H);
    const dd = d.data;
    const n = 110 * k + 20;
    for (let i = 0; i < dd.length; i += 4) {
      const g = (hashInt(i >> 2, seedT, 5) * 255);
      dd[i] = sd[i] * 0.22 + g * 0.78;
      dd[i + 1] = sd[i + 1] * 0.22 + g * 0.78;
      dd[i + 2] = sd[i + 2] * 0.22 + g * 0.78;
      dd[i + 3] = Math.max(sd[i + 3], 200);
    }
    ctx.putImageData(d, 0, 0);
    return out;
  }

  if (mode === 'glitch') {
    const bands = 4 + Math.floor(k * 8);
    for (let b = 0; b < bands; b++) {
      if (hashInt(b, seedT, 3) < 0.45) continue;
      const y0 = Math.floor(hashInt(b, seedT, 7) * H);
      const hh = Math.max(2, Math.floor(hashInt(b, seedT, 11) * H * 0.12));
      const dx = (hashInt(b, seedT, 17) - 0.5) * W * 0.25 * (0.4 + k);
      ctx.drawImage(src, 0, y0, W, hh, dx, y0, W, hh);
    }
    const sh = Math.round(W * 0.01 * (0.5 + k));
    const d = ctx.getImageData(0, 0, W, H);
    const dd = d.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4;
        const ir = (y * W + clamp(x + sh, 0, W - 1)) * 4;
        const ib = (y * W + clamp(x - sh, 0, W - 1)) * 4;
        dd[o] = dd[ir]; dd[o + 2] = dd[ib + 2];
      }
    }
    ctx.putImageData(d, 0, 0);
    return out;
  }

  // VHS / CRT: row jitter, colour split, scanlines and noise.
  if (mode === 'vhs' || mode === 'crt') {
    const jitter = mode === 'vhs' ? W * 0.035 * k : W * 0.008 * k;
    for (let y = 0; y < H; y += 3) {
      const dx = Math.sin(y * 0.02 + time * 3) * jitter * 0.4 + (hashInt(y >> 1, seedT, 21) - 0.5) * jitter;
      ctx.drawImage(src, 0, y, W, 3, dx, y, W, 3);
    }
  }
  const d = ctx.getImageData(0, 0, W, H);
  const dd = d.data;
  const lineStep = Math.max(2, Math.round(3 + 3 * (1 - k)));
  for (let y = 0; y < H; y++) {
    const dark = (y % lineStep) < lineStep / 2;
    const wobble = mode === 'crt' ? Math.sin(y * 0.04 + time * 2) * 2 : 0;
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const m = dark ? 1 - 0.34 * k : 1;
      const n = (hashInt(x, y, seedT) - 0.5) * 30 * k;
      dd[o] = clamp(dd[o] * m + n + wobble, 0, 255);
      dd[o + 1] = clamp(dd[o + 1] * m + n * 0.4, 0, 255);
      dd[o + 2] = clamp(dd[o + 2] * m + n, 0, 255);
    }
  }
  ctx.putImageData(d, 0, 0);
  if (mode === 'crt') {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  return out;
}

export function hexPattern(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.08, K(p));
  const mode = rec.mode || 'overlay';
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const sctx = src.getContext('2d');
  const R = Math.max(7, Math.round(Math.min(W, H) * (0.055 + 0.03 * k)));
  const dx = R * 1.72, dy = R * 1.5;
  const rows = Math.ceil(H / dy) + 2, cols = Math.ceil(W / dx) + 2;
  if (mode !== 'mosaic') ctx.drawImage(src, 0, 0);
  else { ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, W, H); }
  for (let r = -1; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      const cx = c * dx + (r % 2 ? dx / 2 : 0), cy = r * dy;
      if (mode === 'mosaic' || mode === 'array') {
        const sx = clamp(Math.floor(cx), 0, W - 1), sy = clamp(Math.floor(cy), 0, H - 1);
        const col = sctx.getImageData(sx, sy, 1, 1).data;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + i * Math.PI / 3;
          const rr = mode === 'array' ? R * 0.86 : R;
          const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${Math.max(0.25, col[3] / 255)})`;
        ctx.fill();
        if (mode === 'overlay') { ctx.strokeStyle = 'rgba(124,200,255,0.42)'; ctx.lineWidth = 1; ctx.stroke(); }
      } else {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + i * Math.PI / 3;
          const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(215,248,74,${0.35 + 0.35 * k})`;
        ctx.lineWidth = Math.max(1, R * 0.05);
        ctx.stroke();
      }
    }
  }
  return out;
}

export function poly(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.1, K(p));
  const mode = rec.mode || 'low';
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const sctx = src.getContext('2d');
  const cols = Math.max(4, Math.round(12 - 4 * k)), rows = Math.max(3, Math.round(cols * H / W));
  const cw = W / cols, ch = H / rows;
  const jit = mode === 'crystal' ? 0.85 : 0.42;
  const pts = [];
  for (let r = 0; r <= rows; r++) {
    pts.push([]);
    for (let c = 0; c <= cols; c++) {
      const edge = r === 0 || c === 0 || r === rows || c === cols;
      const jx = edge ? 0 : (hashInt(c, r, 5 + Math.floor(time * 0.5)) - 0.5) * cw * jit;
      const jy = edge ? 0 : (hashInt(c, r, 9 + Math.floor(time * 0.5)) - 0.5) * ch * jit;
      pts[r].push([c * cw + jx, r * ch + jy]);
    }
  }
  const sdP = pixData(src).sd;
  const sample = (x, y) => {
    const xx = clamp(Math.floor(x), 0, W - 1), yy = clamp(Math.floor(y), 0, H - 1), o = (yy * W + xx) * 4;
    return [sdP[o], sdP[o + 1], sdP[o + 2], sdP[o + 3]];
  };
  const tri = (a, b, c, seed) => {
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3;
    const d = sample(cx, cy);
    const sh = mode === 'crystal' ? 0.7 + hashInt(seed, 3, 29) * 0.65 : 0.86 + hashInt(seed, 3, 29) * 0.28;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath();
    ctx.fillStyle = `rgba(${clamp(d[0] * sh, 0, 255) | 0},${clamp(d[1] * sh, 0, 255) | 0},${clamp(d[2] * sh, 0, 255) | 0},${Math.max(0.25, d[3] / 255)})`;
    ctx.fill();
    if (mode === 'crystal') { ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke(); }
  };
  let seed = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = pts[r][c], b = pts[r][c + 1], d = pts[r + 1][c], e = pts[r + 1][c + 1];
      if ((r + c) % 2) { tri(a, b, d, seed++); tri(b, e, d, seed++); }
      else { tri(a, b, e, seed++); tri(a, e, d, seed++); }
    }
  }
  return out;
}

export function paint(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.1, K(p));
  const mode = rec.mode || 'oil';
  const smallW = Math.max(8, Math.round(W * (mode === 'oil' ? 0.22 : 0.3)));
  const smallH = Math.max(8, Math.round(H * (mode === 'oil' ? 0.22 : 0.3)));
  const small = mk(smallW, smallH);
  small.getContext('2d').drawImage(src, 0, 0, smallW, smallH);
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(small, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H);
  const dd = d.data;
  const levels = mode === 'oil' ? Math.max(3, Math.round(7 - k * 3)) : 5;
  const q = (v) => Math.round(Math.round((v / 255) * levels) / levels * 255);
  for (let i = 0; i < dd.length; i += 4) {
    let r = q(dd[i]), g = q(dd[i + 1]), b = q(dd[i + 2]);
    if (mode === 'water') {
      const L = (r + g + b) / 3;
      r = r * 0.82 + L * 0.25 + 12; g = g * 0.86 + L * 0.18 + 14; b = b * 0.9 + L * 0.12 + 22;
    }
    dd[i] = clamp(r, 0, 255); dd[i + 1] = clamp(g, 0, 255); dd[i + 2] = clamp(b, 0, 255);
  }
  ctx.putImageData(d, 0, 0);
  return out;
}

export function curl(src, rec, p, time) {
  // Paper curl: wave distortion plus rolled bottom-right corner shadow.
  const W = src.width, H = src.height;
  const out = copyCanvas(src);
  const ctx = out.getContext('2d');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W, H * 0.72);
  ctx.quadraticCurveTo(W * 0.8, H * 0.9, W * 0.68, H);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(src, 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  const g = ctx.createLinearGradient(W * 0.62, H * 0.7, W * 0.86, H * 0.9);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(W * 0.68, H);
  ctx.quadraticCurveTo(W * 0.78, H * 0.84, W, H * 0.72);
  ctx.lineTo(W, H * 0.78);
  ctx.quadraticCurveTo(W * 0.86, H * 0.92, W * 0.74, H);
  ctx.closePath();
  ctx.fill();
  return out;
}

export function glass(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.1, K(p));
  const cell = Math.max(8, Math.round(Math.min(W, H) * (0.07 + 0.06 * k)));
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const sctx = src.getContext('2d');
  const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cell, y = r * cell;
      const tr = Math.floor(time * 1.5);
      const ox = (hashInt(c, r, 5 + tr) - 0.5) * cell * 0.9 * k;
      const oy = (hashInt(c, r, 11 + tr) - 0.5) * cell * 0.9 * k;
      const sx = x + ox, sy = y + oy;
      ctx.drawImage(src, sx, sy, cell, cell, x, y, cell, cell);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }
  if (rec.diffusion) {
    const b = copyCanvas(out);
    out.getContext('2d').filter = `blur(${Math.max(1, cell * 0.12)}px)`;
    out.getContext('2d').drawImage(b, 0, 0);
    out.getContext('2d').filter = 'none';
  }
  return out;
}

// Motion streak blurs: linear (direction), spin (rotation), zoom (scale).
export function streaks(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.05, K(p));
  const mode = rec.mode || 'linear';
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const n = 12;
  ctx.imageSmoothingEnabled = true;
  if (mode === 'spin') {
    const ang = (0.06 + 0.5 * k) * (H / Math.max(1, W) < 0.8 ? 0.4 : 1);
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.globalAlpha = i === n - 1 ? 1 : 0.09;
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-ang + (2 * ang * i) / (n - 1));
      ctx.scale(0.86, 0.86);
      ctx.drawImage(src, -W / 2, -H / 2);
      ctx.restore();
    }
    return out;
  }
  if (mode === 'zoom') {
    const maxS = 1.04 + 0.42 * k;
    for (let i = 0; i < n; i++) {
      const sc = 1 + (maxS - 1) * (i / (n - 1));
      ctx.save();
      ctx.globalAlpha = i === n - 1 ? 1 : 0.09;
      ctx.translate(W / 2, H / 2);
      ctx.scale(sc, sc);
      ctx.drawImage(src, -W / 2, -H / 2);
      ctx.restore();
    }
    return out;
  }
  // linear directional smear (direction = 0 is horizontal; vertical for BCC Blur V)
  const len = W * (0.05 + 0.38 * k) * (rec.vertical ? 0 : 1);
  const vlen = H * (0.05 + 0.38 * k) * (rec.vertical ? 1 : 0);
  const dx = rec.vertical ? 0 : len;
  const dy = vlen;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.drawImage(src, t * dx, t * dy);
    ctx.restore();
  }
  return out;
}

export function shatter(src, rec, p, time) {
  const W = src.width, H = src.height;
  const k = Math.max(0.1, K(p));
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const cols = 6, rows = 4;
  const cw = W / cols, ch = H / rows;
  const P = [];
  for (let r = 0; r <= rows; r++) {
    P.push([]);
    for (let c = 0; c <= cols; c++) {
      const edge = r === 0 || c === 0 || r === rows || c === cols;
      const jx = edge ? 0 : (hashInt(c, r, 3) - 0.5) * cw * 0.6;
      const jy = edge ? 0 : (hashInt(c, r, 7) - 0.5) * ch * 0.6;
      P[r].push([c * cw + jx, r * ch + jy]);
    }
  }
  const shard = (a, b, c, seed) => {
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3;
    const ang = (hashInt(seed, 2, 17) - 0.5) * 0.5 * k;
    const ox = (hashInt(seed, 4, 23) - 0.5) * W * 0.08 * k;
    const oy = (hashInt(seed, 6, 31) - 0.5) * H * 0.1 * k;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath();
    ctx.clip();
    ctx.translate(cx + ox, cy + oy);
    ctx.rotate(ang);
    ctx.translate(-cx, -cy);
    ctx.drawImage(src, 0, 0);
    ctx.restore();
  };
  let seed = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = P[r][c], b = P[r][c + 1], d = P[r + 1][c], e = P[r + 1][c + 1];
      if ((r + c) % 2) { shard(a, b, d, seed++); shard(b, e, d, seed++); }
      else { shard(a, b, e, seed++); shard(a, e, d, seed++); }
    }
  }
  return out;
}
