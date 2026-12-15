// Classifies each effect id into a canvas recipe (operation) for the real
// effects engine, or null when the effect is a plain colour/blur/glow filter.
// Pure data + string logic: safe to import from effects.js and fxengine.js.

const SHAPES = ['cube', 'cylinder', 'sphere', 'torus', 'pyramid', 'octahedron', 'star', 'hollowBox', 'plus', 'cross', 'extrude', 'card'];

const TRANSFORM = {
  gridRepeat: { op: 'tile', mode: 'grid' },
  linearRepeat: { op: 'tile', mode: 'linear' },
  radialRepeat: { op: 'tile', mode: 'radial' },
  scatterRepeat: { op: 'tile', mode: 'scatter' },
  repeatAlongPath: { op: 'tile', mode: 'path' },
  repeat: { op: 'tile', mode: 'repeat' },
  tile: { op: 'tile', mode: 'tile' },
  mirror: { op: 'mirror', axis: 'h' },
  flipH: { op: 'flip', axis: 'h' },
  flipV: { op: 'flip', axis: 'v' },
  flipLayer: { op: 'flip', axis: 'h' },
  offset: { op: 'shift' },
  bounce: { op: 'affine', mode: 'bounce' },
  animate: { op: 'wave', mode: 'wave' },
  rotate: { op: 'affine', mode: 'rotate' },
  spin: { op: 'affine', mode: 'spin' },
  scale: { op: 'affine', mode: 'scale' },
  skewX: { op: 'affine', mode: 'skewX' },
  skewY: { op: 'affine', mode: 'skewY' },
  perspective: { op: 'perspective', axis: 'y' },
  cornerPin: { op: 'perspective', axis: 'pin' },
  '3dRotateX': { op: 'perspective', axis: 'x' },
  '3dRotateY': { op: 'perspective', axis: 'y' },
  '3dRotateZ': { op: 'affine', mode: 'rotate' },
  '3dTransform': { op: 'perspective', axis: 'xy' },
  wipeLeft: { op: 'wipe', dir: 'left' },
  wipeRight: { op: 'wipe', dir: 'right' },
  wipeUp: { op: 'wipe', dir: 'up' },
  wipeDown: { op: 'wipe', dir: 'down' },
  irisIn: { op: 'iris', mode: 'in' },
  irisOut: { op: 'iris', mode: 'out' },
  radialWipe: { op: 'iris', mode: 'in' },
  crop: { op: 'crop' },
  roundRect: { op: 'roundRect' },
  outline: { op: 'outline' },
  dropShadow: { op: 'dropShadow' },
  innerShadow: { op: 'dropShadow', inner: true },
  feather: { op: 'feather' },
  smoothEdges: { op: 'feather', soft: true },
  mask: { op: 'maskOval' },
  maskBlur: { op: 'feather' },
  fillBehind: { op: 'fillBehind' },
  roughenEdges: { op: 'torn' },
  autoOrient: { op: 'flip', axis: 'h' },
  blendMode: { op: 'double' },
  breathe: { op: 'affine', mode: 'breathe' },
  drift: { op: 'affine', mode: 'drift' },
  jitter: { op: 'affine', mode: 'jitter' },
  pulse: { op: 'affine', mode: 'pulse' },
  swing: { op: 'affine', mode: 'swing' },
  rotJitter: { op: 'affine', mode: 'rotJitter' },
  scaleJitter: { op: 'affine', mode: 'scaleJitter' },
  autoScale: { op: 'affine', mode: 'scale' },
  position: { op: 'affine', mode: 'drift' },
  opacity: { op: 'alpha', mode: 'fadeDown' },
  magnifyBackground: { op: 'parallax' },
  solidMatte: { op: 'gen', kind: 'solid' }
};

const DISTORT = {
  wave: { op: 'wave', mode: 'wave' },
  wave3D: { op: 'wave', mode: 'wave' },
  flag: { op: 'wave', mode: 'flag' },
  liquid: { op: 'wave', mode: 'liquid' },
  underwater: { op: 'wave', mode: 'underwater' },
  heatHaze: { op: 'wave', mode: 'heat' },
  gelatin: { op: 'wave', mode: 'gelatin' },
  smoke: { op: 'wave', mode: 'smoke' },
  squeeze: { op: 'wave', mode: 'squeeze' },
  stretch: { op: 'wave', mode: 'stretch' },
  warp: { op: 'wave', mode: 'warp' },
  morphLeft: { op: 'wave', mode: 'morphLeft' },
  morphRight: { op: 'wave', mode: 'morphRight' },
  bulge: { op: 'radial', mode: 'bulge' },
  pinch: { op: 'radial', mode: 'pinch' },
  fisheye: { op: 'radial', mode: 'fisheye' },
  magnify: { op: 'radial', mode: 'magnify' },
  dimple: { op: 'radial', mode: 'dimple' },
  innerPinchBulge: { op: 'radial', mode: 'inner' },
  lensDistort: { op: 'radial', mode: 'lens' },
  ringlens: { op: 'radial', mode: 'ring' },
  droplet: { op: 'radial', mode: 'droplet' },
  sphere: { op: 'shape', shape: 'sphere', mode: 'face' },
  cubeFace: { op: 'shape', shape: 'cube', mode: 'face' },
  cylinder: { op: 'shape', shape: 'cylinder', mode: 'face' },
  twirl: { op: 'twirl' },
  swirl: { op: 'twirl' },
  vortex: { op: 'twirl', vortex: true },
  tunnel: { op: 'tunnel' },
  ripple: { op: 'ripple' },
  kaleidoscope: { op: 'kaleido' },
  mirror: { op: 'mirror', axis: 'h' },
  pixelate: { op: 'pixelate' },
  chromaticD: { op: 'rgbSplit' },
  oldTV: { op: 'oldtv' },
  bump: { op: 'bump' },
  bumpMap: { op: 'bump' },
  displacement: { op: 'noise', mode: 'displace' },
  randomDisplacement: { op: 'noise', mode: 'random' },
  turbulentDisplace: { op: 'noise', mode: 'turbulent' },
  noiseWarp: { op: 'noise', mode: 'noise' },
  fractalWarp: { op: 'noise', mode: 'fractal' },
  turbulence: { op: 'noise', mode: 'turbulent' },
  dataMosh: { op: 'noise', mode: 'mosh' },
  polarCoordinates: { op: 'polar', mode: 'map' },
  polarDisplace: { op: 'polar', mode: 'displace' },
  pixelSort: { op: 'pixelSort' },
  glassRefract: { op: 'glass' },
  ominoGlass: { op: 'glass' },
  ominoDiffusion: { op: 'glass', diffusion: true },
  glassBreak: { op: 'glass' },
  shatter: { op: 'shatter' },
  shatterBreak: { op: 'shatter' },
  paperFold: { op: 'fold' },
  parallax: { op: 'parallax' },
  tileShift: { op: 'shift' },
  dollyZoom: { op: 'dolly' },
  shockwave: { op: 'ripple' }
};

const GENERATE = {
  grid: { op: 'gen', kind: 'grid' },
  checker: { op: 'gen', kind: 'checker' },
  polkaDot: { op: 'gen', kind: 'dots' },
  stripes: { op: 'gen', kind: 'stripes' },
  hex: { op: 'gen', kind: 'hex' },
  honeycomb: { op: 'gen', kind: 'hex' },
  gradient: { op: 'gen', kind: 'gradient' },
  radialGrad: { op: 'gen', kind: 'radialGrad' },
  solidColor: { op: 'gen', kind: 'solid' },
  plasma: { op: 'gen', kind: 'plasma' },
  aurora: { op: 'gen', kind: 'aurora' },
  clouds: { op: 'gen', kind: 'clouds' },
  noise: { op: 'gen', kind: 'noise' },
  fractal: { op: 'gen', kind: 'fractal' },
  fractalRidges: { op: 'gen', kind: 'fractal' },
  fluid: { op: 'gen', kind: 'plasma' },
  smoke2: { op: 'gen', kind: 'clouds' },
  starfield: { op: 'gen', kind: 'stars' },
  starField2: { op: 'gen', kind: 'stars' },
  simpleStarfield: { op: 'gen', kind: 'stars' },
  snow: { op: 'gen', kind: 'snow' },
  rain: { op: 'gen', kind: 'rain' },
  confetti: { op: 'gen', kind: 'confetti' },
  particles: { op: 'gen', kind: 'particles' },
  bubbles: { op: 'gen', kind: 'bubbles' },
  fire: { op: 'gen', kind: 'fire' },
  fireworks: { op: 'gen', kind: 'fireworks' },
  lightning: { op: 'gen', kind: 'lightning' },
  dna: { op: 'gen', kind: 'dna' },
  heart: { op: 'gen', kind: 'heart' },
  star: { op: 'gen', kind: 'star' },
  mandala: { op: 'gen', kind: 'mandala' },
  ribbon: { op: 'gen', kind: 'ribbon' },
  waveform2: { op: 'gen', kind: 'wave' },
  countdown: { op: 'gen', kind: 'countdown' },
  clapBoard: { op: 'gen', kind: 'clapboard' },
  shapeField: { op: 'gen', kind: 'shapes' }
};

const THREE_D = {
  cube: { op: 'shape', shape: 'cube' },
  cylinder: { op: 'shape', shape: 'cylinder' },
  torus: { op: 'shape', shape: 'torus' },
  pyramid: { op: 'shape', shape: 'pyramid' },
  ellipsoid: { op: 'shape', shape: 'sphere' },
  octahedron: { op: 'shape', shape: 'octahedron' },
  starPolyhedron: { op: 'shape', shape: 'star' },
  hollowBox: { op: 'shape', shape: 'hollowBox' },
  plusPrism: { op: 'shape', shape: 'plus' },
  threeAxisCross: { op: 'shape', shape: 'cross' },
  extrude: { op: 'shape', shape: 'extrude' },
  rasterExtrude: { op: 'shape', shape: 'extrude' },
  smoothBevel: { op: 'shape', shape: 'extrude', bevel: true },
  bevelSweep: { op: 'shape', shape: 'extrude', bevel: true },
  card: { op: 'shape', shape: 'card' },
  cardFlip: { op: 'shape', shape: 'card', flip: true },
  cardDance: { op: 'shape', shape: 'card', dance: true },
  tileScatter: { op: 'tileScatter' },
  fold: { op: 'fold' },
  reflection: { op: 'shape', shape: 'card', reflect: true },
  reorient360: { op: 'shape', shape: 'sphere', spin: 2 },
  viewer360: { op: 'shape', shape: 'cylinder', spin: 2 },
  orbit: { op: 'shape', shape: 'torus', spin: 1.6 },
  alpine: { op: 'scene', kind: 'mountain' },
  canyon: { op: 'scene', kind: 'canyon' },
  islandCoast: { op: 'scene', kind: 'coast' },
  city: { op: 'scene', kind: 'city' },
  background: { op: 'scene', kind: 'aurora' },
  depthBlur: { op: 'dolly' },
  fog: { op: 'gen', kind: 'clouds' }
};

const STYLIZE = {
  '8bit': { op: 'pixelate', block: 2 },
  pixelate2: { op: 'pixelate' },
  mosaic: { op: 'pixelate' },
  halftone: { op: 'halftone', mode: 'dots' },
  halftoneDots: { op: 'halftone', mode: 'dots' },
  halftoneLines: { op: 'halftone', mode: 'lines' },
  cmykHalftone: { op: 'halftone', mode: 'cmyk' },
  hexPixelate: { op: 'hex', mode: 'mosaic' },
  hexagonArray: { op: 'hex', mode: 'array' },
  hexagonTiling: { op: 'hex', mode: 'overlay' },
  hexTileRotate: { op: 'hex', mode: 'overlay' },
  hexTileShift: { op: 'hex', mode: 'overlay' },
  ascii: { op: 'ascii', mode: 'ascii' },
  matrix: { op: 'ascii', mode: 'matrix' },
  scanlines: { op: 'scan', mode: 'scan' },
  crtBend: { op: 'scan', mode: 'crt' },
  vhs: { op: 'scan', mode: 'vhs' },
  vcrFuzz: { op: 'scan', mode: 'vhs' },
  static2: { op: 'scan', mode: 'static' },
  glitch: { op: 'scan', mode: 'glitch' },
  glitchBlock: { op: 'scan', mode: 'glitch' },
  rgbSplit: { op: 'rgbSplit' },
  chromatic: { op: 'rgbSplit' },
  findEdges: { op: 'edges', mode: 'find' },
  neonEdge: { op: 'edges', mode: 'neon' },
  neonLines: { op: 'edges', mode: 'neon' },
  electricEdges: { op: 'edges', mode: 'neon' },
  edgeGlow: { op: 'edges', mode: 'neon' },
  emboss: { op: 'edges', mode: 'emboss' },
  pencil: { op: 'edges', mode: 'sketch' },
  sketch: { op: 'edges', mode: 'sketch' },
  blueprint: { op: 'edges', mode: 'blueprint' },
  comics: { op: 'edges', mode: 'comics' },
  contourLines: { op: 'edges', mode: 'contour' },
  contourStrips: { op: 'edges', mode: 'contour' },
  contourGradient: { op: 'edges', mode: 'contour' },
  xRay: { op: 'edges', mode: 'xray' },
  threshold2: { op: 'threshold' },
  posterize: { op: 'posterize' },
  lowPoly: { op: 'poly', mode: 'low' },
  crystallize: { op: 'poly', mode: 'crystal' },
  voronoiCells: { op: 'poly', mode: 'crystal' },
  oilPaint: { op: 'paint', mode: 'oil' },
  watercolor: { op: 'paint', mode: 'water' },
  curl: { op: 'curl' },
  dataBend: { op: 'wave', mode: 'warp' },
  doubleExpose: { op: 'double' },
  torn: { op: 'torn' },
  grungeTexture: { op: 'grunge' },
  blockNoise: { op: 'pixelate', block: 4 },
  glassBreak: { op: 'shatter' },
  crt: { op: 'scan', mode: 'crt' },
  hologram: { op: 'rgbSplit' },
  interference: { op: 'wave', mode: 'wave' },
  retroWave: { op: 'gen', kind: 'gradient' },
  plasma: { op: 'gen', kind: 'plasma' },
  starField: { op: 'gen', kind: 'stars' },
  aurora2: { op: 'gen', kind: 'aurora' },
  paperBurn: { op: 'torn' }
};

const OTHER = {
  pixelSort: { op: 'pixelSort' },
  posterize: { op: 'posterize' },
  threshold: { op: 'threshold' },
  edgeFocus: { op: 'edges', mode: 'find' },
  copyBackground: { op: 'fillBehind' },
  detail: { op: 'edges', mode: 'emboss' },
  lumaFade: { op: 'feather' }
};

const ULTRA = {
  bokehParallax: { op: 'parallax' },
  directionalSmear: { op: 'wave', mode: 'morphLeft' },
  filmDamageDots: { op: 'grunge' },
  bevelSweep: { op: 'shape', shape: 'extrude', bevel: true },
  chromaticFlare: { op: 'rgbSplit' },
  edgeRays: { op: 'gen', kind: 'mandala' },
  blackHole: { op: 'twirl', vortex: true }
};

const STUDIO_SHAPE = SHAPES.concat(['sphere', 'cube', 'torus', 'cylinder', 'extrude', 'card', 'pyramid', 'octahedron']);
const STUDIO_BG = ['mountain', 'city', 'canyon', 'coast', 'ocean', 'forest', 'desert', 'aurora', 'sunset', 'space', 'neon', 'grid', 'stripes', 'bokeh', 'plasma', 'snow', 'rain', 'fire', 'stars', 'clouds'];
const STUDIO_MOVE = [
  { op: 'tile', mode: 'grid' }, { op: 'wave', mode: 'wave' }, { op: 'twirl' }, { op: 'mirror', axis: 'h' },
  { op: 'kaleido' }, { op: 'radial', mode: 'bulge' }, { op: 'pixelate' }, { op: 'shift' },
  { op: 'flip', axis: 'v' }, { op: 'perspective', axis: 'y' }, { op: 'tile', mode: 'radial' }, { op: 'tile', mode: 'linear' },
  { op: 'noise', mode: 'displace' }, { op: 'ripple' }, { op: 'radial', mode: 'fisheye' }, { op: 'radial', mode: 'pinch' }
];
const STUDIO_STYLE = [
  { op: 'halftone', mode: 'dots' }, { op: 'edges', mode: 'find' }, { op: 'pixelate' }, { op: 'edges', mode: 'sketch' },
  { op: 'posterize' }, { op: 'scan', mode: 'scan' }, { op: 'scan', mode: 'glitch' }, { op: 'edges', mode: 'neon' },
  { op: 'hex', mode: 'mosaic' }, { op: 'poly', mode: 'low' }
];
const NATURE_SCENES = ['forest', 'ocean', 'mountain', 'aurora', 'desert', 'snow', 'coast', 'canyon', 'sunset', 'space'];
const PROC_DISTORT = [
  { op: 'wave', mode: 'wave' }, { op: 'radial', mode: 'bulge' }, { op: 'twirl' }, { op: 'pixelate' },
  { op: 'kaleido' }, { op: 'ripple' }, { op: 'mirror', axis: 'h' }, { op: 'noise', mode: 'displace' },
  { op: 'tile', mode: 'grid' }, { op: 'noise', mode: 'fractal' }, { op: 'radial', mode: 'pinch' }, { op: 'wave', mode: 'flag' }
];

function cyc(list, i) { return list[((i % list.length) + list.length) % list.length]; }
function tailIndex(s) { const m = /(\d+)\s*$/.exec(s); return m ? parseInt(m[1], 10) : 0; }
function keyIndex(s) {
  const m = /\.(\d+)$/.exec(s);
  if (m) return parseInt(m[1], 10);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function studioRecipe(rest) {
  const parts = rest.split('.');
  const sub = parts[0];
  const idx = tailIndex(rest);
  if (sub === 'shape') {
    const s = { op: 'shape', shape: cyc(STUDIO_SHAPE, idx) };
    if (idx % 3 === 1) s.flip = true;
    if (idx % 4 === 2) s.dance = true;
    return s;
  }
  if (sub === 'background') return { op: 'scene', kind: cyc(STUDIO_BG, idx) };
  if (sub === 'nature') return { op: 'scene', kind: cyc(NATURE_SCENES, idx) };
  if (sub === 'movement') return Object.assign({}, cyc(STUDIO_MOVE, idx));
  if (sub === 'stylize') return Object.assign({}, cyc(STUDIO_STYLE, idx));
  return null;
}

function motionRecipe(rest, name) {
  const r = rest + ' ' + String(name || '').toLowerCase();
  const has = (...ws) => ws.some((w) => r.includes(w));
  if (has('echokf', 'parenthelper', 'parenting')) return null;
  // repeats and tiles
  if (has('repeat_grid', 'grid_repeat', 'gridrepeat')) return { op: 'tile', mode: 'grid' };
  if (has('repeat_line', 'linearrepeat', 'linear_repeat')) return { op: 'tile', mode: 'linear' };
  if (has('repeat_radial', 'radialrepeat', 'radial_repeat')) return { op: 'tile', mode: 'radial' };
  if (has('repeat_scatter', 'scatterrepeat', 'scatter_repeat')) return { op: 'tile', mode: 'scatter' };
  if (has('repeat_path', 'pathrepeat')) return { op: 'tile', mode: 'path' };
  if (has('tilerotate')) return { op: 'tile', mode: 'rotate' };
  if (has('tileshift')) return { op: 'shift' };
  if (has('repeat', 'tiling')) return { op: 'tile', mode: 'repeat' };
  if (has('tile') && !has('hex', 'style')) return { op: 'tile', mode: 'tile' };
  // 3D shapes
  if (has('cube')) return { op: 'shape', shape: 'cube' };
  if (has('cylinder')) return { op: 'shape', shape: 'cylinder' };
  if (has('torus', 'donut')) return { op: 'shape', shape: 'torus' };
  if (has('pyramid')) return { op: 'shape', shape: 'pyramid' };
  if (has('sphere', 'ball')) return { op: 'shape', shape: 'sphere' };
  if (has('octahed', 'star poly', 'dodeca')) return { op: 'shape', shape: 'star' };
  if (has('bevel', 'extrude', 'prism')) return { op: 'shape', shape: 'extrude' };
  if (has('fold', 'pagecurl', 'paper')) return { op: 'fold' };
  // warp / distort
  if (has('kaleid')) return { op: 'kaleido' };
  if (has('mirror')) return { op: 'mirror', axis: 'h' };
  if (has('flip')) return { op: 'flip', axis: 'h' };
  if (has('pinch')) return { op: 'radial', mode: 'pinch' };
  if (has('bulge')) return { op: 'radial', mode: 'bulge' };
  if (has('fisheye', 'lens distort')) return { op: 'radial', mode: 'fisheye' };
  if (has('twirl', 'swirl', 'vortex')) return { op: 'twirl' };
  if (has('ripple')) return { op: 'ripple' };
  if (has('flag')) return { op: 'wave', mode: 'flag' };
  if (has('wave')) return { op: 'wave', mode: 'wave' };
  if (has('liquid')) return { op: 'wave', mode: 'liquid' };
  if (has('heat')) return { op: 'wave', mode: 'heat' };
  if (has('tunnel')) return { op: 'tunnel' };
  if (has('polar')) return { op: 'polar', mode: 'map' };
  if (has('bumpmap', 'bump map', 'bump')) return { op: 'bump' };
  if (has('fractalwarp', 'fractal warp')) return { op: 'noise', mode: 'fractal' };
  if (has('displacemap', 'displace map', 'displace')) return { op: 'noise', mode: 'displace' };
  if (has('randomdisplace', 'random jitter', 'jitter')) return { op: 'noise', mode: 'random' };
  if (has('pixelate', 'mosaic', 'pixel')) return { op: 'pixelate' };
  if (has('halftonedot', 'halftone dot')) return { op: 'halftone', mode: 'dots' };
  if (has('halftoneline', 'halftone line')) return { op: 'halftone', mode: 'lines' };
  if (has('halftone')) return { op: 'halftone', mode: 'dots' };
  if (has('findedge', 'find edge', 'edgeglow', 'edge glow', 'electricedge', 'neon')) return { op: 'edges', mode: 'neon' };
  if (has('contour')) return { op: 'edges', mode: 'contour' };
  if (has('sketch', 'pencil')) return { op: 'edges', mode: 'sketch' };
  if (has('emboss')) return { op: 'edges', mode: 'emboss' };
  if (has('ascii')) return { op: 'ascii', mode: 'ascii' };
  if (has('matrix')) return { op: 'ascii', mode: 'matrix' };
  if (has('scanline', 'crt', 'vhs', 'vcr')) return { op: 'scan', mode: 'vhs' };
  if (has('glitch', 'blocknoise', 'block noise', 'static')) return { op: 'scan', mode: 'glitch' };
  if (has('rgbsplit', 'rgb split', 'chromatic')) return { op: 'rgbSplit' };
  if (has('hex')) return { op: 'hex', mode: 'overlay' };
  if (has('voronoi', 'polygon', 'lowpoly')) return { op: 'poly', mode: 'low' };
  if (has('page', 'curl')) return { op: 'curl' };
  if (has('oil')) return { op: 'paint', mode: 'oil' };
  if (has('watercolor')) return { op: 'paint', mode: 'water' };
  if (has('torn', 'grunge', 'paper')) return { op: 'grunge' };
  if (has('double', 'expose')) return { op: 'double' };
  // warps and glass
  if (has('turbulence2', 'turbulence')) return { op: 'noise', mode: 'turbulent' };
  if (has('glass2', 'ominodiff', 'ominoglass', 'effect_glass', 'cc_glass')) return { op: 'glass', diffusion: has('diff') };
  if (has('stretchsegment', 'stretch segment')) return { op: 'wave', mode: 'stretch' };
  if (has('void_absorption', 'void absorption')) return { op: 'tunnel' };
  if (has('distort_rgb')) return { op: 'rgbSplit' };
  if (has('crossglitch', '63726f7373676c69746368')) return { op: 'scan', mode: 'glitch' };
  if (has('digital_damage', 'digital damage', 'glow_noise', 'glow noise', 'twitch')) return { op: 'scan', mode: 'glitch' };
  if (has('dissolve')) {
    if (has('rays')) return { op: 'iris', mode: 'in' };
    return { op: 'wipe', dir: 'left' };
  }
  if (has('blink')) return { op: 'alpha', mode: 'blink' };
  if (/(^|_)fade($|_)/.test(rest)) return { op: 'alpha', mode: 'fade' };
  // motion transforms and streak blurs
  if (has('oscillate', 'swing')) return { op: 'affine', mode: 'oscillate' };
  if (has('pulsate', 'pulse size')) return { op: 'affine', mode: 'pulse' };
  if (has('spinblur', 'spin blur', 'streaks_spin', 'spin streaks')) return { op: 'streak', mode: 'spin' };
  if (has('zoomblur', 'zoom blur', 'streaks_zoom', 'zoom streaks', 'hyperpull', 'hyper_pull')) return { op: 'streak', mode: 'zoom' };
  if (has('bcc_blur_v')) return { op: 'streak', mode: 'linear', vertical: true };
  if (has('streaks', 'linear streaks', 'streakstrips', 'dblur', 'directionalblur', 'directional blur', 'motionblur', 'motion blur', 'hyper_motion_blur', 's_blur_motion', 'blur_motion')) {
    return { op: 'streak', mode: 'linear', vertical: /bcc_blur_v|blur v/.test(rest) };
  }
  if (has('shake', 'sposshake', 'pos shake')) return { op: 'affine', mode: 'shake' };
  if (has('movealongpath', 'move along path')) return { op: 'affine', mode: 'path' };
  if (/(^|_)spin($|_)/.test(rest)) return { op: 'affine', mode: 'spin' };
  if (rest === 'lift' || has('lift') && !has('facelift')) return { op: 'fillBehind' };
  // shapes and generated visuals
  if (has('rays_edge', 'rays edge')) return { op: 'edges', mode: 'neon' };
  if (has('radialrays', 'radial rays') || /(^|_)rays($|_)/.test(rest)) return { op: 'gen', kind: 'rays' };
  if (has('eclipse')) return { op: 'gen', kind: 'eclipse' };
  if (has('blackbars', 'black bars')) return { op: 'gen', kind: 'blackbars' };
  if (has('z_bar', 'zbar')) return { op: 'gen', kind: 'vbar' };
  if (has('audio_spectrum', 'audio spectrum')) return { op: 'gen', kind: 'spectrum' };
  if (has('auto_paint', 'autopaint')) return { op: 'paint', mode: 'oil' };
  if (has('edgeblur', 'edge blur')) return { op: 'feather' };
  if (has('edgeline', 'edge line')) return { op: 'edges', mode: 'contour' };

  // extra Motion pack mappings (shapes, warps, transforms, patterns)
  if (has('bendwarp', 'melting_bend', 'melting bend', 'warpblur', 'warp blur')) return { op: 'wave', mode: 'warp' };
  if (has('spherize', 'lens_distortion', 'lens distortion')) return { op: 'radial', mode: 'fisheye' };
  if (has('psykoblobs', 'psyko')) return { op: 'gen', kind: 'plasma' };
  if (has('squeezepro', 'squeeze')) return { op: 'wave', mode: 'squeeze' };
  if (has('stretch2', 'stretch axis', 'stretch segment', 'stretch_')) return { op: 'wave', mode: 'stretch' };
  if (has('crystal_symmetry', 'crystal symmetry')) return { op: 'kaleido' };
  if (has('crystal_zoom', 'crystal zoom', 'flower_zoom', 'flower zoom')) return { op: 'tunnel' };
  if (has('hollowbox', 'hollow box')) return { op: 'shape', shape: 'hollowBox' };
  if (has('ellipsoid')) return { op: 'shape', shape: 'sphere' };
  if (has('starpoly', 'star polyhedron')) return { op: 'shape', shape: 'star' };
  if (has('shapefield', 'scatter field')) return { op: 'gen', kind: 'shapes' };
  if (/(^|_|\.)box($|\d|_)/.test(rest)) return { op: 'shape', shape: 'cube' };
  if (/(^|_|\.)ring($|\d|_)/.test(rest)) return { op: 'shape', shape: 'torus' };
  if (/(^|_|\.)plus($|\d|_)/.test(rest)) return { op: 'shape', shape: 'cross' };
  if (/(^|_|\.)star($|\d|_)/.test(rest)) return { op: 'shape', shape: 'star' };
  if (has('rgbsep', 'rgb sep', 'distort rgb')) return { op: 'rgbSplit' };
  if (has('posterize')) return { op: 'posterize' };
  if (has('threshold')) return { op: 'threshold' };
  if (has('radialwipe', 'radial wipe', 'wipe_circle', 'wipe circle')) return { op: 'iris', mode: 'in' };
  if (has("wipe2", "wipe_", "wipe")) return { op: "wipe", dir: "left" };
  if (has('feather', 'maskblur', 'mask blur', 'smoothedges', 'smooth edges')) return { op: 'feather' };
  if (has('fillbehind', 'fill behind')) return { op: 'fillBehind' };
  if (has('fourcolorgradient', 'four-color gradient', 'gradientoverlay', 'gradient overlay')) return { op: 'gen', kind: 'gradient' };
  if (has('solidcolor', 'solid color', 'solidmatte', 'solid matte')) return { op: 'gen', kind: 'solid' };
  if (has('longshadow', 'long shadow')) return { op: 'dropShadow' };
  if (has('magnifybg', 'magnify background')) return { op: 'parallax' };
  if (/(^|_|\.)offset($|\d|_)/.test(rest)) return { op: 'shift' };
  if (has('skew')) return { op: 'affine', mode: 'skewX' };
  if (has('true_3d_rotation', '3d rotation', 'vrplayer', 'viewer360', 'raster transform', 'transform2')) return { op: 'perspective', axis: 'xy' };
  if (/(^|_|\.)transform($|\d|_)/.test(rest)) return { op: 'perspective', axis: 'y' };
  if (has('ribbon')) return { op: 'gen', kind: 'ribbon' };
  if (has('ridges')) return { op: 'gen', kind: 'fractal' };
  if (has('roughenedges', 'roughen edges')) return { op: 'torn' };
  if (has('energybeam', 'energy beam')) return { op: 'gen', kind: 'wave' };

  // generated visuals
  if (has('starfield', 'star field', 'stars')) return { op: 'gen', kind: 'stars' };
  if (has('snow')) return { op: 'gen', kind: 'snow' };
  if (has('rain')) return { op: 'gen', kind: 'rain' };
  if (has('confetti')) return { op: 'gen', kind: 'confetti' };
  if (has('bubble', 'dots2', 'dots')) return { op: 'gen', kind: has('dots2') ? 'dots' : 'bubbles' };
  if (has('lightning')) return { op: 'gen', kind: 'lightning' };
  if (has('heart')) return { op: 'gen', kind: 'heart' };
  if (has('checker')) return { op: 'gen', kind: 'checker' };
  if (has('stripes')) return { op: 'gen', kind: 'stripes' };
  if (has('grid')) return { op: 'gen', kind: 'grid' };
  if (has('plasma')) return { op: 'gen', kind: 'plasma' };
  if (has('aurora')) return { op: 'gen', kind: 'aurora' };
  if (has('clouds', 'cloud', 'smoke', 'fog')) return { op: 'gen', kind: 'clouds' };
  if (has('fractal', 'fluid')) return { op: 'gen', kind: 'fractal' };
  if (has('firework')) return { op: 'gen', kind: 'fireworks' };
  if (has('fire')) return { op: 'gen', kind: 'fire' };
  if (has('wave') && has('form')) return { op: 'gen', kind: 'wave' };
  if (has('seascape', 'city')) return { op: 'scene', kind: has('city') ? 'city' : 'coast' };
  return null;
}

const cache = new Map();
const lowerMaps = new Map();
function lookup(map, key) {
  let m = lowerMaps.get(map);
  if (!m) {
    m = {};
    for (const k of Object.keys(map)) m[k.toLowerCase()] = map[k];
    lowerMaps.set(map, m);
  }
  return m[String(key || '').toLowerCase()] || null;
}

export function recipeFor(id) {
  const key = String(id || '');
  if (!key) return null;
  if (cache.has(key)) return cache.get(key);
  const rec = computeRecipe(key.toLowerCase(), key);
  // cache a frozen shallow copy so callers cannot mutate shared recipes
  const out = rec ? Object.freeze(Object.assign({}, rec)) : null;
  cache.set(key, out);
  return out;
}

function computeRecipe(s, orig) {
  const parts = s.split('.');
  const pre = parts[0];
  const rest = parts.slice(1).join('.');

  if (!rest) {
    // id without a prefix: try raw keyword map on the name itself
    return null;
  }
  if (pre === 'anim' || pre === 'animation' || pre === 'audio' || pre === 'key' || pre === 'keying') return null;
  if (pre === 'blur' || pre === 'color' || pre === 'light' || pre === 'glow' || pre === 'generate_') return null;

  if (pre === 'transform') return lookup(TRANSFORM, rest);
  if (pre === 'distort') return lookup(DISTORT, rest);
  if (pre === 'generate') return lookup(GENERATE, rest);
  if (pre === 'threed') return lookup(THREE_D, rest);
  if (pre === 'stylize') return lookup(STYLIZE, rest);
  if (pre === 'other') return lookup(OTHER, rest);
  if (pre === 'ultra') return lookup(ULTRA, rest);
  if (pre === 'key' || pre === 'keying') return null;

  if (pre === 'studio100') return studioRecipe(rest);
  if (pre === 'studio') {
    if (/vignette/.test(rest)) return null;
    if (/mirror/.test(rest)) return { op: 'mirror', axis: 'h' };
    if (/grid|repeat|tile/.test(rest)) return { op: 'tile', mode: 'grid' };
    if (/kaleid/.test(rest)) return { op: 'kaleido' };
    if (/cube/.test(rest)) return { op: 'shape', shape: 'cube' };
    if (/cylinder/.test(rest)) return { op: 'shape', shape: 'cylinder' };
    if (/sphere/.test(rest)) return { op: 'shape', shape: 'sphere' };
    return null;
  }
  if (pre === 'motion') return motionRecipe(rest, orig);
  if (pre === 'proc') {
    const sub = parts[1] || '';
    const idx = tailIndex(rest);
    if (sub === 'distort') return Object.assign({}, cyc(PROC_DISTORT, idx));
    if (sub === 'generate') return { op: 'gen', kind: cyc(['grid', 'checker', 'dots', 'stripes', 'plasma', 'aurora', 'stars', 'snow', 'hex', 'gradient', 'rain', 'confetti'], idx) };
    if (sub === 'stylize') return Object.assign({}, cyc(STUDIO_STYLE, idx));
    if (sub === 'threed') return { op: 'shape', shape: cyc(STUDIO_SHAPE, idx) };
    if (sub === 'animation') return Object.assign({}, cyc([{ op: 'wave', mode: 'wave' }, { op: 'twirl' }, { op: 'shape', shape: 'card', flip: true }], idx));
    return null;
  }
  if (pre === 'custom') {
    const k = keyIndex(s) % 6;
    return cyc([{ op: 'wave', mode: 'wave' }, { op: 'tile', mode: 'grid' }, { op: 'shape', shape: 'cube' }, { op: 'halftone', mode: 'dots' }, { op: 'kaleido' }, { op: 'gen', kind: 'plasma' }], k);
  }
  // unknown prefixes: look at the whole id for clear keywords
  const kw = motionRecipe(rest || parts.slice(1).join('_'), orig);
  return kw;
}

export const DEFAULT_COUNTS = { grid: 4, linear: 3, radial: 6, scatter: 7, path: 4, repeat: 4, tile: 4, rotate: 4 };
export const SHAPE_LIST = SHAPES;
