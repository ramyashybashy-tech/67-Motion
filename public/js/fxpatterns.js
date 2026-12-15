// Generated visuals (patterns, particles, backgrounds) and procedural scenes
// for generate.*, threeD environment effects, studio100 backgrounds and nature.
import { TAU, clamp, mk, avgColor, mixc, rgb, fbm, valNoise, hashInt, rng } from './fxutil.js';

const ACCENT = [124, 200, 255];
const LIME = [215, 248, 74];
const PINK = [255, 90, 130];
const PURPLE = [140, 95, 255];
const DEEP = [9, 12, 26];
const ORANGE = [255, 150, 60];

const K = (p) => clamp((p.amount ?? 50) / 100, 0, 1) * clamp((p.strength ?? 100) / 100, 0, 1.5);

function bg(ctx, W, H, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, W * 0.25, H);
  g.addColorStop(0, rgb(c1));
  g.addColorStop(1, rgb(c2));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function field(W, H, fn) {
  const lw = Math.max(24, Math.min(160, Math.round(W / 6)));
  const lh = Math.max(16, Math.min(120, Math.round(H / 6)));
  const c = mk(lw, lh);
  const x = c.getContext('2d');
  const img = x.createImageData(lw, lh);
  const d = img.data;
  for (let j = 0; j < lh; j++) {
    for (let i = 0; i < lw; i++) {
      const col = fn(i / lw, j / lh);
      const o = (j * lw + i) * 4;
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = col[3] == null ? 255 : col[3];
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

export function gen(src, rec, p, time) {
  const W = src.width, H = src.height;
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const kind = rec.kind || 'grid';
  const k = Math.max(0.15, K(p));
  const avg = avgColor(src);
  const base = mixc(avg, ACCENT, 0.45);
  const u = Math.min(W, H);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, rgb(mixc(DEEP, base, 0.25)));
  g.addColorStop(1, rgb(mixc(DEEP, PURPLE, 0.18)));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (kind === 'grid') {
    const step = Math.max(14, u * 0.1);
    const off = (time * step * 0.5) % step;
    ctx.save();
    ctx.strokeStyle = rgb(ACCENT, 0.9);
    ctx.lineWidth = Math.max(1.2, u * 0.006);
    ctx.shadowColor = rgb(ACCENT, 0.9);
    ctx.shadowBlur = u * 0.03;
    for (let x = -step + off; x < W + step; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = -step + off; y < H + step; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = rgb(LIME, 0.95);
    for (let x = -step + off; x < W + step; x += step) for (let y = -step + off; y < H + step; y += step) { ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, u * 0.008), 0, TAU); ctx.fill(); }
    return out;
  }
  if (kind === 'checker') {
    const cell = Math.max(10, u * 0.1);
    for (let j = 0; j < Math.ceil(H / cell); j++) for (let i = 0; i < Math.ceil(W / cell); i++) {
      ctx.fillStyle = (i + j) % 2 ? rgb(mixc(DEEP, base, 0.5)) : rgb(mixc(DEEP, PURPLE, 0.3));
      ctx.fillRect(i * cell, j * cell, cell, cell);
    }
    ctx.save(); ctx.translate((time * cell) % (cell * 2), 0); ctx.fillStyle = 'rgba(0,0,0,0.0001)'; ctx.restore();
    return out;
  }
  if (kind === 'dots') {
    const step = Math.max(12, u * 0.1);
    const rad = step * (0.18 + 0.12 * k);
    for (let j = 0; j * step < H + step; j++) for (let i = 0; i * step < W + step; i++) {
      ctx.fillStyle = (i + j) % 2 ? rgb(base, 0.95) : rgb(PINK, 0.95);
      ctx.beginPath(); ctx.arc(i * step + (j % 2 ? step / 2 : 0), j * step, rad, 0, TAU); ctx.fill();
    }
    return out;
  }
  if (kind === 'stripes') {
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 4); ctx.translate(-W, -H);
    const sw = Math.max(10, u * 0.075);
    for (let x = 0; x < W * 2.4; x += sw * 2) {
      ctx.fillStyle = rgb(base, 0.92); ctx.fillRect(x + (time * sw * 0.4) % (sw * 2), 0, sw, H * 2);
      ctx.fillStyle = rgb(PINK, 0.85); ctx.fillRect(x + sw + (time * sw * 0.4) % (sw * 2), 0, sw * 0.4, H * 2);
    }
    ctx.restore();
    return out;
  }
  if (kind === 'hex') {
    const R = Math.max(8, u * 0.075);
    for (let r = -1; r * R * 1.5 < H + R; r++) for (let c = -1; c * R * 1.72 < W + R; c++) {
      const cx = c * R * 1.72 + (r % 2 ? R * 0.86 : 0), cy = r * R * 1.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; const x = cx + Math.cos(a) * R * 0.92, y = cy + Math.sin(a) * R * 0.92; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.closePath();
      ctx.fillStyle = (r + c) % 2 ? rgb(mixc(DEEP, base, 0.45), 0.9) : rgb(mixc(DEEP, PURPLE, 0.35), 0.9);
      ctx.fill();
      ctx.strokeStyle = rgb(ACCENT, 0.55); ctx.lineWidth = Math.max(1, R * 0.045); ctx.stroke();
    }
    return out;
  }
  if (kind === 'gradient' || kind === 'radialGrad' || kind === 'solid') {
    if (kind === 'solid') { ctx.fillStyle = rgb(mixc(avg, ACCENT, 0.5 + 0.2 * Math.sin(time))); ctx.fillRect(0, 0, W, H); return out; }
    if (kind === 'radialGrad') {
      const rg = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
      rg.addColorStop(0, rgb(mixc(LIME, ACCENT, 0.5))); rg.addColorStop(0.45, rgb(base)); rg.addColorStop(1, rgb(DEEP));
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H); return out;
    }
    const lg = ctx.createLinearGradient(0, 0, W, H);
    const sh = (time * 0.08) % 1;
    lg.addColorStop(0, rgb(PINK)); lg.addColorStop(0.5 + 0.1 * Math.sin(time + sh * 6), rgb(mixc(ACCENT, PURPLE, 0.4))); lg.addColorStop(1, rgb(LIME));
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); return out;
  }
  if (kind === 'plasma' || kind === 'aurora' || kind === 'clouds' || kind === 'noise' || kind === 'fractal') {
    const t = time * 0.7;
    const seed = Math.floor(time * 0.3) * 3;
    let small;
    if (kind === 'plasma') {
      small = field(W, H, (x, y) => {
        const v = Math.sin(x * 9 + t) + Math.sin((y * 7 + t) * 1.3) + Math.sin((x + y) * 8 + t * 0.8) + Math.sin(Math.hypot(x - 0.5, y - 0.5) * 18 - t * 1.5);
        const a = 0.5 + 0.5 * Math.sin(v * 1.5);
        return mixc(mixc(PURPLE, base, a), mixc(PINK, LIME, a), 0.5 + 0.5 * Math.sin(v));
      });
    } else if (kind === 'aurora') {
      small = field(W, H, (x, y) => {
        const band = Math.sin(x * 3 + t * 0.5 + Math.sin(y * 4) * 1.4) * 0.5 + 0.5;
        const glow = Math.exp(-Math.pow((y - 0.35 - band * 0.35) * 3.2, 2)) * (0.55 + 0.45 * Math.sin(x * 14 + t * 2));
        const basec = mixc(DEEP, [10, 20, 60], 0.5);
        const c = mixc(mixc([40, 230, 170], PURPLE, y), basec, clamp(glow * 1.25 * (0.5 + 0.5 * k), 0, 1));
        return c;
      });
    } else if (kind === 'fractal') {
      small = field(W, H, (x, y) => {
        const v = fbm(x * 3.4 + t * 0.25, y * 3.4 - t * 0.15, 11 + seed, 4);
        const c = mixc(mixc(DEEP, PURPLE, v), mixc(PINK, ORANGE, v), Math.pow(v, 2.2));
        return c;
      });
    } else {
      small = field(W, H, (x, y) => {
        const v = fbm(x * 3 + t * 0.12, y * 3, 7 + seed, 4);
        const c = kind === 'noise' ? mixc(DEEP, base, v) : mixc(mixc(DEEP, [70, 110, 170], v), [235, 242, 255], Math.max(0, v - 0.45) * 1.4);
        return c;
      });
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(small, 0, 0, W, H);
    return out;
  }
  if (kind === 'stars') {
    const t = time;
    bg(ctx, W, H, [4, 6, 18], [16, 12, 42]);
    const rnd = rng(91);
    for (let i = 0; i < 220; i++) {
      const x = rnd() * W * (0.55 + 0.45 * rnd()), y = rnd() * H * (0.55 + 0.45 * rnd());
      const s = 0.5 + rnd() * 2.2, tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (1 + rnd() * 2) + i));
      ctx.fillStyle = i % 9 === 0 ? rgb(PINK, tw) : i % 7 === 0 ? rgb(ACCENT, tw) : `rgba(255,255,255,${tw * 0.9})`;
      ctx.beginPath(); ctx.arc(x, y, s * (0.8 + 0.2 * Math.sin(t * 2 + i)) * (u / 500), 0, TAU); ctx.fill();
    }
    return out;
  }
  if (kind === 'snow' || kind === 'rain' || kind === 'confetti' || kind === 'particles' || kind === 'bubbles' || kind === 'fire' || kind === 'fireworks') {
    const cold = kind === 'snow';
    bg(ctx, W, H, cold ? [12, 24, 52] : [8, 9, 18], cold ? [34, 58, 100] : kind === 'fire' ? [40, 12, 6] : [16, 12, 34]);
    const n = kind === 'rain' ? 140 : kind === 'snow' ? 130 : 90;
    const rnd = rng(kind === 'fire' ? 55 : 23);
    for (let i = 0; i < n; i++) {
      const bx = rnd(), sp = 0.15 + rnd() * 0.55, ph = rnd() * 10, sz = 0.4 + rnd() * 1.4;
      const tt = (time * sp * 0.35 + ph) % 1;
      if (kind === 'snow') {
        const x = bx * W + Math.sin(time * 1.2 + ph * 5) * W * 0.04, y = tt * H;
        ctx.fillStyle = `rgba(255,255,255,${0.55 + 0.4 * rnd()})`;
        ctx.beginPath(); ctx.arc(x, y, sz * u * 0.012, 0, TAU); ctx.fill();
      } else if (kind === 'rain') {
        const x = bx * W, y = tt * H;
        ctx.strokeStyle = 'rgba(140,200,255,0.55)'; ctx.lineWidth = Math.max(1, u * 0.0025);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - W * 0.02, y + H * 0.06 * (0.5 + sz)); ctx.stroke();
      } else if (kind === 'confetti') {
        const x = bx * W + Math.sin(time * 2 + ph) * W * 0.05, y = tt * H;
        ctx.save(); ctx.translate(x, y); ctx.rotate(time * 2 * sp + ph);
        ctx.fillStyle = rgb([[124, 200, 255], [215, 248, 74], [255, 90, 130], [255, 210, 80], [140, 95, 255]][i % 5]);
        ctx.fillRect(-sz * u * 0.012, -sz * u * 0.006, sz * u * 0.024, sz * u * 0.012); ctx.restore();
      } else if (kind === 'bubbles') {
        const x = bx * W + Math.sin(time * 1.4 + ph) * W * 0.03, y = H - tt * H;
        ctx.strokeStyle = rgb(ACCENT, 0.7); ctx.fillStyle = rgb(ACCENT, 0.12); ctx.lineWidth = Math.max(1, u * 0.002);
        ctx.beginPath(); ctx.arc(x, y, sz * u * 0.03, 0, TAU); ctx.fill(); ctx.stroke();
      } else if (kind === 'particles') {
        const x = bx * W, y = H - tt * H;
        ctx.fillStyle = rgb(i % 2 ? LIME : ACCENT, 0.85); ctx.shadowColor = rgb(ACCENT, 0.9); ctx.shadowBlur = u * 0.015;
        ctx.beginPath(); ctx.arc(x + Math.sin(time + ph) * 10, y, sz * u * 0.008, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
      } else if (kind === 'fire') {
        const x = W * 0.5 + (bx - 0.5) * W * (0.25 + tt * 0.45) + Math.sin(time * 3 + ph) * W * 0.03;
        const y = H * 0.92 - tt * H * 0.78;
        ctx.fillStyle = rgb(mixc([255, 235, 120], [255, 70, 20], tt), (1 - tt) * 0.85);
        ctx.beginPath(); ctx.arc(x, y, sz * u * 0.035 * (1 - tt * 0.7), 0, TAU); ctx.fill();
      } else {
        // fireworks: three bursts
        const burst = Math.floor(time * 0.8 + i * 0.001) % 3;
        const cx = W * [0.3, 0.68, 0.5][burst], cy = H * [0.38, 0.32, 0.55][burst];
        const age = (time * 0.8) % 1;
        const ang = (i / n) * TAU, dist = (0.12 + 0.28 * age) * u * (0.6 + rnd() * 0.4);
        ctx.fillStyle = rgb([[255, 220, 120], [124, 200, 255], [255, 110, 150]][burst], (1 - age) * 0.95);
        ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist + age * age * H * 0.1, Math.max(1, u * 0.006 * (1 - age * 0.5)), 0, TAU); ctx.fill();
      }
    }
    return out;
  }
  if (kind === 'lightning') {
    bg(ctx, W, H, [7, 9, 24], [26, 28, 54]);
    const rnd = rng(Math.floor(time * 4) + 3);
    const bolt = (x0, y0, x1, y1, gen2) => {
      ctx.strokeStyle = gen2 === 0 ? 'rgba(170,215,255,0.95)' : rgb(ACCENT, 0.5);
      ctx.shadowColor = rgb(ACCENT, 1); ctx.shadowBlur = u * 0.05;
      ctx.lineWidth = Math.max(1.5, u * 0.008 * (gen2 === 0 ? 1 : 0.55));
      ctx.beginPath(); ctx.moveTo(x0, y0);
      const segs = 7;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        ctx.lineTo(lerp2(x0, x1, t) + (rnd() - 0.5) * W * 0.14 * (1 - t * 0.4), lerp2(y0, y1, t));
      }
      ctx.stroke(); ctx.shadowBlur = 0;
    };
    bolt(W * (0.4 + rnd() * 0.2), 0, W * (0.35 + rnd() * 0.3), H, 0);
    bolt(W * 0.55, H * 0.4, W * 0.82, H * 0.78, 1);
    return out;
  }
  if (kind === 'dna') {
    bg(ctx, W, H, [6, 10, 28], [20, 14, 48]);
    const steps = 44;
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? rgb(PINK, 0.9) : rgb(ACCENT, 0.95);
      ctx.lineWidth = Math.max(2, u * 0.012);
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * W;
        const ph = i * 0.42 + time * 1.6 + pass * Math.PI;
        const y = H * 0.75 - i * (H * 0.5 / steps) + Math.sin(ph) * H * 0.22;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i <= steps; i += 2) {
      const x = (i / steps) * W, base = H * 0.75 - i * (H * 0.5 / steps);
      const y1 = base + Math.sin(i * 0.42 + time * 1.6) * H * 0.22, y2 = base + Math.sin(i * 0.42 + time * 1.6 + Math.PI) * H * 0.22;
      ctx.strokeStyle = rgb(LIME, 0.5); ctx.lineWidth = Math.max(1, u * 0.004);
      ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke();
    }
    return out;
  }
  if (kind === 'heart' || kind === 'star') {
    bg(ctx, W, H, [16, 8, 24], [40, 10, 36]);
    const pulse = 1 + 0.08 * Math.sin(time * 5);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale((u * 0.3 * pulse) / 16, (u * 0.3 * pulse) / 16);
    ctx.shadowColor = kind === 'heart' ? rgb(PINK, 0.95) : rgb(LIME, 0.95); ctx.shadowBlur = 22;
    ctx.fillStyle = kind === 'heart' ? rgb(PINK) : rgb(LIME);
    ctx.beginPath();
    if (kind === 'heart') {
      for (let i = 0; i <= 60; i++) { const t = (i / 60) * TAU; const x = 16 * Math.pow(Math.sin(t), 3); const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    } else {
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 16; const a = -Math.PI / 2 + i * Math.PI / 5; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
    return out;
  }
  if (kind === 'mandala') {
    bg(ctx, W, H, [10, 8, 26], [22, 12, 40]);
    const cx = W / 2, cy = H / 2, R = u * 0.34 * (0.75 + 0.15 * k);
    const petals = 12;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(time * 0.35);
    for (let ring = 0; ring < 4; ring++) {
      const rr = R * (0.3 + ring * 0.23);
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * TAU + ring * 0.2;
        ctx.save(); ctx.rotate(a);
        ctx.strokeStyle = rgb([ACCENT, LIME, PINK, PURPLE][ring], 0.85);
        ctx.lineWidth = Math.max(1.2, u * 0.005);
        ctx.beginPath(); ctx.ellipse(rr * 0.55, 0, rr * 0.42, rr * 0.16, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.fillStyle = rgb(LIME, 0.9);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + time * 0.5; ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.1, Math.sin(a) * R * 0.1, u * 0.012, 0, TAU); ctx.fill(); }
    ctx.restore();
    return out;
  }
  if (kind === 'ribbon') {
    bg(ctx, W, H, [8, 8, 22], [18, 10, 38]);
    for (let j = 0; j < 4; j++) {
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const x = (i / 60) * W;
        const y = H * (0.32 + j * 0.12) + Math.sin(i * 0.22 + time * 1.8 + j * 1.3) * H * 0.16;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgb([[ACCENT], [PINK], [LIME], [PURPLE]][j][0], 0.85);
      ctx.lineWidth = Math.max(3, u * 0.028 * (0.6 + 0.4 * Math.sin(time + j)));
      ctx.lineCap = 'round'; ctx.stroke();
    }
    return out;
  }
  if (kind === 'wave') {
    bg(ctx, W, H, [4, 10, 16], [8, 22, 26]);
    ctx.lineWidth = Math.max(1.5, u * 0.006);
    for (let j = 0; j < 5; j++) {
      ctx.strokeStyle = rgb(j % 2 ? LIME : [60, 230, 180], 0.85);
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const x = (i / 80) * W;
        const env = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.11 + time * 2 + j));
        const y = H / 2 + Math.sin(i * 0.42 + time * (2.4 + j * 0.4) + j) * H * 0.3 * env;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    return out;
  }
  if (kind === 'countdown') {
    bg(ctx, W, H, [14, 14, 22], [34, 32, 46]);
    const n = 3 - (Math.floor(time) % 3);
    const R = u * 0.3;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = Math.max(3, u * 0.018);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgb(LIME); ctx.beginPath(); ctx.arc(W / 2, H / 2, R, -Math.PI / 2, -Math.PI / 2 + TAU * (((time % 1) + 1) % 1 || 0.999)); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(u * 0.34)}px Inter, Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), W / 2, H / 2 + u * 0.01);
    return out;
  }
  if (kind === 'clapboard') {
    bg(ctx, W, H, [18, 18, 24], [10, 10, 14]);
    const th = u * 0.16;
    ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.rotate(-0.08);
    ctx.fillStyle = '#f4f4f6'; ctx.fillRect(-W * 0.36, -th, W * 0.72, th * 0.25);
    for (let i = 0; i < 10; i++) { ctx.fillStyle = i % 2 ? '#f4f4f6' : '#101014'; ctx.save(); ctx.translate(-W * 0.36 + i * W * 0.072, -th); ctx.transform(1, 0, -0.35, 1, 0, 0); ctx.fillRect(0, 0, W * 0.036, th * 0.6); ctx.restore(); }
    ctx.fillStyle = rgb(LIME); ctx.fillRect(-W * 0.36, -th + th * 0.72, W * 0.72, th * 0.1);
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(u * 0.1)}px Inter, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('67 MOTION', W / 2, H * 0.62);
    return out;
  }
  if (kind === 'rays') {
    bg(ctx, W, H, [8, 8, 22], [24, 14, 46]);
    const cx = W / 2, cy = H / 2, n = 22;
    const t = time * 0.35;
    const R = Math.hypot(W, H);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + t, w = (TAU / n) * (0.22 + 0.28 * (0.5 + 0.5 * Math.sin(i * 2.3 + time * 1.5)));
      const col = [[124, 200, 255], [255, 90, 130], [215, 248, 74], [140, 95, 255]][i % 4];
      const g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g2.addColorStop(0, rgb(col, 0.55 * k));
      g2.addColorStop(0.6, rgb(col, 0.16 * k));
      g2.addColorStop(1, rgb(col, 0));
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a0 - w) * R, cy + Math.sin(a0 - w) * R);
      ctx.lineTo(cx + Math.cos(a0 + w) * R, cy + Math.sin(a0 + w) * R);
      ctx.closePath();
      ctx.fill();
    }
    const g3 = ctx.createRadialGradient(cx, cy, 0, cx, cy, u * 0.22);
    g3.addColorStop(0, 'rgba(255,255,255,0.95)');
    g3.addColorStop(0.35, rgb(ACCENT, 0.6));
    g3.addColorStop(1, rgb(ACCENT, 0));
    ctx.fillStyle = g3;
    ctx.beginPath(); ctx.arc(cx, cy, u * 0.22, 0, TAU); ctx.fill();
    return out;
  }
  if (kind === 'eclipse') {
    bg(ctx, W, H, [3, 5, 16], [18, 10, 34]);
    const rnd3 = rng(77);
    for (let i = 0; i < 110; i++) { ctx.fillStyle = `rgba(255,255,255,${0.25 + rnd3() * 0.6})`; ctx.fillRect(rnd3() * W, rnd3() * H, Math.max(1, u * 0.004), Math.max(1, u * 0.004)); }
    const cx = W / 2, cy = H / 2, R = u * 0.24, tw = time * 0.6;
    const cg = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 2.1);
    cg.addColorStop(0, 'rgba(255,245,220,0.98)');
    cg.addColorStop(0.12, 'rgba(255,190,120,0.85)');
    cg.addColorStop(0.35, rgb(PINK, 0.45 * (0.7 + 0.3 * Math.sin(tw))));
    cg.addColorStop(1, 'rgba(255,120,180,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(cx, cy, R * 2.1, 0, TAU); ctx.fill();
    ctx.fillStyle = '#03040a';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    return out;
  }
  if (kind === 'blackbars') {
    ctx.drawImage(src, 0, 0);
    const bh = H * (0.05 + 0.14 * k);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bh);
    ctx.fillRect(0, H - bh, W, bh);
    return out;
  }
  if (kind === 'vbar') {
    ctx.drawImage(src, 0, 0);
    const bw = W * (0.015 + 0.05 * k);
    const x = W * (0.5 + 0.12 * Math.sin(time * 1.2));
    ctx.save();
    ctx.shadowColor = rgb(ACCENT, 0.95); ctx.shadowBlur = bw * 2.2;
    const bg2 = ctx.createLinearGradient(0, 0, 0, H);
    bg2.addColorStop(0, rgb(ACCENT, 0.15)); bg2.addColorStop(0.5, rgb(ACCENT, 0.95)); bg2.addColorStop(1, rgb(PURPLE, 0.25));
    ctx.fillStyle = bg2;
    ctx.fillRect(x - bw / 2, 0, bw, H);
    ctx.restore();
    return out;
  }
  if (kind === 'spectrum') {
    bg(ctx, W, H, [8, 4, 22], [20, 8, 36]);
    const bars = 36, bw = W / bars;
    for (let i = 0; i < bars; i++) {
      const hgt = (0.15 + 0.75 * Math.abs(Math.sin(i * 0.9 + time * 3.2)) * (0.5 + 0.5 * Math.sin(i * 0.37 + time * 1.7)) + 0.08 * k) * H * 0.72;
      const g4 = ctx.createLinearGradient(0, H, 0, H - hgt);
      g4.addColorStop(0, rgb([110, 60, 255])); g4.addColorStop(0.6, rgb(PURPLE)); g4.addColorStop(1, rgb(PINK));
      ctx.fillStyle = g4;
      ctx.fillRect(i * bw + bw * 0.14, H - hgt, bw * 0.72, hgt);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(i * bw + bw * 0.14, H - hgt, bw * 0.72, Math.max(1, u * 0.008));
    }
    return out;
  }
  // shapes field / default
  const rnd = rng(41);
  for (let i = 0; i < 28; i++) {
    const x = rnd() * W, y = rnd() * H, s = u * (0.03 + rnd() * 0.06);
    const rot = time * (0.3 + rnd()) * (rnd() > 0.5 ? 1 : -1) + rnd() * TAU;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = rgb([[ACCENT], [LIME], [PINK], [PURPLE]][i % 4][0], 0.75);
    if (i % 3 === 0) ctx.fillRect(-s / 2, -s / 2, s, s);
    else if (i % 3 === 1) { ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, TAU); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(0, -s / 2); ctx.lineTo(s / 2, s / 2); ctx.lineTo(-s / 2, s / 2); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  return out;
}

function lerp2(a, b, t) { return a + (b - a) * t; }

export function scene(src, rec, p, time) {
  const W = src.width, H = src.height;
  const kind = rec.kind || 'mountain';
  if (['grid', 'stripes', 'bokeh', 'plasma', 'snow', 'rain', 'fire', 'stars', 'clouds'].includes(kind)) {
    return gen(src, { kind }, p, time);
  }
  const out = mk(W, H);
  const ctx = out.getContext('2d');
  const u = Math.min(W, H);
  const t = time;
  const rnd = rng(17);

  const sky = (top, bottom) => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(bottom)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  const sun = (x, y, r, col) => { ctx.save(); ctx.shadowColor = rgb(col, 0.95); ctx.shadowBlur = r * 0.9; ctx.fillStyle = rgb(col); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore(); };
  const ridge = (yBase, amp, col, seed, jag) => {
    ctx.fillStyle = rgb(col); ctx.beginPath(); ctx.moveTo(0, H);
    for (let i = 0; i <= 44; i++) {
      const x = (i / 44) * W;
      const n = jag ? Math.abs(Math.sin(i * 1.7 + seed)) * 0.8 + rnd() * 0.2 : Math.sin(i * 0.35 + seed) * 0.5 + 0.5;
      ctx.lineTo(x, yBase - n * amp);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  };

  if (kind === 'mountain') {
    sky([38, 62, 130], [240, 170, 130]);
    sun(W * 0.68, H * 0.32, u * 0.09, [255, 230, 170]);
    ridge(H * 0.72, H * 0.34, [70, 78, 130], 2.1, false);
    ridge(H * 0.82, H * 0.28, [42, 48, 92], 5.4, false);
    ridge(H * 0.94, H * 0.2, [24, 28, 60], 8.7, false);
  } else if (kind === 'city') {
    sky([10, 12, 40], [60, 30, 80]);
    sun(W * 0.25, H * 0.28, u * 0.06, [230, 200, 255]);
    const rnd2 = rng(33);
    let x = 0;
    while (x < W) {
      const bw = W * (0.045 + rnd2() * 0.06), bh = H * (0.22 + rnd2() * 0.45);
      ctx.fillStyle = rgb([12 + rnd2() * 12, 14 + rnd2() * 14, 34 + rnd2() * 20]); ctx.fillRect(x, H - bh, bw, bh);
      for (let wy = H - bh + 6; wy < H - 8; wy += Math.max(6, u * 0.028)) for (let wx = x + 4; wx < x + bw - 4; wx += Math.max(5, u * 0.022)) {
        if (rnd2() > 0.45) { ctx.fillStyle = rgb(rnd2() > 0.5 ? [255, 220, 120] : [124, 200, 255], 0.85); ctx.fillRect(wx, wy, Math.max(2, u * 0.01), Math.max(2, u * 0.012)); }
      }
      x += bw + W * 0.008;
    }
  } else if (kind === 'canyon') {
    sky([250, 150, 80], [120, 40, 60]);
    sun(W * 0.5, H * 0.28, u * 0.1, [255, 220, 140]);
    ridge(H * 0.8, H * 0.3, [150, 60, 50], 1.2, true);
    ridge(H * 0.92, H * 0.24, [90, 32, 36], 4.4, true);
  } else if (kind === 'coast' || kind === 'ocean') {
    sky(kind === 'ocean' ? [16, 50, 110] : [90, 170, 230], [255, 190, 140]);
    sun(W * 0.66, H * 0.34, u * 0.085, [255, 235, 180]);
    const sg = ctx.createLinearGradient(0, H * 0.52, 0, H);
    sg.addColorStop(0, rgb([28, 110, 170])); sg.addColorStop(1, rgb([8, 34, 80]));
    ctx.fillStyle = sg; ctx.fillRect(0, H * 0.52, W, H * 0.48);
    for (let i = 0; i < 16; i++) {
      const y = H * 0.55 + i * H * 0.027;
      ctx.fillStyle = `rgba(255,235,180,${0.5 - i * 0.028})`;
      const ww = W * (0.12 + 0.03 * Math.sin(t * 2 + i));
      ctx.fillRect(W * 0.66 - ww / 2 + Math.sin(t * 1.5 + i) * W * 0.02, y, ww, Math.max(1, H * 0.006));
    }
    if (kind === 'coast') { ctx.fillStyle = rgb([30, 70, 50]); ctx.beginPath(); ctx.moveTo(0, H * 0.52); ctx.quadraticCurveTo(W * 0.14, H * 0.45, W * 0.26, H * 0.6); ctx.lineTo(W * 0.2, H * 0.86); ctx.lineTo(0, H * 0.95); ctx.closePath(); ctx.fill(); }
  } else if (kind === 'forest') {
    sky([24, 70, 60], [180, 220, 160]);
    sun(W * 0.3, H * 0.26, u * 0.07, [255, 245, 200]);
    for (let layer = 0; layer < 3; layer++) {
      const col = [[30, 80, 62], [22, 60, 48], [12, 38, 32]][layer];
      ctx.fillStyle = rgb(col);
      for (let i = 0; i < 16; i++) {
        const x = (i / 15) * W + (layer % 2 ? W * 0.03 : 0), base = H * (0.78 + layer * 0.09), h = H * (0.22 + 0.06 * Math.sin(i + layer)), w = h * 0.42;
        ctx.beginPath(); ctx.moveTo(x, base - h); ctx.lineTo(x + w, base); ctx.lineTo(x - w, base); ctx.closePath(); ctx.fill();
      }
    }
  } else if (kind === 'desert') {
    sky([250, 190, 110], [240, 110, 80]);
    sun(W * 0.66, H * 0.34, u * 0.11, [255, 240, 180]);
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = rgb([[215, 150, 90], [180, 110, 70], [120, 70, 50]][layer]);
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let i = 0; i <= 40; i++) { const x = (i / 40) * W; ctx.lineTo(x, H * (0.66 + layer * 0.1) - Math.sin(i * 0.3 + layer * 1.7) * H * 0.07); }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'snow' || kind === 'aurora' || kind === 'sunset' || kind === 'space') {
    if (kind === 'space') {
      bg(ctx, W, H, [4, 6, 18], [14, 10, 38]);
      for (let i = 0; i < 140; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.7})`; ctx.fillRect(rnd() * W, rnd() * H, Math.max(1, u * 0.004), Math.max(1, u * 0.004)); }
      const px = W * 0.68, py = H * 0.42, pr = u * 0.2;
      const pg = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.1, px, py, pr);
      pg.addColorStop(0, rgb([255, 170, 110])); pg.addColorStop(0.6, rgb([180, 70, 110])); pg.addColorStop(1, rgb([50, 20, 70]));
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,180,0.55)'; ctx.lineWidth = Math.max(1, u * 0.006); ctx.beginPath(); ctx.ellipse(px, py, pr * 1.65, pr * 0.36, -0.35, 0, TAU); ctx.stroke();
    } else if (kind === 'sunset') {
      sky([60, 40, 120], [255, 140, 90]);
      sun(W * 0.5, H * 0.55, u * 0.17, [255, 210, 120]);
      ridge(H * 0.88, H * 0.18, [30, 20, 52], 2.2, false);
    } else if (kind === 'aurora') {
      const a = gen(src, { kind: 'aurora' }, p, t); ctx.drawImage(a, 0, 0);
      ridge(H * 0.9, H * 0.22, [10, 22, 34], 3.1, false);
    } else {
      sky([80, 120, 190], [210, 230, 250]);
      sun(W * 0.7, H * 0.28, u * 0.06, [255, 250, 230]);
      ridge(H * 0.82, H * 0.16, [235, 240, 255], 4.2, false);
      ridge(H * 0.94, H * 0.14, [200, 214, 240], 7.5, false);
      for (let i = 0; i < 60; i++) { const x = (rnd() * W + t * 10) % W, y = ((rnd() * H + t * 20) % H); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(x, y, Math.max(1, u * 0.006), 0, TAU); ctx.fill(); }
    }
  } else if (kind === 'neon') {
    sky([12, 6, 34], [40, 8, 60]);
    sun(W * 0.5, H * 0.45, u * 0.16, [255, 90, 160]);
    ctx.strokeStyle = rgb(ACCENT, 0.75); ctx.lineWidth = Math.max(1, u * 0.005);
    for (let i = 0; i < 9; i++) {
      const y = H * 0.58 + Math.pow(i / 8, 2) * H * 0.6;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    const vx = W / 2;
    for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(vx + i * W * 0.02, H * 0.58); ctx.lineTo(vx + i * W * 0.22, H); ctx.stroke(); }
  } else {
    sky([20, 30, 60], [80, 90, 140]);
    ridge(H * 0.82, H * 0.24, [30, 40, 80], 1.5, false);
  }
  return out;
}
