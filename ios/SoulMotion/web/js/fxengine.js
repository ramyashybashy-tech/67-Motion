// Real effects engine. Runs canvas operations (tiling, 3D shapes, warps,
// patterns, stylize) and CSS filter effects in order on a canvas.
import { recipeFor, DEFAULT_COUNTS } from './fxrecipes.js';
import { filterForEffect, getParams, vignetteAmount } from './effects.js';
import { TAU, clamp, lerp, mk, copyCanvas, hashInt, rng, avgColor, rgb, mixc } from './fxutil.js';
import * as W from './fxwarp.js';
import * as P from './fxpixel.js';
import { renderShape } from './fx3d.js';
import { gen, scene } from './fxpatterns.js';

export function hasCanvasEffects(effects) {
  return (effects || []).some((e) => recipeFor(typeof e === 'string' ? e : e.id));
}

function applyCss(src, filter) {
  if (!filter) return src;
  const out = mk(src.width, src.height);
  const ctx = out.getContext('2d');
  ctx.filter = filter;
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
  return out;
}

// ---------------- geometric transforms ----------------

function opTile(src, rec, p, time) {
  const w = src.width, h = src.height;
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  const mode = rec.mode || 'grid';
  const count = clamp(Math.round(p.count || DEFAULT_COUNTS[mode] || 4), 1, 9);
  if (mode === 'grid' || mode === 'linear') {
    const cols = mode === 'linear' ? count : Math.ceil(Math.sqrt(count));
    const rows = mode === 'linear' ? 1 : Math.ceil(count / cols);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      ctx.drawImage(src, c * w / cols, r * h / rows, w / cols, h / rows);
    }
    return out;
  }
  if (mode === 'repeat' || mode === 'tile' || mode === 'rotate') {
    const cols = 2, rows = 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cw = w / cols, ch = h / rows;
      const rot = mode === 'rotate' && ((r + c) % 2) ? Math.PI : 0;
      const flip = mode === 'tile' && (r + c) % 2 ? -1 : 1;
      ctx.save();
      ctx.translate(c * cw + cw / 2, r * ch + ch / 2);
      ctx.rotate(rot);
      ctx.scale(flip, 1);
      ctx.drawImage(src, -cw / 2, -ch / 2, cw, ch);
      ctx.restore();
    }
    return out;
  }
  const rnd = rng(77);
  if (mode === 'radial') {
    const cxc = w / 2, cyc = h / 2;
    const R = Math.min(w, h) * 0.3;
    const sc = 0.48;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + time * 0.2;
      ctx.save();
      ctx.translate(cxc + Math.cos(a) * R, cyc + Math.sin(a) * R);
      ctx.rotate(a + Math.PI / 2);
      ctx.scale(sc, sc);
      ctx.drawImage(src, -w / 2, -h / 2);
      ctx.restore();
    }
    return out;
  }
  if (mode === 'scatter') {
    const n = Math.max(4, count + 2);
    for (let i = 0; i < n; i++) {
      const sc = 0.26 + rnd() * 0.22;
      ctx.save();
      ctx.translate(rnd() * w, rnd() * h);
      ctx.rotate((rnd() - 0.5) * 1.6 + time * 0.05 * (i % 2 ? 1 : -1));
      ctx.scale(sc, sc);
      ctx.drawImage(src, -w / 2, -h / 2);
      ctx.restore();
    }
    return out;
  }
  // path: copies along a sine path
  const n = Math.max(2, count);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const x = w * (0.12 + 0.76 * t);
    const y = h * (0.5 + 0.24 * Math.sin(t * TAU + time * 1.5));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.cos(t * TAU + time * 1.5) * 0.5);
    ctx.scale(0.36, 0.36);
    ctx.drawImage(src, -w / 2, -h / 2);
    ctx.restore();
  }
  return out;
}

function opMirror(src, rec) {
  const w = src.width, h = src.height;
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  if (rec.axis === 'v') {
    const hh = Math.floor(h / 2);
    ctx.drawImage(src, 0, 0, w, hh, 0, 0, w, hh);
    ctx.save(); ctx.translate(0, h); ctx.scale(1, -1); ctx.drawImage(src, 0, 0, w, hh, 0, 0, w, hh); ctx.restore();
  } else {
    const hw = Math.floor(w / 2);
    ctx.drawImage(src, 0, 0, hw, h, 0, 0, hw, h);
    ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(src, 0, 0, hw, h, 0, 0, hw, h); ctx.restore();
  }
  return out;
}

function opFlip(src, rec) {
  const out = mk(src.width, src.height);
  const ctx = out.getContext('2d');
  if (rec.axis === 'v') { ctx.translate(0, src.height); ctx.scale(1, -1); }
  else { ctx.translate(src.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, 0, 0);
  return out;
}

function opShift(src, rec, p, time) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 50) / 100, 0, 1);
  const dx = ((time * 0.08 + 0.18 + k * 0.35) % 1) * w;
  const dy = ((Math.sin(time * 0.4) * 0.05 + 0.04 + k * 0.2) % 1) * h;
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  for (const ox of [-dx, w - dx]) for (const oy of [-dy, h - dy]) ctx.drawImage(src, ox, oy);
  return out;
}

function opWipe(src, rec, p) {
  const w = src.width, h = src.height;
  const pr = clamp((p.amount ?? 65) / 100 * clamp((p.strength ?? 100) / 100, 0, 1), 0.01, 1);
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  ctx.save();
  ctx.beginPath();
  const dir = rec.dir || 'left';
  if (dir === 'left') ctx.rect(0, 0, w * pr, h);
  else if (dir === 'right') ctx.rect(w * (1 - pr), 0, w * pr, h);
  else if (dir === 'up') ctx.rect(0, h * (1 - pr), w, h * pr);
  else ctx.rect(0, 0, w, h * pr);
  ctx.clip();
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  return out;
}

function opIris(src, rec, p) {
  const w = src.width, h = src.height;
  const pr = clamp((p.amount ?? 65) / 100 * clamp((p.strength ?? 100) / 100, 0, 1), 0.02, 1);
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  const R = Math.hypot(w, h) / 2 * pr;
  ctx.save();
  ctx.beginPath();
  if (rec.mode === 'out') { ctx.rect(0, 0, w, h); ctx.arc(w / 2, h / 2, R, 0, TAU, true); }
  else ctx.arc(w / 2, h / 2, R, 0, TAU);
  ctx.clip();
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  return out;
}

function opCrop(src, rec, p) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 50) / 100, 0, 1);
  const cw = w * (1 - 0.5 * k), ch = h * (1 - 0.5 * k);
  const out = mk(w, h);
  out.getContext('2d').drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, w, h);
  return out;
}

function roundPath(ctx, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(rr, 0); ctx.arcTo(w, 0, w, h, rr); ctx.arcTo(w, h, 0, h, rr); ctx.arcTo(0, h, 0, 0, rr); ctx.arcTo(0, 0, w, 0, rr);
  ctx.closePath();
}

function opRoundRect(src, rec, p) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 50) / 100, 0, 1);
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  roundPath(ctx, w, h, Math.min(w, h) * (0.05 + 0.34 * k));
  ctx.clip();
  ctx.drawImage(src, 0, 0);
  return out;
}

function opOutline(src, rec, p, time) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  const m = Math.min(w, h) * 0.04;
  const r = Math.min(w, h) * 0.12;
  ctx.save();
  roundPath(ctx, w, h, r);
  ctx.clip();
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  ctx.save();
  roundPath(ctx, w, h, r);
  ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.4 * k})`;
  ctx.lineWidth = Math.max(3, m * (0.6 + k));
  ctx.shadowColor = 'rgba(124,200,255,0.9)';
  ctx.shadowBlur = m;
  ctx.stroke();
  ctx.restore();
  return out;
}

function opDropShadow(src, rec, p) {
  const w = src.width, h = src.height;
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  const off = Math.min(w, h) * (0.015 + 0.03 * k);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = Math.min(w, h) * (0.03 + 0.05 * k);
  ctx.shadowOffsetX = off;
  ctx.shadowOffsetY = off;
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  ctx.drawImage(src, 0, 0);
  return out;
}

function opFeather(src, rec, p) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  const f = Math.min(w, h) * (rec.soft ? 0.03 + 0.06 * k : 0.08 + 0.34 * k);
  const out = copyCanvas(src);
  const ctx = out.getContext('2d');
  ctx.globalCompositeOperation = 'destination-in';
  const edges = [
    [0, 0, f, 0],
    [w, 0, w - f, 0],
    [0, 0, 0, f],
    [0, h, 0, h - f]
  ];
  for (const [x0, y0, x1, y1] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  return out;
}

function opMaskOval(src, rec, p) {
  const w = src.width, h = src.height;
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.min(w, h) * 0.52);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.72, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return out;
}

function opFillBehind(src) {
  const out = mk(src.width, src.height);
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#12131c';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0);
  return out;
}

function opAffine(src, rec, p, time) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  const mode = rec.mode || 'rotate';
  let rot = 0, sc = 1, tx = 0, ty = 0, skew = 0, skMode = '';
  if (mode === 'rotate') { rot = 0.22 + 0.15 * k + time * 0.15; sc = 0.84; }
  else if (mode === 'spin') { rot = time * (0.4 + k); sc = 0.72; }
  else if (mode === 'scale') { sc = 0.78 + 0.3 * k; }
  else if (mode === 'skewX') { skew = 0.28 + 0.2 * k; skMode = 'x'; tx = Math.tan(skew) * h * -0.5; sc = 0.8; }
  else if (mode === 'skewY') { skew = 0.28 + 0.2 * k; skMode = 'y'; ty = Math.tan(skew) * w * -0.5; sc = 0.8; }
  else if (mode === 'bounce') { ty = -Math.abs(Math.sin(time * 3.2)) * h * (0.06 + 0.08 * k); }
  else if (mode === 'breathe') { sc = 1 + Math.sin(time * 2.4) * (0.04 + 0.1 * k); }
  else if (mode === 'pulse') { sc = 1 + Math.abs(Math.sin(time * 3.6)) * (0.05 + 0.2 * k); }
  else if (mode === 'swing' || mode === 'oscillate') { rot = Math.sin(time * 2.6) * (0.06 + 0.28 * k); }
  else if (mode === 'shake' || mode === 'twitch') {
    const f = mode === 'twitch' ? 31 : 23;
    tx = Math.sin(time * f) * w * 0.025 * k;
    ty = Math.cos(time * f * 1.13) * h * 0.025 * k;
    rot = Math.sin(time * f * 0.7) * 0.03 * k;
    if (mode === 'twitch') { ty += (hashInt(Math.floor(time * 12), 3, 7) - 0.5) * h * 0.08 * k; }
  }
  else if (mode === 'jitter') { tx = (hashInt(Math.floor(time * 12), 1, 3) - 0.5) * w * 0.06 * k; ty = (hashInt(Math.floor(time * 12), 2, 5) - 0.5) * h * 0.06 * k; }
  else if (mode === 'rotJitter') { rot = (hashInt(Math.floor(time * 10), 4, 9) - 0.5) * 0.25 * k; }
  else if (mode === 'scaleJitter') { sc = 1 + (hashInt(Math.floor(time * 10), 6, 11) - 0.5) * 0.25 * k; }
  else if (mode === 'drift' || mode === 'path') {
    if (mode === 'path') { tx = Math.cos(time * 1.4) * w * (0.06 + 0.14 * k); ty = Math.sin(time * 1.4) * h * (0.06 + 0.14 * k); }
    else { tx = Math.sin(time * 0.8) * w * 0.05 * k; ty = Math.cos(time * 0.6) * h * 0.04 * k; }
  }
  else if (mode === 'bounce') { /* handled above */ }
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  ctx.translate(w / 2 + tx, h / 2 + ty);
  ctx.rotate(rot);
  if (skMode === 'x') ctx.transform(1, 0, Math.tan(skew), 1, 0, 0);
  if (skMode === 'y') ctx.transform(1, Math.tan(skew), 0, 1, 0, 0);
  ctx.scale(sc, sc);
  ctx.drawImage(src, -w / 2, -h / 2);
  return out;
}

// Opacity effects: fade lowers the alpha; blink pulses the alpha.
function opAlpha(src, rec, p, time) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 55) / 100, 0.02, 1);
  let a = k;
  if (rec.mode === 'blink') a = 0.18 + 0.82 * Math.abs(Math.sin(time * 3.4));
  else if (rec.mode === 'fadeDown') a = clamp(1 - k * 0.9, 0.05, 1);
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  ctx.globalAlpha = clamp(a * clamp((p.strength ?? 100) / 100, 0, 1), 0, 1);
  ctx.drawImage(src, 0, 0);
  return out;
}

function opDolly(src, rec, p, time) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  const n = 6;
  for (let i = 0; i < n; i++) {
    const s = 1 + (i / (n - 1)) * (0.04 + 0.1 * k) + 0.03 * ((time * 0.2) % 1);
    ctx.save();
    ctx.globalAlpha = i === n - 1 ? 1 : 0.3;
    ctx.translate(w / 2, h / 2); ctx.scale(s, s); ctx.drawImage(src, -w / 2, -h / 2);
    ctx.restore();
  }
  return out;
}

function opParallax(src, rec, p, time) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  const out = mk(w, h);
  const ctx = out.getContext('2d');
  const sc = 1.14 + 0.08 * k;
  const dx = Math.sin(time * 0.6) * w * 0.05 * k;
  const dy = Math.cos(time * 0.5) * h * 0.03 * k;
  ctx.save(); ctx.translate(w / 2 + dx, h / 2 + dy); ctx.scale(sc, sc); ctx.drawImage(src, -w / 2, -h / 2); ctx.restore();
  return out;
}

function opDouble(src, rec, p, time) {
  const w = src.width, h = src.height;
  const out = copyCanvas(src);
  const ctx = out.getContext('2d');
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.62;
  ctx.translate(w / 2 + w * 0.05 * (0.5 + k) * Math.sin(time * 0.5), h / 2 - h * 0.04);
  ctx.rotate(0.03 + 0.05 * Math.sin(time * 0.4));
  ctx.scale(1.04, 1.04);
  ctx.drawImage(src, -w / 2, -h / 2);
  ctx.restore();
  return out;
}

function opTorn(src, rec, p) {
  const w = src.width, h = src.height;
  const out = copyCanvas(src);
  const ctx = out.getContext('2d');
  const rnd = rng(61);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(w, 0);
  const edge = 0.3 + 0.15 * ((p.amount ?? 55) / 100);
  for (let y = 0; y <= h; y += Math.max(4, h / 26)) ctx.lineTo(w * (edge + (rnd() - 0.5) * 0.14), y);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  return out;
}

function opGrunge(src, rec, p, time) {
  const w = src.width, h = src.height;
  const out = copyCanvas(src);
  const ctx = out.getContext('2d');
  const rnd = rng(19 + Math.floor(time * 2) * 7);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * w, y = rnd() * h, s = Math.max(1, Math.min(w, h) * 0.004 * (0.5 + rnd() * 2));
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.06 + rnd() * 0.16})` : `rgba(0,0,0,${0.1 + rnd() * 0.25})`;
    ctx.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 10; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.1})`;
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.003);
    const x = rnd() * w;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (rnd() - 0.5) * w * 0.1, h); ctx.stroke();
  }
  return out;
}

function opFold(src, rec, p) {
  const w = src.width, h = src.height;
  const k = clamp((p.amount ?? 55) / 100, 0, 1);
  const out = opMirror(src, { axis: 'h' });
  const ctx = out.getContext('2d');
  const fx = w * (0.46 + 0.08 * k);
  const g = ctx.createLinearGradient(fx - w * 0.08, 0, fx + w * 0.08, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(fx - w * 0.08, 0, w * 0.16, h);
  return out;
}

// ---------------- dispatcher ----------------

function runRecipe(src, rec, p, time) {
  switch (rec.op) {
    case 'tile': return opTile(src, rec, p, time);
    case 'tileScatter': return renderShape(src, { shape: 'tileScatter' }, p, time);
    case 'mirror': return opMirror(src, rec);
    case 'flip': return opFlip(src, rec);
    case 'shift': return opShift(src, rec, p, time);
    case 'wipe': return opWipe(src, rec, p);
    case 'iris': return opIris(src, rec, p);
    case 'crop': return opCrop(src, rec, p);
    case 'roundRect': return opRoundRect(src, rec, p);
    case 'outline': return opOutline(src, rec, p, time);
    case 'dropShadow': return opDropShadow(src, rec, p);
    case 'feather': return opFeather(src, rec, p);
    case 'maskOval': return opMaskOval(src, rec, p);
    case 'fillBehind': return opFillBehind(src);
    case 'affine': return opAffine(src, rec, p, time);
    case 'dolly': return opDolly(src, rec, p, time);
    case 'parallax': return opParallax(src, rec, p, time);
    case 'double': return opDouble(src, rec, p, time);
    case 'alpha': return opAlpha(src, rec, p, time);
    case 'streak': return P.streaks(src, rec, p, time);
    case 'torn': return opTorn(src, rec, p);
    case 'grunge': return opGrunge(src, rec, p, time);
    case 'fold': return opFold(src, rec, p);
    case 'perspective': {
      const sp = (p.spin ?? 1);
      const base = { shape: 'card', rx: 0.2, ry: 0.2, face: false };
      if (rec.axis === 'x') { base.rx = 0.75 + Math.sin(time * 0.6) * 0.3; base.ry = Math.sin(time * 0.4) * 0.25; }
      else if (rec.axis === 'y') { base.ry = 0.75 + Math.sin(time * 0.6) * 0.35; base.rx = 0.08; }
      else if (rec.axis === 'xy') { base.rx = 0.5 + Math.sin(time * 0.6) * 0.25; base.ry = 0.55 + time * 0.25 * sp; }
      else { base.rx = 0.5; base.ry = 0.45 + Math.sin(time * 0.7) * 0.15; }
      return renderShape(src, base, { size: 118, spin: sp }, time);
    }
    case 'shape': return renderShape(src, rec, p, time);
    case 'wave': return W.wave(src, rec, p, time);
    case 'radial': return W.radial(src, rec, p, time);
    case 'twirl': return W.twirl(src, rec, p, time);
    case 'ripple': return W.ripple(src, rec, p, time);
    case 'tunnel': return W.tunnel(src, rec, p, time);
    case 'kaleido': return W.kaleido(src, rec, p, time);
    case 'noise': return W.noiseWarp(src, rec, p, time);
    case 'polar': return W.polar(src, rec, p, time);
    case 'pixelate': return P.pixelate(src, rec, p);
    case 'rgbSplit': return P.rgbSplit(src, rec, p, time);
    case 'oldtv': return P.oldTV(src, rec, p, time);
    case 'bump': return P.bump(src, rec, p);
    case 'pixelSort': return P.pixelSort(src, rec, p, time);
    case 'halftone': return P.halftone(src, rec, p, time);
    case 'edges': return P.edges(src, rec, p, time);
    case 'posterize': return P.posterize(src, rec, p);
    case 'threshold': return P.threshold(src, rec, p, time);
    case 'ascii': return P.ascii(src, rec, p, time);
    case 'scan': return P.scan(src, rec, p, time);
    case 'hex': return P.hexPattern(src, rec, p, time);
    case 'poly': return P.poly(src, rec, p, time);
    case 'paint': return P.paint(src, rec, p, time);
    case 'curl': return P.curl(src, rec, p, time);
    case 'glass': return P.glass(src, rec, p, time);
    case 'shatter': return P.shatter(src, rec, p, time);
    case 'gen': return gen(src, rec, p, time);
    case 'scene': return scene(src, rec, p, time);
    default: return null;
  }
}

// Runs a full effect stack on a canvas and returns the result canvas.
// Canvas recipes run their real operation, other effects run as CSS filters.
export function applyEffects(src, effects, time = 0, opts = {}) {
  const ow = src.width, oh = src.height;
  let cur = src;
  for (const e of effects || []) {
    const id = typeof e === 'string' ? e : e.id;
    const stored = typeof e === 'string' ? null : (e.params || null);
    const rec = recipeFor(id);
    if (rec) {
      const p = getParams(id, stored);
      const out = runRecipe(cur, rec, p, time);
      if (out) cur = out;
    } else {
      const f = filterForEffect(id, stored);
      if (f) cur = applyCss(cur, f);
    }
  }
  const va = vignetteAmount(effects);
  if (va > 0) {
    cur = copyCanvas(cur);
    const ctx = cur.getContext('2d');
    ctx.save();
    const W2 = cur.width, H2 = cur.height;
    const g = ctx.createRadialGradient(W2 / 2, H2 / 2, Math.min(W2, H2) * 0.28, W2 / 2, H2 / 2, Math.max(W2, H2) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${Math.min(1, va).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W2, H2);
    ctx.restore();
  }
  if (cur !== src && (cur.width !== ow || cur.height !== oh)) {
    // 3D shapes render at a capped resolution; stretch back to the canvas size.
    const fixed = mk(ow, oh);
    const fctx = fixed.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.drawImage(cur, 0, 0, ow, oh);
    return fixed;
  }
  return cur;
}

// ---------------- effect preview cards (says "67", not "SOUL") ----------------

export function drawBrandSample(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#0a1b3a');
  g.addColorStop(1, '#141433');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // faint grid
  ctx.strokeStyle = 'rgba(124,200,255,0.10)';
  ctx.lineWidth = 1;
  const step = Math.max(14, Math.round(w / 12));
  for (let x = step; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = step; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  // blue glowing circle
  const cx = w * 0.36, cy = h * 0.5, r = h * 0.25;
  const rg = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.35);
  rg.addColorStop(0, 'rgba(110,225,255,0.95)');
  rg.addColorStop(0.55, 'rgba(37,183,255,0.85)');
  rg.addColorStop(1, 'rgba(37,183,255,0)');
  ctx.fillStyle = rg;
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.35, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2bc4ff';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  // pink card
  const px = w * 0.57, py = h * 0.24, pw = w * 0.19, ph = h * 0.52;
  ctx.fillStyle = '#ff4f7d';
  const rad = Math.max(2, h * 0.03);
  ctx.beginPath();
  ctx.moveTo(px + rad, py); ctx.arcTo(px + pw, py, px + pw, py + ph, rad); ctx.arcTo(px + pw, py + ph, px, py + ph, rad); ctx.arcTo(px, py + ph, px, py, rad); ctx.arcTo(px, py, px + pw, py, rad); ctx.closePath();
  ctx.fill();
  // 67 wordmark
  const fs = Math.round(h * 0.38);
  ctx.font = `900 ${fs}px "Space Grotesk", Inter, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = fs * 0.16;
  ctx.strokeStyle = '#0a1b3a';
  ctx.strokeText('67', w * 0.46, h * 0.51);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('67', w * 0.46, h * 0.51);
  // corner badge
  ctx.fillStyle = '#d7f84a';
  ctx.beginPath(); ctx.arc(w * 0.93, h * 0.13, Math.max(2, h * 0.035), 0, TAU); ctx.fill();
}

const previewCache = new Map();
const PREVIEW_W = 240, PREVIEW_H = 150;

function previewCanvas(id) {
  const key = id;
  if (previewCache.has(key)) return previewCache.get(key);
  const base = mk(PREVIEW_W, PREVIEW_H);
  drawBrandSample(base.getContext('2d'), PREVIEW_W, PREVIEW_H);
  let result = base;
  try {
    const rec = recipeFor(id);
    if (rec) result = applyEffects(base, [{ id }], 1.1, {});
    else {
      const f = filterForEffect(id);
      if (f) result = applyCss(base, f);
    }
  } catch (err) { result = base; }
  const c = mk(PREVIEW_W, PREVIEW_H);
  c.getContext('2d').drawImage(result, 0, 0, PREVIEW_W, PREVIEW_H);
  if (previewCache.size > 220) previewCache.delete(previewCache.keys().next().value);
  previewCache.set(key, c);
  return c;
}

// Draws a preview tile for one effect onto a card canvas.
export function drawEffectPreview(canvas, id) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  try {
    const c = previewCanvas(id);
    ctx.drawImage(c, 0, 0, w, h);
  } catch (err) { /* keep empty */ }
}
