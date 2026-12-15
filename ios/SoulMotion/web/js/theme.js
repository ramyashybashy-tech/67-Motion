import { h, toast, getUserName, setUserName } from './ui.js';

export const ACCENTS = [
  { name: 'Soul Lime', value: '#d7f84a' },
  { name: 'Violet', value: '#8b89ff' },
  { name: 'Cyan', value: '#6cd3df' },
  { name: 'Pink', value: '#ff5c9a' },
  { name: 'Amber', value: '#ffb648' },
  { name: 'Heat', value: '#ff5c5c' },
  { name: 'Ice', value: '#e8f0ff' },
  { name: 'Ice Blue', value: '#7cc8ff' }
];

export const BACKDROPS = [
  { id: 'aurora', label: 'Aurora' },
  { id: 'grid', label: 'Grid' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'christmas', label: '🎄 Christmas' },
  { id: 'plain', label: 'Plain' }
];

export const CHRISTMAS_THEME = { bg: 'christmas', accent: '#7cc8ff', glow: 75 };

export const DEFAULT_THEME = {
  accent: '#d7f84a',
  glow: 55,
  bg: 'aurora',
  font: 'system',
  motion: true,
  glowButtons: true,
  glowCards: true,
  apiBase: ''
};

const KEY = 'soulmotion.theme.v1';

export function loadTheme() {
  try {
    const raw = localStorage.getItem(KEY);
    return { ...DEFAULT_THEME, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export function saveTheme(t) {
  try { localStorage.setItem(KEY, JSON.stringify(t)); } catch {}
}

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return '215, 248, 74';
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

export function applyTheme(t = loadTheme()) {
  const root = document.documentElement;
  const accent = /^#[0-9a-f]{6}$/i.test(t.accent || '') ? t.accent : DEFAULT_THEME.accent;
  root.style.setProperty('--lime', accent);
  root.style.setProperty('--accent-rgb', hexToRgb(accent));
  const glow = Math.max(0, Math.min(100, Number(t.glow)));
  root.style.setProperty('--glow', String((Number.isFinite(glow) ? glow : DEFAULT_THEME.glow) / 100));
  root.dataset.bg = t.bg || 'aurora';
  root.dataset.font = t.font || 'system';
  root.dataset.glowButtons = t.glowButtons === false ? 'off' : 'on';
  root.dataset.glowCards = t.glowCards === false ? 'off' : 'on';
  root.dataset.motion = t.motion === false ? 'off' : 'on';
}

export function openSettingsModal() {
  const theme = loadTheme();
  const save = () => { saveTheme(theme); applyTheme(theme); };

  const accentName = () => (ACCENTS.find((a) => a.value.toLowerCase() === String(theme.accent).toLowerCase()) || { name: 'Custom' }).name;
  const hexLabel = h('span', { class: 'gp-hex' });
  const preview = h('div', { class: 'glow-preview' },
    h('span', { class: 'gp-dot' }),
    h('span', { class: 'gp-title', textContent: '67 Motion' }),
    h('span', { class: 'gp-chip', textContent: 'LIVE' }),
    h('span', { class: 'gp-btn', textContent: 'Export' })
  );
  const colorNow = h('div', { class: 'color-now' },
    h('span', { class: 'color-chip' }),
    hexLabel,
    h('span', { class: 'color-hint', textContent: 'Current theme colour' })
  );

  const modal = h('div', { class: 'modal settings-modal' });
  const close = () => back.remove();

  modal.appendChild(h('div', { class: 'insp-title' },
    h('h2', { textContent: 'Appearance & glow' }),
    h('button', { class: 'icon-btn', title: 'Close', textContent: '✕', onclick: close })
  ));
  modal.appendChild(h('div', { class: 'sub', textContent: 'Changes apply at once and stay on this device. No account needed.' }));
  modal.appendChild(preview);
  modal.appendChild(colorNow);

  // accent swatches
  const swatchRow = h('div', { class: 'swatch-row' });
  const customColor = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(theme.accent) ? theme.accent : '#d7f84a', title: 'Custom accent colour' });
  function refreshSwatches() {
    const cur = String(theme.accent || '').toLowerCase();
    for (const el of swatchRow.children) el.classList.toggle('active', (el.dataset.color || '').toLowerCase() === cur);
    hexLabel.textContent = `${accentName()} · ${String(theme.accent || '').toUpperCase()}`;
  }
  for (const a of ACCENTS) {
    const b = h('button', { class: 'swatch', dataset: { color: a.value }, title: a.name, style: { background: a.value }, onclick: () => { theme.accent = a.value; customColor.value = a.value; save(); refreshSwatches(); } });
    swatchRow.appendChild(b);
  }
  customColor.addEventListener('input', () => { theme.accent = customColor.value; save(); refreshSwatches(); });
  refreshSwatches();
  modal.appendChild(h('div', { class: 'setting-block' },
    h('div', { class: 'setting-label', textContent: 'Accent colour' }),
    h('div', { class: 'swatch-line' }, swatchRow, customColor)
  ));

  // glow intensity
  const glowVal = h('span', { class: 'muted', textContent: `${Math.round(theme.glow)}%` });
  const glowRange = h('input', { type: 'range', min: 0, max: 100, step: 1, value: theme.glow });
  glowRange.addEventListener('input', () => { theme.glow = Number(glowRange.value); glowVal.textContent = `${theme.glow}%`; save(); });
  modal.appendChild(h('div', { class: 'setting-block' },
    h('div', { class: 'setting-label', textContent: 'Glow intensity' }),
    h('div', { class: 'range-line' }, glowRange, glowVal)
  ));

  // backdrop
  const bgRow = h('div', { class: 'chips-row' });
  const bgButtons = new Map();
  for (const b of BACKDROPS) {
    const btn = h('button', {
      class: 'chip' + (theme.bg === b.id ? ' active' : ''), textContent: b.label,
      onclick: () => {
        theme.bg = b.id;
        if (b.id === 'christmas') {
          theme.accent = CHRISTMAS_THEME.accent;
          theme.glow = CHRISTMAS_THEME.glow;
          customColor.value = theme.accent;
          glowRange.value = theme.glow;
          glowVal.textContent = `${Math.round(theme.glow)}%`;
          refreshSwatches();
        }
        save();
        for (const [id, el] of bgButtons) el.classList.toggle('active', id === b.id);
      }
    });
    bgButtons.set(b.id, btn);
    bgRow.appendChild(btn);
  }
  modal.appendChild(h('div', { class: 'setting-block' },
    h('div', { class: 'setting-label', textContent: 'Background style' }),
    bgRow,
    h('span', { class: 'muted', style: { fontSize: '11px' }, textContent: '🎄 Christmas adds snowy night art, frost cards, falling snow and an icy blue glow.' })
  ));

  // font
  const fontSel = h('select', {}, [
    h('option', { value: 'system', selected: theme.font !== 'grotesk', textContent: 'System font' }),
    h('option', { value: 'grotesk', selected: theme.font === 'grotesk', textContent: 'Space Grotesk (bundled font)' })
  ]);
  fontSel.addEventListener('change', () => { theme.font = fontSel.value; save(); });
  modal.appendChild(h('label', { class: 'setting-block' }, h('div', { class: 'setting-label', textContent: 'Interface font' }), fontSel));

  // toggles
  function toggleRow(label, key, hint) {
    const input = h('input', { type: 'checkbox', checked: theme[key] !== false });
    input.addEventListener('change', () => { theme[key] = input.checked; save(); });
    return h('label', { class: 'switch-row' },
      h('span', {}, h('b', { textContent: label }), hint ? h('span', { class: 'muted', textContent: hint }) : null),
      input
    );
  }
  const toggles = h('div', { class: 'setting-block' },
    h('div', { class: 'setting-label', textContent: 'Effects' }),
    toggleRow('Glow on buttons', 'glowButtons'),
    toggleRow('Glow on cards and panels', 'glowCards'),
    toggleRow('Animations and motion', 'motion')
  );
  modal.appendChild(toggles);

  // display name (local only)
  const nameInput = h('input', { type: 'text', value: getUserName(), placeholder: 'Your name', maxlength: '24' });
  nameInput.addEventListener('input', () => {
    setUserName(nameInput.value);
    const shown = getUserName() || 'Creator';
    for (const el of document.querySelectorAll('.welcome-name')) el.textContent = shown;
  });
  modal.appendChild(h('label', { class: 'setting-block' },
    h('div', { class: 'setting-label', textContent: 'Your name' }),
    nameInput,
    h('span', { class: 'muted', style: { fontSize: '11px' }, textContent: 'Shown on the home screen. Saved on this device only. Not an account.' })
  ));

  // AI server base URL
  const apiInput = h('input', { type: 'text', value: theme.apiBase || '', placeholder: 'http://192.168.1.20:5173' });
  apiInput.addEventListener('input', () => { theme.apiBase = apiInput.value.trim(); save(); });
  modal.appendChild(h('label', { class: 'setting-block' },
    h('div', { class: 'setting-label', textContent: 'AI server URL (optional)' }),
    apiInput,
    h('span', { class: 'muted', style: { fontSize: '11px' }, textContent: 'Leave empty on this computer. On an iPhone, enter the computer address that runs npm start.' })
  ));

  modal.appendChild(h('div', { class: 'modal-foot' },
    h('button', {
      class: 'btn ghost', textContent: 'Reset defaults',
      onclick: () => {
        Object.assign(theme, DEFAULT_THEME, { apiBase: theme.apiBase });
        save(); refreshSwatches(); glowRange.value = theme.glow; glowVal.textContent = `${theme.glow}%`; customColor.value = theme.accent;
        fontSel.value = theme.font;
        for (const [id, el] of bgButtons) el.classList.toggle('active', id === theme.bg);
        toast('Appearance reset');
      }
    }),
    h('button', { class: 'btn primary', textContent: 'Done', onclick: close })
  ));

  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } }, modal);
  document.body.appendChild(back);
}
