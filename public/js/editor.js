import { Renderer } from './renderer.js';
import { CATEGORIES, filterForEffect, effectParams, effectDefaults, getParams } from './effects.js';
import { TEXT_ANIMS, TEXT_PRESETS, FONT_VALUES } from './textfx.js';
import { upsertProject, getProject, uid, newLayer, addEffectTo, sampleKeys, ASPECTS } from './store.js';
import { h, toast, fmtTime, downloadBlob, safeName, loadHealth, apiUrl } from './ui.js';
import { openSettingsModal } from './theme.js';
import { drawEffectPreview } from './fxengine.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round2 = (v) => Math.round(v * 100) / 100;
const SHAPE_COLORS = ['#d7f84a', '#ff5c9a', '#6cd3df', '#8b89ff', '#ffb648', '#ffffff'];

export function openEditor(root, app, projectId) {
  const project = getProject(projectId);
  if (!project) { location.hash = '#/'; return () => {}; }
  project.layers = Array.isArray(project.layers) ? project.layers : [];
  project.effects = Array.isArray(project.effects) ? project.effects : [];
  project.duration = Number(project.duration) || 10;
  project.fps = Number(project.fps) || 30;
  sessionStorage.setItem('sm.lastProject', project.id);

  let selectedId = null;
  let time = 0;
  let playing = false;
  let loop = true;
  let pps = 80;
  let drawer = sessionStorage.getItem('sm.openDrawer') || null;
  sessionStorage.removeItem('sm.openDrawer');
  let exporting = false;
  let uploads = [];
  let history = [];
  let future = [];
  let saveTimer = null;
  let persistWarned = false;
  const audioEls = new Map();
  let aiMessages = [];
  let aiBusy = false;
  let fxQuery = '';
  let fxCat = 'all';
  let fxLimit = 120;
  let libTab = 'overlay';
  let libQuery = '';
  let libLimit = 80;
  let previewAudio = null;
  let aiModel = '';
  try { aiModel = localStorage.getItem('soulmotion.aiModel') || ''; } catch {}

  // ---------------- core helpers ----------------
  function getSelected() {
    return project.layers.find((l) => l.id === selectedId) || null;
  }

  function snapshot() {
    return JSON.stringify({
      ...project,
      layers: project.layers.map((l) => { const c = { ...l }; delete c._sel; return c; })
    });
  }

  function restore(snap) {
    const p = JSON.parse(snap);
    for (const k of Object.keys(project)) delete project[k];
    Object.assign(project, p);
    if (!project.layers.find((l) => l.id === selectedId)) selectedId = null;
    scheduleSave();
    refreshAll();
  }

  function pushHistory() {
    history.push(snapshot());
    if (history.length > 40) history.shift();
    future = [];
    updateHistoryButtons();
  }

  function persist() {
    const ok = upsertProject(project);
    if (!ok && !persistWarned) {
      persistWarned = true;
      toast('Browser storage is full. Export a project file to keep your work.');
    }
    return ok;
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { persist(); }, 350);
  }

  function undo() {
    if (!history.length) return;
    future.push(snapshot());
    restore(history.pop());
    toast('Undo');
  }

  function redo() {
    if (!future.length) return;
    pushHistorySilent(snapshot());
    restore(future.pop());
    toast('Redo');
  }

  function pushHistorySilent(snap) {
    history.push(snap);
    if (history.length > 40) history.shift();
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    undoBtn.disabled = !history.length;
    redoBtn.disabled = !future.length;
  }

  function trackHistory(el) {
    let before = null;
    const begin = () => { if (before == null) before = snapshot(); };
    el.addEventListener('focus', begin);
    el.addEventListener('pointerdown', begin);
    el.addEventListener('change', () => {
      if (before != null) {
        pushHistorySilent(before);
        before = null;
        future = [];
      }
      persist();
      updateHistoryButtons();
    });
  }

  // ---------------- DOM shell ----------------
  const canvas = h('canvas', { id: 'stage' });
  const renderer = new Renderer(canvas);
  renderer.onImageLoad = () => { if (!playing) drawFrame(); };

  const nameInput = h('input', {
    type: 'text', class: 'name-input', value: project.name || 'Untitled', 'aria-label': 'Project name',
    oninput: (e) => { project.name = e.target.value; scheduleSave(); }
  });
  const topMeta = h('div', { class: 'group' });
  const aiBadgeDot = h('span', { class: 'dot' });
  const aiBadgeText = h('span', { textContent: 'AI' });
  const aiBadge = h('span', { class: 'ai-badge', title: 'Local AI assistant' }, aiBadgeDot, aiBadgeText);
  const undoBtn = h('button', { class: 'icon-btn', title: 'Undo', textContent: '↶', onclick: undo });
  const redoBtn = h('button', { class: 'icon-btn', title: 'Redo', textContent: '↷', onclick: redo });

  const backBtn = h('button', { class: 'icon-btn', title: 'Back to projects', textContent: '‹', onclick: exitEditor });
  const exportBtn = h('button', { class: 'btn primary', textContent: 'Export', onclick: openExportModal });
  const inspToggleBtn = h('button', { class: 'icon-btn insp-toggle', title: 'Edit layer properties', textContent: '✎', onclick: toggleInspector });
  const settingsBtn = h('button', { class: 'icon-btn', title: 'Appearance & glow', textContent: '⚙', onclick: openSettingsModal });

  const topbar = h('header', { class: 'topbar' },
    backBtn, nameInput, topMeta,
    h('span', { class: 'spacer' }),
    inspToggleBtn, aiBadge, undoBtn, redoBtn, settingsBtn, exportBtn
  );

  const stageHint = h('div', { class: 'stage-hint', textContent: 'Click a layer in the timeline or canvas. Drag on the canvas to move it.' });
  const stageWrap = h('div', { class: 'stage-wrap' }, canvas, stageHint);

  const timeLabel = h('span', { class: 'timecode', textContent: '00:00.0 / 00:10' });
  const playBtn = h('button', { class: 'icon-btn', title: 'Play / pause (Space)', textContent: '▶', onclick: togglePlay });
  const loopBtn = h('button', { class: 'icon-btn active', title: 'Loop playback', textContent: '⟲', onclick: () => { loop = !loop; loopBtn.classList.toggle('active', loop); } });
  const transport = h('div', { class: 'transport' },
    h('button', { class: 'icon-btn', title: 'Go to start', textContent: '⏮', onclick: () => { pause(); setTime(0); } }),
    h('button', { class: 'icon-btn', title: 'Step back', textContent: '◀', onclick: stepBack }),
    playBtn,
    h('button', { class: 'icon-btn', title: 'Step forward', textContent: '▶', onclick: stepForward }),
    h('span', { class: 'sep' }), timeLabel,
    h('span', { class: 'sep' }), loopBtn,
    h('span', { class: 'spacer' }),
    h('span', { class: 'pill', textContent: '▣ Click frame to scrub' })
  );

  // timeline
  const rulerPlayhead = h('div', { class: 'tl-playhead' });
  const tlPlayhead = h('div', { class: 'tl-playhead' });
  const rulerInner = h('div', { class: 'tl-ruler-inner' });
  const rulerScroll = h('div', { class: 'tl-ruler-scroll' }, rulerInner);
  const heads = h('div', { class: 'tl-heads' });
  const lanesInner = h('div', { class: 'tl-lanes-inner' });
  const lanes = h('div', { class: 'tl-lanes' }, lanesInner);

  rulerInner.addEventListener('pointerdown', (ev) => beginScrub(ev, rulerInner));
  lanesInner.addEventListener('pointerdown', (ev) => {
    if (ev.target === lanesInner || ev.target.classList.contains('row-lane')) beginScrub(ev, lanesInner);
  });
  lanes.addEventListener('scroll', () => {
    rulerScroll.scrollLeft = lanes.scrollLeft;
    heads.scrollTop = lanes.scrollTop;
  });

  const tlTopbar = h('div', { class: 'tl-topbar' },
    h('span', { class: 'label', textContent: 'Timeline' }),
    h('button', { class: 'btn small ghost', title: 'Zoom out', textContent: '−', onclick: () => zoom(-1) }),
    h('button', { class: 'btn small ghost', title: 'Zoom in', textContent: '+', onclick: () => zoom(1) }),
    h('span', { class: 'spacer', style: { flex: '1' } }),
    h('span', { class: 'muted', style: { fontSize: '11px' }, textContent: 'Click empty lane to move the playhead' })
  );
  const timeline = h('div', { class: 'timeline' },
    tlTopbar,
    h('div', { class: 'tl-ruler-row-wrap', style: { display: 'flex', flex: 'none', borderBottom: '1px solid #17171a' } },
      h('div', { style: { width: '148px', flex: 'none', borderRight: '1px solid var(--line)', background: '#0e0e10' } }),
      rulerScroll
    ),
    h('div', { style: { display: 'flex', flex: '1', minHeight: '0' } }, heads, lanes)
  );

  const stagePane = h('section', { class: 'stage-pane' }, stageWrap, transport, timeline);
  const inspector = h('aside', { class: 'inspector' });

  const TOOLS = [
    { id: 'media', label: 'Media', ico: '🖼' },
    { id: 'audio', label: 'Audio', ico: '🎵' },
    { id: 'effects', label: 'Effects', ico: '✨' },
    { id: 'text', label: 'Text', ico: 'T' },
    { id: 'shapes', label: 'Shapes', ico: '◼' },
    { id: 'library', label: 'Library', ico: '▦' },
    { id: 'ai', label: 'AI', ico: '✦' }
  ];
  const toolButtons = new Map();
  const toolbar = h('nav', { class: 'toolbar' });
  for (const t of TOOLS) {
    const btn = h('button', {
      class: 'tool', title: t.label,
      onclick: () => {
        drawer = drawer === t.id ? null : t.id;
        renderDrawer();
        if (drawer === 'ai') refreshAiBadge();
      }
    }, h('span', { class: 'ico', textContent: t.ico }), h('span', { textContent: t.label }));
    toolButtons.set(t.id, btn);
    toolbar.appendChild(btn);
  }

  const drawerTitle = h('h3');
  const drawerSub = h('span', { class: 'sub' });
  const drawerBody = h('div', { class: 'drawer-body' });
  const drawerEl = h('section', { class: 'drawer hidden' },
    h('header', { class: 'drawer-head' },
      drawerTitle, drawerSub,
      h('span', { class: 'spacer' }),
      h('button', { class: 'icon-btn', title: 'Close panel', textContent: '✕', onclick: () => { drawer = null; renderDrawer(); } })
    ),
    drawerBody
  );

  const editor = h('div', { class: 'editor' },
    topbar,
    h('div', { class: 'workspace' }, stagePane, inspector),
    h('div', { class: 'inspector-backdrop', onclick: closeInspector }),
    toolbar,
    drawerEl
  );
  root.appendChild(editor);

  function toggleInspector() {
    const open = !editor.classList.contains('show-inspector');
    editor.classList.toggle('show-inspector', open);
    inspToggleBtn.classList.toggle('active', open);
    if (open) { drawer = null; renderDrawer(); }
  }

  function closeInspector() {
    editor.classList.remove('show-inspector');
    inspToggleBtn.classList.remove('active');
  }

  // ---------------- playback ----------------
  let rafId = 0;
  let lastTs = 0;

  function togglePlay() { if (playing) pause(); else play(); }

  function play() {
    if (playing || exporting) return;
    if (time >= project.duration - 0.02) time = 0;
    playing = true;
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
    drawFrame();
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(rafId);
    for (const a of audioEls.values()) a.pause();
    for (const v of renderer.videos.values()) { try { v.pause(); } catch {} }
    if (playBtn) playBtn.textContent = '▶';
    if (project) drawFrame();
  }

  function tick(ts) {
    if (!playing) return;
    const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    time += dt;
    if (time >= project.duration) {
      if (loop) { time = 0; for (const a of audioEls.values()) a.pause(); }
      else { time = project.duration; playing = false; for (const a of audioEls.values()) a.pause(); }
    }
    drawFrame();
    if (playing) rafId = requestAnimationFrame(tick);
  }

  function setTime(t) {
    time = clamp(t, 0, project.duration);
    if (!playing) { for (const a of audioEls.values()) a.pause(); drawFrame(); }
  }

  function stepBack() { pause(); setTime(time - 1 / (project.fps || 30)); }
  function stepForward() { pause(); setTime(time + 1 / (project.fps || 30)); }

  function getAudioEl(layer) {
    let a = audioEls.get(layer.id);
    if (!a) {
      a = new Audio(layer.src);
      a.preload = 'auto';
      audioEls.set(layer.id, a);
    }
    return a;
  }

  function syncAudio() {
    for (const layer of project.layers) {
      if (layer.type !== 'audio' || !layer.src) continue;
      const inRange = time >= layer.start && time < layer.start + layer.duration;
      const a = getAudioEl(layer);
      if (playing && inRange) {
        const lt = Math.max(0, (time - layer.start) * (layer.speed || 1));
        a.volume = layer.muted ? 0 : clamp(layer.volume ?? 1, 0, 1);
        a.playbackRate = clamp(layer.speed || 1, 0.25, 4);
        if (a.paused) {
          try { a.currentTime = Math.min(lt, Math.max(0, (a.duration || 100) - 0.05)); } catch {}
          a.play().catch(() => {});
        } else if (Math.abs(a.currentTime - lt) > 0.45) {
          try { a.currentTime = lt; } catch {}
        }
      } else if (!a.paused) a.pause();
    }
  }

  function drawFrame() {
    if (!canvas) return;
    for (const l of project.layers) l._sel = l.id === selectedId;
    renderer.syncVideos(project, time, playing && !exporting);
    renderer.draw(project, time, { showSelection: !exporting, selectedId });
    syncAudio();
    updatePlayheadUI();
    updateTimeUI();
    const sel = getSelected();
    canvas.classList.toggle('draggable', !!(sel && !sel.locked && sel.type !== 'audio'));
    if (playBtn) playBtn.textContent = playing ? '⏸' : '▶';
  }

  function updatePlayheadUI() {
    const x = time * pps;
    tlPlayhead.style.left = x + 'px';
    rulerPlayhead.style.left = x + 'px';
  }

  function updateTimeUI() {
    timeLabel.textContent = `${fmtTime(time, true)} / ${fmtTime(project.duration)}`;
  }

  // ---------------- timeline ----------------
  function zoom(dir) {
    const prev = pps;
    pps = clamp(dir > 0 ? Math.round(pps * 1.25) : Math.round(pps / 1.25), 24, 260);
    if (pps === prev) return;
    renderTimeline();
  }

  function beginScrub(ev, innerEl) {
    if (ev.target.closest('.tl-bar') || ev.target.closest('.tl-head')) return;
    ev.preventDefault();
    pause();
    const rect = innerEl.getBoundingClientRect();
    const apply = (clientX) => setTime((clientX - rect.left) / pps);
    apply(ev.clientX);
    const move = (e) => apply(e.clientX);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function createBar(layer) {
    const typeClass = layer.type === 'shape' ? 'shape' : ['text', 'audio', 'video'].includes(layer.type) ? layer.type : '';
    const bar = h('div', {
      class: `tl-bar ${typeClass}` + (layer.id === selectedId ? ' sel' : ''),
      style: { left: (layer.start * pps) + 'px', width: Math.max(18, layer.duration * pps) + 'px' },
      title: layer.name || layer.type
    });
    const thumb = layer.thumb || layer.src;
    if (thumb && !['audio', 'text', 'shape'].includes(layer.type)) {
      bar.appendChild(h('div', { class: 'thumbstrip', style: { backgroundImage: `url("${thumb}")` } }));
    }
    bar.appendChild(h('span', { class: 'bar-label', textContent: (layer.locked ? '🔒 ' : '') + (layer.name || layer.type) }));
    if ((layer.effects || []).length) bar.appendChild(h('span', { class: 'fx-tag', textContent: 'fx ' + layer.effects.length }));
    const times = new Set();
    for (const prop of Object.keys(layer.keys || {})) {
      for (const k of layer.keys[prop] || []) times.add(k.t);
    }
    for (const kt of times) {
      const rel = kt - layer.start;
      if (rel >= 0 && rel <= layer.duration) bar.appendChild(h('span', { class: 'kf-dot', style: { left: (rel * pps) + 'px' } }));
    }
    bar.appendChild(h('span', { class: 'handle' }));
    bar.addEventListener('pointerdown', (ev) => startBarDrag(ev, layer, bar, ev.target.classList.contains('handle') ? 'resize' : 'move'));
    return bar;
  }

  function startBarDrag(ev, layer, bar, mode) {
    ev.preventDefault();
    ev.stopPropagation();
    selectedId = layer.id;
    if (layer.locked) { toast('Layer is locked. Unlock it to edit.'); refreshAll(); return; }
    const startX = ev.clientX;
    const origStart = layer.start;
    const origDur = layer.duration;
    const before = snapshot();
    let moved = false;
    function move(e) {
      const dx = (e.clientX - startX) / pps;
      if (Math.abs(dx) > 0.02) moved = true;
      if (mode === 'move') {
        layer.start = round2(clamp(origStart + dx, 0, Math.max(0, project.duration - layer.duration)));
        bar.style.left = (layer.start * pps) + 'px';
      } else {
        layer.duration = round2(clamp(origDur + dx, 0.2, project.duration - layer.start));
        bar.style.width = Math.max(18, layer.duration * pps) + 'px';
      }
      if (layer.type === 'audio') for (const a of audioEls.values()) a.pause();
      drawFrame();
    }
    function up() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (moved) {
        pushHistorySilent(before);
        future = [];
        persist();
      }
      refreshAll();
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function renderTimeline() {
    const totalW = Math.max(640, (project.duration + 2) * pps);
    rulerInner.style.width = totalW + 'px';
    lanesInner.style.width = totalW + 'px';

    rulerInner.innerHTML = '';
    const step = pps >= 70 ? 1 : pps >= 36 ? 2 : 5;
    for (let s = 0; s <= project.duration + 0.0001; s += step) {
      rulerInner.appendChild(h('div', { class: 'tl-tick', style: { left: (s * pps) + 'px' }, textContent: fmtTime(s) }));
    }
    rulerInner.appendChild(rulerPlayhead);

    heads.innerHTML = '';
    heads.appendChild(h('div', { style: { height: '24px', borderBottom: '1px solid #17171a' } }));
    lanesInner.innerHTML = '';

    if (!project.layers.length) {
      lanesInner.appendChild(h('div', { class: 'tl-empty', textContent: 'No layers yet. Use the toolbar below: Media, Text, Shapes or Library.' }));
      lanesInner.appendChild(tlPlayhead);
      updatePlayheadUI();
      return;
    }

    for (const layer of project.layers) {
      const head = h('div', { class: 'tl-row' },
        h('div', {
          class: 'tl-head',
          style: { cursor: 'pointer', background: layer.id === selectedId ? '#17181b' : '' },
          onclick: () => { selectedId = layer.id; refreshAll(); }
        },
          h('button', {
            class: 'mini' + (layer.visible === false ? ' off' : ''),
            title: layer.visible === false ? 'Show layer' : 'Hide layer',
            textContent: layer.visible === false ? '○' : '◉',
            onclick: (e) => { e.stopPropagation(); pushHistory(); layer.visible = layer.visible === false; persist(); refreshAll(); }
          }),
          h('button', {
            class: 'mini' + (layer.locked ? '' : ' off'),
            title: layer.locked ? 'Unlock layer' : 'Lock layer',
            textContent: layer.locked ? '🔒' : '🔓',
            onclick: (e) => { e.stopPropagation(); pushHistory(); layer.locked = !layer.locked; persist(); refreshAll(); }
          }),
          h('span', { class: 'tl-num', title: `Layer ${layerIndex(layer.id) + 1} of ${project.layers.length}`, textContent: `#${layerIndex(layer.id) + 1}` }),
          h('span', { class: 'nm', textContent: layer.name || layer.type })
        )
      );
      heads.appendChild(head);

      const row = h('div', { class: 'row-lane' });
      row.appendChild(createBar(layer));
      lanesInner.appendChild(row);
    }
    lanesInner.appendChild(tlPlayhead);
    updatePlayheadUI();
  }

  // ---------------- layer creation ----------------
  function pushLayer(layer, msg) {
    const at = time <= project.duration - 0.3 ? round2(time) : 0;
    layer.start = at;
    layer.duration = round2(clamp(layer.duration || 4, 0.3, project.duration - at));
    if (!Array.isArray(layer.effects)) layer.effects = [];
    if (!layer.keys) layer.keys = {};
    pushHistory();
    project.layers.push(layer);
    selectedId = layer.id;
    persist();
    refreshAll();
    if (msg) toast(msg);
    return layer;
  }

  function addStillRaw(item, dur = 5, msg) {
    return pushLayer(newLayer('media', {
      name: item.title || 'Image', src: item.src, thumb: item.thumb || item.src, fit: 'cover', duration: dur
    }), msg);
  }

  function addOverlayRaw(item, dur = 4, msg) {
    return pushLayer(newLayer('overlay', {
      name: item.title || 'Overlay', src: item.src, thumb: item.thumb || item.src, fit: 'cover', duration: dur
    }), msg);
  }

  function addVideoRaw(item, dur = 4, msg) {
    return pushLayer(newLayer('video', {
      name: item.title || 'Video', src: item.src, thumb: item.thumb || item.src, fit: 'cover', duration: dur, muted: true, volume: 0
    }), msg);
  }

  function addAudioRaw(sound, msg) {
    return pushLayer(newLayer('audio', {
      name: sound.title || 'Audio', src: sound.src, duration: clamp(sound.duration || 4, 0.5, 30), volume: 0.9, muted: false
    }), msg || `Added sound ${sound.title || ''}`);
  }

  function addTextRaw(preset, msg) {
    return pushLayer(newLayer('text', {
      name: `Text • ${preset.label || 'Text'}`,
      text: preset.text || 'Your text',
      fontSize: preset.fontSize || Math.round(project.h * 0.08),
      fontWeight: preset.fontWeight || 700,
      color: preset.color || '#ffffff',
      fontFamily: preset.fontFamily || 'Inter, "Segoe UI", Arial, sans-serif',
      align: preset.align || 'center',
      y: preset.y || 0,
      textAnim: preset.anim || preset.textAnim || 'none',
      textAnimDur: clamp(Number(preset.animDur || preset.textAnimDur) || 0.6, 0.1, 5),
      duration: preset.duration || 4
    }), msg || `Added text layer`);
  }

  function addShapeRaw(kind, msg) {
    return pushLayer(newLayer('shape', {
      name: `Shape • ${kind}`, shape: kind,
      shapeW: kind === 'line' ? 0.4 : 0.32, shapeH: kind === 'line' ? 0.1 : kind === 'star' ? 0.3 : 0.24,
      fill: SHAPE_COLORS[project.layers.length % SHAPE_COLORS.length],
      duration: 4
    }), msg || `Added ${kind} shape`);
  }

  function addEffectCore(kindID, forceProject = false, params = null) {
    const eff = app.data.effects.find((e) => e.id === kindID);
    if (!eff) return null;
    const layer = forceProject ? null : getSelected();
    pushHistory();
    let ok = false, target = 'project';
    if (layer && layer.type !== 'audio') { ok = addEffectTo(layer, kindID, params); target = layer.name || layer.type; }
    else { ok = addEffectTo(project, kindID, params); target = 'whole project'; }
    persist();
    refreshAll();
    return ok ? { eff, target } : null;
  }

  // Small options dialog for effects that can be customized (3-dot button).
  function openEffectCustomizer(effId, ownerHint = null) {
    const eff = app.data.effects.find((e) => e.id === effId);
    if (!eff) return;
    const defs = effectParams(eff);
    if (!defs.length) { toast('This effect has no options'); return; }
    const sel = getSelected();
    const findIn = (o) => (o && o.effects ? o.effects.find((x) => (typeof x === 'string' ? x : x.id) === effId) || null : null);
    let owner = ownerHint || null;
    let entry = findIn(owner);
    if (!owner) {
      const s = sel && sel.type !== 'audio' ? sel : null;
      if (s) { owner = s; entry = findIn(s); }
      else { owner = project; entry = findIn(project); }
    }
    const isExisting = !!entry;
    const vals = getParams(eff, entry && typeof entry === 'object' ? entry.params : null);

    const modal = h('div', { class: 'modal effect-modal' });
    const close = () => back.remove();
    modal.appendChild(h('div', { class: 'insp-title' },
      h('h3', { textContent: `Customize · ${eff.n}` }),
      h('button', { class: 'icon-btn', title: 'Close', textContent: '✕', onclick: close })
    ));
    const ownerName = owner === project ? 'whole project' : (owner.name || owner.type || 'layer');
    modal.appendChild(h('div', { class: 'sub', textContent: isExisting ? `Applied to ${ownerName}` : `Will apply to ${ownerName}` }));
    modal.appendChild(h('div', { class: 'fx-params' },
      defs.map((d) => {
        const valEl = h('span', { class: 'fx-val', textContent: `${round2(vals[d.key])}${d.unit}` });
        const range = h('input', { type: 'range', min: d.min, max: d.max, step: d.step, value: vals[d.key] });
        range.addEventListener('input', () => { vals[d.key] = Number(range.value); valEl.textContent = `${round2(vals[d.key])}${d.unit}`; });
        return h('div', { class: 'fx-param', dataset: { key: d.key } },
          h('div', { class: 'fx-param-head' }, h('span', { textContent: d.label }), valEl),
          range
        );
      })
    ));
    modal.appendChild(h('div', { class: 'modal-foot' },
      h('button', {
        class: 'btn ghost', textContent: 'Reset',
        onclick: () => {
          const fresh = effectDefaults(eff);
          Object.assign(vals, fresh);
          for (const row of modal.querySelectorAll('.fx-param')) {
            const d = defs.find((x) => x.key === row.dataset.key);
            if (!d) continue;
            row.querySelector('input').value = vals[d.key];
            row.querySelector('.fx-val').textContent = `${round2(vals[d.key])}${d.unit}`;
          }
        }
      }),
      h('button', { class: 'btn ghost', textContent: 'Cancel', onclick: close }),
      h('button', {
        class: 'btn primary', textContent: isExisting ? 'Save options' : 'Add effect',
        onclick: () => {
          if (isExisting) {
            pushHistory();
            if (typeof entry === 'string') {
              const i = owner.effects.indexOf(entry);
              if (i >= 0) owner.effects[i] = { id: effId, params: { ...vals } };
            } else { entry.id = effId; entry.params = { ...vals }; }
            persist(); refreshAll(); close(); toast(`Updated ${eff.n}`);
          } else {
            const res = addEffectCore(effId, owner === project, { ...vals });
            close();
            if (res) toast(`Added ${eff.n} → ${res.target}`); else toast('That effect is already applied');
          }
        }
      })
    ));
    const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } }, modal);
    document.body.appendChild(back);
  }

  function applyEffect(kindID) {
    const res = addEffectCore(kindID);
    const eff = app.data.effects.find((e) => e.id === kindID);
    const n = eff ? eff.n : kindID;
    if (res) toast(`Added ${n} → ${res.target}`);
    else toast('That effect is already applied');
  }

  function removeEffect(owner, id) {
    pushHistory();
    owner.effects = (owner.effects || []).filter((x) => (typeof x === 'string' ? x : x.id) !== id);
    persist();
    refreshAll();
  }

  function duplicateLayer() {
    const l = getSelected();
    if (!l) { toast('Select a layer first'); return; }
    pushHistory();
    const copy = JSON.parse(JSON.stringify(l));
    delete copy._sel;
    copy.id = uid('ly');
    copy.name = (l.name || 'Layer') + ' copy';
    copy.start = round2(clamp(l.start + 0.5, 0, Math.max(0, project.duration - 0.3)));
    copy.duration = Math.min(copy.duration, project.duration - copy.start);
    project.layers.push(copy);
    selectedId = copy.id;
    persist();
    refreshAll();
    toast('Duplicated layer');
  }

  function deleteLayer() {
    const l = getSelected();
    if (!l) return;
    if (l.locked) { toast('Layer is locked'); return; }
    pushHistory();
    project.layers = project.layers.filter((x) => x.id !== l.id);
    const a = audioEls.get(l.id);
    if (a) { a.pause(); audioEls.delete(l.id); }
    selectedId = null;
    persist();
    refreshAll();
    toast('Deleted layer');
  }

  function layerIndex(id = selectedId) {
    return project.layers.findIndex((l) => l.id === id);
  }

  // Moves the selected layer in the stacking order. dir = +1 goes in front (drawn on top), -1 goes behind.
  function moveLayer(dir) {
    const layer = getSelected();
    if (!layer) { toast('Select a layer first'); return; }
    const i = layerIndex(layer.id);
    const j = i + dir;
    if (i < 0) return;
    if (j < 0 || j >= project.layers.length) {
      toast(dir > 0 ? 'This layer is already in front' : 'This layer is already at the back');
      return;
    }
    pushHistory();
    const arr = project.layers;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    persist();
    refreshAll();
    toast(dir > 0 ? `Moved ${layer.name || 'layer'} up → layer ${j + 1} of ${arr.length}` : `Moved ${layer.name || 'layer'} down → layer ${j + 1} of ${arr.length}`);
  }

  // ---------------- inspector ----------------
  function hasKeyAt(layer, prop, t) {
    const list = layer.keys && layer.keys[prop];
    return !!(list && list.some((k) => Math.abs(k.t - t) < 0.06));
  }

  function toggleKey(layer, prop, t, btn) {
    if (!layer.keys) layer.keys = {};
    pushHistory();
    const list = layer.keys[prop] || (layer.keys[prop] = []);
    const idx = list.findIndex((k) => Math.abs(k.t - t) < 0.06);
    if (idx >= 0) list.splice(idx, 1);
    else list.push({ t: round2(t), v: Number(layer[prop] ?? 0) });
    if (!list.length) delete layer.keys[prop];
    if (btn) btn.classList.toggle('has', list.some((k) => Math.abs(k.t - t) < 0.06));
    persist();
    renderTimeline();
    drawFrame();
  }

  function propControl(layer, prop, label, { min, max, step, scale = 1, decimals = 0, unit = '' }) {
    const current = Number(layer[prop] ?? 0);
    const num = h('input', {
      type: 'number', step: step * scale, value: +(current * scale).toFixed(decimals || (scale === 1 ? 0 : 0))
    });
    const range = h('input', {
      type: 'range', min: min * scale, max: max * scale, step: step * scale, value: current * scale
    });
    const kf = h('button', {
      class: 'kf-btn' + (hasKeyAt(layer, prop, time) ? ' has' : ''),
      title: 'Add or remove keyframe at ' + fmtTime(time, true), textContent: '◆'
    });
    const apply = (raw) => {
      const v = clamp(Number(raw), min * scale, max * scale) / scale;
      if (!Number.isFinite(v)) return;
      layer[prop] = v;
      num.value = +(v * scale).toFixed(2);
      range.value = v * scale;
      if (!playing) drawFrame();
    };
    num.addEventListener('input', () => apply(num.value));
    range.addEventListener('input', () => apply(range.value));
    trackHistory(num);
    trackHistory(range);
    kf.addEventListener('click', () => toggleKey(layer, prop, time, kf));
    return h('div', { class: 'prop-row' },
      h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '4px' } },
        h('div', { class: 'k', textContent: label + (unit ? ` (${unit})` : '') }), range),
      num, kf
    );
  }

  function effItem(entry, owner) {
    const id = typeof entry === 'string' ? entry : entry.id;
    const def = app.data.effects.find((x) => x.id === id);
    const can = effectParams(def || id).length > 0;
    return h('div', { class: 'eff-item' },
      h('span', { class: 'nm', textContent: def ? def.n : id, title: id }),
      can ? h('button', { class: 'dots', title: 'Customize effect options', textContent: '⋯', onclick: () => openEffectCustomizer(id, owner) }) : null,
      h('button', { class: 'x', title: 'Remove effect', textContent: '✕', onclick: () => removeEffect(owner, id) })
    );
  }

  function fxBlockFor(owner, label) {
    const block = h('div', { class: 'prop-block' });
    block.appendChild(h('div', { class: 'insp-title' },
      h('h3', { textContent: `${label} · ${(owner.effects || []).length}` }),
      h('button', { class: 'btn small', textContent: '+ Add', onclick: () => { drawer = 'effects'; renderDrawer(); } })
    ));
    const list = h('div', { class: 'eff-list' });
    if (!(owner.effects || []).length) block.appendChild(h('div', { class: 'insp-hint', textContent: 'No effects yet. Use + Add. Tap ⋯ on an effect to change its options.' }));
    for (const e of owner.effects || []) list.appendChild(effItem(e, owner));
    block.appendChild(list);
    return block;
  }

  function renderInspector() {
    inspector.innerHTML = '';
    const layer = getSelected();

    if (!layer) {
      inspector.appendChild(h('div', { class: 'insp-title' },
        h('h3', { textContent: 'Project' }),
        h('span', { class: 'type', textContent: 'No layer selected' })
      ));
      const projName = h('input', { type: 'text', value: project.name || '' });
      projName.addEventListener('input', () => { project.name = projName.value; nameInput.value = projName.value; scheduleSave(); });
      trackHistory(projName);

      const durInput = h('input', { type: 'number', min: 1, max: 120, step: 1, value: project.duration });
      durInput.addEventListener('input', () => {
        project.duration = clamp(Number(durInput.value) || 1, 1, 120);
        for (const l of project.layers) {
          l.start = Math.min(l.start, Math.max(0, project.duration - 0.2));
          l.duration = Math.min(l.duration, project.duration - l.start);
        }
        time = clamp(time, 0, project.duration);
        renderTimeline();
        drawFrame();
      });
      durInput.addEventListener('change', () => { persist(); renderTopMeta(); });
      trackHistory(durInput);

      const bgInput = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(project.bg || '') ? project.bg : '#0b0b0b' });
      bgInput.addEventListener('input', () => { project.bg = bgInput.value; if (!playing) drawFrame(); });
      bgInput.addEventListener('change', () => { persist(); });

      const aspectSel = h('select', {},
        ASPECTS.map((a) => h('option', { value: a.id, selected: a.id === (project.aspect || '16:9'), textContent: `${a.id} · ${a.w}×${a.h}` }))
      );
      aspectSel.addEventListener('change', () => {
        const a = ASPECTS.find((x) => x.id === aspectSel.value);
        if (!a) return;
        pushHistory();
        project.w = a.w; project.h = a.h; project.aspect = a.id;
        persist(); refreshAll();
      });

      inspector.appendChild(h('div', { class: 'prop-block' },
        h('label', { class: 'field' }, 'Project name', projName),
        h('div', { class: 'row2' },
          h('label', { class: 'field' }, 'Duration (s)', durInput),
          h('label', { class: 'field' }, 'Background', bgInput)
        ),
        h('label', { class: 'field' }, 'Canvas', aspectSel)
      ));
      inspector.appendChild(fxBlockFor(project, 'Project effects'));
      inspector.appendChild(h('div', { class: 'prop-block' },
        h('div', { class: 'insp-hint', textContent: 'Select a layer in the timeline or on the canvas to edit position, scale, rotation, opacity, keyframes, text and layer effects.' })
      ));
      return;
    }

    const layerPos = layerIndex(layer.id);
    const layerCount = project.layers.length;
    inspector.appendChild(h('div', { class: 'insp-title' },
      h('h3', { textContent: 'Layer' }),
      h('span', { class: 'type', textContent: `${layer.type} · #${layerPos + 1}` })
    ));

    // Layer control: number label and move up / down for every layer type (text, video, image, audio, shape).
    const upBtn = h('button', {
      class: 'btn small ghost', textContent: '⬆ Move up', title: 'Move this layer up (in front of the layers above it)',
      disabled: layerPos >= layerCount - 1, onclick: () => moveLayer(1)
    });
    const downBtn = h('button', {
      class: 'btn small ghost', textContent: '⬇ Move down', title: 'Move this layer down (behind the layers below it)',
      disabled: layerPos <= 0, onclick: () => moveLayer(-1)
    });
    inspector.appendChild(h('div', { class: 'prop-block layer-ctl' },
      h('div', { class: 'layer-ctl-head' },
        h('span', { class: 'layer-num', textContent: `Layer ${layerPos + 1} of ${layerCount}` }),
        h('span', { class: 'muted', style: { fontSize: '11px' }, textContent: layerPos === layerCount - 1 ? 'in front' : layerPos === 0 ? 'at the back' : 'middle' })
      ),
      h('div', { class: 'row2 layer-move' }, upBtn, downBtn),
      h('div', { class: 'insp-hint', textContent: 'Move up puts this layer in front. Move down puts it behind. Works for text, video, images, shapes and audio.' })
    ));

    const nameIn = h('input', { type: 'text', value: layer.name || '' });
    nameIn.addEventListener('input', () => { layer.name = nameIn.value; scheduleSave(); });
    nameIn.addEventListener('change', () => { persist(); renderTimeline(); });
    trackHistory(nameIn);
    inspector.appendChild(h('div', { class: 'prop-block' }, h('label', { class: 'field' }, 'Layer name', nameIn)));

    const transform = h('div', { class: 'prop-block' },
      h('div', { class: 'k', textContent: 'Transform' }),
      propControl(layer, 'x', 'Position X', { min: -100, max: 100, step: 1, scale: 100, unit: '%' }),
      propControl(layer, 'y', 'Position Y', { min: -100, max: 100, step: 1, scale: 100, unit: '%' }),
      propControl(layer, 'scale', 'Scale', { min: 0.05, max: 5, step: 0.01, scale: 100, unit: '%' }),
      propControl(layer, 'rotate', 'Rotate', { min: -360, max: 360, step: 1, scale: 1, unit: '°' }),
      propControl(layer, 'opacity', 'Opacity', { min: 0, max: 1, step: 0.01, scale: 100, unit: '%' })
    );
    inspector.appendChild(transform);

    if (layer.type === 'text') {
      const ta = h('textarea', { rows: 2, value: layer.text || '' });
      ta.addEventListener('input', () => { layer.text = ta.value; if (!playing) drawFrame(); renderTimeline(); scheduleSave(); });
      trackHistory(ta);
      const sizeIn = h('input', { type: 'number', min: 8, max: Math.round(project.h * 0.5), step: 1, value: layer.fontSize || 64 });
      sizeIn.addEventListener('input', () => { layer.fontSize = clamp(Number(sizeIn.value) || 12, 8, project.h); if (!playing) drawFrame(); });
      trackHistory(sizeIn);
      const colorIn = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(layer.color || '') ? layer.color : '#ffffff' });
      colorIn.addEventListener('input', () => { layer.color = colorIn.value; if (!playing) drawFrame(); });
      colorIn.addEventListener('change', () => persist());
      const weightSel = h('select', {}, [400, 600, 700, 800, 900].map((w) => h('option', { value: w, selected: Number(layer.fontWeight) === w, textContent: String(w) })));
      weightSel.addEventListener('change', () => { layer.fontWeight = Number(weightSel.value); pushHistory(); persist(); drawFrame(); });
      const alignSel = h('select', {}, ['center', 'left', 'right'].map((a) => h('option', { value: a, selected: (layer.align || 'center') === a, textContent: a[0].toUpperCase() + a.slice(1) })));
      alignSel.addEventListener('change', () => { layer.align = alignSel.value; pushHistory(); persist(); drawFrame(); });
      const FONTS = [
        { label: 'System', value: 'Inter, "Segoe UI", Arial, sans-serif' },
        { label: 'Space Grotesk', value: '"Space Grotesk", Arial, sans-serif' },
        { label: 'Georgia Serif', value: 'Georgia, "Times New Roman", serif' },
        { label: 'Mono', value: '"Courier New", monospace' }
      ];
      const fontSel = h('select', {}, FONTS.map((f) => h('option', { value: f.value, selected: (layer.fontFamily || FONTS[0].value) === f.value, textContent: f.label })));
      fontSel.addEventListener('change', () => { layer.fontFamily = fontSel.value; pushHistory(); persist(); drawFrame(); });
      const animSel = h('select', {}, TEXT_ANIMS.map((a) => h('option', { value: a.id, selected: (layer.textAnim || 'none') === a.id, textContent: a.label })));
      animSel.addEventListener('change', () => { layer.textAnim = animSel.value; pushHistory(); persist(); drawFrame(); });
      const animDurIn = h('input', { type: 'number', min: 0.1, max: 5, step: 0.1, value: Number(layer.textAnimDur) || 0.6 });
      animDurIn.addEventListener('input', () => { layer.textAnimDur = clamp(Number(animDurIn.value) || 0.6, 0.1, 5); if (!playing) drawFrame(); });
      animDurIn.addEventListener('change', () => persist());
      trackHistory(animDurIn);
      inspector.appendChild(h('div', { class: 'prop-block' },
        h('div', { class: 'k', textContent: 'Text' }),
        h('label', { class: 'field' }, 'Content', ta),
        h('div', { class: 'row3' },
          h('label', { class: 'field' }, 'Size', sizeIn),
          h('label', { class: 'field' }, 'Colour', colorIn)
        ),
        h('div', { class: 'row2' },
          h('label', { class: 'field' }, 'Weight', weightSel),
          h('label', { class: 'field' }, 'Align', alignSel)
        ),
        h('label', { class: 'field' }, 'Font', fontSel),
        h('div', { class: 'row2' },
          h('label', { class: 'field' }, 'Animation', animSel),
          h('label', { class: 'field' }, 'Animation length (s)', animDurIn)
        )
      ));
    } else if (layer.type === 'shape') {
      const shapeSel = h('select', {}, ['rect', 'ellipse', 'triangle', 'line', 'star'].map((s) => h('option', { value: s, selected: (layer.shape || 'rect') === s, textContent: s })));
      shapeSel.addEventListener('change', () => { layer.shape = shapeSel.value; pushHistory(); persist(); drawFrame(); });
      const fillIn = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(layer.fill || '') ? layer.fill : '#d7f84a' });
      fillIn.addEventListener('input', () => { layer.fill = fillIn.value; if (!playing) drawFrame(); });
      fillIn.addEventListener('change', () => persist());
      inspector.appendChild(h('div', { class: 'prop-block' },
        h('div', { class: 'k', textContent: 'Shape' }),
        h('div', { class: 'row2' },
          h('label', { class: 'field' }, 'Kind', shapeSel),
          h('label', { class: 'field' }, 'Fill', fillIn)
        ),
        propControl(layer, 'shapeW', 'Width', { min: 0.02, max: 1.5, step: 0.01, scale: 100, unit: '%' }),
        propControl(layer, 'shapeH', 'Height', { min: 0.02, max: 1.5, step: 0.01, scale: 100, unit: '%' })
      ));
    } else if (layer.type === 'audio' || layer.type === 'video') {
      const muteBtn = h('button', {
        class: 'btn small' + (layer.muted ? ' primary' : ' ghost'),
        textContent: layer.muted ? 'Unmute' : 'Mute',
        onclick: (e) => { pushHistory(); layer.muted = !layer.muted; persist(); e.target.textContent = layer.muted ? 'Unmute' : 'Mute'; e.target.className = 'btn small' + (layer.muted ? ' primary' : ' ghost'); }
      });
      inspector.appendChild(h('div', { class: 'prop-block' },
        h('div', { class: 'k', textContent: 'Audio & speed' }),
        propControl(layer, 'volume', 'Volume', { min: 0, max: 1, step: 0.01, scale: 100, unit: '%' }),
        propControl(layer, 'speed', 'Speed', { min: 0.25, max: 4, step: 0.05, scale: 1, unit: 'x' }),
        h('div', { class: 'row3' }, muteBtn)
      ));
    } else {
      const fitSel = h('select', {}, ['cover', 'contain'].map((f) => h('option', { value: f, selected: (layer.fit || 'cover') === f, textContent: f })));
      fitSel.addEventListener('change', () => { layer.fit = fitSel.value; pushHistory(); persist(); drawFrame(); });
      inspector.appendChild(h('div', { class: 'prop-block' }, h('label', { class: 'field' }, 'Fit to canvas', fitSel)));
    }

    inspector.appendChild(fxBlockFor(layer, 'Layer effects'));

    inspector.appendChild(h('div', { class: 'prop-block' },
      h('div', { class: 'row3' },
        h('button', { class: 'btn small ghost', textContent: 'Duplicate', onclick: duplicateLayer }),
        h('button', { class: 'btn small ghost danger', textContent: 'Delete', onclick: deleteLayer })
      ),
      h('div', { class: 'insp-hint', textContent: '◆ adds a keyframe at the playhead. Keyframes animate the value over time.' })
    ));
  }

  function renderTopMeta() {
    topMeta.innerHTML = '';
    const aspectSel = h('select', {
      class: 'pill', title: 'Canvas shape',
      onchange: (e) => {
        const a = ASPECTS.find((x) => x.id === e.target.value);
        if (!a) return;
        pushHistory();
        project.w = a.w; project.h = a.h; project.aspect = a.id;
        persist(); refreshAll();
      }
    }, ASPECTS.map((a) => h('option', { value: a.id, selected: a.id === (project.aspect || '16:9'), textContent: a.id })));
    topMeta.append(
      aspectSel,
      h('span', { class: 'pill', textContent: `⏱ ${fmtTime(project.duration)}` }),
      h('span', { class: 'pill', textContent: `▤ ${project.layers.length} layers` })
    );
  }

  function refreshAll() {
    renderTimeline();
    renderInspector();
    renderTopMeta();
    updateHistoryButtons();
    drawFrame();
  }

  // ---------------- canvas dragging ----------------
  canvas.addEventListener('pointerdown', (ev) => {
    const layer = getSelected();
    if (!layer || layer.locked || layer.type === 'audio') return;
    ev.preventDefault();
    const before = snapshot();
    const rect = canvas.getBoundingClientRect();
    const startX = ev.clientX, startY = ev.clientY;
    const ox = layer.x ?? 0, oy = layer.y ?? 0;
    let moved = false;
    const move = (e) => {
      const dx = (e.clientX - startX) / Math.max(1, rect.width);
      const dy = (e.clientY - startY) / Math.max(1, rect.height);
      if (Math.abs(dx) + Math.abs(dy) > 0.002) moved = true;
      layer.x = clamp(ox + dx, -2, 2);
      layer.y = clamp(oy + dy, -2, 2);
      if (!playing) drawFrame();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (moved) {
        pushHistorySilent(before);
        future = [];
        persist();
      }
      renderInspector();
      drawFrame();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });

  // ---------------- keyboard ----------------
  function onKeyDown(e) {
    const tag = (e.target && e.target.tagName) || '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepBack(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepForward(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (e.key === 'Delete' && selectedId) { e.preventDefault(); deleteLayer(); }
  }
  window.addEventListener('keydown', onKeyDown);

  // ---------------- drawer panels ----------------
  function renderDrawer() {
    for (const [id, btn] of toolButtons) btn.classList.toggle('active', id === drawer);
    if (!drawer) { drawerEl.classList.add('hidden'); drawerBody.innerHTML = ''; return; }
    drawerEl.classList.remove('hidden');
    drawerBody.innerHTML = '';
    drawerBody.style.overflow = '';
    drawerSub.textContent = '';
    if (drawer === 'media') buildMediaPanel();
    else if (drawer === 'audio') buildAudioPanel();
    else if (drawer === 'effects') buildEffectsPanel();
    else if (drawer === 'text') buildTextPanel();
    else if (drawer === 'shapes') buildShapesPanel();
    else if (drawer === 'library') buildLibraryPanel();
    else if (drawer === 'ai') buildAiPanel();
  }

  function readDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('read failed'));
      r.readAsDataURL(file);
    });
  }

  async function importFiles(fileList) {
    const files = Array.from(fileList || []);
    let count = 0;
    for (const file of files) {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      const isAudio = file.type.startsWith('audio/');
      if (!isImage && !isVideo && !isAudio) continue;
      let src;
      try {
        if (isImage && file.size < 3 * 1024 * 1024) src = await readDataURL(file);
        else src = URL.createObjectURL(file);
      } catch { toast('Could not read ' + file.name); continue; }
      const item = {
        id: uid('up'), title: file.name.replace(/\.[^.]+$/, ''),
        kind: isAudio ? 'audio' : isVideo ? 'video' : 'still',
        type: isAudio ? 'audio' : isVideo ? 'video' : 'image',
        src, thumb: isImage ? src : null
      };
      uploads.unshift(item);
      if (isAudio) addAudioRaw({ title: item.title, src, duration: 5 });
      else if (isVideo) addVideoRaw(item, 4);
      else addStillRaw(item, 5);
      count++;
    }
    if (count) { toast(`Imported ${count} item${count > 1 ? 's' : ''}`); renderDrawer(); }
    else toast('Choose image, video or audio files');
  }

  function fileInput(accept, multiple, onPick) {
    const input = h('input', { type: 'file', accept, multiple: multiple ? true : null, class: 'hidden' });
    input.addEventListener('change', () => onPick(input.files));
    document.body.appendChild(input);
    input.click();
    setTimeout(() => { if (input.parentNode && !input.files.length) input.remove(); }, 60000);
    return input;
  }

  function buildMediaPanel() {
    drawerTitle.textContent = 'Media';
    drawerSub.textContent = 'Import from your computer or pick a bundled still';
    drawerBody.appendChild(h('div', { class: 'note-box' },
      h('b', { textContent: 'Your files stay on this device. ' }),
      'Small images are kept in browser storage. Videos, audio and large images last for this browser tab only.'
    ));
    drawerBody.appendChild(h('div', { class: 'upload-zone' },
      h('button', { class: 'btn primary', textContent: '＋ Import photos, video or audio', onclick: () => fileInput('image/*,video/*,audio/*', true, (files) => importFiles(files)) })
    ));
    const stills = app.data.library.filter((i) => i.kind === 'still');
    const grid = h('div', { class: 'asset-grid' });
    for (const item of stills) {
      grid.appendChild(h('button', { class: 'asset-card', title: 'Add ' + item.title, onclick: () => { addStillRaw(item, 5, `Added ${item.title}`); } },
        h('div', { class: 'im', style: { backgroundImage: `url("${item.src}")` } }),
        h('span', { class: 'cap', textContent: item.title })
      ));
    }
    drawerBody.appendChild(h('div', { class: 'note-box', style: { marginTop: '6px' }, textContent: 'Bundled stills' }));
    drawerBody.appendChild(grid);
    if (uploads.length) {
      drawerBody.appendChild(h('div', { class: 'note-box', style: { marginTop: '12px' }, textContent: 'Imported in this tab' }));
      const g2 = h('div', { class: 'asset-grid' });
      for (const item of uploads) {
        g2.appendChild(h('button', {
          class: 'asset-card', title: 'Add ' + item.title,
          onclick: () => {
            if (item.kind === 'audio') addAudioRaw({ title: item.title, src: item.src, duration: 5 });
            else if (item.kind === 'video') addVideoRaw(item, 4);
            else addStillRaw(item, 5);
          }
        },
          h('div', { class: 'im', style: item.thumb ? { backgroundImage: `url("${item.thumb}")`, backgroundSize: 'cover' } : {} , textContent: item.thumb ? '' : item.kind === 'audio' ? '🎵' : '🎬' }),
          h('span', { class: 'cap', textContent: item.title })
        ));
      }
      drawerBody.appendChild(g2);
    }
  }

  function stopPreview() {
    if (previewAudio) { previewAudio.pause(); previewAudio = null; }
  }

  function previewSound(src) {
    stopPreview();
    previewAudio = new Audio(src);
    previewAudio.play().catch(() => toast('Cannot play this sound'));
  }

  function soundRow(sound) {
    return h('div', { class: 'snd-row' },
      h('button', { class: 'play', title: 'Preview', textContent: '▶', onclick: (e) => { e.stopPropagation(); previewSound(sound.src); } }),
      h('div', { class: 'info' }, h('b', { textContent: sound.title }), h('span', { textContent: `${sound.kind || 'sound'}${sound.duration ? ' · ' + Number(sound.duration).toFixed(2) + 's' : ''}` })),
      h('button', { class: 'btn small primary', textContent: '+ Add', onclick: () => { stopPreview(); addAudioRaw(sound); } })
    );
  }

  function buildAudioPanel() {
    drawerTitle.textContent = 'Audio';
    drawerSub.textContent = 'Original sounds and music loops from the app bundle';
    drawerBody.appendChild(h('div', { class: 'upload-zone' },
      h('button', { class: 'btn ghost', textContent: '＋ Import audio', onclick: () => fileInput('audio/*', true, (files) => importFiles(files)) })
    ));
    const music = app.data.sounds.filter((s) => s.kind === 'music');
    const sfx = app.data.sounds.filter((s) => s.kind !== 'music');
    const addSection = (title, list) => {
      drawerBody.appendChild(h('div', { class: 'note-box', style: { marginTop: '8px' }, textContent: title }));
      const rows = h('div', { class: 'list-rows' });
      for (const s of list) rows.appendChild(soundRow(s));
      drawerBody.appendChild(rows);
    };
    if (music.length) addSection('Music loops', music);
    if (sfx.length) addSection('Sound effects', sfx);
  }

  function buildEffectsPanel() {
    drawerTitle.textContent = 'Effects';
    drawerSub.textContent = `${app.data.effects.length} effects · applies to the selected layer, or to the whole project when no layer is selected`;
    const sel = getSelected();
    const target = h('div', { class: 'note-box' }, h('b', { textContent: 'Apply to: ' }), sel && sel.type !== 'audio' ? `layer "${sel.name}"` : 'whole project (no layer selected)');

    const search = h('input', { type: 'search', class: 'search', placeholder: `Search ${app.data.effects.length} effects…`, value: fxQuery });
    const chips = h('div', { class: 'chips-row' });
    const grid = h('div', { class: 'fx-grid' });
    const foot = h('div', { style: { textAlign: 'center', marginTop: '10px' } });

    function fill() {
      grid.innerHTML = '';
      const q = fxQuery.trim().toLowerCase();
      const list = app.data.effects.filter((e) => {
        if (fxCat !== 'all' && e.cat !== fxCat) return false;
        if (!q) return true;
        return `${e.n} ${e.id} ${e.cat} ${e.pack || ''}`.toLowerCase().includes(q);
      });
      const shown = list.slice(0, fxLimit);
      shown.forEach((eff, idx) => {
        // Preview tile drawn by the effects engine (shows "67" branding, and shows what the effect does).
        const img = h('canvas', { class: 'fx-thumb', width: 240, height: 150, 'aria-hidden': 'true' });
        drawEffectPreview(img, eff.id);
        const canCustomize = effectParams(eff).length > 0;
        grid.appendChild(h('div', {
          class: 'fx-card', role: 'button', tabindex: '0',
          title: `${eff.n} (${eff.id})${eff.pack ? ' · ' + eff.pack : ''}`,
          onclick: () => applyEffect(eff.id),
          onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); applyEffect(eff.id); } }
        },
          h('div', { class: 'im', style: { overflow: 'hidden' } }, img),
          eff.anim ? h('span', { class: 'live', textContent: 'LIVE' }) : null,
          eff.pack ? h('span', { class: 'pack', textContent: eff.pack }) : null,
          h('span', { class: 'cat', textContent: eff.cat }),
          canCustomize ? h('button', {
            class: 'fx-dots', title: `Customize ${eff.n}`, 'aria-label': `Customize ${eff.n}`, textContent: '⋯',
            onclick: (e) => { e.stopPropagation(); openEffectCustomizer(eff.id); }
          }) : null,
          h('span', { class: 'cap', textContent: eff.n })
        ));
      });
      if (!list.length) grid.appendChild(h('div', { class: 'empty-state', style: { gridColumn: '1 / -1', padding: '20px' }, textContent: 'No effects match your search.' }));
      foot.innerHTML = '';
      if (list.length > shown.length) {
        foot.appendChild(h('button', { class: 'btn ghost small', textContent: `Show more (${list.length - shown.length} left)`, onclick: () => { fxLimit += 160; fill(); } }));
      } else if (list.length) {
        foot.appendChild(h('span', { class: 'muted', style: { fontSize: '11px' }, textContent: `Showing all ${list.length} effects` }));
      }
    }

    for (const c of CATEGORIES) {
      chips.appendChild(h('button', {
        class: 'chip' + (fxCat === c.id ? ' active' : ''),
        textContent: c.id === 'all' ? `All (${app.data.effects.length})` : c.label,
        onclick: (e) => {
          fxCat = c.id; fxLimit = 120;
          for (const el of chips.children) el.classList.remove('active');
          e.target.classList.add('active');
          fill();
        }
      }));
    }
    search.addEventListener('input', () => { fxQuery = search.value; fxLimit = 120; fill(); });

    drawerBody.appendChild(target);
    drawerBody.appendChild(h('div', { class: 'drawer-tools' }, search));
    drawerBody.appendChild(chips);
    drawerBody.appendChild(h('div', { style: { height: '10px' } }));
    drawerBody.appendChild(grid);
    drawerBody.appendChild(foot);
    fill();
  }

  function buildTextPanel() {
    drawerTitle.textContent = 'Text';
    drawerSub.textContent = 'Style presets, text animations and plain text layers';
    const presets = [
      { label: 'Title', text: 'YOUR TITLE', fontSize: Math.round(project.h * 0.11), fontWeight: 900, y: 0, anim: 'fadeIn', animDur: 0.7 },
      { label: 'Heading', text: 'A new chapter', fontSize: Math.round(project.h * 0.075), fontWeight: 800, y: 0, anim: 'slideUp', animDur: 0.8 },
      { label: 'Subtitle', text: 'A short supporting line', fontSize: Math.round(project.h * 0.045), fontWeight: 600, y: 0.14, color: '#e4e4ea', anim: 'fadeIn', animDur: 0.6 },
      { label: 'Caption', text: 'Add your caption here', fontSize: Math.round(project.h * 0.04), fontWeight: 600, y: 0.32, color: '#ffffff', anim: 'popIn', animDur: 0.5 },
      { label: 'Lower third', text: 'Name · Role', fontSize: Math.round(project.h * 0.045), fontWeight: 700, y: 0.28, align: 'left', anim: 'slideRight', animDur: 0.7 }
    ];
    const quick = h('div', { class: 'anim-grid' });
    for (const p of presets) {
      quick.appendChild(h('button', { class: 'anim-chip', title: `Add ${p.label} text`, textContent: `＋ ${p.label}`, onclick: () => addTextRaw(p, `Added text ${p.label}`) }));
    }
    drawerBody.appendChild(h('div', { class: 'setting-label', textContent: 'Quick text layers' }));
    drawerBody.appendChild(quick);

    drawerBody.appendChild(h('div', { class: 'setting-label', style: { marginTop: '14px' }, textContent: 'Text preset library (style + animation)' }));
    const grid = h('div', { class: 'text-preset-grid' });
    for (const p of TEXT_PRESETS) {
      const fam = FONT_VALUES[p.font] || FONT_VALUES.system;
      grid.appendChild(h('button', {
        class: 'text-preset', title: `Add ${p.label}`,
        onclick: () => addTextRaw({
          label: p.label, text: p.text, fontSize: Math.round(project.h * p.size), fontWeight: p.weight, color: p.color,
          fontFamily: fam, align: p.align || 'center', y: p.y || 0, anim: p.anim, animDur: p.animDur
        }, `Added ${p.label} preset`)
      },
        h('span', { class: 'tp-sample', style: { fontFamily: fam, fontWeight: String(p.weight), color: p.color }, textContent: p.text }),
        h('b', { textContent: p.label }),
        h('span', { class: 'tp-anim', textContent: '✦ ' + ((TEXT_ANIMS.find((a) => a.id === p.anim) || { label: 'None' }).label) })
      ));
    }
    drawerBody.appendChild(grid);

    drawerBody.appendChild(h('div', { class: 'setting-label', style: { marginTop: '14px' }, textContent: 'Text animations (adds a text layer)' }));
    const animRow = h('div', { class: 'anim-grid' });
    for (const a of TEXT_ANIMS) {
      if (a.id === 'none') continue;
      animRow.appendChild(h('button', {
        class: 'anim-chip', textContent: a.label,
        onclick: () => addTextRaw({ label: a.label, text: 'Your text', fontSize: Math.round(project.h * 0.085), fontWeight: 800, color: '#ffffff', anim: a.id, animDur: 0.7 }, `Added text with ${a.label}`)
      }));
    }
    drawerBody.appendChild(animRow);
    drawerBody.appendChild(h('div', { class: 'note-box', style: { marginTop: '10px' }, textContent: 'Select a text layer and use the inspector to change its words, colour, size, font, animation and animation length. Typewriter and Wipe use the animation length.' }));
  }

  function buildShapesPanel() {
    drawerTitle.textContent = 'Shapes';
    drawerSub.textContent = 'Add a shape layer. Change size, colour and rotation in the inspector.';
    const kinds = [
      { k: 'rect', label: 'Rectangle', ico: '▭' },
      { k: 'ellipse', label: 'Ellipse', ico: '⬭' },
      { k: 'triangle', label: 'Triangle', ico: '△' },
      { k: 'line', label: 'Line', ico: '╱' },
      { k: 'star', label: 'Star', ico: '★' }
    ];
    const grid = h('div', { class: 'asset-grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))' } });
    for (const s of kinds) {
      grid.appendChild(h('button', { class: 'asset-card', onclick: () => addShapeRaw(s.k) },
        h('div', { class: 'im', style: { fontSize: '28px', color: '#d7f84a' }, textContent: s.ico }),
        h('span', { class: 'cap', textContent: s.label })
      ));
    }
    drawerBody.appendChild(grid);
  }

  function buildLibraryPanel() {
    drawerTitle.textContent = 'Library';
    drawerSub.textContent = 'Original asset packs bundled with 67 Motion';
    const tabs = [
      { id: 'overlay', label: 'Overlays' },
      { id: 'video', label: 'Overlay video' },
      { id: 'still', label: 'Stills' },
      { id: 'sounds', label: 'Sounds' },
      { id: 'models', label: '3D Models' }
    ];
    const tabRow = h('div', { class: 'chips-row' });
    const search = h('input', { type: 'search', class: 'search', placeholder: 'Search the library…', value: libQuery });
    const grid = h('div', { class: 'asset-grid' });
    const foot = h('div', { style: { textAlign: 'center', marginTop: '10px' } });
    const rowsWrap = h('div', {});

    function matches(item, q) {
      if (!q) return true;
      return `${item.title || ''} ${item.detail || '' || ''} ${(item.tags || []).join(' ')} ${item.id || ''}`.toLowerCase().includes(q);
    }

    function fill() {
      grid.innerHTML = ''; rowsWrap.innerHTML = ''; foot.innerHTML = '';
      const q = libQuery.trim().toLowerCase();
      if (libTab === 'sounds') {
        const list = app.data.sounds.filter((s) => matches(s, q));
        const rows = h('div', { class: 'list-rows' });
        for (const s of list) rows.appendChild(soundRow(s));
        rowsWrap.appendChild(list.length ? rows : h('div', { class: 'empty-state', textContent: 'No sounds match.' }));
        return;
      }
      if (libTab === 'models') {
        const list = app.data.models.filter((m) => matches(m, q));
        for (const m of list) {
          grid.appendChild(h('div', { class: 'asset-card' },
            h('div', { class: 'im', style: m.thumb ? { backgroundImage: `url("${m.thumb}")`, backgroundSize: 'cover' } : {}, textContent: m.thumb ? '' : '🧊' }),
            h('span', { class: 'cap', textContent: m.title }),
            m.src ? h('a', { class: 'btn small ghost', style: { margin: '0 7px 7px', textDecoration: 'none', display: 'flex' }, href: m.src, download: '', textContent: 'Download USDZ' }) : h('span', { class: 'muted', style: { display: 'block', padding: '0 7px 7px', fontSize: '10px' }, textContent: 'Preview still' })
          ));
        }
        if (!list.length) grid.appendChild(h('div', { class: 'empty-state', style: { gridColumn: '1 / -1' }, textContent: 'No models match.' }));
        return;
      }
      const kind = libTab;
      const list = app.data.library.filter((i) => i.kind === kind && matches(i, q));
      const shown = list.slice(0, libLimit);
      for (const item of shown) {
        const isVideo = item.type === 'video';
        const thumb = item.thumb || (isVideo ? null : item.src);
        grid.appendChild(h('button', {
          class: 'asset-card', title: 'Add ' + item.title,
          onclick: () => {
            if (kind === 'overlay') addOverlayRaw(item, 4, `Added overlay ${item.title}`);
            else if (kind === 'video') addVideoRaw(item, 4, `Added video ${item.title}`);
            else addStillRaw(item, 5, `Added ${item.title}`);
          }
        },
          h('div', { class: 'im', style: thumb ? { backgroundImage: `url("${thumb}")`, backgroundSize: 'contain' } : { fontSize: '26px', color: '#9a9aa8' }, textContent: thumb ? '' : isVideo ? '🎬' : '🖼' }),
          h('span', { class: 'kind', textContent: isVideo ? 'MP4' : item.kind === 'overlay' ? 'PNG' : 'JPG' }),
          h('span', { class: 'cap', textContent: item.title })
        ));
      }
      if (!list.length) grid.appendChild(h('div', { class: 'empty-state', style: { gridColumn: '1 / -1' }, textContent: 'Nothing matches your search.' }));
      if (list.length > shown.length) {
        foot.appendChild(h('button', { class: 'btn ghost small', textContent: `Show more (${list.length - shown.length} left)`, onclick: () => { libLimit += 120; fill(); } }));
      } else if (list.length) {
        foot.appendChild(h('span', { class: 'muted', style: { fontSize: '11px' }, textContent: `Showing all ${list.length} items` }));
      }
    }

    for (const t of tabs) {
      tabRow.appendChild(h('button', {
        class: 'chip' + (libTab === t.id ? ' active' : ''), textContent: t.label,
        onclick: () => {
          libTab = t.id; libLimit = 80;
          for (const el of tabRow.children) el.classList.remove('active');
          tabRow.children[tabs.indexOf(t)].classList.add('active');
          fill();
        }
      }));
    }
    search.addEventListener('input', () => { libQuery = search.value; libLimit = 80; fill(); });

    drawerBody.appendChild(tabRow);
    drawerBody.appendChild(h('div', { style: { height: '10px' } }));
    drawerBody.appendChild(h('div', { class: 'drawer-tools' }, search));
    drawerBody.appendChild(rowsWrap);
    drawerBody.appendChild(grid);
    drawerBody.appendChild(foot);
    fill();
  }

  // ---------------- AI assistant ----------------
  function aiContext() {
    const sel = getSelected();
    return {
      project: {
        name: project.name, aspect: project.aspect || `${project.w}x${project.h}`, duration: project.duration,
        background: project.bg, effects: (project.effects || []).map((e) => (typeof e === 'string' ? e : e.id))
      },
      selectedLayerId: sel ? sel.id : null,
      playhead: round2(time),
      layers: project.layers.map((l) => ({
        id: l.id, type: l.type, name: l.name, start: round2(l.start), duration: round2(l.duration),
        effects: (l.effects || []).map((e) => (typeof e === 'string' ? e : e.id)),
        opacity: l.opacity, rotate: l.rotate, scale: l.scale, x: l.x, y: l.y,
        muted: !!l.muted, text: l.type === 'text' ? String(l.text || '').slice(0, 80) : undefined
      }))
    };
  }

  function resolveEffect(query) {
    const q = String(query || '').toLowerCase().trim();
    if (!q) return null;
    const list = app.data.effects;
    return list.find((e) => e.id.toLowerCase() === q)
      || list.find((e) => e.id.toLowerCase().includes(q))
      || list.find((e) => e.n.toLowerCase() === q)
      || list.find((e) => e.n.toLowerCase().includes(q))
      || null;
  }

  function executeCommands(commands) {
    const applied = [];
    if (!Array.isArray(commands) || !commands.length) return applied;
    for (const cmd of commands) {
      if (!cmd || typeof cmd.type !== 'string') continue;
      const sel = getSelected();
      switch (cmd.type) {
        case 'add_effect': {
          const eff = resolveEffect(cmd.kindID || cmd.effect || cmd.name);
          if (!eff) { applied.push(`? unknown effect ${cmd.kindID || cmd.name || ''}`); break; }
          const tgt = String(cmd.target || '').trim().toLowerCase();
          const wantAll = tgt === 'all' || (tgt.includes('all') && tgt.includes('selected') && !sel);
          const params = cmd.params && typeof cmd.params === 'object' ? cmd.params : null;
          const res = addEffectCore(eff.id, wantAll, params);
          applied.push(res ? `+ ${eff.n} → ${res.target}` : `= ${eff.n} already applied`);
          break;
        }
        case 'preset': {
          const map = {
            cinematic: ['color.cinematic'], warmer: ['color.temperature'], warm: ['color.temperature'],
            cooler: ['cool'], cool: ['cool'], vintage: ['color.vintage'], noir: ['color.noir'],
            'black and white': ['color.mono'], dreamy: ['blur.dreamy'], glow: ['light.glow'],
            grain: ['stylize.grain'], blur: ['blur.gaussian'], fade: ['anim.fadeIn'], fadein: ['anim.fadeIn'], fadeout: ['anim.fadeOut']
          };
          const rawName = String(cmd.name || '').toLowerCase();
          const parts = rawName.split(/[|,/\n+]+/).map((s) => s.trim()).filter(Boolean);
          const keys = [];
          for (const part of parts) {
            if (map[part]) keys.push(...map[part]);
            else { const found = resolveEffect(part); if (found) keys.push(found.id); }
          }
          if (!keys.length) { applied.push(`? unknown preset ${cmd.name}`); break; }
          for (const k of keys) {
            const eff = resolveEffect(k);
            if (!eff) { applied.push(`? unknown preset ${k}`); continue; }
            const res = addEffectCore(eff.id, false);
            applied.push(res ? `+ ${eff.n} → ${res.target}` : `= ${eff.n} already applied`);
          }
          break;
        }
        case 'set_property': {
          const target = sel || project.layers.find((l) => l.type === 'video') || project.layers[0];
          if (!target) { applied.push('! add a layer first'); break; }
          const raw = Number(cmd.value);
          if (!Number.isFinite(raw) || !['opacity', 'rotate', 'scale', 'x', 'y'].includes(cmd.prop)) { applied.push('? bad property'); break; }
          pushHistory();
          if (cmd.prop === 'x' || cmd.prop === 'y') target[cmd.prop] = clamp(raw / 100, -2, 2);
          else if (cmd.prop === 'opacity') target.opacity = clamp(raw > 1 ? raw / 100 : raw, 0, 1);
          else if (cmd.prop === 'scale') target.scale = clamp(raw > 10 ? raw / 100 : raw, 0.05, 5);
          else target.rotate = clamp(raw, -360, 360);
          applied.push(`${cmd.prop} → ${cmd.prop === 'x' || cmd.prop === 'y' ? Math.round(target[cmd.prop] * 100) + '%' : target[cmd.prop]} (${target.name})`);
          persist(); refreshAll();
          break;
        }
        case 'rotate': {
          const target = sel || project.layers.find((l) => l.type === 'video') || project.layers[0];
          if (!target) { applied.push('! add a layer first'); break; }
          pushHistory();
          target.rotate = (((Number(target.rotate) || 0) + (Number(cmd.degrees) || 90)) % 360 + 360) % 360;
          applied.push(`rotate → ${target.rotate}° (${target.name})`);
          persist(); refreshAll();
          break;
        }
        case 'opacity': {
          const target = sel || project.layers.find((l) => l.type === 'video') || project.layers[0];
          if (!target) { applied.push('! add a layer first'); break; }
          pushHistory();
          target.opacity = clamp(Number(cmd.value) / 100, 0, 1);
          applied.push(`opacity → ${Math.round(target.opacity * 100)}% (${target.name})`);
          persist(); refreshAll();
          break;
        }
        case 'mute':
        case 'unmute': {
          const layer = sel || project.layers.find((l) => l.type === 'audio') || project.layers.find((l) => l.type === 'video');
          if (!layer) { applied.push('! no audio layer'); break; }
          pushHistory();
          layer.muted = cmd.type === 'mute';
          applied.push(`${cmd.type} → ${layer.name}`);
          persist(); refreshAll();
          break;
        }
        case 'speed': {
          if (!sel) { applied.push('! select a layer first'); break; }
          pushHistory();
          sel.speed = clamp(Number(cmd.value) || 1, 0.1, 4);
          applied.push(`speed → ${sel.speed}x`);
          persist(); refreshAll();
          break;
        }
        case 'add_text': {
          const text = String(cmd.text || 'New text').slice(0, 140);
          const anim = TEXT_ANIMS.some((a) => a.id === cmd.anim) ? cmd.anim : 'none';
          addTextRaw({ label: 'AI', text, fontSize: Math.round(project.h * 0.075), fontWeight: 800, y: 0, anim, animDur: 0.7 });
          applied.push(`text → "${text}"`);
          break;
        }
        case 'add_overlay': {
          const q = String(cmd.search || '').toLowerCase();
          const items = app.data.library.filter((i) => i.kind === 'overlay' && `${i.title} ${i.detail} ${(i.tags || []).join(' ')}`.toLowerCase().includes(q));
          if (!items.length) { applied.push(`? no overlay matches "${cmd.search}"`); break; }
          addOverlayRaw(items[0], 4, null);
          applied.push(`overlay → ${items[0].title}`);
          break;
        }
        case 'add_sound': {
          const q = String(cmd.search || '').toLowerCase();
          const snd = app.data.sounds.find((s) => `${s.title} ${(s.tags || []).join(' ')} ${s.id}`.toLowerCase().includes(q));
          if (!snd) { applied.push(`? no sound matches "${cmd.search}"`); break; }
          addAudioRaw(snd, null);
          applied.push(`sound → ${snd.title}`);
          break;
        }
        case 'duplicate': if (sel) { duplicateLayer(); applied.push('duplicated layer'); } else applied.push('! select a layer first'); break;
        case 'undo': if (history.length) { undo(); applied.push('undo'); } else applied.push('! nothing to undo'); break;
        case 'redo': if (future.length) { redo(); applied.push('redo'); } else applied.push('! nothing to redo'); break;
        case 'set_duration': {
          const v = clamp(Number(cmd.value) || project.duration, 1, 120);
          pushHistory();
          project.duration = v;
          for (const l of project.layers) {
            l.start = Math.min(l.start, Math.max(0, project.duration - 0.2));
            l.duration = Math.min(l.duration, project.duration - l.start);
          }
          time = clamp(time, 0, project.duration);
          applied.push(`duration → ${v}s`);
          persist(); refreshAll();
          break;
        }
        default: applied.push(`? unknown command ${cmd.type}`);
      }
    }
    persist();
    refreshAll();
    return applied;
  }

  function buildAiPanel() {
    drawerTitle.textContent = 'AI Assistant';
    drawerSub.textContent = 'Local model · no key · no login';
    const healthEl = h('div', { class: 'ai-status' }, h('span', { class: 'dot off' }), h('span', { textContent: 'Checking local model…' }));
    const modelSel = h('select', { class: 'pill', style: { display: 'none', width: '100%', maxHeight: '36px', minHeight: '34px' }, title: 'Local model' });
    modelSel.addEventListener('change', () => {
      aiModel = modelSel.value;
      try { localStorage.setItem('soulmotion.aiModel', aiModel); } catch {}
    });
    const chat = h('div', { class: 'ai-chat' });
    const input = h('input', { type: 'text', placeholder: 'Describe an edit… e.g. "make it cinematic and add a fade in"', disabled: aiBusy });
    const sendBtn = h('button', { class: 'btn primary', type: 'submit', textContent: 'Send', disabled: aiBusy });
    const sugg = h('div', { class: 'ai-sugg' });

    function renderChat() {
      chat.innerHTML = '';
      if (!aiMessages.length) {
        chat.appendChild(h('div', { class: 'ai-msg bot' },
          'Ask me to edit the timeline. I send your project state to the Qwen3-4B-Instruct-2507-Abliterated model on your computer and run the commands it returns. No account, no session, no cloud key.',
          h('span', { class: 'src', textContent: 'Ready' })
        ));
      }
      for (const m of aiMessages) {
        const bubble = h('div', { class: 'ai-msg ' + m.role });
        bubble.appendChild(document.createTextNode(m.content));
        if (m.role === 'assistant') {
          if (m.applied && m.applied.length) bubble.appendChild(h('div', { class: 'applied', textContent: m.applied.join('\n') }));
          const src = m.offline ? 'Offline planner' : 'Local model' + (m.model ? ' · ' + m.model : '');
          bubble.appendChild(h('span', { class: 'src', textContent: src + (m.note ? ' · ' + m.note : '') }));
          if (m.offline) bubble.classList.add('offline');
        }
        chat.appendChild(bubble);
      }
      chat.scrollTop = chat.scrollHeight;
    }

    async function send(promptText) {
      const prompt = String(promptText || input.value || '').trim();
      if (!prompt || aiBusy) return;
      input.value = '';
      aiBusy = true;
      input.disabled = true;
      sendBtn.disabled = true;
      aiMessages.push({ role: 'user', content: prompt });
      renderChat();
      const historyPayload = aiMessages.slice(0, -1)
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));
      try {
        const res = await fetch(apiUrl('/api/assistant'), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, context: aiContext(), history: historyPayload, model: aiModel || undefined })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const plan = await res.json();
        const applied = executeCommands(plan.commands || []);
        aiMessages.push({
          role: 'assistant',
          content: plan.reply || 'Done.',
          source: plan.source || 'model',
          model: plan.model || '',
          offline: plan.source !== 'model' || !!plan.error,
          note: plan.error || '',
          applied
        });
      } catch (err) {
        aiMessages.push({ role: 'assistant', content: 'Could not reach the local server. Keep `npm start` running and try again.', source: 'offline', offline: true, applied: [] });
      }
      aiBusy = false;
      input.disabled = false;
      sendBtn.disabled = false;
      renderChat();
      input.focus();
    }

    for (const s of ['Make it cinematic', 'Warmer tone', 'Add glow', 'Fade in', 'Rotate 90', 'Half speed', 'Add sparkle overlay', 'Add whoosh sound', 'Black and white', 'Duplicate layer']) {
      sugg.appendChild(h('button', { class: 'chip', textContent: s, onclick: () => send(s) }));
    }

    const form = h('form', { class: 'ai-form', onsubmit: (e) => { e.preventDefault(); send(input.value); } }, input, sendBtn);
    drawerBody.style.overflow = 'hidden';
    const wrap = h('div', { class: 'ai-panel', style: { flex: '1', minHeight: '0' } }, healthEl, modelSel, chat, sugg, form);
    drawerBody.appendChild(wrap);
    renderChat();

    loadHealth().then((r) => {
      app.health = r;
      const llm = r && r.llm;
      const dot = healthEl.children[0];
      const txt = healthEl.children[1];
      if (llm && llm.reachable) {
        const list = Array.isArray(llm.models) && llm.models.length ? llm.models : [llm.model];
        if (!aiModel || !list.includes(aiModel)) aiModel = llm.model || list[0];
        modelSel.innerHTML = '';
        for (const id of list) modelSel.appendChild(h('option', { value: id, selected: id === aiModel, textContent: id }));
        modelSel.style.display = '';
        dot.className = 'dot on';
        txt.textContent = `${llm.provider || 'local'} · ${llm.baseUrl} · choose model below`;
      } else {
        dot.className = 'dot off';
        txt.textContent = 'Local model server is offline. Start Ollama or llama.cpp — see README. Simple commands still work offline.';
      }
      updateAiBadge();
    });
    setTimeout(() => { try { input.focus(); } catch {} }, 0);
  }

  function updateAiBadge() {
    const llm = app.health && app.health.llm;
    if (llm && llm.reachable) { aiBadgeDot.className = 'dot on'; aiBadgeText.textContent = 'AI ready'; }
    else { aiBadgeDot.className = 'dot off'; aiBadgeText.textContent = 'AI offline'; }
    aiBadge.title = llm ? `${llm.model || 'local model'} @ ${llm.baseUrl || ''} (${llm.provider || 'local'})` : 'Local AI model';
  }

  async function refreshAiBadge() {
    try {
      const r = await loadHealth();
      app.health = r;
      updateAiBadge();
    } catch {}
  }

  // ---------------- export ----------------
  function recordWebM(onProgress) {
    return new Promise((resolve, reject) => {
      (async () => {
        const savedTime = time;
        playing = false;
        cancelAnimationFrame(rafId);
        for (const a of audioEls.values()) a.pause();
        try {
          if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) throw new Error('MediaRecorder is not supported in this browser');
          const fps = clamp(project.fps || 30, 15, 60);
          const stream = canvas.captureStream(fps);
          const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9'
            : MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8' : 'video/webm';
          const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 });
          const chunks = [];
          rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
          const stopped = new Promise((res) => { rec.onstop = res; });
          exporting = true;
          rec.start(120);
          const dur = project.duration;
          const t0 = performance.now();
          await new Promise((res) => {
            function frame(now) {
              const t = Math.min(dur, (now - t0) / 1000);
              for (const l of project.layers) l._sel = false;
              renderer.syncVideos(project, t, true);
              renderer.draw(project, t, { showSelection: false });
              if (onProgress) onProgress(t / dur);
              if (t >= dur) res(); else requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
          });
          rec.stop();
          await stopped;
          exporting = false;
          for (const v of renderer.videos.values()) { try { v.pause(); } catch {} }
          time = savedTime;
          drawFrame();
          resolve(new Blob(chunks, { type: 'video/webm' }));
        } catch (err) {
          exporting = false;
          drawFrame();
          reject(err);
        }
      })();
    });
  }

  function openExportModal() {
    pause();
    const status = h('div', { class: 'sub', textContent: 'Exports are created in your browser. Nothing is uploaded.' });
    const bar = h('i');
    const progress = h('div', { class: 'progress hidden' }, bar);

    async function runWebM() {
      if (exporting) return;
      progress.classList.remove('hidden');
      bar.style.width = '0%';
      status.textContent = 'Rendering video in real time… keep this tab open.';
      try {
        const blob = await recordWebM((f) => { bar.style.width = `${Math.round(f * 100)}%`; });
        downloadBlob(blob, `${safeName(project.name)}.webm`);
        status.textContent = 'Saved WebM video (video only — audio layers are not mixed in this web build).';
      } catch (err) {
        status.textContent = 'Export failed: ' + String(err.message || err);
      }
    }

    function savePng() {
      exporting = true;
      renderer.draw(project, time, { showSelection: false });
      exporting = false;
      canvas.toBlob((blob) => {
        if (blob) { downloadBlob(blob, `${safeName(project.name)}-frame.png`); status.textContent = 'Saved PNG frame at ' + fmtTime(time, true); }
        drawFrame();
      }, 'image/png');
    }

    function saveProject() {
      downloadBlob(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), `${safeName(project.name)}.soulproject.json`);
      status.textContent = 'Saved project file. Import it from the home page later.';
    }

    const modal = h('div', { class: 'modal' },
      h('h2', { textContent: 'Export project' }),
      status,
      h('div', { style: { height: '12px' } }),
      h('div', { class: 'export-options' },
        h('button', { class: 'export-opt', onclick: runWebM },
          h('span', { class: 'ico', textContent: '🎞' }),
          h('div', {}, h('b', { textContent: 'WebM video' }), h('span', { textContent: `${project.w}×${project.h} · ${fmtTime(project.duration)} · real-time canvas capture` }))),
        h('button', { class: 'export-opt', onclick: savePng },
          h('span', { class: 'ico', textContent: '🖼' }),
          h('div', {}, h('b', { textContent: 'PNG frame' }), h('span', { textContent: `Current playhead frame at ${fmtTime(time, true)}` }))),
        h('button', { class: 'export-opt', onclick: saveProject },
          h('span', { class: 'ico', textContent: '🗂' }),
          h('div', {}, h('b', { textContent: 'Project file (.json)' }), h('span', { textContent: 'Editable backup with layers, effects and keyframes' })))
      ),
      progress,
      h('div', { class: 'modal-foot' },
        h('button', { class: 'btn ghost', textContent: 'Done', onclick: () => { if (!exporting) { back.remove(); drawFrame(); } } })
      )
    );
    const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back && !exporting) { back.remove(); drawFrame(); } } }, modal);
    document.body.appendChild(back);
  }

  // ---------------- exit / cleanup ----------------
  function saveThumb() {
    try {
      for (const l of project.layers) l._sel = false;
      renderer.draw(project, time, { showSelection: false });
      const c = document.createElement('canvas');
      const cw = 360, ch = Math.max(1, Math.round(cw * project.h / project.w));
      c.width = cw; c.height = ch;
      c.getContext('2d').drawImage(canvas, 0, 0, cw, ch);
      project.thumb = c.toDataURL('image/jpeg', 0.6);
    } catch {}
  }

  function exitEditor() {
    pause();
    stopPreview();
    saveThumb();
    persist();
    location.hash = '#/';
  }

  function onBeforeUnload() {
    pause();
    saveThumb();
    persist();
  }

  window.addEventListener('beforeunload', onBeforeUnload);

  function cleanup() {
    playing = false;
    cancelAnimationFrame(rafId);
    stopPreview();
    for (const a of audioEls.values()) a.pause();
    for (const v of renderer.videos.values()) { try { v.pause(); } catch {} }
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('beforeunload', onBeforeUnload);
    saveThumb();
    persist();
  }

  // ---------------- boot ----------------
  renderTopMeta();
  renderTimeline();
  renderInspector();
  renderDrawer();
  updateHistoryButtons();
  drawFrame();
  refreshAiBadge();

  return cleanup;
}
