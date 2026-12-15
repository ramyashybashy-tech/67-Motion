import { h, toast, loadHealth, fmtTime, getUserName, setUserName } from './ui.js';
import { ASPECTS, loadProjects, saveProjects, deleteProject, upsertProject, createProject, uid } from './store.js';
import { openSettingsModal } from './theme.js';

// First-launch name screen. This is only a display name stored on this device.
export function renderWelcomeScreen(root, app, onDone) {
  const page = h('div', { class: 'welcome-screen' });
  const input = h('input', {
    type: 'text', class: 'welcome-input', placeholder: 'Enter your name', maxlength: '24',
    'aria-label': 'Your name', autocomplete: 'given-name', autocapitalize: 'words'
  });
  const err = h('div', { class: 'welcome-err', textContent: '' });
  const submit = (e) => {
    if (e) e.preventDefault();
    const value = input.value.trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!value) { err.textContent = 'Enter your name to continue.'; try { input.focus(); } catch {} return; }
    setUserName(value);
    onDone(value);
  };
  page.appendChild(h('form', { class: 'welcome-card', onsubmit: submit },
    h('img', { class: 'welcome-logo', src: '/assets/img/logo.png', alt: '67 Motion' }),
    h('h1', { class: 'welcome-title', textContent: '67 Motion' }),
    h('p', { class: 'welcome-sub', textContent: 'Create videos with effects, motion and a local AI assistant. No account. No sign-in.' }),
    h('div', { class: 'welcome-ask', textContent: 'What is your name?' }),
    input,
    err,
    h('button', { class: 'btn primary welcome-btn', type: 'submit', textContent: 'Start creating' })
  ));
  root.appendChild(page);
  setTimeout(() => { try { input.focus(); } catch {} }, 60);
}

export function renderHome(root, app) {
  let aspectId = '16:9';
  let name = 'New project';
  const userName = getUserName() || 'Creator';
  const data = app.data;

  const page = h('div', { class: 'home' });

  // top bar
  const healthDot = h('span', { class: 'dot' });
  const healthText = h('span', { textContent: 'Checking local AI model…' });
  const themeBtn = h('button', { class: 'icon-btn', title: 'Appearance & glow', 'aria-label': 'Appearance and glow', textContent: '⚙', onclick: openSettingsModal });
  page.appendChild(
    h('header', { class: 'home-top' },
      h('div', { class: 'brand' },
        h('img', { src: '/assets/img/logo-192.png', alt: '67 Motion' }),
        h('div', {}, h('strong', { textContent: '67 Motion' }), h('span', { textContent: 'Studio' }))
      ),
      h('div', { class: 'right' },
        h('span', { class: 'badge-local', textContent: 'No account · no sign-in · no auth sessions' }),
        themeBtn
      )
    )
  );

  const main = h('main', { class: 'home-main' });
  page.appendChild(main);

  // hero
  const nameInput = h('input', {
    type: 'text', class: 'name-input', value: name, 'aria-label': 'Project name',
    oninput: (e) => { name = e.target.value; }
  });
  const aspectGrid = h('div', { class: 'aspect-grid' });
  const aspectButtons = [];
  function renderAspects() {
    aspectGrid.innerHTML = '';
    for (const a of ASPECTS) {
      const btn = h('button', {
        class: 'aspect' + (a.id === aspectId ? ' active' : ''),
        onclick: () => { aspectId = a.id; renderAspects(); }
      },
        h('span', { class: 'shape', style: { width: `${Math.min(34, a.w / a.h * 22)}px`, height: `${Math.min(34, a.h / a.w * 22)}px` } }),
        h('span', {}, h('b', { textContent: a.id + ' · ' + a.label.split(' ')[1] }), h('span', { textContent: `${a.w} × ${a.h}` }))
      );
      aspectButtons.push(btn);
      aspectGrid.appendChild(btn);
    }
  }
  renderAspects();

  async function refreshHealth() {
    const r = await loadHealth();
    app.health = r;
    const llm = r && r.llm;
    if (llm && llm.reachable) {
      healthDot.className = 'dot on';
      const prov = llm.provider === 'ollama' ? 'Ollama' : (llm.provider || 'Local');
      healthText.textContent = `${prov} · ${llm.model}`;
      healthText.title = `${llm.model} at ${llm.baseUrl}${llm.uncensored && llm.uncensored.length ? ' · uncensored: ' + llm.uncensored.join(', ') : ''}`;
    } else {
      healthDot.className = 'dot off';
      healthText.textContent = 'Local AI offline — start Ollama or llama.cpp (see README)';
      healthText.title = `Default model: ${llm ? llm.model : 'Qwen3-4B-Instruct-2507-Abliterated'}`;
    }
  }
  refreshHealth();

  function create(withDemo) {
    const proj = createProject(name || 'Untitled project', aspectId, withDemo);
    if (upsertProject(proj)) location.hash = `#/editor/${proj.id}`;
    else toast('Browser storage is full. Delete an old project.');
  }

  main.appendChild(
    h('section', { class: 'hero' },
      h('div', { class: 'hero-card' },
        h('div', { class: 'eyebrow', textContent: 'Video · Effects · Motion · AI' }),
        h('div', { class: 'welcome-line' },
          h('span', { class: 'welcome-snow', textContent: '❄' }),
          'Welcome back, ',
          h('b', { class: 'welcome-name', textContent: userName }),
          '!'
        ),
        h('h1', { textContent: 'Create without limits. No account needed.' }),
        h('p', { textContent: 'The 67 Motion editor rebuilt for the web. Open a project and start editing at once. Nothing asks you to sign in, verify a device or keep a session.' }),
        h('div', { class: 'row' },
          nameInput,
          h('button', { class: 'btn primary', onclick: () => create(false), textContent: '＋ New project' }),
          h('button', { class: 'btn ghost', onclick: () => create(true), textContent: 'Open demo project' })
        ),
        h('div', { class: 'stat-row' },
          h('div', { class: 'stat' }, h('b', { textContent: String(data.effects.length) }), h('span', { textContent: 'effects' })),
          h('div', { class: 'stat' }, h('b', { textContent: String(data.library.length) }), h('span', { textContent: 'library assets' })),
          h('div', { class: 'stat' }, h('b', { textContent: String(data.sounds.length) }), h('span', { textContent: 'sounds' })),
          h('div', { class: 'stat' }, h('b', { textContent: String(data.models.length) }), h('span', { textContent: '3D models' }))
        )
      ),
      h('div', { class: 'panel-card' },
        h('h3', { textContent: 'Canvas size' }),
        h('div', { class: 'sub', textContent: 'Pick the shape of your project. You can add photos, overlays, text, audio and effects inside.' }),
        aspectGrid,
        h('div', { class: 'ai-line' }, healthDot, healthText)
      )
    )
  );

  // projects
  const projects = loadProjects().sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const grid = h('div', { class: 'projects' });

  function importInput() {
    const input = h('input', {
      type: 'file', accept: 'application/json,.json,.soulproject,.soulproject.json', class: 'hidden',
      onchange: async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          if (!parsed || !Array.isArray(parsed.layers) || !parsed.w || !parsed.h) throw new Error('Not a 67 Motion project file');
          parsed.id = uid('proj');
          parsed.name = (parsed.name || file.name.replace(/\.json$/, '')).slice(0, 60);
          parsed.created = Date.now();
          parsed.effects = Array.isArray(parsed.effects) ? parsed.effects : [];
          upsertProject(parsed);
          toast(`Imported ${parsed.name}`);
          render();
        } catch (err) {
          toast('Could not import: ' + String(err.message || err));
        }
        input.remove();
      }
    });
    document.body.appendChild(input);
    input.click();
  }

  function render() {
    grid.innerHTML = '';
    const list = loadProjects().sort((a, b) => (b.updated || 0) - (a.updated || 0));
    if (!list.length) {
      grid.appendChild(h('div', { class: 'empty-state' },
        h('b', { textContent: 'No projects yet.' }),
        h('div', { textContent: 'Create one above, or open the demo project.' })
      ));
      return;
    }
    for (const p of list) {
      const thumb = h('div', { class: 'project-thumb' });
      if (p.thumb) thumb.style.backgroundImage = `url(${p.thumb})`;
      else thumb.textContent = '🎬';
      thumb.appendChild(h('span', { class: 'ratio', textContent: `${p.aspect || `${p.w}×${p.h}`}` }));
      grid.appendChild(
        h('article', { class: 'project-card' },
          h('div', { style: { cursor: 'pointer' }, onclick: () => { location.hash = `#/editor/${p.id}`; } }, thumb),
          h('div', { class: 'project-body' },
            h('b', { textContent: p.name || 'Untitled' }),
            h('span', { class: 'meta', textContent: `${(p.layers || []).length} layers · ${fmtTime(p.duration || 10)} · ${p.updated ? new Date(p.updated).toLocaleDateString() : ''}` }),
            h('div', { class: 'project-actions' },
              h('button', { class: 'btn small primary', textContent: 'Open', onclick: () => { location.hash = `#/editor/${p.id}`; } }),
              h('button', {
                class: 'btn small ghost', textContent: 'Duplicate',
                onclick: () => {
                  const copy = JSON.parse(JSON.stringify(p));
                  copy.id = uid('proj'); copy.name = (p.name || 'Project') + ' copy'; copy.created = Date.now(); copy.updated = Date.now();
                  if (upsertProject(copy)) { render(); toast('Duplicated'); } else toast('Storage is full');
                }
              }),
              h('button', {
                class: 'btn small ghost danger', textContent: 'Delete',
                onclick: () => {
                  if (!confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
                  deleteProject(p.id); render(); toast('Deleted');
                }
              })
            )
          )
        )
      );
    }
  }

  main.appendChild(
    h('div', { class: 'section-head' },
      h('h2', { textContent: 'Your projects' }),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost small', textContent: 'Import project file', onclick: importInput }),
        h('button', {
          class: 'btn ghost small', textContent: 'Library & FX',
          onclick: () => {
            const list = loadProjects();
            let p = list.find((x) => x.id === sessionStorage.getItem('sm.lastProject')) || list[0];
            if (!p) { p = createProject('Library project', '16:9', true); upsertProject(p); }
            sessionStorage.setItem('sm.openDrawer', 'library');
            location.hash = `#/editor/${p.id}`;
          }
        })
      )
    )
  );
  main.appendChild(grid);
  render();

  main.appendChild(
    h('div', { class: 'feature-grid' },
      h('div', { class: 'feature' }, h('div', { class: 'ico', textContent: '✨' }), h('b', { textContent: `${data.effects.length} built-in effects` }), h('span', { textContent: 'Real preview thumbnails from the app bundle: color, blur, light, distort, 3D and more.' })),
      h('div', { class: 'feature' }, h('div', { class: 'ico', textContent: '🧩' }), h('b', { textContent: `${data.library.length} library assets` }), h('span', { textContent: 'Overlays, stickers, caption boxes, transitions, anime FX videos and still images.' })),
      h('div', { class: 'feature' }, h('div', { class: 'ico', textContent: '🎵' }), h('b', { textContent: `${data.sounds.length} sounds` }), h('span', { textContent: 'Original SFX and music loops, ready for the timeline.' })),
      h('div', { class: 'feature' }, h('div', { class: 'ico', textContent: '✦' }), h('b', { textContent: 'Local AI assistant' }), h('span', { textContent: 'Finds Ollama or llama.cpp on your computer and picks the uncensored Qwen3-4B model. No key, no login.' }))
    )
  );

  root.appendChild(page);
}
