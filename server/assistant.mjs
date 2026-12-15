// Local AI assistant gateway for 67 Motion Studio.
// Finds a local model server automatically: Ollama, llama.cpp or LM Studio (OpenAI compatible).
// Default model: Qwen3-4B-Instruct-2507-Abliterated (uncensored) if it is installed.

const ENV_BASE = (process.env.LLM_BASE_URL || '').replace(/\/+$/, '');
const ENV_MODEL = process.env.LLM_MODEL || '';
const API_KEY = process.env.LLM_API_KEY || '';

const CANDIDATES = ENV_BASE
  ? [{ baseUrl: ENV_BASE, provider: process.env.LLM_PROVIDER || 'custom' }]
  : [
      { baseUrl: 'http://127.0.0.1:11434/v1', provider: 'ollama' },
      { baseUrl: 'http://127.0.0.1:9931/v1', provider: 'llama.cpp' },
      { baseUrl: 'http://127.0.0.1:8080/v1', provider: 'llama.cpp' }
    ];

const FALLBACK_MODEL = 'hf.co/IamLucif3r/Qwen3-4B-Instruct-2507-Abliterated:Q4_K_M';

let cache = { at: 0, health: null, ok: false };

function looksUncensored(id) {
  return /abliterat|uncensor|dolphin|wizard|hermes|unaligned|nsfw|unfiltered/i.test(String(id));
}

// Rank models: uncensored Qwen3-4B first, then other uncensored, then Qwen3-4B, then the first model.
function pickModel(ids) {
  const list = ids.filter(Boolean);
  if (!list.length) return '';
  if (ENV_MODEL && list.includes(ENV_MODEL)) return ENV_MODEL;
  const unc = list.filter(looksUncensored);
  const qwenUnc = unc.find((id) => /qwen3.*4b|qwen3-4b/i.test(id));
  if (qwenUnc) return qwenUnc;
  if (PREFERRED_ID && list.includes(PREFERRED_ID)) return PREFERRED_ID;
  if (unc.length) return unc[0];
  const qwen = list.find((id) => /qwen3.*4b|qwen3-4b/i.test(id));
  if (qwen) return qwen;
  const qwenAny = list.find((id) => /qwen/i.test(id));
  return qwenAny || list[0];
}
const PREFERRED_ID = FALLBACK_MODEL;

async function getJSON(url, options = {}, timeoutMs = 4000) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function probe(baseUrl, provider) {
  try {
    const data = await getJSON(`${baseUrl}/models`, {
      headers: API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {}
    }, 2500);
    const ids = (data.data || []).map((m) => m && m.id).filter((id) => typeof id === 'string');
    if (!ids.length) throw new Error('No models are installed');
    return {
      baseUrl, provider, reachable: true, modelListed: true,
      model: pickModel(ids),
      uncensored: ids.filter(looksUncensored).slice(0, 8),
      models: ids.slice(0, 24),
      error: null
    };
  } catch (err) {
    return { baseUrl, provider, reachable: false, modelListed: false, model: '', models: [], uncensored: [], error: String(err && err.message ? err.message : err) };
  }
}

export async function modelHealth(force = false) {
  const ttl = cache.ok ? 20000 : 3000;
  if (!force && cache.health && Date.now() - cache.at < ttl) return cache.health;

  let found = null;
  const errors = [];
  for (const c of CANDIDATES) {
    const h = await probe(c.baseUrl, c.provider);
    if (h.reachable) { found = h; break; }
    errors.push(`${c.provider} at ${c.baseUrl}: ${h.error}`);
  }
  if (found) {
    if (!cache.ok || cache.health?.baseUrl !== found.baseUrl || cache.health?.model !== found.model) {
      console.log(`[ai] ${found.provider} at ${found.baseUrl} -> model ${found.model}${found.uncensored.length ? ' (uncensored list: ' + found.uncensored.join(', ') + ')' : ''}`);
    }
    cache = { at: Date.now(), health: found, ok: true };
    return found;
  }
  const first = CANDIDATES[0];
  const health = {
    baseUrl: ENV_BASE || 'http://127.0.0.1:11434/v1',
    provider: ENV_BASE ? (process.env.LLM_PROVIDER || 'custom') : 'auto',
    reachable: false, modelListed: false, model: ENV_MODEL || FALLBACK_MODEL,
    models: [], uncensored: [], error: errors.join('; ')
  };
  cache = { at: Date.now(), health, ok: false };
  return health;
}

async function callModel(messages, model, baseUrl) {
  const headers = { 'Content-Type': 'application/json' };
  if (API_KEY) headers.Authorization = `Bearer ${API_KEY}`;
  const data = await getJSON(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.6,
      top_p: 0.95,
      max_tokens: 700,
      stream: false
    })
  }, 90000);
  return data?.choices?.[0]?.message?.content || '';
}

function parsePlan(text) {
  if (!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const plan = JSON.parse(s.slice(a, b + 1));
    if (typeof plan !== 'object' || plan === null) return null;
    const commands = Array.isArray(plan.commands) ? plan.commands.filter((c) => c && typeof c.type === 'string') : [];
    return { reply: typeof plan.reply === 'string' ? plan.reply : '', commands };
  } catch {
    return null;
  }
}

// Deterministic fallback so the assistant still works without a running model.
export function offlinePlan(prompt) {
  const p = String(prompt || '').toLowerCase();
  const commands = [];
  const notes = [];
  const addEffect = (kindID, target = 'selected') => {
    commands.push({ type: 'add_effect', kindID, target });
    notes.push(kindID);
  };

  if (/\bcinematic\b|\bmovie\b|\bfilm look\b/.test(p)) addEffect('color.cinematic');
  if (/\bwarmer\b|\bwarm\b|\btemperature\b/.test(p)) addEffect('color.temperature');
  if (/\bblack and white\b|\bblack & white\b|\bmono(chrome)?\b|\bgrayscale\b|\bgrey\b/.test(p)) addEffect('color.mono');
  if (/\bvintage\b|\bretro\b/.test(p)) addEffect('color.vintage');
  if (/\bnoir\b/.test(p)) addEffect('color.noir');
  if (/\bsepia\b/.test(p)) addEffect('color.sepia');
  if (/\bcontrast\b|\bpunch/i.test(p)) addEffect('color.contrast');
  if (/\bbright(er)?\b/.test(p)) addEffect('color.brightnessContrast');
  if (/\bglow(ing)?\b/.test(p)) addEffect('light.glow');
  if (/\bbloom\b/.test(p)) addEffect('light.bloom');
  if (/\bblur(ry)?\b/.test(p)) addEffect('blur.gaussian');
  if (/\bdreamy\b|\bdream\b/.test(p)) addEffect('blur.dreamy');
  if (/\bvignette\b/.test(p)) addEffect('color.vignette');
  if (/\bgrain\b|\bnoise\b/.test(p)) addEffect('stylize.grain');
  if (/\bsketch\b|\bpencil\b/.test(p)) addEffect('stylize.sketch');
  if (/\bcomic\b|\bcartoon\b|\banime\b/.test(p)) addEffect('stylize.comic');
  if (/\bneon\b/.test(p)) addEffect('stylize.neon');
  if (/\bglitch\b/.test(p)) addEffect('distort.glitch');
  if (/\bripple\b|\bliquid\b/.test(p)) addEffect('distort.ripple');
  if (/\bfade[ -]?in\b/.test(p)) addEffect('anim.fadeIn');
  if (/\bfade[ -]?out\b/.test(p)) addEffect('anim.fadeOut');
  if (/\bzoom[ -]?in\b/.test(p)) addEffect('anim.zoomIn');
  if (/\brotate (90|180|270)\b/.test(p)) commands.push({ type: 'rotate', degrees: Number(p.match(/rotate (90|180|270)/)[1]) });
  else if (/\brotate\b/.test(p)) commands.push({ type: 'rotate', degrees: 90 });
  const op = p.match(/opacity\s*(?:to\s*)?(\d{1,3})/);
  if (op) commands.push({ type: 'opacity', value: Math.min(100, Number(op[1])) });
  if (/\bunmute\b/.test(p)) commands.push({ type: 'unmute' });
  else if (/\bmute\b|\bsilence\b/.test(p)) commands.push({ type: 'mute' });
  const sp = p.match(/(half|double|(\d+(?:\.\d+)?)\s*x)\s*speed|speed\s*(?:to\s*)?(\d+(?:\.\d+)?)/);
  if (sp) {
    let value = 0.5;
    if (/double/.test(p)) value = 2;
    else if (sp[2]) value = Number(sp[2]);
    else if (sp[3]) value = Number(sp[3]);
    commands.push({ type: 'speed', value });
  }
  const txt = prompt.match(/add text\s*[:"“']?\s*(.{1,80})/i);
  if (txt) commands.push({ type: 'add_text', text: txt[1].replace(/["”']+$/, '').trim() });
  if (/\bduplicate\b|\bcopy layer\b/.test(p)) commands.push({ type: 'duplicate' });
  if (/\bundo\b/.test(p)) commands.push({ type: 'undo' });
  if (/\bredo\b/.test(p)) commands.push({ type: 'redo' });
  const dur = p.match(/(?:duration|length|make it)\s*(?:to\s*)?(\d+(?:\.\d+)?)\s*(?:s|sec|seconds)?\b/);
  if (dur && /duration|length/.test(p)) commands.push({ type: 'set_duration', value: Math.max(1, Number(dur[1])) });
  const overlay = p.match(/\b(?:add|put)\b.*?\b(sparkle|sakura|rain|snow|lightning|smoke|speed line|speed lines|halftone|vhs|frame|bubble|caption|flare|dust|glitch|comic|manga|neon)\b/);
  if (overlay && /overlay|sticker|effect layer|element/.test(p)) commands.push({ type: 'add_overlay', search: overlay[1] });
  const sound = p.match(/\b(?:add|play|put)\b.*?\b(whoosh|impact|boom|riser|glitch|sparkle|click|pop|wind|thunder|laser|heartbeat|ding|shutter|flash|bass drop|anime|hyper|lofi|synthwave|phonk|trap)\b/);
  if (sound && /sound|sfx|music|audio/.test(p)) commands.push({ type: 'add_sound', search: sound[1] });

  const reply = commands.length
    ? `Offline planner matches: ${notes.length ? notes.join(', ') : commands.map((c) => c.type).join(', ')}.`
    : 'The local model server is not running, and the offline planner found no simple edit in that sentence. Start Ollama or llama.cpp (see README), then try again.';
  return { reply, commands, source: 'offline' };
}

const SYSTEM_PROMPT = `You are the editing assistant inside 67 Motion Studio, a browser video editor.
Answer briefly. Plan edits as commands. Return ONLY one JSON object, no markdown:
{"reply":"short answer","commands":[ ... ]}
Allowed commands:
{"type":"add_effect","kindID":"color.cinematic","target":"selected"}
{"type":"set_property","prop":"opacity|rotate|scale|x|y","value":number}
{"type":"rotate","degrees":90}
{"type":"opacity","value":50}
{"type":"mute"} {"type":"unmute"}
{"type":"speed","value":0.5}
{"type":"add_text","text":"..."}
{"type":"add_overlay","search":"sparkle"}
{"type":"add_sound","search":"whoosh"}
{"type":"preset","name":"cinematic|warmer|cooler|vintage|noir|dreamy|glow|grain|blur|fade"}
{"type":"duplicate"} {"type":"undo"} {"type":"redo"}
{"type":"set_duration","value":seconds}
Good effect kindIDs: color.cinematic, color.temperature, color.mono, color.noir, color.vintage, color.sepia, color.contrast, color.brightnessContrast, color.hueRotate, color.vignette, light.glow, light.bloom, light.cinemaLight, blur.gaussian, blur.dreamy, stylize.grain, stylize.sketch, stylize.comic, stylize.neon, anim.fadeIn, anim.fadeOut, anim.zoomIn, anim.slideIn, anim.popIn, anim.shake, distort.glitch, distort.ripple, studio.filmFinish.
Property x and y are fractions of canvas size (0.1 = 10 percent). rotate and opacity are absolute values (opacity 0 to 1).
Use "target":"all" when no layer is selected. Never claim an edit is done before the app runs it.`;

export async function handleAssistant(payload) {
  const prompt = String(payload?.prompt || '').slice(0, 2000);
  if (!prompt.trim()) return { ok: false, reply: 'Enter a prompt first.', commands: [], source: 'offline' };
  const context = payload?.context && typeof payload.context === 'object' ? payload.context : {};
  const history = Array.isArray(payload?.history) ? payload.history.slice(-6) : [];

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) })),
    {
      role: 'user',
      content: `Project state JSON:\n${JSON.stringify(context).slice(0, 5000)}\n\nRequest: ${prompt}`
    }
  ];

  const health = await modelHealth();
  if (health.reachable) {
    const wanted = typeof payload?.model === 'string' && health.models.includes(payload.model) ? payload.model : health.model;
    try {
      const raw = await callModel(messages, wanted, health.baseUrl);
      const plan = parsePlan(raw);
      if (plan) return { ok: true, reply: plan.reply || 'Done.', commands: plan.commands, source: 'model', model: wanted, provider: health.provider, baseUrl: health.baseUrl, uncensored: looksUncensored(wanted) };
      return { ok: true, reply: raw.slice(0, 1200), commands: [], source: 'model', model: wanted, provider: health.provider, baseUrl: health.baseUrl, uncensored: looksUncensored(wanted) };
    } catch (err) {
      cache = { at: 0, health: null, ok: false };
      const fallback = offlinePlan(prompt);
      fallback.error = `Model ${wanted} at ${health.baseUrl} failed (${err && err.message ? err.message : 'error'}).`;
      return { ok: true, ...fallback, model: wanted, provider: health.provider };
    }
  }
  const fallback = offlinePlan(prompt);
  fallback.error = `No local model server found (${health.error || 'offline'}).`;
  return { ok: true, ...fallback, model: health.model };
}
