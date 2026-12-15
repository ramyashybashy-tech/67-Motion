import { effectsFilter, animationMods, vignetteAmount } from './effects.js';
import { applyEffects, hasCanvasEffects } from './fxengine.js';
import { textAnimMods } from './textfx.js';
import { sampleKeys } from './store.js';

const FONT_STACK = 'Inter, "Segoe UI", Arial, sans-serif';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.images = new Map();
    this.videos = new Map();
    this.tmp = document.createElement('canvas');
    this.selectedBox = null;
    this.onImageLoad = null;
  }

  image(src) {
    let img = this.images.get(src);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.onload = () => { if (this.onImageLoad) this.onImageLoad(); };
      img.onerror = () => { if (this.onImageLoad) this.onImageLoad(); };
      img.src = src;
      this.images.set(src, img);
    }
    return img;
  }

  video(src) {
    let v = this.videos.get(src);
    if (!v) {
      v = document.createElement('video');
      v.src = src;
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.preload = 'auto';
      this.videos.set(src, v);
    }
    return v;
  }

  setSize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  // Keeps preview video layers roughly in sync with the timeline time.
  syncVideos(project, t, playing) {
    const active = new Set();
    for (const layer of project.layers) {
      if (layer.type !== 'video' || !layer.src) continue;
      const inRange = t >= layer.start && t <= layer.start + layer.duration;
      const v = this.video(layer.src);
      if (!inRange) { if (!v.paused) v.pause(); continue; }
      active.add(layer.src);
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : layer.duration;
      const lt = Math.max(0, ((t - layer.start) * (layer.speed || 1)) % Math.max(0.1, dur));
      if (playing) {
        v.playbackRate = Math.max(0.1, Math.min(4, layer.speed || 1));
        if (v.paused) { try { v.currentTime = lt; } catch {} v.play().catch(() => {}); }
        else if (Math.abs(v.currentTime - lt) > 0.4) { try { v.currentTime = lt; } catch {} }
      } else {
        if (!v.paused) v.pause();
        if (v.readyState >= 1 && Math.abs(v.currentTime - lt) > 0.06) { try { v.currentTime = lt; } catch {} }
      }
    }
    for (const [src, v] of this.videos) {
      if (!active.has(src) && !v.paused) v.pause();
    }
  }

  draw(project, t, opts = {}) {
    const ctx = this.ctx;
    const W = project.w, H = project.h;
    this.setSize(W, H);
    this.selectedBox = null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.fillStyle = project.bg || '#000';
    ctx.fillRect(0, 0, W, H);

    for (const layer of project.layers || []) {
      try { this.drawLayer(ctx, project, layer, t); } catch (err) { /* keep rendering other layers */ }
    }

    // project-wide effects
    if (project.effects && project.effects.length) {
      if (this.tmp.width !== W || this.tmp.height !== H) { this.tmp.width = W; this.tmp.height = H; }
      const tctx = this.tmp.getContext('2d');
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.globalAlpha = 1;
      tctx.filter = 'none';
      tctx.clearRect(0, 0, W, H);
      tctx.drawImage(this.canvas, 0, 0);
      if (hasCanvasEffects(project.effects)) {
        const result = applyEffects(this.tmp, project.effects, t, { W, H });
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.filter = 'none';
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = project.bg || '#000';
        ctx.fillRect(0, 0, W, H);
        ctx.drawImage(result, 0, 0, W, H);
        ctx.restore();
      } else {
        const filt = effectsFilter(project.effects);
        ctx.save();
        ctx.clearRect(0, 0, W, H);
        if (filt) ctx.filter = filt;
        ctx.drawImage(this.tmp, 0, 0);
        ctx.restore();
        const vAmt = vignetteAmount(project.effects);
        if (vAmt > 0) this.drawVignette(ctx, W, H, vAmt);
      }
    }

    if (opts.showSelection && this.selectedBox) this.drawSelection(ctx, this.selectedBox);
  }

  drawVignette(ctx, W, H, amount = 0.7) {
    ctx.save();
    ctx.filter = 'none';
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${Math.max(0, Math.min(1, amount)).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  drawLayer(ctx, project, layer, t) {
    if (layer.visible === false) return;
    if (layer.type === 'audio') return;
    const local = t - layer.start;
    if (local < 0 || local > layer.duration) return;
    const p = Math.min(1, Math.max(0, local / Math.max(0.0001, layer.duration)));
    const W = project.w, H = project.h;
    const val = (prop, def) => {
      const k = sampleKeys(layer, prop, t);
      return k == null ? (layer[prop] ?? def) : k;
    };
    let x = val('x', 0), y = val('y', 0), scale = val('scale', 1), rotate = val('rotate', 0), opacity = val('opacity', 1);
    const mods = animationMods(layer.effects, p, t);
    opacity *= mods.opacity;
    scale *= mods.scale;
    x += mods.dx;
    y += mods.dy;
    rotate += mods.rot;
    const ta = layer.type === 'text' ? textAnimMods(layer, local, p, t) : null;
    if (ta) {
      opacity *= ta.opacity;
      scale *= ta.scale;
      x += ta.dx;
      y += ta.dy;
      rotate += ta.rot;
    }
    const useEngine = hasCanvasEffects(layer.effects);
    const filt = [
      useEngine ? '' : effectsFilter(layer.effects),
      mods.filter,
      ta && ta.blur ? `blur(${ta.blur.toFixed(2)}px)` : ''
    ].filter(Boolean).join(' ');
    const outerCtx = ctx;
    if (useEngine) {
      if (!this.layerTmp) this.layerTmp = document.createElement('canvas');
      if (this.layerTmp.width !== W || this.layerTmp.height !== H) { this.layerTmp.width = W; this.layerTmp.height = H; }
      ctx = this.layerTmp.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.filter = 'none';
      ctx.clearRect(0, 0, W, H);
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctx.translate(W / 2 + x * W, H / 2 + y * H);
    ctx.rotate((rotate * Math.PI) / 180);
    ctx.scale(scale, scale);
    if (filt) ctx.filter = filt;

    let halfW = W * 0.5, halfH = H * 0.5;

    if (layer.type === 'media' || layer.type === 'overlay' || layer.type === 'image') {
      const img = this.image(layer.src);
      if (img.complete && img.naturalWidth) {
        const iw = img.naturalWidth, ih = img.naturalHeight;
        const k = layer.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
        const dw = iw * k, dh = ih * k;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        halfW = dw / 2; halfH = dh / 2;
      } else {
        ctx.fillStyle = '#1c1c1e';
        ctx.fillRect(-W / 2, -H / 2, W, H);
        ctx.fillStyle = '#6a6a72';
        ctx.font = `600 ${Math.round(H * 0.035)}px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Loading media…', 0, 0);
      }
    } else if (layer.type === 'video') {
      const v = this.video(layer.src);
      if (v.readyState >= 2 && v.videoWidth) {
        const iw = v.videoWidth, ih = v.videoHeight;
        const k = layer.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
        const dw = iw * k, dh = ih * k;
        ctx.drawImage(v, -dw / 2, -dh / 2, dw, dh);
        halfW = dw / 2; halfH = dh / 2;
      } else {
        ctx.fillStyle = '#15151a';
        ctx.fillRect(-W / 2, -H / 2, W, H);
        ctx.fillStyle = '#8a8a93';
        ctx.font = `600 ${Math.round(H * 0.035)}px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Loading video…', 0, 0);
      }
    } else if (layer.type === 'text') {
      const size = Math.max(8, Number(layer.fontSize) || Math.round(H * 0.08));
      const weight = layer.fontWeight || 700;
      const family = layer.fontFamily || FONT_STACK;
      ctx.font = `${weight} ${size}px ${family}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = layer.align || 'center';
      ctx.fillStyle = layer.color || '#ffffff';
      const glowPulse = ta && ta.glow ? ta.glow : 0;
      ctx.shadowColor = glowPulse > 0 ? (layer.color || '#ffffff') : 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = size * (0.12 + 0.55 * glowPulse);
      ctx.shadowOffsetY = glowPulse > 0 ? 0 : size * 0.04;
      const maxW = W * 0.86;
      let rawText = String(layer.text || '');
      if (ta && ta.reveal != null && layer.textAnim !== 'wipe') {
        rawText = rawText.slice(0, Math.max(0, Math.ceil(rawText.length * ta.reveal)));
      }
      const rawLines = rawText.split('\n');
      const lines = [];
      for (const raw of rawLines) {
        if (!raw) { lines.push(''); continue; }
        const words = raw.split(/\s+/);
        let line = '';
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
        }
        lines.push(line);
      }
      const lh = size * 1.16;
      const y0 = -((lines.length - 1) * lh) / 2;
      const align = layer.align || 'center';
      const x0 = align === 'left' ? -maxW / 2 : align === 'right' ? maxW / 2 : 0;
      ctx.textAlign = align;
      let widest = 0;
      for (const line of lines) widest = Math.max(widest, ctx.measureText(line).width);
      if (ta && ta.wipe && ta.reveal != null) {
        const shown = Math.max(0, widest * ta.reveal);
        ctx.save();
        ctx.beginPath();
        if (align === 'left') ctx.rect(x0 - size * 0.25, -lines.length * lh, shown + size * 0.5, lines.length * lh * 2);
        else if (align === 'right') ctx.rect(x0 - shown - size * 0.25, -lines.length * lh, shown + size * 0.5, lines.length * lh * 2);
        else ctx.rect(-shown / 2, -lines.length * lh, shown, lines.length * lh * 2);
        ctx.clip();
        lines.forEach((line, i) => ctx.fillText(line, x0, y0 + i * lh));
        ctx.restore();
      } else {
        lines.forEach((line, i) => ctx.fillText(line, x0, y0 + i * lh));
      }
      halfW = Math.max(widest / 2 + size * 0.2, 40);
      halfH = Math.max((lines.length * lh) / 2, size * 0.6);
    } else if (layer.type === 'shape') {
      const sw = (layer.shapeW || 0.35) * W;
      const sh = (layer.shapeH || 0.25) * H;
      ctx.fillStyle = layer.fill || '#d7f84a';
      ctx.strokeStyle = layer.fill || '#d7f84a';
      const kind = layer.shape || 'rect';
      if (kind === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(0, 0, sw / 2, sh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'line') {
        ctx.lineWidth = Math.max(4, H * 0.012);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-sw / 2, sh / 2);
        ctx.lineTo(sw / 2, -sh / 2);
        ctx.stroke();
      } else if (kind === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(0, -sh / 2);
        ctx.lineTo(sw / 2, sh / 2);
        ctx.lineTo(-sw / 2, sh / 2);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'star') {
        ctx.beginPath();
        const outer = Math.min(sw, sh) / 2, inner = outer * 0.45;
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? outer : inner;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = Math.cos(a) * r, py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
      }
      halfW = sw / 2; halfH = sh / 2;
    }

    const layerVig = useEngine ? 0 : vignetteAmount(layer.effects);
    if (layerVig > 0) {
      ctx.save();
      ctx.filter = 'none';
      const vr = Math.max(halfW, halfH);
      const g = ctx.createRadialGradient(0, 0, vr * 0.35, 0, 0, vr * 1.15);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${Math.max(0, Math.min(1, layerVig)).toFixed(2)})`);
      ctx.fillStyle = g;
      ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);
      ctx.restore();
    }
    ctx.restore();

    if (useEngine) {
      // Canvas effect engine: tiling, 3D shapes, warps, patterns, stylize, plus filter effects.
      const result = applyEffects(this.layerTmp, layer.effects, t, { W, H });
      outerCtx.save();
      outerCtx.setTransform(1, 0, 0, 1, 0, 0);
      outerCtx.globalAlpha = 1;
      outerCtx.filter = 'none';
      outerCtx.drawImage(result, 0, 0, W, H);
      outerCtx.restore();
    }

    if (layer._sel) {
      this.selectedBox = {
        cx: W / 2 + x * W, cy: H / 2 + y * H,
        rot: (rotate * Math.PI) / 180,
        sx: scale, hw: halfW, hh: halfH
      };
    }
  }

  drawSelection(ctx, b) {
    ctx.save();
    ctx.translate(b.cx, b.cy);
    ctx.rotate(b.rot);
    ctx.scale(b.sx, b.sx);
    ctx.strokeStyle = '#d7f84a';
    ctx.lineWidth = 3 / Math.max(0.2, b.sx);
    ctx.setLineDash([12 / Math.max(0.2, b.sx), 8 / Math.max(0.2, b.sx)]);
    ctx.strokeRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
    ctx.restore();
  }
}
