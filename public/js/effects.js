// Maps Soul Motion effect kindIDs onto browser CSS filter functions and
// timeline animation behavior so the catalog of effects reacts visually.
// Every visual effect can carry per-effect parameters (stored as effect.params).
// Geometric, pattern, 3D and stylize effects are handled by fxengine.js.

import { recipeFor, DEFAULT_COUNTS } from './fxrecipes.js';

export const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'animation', label: 'Animation' },
  { id: 'blur', label: 'Blur' },
  { id: 'color', label: 'Color' },
  { id: 'distort', label: 'Distort' },
  { id: 'generate', label: 'Generate' },
  { id: 'glow', label: 'Glow' },
  { id: 'keying', label: 'Keying' },
  { id: 'light', label: 'Light' },
  { id: 'stylize', label: 'Stylize' },
  { id: 'transform', label: 'Transform' },
  { id: 'threeD', label: '3D' },
  { id: 'threeDShapes', label: '3D Shapes' },
  { id: 'nature', label: 'Nature' },
  { id: 'audio', label: 'Audio' },
  { id: 'other', label: 'Other' }
];

const FALLBACK_FILTERS = [
  'contrast(1.2) saturate(1.2)',
  'brightness(1.14) saturate(1.22)',
  'sepia(0.32) saturate(1.32)',
  'hue-rotate(24deg) saturate(1.35)',
  'grayscale(0.35) contrast(1.2)',
  'blur(1.1px) brightness(1.08)',
  'invert(0.14) saturate(1.4)',
  'drop-shadow(0 0 10px rgba(215,248,74,.4)) brightness(1.05)',
  'contrast(1.28) hue-rotate(-14deg)',
  'saturate(1.85) contrast(1.05)',
  'brightness(0.92) contrast(1.24)',
  'sepia(0.5) hue-rotate(-20deg) saturate(1.5)'
];

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function baseFilterFor(id) {
  const s = String(id || '').toLowerCase();
  const parts = s.split('.');
  const pre = parts[0];
  const name = parts.slice(1).join('.');
  const has = (...ws) => ws.some((w) => name.includes(w));

  if (pre === 'anim' || pre === 'audio' || pre === 'transform') return '';

  if (pre === 'blur') {
    if (has('motion', 'directional')) return 'blur(2.4px) brightness(1.03)';
    if (has('soft', 'dreamy', 'aura', 'focus')) return 'blur(4px) brightness(1.05)';
    if (has('gaussian', 'box')) return 'blur(5px)';
    return 'blur(3.5px)';
  }

  if (pre === 'stylize' || pre === 'custom') {
    if (has('negative')) return 'invert(1)';
    if (has('sketch', 'pencil', 'line', 'ink')) return 'grayscale(1) contrast(1.85) brightness(1.08)';
    if (has('comic', 'cartoon', 'anime', 'toon')) return 'contrast(1.35) saturate(1.7)';
    if (has('neon', 'cyber', 'glitch', 'rgb', 'vapor')) return 'hue-rotate(70deg) saturate(1.7) contrast(1.2)';
    if (has('ascii', 'halftone', 'duotone', 'stencil', 'poster')) return 'grayscale(1) contrast(1.8) sepia(0.25)';
    if (has('thermal', 'infrared', 'heat')) return 'hue-rotate(200deg) saturate(3) contrast(1.2)';
    if (has('grain', 'noise', 'film', 'dust')) return 'sepia(0.18) contrast(1.1) brightness(1.03)';
    if (has('retro', 'vintage', 'old', 'faded', 'print')) return 'sepia(0.5) saturate(1.2) contrast(0.95)';
    if (has('pixel', 'mosaic', 'tile', 'block')) return 'contrast(1.4) saturate(1.25)';
    return 'saturate(1.3) contrast(1.14)';
  }

  if (pre === 'color' || (pre === 'studio' && has('color', 'grade', 'lut'))) {
    if (has('mono', 'gray', 'grey', 'noir', 'blackwhite')) return 'grayscale(1) contrast(1.18)';
    if (has('temperature', 'warm', 'golden', 'sunset', 'sunny', 'amber')) return 'sepia(0.4) saturate(1.32) hue-rotate(-12deg)';
    if (has('cool', 'arctic', 'ice', 'blue', 'cold')) return 'saturate(0.95) hue-rotate(14deg) brightness(1.06) contrast(1.06)';
    if (has('cinematic', 'teal', 'film', 'moody', 'movie')) return 'contrast(1.26) saturate(0.86) sepia(0.16)';
    if (has('vintage', 'retro', 'sepia', 'fade', 'aged')) return 'sepia(0.55) contrast(0.95) brightness(1.05)';
    if (has('contrast', 'punch', 'clarity', 'dehaze')) return 'contrast(1.35) saturate(1.15)';
    if (has('bright', 'exposure', 'light', 'lift')) return 'brightness(1.24)';
    if (has('satur', 'vibrant', 'vivid', 'vibrance')) return 'saturate(1.85)';
    if (has('hue', 'shift', 'rainbow', 'chroma')) return 'hue-rotate(90deg) saturate(1.35)';
    if (has('invert', 'negative')) return 'invert(1)';
    if (has('vignette')) return '';
    return 'saturate(1.28) contrast(1.1)';
  }

  if (pre === 'light' || pre === 'glow') {
    if (has('vignette')) return '';
    if (has('glow', 'bloom', 'neon', 'aura', 'halo', 'ray', 'leak', 'flare', 'shine', 'spark')) {
      return 'brightness(1.18) saturate(1.3) blur(0.4px)';
    }
    if (has('dark', 'shadow', 'moody', 'night')) return 'brightness(0.82) contrast(1.2) saturate(1.1)';
    return 'brightness(1.13) saturate(1.15) contrast(1.05)';
  }

  if (pre === 'generate') {
    if (has('night', 'dark', 'moon', 'space')) return 'brightness(0.82) hue-rotate(170deg) saturate(1.3)';
    if (has('forest', 'nature', 'leaf', 'jungle', 'summer')) return 'hue-rotate(48deg) saturate(1.45)';
    if (has('sunset', 'fire', 'lava', 'desert', 'autumn')) return 'sepia(0.45) saturate(1.6) hue-rotate(-18deg)';
    if (has('snow', 'ice', 'winter')) return 'saturate(0.7) brightness(1.18) hue-rotate(12deg)';
    if (has('neon', 'cyber', 'synth')) return 'saturate(2) contrast(1.3) hue-rotate(38deg)';
    return 'sepia(0.24) saturate(1.36) hue-rotate(16deg)';
  }

  if (pre === 'keying') return 'contrast(1.16) saturate(1.22)';
  if (pre === 'distort') return 'contrast(1.12) saturate(1.22) blur(0.5px)';
  if (pre === 'studio100' || pre === 'proc' || pre === 'studio' || pre === 'ultra' || pre === 'threeD' || pre === 'threeDShapes' || pre === 'nature' || pre === 'other') {
    return FALLBACK_FILTERS[hash(s) % FALLBACK_FILTERS.length];
  }
  return FALLBACK_FILTERS[hash(s) % FALLBACK_FILTERS.length];
}

const parseNum = (filt, re, fallback) => {
  const m = re.exec(filt || '');
  const v = m ? parseFloat(m[1]) : NaN;
  return Number.isFinite(v) ? v : fallback;
};
const round2 = (v) => Math.round(v * 100) / 100;

// Defines the adjustable controls for one effect. Every visual effect has Strength.
export function effectParams(effOrId) {
  const eff = typeof effOrId === 'string' ? { id: effOrId } : (effOrId || {});
  const id = String(eff.id || '');
  const s = id.toLowerCase();
  if (!id || s.startsWith('audio.') || s === 'blur.vignette') return [];
  if (s.startsWith('anim.')) {
    return [
      { key: 'speed', label: 'Speed', min: 0.25, max: 3, step: 0.05, unit: 'x' },
      { key: 'intensity', label: 'Intensity', min: 0, max: 200, step: 5, unit: '%' }
    ];
  }
  const base = baseFilterFor(id);
  const defs = [{ key: 'strength', label: 'Strength', min: 0, max: 150, step: 5, unit: '%' }];
  const add = (key, label, min, max, step, unit) => {
    if (defs.some((d) => d.key === key)) return;
    defs.push({ key, label, min, max, step, unit });
  };
  if (s.startsWith('blur.')) {
    add('amount', 'Blur amount', 0, 30, 0.5, 'px');
  } else if (/vignette/.test(s)) {
    add('amount', 'Amount', 0, 100, 5, '%');
  } else if (/hue/.test(s)) {
    add('hue', 'Hue shift', -180, 180, 5, '°');
  } else if (/temperature|warm|cool|tint/.test(s)) {
    add('warmth', 'Warmth', -100, 100, 5, '');
  } else if (/saturat|vibrant|vivid|vibrance/.test(s)) {
    add('saturation', 'Saturation', 0, 300, 5, '%');
  } else if (/contrast|punch|clarity|dehaze/.test(s)) {
    add('contrast', 'Contrast', 30, 250, 5, '%');
  } else if (/bright|exposure|lift/.test(s)) {
    add('brightness', 'Brightness', 30, 220, 5, '%');
  } else if (/glow|bloom|neon|aura|halo|flare|shine/.test(s)) {
    add('glow', 'Glow', 0, 100, 5, '%');
  } else if (/grain|noise|film|dust/.test(s)) {
    add('amount', 'Amount', 0, 100, 5, '%');
  }
  const rec = recipeFor(id);
  if (rec) {
    if (rec.op === 'tile') add('count', 'Tiles', 2, 9, 1, '');
    else if (rec.op === 'shape') {
      add('size', 'Size', 40, 130, 5, '%');
      add('spin', 'Turn speed', 0, 3, 0.1, 'x');
    } else if (rec.op === 'wipe' || rec.op === 'iris' || rec.op === 'crop' || rec.op === 'roundRect' || rec.op === 'outline' || rec.op === 'dropShadow' || rec.op === 'feather' || rec.op === 'maskOval') {
      add('amount', 'Progress', 5, 100, 5, '%');
    } else if (rec.op === 'alpha') {
      add('amount', 'Opacity', 5, 100, 5, '%');
    } else {
      add('amount', 'Amount', 0, 100, 5, '%');
    }
  }
  return defs;
}

// Default values, taken from the effect's base filter where possible.
export function effectDefaults(effOrId) {
  const eff = typeof effOrId === 'string' ? { id: effOrId } : (effOrId || {});
  const id = String(eff.id || '');
  const s = id.toLowerCase();
  const base = baseFilterFor(id);
  const out = {};
  for (const d of effectParams(eff)) {
    switch (d.key) {
      case 'strength': out[d.key] = 100; break;
      case 'speed': out[d.key] = 1; break;
      case 'intensity': out[d.key] = 100; break;
      case 'amount': {
        const rec = recipeFor(id);
        if (s.startsWith('blur.')) out[d.key] = parseNum(base, /blur\(([\d.]+)px\)/, 3.5);
        else if (rec && (rec.op === 'wipe' || rec.op === 'iris')) out[d.key] = 65;
        else if (rec) out[d.key] = 55;
        else out[d.key] = 50;
        break;
      }
      case 'count': {
        const rec = recipeFor(id);
        out[d.key] = (rec && DEFAULT_COUNTS[rec.mode]) || 4;
        break;
      }
      case 'size': out[d.key] = 85; break;
      case 'spin': out[d.key] = 1; break;
      case 'hue': out[d.key] = parseNum(base, /hue-rotate\((-?[\d.]+)deg\)/, 60); break;
      case 'warmth': out[d.key] = 0; break;
      case 'saturation': out[d.key] = round2(parseNum(base, /saturate\(([\d.]+)\)/, 1.4) * 100); break;
      case 'contrast': out[d.key] = round2(parseNum(base, /contrast\(([\d.]+)\)/, 1.25) * 100); break;
      case 'brightness': out[d.key] = round2(parseNum(base, /brightness\(([\d.]+)\)/, 1.18) * 100); break;
      case 'glow': out[d.key] = 50; break;
      default: out[d.key] = d.min;
    }
  }
  return out;
}

export function getParams(effOrId, stored) {
  const defs = effectParams(effOrId);
  const defaults = effectDefaults(effOrId);
  const out = {};
  for (const d of defs) {
    let v = stored && stored[d.key] != null ? Number(stored[d.key]) : NaN;
    if (!Number.isFinite(v)) v = defaults[d.key] ?? d.min;
    out[d.key] = Math.max(d.min, Math.min(d.max, v));
  }
  return out;
}

// Scales a filter string toward the identity filter (strength 1 = full effect, 0 = none).
function scaleFilter(filt, s) {
  if (!filt || s === 1) return filt;
  let str = String(filt).trim();
  if (!str) return '';
  // CSS filters here only use simple functions, plus drop-shadow in one fallback.
  if (/drop-shadow/.test(str) && s < 0.6) str = str.replace(/drop-shadow\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const out = str.replace(/([a-z-]+)\(([^)]+)\)/gi, (m, fn, arg) => {
    const f = fn.toLowerCase();
    if (f === 'drop-shadow') return m;
    const num = parseFloat(arg);
    const unitMatch = arg.match(/[a-z%]+$/i);
    const unit = unitMatch ? unitMatch[0] : '';
    if (!Number.isFinite(num)) return m;
    if (f === 'blur') { const nv = num * s; return nv < 0.01 ? '' : `blur(${round2(nv)}px)`; }
    if (f === 'hue-rotate') { const nv = num * s; return nv === 0 ? '' : `hue-rotate(${round2(nv)}deg)`; }
    if (f === 'grayscale' || f === 'sepia' || f === 'invert') { const nv = Math.max(0, num * s); return nv < 0.005 ? '' : `${f}(${round2(nv)})`; }
    const nv = 1 + (num - 1) * s;
    return `${f}(${round2(nv)}${unit})`;
  });
  return out.replace(/\s+/g, ' ').trim();
}

export function filterForEffect(id, rawParams) {
  const s = String(id || '').toLowerCase();
  if (recipeFor(id)) return '';
  let base = baseFilterFor(id);
  const defs = effectParams(id);
  if (!defs.length) return base;
  const p = getParams(id, rawParams);
  if (s.startsWith('anim.')) return '';

  if (p.amount != null && s.startsWith('blur.')) {
    if (/blur\(/.test(base)) base = base.replace(/blur\([\d.]+px\)/g, `blur(${round2(p.amount)}px)`);
    else if (p.amount > 0) base += ` blur(${round2(p.amount)}px)`;
  }
  if (p.amount != null && /grain|noise|film|dust/.test(s)) base = scaleFilter(base, 0.4 + (p.amount / 100) * 1.2);
  if (p.hue != null) {
    if (/hue-rotate\(/.test(base)) base = base.replace(/hue-rotate\([-\d.]+deg\)/g, `hue-rotate(${round2(p.hue)}deg)`);
    else if (p.hue !== 0) base += ` hue-rotate(${round2(p.hue)}deg)`;
  }
  if (p.warmth != null && p.warmth !== 0) {
    const w = p.warmth;
    base += w > 0
      ? ` sepia(${round2(w / 160)}) hue-rotate(${round2(-w * 0.12)}deg) saturate(${round2(1 + w / 250)})`
      : ` hue-rotate(${round2(-w * 0.12)}deg) saturate(${round2(1 + w / 300)})`;
  }
  if (p.saturation != null) {
    const v = round2(p.saturation / 100);
    if (/saturate\(/.test(base)) base = base.replace(/saturate\([\d.]+\)/g, `saturate(${v})`);
    else base += ` saturate(${v})`;
  }
  if (p.contrast != null) {
    const v = round2(p.contrast / 100);
    if (/contrast\(/.test(base)) base = base.replace(/contrast\([\d.]+\)/g, `contrast(${v})`);
    else base += ` contrast(${v})`;
  }
  if (p.brightness != null) {
    const v = round2(p.brightness / 100);
    if (/brightness\(/.test(base)) base = base.replace(/brightness\([\d.]+\)/g, `brightness(${v})`);
    else base += ` brightness(${v})`;
  }
  if (p.glow != null) {
    const g = p.glow / 100;
    base += ` brightness(${round2(1 + g * 0.28)}) saturate(${round2(1 + g * 0.4)}) blur(${round2(g * 1.2)}px)`;
  }
  if (s.match(/vignette/)) base = scaleFilter(base, p.strength / 100);
  return scaleFilter(base, (p.strength ?? 100) / 100);
}

export function effectsFilter(effects) {
  return (effects || []).map((e) => {
    const id = typeof e === 'string' ? e : e.id;
    const params = typeof e === 'string' ? null : (e.params || null);
    return filterForEffect(id, params);
  }).filter(Boolean).join(' ');
}

export function hasVignette(effects) {
  return vignetteAmount(effects) > 0;
}

export function vignetteAmount(effects) {
  let amt = 0;
  for (const e of effects || []) {
    const id = typeof e === 'string' ? e : e.id;
    if (!/vignette/i.test(id)) continue;
    const params = typeof e === 'string' ? null : (e.params || null);
    const p = getParams(id, params);
    amt = Math.max(amt, Math.max(0, Math.min(100, p.amount ?? 70)) / 100);
  }
  return amt;
}

const easeOut = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));

// Returns modifiers applied on top of a layer's static properties while rendering.
export function animationMods(effects, p, t) {
  const m = { opacity: 1, scale: 1, dx: 0, dy: 0, rot: 0, filter: '' };
  for (const e of effects || []) {
    const id = typeof e === 'string' ? e : e.id;
    if (!id.startsWith('anim.')) continue;
    const params = typeof e === 'string' ? {} : getParams(id, e.params || {});
    const speed = Math.max(0.1, Number(params.speed) || 1);
    const amp = Math.max(0, Number(params.intensity) ?? 100) / 100;
    const tt = t * speed;
    const n = id.slice(5);
    switch (n) {
      case 'fadeIn': m.opacity *= Math.min(1, easeOut(p * 2.2 * speed)); break;
      case 'fadeOut': m.opacity *= Math.min(1, easeOut((1 - p) * 2.2 * speed)); break;
      case 'noiseFade': m.opacity *= Math.min(1, easeOut(p * 3 * speed)) * Math.min(1, easeOut((1 - p) * 3 * speed)); break;
      case 'zoomIn': m.scale *= 1 - (1 - (0.72 + 0.28 * easeOut(Math.min(1, p * speed * 2)))) * amp; break;
      case 'popIn': m.scale *= 1 - (1 - (0.35 + 0.65 * easeOut(Math.min(1, p * speed * 3)))) * amp; break;
      case 'slideIn': m.dx += (1 - easeOut(Math.min(1, p * 2.2 * speed))) * -0.8 * amp; break;
      case 'driftIn': m.dy += (1 - easeOut(Math.min(1, p * 2.2 * speed))) * 0.25 * amp; break;
      case 'blurReveal': m.filter += `blur(${((1 - easeOut(Math.min(1, p * 2 * speed))) * 10 * amp).toFixed(2)}px) `; break;
      case 'float': m.dy += Math.sin(tt * 2.2) * 0.015 * amp; break;
      case 'breathe': m.scale *= 1 + Math.sin(tt * 2.4) * 0.035 * amp; break;
      case 'pulseScale':
      case 'heartbeat': m.scale *= 1 + Math.abs(Math.sin(tt * 4)) * 0.06 * amp; break;
      case 'sway':
      case 'swing': m.rot += Math.sin(tt * 2.5) * 3 * amp; break;
      case 'spinCont': m.rot += tt * 90 * amp; break;
      case 'bounce': m.dy += -Math.abs(Math.sin(tt * 4)) * 0.04 * amp; break;
      case 'shake':
      case 'earthquake':
      case 'twitch': m.dx += Math.sin(tt * 47) * 0.008 * amp; m.dy += Math.cos(tt * 53) * 0.008 * amp; break;
      case 'jumpCut': m.scale *= Math.floor(tt * 3) % 2 === 0 ? 1.04 : 1; break;
      case 'glitchBurst': m.dx += Math.floor(tt * 12) % 3 === 0 ? Math.sin(tt * 90) * 0.02 : 0; break;
      case 'colorFlash': m.filter += `brightness(${(1 + Math.abs(Math.sin(tt * 5)) * 0.3 * amp).toFixed(2)}) `; break;
      default: break;
    }
  }
  return m;
}
