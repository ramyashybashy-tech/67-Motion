export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value' || k === 'checked' || k === 'textContent' || k === 'disabled' || k === 'selected') el[k] = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  appendChildren(el, children);
  return el;
}

function appendChildren(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) appendChildren(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

let toastTimer = null;
export function toast(msg, ms = 2400) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

export function fmtTime(t, decimals = false) {
  const v = Math.max(0, Number(t) || 0);
  const m = Math.floor(v / 60);
  const s = Math.floor(v % 60);
  const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (!decimals) return base;
  const d = Math.floor((v % 1) * 10);
  return `${base}.${d}`;
}

// API base can point at a computer running `npm start` when the app is opened on a phone.
export function apiUrl(path) {
  let base = '';
  try {
    const t = JSON.parse(localStorage.getItem('soulmotion.theme.v1') || '{}');
    base = String(t.apiBase || '').trim().replace(/\/+$/, '');
  } catch {}
  return base ? base + path : path;
}

export async function loadHealth() {
  try {
    const res = await fetch(apiUrl('/api/health'), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const NAME_KEY = 'soulmotion.user.name';

// Local display name only. This is not an account, login or session.
export function getUserName() {
  try { return String(localStorage.getItem(NAME_KEY) || '').trim(); } catch { return ''; }
}

export function setUserName(name) {
  try { localStorage.setItem(NAME_KEY, String(name || '').trim().slice(0, 24)); } catch {}
}

export function safeName(name) {
  return String(name || 'project').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'project';
}
