import { renderHome, renderWelcomeScreen } from './home.js';
import { openEditor } from './editor.js';
import { loadHealth, getUserName } from './ui.js';
import { applyTheme, loadTheme } from './theme.js';

const root = document.getElementById('app');
const app = {
  data: { effects: [], library: [], sounds: [], models: [] },
  health: null
};
let cleanup = null;

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  return res.json();
}

async function route() {
  if (typeof cleanup === 'function') { try { cleanup(); } catch {} cleanup = null; }
  const hash = location.hash || '#/';
  const m = /^#\/editor\/([^/?#]+)/.exec(hash);
  root.innerHTML = '';
  if (m) {
    cleanup = openEditor(root, app, decodeURIComponent(m[1]));
  } else {
    renderHome(root, app);
  }
  window.scrollTo(0, 0);
}

async function boot() {
  applyTheme(loadTheme());
  try {
    const [effects, library, sounds, models] = await Promise.all([
      fetchJSON('/data/effects.json'),
      fetchJSON('/data/library.json'),
      fetchJSON('/data/sounds.json'),
      fetchJSON('/data/models.json')
    ]);
    app.data = { effects, library, sounds, models };
  } catch (err) {
    root.innerHTML = `<div style="padding:40px;font-family:sans-serif;color:#fff"><h2>67 Motion could not start</h2><p style="color:#aaa">${String(err.message || err)}</p></div>`;
    return;
  }
  app.health = await loadHealth();
  window.addEventListener('hashchange', route);

  // First launch: ask for a name (display name only, saved on this device).
  if (!getUserName()) {
    renderWelcomeScreen(root, app, () => { route(); });
  } else {
    route();
  }

  loadHealth().then((health) => { app.health = health; }).catch(() => {});

  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 24px "Space Grotesk"').catch(() => {});
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

window.addEventListener('error', (e) => {
  if (e && e.message && !/ResizeObserver/.test(e.message)) console.error('[67-motion]', e.message);
});

boot();
