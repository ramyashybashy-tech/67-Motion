// Text animation options and text preset library for 67 Motion.

export const TEXT_ANIMS = [
  { id: 'none', label: 'None' },
  { id: 'fadeIn', label: 'Fade In' },
  { id: 'fadeOut', label: 'Fade Out' },
  { id: 'popIn', label: 'Pop In' },
  { id: 'zoomIn', label: 'Zoom In' },
  { id: 'slideUp', label: 'Slide Up' },
  { id: 'slideDown', label: 'Slide Down' },
  { id: 'slideLeft', label: 'Slide Left' },
  { id: 'slideRight', label: 'Slide Right' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'blurIn', label: 'Blur In' },
  { id: 'wipe', label: 'Wipe Reveal' },
  { id: 'rotateIn', label: 'Rotate In' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'float', label: 'Float' },
  { id: 'glow', label: 'Glow Pulse' },
  { id: 'shake', label: 'Shake' }
];

export const FONT_VALUES = {
  system: 'Inter, "Segoe UI", Arial, sans-serif',
  grotesk: '"Space Grotesk", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Courier New", monospace'
};

// Preset library: each preset sets style plus a text animation.
export const TEXT_PRESETS = [
  { label: 'Bold Title', text: 'YOUR TITLE', size: 0.115, weight: 900, color: '#ffffff', font: 'system', y: 0, anim: 'fadeIn', animDur: 0.7 },
  { label: 'Cinematic', text: 'A NEW CHAPTER', size: 0.095, weight: 700, color: '#f5f7ff', font: 'grotesk', y: 0, anim: 'slideUp', animDur: 0.9 },
  { label: 'Neon Pop', text: 'NEON NIGHTS', size: 0.105, weight: 900, color: '#7cf3ff', font: 'grotesk', y: 0, anim: 'glow', animDur: 0.8 },
  { label: 'Christmas Magic', text: 'Merry Christmas!', size: 0.095, weight: 800, color: '#dff4ff', font: 'grotesk', y: 0, anim: 'popIn', animDur: 0.7 },
  { label: 'Typewriter Story', text: 'Once upon a time...', size: 0.05, weight: 600, color: '#ffffff', font: 'mono', y: 0.26, anim: 'typewriter', animDur: 1.6 },
  { label: 'Golden Headline', text: 'BIG MOMENT', size: 0.1, weight: 800, color: '#ffd166', font: 'system', y: 0, anim: 'slideLeft', animDur: 0.8 },
  { label: 'Pop Caption', text: 'Add your caption here', size: 0.048, weight: 700, color: '#ffffff', font: 'system', y: 0.32, anim: 'popIn', animDur: 0.5 },
  { label: 'Bounce Party', text: 'LET’S GO!', size: 0.1, weight: 900, color: '#ff5c9a', font: 'system', y: 0, anim: 'bounce', animDur: 0.8 },
  { label: 'Blur Reveal', text: 'Focus in', size: 0.1, weight: 700, color: '#e8f0ff', font: 'grotesk', y: 0, anim: 'blurIn', animDur: 0.9 },
  { label: 'Lower Third', text: 'Name · Role', size: 0.046, weight: 700, color: '#ffffff', font: 'system', y: 0.28, align: 'left', anim: 'slideRight', animDur: 0.7 },
  { label: 'Shake Alert', text: 'WATCH OUT!', size: 0.1, weight: 900, color: '#ffb648', font: 'system', y: 0, anim: 'shake', animDur: 0.6 },
  { label: 'Soft Serif', text: 'A quiet moment', size: 0.075, weight: 600, color: '#f3ead9', font: 'serif', y: 0, anim: 'fadeIn', animDur: 1.2 },
  { label: 'Zoom Impact', text: 'BOOM', size: 0.14, weight: 900, color: '#ff5c5a', font: 'grotesk', y: 0, anim: 'zoomIn', animDur: 0.5 },
  { label: 'Rotate In', text: 'Fresh Drop', size: 0.095, weight: 800, color: '#ffffff', font: 'grotesk', y: 0, anim: 'rotateIn', animDur: 0.7 },
  { label: 'Wipe Reveal', text: 'Coming Soon', size: 0.09, weight: 800, color: '#6cd3df', font: 'system', y: 0, anim: 'wipe', animDur: 1 },
  { label: 'Floating Quote', text: '“Stay curious”', size: 0.06, weight: 600, color: '#ffffff', font: 'serif', y: 0, anim: 'float', animDur: 1 }
];

const easeOut = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Returns text-only animation modifiers. All distances are fractions of canvas size or pixels.
export function textAnimMods(layer, local, p, t) {
  const kind = layer.textAnim || 'none';
  const m = { opacity: 1, scale: 1, dx: 0, dy: 0, rot: 0, blur: 0, glow: 0, reveal: null, wipe: false };
  if (!kind || kind === 'none') return m;
  const dur = Math.max(0.1, Number(layer.textAnimDur) || 0.6);
  const inF = clamp01(local / dur);
  const outF = clamp01((layer.duration - local) / dur);
  const e = easeOut(inF);
  switch (kind) {
    case 'fadeIn': m.opacity *= e; break;
    case 'fadeOut': m.opacity *= easeOut(outF); break;
    case 'popIn':
      m.opacity *= Math.min(1, inF * 3);
      m.scale *= 0.45 + 0.55 * e + Math.sin(inF * Math.PI) * 0.1;
      break;
    case 'zoomIn': m.opacity *= Math.min(1, inF * 2.5); m.scale *= 0.55 + 0.45 * e; break;
    case 'slideUp': m.opacity *= Math.min(1, inF * 2.5); m.dy += (1 - e) * 0.22; break;
    case 'slideDown': m.opacity *= Math.min(1, inF * 2.5); m.dy -= (1 - e) * 0.22; break;
    case 'slideLeft': m.opacity *= Math.min(1, inF * 2.5); m.dx += (1 - e) * 0.5; break;
    case 'slideRight': m.opacity *= Math.min(1, inF * 2.5); m.dx -= (1 - e) * 0.5; break;
    case 'typewriter': m.reveal = clamp01(local / dur); break;
    case 'blurIn': m.opacity *= e; m.blur = (1 - e) * 16; m.scale *= 0.94 + 0.06 * e; break;
    case 'wipe': m.reveal = clamp01(local / dur); m.wipe = true; break;
    case 'rotateIn': m.opacity *= Math.min(1, inF * 2.5); m.rot += (1 - e) * -16; m.scale *= 0.85 + 0.15 * e; break;
    case 'bounce': m.dy += -Math.abs(Math.sin(t * 4.5)) * 0.035; break;
    case 'pulse': m.scale *= 1 + Math.sin(t * 4) * 0.05; break;
    case 'float': m.dy += Math.sin(t * 2) * 0.018; break;
    case 'glow': m.glow = 0.5 + 0.5 * Math.sin(t * 4); break;
    case 'shake': m.dx += Math.sin(t * 45) * 0.008; m.rot += Math.sin(t * 38) * 1.4; break;
    default: break;
  }
  return m;
}
