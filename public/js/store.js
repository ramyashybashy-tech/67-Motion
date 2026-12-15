// Project persistence. Local only: localStorage. No accounts, no sessions, no tokens.

const KEY = 'soulmotion.projects.v2';

export const ASPECTS = [
  { id: '16:9', label: '16:9 Landscape', w: 1920, h: 1080 },
  { id: '9:16', label: '9:16 Vertical', w: 1080, h: 1920 },
  { id: '1:1', label: '1:1 Square', w: 1080, h: 1080 },
  { id: '4:5', label: '4:5 Portrait', w: 1080, h: 1350 }
];

export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;

export function loadProjects() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects) {
  try {
    localStorage.setItem(KEY, JSON.stringify(projects));
    return true;
  } catch {
    return false;
  }
}

export function getProject(id) {
  return loadProjects().find((p) => p.id === id) || null;
}

export function upsertProject(project) {
  const list = loadProjects();
  const i = list.findIndex((p) => p.id === project.id);
  project.updated = Date.now();
  if (i >= 0) list[i] = project; else list.unshift(project);
  const ok = saveProjects(list);
  return ok;
}

export function deleteProject(id) {
  saveProjects(loadProjects().filter((p) => p.id !== id));
}

export function createProject(name, aspectId, withDemo = false) {
  const aspect = ASPECTS.find((a) => a.id === aspectId) || ASPECTS[0];
  const p = {
    id: uid('proj'),
    name: (name || 'Untitled project').slice(0, 60),
    w: aspect.w,
    h: aspect.h,
    aspect: aspect.id,
    fps: 30,
    duration: 10,
    bg: '#0b0b0b',
    layers: [],
    effects: [],
    thumb: null,
    created: Date.now(),
    updated: Date.now()
  };
  if (withDemo) {
    p.layers.push({
      id: uid('ly'),
      type: 'media',
      name: 'Still • Architecture',
      src: '/assets/overlays/preview-source-architecture.jpg',
      thumb: '/assets/overlays/preview-source-architecture.jpg',
      start: 0,
      duration: p.duration,
      x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, speed: 1,
      fit: 'cover',
      effects: [],
      visible: true, locked: false, keys: {}
    });
    p.layers.push({
      id: uid('ly'),
      type: 'text',
      name: 'Text • Title',
      text: 'SOUL MOTION',
      start: 0.3,
      duration: 4,
      x: 0, y: 0.26, scale: 1, rotate: 0, opacity: 1, speed: 1,
      fontSize: 108,
      color: '#ffffff',
      fontFamily: 'Inter, Arial, sans-serif',
      fontWeight: 800,
      align: 'center',
      effects: [],
      visible: true, locked: false, keys: {}
    });
  }
  return p;
}

export function newLayer(type, props = {}) {
  const base = {
    id: uid('ly'),
    type,
    name: type,
    start: 0,
    duration: 5,
    x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, speed: 1,
    effects: [],
    visible: true, locked: false, keys: {},
    ...props
  };
  if (!base.keys) base.keys = {};
  return base;
}

export function sampleKeys(layer, prop, t) {
  const keys = layer.keys && layer.keys[prop];
  if (!keys || !keys.length) return null;
  const sorted = [...keys].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return sorted[0].v;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].v;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1];
    if (t >= a.t && t <= b.t) {
      const k = (t - a.t) / Math.max(0.0001, b.t - a.t);
      return a.v + (b.v - a.v) * k;
    }
  }
  return sorted[sorted.length - 1].v;
}

export function addEffectTo(target, kindID, params = null) {
  if (!target) return false;
  if (!Array.isArray(target.effects)) target.effects = [];
  if (target.effects.some((e) => (typeof e === 'string' ? e : e.id) === kindID)) return false;
  const entry = { id: kindID };
  if (params && typeof params === 'object') entry.params = { ...params };
  target.effects.push(entry);
  return true;
}
