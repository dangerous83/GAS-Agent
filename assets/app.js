/* Cerevik Pro: app behavior */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const icon = (id, cls = '') => `<svg class="ico ${cls}"><use href="#i-${id}"/></svg>`;
  let reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Move data saved by earlier versions to the "cerevik:" prefix, leaving out their sample chats and files. */
  try {
    ['gas:', 'codefarm:'].forEach((old) => {
      Object.keys(localStorage).filter((k) => k.startsWith(old)).forEach((k) => {
        const name = k.slice(old.length); const nk = 'cerevik:' + name; let v = localStorage.getItem(k);
        if (!['brand', 'billing', 'skin', 'collapsed', 'role'].includes(name) && localStorage.getItem(nk) == null) {
          if (name === 'convos') v = JSON.stringify(JSON.parse(v).filter((c) => !['c-website', 'c-campaign', 'c-report'].includes(c.id)));
          if (name === 'projects') v = JSON.stringify(JSON.parse(v).filter((p) => !['p-q4', 'p-onboard', 'p-research'].includes(p.id)));
          if (name === 'artifacts_v2') v = JSON.stringify(JSON.parse(v).filter((a) => a.gen));
          localStorage.setItem(nk, v);
        }
        localStorage.removeItem(k);
      });
    });
  } catch { /* storage unavailable */ }

  const store = {
    get(k, d) { try { const v = localStorage.getItem('cerevik:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('cerevik:' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };

  const DEFAULT_BRAND = { name: 'Cerevik Pro', tagline: 'AI workspace' };

  const PROVIDERS = [
    { id: 'openrouter', name: 'OpenRouter', sub: 'Many models, one key', type: 'key', model: 'openrouter/auto' },
    { id: 'openai', name: 'OpenAI', sub: 'API key', type: 'key', model: 'gpt-6.3-astra' },
    { id: 'anthropic', name: 'Anthropic', sub: 'API key', type: 'key', model: 'claude-sonnet-5-6' },
    { id: 'gemini', name: 'Gemini', sub: 'Google AI Studio key', type: 'key', model: 'gemini-4-hydrogen' },
    { id: 'lmstudio', name: 'LM Studio', sub: 'Local model', type: 'local', url: 'http://localhost:1234/v1', model: 'local-model' },
    { id: 'ollama', name: 'Ollama', sub: 'Local model', type: 'local', url: 'http://localhost:11434', model: 'llama3.1' },
  ];

  /* ---------------- State ---------------- */
  const now = () => Date.now();
  const state = {
    brand: Object.assign({}, DEFAULT_BRAND, store.get('brand', {})),
    model: store.get('model', null),
    convos: store.get('convos', null) || [],
    artifacts: store.get('artifacts_v2', null) || [],
    studio: 'chat',
    engine: store.get('engine', null),
    shot: Object.assign({ shape: 'landscape', n: 2, look: 'Any' }, store.get('shot', {})),
    current: null,
    skin: null,
    section: 'chat',
    mode: 'Normal',
    choice: 'Auto',
    auto: false,
    voice: false,
    workspace: { name: 'Workspace', files: null },
    attachments: [],
    busy: false,
    log: [],
  };
  state.current = null;

  const save = () => {
    if (!state.prefs || state.prefs.saveHistory) store.set('convos', state.convos.slice(0, 40));
    store.set('artifacts_v2', state.artifacts.slice(0, 40));
    if (state.projects) store.set('projects', state.projects.map(({ id, ico, c, title, text, foot }) => ({ id, ico, c, title, text, foot })));
  };

  /* ---------------- Logo ---------------- */
  let logoN = 0;
  // Three petals meeting at one point.
  const PETALS = ['M37 34C31 33 21 30 11 25C5 22 3 17 6 12C9 7 15 7 20 11C27 17 33 26 37 34Z', 'M39 33C35 27 34 18 38 10C41 4 47 1 52 4C57 7 57 13 54 19C50 26 45 31 39 33Z', 'M38 36C40 43 38 52 32 58C27 63 20 62 17 57C14 52 16 47 21 43C26 39 32 37 38 36Z'];
  function logoSVG(size) {
    const id = 'cv' + (++logoN);
    return `<svg class="logo-svg" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs>
      <linearGradient id="${id}a" x1="6" y1="10" x2="38" y2="36" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#a8f5df"/><stop offset="1" stop-color="#1c8f72"/></linearGradient>
      <linearGradient id="${id}b" x1="52" y1="4" x2="38" y2="34" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#c4fbec"/><stop offset="1" stop-color="#3cc9a6"/></linearGradient>
      <linearGradient id="${id}c" x1="38" y1="36" x2="20" y2="60" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#17705a"/><stop offset="1" stop-color="#6ee9cb"/></linearGradient></defs>
      ${PETALS.map((d, i) => `<path class="petal p${i + 1}" d="${d}" fill="url(#${id}${'abc'[i]})"/>`).join('')}</svg>`;
  }

  function paintLogos(root = document) {
    $$('[data-logo]', root).forEach((el) => { if (!el.firstElementChild) el.innerHTML = logoSVG(el.dataset.logo || 32); });
  }

  /* ---------------- Brand (white label) ---------------- */
  window.CerevikBrand = () => state.brand.name;
  function applyBrand() {
    const { name, tagline } = state.brand;
    $$('[data-brand="name"]').forEach((el) => { el.textContent = name; });
    $$('[data-brand="tagline"]').forEach((el) => { el.textContent = tagline; });
    $$('[data-brand="slug"]').forEach((el) => { el.textContent = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent'; });
    document.title = name;
  }

  /* ---------------- Toasts & log ---------------- */
  function toast(msg, ico = 'check', action) {
    const t = document.createElement('div');
    if (action) $$('#toasts .toast.has-act').forEach((old) => old.remove());
    t.className = 'toast' + (action ? ' has-act' : '');
    t.innerHTML = `${icon(ico)}<span>${esc(msg)}</span>`;
    if (action) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
      b.onclick = () => { action.run(); t.remove(); }; t.append(b);
    }
    $('#toasts').append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, action ? 5000 : 2600);
  }
  function log(msg) {
    const d = new Date();
    state.log.unshift({ t: d.toTimeString().slice(0, 8), msg });
    state.log = state.log.slice(0, 60);
    if (!$('#activity').hidden) renderLog();
  }
  function renderLog() {
    $('#log').innerHTML = state.log.map((l) => `<li><time>${l.t}</time><span>${esc(l.msg)}</span></li>`).join('') || '<li>No activity yet.</li>';
  }

  /* ---------------- Media generator (images + video, no API) ----------------
     Scenes are painted procedurally on <canvas> from the prompt text, so the
     same prompt + seed always gives the same picture. Video frames use a loop
     parameter t in [0, 1) so clips repeat seamlessly. */
  const Gen = (() => {
    const TAU = Math.PI * 2;
    const hash = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
    const rng = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const PALS = {
      sunset: ['#140b2e', '#4a1d6b', '#b8336a', '#ff7e5f', '#ffd194'],
      night: ['#03050f', '#0a1433', '#1d3a7a', '#5b82d6', '#dfe8ff'],
      forest: ['#04110b', '#0d2e20', '#1f5e40', '#6fae6a', '#e3f2c1'],
      gold: ['#0e0a04', '#33250c', '#7a5a1c', '#d4af37', '#fbe9b0'],
      neon: ['#06020f', '#240a52', '#7c3aed', '#ec4899', '#22d3ee'],
      ocean: ['#020f1f', '#06325c', '#1b6ca8', '#62b6e0', '#e6f6ff'],
      dawn: ['#1a1433', '#3d3a7a', '#8f7fc9', '#f5a3b5', '#fff1d6'],
      desert: ['#1d0f08', '#5a2a14', '#b45a2a', '#f0a35e', '#ffe2b0'],
    };
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
    const mix = (a, b, k) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };

    function scene(p) {
      const t = p.toLowerCase();
      if (/city|skyline|urban|cyberpunk|building|street|downtown|tower/.test(t)) return 'city';
      if (/ocean|sea|wave|beach|water|lake|coast|surf/.test(t)) return 'ocean';
      if (/space|galaxy|star|planet|nebula|cosmic|universe|moon|orbit/.test(t)) return 'space';
      if (/forest|tree|jungle|woods|pine/.test(t)) return 'forest';
      if (/mountain|landscape|valley|hill|desert|dune|canyon|peak/.test(t)) return 'mountains';
      return 'abstract';
    }
    function palette(p, r) {
      const t = p.toLowerCase();
      const pick = [[/sunset|sunrise|dusk|evening|warm/, 'sunset'], [/night|midnight|dark|moon/, 'night'], [/forest|jungle|green|nature/, 'forest'], [/gold|luxury|premium/, 'gold'],
        [/neon|cyber|futur|synth|purple|ai\b/, 'neon'], [/desert|sand|dune|canyon/, 'desert'], [/dawn|morning|pastel|soft|calm/, 'dawn'], [/ocean|sea|wave|blue|water/, 'ocean']];
      for (const [re, k] of pick) if (re.test(t)) return PALS[k];
      const keys = Object.keys(PALS); return PALS[keys[Math.floor(r() * keys.length)]];
    }
    const isNight = (p) => /night|midnight|dark|space|galaxy|star|moon|neon|cyber/.test(p.toLowerCase());

    function sky(c, w, h, P, horizon) {
      const g = c.createLinearGradient(0, 0, 0, h * horizon);
      g.addColorStop(0, P[0]); g.addColorStop(.5, P[1]); g.addColorStop(.85, P[2]); g.addColorStop(1, P[3]);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    function sun(c, x, y, rad, P, night) {
      const glow = c.createRadialGradient(x, y, 0, x, y, rad * 5);
      glow.addColorStop(0, rgba(P[4], night ? .35 : .6)); glow.addColorStop(1, rgba(P[4], 0));
      c.fillStyle = glow; c.fillRect(x - rad * 5, y - rad * 5, rad * 10, rad * 10);
      c.fillStyle = night ? P[4] : mix(P[4], '#ffffff', .3);
      c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
    }
    function stars(c, w, h, seed, n, maxY, t) {
      const r = rng(seed + 11);
      for (let i = 0; i < n; i++) {
        const x = r() * w, y = r() * h * maxY, s = .4 + r() * 1.3, ph = r();
        c.fillStyle = `rgba(255,255,255,${(.35 + .65 * r()) * (.55 + .45 * Math.sin(TAU * (t * 2 + ph)))})`;
        c.fillRect(x, y, s, s);
      }
    }
    function ridge(c, w, h, y0, amp, color, seed, shift) {
      const r = rng(seed); const f = [1, 2, 3, 5].map((k) => ({ k, a: r() / k, p: r() * TAU }));
      c.fillStyle = color; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) {
        let y = 0; for (const q of f) y += q.a * Math.sin(TAU * q.k * (x / w + shift) + q.p);
        c.lineTo(x, y0 - y * amp);
      }
      c.lineTo(w, h); c.closePath(); c.fill();
    }
    function fog(c, w, h, y, P, a) {
      const g = c.createLinearGradient(0, y - h * .12, 0, y + h * .1);
      g.addColorStop(0, rgba(P[3], 0)); g.addColorStop(.5, rgba(P[3], a)); g.addColorStop(1, rgba(P[3], 0));
      c.fillStyle = g; c.fillRect(0, y - h * .12, w, h * .22);
    }

    const SCENES = {
      city(c, w, h, P, seed, t, night) {
        sky(c, w, h, P, .8);
        if (night) stars(c, w, h, seed, 140, .5, t);
        sun(c, w * (.3 + rng(seed)() * .4), h * .5, h * .07, P, night);
        const horizon = h * .78;
        for (let L = 0; L < 3; L++) {
          const r = rng(seed + L * 97); let x = -10;
          const col = mix(P[1], P[0], .35 + L * .3);
          while (x < w) {
            const bw = (24 + r() * 60) * (w / 900) * (1 + L * .25);
            const bh = h * (.12 + r() * .32) * (.7 + L * .25);
            c.fillStyle = col; c.fillRect(x, horizon - bh, bw, bh + h);
            if (r() > .6) c.fillRect(x + bw * .45, horizon - bh - h * .04, bw * .08, h * .04);
            const ws = Math.max(3, w / 300);
            for (let wy = horizon - bh + ws * 2; wy < horizon - ws; wy += ws * 2.4) {
              for (let wx = x + ws; wx < x + bw - ws; wx += ws * 2.2) {
                const k = r(); const lit = k < .28 + .1 * Math.sin(TAU * (t + k * 5));
                if (lit) { c.fillStyle = rgba(P[4], (.25 + L * .3) * (.6 + .4 * k)); c.fillRect(wx, wy, ws, ws * 1.2); }
              }
            }
            x += bw + 2 + r() * 6;
          }
        }
        c.fillStyle = mix(P[0], '#000000', .3); c.fillRect(0, horizon, w, h - horizon);
        const refl = c.createLinearGradient(0, horizon, 0, h); refl.addColorStop(0, rgba(P[3], .25)); refl.addColorStop(1, rgba(P[3], 0));
        c.fillStyle = refl; c.fillRect(0, horizon, w, h - horizon);
        const r2 = rng(seed + 5);
        for (let i = 0; i < 10; i++) {
          const y = horizon + 6 + r2() * (h - horizon - 12), sp = .5 + r2(), dir = r2() > .5 ? 1 : -1;
          const x = (((r2() + dir * t * sp) % 1) + 1) % 1 * w;
          c.fillStyle = rgba(i % 2 ? P[4] : P[3], .9); c.fillRect(x, y, w * .02, 2);
        }
        fog(c, w, h, horizon, P, .25);
      },
      ocean(c, w, h, P, seed, t, night) {
        const horizon = h * .55;
        sky(c, w, h, P, .58);
        if (night) stars(c, w, h, seed, 160, .5, t);
        const sx = w * (.35 + rng(seed)() * .3);
        sun(c, sx, horizon - h * .1, h * .07, P, night);
        const sea = c.createLinearGradient(0, horizon, 0, h);
        sea.addColorStop(0, P[2]); sea.addColorStop(.4, P[1]); sea.addColorStop(1, P[0]);
        c.fillStyle = sea; c.fillRect(0, horizon, w, h - horizon);
        for (let i = 0; i < 26; i++) {
          const y = horizon + 4 + i * (h - horizon) / 30; const len = (w * .14) * (1 - i / 34);
          const jit = Math.sin(TAU * (t * 2 + i * .17)) * w * .012;
          c.fillStyle = rgba(P[4], .55 * (1 - i / 26)); c.fillRect(sx - len / 2 + jit, y, len, 1.6);
        }
        for (let i = 0; i < 7; i++) {
          const y0 = horizon + Math.pow(i + 1, 1.55) * (h - horizon) / 22; const amp = 2 + i * 2.6;
          const r = rng(seed + i * 13); const ph = r() * TAU; const f = 3 + Math.floor(r() * 4); const dir = i % 2 ? 1 : -1;
          c.beginPath(); c.moveTo(0, h);
          for (let x = 0; x <= w; x += 6) c.lineTo(x, y0 + Math.sin(TAU * f * (x / w) + ph + dir * TAU * t) * amp);
          c.lineTo(w, h); c.closePath();
          c.fillStyle = rgba(mix(P[1], P[0], i / 7), .55);
          c.fill();
          c.strokeStyle = rgba(P[4], .12 + i * .02); c.lineWidth = 1; c.stroke();
        }
      },
      mountains(c, w, h, P, seed, t, night) {
        sky(c, w, h, P, .75);
        if (night) stars(c, w, h, seed, 150, .55, t);
        sun(c, w * (.25 + rng(seed)() * .5), h * .38, h * .08, P, night);
        const layers = 5;
        for (let i = 0; i < layers; i++) {
          const k = i / (layers - 1);
          ridge(c, w, h, h * (.5 + k * .32), h * (.16 - k * .05), mix(P[2], P[0], .25 + k * .7), seed + i * 31, t * (i % 2 ? 1 : 0) + i * .13);
          if (i < layers - 1) fog(c, w, h, h * (.55 + k * .32), P, .18);
        }
      },
      space(c, w, h, P, seed, t) {
        const bg = c.createRadialGradient(w * .5, h * .5, 0, w * .5, h * .5, w * .8);
        bg.addColorStop(0, P[1]); bg.addColorStop(1, P[0]); c.fillStyle = bg; c.fillRect(0, 0, w, h);
        const r = rng(seed + 3);
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 8; i++) {
          const x = w * (.15 + r() * .7) + Math.sin(TAU * (t + i * .1)) * w * .02, y = h * (.15 + r() * .7) + Math.cos(TAU * (t + i * .13)) * h * .02;
          const rad = w * (.15 + r() * .25); const col = P[2 + (i % 3)];
          const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, rgba(col, .22)); g.addColorStop(1, rgba(col, 0));
          c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        c.globalCompositeOperation = 'source-over';
        stars(c, w, h, seed, 380, 1, t);
        const px = w * (.62 + r() * .2), py = h * (.55 + r() * .15), pr = h * (.16 + r() * .08);
        const pg = c.createRadialGradient(px - pr * .4, py - pr * .4, pr * .1, px, py, pr);
        pg.addColorStop(0, P[4]); pg.addColorStop(.45, P[3]); pg.addColorStop(1, mix(P[1], '#000000', .5));
        c.save(); c.translate(px, py); c.rotate(-.35);
        c.strokeStyle = rgba(P[4], .35); c.lineWidth = pr * .06; c.beginPath(); c.ellipse(0, 0, pr * 1.9, pr * .45, 0, Math.PI, TAU); c.stroke();
        c.restore();
        c.fillStyle = pg; c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill();
        c.save(); c.translate(px, py); c.rotate(-.35);
        c.strokeStyle = rgba(P[4], .55); c.lineWidth = pr * .06; c.beginPath(); c.ellipse(0, 0, pr * 1.9, pr * .45, 0, 0, Math.PI); c.stroke();
        c.restore();
        const sh = (t * 1.0) % 1; if (sh < .25) { const k = sh / .25; c.strokeStyle = `rgba(255,255,255,${.8 * (1 - k)})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(w * (.1 + k * .4), h * (.1 + k * .2)); c.lineTo(w * (.1 + k * .4) - w * .06, h * (.1 + k * .2) - h * .03); c.stroke(); }
      },
      forest(c, w, h, P, seed, t, night) {
        sky(c, w, h, P, .7);
        if (night) stars(c, w, h, seed, 120, .45, t);
        sun(c, w * (.3 + rng(seed)() * .4), h * .3, h * .07, P, night);
        for (let L = 0; L < 4; L++) {
          const r = rng(seed + L * 41); const k = L / 3; const base = h * (.6 + k * .3);
          c.fillStyle = mix(P[2], P[0], .3 + k * .65);
          c.fillRect(0, base, w, h - base);
          let x = -20;
          while (x < w + 20) {
            const th = h * (.12 + r() * .14) * (1 + k * .8), tw = th * (.32 + r() * .1);
            c.beginPath(); c.moveTo(x, base - th);
            for (let s = 1; s <= 3; s++) { c.lineTo(x + tw * s / 3, base - th + th * s / 3); c.lineTo(x + tw * s / 6, base - th + th * s / 3); }
            for (let s = 3; s >= 1; s--) { c.lineTo(x - tw * s / 6, base - th + th * s / 3); c.lineTo(x - tw * s / 3, base - th + th * s / 3); }
            c.closePath(); c.fill();
            x += tw * (.6 + r() * .8);
          }
          if (L < 3) { c.save(); c.translate(Math.sin(TAU * (t + L * .2)) * w * .03, 0); fog(c, w, h, base + h * .02, P, .22); c.restore(); }
        }
      },
      abstract(c, w, h, P, seed, t) {
        c.fillStyle = P[0]; c.fillRect(0, 0, w, h);
        const r = rng(seed + 7);
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 7; i++) {
          const cx = w * (.15 + r() * .7), cy = h * (.15 + r() * .7), ax = w * (.06 + r() * .12), ay = h * (.06 + r() * .12), ph = r();
          const x = cx + ax * Math.sin(TAU * (t + ph)), y = cy + ay * Math.cos(TAU * (t + ph * 1.3));
          const rad = w * (.18 + r() * .22); const col = P[2 + (i % 3)];
          const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, rgba(col, .55)); g.addColorStop(1, rgba(col, 0));
          c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        c.globalCompositeOperation = 'source-over';
        c.lineWidth = Math.max(1, w / 700);
        for (let i = 0; i < 18; i++) {
          const y0 = h * (i / 18) + Math.sin(TAU * (t + i * .05)) * h * .03; const a = r() * h * .25;
          c.strokeStyle = rgba(P[4], .05 + r() * .12); c.beginPath(); c.moveTo(-10, y0);
          c.bezierCurveTo(w * .3, y0 - a, w * .7, y0 + a, w + 10, y0 + Math.cos(TAU * (t + i * .07)) * h * .05); c.stroke();
        }
      },
    };

    function draw(c, w, h, prompt, seed, t) {
      const r = rng(seed); const P = palette(prompt, r); const s = scene(prompt);
      c.save(); c.clearRect(0, 0, w, h);
      SCENES[s](c, w, h, P, seed, t, isNight(prompt));
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.max(w, h) * .75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.42)');
      c.fillStyle = v; c.fillRect(0, 0, w, h);
      c.restore();
    }
    function title(prompt, max = 48) {
      let p = prompt.trim().replace(/^(please\s+)?(can you\s+|could you\s+)?(generate|create|make|draw|render|design|produce|paint|show)(\s+me)?\s+/i, '')
        .replace(/^(an?\s+|the\s+)?(\d+[- ]?(second|sec|s)\s+)?(hd\s+)?(image|picture|photo|illustration|video|clip|animation|poster|wallpaper|artwork|render)s?\s*(of|showing|with|about|for)?\s*/i, '')
        .replace(/[.!?]+$/, '').trim();
      if (!p) p = 'Untitled';
      p = p.charAt(0).toUpperCase() + p.slice(1);
      return p.length > max ? p.slice(0, max - 2).trim() + '…' : p;
    }
    return { draw, hash, title, scene };
  })();

  function canvasFor(spec, w, h, t = 0.3) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    Gen.draw(cv.getContext('2d'), w, h, spec.prompt, spec.seed, t);
    return cv;
  }
  const variationSeed = (spec, i) => (spec.seed + i * 7919) >>> 0;
  function downloadCanvas(cv, name) {
    try {
      const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = name; document.body.append(a); a.click(); a.remove();
      toast(`Downloading ${name}`, 'download');
    } catch { toast('Download was blocked by the browser.', 'x'); }
  }

  const AI_MEDIA = /^https?:$/.test(location.protocol);
  const aiImageURL = (prompt, seed, w, h) => `https://image.pollinations.ai/prompt/${encodeURIComponent(Gen.title(prompt, 400))}?width=${w}&height=${h}&seed=${seed % 2147483647}&nologo=true&model=flux`;
  function kenBurns(ctx, W, H, img, t) {
    const k = 0.5 - 0.5 * Math.cos(t * Math.PI * 2), s = 1.05 + 0.1 * k;
    const iw = W * s, ih = H * s, ox = Math.sin(t * Math.PI * 2) * W * 0.025, oy = (k - 0.5) * H * 0.03;
    ctx.drawImage(img, (W - iw) / 2 + ox, (H - ih) / 2 + oy, iw, ih);
    const g = ctx.createLinearGradient(W * (t * 1.6 - 0.5), 0, W * (t * 1.6 - 0.1), H);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  async function downloadURL(url, name) {
    try {
      const blob = await (await fetch(url)).blob(); const u = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000); toast(`Downloading ${name}`, 'download');
    } catch { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }
  }
  /* Finished OpenAI images are kept in this browser, so opening a chat again never pays for them twice. */
  const shots = new Map(); const fresh = new Set();
  const idb = (mode, fn) => new Promise((ok) => {
    try {
      const o = indexedDB.open('cerevik', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('images');
      o.onerror = () => ok(null);
      o.onsuccess = () => { try { const q = fn(o.result.transaction('images', mode).objectStore('images')); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch { ok(null); } };
    } catch { ok(null); }
  });
  const LOOKS = { Any: '', Photo: 'Realistic photograph, natural light, sharp detail.', '3D': 'Polished 3D render, soft studio lighting.', Illustration: 'Modern flat vector illustration, clean shapes.', Cinematic: 'Cinematic film still, dramatic lighting, shallow depth of field.', Logo: 'Simple flat logo mark, centered on a plain background, no mockup.' };
  const SHAPES = { landscape: [960, 640, '3:2'], square: [832, 832, '1:1'], portrait: [640, 960, '2:3'] };
  const fullPrompt = (spec) => [spec.prompt, LOOKS[spec.look]].filter(Boolean).join('. ');
  const shotKey = (spec, i) => `${spec.seed}-${i}`;
  async function getImage(spec, i) {
    const k = shotKey(spec, i);
    if (shots.has(k)) return shots.get(k);
    if (spec.via !== 'openai') return aiImageURL(fullPrompt(spec), variationSeed(spec, i), ...(spec.shape ? SHAPES[spec.shape] : [960, 600]).slice(0, 2));
    const run = (async () => {
      const kept = await idb('readonly', (st) => st.get(k)); if (kept) return kept;
      if (!fresh.has(spec.seed)) throw new Error('This image is not saved in this browser.');
      const res = await fetch('/api/image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: fullPrompt(spec), shape: spec.shape }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.image) throw new Error(j.error || 'The image could not be made.');
      idb('readwrite', (st) => st.put(j.image, k));
      return j.image;
    })();
    shots.set(k, run); run.catch(() => shots.delete(k));
    return run;
  }
  function mountImages(el, spec) {
    el.className = 'gen-wrap';
    const n = spec.n || 4; const [sw, sh] = spec.shape ? SHAPES[spec.shape] : [640, 400];
    const grid = document.createElement('div'); grid.className = `gen-grid n${n} ${spec.shape || ''}`;
    for (let i = 0; i < n; i++) {
      const fig = document.createElement('figure'); fig.tabIndex = 0; fig.setAttribute('role', 'button'); fig.setAttribute('aria-label', `Open variation ${i + 1}`);
      const ph = canvasFor({ prompt: spec.prompt, seed: variationSeed(spec, i) }, sw, sh); fig.append(ph);
      const cap = document.createElement('figcaption'); cap.textContent = `Version ${i + 1}`;
      if (AI_MEDIA) {
        fig.classList.add('loading');
        const img = new Image(); img.alt = `${Gen.title(spec.prompt, 120)}, variation ${i + 1}`; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
        const fail = (why) => { clearTimeout(stop); if (fig.dataset.ai) return; fig.classList.remove('loading'); cap.textContent = `Placeholder: ${why}`; cap.classList.add('warn'); };
        const stop = setTimeout(() => fail('the image service took too long.'), 180000);
        img.onload = () => { clearTimeout(stop); ph.replaceWith(img); fig.classList.remove('loading'); fig.dataset.ai = '1'; cap.textContent = `Version ${i + 1}`; cap.classList.remove('warn'); };
        img.onerror = () => fail('the image service did not answer.');
        getImage(spec, i).then((u) => { img.src = u; }, (e) => fail(e.message));
      }
      fig.append(cap);
      const open = () => openLightbox(Object.assign({}, spec, { variant: i }));
      fig.addEventListener('click', open);
      fig.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      grid.append(fig);
    }
    el.replaceChildren(grid);
  }

  function mountVideo(el, spec, opts = {}) {
    const W = opts.w || 960, H = opts.h || 540, DUR = 6;
    el.className = 'player';
    el.innerHTML = `<canvas width="${W}" height="${H}"></canvas><span class="pl-badge">HD · ${DUR}s</span>
      <div class="player-bar"><button type="button" class="pl-btn pl-play" aria-label="Pause">${icon('pause')}</button>
      <input type="range" min="0" max="1000" value="0" aria-label="Seek"><span class="pl-time">0:00 / 0:0${DUR}</span>
      <button type="button" class="pl-btn pl-dl" aria-label="Download clip" title="Download as WebM">${icon('download')}</button></div>`;
    const cv = $('canvas', el), ctx = cv.getContext('2d'), range = $('input', el), time = $('.pl-time', el), play = $('.pl-play', el);
    let playing = !reduced, pos = 0, last = performance.now(), seeking = false;
    let key = null;
    const paint = () => (key ? kenBurns(ctx, W, H, key, pos) : Gen.draw(ctx, W, H, spec.prompt, spec.seed, pos));
    if (AI_MEDIA) {
      const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer';
      im.onload = () => { key = im; $('.pl-badge', el).textContent = `AI · ${DUR}s`; paint(); };
      im.src = aiImageURL(spec.prompt, spec.seed, 1280, 720);
    }
    const setBtn = () => { play.innerHTML = icon(playing ? 'pause' : 'play'); play.setAttribute('aria-label', playing ? 'Pause' : 'Play'); };
    setBtn(); paint();
    function frame(now) {
      if (!cv.isConnected) return;
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (playing && !seeking && cv.offsetParent !== null) {
        pos = (pos + dt / DUR) % 1; paint();
        range.value = Math.round(pos * 1000);
        time.textContent = `0:0${Math.floor(pos * DUR)} / 0:0${DUR}`;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    play.addEventListener('click', () => { playing = !playing; setBtn(); });
    range.addEventListener('input', () => { seeking = true; pos = range.value / 1000; paint(); time.textContent = `0:0${Math.floor(pos * DUR)} / 0:0${DUR}`; });
    range.addEventListener('change', () => { seeking = false; });
    $('.pl-dl', el).addEventListener('click', () => {
      if (!cv.captureStream || !window.MediaRecorder) { toast('Video export is not supported in this browser.', 'x'); return; }
      try {
        const type = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
        const rec = new MediaRecorder(cv.captureStream(30), { mimeType: type }); const chunks = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          $('.pl-rec', el)?.remove();
          const url = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
          const a = document.createElement('a'); a.href = url; a.download = Gen.title(spec.prompt) + '.webm'; document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          toast('Clip exported as WebM', 'download');
        };
        pos = 0; playing = true; setBtn();
        el.insertAdjacentHTML('beforeend', '<span class="pl-rec">● REC</span>');
        rec.start(); toast(`Recording the ${DUR}-second clip…`, 'video');
        setTimeout(() => rec.stop(), DUR * 1000 + 100);
      } catch { toast('Video export could not start in this browser.', 'x'); }
    });
  }

  function hydrateMedia(root) {
    $$('.media-slot', root).forEach((el) => {
      let spec; try { spec = JSON.parse(el.dataset.media); } catch { return; }
      el.classList.remove('media-slot');
      if (spec.kind === 'video') mountVideo(el, spec); else mountImages(el, spec);
    });
  }

  function openLightbox(spec) {
    dock(false);
    const stage = $('#lbStage'); const name = Gen.title(spec.prompt);
    $('#lb-h').textContent = name;
    let cv = null, aiImg = null;
    if (spec.kind === 'video') {
      $('#lbMeta').textContent = 'Video · 6 s loop · 1280 × 720 · rendered in your browser';
      const holder = document.createElement('div'); stage.replaceChildren(holder);
      mountVideo(holder, spec, { w: 1280, h: 720 });
    } else {
      const v = spec.variant || 0, n = spec.n || 4; const [sw, sh] = spec.shape ? SHAPES[spec.shape] : [960, 600];
      $('#lbMeta').textContent = `Version ${v + 1} of ${n} · placeholder drawing`;
      cv = canvasFor({ prompt: spec.prompt, seed: variationSeed(spec, v) }, sw, sh);
      stage.replaceChildren(cv);
      if (AI_MEDIA) {
        const img = new Image(); img.className = 'lb-img'; img.alt = name; img.referrerPolicy = 'no-referrer';
        img.onload = () => { if (stage.contains(cv)) { stage.replaceChildren(img); aiImg = img; $('#lbMeta').textContent = `Version ${v + 1} of ${n} · ${spec.via === 'openai' ? 'OpenAI' : 'free image service'}`; } };
        getImage(spec, v).then((u) => { img.src = u; }, () => {});
      }
    }
    const acts = $('#lbActions'); acts.innerHTML = '';
    const mk = (label, ico, fn, primary) => { const b = document.createElement('button'); b.type = 'button'; b.className = primary ? 'btn-primary' : 'btn-ghost'; b.innerHTML = icon(ico) + esc(label); b.onclick = fn; acts.append(b); };
    if (spec.kind !== 'video') {
      if ((spec.n || 4) > 1) mk('Previous', 'left', () => openLightbox(Object.assign({}, spec, { variant: ((spec.variant || 0) + (spec.n || 4) - 1) % (spec.n || 4) })));
      if ((spec.n || 4) > 1) mk('Next', 'right', () => openLightbox(Object.assign({}, spec, { variant: ((spec.variant || 0) + 1) % (spec.n || 4) })));
      mk('Download', 'download', () => (aiImg ? downloadURL(aiImg.src, `${name} v${(spec.variant || 0) + 1}.${spec.via === 'openai' ? 'png' : 'jpg'}`) : downloadCanvas(cv, `${name} v${(spec.variant || 0) + 1}.png`)), true);
    } else {
      mk('Download WebM', 'download', () => $('#lbStage .pl-dl').click(), true);
    }
    if ($('#lightbox').hidden) openModal('lightbox');
  }

  /* ---------------- AI client ----------------
     Talks to /api/chat (see api/chat.js) and streams the reply. When the
     page is opened without the backend (a local file or a preview), the
     built-in sample replies are used instead. */
  const AI = { backend: null, admin: false, preview: false, ctrl: null, key: null, checked: false };
  const LOCAL_PROVIDERS = ['lmstudio', 'ollama'];

  async function checkBackend() {
    if (AI.preview || !AI.admin) { AI.checked = true; paintModel(); return; }
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 6000);
      const r = await fetch('/api/health', { signal: c.signal, cache: 'no-store' }); clearTimeout(t);
      const j = r.ok ? await r.json() : null;
      if (j && j.ok) { AI.backend = j; log(`AI online · ${j.provider} · ${j.model}`); }
    } catch { /* backend not available here */ }
    AI.checked = true; paintModel();
  }
  const ownModelActive = () => !!(state.model && state.choice !== 'Auto' && (LOCAL_PROVIDERS.includes(state.model.providerId) ? state.model.baseUrl : AI.key));
  const usingLocal = () => ownModelActive() && LOCAL_PROVIDERS.includes(state.model.providerId);
  const aiAvailable = () => !!AI.backend || usingLocal();

  function buildSystem() {
    const P = state.prefs || {}; const brand = state.brand.name;
    const lines = [
      `You are ${brand}, an AI assistant inside the ${brand} workspace app. Today is ${new Date().toDateString()}.`,
      'Be accurate, practical and friendly. Format answers in Markdown: short paragraphs, lists and tables where they help.',
      state.sendAs === 'code' ? 'You are in Code mode. Act as a senior software engineer: think through edge cases, write complete production-quality code with no placeholders or omitted parts, and when changing earlier code return the full updated file. For apps, pages, games and tools, build a polished, responsive interface.' : '',
      'When asked to write code, give complete, working code in fenced code blocks with a language tag (```html, ```python, ```javascript, ```php, ```sql …). For a web page or UI, put everything in ONE ```html block with inline CSS and JavaScript so it can be previewed. After the code, explain briefly how to use it.',
      `Response mode: ${state.mode}.${state.mode === 'Plan' ? ' Outline the plan as numbered steps before doing the work.' : state.mode === 'Quick' ? ' Keep the answer short.' : ''}`,
      `Style: ${P.tone || 'Balanced'}.`,
    ];
    if (P.replyLanguage && P.replyLanguage !== 'Match my message') lines.push(`Always reply in ${P.replyLanguage}.`); else lines.push("Reply in the language of the user's message.");
    if (P.displayName) lines.push(`The user's name is ${P.displayName}.`);
    if (P.instructions) lines.push(`User's custom instructions:\n${P.instructions}`);
    const ws = state.workspace;
    if (ws && ws.files && ws.files.length) lines.push(`The user opened a workspace folder "${ws.name}" with ${ws.files.length} files, including:\n${ws.files.slice(0, 80).map((f) => `- ${f.name} (${f.size})`).join('\n')}`);
    lines.push('This app turns your replies into downloadable PDF and Word files, and generates images itself. When the user asks for a document, report, letter, contract, proposal, PDF or Word file, write the COMPLETE document in Markdown, starting with a "# Title" line, using headings, lists and tables; the app adds Download PDF and Download Word buttons. Never say you cannot create files or PDFs.');
    lines.push('When asked about a person, share what reliable public sources say, focusing on public figures and professional information. Do not compile or guess private details about private individuals (home address, phone number, family members, ID numbers, location); suggest official or professional channels instead.');
    if (AI.webContext) lines.push(AI.webContext);
    else lines.push('No web results are attached to this message. For recent events or people you are unsure about, say your knowledge may be out of date and that the user can ask you to "search" or "look up" the topic.');
    const role = window.CerevikPro && window.CerevikPro.system();
    if (role) lines.push(role);
    return lines.filter(Boolean).join('\n\n');
  }

  const htmlToText = (h) => String(h || '').replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|li|h\d|div|tr)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

  function historyFor(c) {
    return c.messages.map((m) => {
      if (m.role === 'user') {
        let content = m.text;
        (m.attach || []).forEach((a) => { content += a.text ? `\n\nAttached file "${a.name}":\n\`\`\`\n${a.text}\n\`\`\`` : `\n\n[Attached file: ${a.name}]`; });
        if (!m.attach && m.files && m.files.length) content += `\n\n[Attached files: ${m.files.join(', ')}]`;
        return { role: 'user', content };
      }
      return { role: 'assistant', content: m.text || htmlToText(m.html) };
    }).filter((m) => m.content);
  }

  // Parses an OpenAI-style SSE stream into a text stream (used for local LM Studio / Ollama).
  function sseText(res) {
    const reader = res.body.getReader(); const dec = new TextDecoder(); const enc = new TextEncoder(); let buf = '';
    return new ReadableStream({
      async pull(ctrl) {
        for (;;) {
          const nl = buf.indexOf('\n');
          if (nl >= 0) {
            const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
            if (!line.startsWith('data:')) continue;
            const d = line.slice(5).trim(); if (d === '[DONE]') { ctrl.close(); return; }
            try { const t = JSON.parse(d).choices?.[0]?.delta?.content; if (t) { ctrl.enqueue(enc.encode(t)); return; } } catch { /* skip */ }
            continue;
          }
          const { done, value } = await reader.read(); if (done) { ctrl.close(); return; }
          buf += dec.decode(value, { stream: true });
        }
      },
      cancel() { reader.cancel().catch(() => {}); },
    });
  }

  async function openStream(c, signal) {
    const messages = historyFor(c); const system = buildSystem();
    if (usingLocal()) {
      let base = state.model.baseUrl.replace(/\/+$/, ''); if (state.model.providerId === 'ollama' && !/\/v1$/.test(base)) base += '/v1';
      const r = await fetch(`${base}/chat/completions`, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: state.model.model, stream: true, messages: [{ role: 'system', content: system }, ...messages] }) });
      if (!r.ok) throw new Error(`${state.model.provider} returned ${r.status}. Check that the server is running and allows this site (CORS).`);
      return (r.headers.get('content-type') || '').includes('event-stream') ? sseText(r) : new Response(JSON.parse(await r.text()).choices?.[0]?.message?.content || '').body;
    }
    const override = ownModelActive() && !usingLocal() ? { provider: state.model.providerId, apiKey: AI.key, model: state.model.model } : undefined;
    const r = await fetch('/api/chat', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages, system, override, engine: state.engine || undefined, deep: state.sendAs === 'code' }) });
    if (r.status === 401) { AI.admin = false; showGate(); throw new Error('Your session ended. Sign in again, then press Try again.'); }
    if (!r.ok) { let msg = `The AI service returned ${r.status}.`; try { msg = (await r.json()).error || msg; } catch { /* not json */ } throw new Error(msg); }
    return r.body;
  }

  /* Markdown → HTML (escape first, then format) */
  const CODE_EXT = { html: 'html', htm: 'html', xml: 'xml', svg: 'svg', css: 'css', scss: 'scss', js: 'js', javascript: 'js', jsx: 'jsx', ts: 'ts', typescript: 'ts', tsx: 'tsx', json: 'json', python: 'py', py: 'py', php: 'php', java: 'java', kotlin: 'kt', swift: 'swift', c: 'c', cpp: 'cpp', 'c++': 'cpp', csharp: 'cs', cs: 'cs', go: 'go', rust: 'rs', ruby: 'rb', sql: 'sql', bash: 'sh', sh: 'sh', shell: 'sh', powershell: 'ps1', yaml: 'yml', yml: 'yml', markdown: 'md', md: 'md', dockerfile: 'Dockerfile', vue: 'vue', dart: 'dart' };
  function inl(t) {
    const codes = [];
    t = t.replace(/`([^`\n]+)`/g, (m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    t = esc(t)
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?=[^*\w]|$)/g, '$1<em>$2</em>')
      .replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return t.replace(/\u0000(\d+)\u0000/g, (m, n) => `<code>${esc(codes[+n])}</code>`);
  }
  function codeBlockHTML(code, lang, closed) {
    const l = (lang || '').toLowerCase(); const canPreview = l === 'html' || l === 'htm' || l === 'svg';
    const lines = code.split('\n').length;
    return `<div class="code-block${closed ? '' : ' writing'}" data-lang="${esc(l)}">
      <div class="cb-head"><span class="cb-lang">${icon('code')}${esc(l || 'text')}<small>${lines} line${lines === 1 ? '' : 's'}</small></span>
      <span class="cb-actions">${canPreview ? `<button type="button" data-cb="preview">${icon('play')}Preview</button>` : ''}<button type="button" data-cb="copy">${icon('copy')}Copy</button><button type="button" data-cb="download">${icon('download')}Download</button></span></div>
      <pre><code class="${l ? 'language-' + esc(l) : ''}">${esc(code)}</code></pre></div>`;
  }
  function md(src) {
    const L = String(src || '').replace(/\r/g, '').split('\n'); let i = 0, out = '';
    const isBlockStart = (s) => /^```/.test(s) || /^#{1,6}\s/.test(s) || /^\s*>/.test(s) || /^\s*([-*+]|\d+[.)])\s+/.test(s) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(s);
    while (i < L.length) {
      const line = L[i];
      const fence = /^```\s*([\w+#.-]*)/.exec(line);
      if (fence) {
        const buf = []; i++;
        while (i < L.length && !/^```\s*$/.test(L[i])) buf.push(L[i++]);
        const closed = i < L.length; i++;
        out += codeBlockHTML(buf.join('\n'), fence[1], closed); continue;
      }
      if (!line.trim()) { i++; continue; }
      const h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) { const lv = Math.min(6, h[1].length + 2); out += `<h${lv}>${inl(h[2])}</h${lv}>`; i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out += '<hr>'; i++; continue; }
      if (/^\s*>/.test(line)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, '')); out += `<blockquote>${q.map(inl).join('<br>')}</blockquote>`; continue; }
      if (line.includes('|') && i + 1 < L.length && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(L[i + 1])) {
        const cells = (s) => s.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const head = cells(line); i += 2; const rows = [];
        while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++]));
        out += `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head.map((c) => `<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        continue;
      }
      const li = /^\s*([-*+]|\d+[.)])\s+/.exec(line);
      if (li) {
        const ordered = /\d/.test(li[1]); const items = [];
        while (i < L.length) {
          const m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(L[i]);
          if (m) { items.push(m[2]); i++; continue; }
          if (L[i].trim() && /^\s{2,}/.test(L[i]) && items.length) { items[items.length - 1] += ' ' + L[i].trim(); i++; continue; }
          break;
        }
        out += `<${ordered ? 'ol' : 'ul'}>${items.map((t) => `<li>${inl(t.replace(/^\[( |x)\]\s*/i, (m, x) => (x.trim() ? '☑ ' : '☐ ')))}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`;
        continue;
      }
      const para = [line]; i++;
      while (i < L.length && L[i].trim() && !isBlockStart(L[i]) && !(L[i].includes('|') && i + 1 < L.length && /^\s*\|?\s*:?-{3,}/.test(L[i + 1]))) para.push(L[i++]);
      out += `<p>${para.map(inl).join('<br>')}</p>`;
    }
    return out;
  }
  function highlight(root) {
    if (!window.hljs) return;
    $$('pre code[class*="language-"]', root).forEach((el) => {
      if (el.dataset.hl) return; const lang = (el.className.match(/language-([\w+#.-]+)/) || [])[1];
      if (lang && window.hljs.getLanguage(lang)) { try { window.hljs.highlightElement(el); el.dataset.hl = '1'; } catch { /* leave plain */ } }
    });
  }

  function codeArtifacts(text, title) {
    const re = /```\s*([\w+#.-]*)\n([\s\S]*?)```/g; let m, n = 0;
    while ((m = re.exec(text))) {
      const lang = (m[1] || 'txt').toLowerCase(); const code = m[2]; const lines = code.split('\n').length;
      if (lines < 6 || code.length > 60000) continue;
      const ext = CODE_EXT[lang] || 'txt'; n++;
      const base = title.replace(/[^\w\- ]+/g, '').trim().slice(0, 32) || 'Code';
      const name = `${base}${n > 1 ? ' ' + n : ''}.${ext}`;
      state.artifacts = state.artifacts.filter((a) => a.name !== name);
      state.artifacts.unshift({ name, kind: 'code', lang, meta: `${lang.toUpperCase()} · ${lines} lines`, time: now(), code, gen: true });
      log(`Saved ${name} to Artifacts`);
    }
  }

  function openCode(code, lang, name, mode) {
    const l = (lang || '').toLowerCase(); const canPreview = l === 'html' || l === 'htm' || l === 'svg';
    const show = mode || (canPreview ? 'preview' : 'code');
    $('#lb-h').textContent = name || `${l || 'Code'} snippet`;
    $('#lbMeta').textContent = `${(l || 'text').toUpperCase()} · ${code.split('\n').length} lines${show === 'preview' ? ' · live preview (sandboxed)' : ''}`;
    const stage = $('#lbStage');
    if (show === 'preview') {
      const f = document.createElement('iframe'); f.className = 'code-preview'; f.title = 'Code preview';
      f.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups');
      f.srcdoc = l === 'svg' ? `<!doctype html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#fff">${code}</body>` : code;
      stage.replaceChildren(f);
    } else {
      stage.innerHTML = `<pre class="code-view"><code class="${l ? 'language-' + esc(l) : ''}">${esc(code)}</code></pre>`; highlight(stage);
    }
    const acts = $('#lbActions'); acts.innerHTML = '';
    const mk = (label, ico, fn, primary) => { const b = document.createElement('button'); b.type = 'button'; b.className = primary ? 'btn-primary' : 'btn-ghost'; b.innerHTML = icon(ico) + esc(label); b.onclick = fn; acts.append(b); };
    if (canPreview) mk(show === 'preview' ? 'View code' : 'Preview', show === 'preview' ? 'code' : 'play', () => openCode(code, l, name, show === 'preview' ? 'code' : 'preview'));
    mk('Copy', 'copy', () => copy(code, 'Code copied'));
    mk('Download', 'download', () => downloadText(code, name || `code.${CODE_EXT[l] || 'txt'}`), true);
    dock(true);
    if ($('#lightbox').hidden) openModal('lightbox');
  }
  /* On wide screens code opens beside the chat instead of on top of it. */
  const canDock = () => window.matchMedia('(min-width: 1180px)').matches;
  function dock(on) { const yes = !!on && canDock(); $('#lightbox').classList.toggle('dock', yes); document.body.classList.toggle('docked', yes); }
  function downloadText(text, name) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); toast(`Downloading ${name}`, 'download');
    } catch { toast('Download was blocked by the browser.', 'x'); }
  }
  function codeAction(btn) {
    const block = btn.closest('.code-block'); const code = $('code', block).textContent; const lang = block.dataset.lang;
    const name = `snippet.${CODE_EXT[lang] || 'txt'}`;
    if (btn.dataset.cb === 'copy') copy(code, 'Code copied');
    else if (btn.dataset.cb === 'download') downloadText(code, name);
    else openCode(code, lang, name, 'preview');
  }

  function setStreaming(on) {
    const b = $('#sendBtn');
    b.classList.toggle('stop', on); b.disabled = false;
    b.setAttribute('aria-label', on ? 'Stop generating' : 'Send message');
    b.innerHTML = icon(on ? 'stop' : 'up');
  }

  async function streamReply(holder, c, title, extra = {}) {
    const body = $('.body', holder);
    AI.ctrl = new AbortController(); setStreaming(true);
    let out = '', raw = '', fault = '', error = '', stopped = false, raf = 0;
    const paint = () => { raf = 0; body.innerHTML = md(out) + '<span class="caret"></span>'; scrollDown(true); };
    try {
      const stream = await openStream(c, AI.ctrl.signal);
      const reader = stream.getReader(); const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        raw += dec.decode(value, { stream: true });
        const bad = raw.indexOf('\u2063!');
        out = (bad < 0 ? raw : raw.slice(0, bad)).replace(/\u2063/g, '');
        if (bad >= 0) { fault = raw.slice(bad + 2); continue; }
        if (out && !raf) raf = requestAnimationFrame(paint);
      }
    } catch (e) {
      if (e.name === 'AbortError') stopped = true; else error = e.message || 'Something went wrong.';
    }
    if (fault && !stopped && !error) error = fault;
    if (raf) cancelAnimationFrame(raf);
    AI.ctrl = null; setStreaming(false);
    let html = md(out);
    if (stopped) html += '<p class="note">Stopped.</p>';
    if (error) html += `<div class="ai-error">${icon('x')}<span>${esc(error)}</span><button type="button" class="mini-btn" data-retry="1">${icon('right')}Try again</button></div>`;
    if (!out && !error && !stopped) html = '<p class="note">The model returned an empty reply. Try rephrasing your message.</p>';
    body.innerHTML = html; highlight(body); scrollDown(true);
    if (out) {
      const m = { role: 'ai', text: out, html: md(out) };
      if (extra.sources && extra.sources.length) m.sources = extra.sources;
      if (extra.doc && !error && !stopped) { m.doc = { title: window.CerevikDocs ? window.CerevikDocs.titleOf(out, title) : title }; saveDocArtifact(out, m.doc.title); }
      c.messages.push(m);
      decorateAI(holder, m); scrollDown(true);
      codeArtifacts(out, title);
      if (!stopped && !error) showBuild(out, title);
    }
    return { out, error };
  }

  // Opens the page the AI just built, running next to the chat.
  function showBuild(text, title) {
    if (state.sendAs !== 'code' || !canDock()) return;
    const m = /```(html|svg)\s*\n([\s\S]*?)```/i.exec(text);
    if (m) openCode(m[2], m[1], title, 'preview');
  }

  function retryLast() {
    const c = current(); if (!c) return;
    while (c.messages.length && c.messages[c.messages.length - 1].role === 'ai') c.messages.pop();
    const last = c.messages.pop(); if (!last) return;
    renderThread(); send(last.text, last.attach);
  }

  /* ---------------- Greeting ---------------- */
  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }
  function paintGreeting() { if (window.CerevikPro) window.CerevikPro.onView(); }

  /* ---------------- Admin gate ----------------
     The server checks the password and locks chat, search and images. Where
     there is no server (GitHub Pages, a local file) only a preview opens. */
  async function checkSession() {
    if (!/^https?:$/.test(location.protocol)) return { preview: true };
    try {
      const r = await fetch('/api/session', { cache: 'no-store' });
      if (r.status >= 500) return { error: 'The server did not answer. Reload the page to try again.' };
      if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return { preview: true };
      return await r.json();
    } catch { return { preview: true }; }
  }
  function showGate(info = {}) {
    closeAllOverlays(); $('#app').hidden = true; $('#gate').hidden = false;
    $('#gateForm').hidden = !!(info.preview || info.error); $('#gatePreview').hidden = !info.preview;
    $('#gateError').textContent = info.error || (info.configured === false ? 'No admin password is set yet. Add ADMIN_PASSWORD (12 or more characters) in your hosting settings, then redeploy.' : '');
    if (!$('#gateForm').hidden) setTimeout(() => $('#gateUser').focus(), 30);
  }
  function enter(preview) {
    AI.preview = !!preview; AI.admin = !preview; AI.checked = false;
    $('#gate').hidden = true; $('#gatePass').value = '';
    openApp(); checkBackend();
  }
  async function signIn(e) {
    e.preventDefault(); const b = $('#gateGo'); const err = $('#gateError'); err.textContent = ''; b.disabled = true;
    try {
      const r = await fetch('/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: $('#gateUser').value.trim(), password: $('#gatePass').value }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.admin) enter(false); else { err.textContent = j.error || 'Could not sign in. Try again.'; $('#gatePass').select(); }
    } catch { err.textContent = 'Could not reach the server. Check your connection and try again.'; }
    b.disabled = false;
  }
  async function signOut() {
    if (AI.preview) { showGate({ preview: true }); return; }
    try { const r = await fetch('/api/session', { method: 'DELETE' }); if (!r.ok) throw new Error(); } catch { toast('Could not sign out. Check your connection.', 'x'); return; }
    AI.admin = false; AI.backend = null; AI.key = null; showGate({ configured: true });
  }
  async function start() {
    const s = await checkSession();
    if (s.admin) enter(false); else showGate(s);
  }
  function openApp() {
    state.skin = 'pro'; $('#app').hidden = false;
    applyBrand(); paintGreeting(); paintModel(); paintStudio();
    window.CerevikPro.onView();
  }

  /* ---------------- Studio modes: chat, image, code, document ---------------- */
  const STUDIO = {
    chat: { ico: 'spark', label: 'Chat', hint: 'Ask anything, or describe a task…' },
    image: { ico: 'image', label: 'Image', hint: 'Describe the image you want to see…' },
    code: { ico: 'code', label: 'Code', hint: 'Describe the app, page or script to build, or paste code to fix…' },
    doc: { ico: 'file', label: 'Document', hint: 'Describe the document: what it is, who it is for, key points…' },
  };
  function setStudio(id) { if (!STUDIO[id]) return; state.studio = id; paintStudio(); $('#prompt').focus({ preventScroll: true }); }
  function paintStudio() {
    $$('[data-studio]').forEach((b) => { const on = b.dataset.studio === state.studio; b.setAttribute('aria-pressed', on); });
    $('#prompt').placeholder = STUDIO[state.studio].hint;
    const o = $('#shotOpts'); o.hidden = state.studio !== 'image'; if (o.hidden) return;
    const s = state.shot; const chip = (k, v, label) => `<button type="button" class="opt" data-shot="${k}:${v}" aria-pressed="${String(s[k]) === String(v)}">${label}</button>`;
    o.innerHTML = `<span class="opt-set" role="group" aria-label="Shape">${Object.entries(SHAPES).map(([k, v]) => chip('shape', k, `<i class="shape ${k}"></i>${v[2]}`)).join('')}</span>
      <span class="opt-set" role="group" aria-label="How many">${[1, 2, 4].map((n) => chip('n', n, `${n}×`)).join('')}</span>
      <span class="opt-set" role="group" aria-label="Look">${Object.keys(LOOKS).map((k) => chip('look', k, k === 'Any' ? 'Any look' : k)).join('')}</span>`;
  }

  function relTime(t) {
    const s = Math.max(0, (now() - t) / 1000);
    if (s < 90) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    const d = Math.round(s / 86400);
    return d === 1 ? 'yesterday' : `${d} days ago`;
  }
  const projectById = (id) => (state.projects || []).find((p) => p.id === id);
  function recentRow(c) {
    const proj = c.projectId && projectById(c.projectId);
    const active = c.id === state.current && state.section === 'chat';
    return `<div class="recent-row${active ? ' active' : ''}" data-row="${c.id}">
      <button class="recent${active ? ' active' : ''}" data-convo="${c.id}"><b>${c.pinned ? icon('pin', 'pin-ico') : ''}${esc(c.title)}</b><small>${relTime(c.updated)}${proj ? ` · ${esc(proj.title)}` : ''}</small></button>
      <button class="recent-more" data-convo-menu="${c.id}" aria-label="Options for ${esc(c.title)}" aria-haspopup="menu" title="Pin, move, archive or delete">${icon('more')}</button>
    </div>`;
  }
  function renderRecents() {
    const q = $('#recentSearch').value.trim().toLowerCase();
    const match = (c) => !q || c.title.toLowerCase().includes(q) || c.messages.some((m) => (m.text || '').toLowerCase().includes(q));
    const sorted = state.convos.slice().sort((a, b) => b.updated - a.updated);
    const archivedCount = sorted.filter((c) => c.archived).length;
    if (state.showArchived && !archivedCount) state.showArchived = false;
    let html = '';
    if (state.showArchived) {
      const list = sorted.filter((c) => c.archived && match(c));
      html = `<button class="recents-back" data-action="hide-archived">${icon('left')}<span>Archived chats</span><small>${archivedCount}</small></button>`
        + (list.length ? list.map(recentRow).join('') : '<p class="recents-empty">No archived chats match that search.</p>');
    } else {
      const live = sorted.filter((c) => !c.archived && match(c));
      const pinned = live.filter((c) => c.pinned), rest = live.filter((c) => !c.pinned);
      if (pinned.length) html += `<p class="recents-group">${icon('pin')}Pinned</p>` + pinned.map(recentRow).join('');
      if (pinned.length && rest.length) html += '<p class="recents-group">Recent</p>';
      html += rest.map(recentRow).join('');
      if (!live.length) html = `<p class="recents-empty">${q ? 'No chats match that search.' : 'Your chats will show up here.'}</p>`;
      if (archivedCount) html += `<button class="recents-archived" data-action="show-archived">${icon('archive')}<span>Archived</span><small>${archivedCount}</small></button>`;
    }
    $('#recents').innerHTML = html;
    $('#artifactCount').textContent = state.artifacts.length || '';
    proView();
  }

  /* Conversation actions: pin, move to project, archive, delete */
  const convo = (id) => state.convos.find((c) => c.id === id);
  function afterConvoChange() { save(); renderRecents(); if (state.section === 'projects') renderSection('projects'); }
  function leaveIfOpen(id) { if (state.current === id) newChat(); }
  function convoMenu(btn) {
    const c = convo(btn.dataset.convoMenu); if (!c) return;
    const proj = c.projectId && projectById(c.projectId);
    const main = () => c.archived
      ? `<p class="pop-title">${esc(c.title)}</p>
         <button class="pop-item" data-pick="unarchive">${icon('archive')}<span><b>Unarchive</b><small>Move back to Recents</small></span></button>
         <div class="pop-sep"></div>
         <button class="pop-item danger" data-pick="delete">${icon('trash')}<span><b>Delete</b><small>Remove this chat for good</small></span></button>`
      : `<p class="pop-title">${esc(c.title)}</p>
         <button class="pop-item" data-pick="pin">${icon('pin')}<span><b>${c.pinned ? 'Unpin' : 'Pin'}</b><small>${c.pinned ? 'Return to the Recent list' : 'Keep it at the top of Recents'}</small></span></button>
         <button class="pop-item" data-pick="move">${icon('move')}<span><b>Move to project</b><small>${proj ? `In ${esc(proj.title)}` : 'Group it with related work'}</small></span>${icon('right', 'chk')}</button>
         <button class="pop-item" data-pick="archive">${icon('archive')}<span><b>Archive</b><small>Hide from Recents, keep the history</small></span></button>
         <div class="pop-sep"></div>
         <button class="pop-item danger" data-pick="delete">${icon('trash')}<span><b>Delete</b><small>Remove this chat for good</small></span></button>`;
    const moveHTML = () => `<button class="pop-item pop-back" data-pick="back">${icon('left')}<span><b>Move to project</b></span></button><div class="pop-sep"></div>`
      + state.projects.map((p) => `<button class="pop-item" data-pick="to:${p.id}">${icon('folder')}<span><b>${esc(p.title)}</b></span>${c.projectId === p.id ? icon('check', 'chk') : ''}</button>`).join('')
      + `<button class="pop-item" data-pick="newproj">${icon('plus')}<span><b>New project</b><small>Create one and move this chat into it</small></span></button>`
      + (c.projectId ? `<div class="pop-sep"></div><button class="pop-item" data-pick="noproj">${icon('x')}<span><b>Remove from project</b></span></button>` : '');
    const confirmHTML = () => `<div class="pop-confirm"><b>Delete “${esc(c.title)}”?</b><small>The chat and its messages are removed from this browser. This can't be undone.</small>
      <div class="pop-confirm-actions"><button class="btn-ghost" data-pick="cancel">Cancel</button><button class="btn-danger" data-pick="confirm-delete">${icon('trash')}Delete</button></div></div>`;
    const pop = $('#popover');
    const swap = (html) => { pop.innerHTML = html; const f = $('[data-pick]', pop); f && f.focus(); return 'keep'; };
    popover(btn, main(), (v) => {
      if (v === 'cancel') return undefined;
      if (v === 'back') return swap(main());
      if (v === 'move') return swap(moveHTML());
      if (v === 'delete') return swap(confirmHTML());
      if (v === 'pin') { c.pinned = !c.pinned; toast(c.pinned ? 'Chat pinned' : 'Chat unpinned', 'pin'); log(`${c.pinned ? 'Pinned' : 'Unpinned'} "${c.title}"`); }
      else if (v.startsWith('to:')) { const p = projectById(v.slice(3)); c.projectId = p.id; toast(`Moved to ${p.title}`, 'move'); log(`Moved "${c.title}" to ${p.title}`); }
      else if (v === 'newproj') { const p = addProject(true); c.projectId = p.id; toast(`Moved to ${p.title}`, 'move'); log(`Moved "${c.title}" to new project ${p.title}`); }
      else if (v === 'noproj') { c.projectId = null; toast('Removed from project', 'move'); }
      else if (v === 'archive') {
        c.archived = true; c.pinned = false; leaveIfOpen(c.id); log(`Archived "${c.title}"`);
        toast('Chat archived', 'archive', { label: 'Undo', run: () => { c.archived = false; afterConvoChange(); } });
      } else if (v === 'unarchive') { c.archived = false; toast('Chat restored to Recents', 'archive'); log(`Unarchived "${c.title}"`); }
      else if (v === 'confirm-delete') {
        const idx = state.convos.indexOf(c); state.convos.splice(idx, 1); leaveIfOpen(c.id); log(`Deleted "${c.title}"`);
        toast('Chat deleted', 'trash', { label: 'Undo', run: () => { state.convos.splice(idx, 0, c); afterConvoChange(); } });
      }
      afterConvoChange();
    });
  }

  const SECTIONS = {
    images: { title: 'Images', icon: 'image', desc: 'Every image and clip you have made here.', action: 'New image', run: () => { newChat(); setStudio('image'); },
      items: () => artCards(state.artifacts.filter((a) => a.media)) },
    code: { title: 'Code', icon: 'code', desc: 'Pages, apps and scripts the AI has written. Open one to run it, copy it or download it.', action: 'Build something', run: () => { newChat(); setStudio('code'); },
      items: () => artCards(state.artifacts.filter((a) => a.code)) },
    projects: { title: 'Projects', icon: 'folder', desc: 'Group chats, files and instructions so the agent keeps context for a piece of work.', action: 'New project', run: () => addProject(),
      items: () => state.projects.map((p) => {
        const chats = state.convos.filter((c) => c.projectId === p.id && !c.archived);
        return Object.assign({}, p, chats.length ? { text: `${chats.map((c) => c.title).slice(0, 3).join(', ')}${chats.length > 3 ? '…' : ''}`, pill: ['on', `${chats.length} chat${chats.length > 1 ? 's' : ''}`] } : {});
      }) },
    artifacts: { title: 'Library', icon: 'grid', desc: 'Everything you have made: documents, images, clips and code.', action: 'Create in chat', run: () => newChat(),
      items: () => artCards(state.artifacts) },
  };
  function artCards(list) {
    return list.map((a) => ({ code: a.code, lang: a.lang, doc: a.doc, ico: { png: 'image', webm: 'video', code: 'code' }[a.kind] || 'file', title: a.name, text: a.meta, foot: relTime(a.time), id: a.name, media: a.media }));
  }
  state.projects = store.get('projects', null) || [];

  function showSection(id) {
    state.section = id;
    const isChat = id === 'chat';
    $('#chatView').hidden = !isChat;
    $('#sectionView').hidden = isChat;
    $$('.nav [data-section]').forEach((b) => b.classList.toggle('active', b.dataset.section === id));
    if (!isChat) renderSection(id);
    renderRecents();
    closeNav();
  }
  const proView = () => { if (window.CerevikPro) window.CerevikPro.onView(); };

  function renderSection(id, flash) {
    const s = SECTIONS[id];
    const items = s.items();
    const cards = items.map((it, i) => {
      const tag = it.toggle ? 'div' : 'button';
      return `<${tag} class="card${flash && it.id === flash ? ' flash' : ''}" style="animation-delay:${i * 40}ms" data-card="${i}">
        ${it.media ? `<div class="card-thumb" data-thumb="${esc(JSON.stringify(it.media))}">${it.media.kind === 'video' ? '<span class="pl-badge">▶ 0:06</span>' : ''}</div>` : ''}
        <div class="card-top"><span class="card-ico ${it.c || 'c1'}">${icon(it.ico)}</span><h3>${esc(it.title)}</h3></div>
        <p>${esc(it.text)}</p>
        <div class="card-foot"><span>${esc(it.foot || '')}</span>
          ${it.pill ? `<span class="pill ${it.pill[0]}">${esc(it.pill[1])}</span>` : ''}
          ${it.toggle ? `<button class="switch" role="switch" aria-checked="${!!it.on}" aria-label="Turn ${esc(it.title)} ${it.on ? 'off' : 'on'}" data-toggle="${i}"></button>` : ''}
          ${it.avatars ? `<span class="avatars">${it.avatars.map(([n, c]) => `<span style="background:${c}">${n}</span>`).join('')}</span>` : ''}
        </div>
      </${tag}>`;
    }).join('');
    $('#sectionInner').innerHTML = `
      <div class="sec-head">
        <span class="sec-ico">${icon(s.icon)}</span>
        <div class="sec-title"><h1>${s.title}</h1><p>${esc(s.desc)}</p>
          <div class="sec-meta"><span>${items.length} item${items.length === 1 ? '' : 's'}</span></div></div>
        <button class="btn-primary" data-sec-action>${icon('plus')}${esc(s.action)}</button>
      </div>
      <div class="cards">${cards || `<div class="empty-sec"><span class="logo" data-logo="54"></span><b>Nothing here yet</b><p>${esc(s.desc)}</p></div>`}</div>`;
    paintLogos($('#sectionInner'));
    $('#sectionInner [data-sec-action]').onclick = s.run;
    $$('#sectionInner [data-thumb]').forEach((el) => {
      try { const m = JSON.parse(el.dataset.thumb); const ph = canvasFor(m, 480, 270, .25); el.prepend(ph);
        if (AI_MEDIA && m.kind === 'image') getImage(m, 0).then((u) => { const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onload = () => ph.replaceWith(im); im.src = u; }, () => {}); } catch { /* bad thumb spec */ }
    });
    $$('#sectionInner [data-toggle]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const it = items[+b.dataset.toggle]; it.on = !it.on;
      b.setAttribute('aria-checked', it.on);
      toast(`${it.title} turned ${it.on ? 'on' : 'off'}`);
      log(`${it.title} ${it.on ? 'enabled' : 'disabled'}`);
    }));
    $$('#sectionInner button.card').forEach((c) => c.addEventListener('click', () => {
      const it = items[+c.dataset.card];
      if (id !== 'projects') { if (it.media) openLightbox(it.media); else if (it.doc) openDoc(it); else if (it.code) openCode(it.code, it.lang, it.title); }
      else { newChat(); state.newIn = it.id; $('#prompt').value = ''; autosize(); $('#prompt').focus(); }
    }));
  }

  function addProject(silent) {
    const n = state.projects.length + 1;
    const p = { id: 'p-' + now().toString(36), ico: 'folder', c: ['c1', 'c2', 'c3', 'c4'][n % 4], title: `New project ${n}`, text: 'Chats you start here stay together', foot: 'Created just now' };
    state.projects.unshift(p); save();
    if (!silent) { renderSection('projects'); toast('Project created'); log(`Created project "${p.title}"`); }
    return p;
  }
  function openNav() { $('#app').classList.add('nav-open'); }
  function closeNav() { $('#app').classList.remove('nav-open'); }
  function toggleSidebar() {
    if (window.matchMedia('(max-width: 860px)').matches) { closeNav(); return; }
    const app = $('#app');
    app.classList.toggle('collapsed');
    store.set('collapsed', app.classList.contains('collapsed'));
  }

  /* ---------------- Chat ---------------- */
  const current = () => state.convos.find((c) => c.id === state.current);

  function newChat() {
    state.newIn = null; closeModals(); state.studio = 'chat'; paintStudio();
    if (window.CerevikPro) window.CerevikPro.beforeNewChat();
    state.current = null;
    state.attachments = [];
    renderAttachments();
    showSection('chat');
    renderThread();
    $('#prompt').focus({ preventScroll: true });
  }
  function openConvo(id) {
    state.current = id; closeModals(); state.studio = (current() && current().studio) || 'chat'; paintStudio();
    if (window.CerevikPro) window.CerevikPro.onOpenConvo(current());
    showSection('chat');
    renderThread();
  }
  function renderThread() {
    const c = current();
    const empty = !c || !c.messages.length;
    $('#chatView').classList.toggle('empty', empty);
    const th = $('#thread');
    th.innerHTML = '';
    if (c) c.messages.forEach((m) => th.append(msgEl(m)));
    applyBrand();
    paintLogos(th);
    hydrateMedia(th);
    highlight(th);
    if (empty) $('#chatScroll').scrollTo({ top: 0 }); else scrollDown(true);
    renderRecents();
  }
  function msgEl(m) {
    const el = document.createElement('div');
    el.className = 'msg ' + m.role;
    if (m.role === 'user') {
      const atts = (m.files || []).map((f) => `<span class="att">${icon('clip')}<span>${esc(f)}</span></span>`).join('');
      el.innerHTML = `<div class="bubble">${esc(m.text)}${atts ? `<div class="attachments att-row">${atts}</div>` : ''}</div>`;
    } else {
      el.innerHTML = `<span class="avatar"><span class="logo" data-logo="28"></span></span><div class="body">${m.html || ''}</div>`;
      decorateAI(el, m);
    }
    el.style.animation = 'none';
    return el;
  }
  function scrollDown(instant) {
    const sc = $('#chatScroll');
    sc.scrollTo({ top: sc.scrollHeight, behavior: instant || reduced ? 'auto' : 'smooth' });
  }

  function mediaIntent(text) {
    const t = text.toLowerCase();
    if (state.sendAs === 'image') return /\b(video|clip|animation)\b/.test(t) ? 'video' : 'image';
    if (state.sendAs === 'code' || state.sendAs === 'doc') return null;
    if (/\b(code|html|css|javascript|python|php|react|component|function|script|website|web page|webpage|landing page|app|api|sql)\b/.test(t)) return null;
    const verb = /\b(generate|create|make|draw|render|design|paint|produce|show me|give me|imagine)\b/.test(t);
    if (/\b(video|clip|animation|animate|movie|footage|reel)\b/.test(t) && (verb || /^\s*(a |an )?(\d+[- ]?second )?(video|clip|animation)\b/.test(t))) return 'video';
    if (/\b(image|images|picture|photo|illustration|drawing|wallpaper|artwork|poster|logo|painting|portrait)\b/.test(t) && verb) return 'image';
    if (/^\s*(draw|paint|imagine)\b/.test(t) || /^\s*(an? )?(image|picture|photo|illustration|poster|logo) of\b/.test(t)) return 'image';
    return null;
  }
  function docIntent(text) {
    const t = text.toLowerCase();
    if (state.sendAs === 'doc') return 'both';
    if (state.sendAs === 'code' || state.sendAs === 'image') return null;
    if (mediaIntent(text)) return null;
    const fmt = /\bpdf\b/.test(t) ? 'pdf' : /\b(word|docx|ms word)\b/.test(t) ? 'docx' : null;
    const verb = /\b(create|make|generate|write|draft|prepare|export|save|turn|convert|produce|give me|build|compose)\b/.test(t);
    const noun = /\b(document|doc|report|proposal|letter|contract|memo|resume|cv|invoice|quotation|policy|sop|agreement|minutes|brief|essay|handbook|guide|certificate|summary|plan|notice|manual)\b/.test(t);
    return (fmt && (verb || noun)) || (verb && noun) ? (fmt || 'both') : null;
  }
  function searchIntent(text) {
    const t = text.toLowerCase().trim();
    if (state.sendAs === 'code') return false;
    if (mediaIntent(text) || docIntent(text) && !/\b(search|look ?up|research)\b/.test(t)) return false;
    return /^(who|what) (is|was|are|were)\s+(?!the (best|difference|meaning) )\S/.test(t) || /\b(search( the web| online)?|look ?up|google|find (info|information|out about)|tell me about|research|latest news|news about|biography|bio of|profile of|what do you know about)\b/.test(t);
  }
  function sampleDoc(text) {
    const topic = text.replace(/^(please\s+)?(create|make|generate|write|draft|prepare|give me|build|compose)\s+(me\s+)?(a|an|the)?\s*/i, '').replace(/\s*(as|in|into)\s+(a\s+)?(pdf|word|docx)( and (pdf|word|docx))?( files?| documents?)?\.?$/i, '').replace(/[.?!]+$/, '').trim() || 'Document';
    const title = topic.charAt(0).toUpperCase() + topic.slice(1, 80);
    return `# ${title}\n\nPrepared by ${state.brand.name} on ${new Date().toLocaleDateString('en-PH', { day: 'numeric', month: 'long', year: 'numeric' })}.\n\n## Summary\n\nThis is a sample document created in offline preview. Once an AI is connected, it writes the full content for "${topic}".\n\n## Key points\n\n- The goal and who this document is for\n- The main facts, figures and decisions\n- Risks, open questions and how to handle them\n\n## Details\n\n| Item | Owner | Due |\n|---|---|---|\n| First draft | You | This week |\n| Review | Team lead | Next week |\n| Final version | You | End of month |\n\n## Next steps\n\n1. Add your own details to each section\n2. Share it for review\n3. Download the final version as PDF or Word`;
  }

  /* Reply extras: export bar, document card and sources */
  function sourcesHTML(list) {
    if (!list || !list.length) return '';
    return `<div class="sources"><span class="src-label">${icon('search')}Sources</span>${list.map((r, i) => `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" title="${esc(r.title)}"><b>${i + 1}</b>${esc(r.title.slice(0, 48))}<small>${esc(r.source || '')}</small></a>`).join('')}</div>`;
  }
  function docCardHTML(title) {
    return `<div class="doc-card"><span class="dc-ico">${icon('file')}</span><span class="dc-text"><b>${esc(title)}</b><small>Ready to download</small></span><span class="dc-acts"><button type="button" class="dc-btn pdf" data-export="pdf">${icon('download')}PDF</button><button type="button" class="dc-btn word" data-export="docx">${icon('download')}Word</button></span></div>`;
  }
  function msgActionsHTML() {
    return `<div class="msg-actions"><button type="button" data-msgact="copy" title="Copy the reply">${icon('copy')}<span>Copy</span></button><button type="button" data-export="pdf" title="Download this reply as a PDF">${icon('file')}<span>PDF</span></button><button type="button" data-export="docx" title="Download this reply as a Word document">${icon('file')}<span>Word</span></button></div>`;
  }
  function decorateAI(el, m) {
    const body = $('.body', el); const text = m.text || htmlToText(m.html);
    el._md = text; el._title = m.doc ? m.doc.title : '';
    if (!text || (m.html || '').includes('media-slot')) return;
    if (m.sources) body.insertAdjacentHTML('beforeend', sourcesHTML(m.sources));
    if (m.doc) body.insertAdjacentHTML('beforeend', docCardHTML(m.doc.title));
    body.insertAdjacentHTML('beforeend', msgActionsHTML());
  }
  function saveDocArtifact(md2, title) {
    const name = `${title.replace(/[\\/:*?"<>|]+/g, '').slice(0, 60)}.pdf`;
    state.artifacts = state.artifacts.filter((a) => a.name !== name);
    state.artifacts.unshift({ name, kind: 'pdf', meta: 'Document · PDF and Word', time: now(), doc: md2, gen: true });
    log(`Created ${name}`);
  }
  async function exportDoc(kind, md2, title) {
    if (!window.CerevikDocs) { toast('Document export is not available.', 'x'); return; }
    try { toast(kind === 'pdf' ? 'Creating PDF…' : 'Creating Word document…', 'file'); const name = await window.CerevikDocs.save(kind, md2, title || undefined); toast(`Downloaded ${name}`, 'download'); log(`Downloaded ${name}`); }
    catch (e) { toast(e.message || 'Could not create the file.', 'x'); }
  }
  function openDoc(a) {
    dock(false);
    $('#lb-h').textContent = a.name.replace(/\.pdf$/, '');
    $('#lbMeta').textContent = 'Document · download as PDF or Word';
    $('#lbStage').innerHTML = `<div class="doc-preview">${md(a.doc)}</div>`;
    const acts = $('#lbActions'); acts.innerHTML = '';
    const title = window.CerevikDocs ? window.CerevikDocs.titleOf(a.doc, a.name) : a.name;
    [['Copy text', 'copy', () => copy(a.doc, 'Text copied')], ['Word', 'download', () => exportDoc('docx', a.doc, title)], ['PDF', 'download', () => exportDoc('pdf', a.doc, title), true]].forEach(([l, i, fn, pr]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = pr ? 'btn-primary' : 'btn-ghost'; b.innerHTML = icon(i) + esc(l); b.onclick = fn; acts.append(b);
    });
    openModal('lightbox');
  }

  function makeReply(text, files) {
    const t = text.toLowerCase();
    const intent = mediaIntent(text);
    const wantsVideo = intent === 'video', wantsImage = intent === 'image';
    if ((wantsVideo && !state.prefs.capVideo) || (wantsImage && !state.prefs.capImages)) {
      return [{ type: 'note', text: `${wantsVideo ? 'Video' : 'Image'} generation is turned off. Turn it on in Settings → Capabilities.` }];
    }
    if (wantsVideo || wantsImage) {
      const spec = { kind: wantsVideo ? 'video' : 'image', prompt: text, seed: Gen.hash(text + now()), ...(wantsVideo ? {} : { n: state.shot.n, shape: state.shot.shape, look: state.shot.look, via: AI.backend && AI.backend.images ? 'openai' : 'free' }) };
      fresh.add(spec.seed);
      const name = Gen.title(text);
      const B2 = [];
      if (wantsVideo) {
        B2.push({ type: 'p', text: 'A 6-second clip: one AI picture with slow camera movement. You can pause it or download it.' });
        B2.push({ type: 'media', spec, label: 'Generating video', steps: ['Reading prompt', 'Building storyboard', 'Rendering 180 frames', 'Encoding preview'] });
        B2.push({ type: 'meta', items: ['960 × 540 preview', '30 fps', '6 s loop', `seed ${spec.seed}`] });
        B2.push({ type: 'file', name: name + '.webm', kind: 'webm', meta: 'Video · 6 s · 1280 × 720 · saved to Library', media: spec });
      } else {
        const many = spec.n > 1 ? `${spec.n} versions` : '1 version';
        B2.push({ type: 'media', spec, label: 'Making your image', steps: ['Reading your description', 'Setting up the scene'] });
        B2.push({ type: 'meta', items: [many, SHAPES[spec.shape][2], ...(spec.look !== 'Any' ? [spec.look] : []), spec.via === 'openai' ? AI.backend.images.model : 'Free image service'] });
        B2.push({ type: 'file', name: name + '.png', kind: 'png', meta: `Image · ${many} · saved to Library`, media: spec });
      }
      return B2;
    }
    if (state.sendAs === 'code') return [{ type: 'md', text: SAMPLE_BUILD }];
    return [{ type: 'note', text: AI.preview ? 'This is the design preview, so no AI is connected and there is no real reply. Once the app is on its server with an API key, the answer appears here as it is written.' : 'No AI engine is connected yet. Add an API key in your hosting settings, or choose Use your own model in the model menu.' }];
  }
  const SAMPLE_BUILD = 'This is a **built-in sample**, not a reply to your message. It shows how code will look: the page runs in the panel, and you can copy or download it.\n\n```html\n<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Focus timer</title>\n<style>\n  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #04140f; color: #e8fff8; font: 16px/1.5 system-ui, sans-serif; }\n  main { text-align: center; }\n  #time { font-size: 84px; font-weight: 700; font-variant-numeric: tabular-nums; color: #7ff0d2; }\n  button { font: inherit; font-weight: 700; padding: 12px 26px; margin: 4px; border: 0; border-radius: 22px 8px; background: #50dab9; color: #03110d; cursor: pointer; }\n  button + button { background: #12392e; color: #d6fff3; }\n</style>\n</head>\n<body>\n<main>\n  <p>Focus timer</p>\n  <div id="time">25:00</div>\n  <button id="go">Start</button><button id="reset">Reset</button>\n</main>\n<script>\n  let left = 1500, timer = null;\n  const time = document.getElementById("time"), go = document.getElementById("go");\n  const show = () => { time.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0"); };\n  const stop = () => { clearInterval(timer); timer = null; go.textContent = "Start"; };\n  go.onclick = () => { if (timer) return stop(); go.textContent = "Pause"; timer = setInterval(() => { if (left > 0) left--; else stop(); show(); }, 1000); };\n  document.getElementById("reset").onclick = () => { stop(); left = 1500; show(); };\n</script>\n</body>\n</html>\n```';

  function blockHTML(b) {
    switch (b.type) {
      case 'p': return `<p>${esc(b.text)}</p>`;
      case 'md': return md(b.text);
      case 'note': return `<p class="note">${esc(b.text)}</p>`;
      case 'list': return `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
      case 'media': return `<div class="media-slot" data-media="${esc(JSON.stringify(b.spec))}"></div>`;
      case 'meta': return `<p class="gen-meta">${b.items.map((i) => `<span>${esc(i)}</span>`).join('')}</p>`;
      case 'file': return `<div class="file-card"><span class="fc-ico ${b.kind}">${icon({ xlsx: 'sheet', png: 'image', webm: 'video' }[b.kind] || 'file')}</span><span class="fc-text"><b>${esc(b.name)}</b><small>${esc(b.meta)}</small></span><button class="fc-open" data-artifact="${esc(b.name)}">Open</button></div>`;
      case 'table': return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${Array.isArray(c) ? `<span class="pill ${c[0]}">${esc(c[1])}</span>` : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      case 'files': return `<ul class="flist">${b.items.map((f) => `<li>${icon(/\/$/.test(f.name) ? 'folder' : 'file')}<span>${esc(f.name)}</span><small>${esc(f.size || '')}</small></li>`).join('')}</ul>`;
      default: return '';
    }
  }

  async function send(raw, reAttach) {
    if (AI.ctrl) { AI.ctrl.abort(); return; }
    const text = (raw ?? $('#prompt').value).trim();
    if (!text || state.busy) return;
    state.busy = true; state.sendAs = state.studio;
    $('#sendBtn').disabled = true;
    let c = current();
    if (!c) {
      c = { id: 'c-' + now().toString(36), title: text.length > 42 ? text.slice(0, 40) + '…' : text, updated: now(), messages: [], projectId: state.newIn || null, role: window.CerevikPro ? window.CerevikPro.roleId() : undefined };
      state.convos.unshift(c);
      state.current = c.id;
    }
    const attach = reAttach || state.attachments.map((f) => ({ name: f.name, text: f.text || '' }));
    const files = attach.map((f) => f.name);
    c.messages.push({ role: 'user', text, files, attach: attach.length ? attach : undefined });
    c.updated = now(); c.studio = state.studio; state.newIn = null;
    state.attachments = []; renderAttachments();
    $('#prompt').value = ''; autosize();
    renderThread();
    log(`Message sent (${state.mode} mode${state.auto ? ', auto-approve' : ''})`);

    // Typing indicator
    const holder = document.createElement('div');
    holder.className = 'msg ai';
    holder.innerHTML = `<span class="avatar"><span class="logo" data-logo="28"></span></span><div class="body"><span class="typing" aria-label="Thinking"><i></i><i></i><i></i></span></div>`;
    $('#thread').append(holder); paintLogos(holder); scrollDown();
    const wantDoc = docIntent(text);
    let sources = [];
    AI.webContext = '';
    if (aiAvailable() && !mediaIntent(text) && AI.backend && (searchIntent(text) || (state.prefs.capWeb && !wantDoc))) {
      $('.body', holder).innerHTML = `<span class="web-step">${icon('search')}Searching the web…</span>`;
      try {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
        const r = await fetch(`/api/search?q=${encodeURIComponent(text.slice(0, 300))}`, { signal: ctl.signal }); clearTimeout(tm);
        const j = r.ok ? await r.json() : null;
        sources = (j && j.results) || [];
        if (sources.length) {
          AI.webContext = `Web results for the user's latest message (search: "${j.query}"). Base facts on these, cite them inline as [1], [2] and so on, and say so if they do not answer the question:\n\n${sources.map((s, i) => `[${i + 1}] ${s.title} (${s.source}, ${s.url})\n${s.snippet}`).join('\n\n')}`;
          log(`Web search: ${sources.length} results for "${j.query}"`);
        } else log('Web search: no results');
      } catch { log('Web search failed'); }
      $('.body', holder).innerHTML = `${sources.length ? `<span class="web-step done">${icon('check')}Found ${sources.length} source${sources.length === 1 ? '' : 's'}</span>` : ''}<span class="typing" aria-label="Thinking"><i></i><i></i><i></i></span>`;
    }
    if (aiAvailable() && !mediaIntent(text)) {
      const { out } = await streamReply(holder, c, c.title, { sources, doc: !!wantDoc });
      AI.webContext = '';
      c.updated = now(); save(); renderRecents();
      if (out && state.voice && 'speechSynthesis' in window) {
        try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(htmlToText(md(out.replace(/```[\s\S]*?```/g, ' (code) '))).slice(0, 1500))); } catch { /* speech unavailable */ }
      }
      state.busy = false; $('#sendBtn').disabled = false;
      return;
    }
    await sleep(reduced ? 50 : 650 + Math.random() * 500);

    if (wantDoc) {
      const docMd = sampleDoc(text);
      const m = { role: 'ai', text: docMd, html: '<p class="note">This is a sample layout, because no AI is connected. The PDF and Word downloads below work.</p>' + md(docMd), doc: { title: window.CerevikDocs ? window.CerevikDocs.titleOf(docMd) : 'Document' } };
      const body0 = $('.body', holder); body0.innerHTML = m.html; decorateAI(holder, m);
      c.messages.push(m); c.updated = now(); saveDocArtifact(docMd, m.doc.title); save(); renderRecents(); scrollDown(true);
      state.busy = false; $('#sendBtn').disabled = false;
      return;
    }
    const blocks = makeReply(text, files);
    const body = $('.body', holder);
    body.innerHTML = '';
    for (const b of blocks) {
      if ((b.type === 'p') && !reduced && state.prefs.streamReplies) {
        const p = document.createElement('p'); p.className = 'caret'; body.append(p);
        for (let i = 0; i <= b.text.length; i += 3) { p.textContent = b.text.slice(0, i); if (i % 30 === 0) scrollDown(true); await sleep(10); }
        p.textContent = b.text; p.classList.remove('caret');
      } else if (b.type === 'media') {
        const prog = document.createElement('div'); prog.className = 'gen-progress';
        prog.innerHTML = `<div class="gp-top"><span>${esc(b.label)}</span><span>0%</span></div><div class="gp-bar"><i></i></div><small>${esc(b.steps[0])}…</small>`;
        body.append(prog); scrollDown(true);
        const total = reduced ? 1 : 8;
        for (let i = 1; i <= total; i++) {
          const pct = Math.round((i / total) * 100);
          $('.gp-top span:last-child', prog).textContent = pct + '%';
          $('.gp-bar i', prog).style.width = pct + '%';
          $('small', prog).textContent = b.steps[Math.min(b.steps.length - 1, Math.floor((i / total) * b.steps.length))] + '…';
          await sleep(reduced ? 0 : 70 + Math.random() * 50);
        }
        prog.outerHTML = blockHTML(b);
        hydrateMedia(body);
      } else {
        body.insertAdjacentHTML('beforeend', blockHTML(b));
        await sleep(reduced ? 0 : 120);
      }
      scrollDown(true);
    }
    highlight(body);
    const html = blocks.map(blockHTML).join('');
    const codeMd = blocks.find((b) => b.type === 'md');
    c.messages.push({ role: 'ai', html });
    if (codeMd) showBuild(codeMd.text, 'Focus timer (sample)');
    c.updated = now();
    blocks.filter((b) => b.type === 'file').forEach((b) => {
      state.artifacts = state.artifacts.filter((a) => a.name !== b.name);
      state.artifacts.unshift({ name: b.name, kind: b.kind, meta: b.meta.split(' · saved')[0], time: now(), media: b.media, gen: true });
      log(`Created ${b.name}`);
    });
    save(); renderRecents();
    if (state.voice && 'speechSynthesis' in window) {
      try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(blocks.filter((b) => b.type === 'p').map((b) => b.text).join(' '))); } catch { /* speech unavailable */ }
    }
    state.busy = false;
    $('#sendBtn').disabled = false;
  }

  function autosize() {
    const ta = $('#prompt');
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
  }

  function renderAttachments() {
    const box = $('#attachments');
    box.hidden = !state.attachments.length;
    box.innerHTML = state.attachments.map((f, i) => `<span class="att">${icon('clip')}<span>${esc(f.name)}</span><button type="button" data-rm="${i}" aria-label="Remove ${esc(f.name)}">${icon('x')}</button></span>`).join('');
  }

  /* ---------------- Model setup ---------------- */
  let provSel = PROVIDERS[0];
  function openModel() {
    const sel = state.model ? PROVIDERS.find((p) => p.id === state.model.providerId) : null;
    provSel = sel || PROVIDERS[0];
    $('#providers').innerHTML = PROVIDERS.map((p) => `<button type="button" class="prov" role="radio" aria-checked="${p === provSel}" data-prov="${p.id}"><b>${p.name}</b><small>${p.sub}</small></button>`).join('');
    $('#apiKey').value = '';
    $('#modelError').textContent = '';
    paintProv(state.model && sel ? state.model.model : null);
    openModal('modelModal');
  }
  function paintProv(model) {
    $$('#providers .prov').forEach((b) => b.setAttribute('aria-checked', b.dataset.prov === provSel.id));
    const local = provSel.type === 'local';
    $('#keyField').hidden = local;
    $('#urlField').hidden = !local;
    if (local) $('#baseUrl').value = provSel.url;
    $('#apiKey').placeholder = `Paste your ${provSel.name} API key`;
    $('#modelId').value = model || provSel.model;
  }
  function connectModel(e) {
    e.preventDefault();
    const local = provSel.type === 'local';
    const key = $('#apiKey').value.trim();
    const url = $('#baseUrl').value.trim();
    const model = $('#modelId').value.trim();
    const err = $('#modelError');
    if (!local && key.length < 8) { err.textContent = `Paste the API key from your ${provSel.name} dashboard. It should be longer than 8 characters.`; $('#apiKey').focus(); return; }
    if (local && !/^https?:\/\//.test(url)) { err.textContent = 'Enter the server address, starting with http:// (for example http://localhost:1234/v1).'; $('#baseUrl').focus(); return; }
    if (!model) { err.textContent = 'Enter the model name to use.'; $('#modelId').focus(); return; }
    state.model = { providerId: provSel.id, provider: provSel.name, model, baseUrl: local ? url : undefined };
    AI.key = local ? null : key;
    store.set('model', state.model);
    state.choice = model; state.engine = null;
    if (!local && !AI.backend) toast('Your key works through the app server, so it needs the deployed site.', 'key');
    closeModals();
    paintModel();
    toast(`Connected to ${provSel.name}`);
    log(`Model connected: ${provSel.name} / ${model}`);
  }
  function disconnectModel() {
    state.model = null; state.choice = 'Auto'; AI.key = null;
    store.set('model', null);
    paintModel();
    toast('Model disconnected', 'x');
    log('Model disconnected');
  }
  const engineNow = () => { const b = AI.backend; return b ? (b.engines || []).find((x) => x.id === state.engine) || { name: b.provider, model: b.model } : null; };
  function paintModel() {
    const own = ownModelActive(), e = engineNow(), online = !!e || usingLocal();
    $('#modelName').textContent = own ? state.model.model : e ? e.name : !AI.checked ? 'Connecting' : AI.preview ? 'Preview' : 'No AI yet';
    $('#modelDot').classList.toggle('on', online);
    $('#modelBtn').title = own ? `${state.model.provider} · ${state.model.model}` : e ? `${e.name} · ${e.model}` : 'No AI connected';
    if (!$('#settingsModal').hidden) renderSettings();
  }

  /* ---------------- Modals, popovers, palette ---------------- */
  let lastFocus = null;
  function openModal(id) {
    lastFocus = document.activeElement;
    closePopover();
    const m = $('#' + id); m.hidden = false;
    const f = $('input:not([type=radio]), button.prov[aria-checked="true"], button', m);
    setTimeout(() => f && f.focus(), 30);
  }
  function closeModals() {
    $$('.modal').forEach((m) => { m.hidden = true; }); dock(false);
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  function closeAllOverlays() { closeModals(); closePopover(); $('#activity').hidden = true; endTour(); }

  function popover(anchor, html, onClick) {
    const pop = $('#popover');
    if (!pop.hidden && pop._anchor === anchor) { closePopover(); return; }
    pop.innerHTML = html; pop.hidden = false; pop._anchor = anchor;
    const r = anchor.getBoundingClientRect();
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = Math.min(Math.max(12, r.left), window.innerWidth - pw - 12);
    let top = r.bottom + 8;
    if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 8);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    pop.onclick = (e) => { const b = e.target.closest('[data-pick]'); if (b) { const keep = onClick && onClick(b.dataset.pick) === 'keep'; if (!keep) closePopover(); } };
    anchor.setAttribute('aria-expanded', 'true');
  }
  function closePopover() { const p = $('#popover'); if (p._anchor) p._anchor.removeAttribute('aria-expanded'); p.hidden = true; p._anchor = null; }

  const MODES = [
    ['Normal', 'Chats and acts, asking before changing files'],
    ['Plan', 'Outlines the steps before doing anything'],
    ['Quick', 'Short, direct answers'],
  ];
  function modeMenu(a) {
    popover(a, `<p class="pop-title">Response mode</p>` + MODES.map(([n, d]) => `<button class="pop-item" data-pick="${n}">${icon(n === 'Plan' ? 'layers' : n === 'Quick' ? 'spark' : 'pencil')}<span><b>${n}</b><small>${d}</small></span>${state.mode === n ? icon('check', 'chk') : ''}</button>`).join(''),
      (v) => { state.mode = v; $('#modeName').textContent = v; toast(`${v} mode`); log(`Mode set to ${v}`); });
  }
  function modelMenu(a) {
    const ready = (AI.backend && AI.backend.engines) || []; const own = ownModelActive(); const cur = engineNow();
    const all = [['openai', 'OpenAI', 'GPT chat, code and images', 'OPENAI_API_KEY'], ['anthropic', 'Anthropic', 'Claude chat and code', 'ANTHROPIC_API_KEY'], ['gemini', 'Gemini', 'Google chat and code', 'GEMINI_API_KEY'], ['openrouter', 'OpenRouter', 'Many models with one key', 'OPENROUTER_API_KEY']];
    const row = ([id, n, d, k]) => { const e = ready.find((x) => x.id === id);
      return e ? `<button class="pop-item" data-pick="e:${id}">${icon('cpu')}<span><b>${n}</b><small>${esc(e.model)} · ${d}</small></span>${!own && cur && cur.id === id ? icon('check', 'chk') : ''}</button>`
        : `<div class="pop-item off">${icon('key')}<span><b>${n}</b><small>Not connected. Add ${k} on the server.</small></span></div>`; };
    popover(a, `<p class="pop-title">AI engine</p>${AI.backend && AI.backend.free ? `<button class="pop-item" data-pick="auto">${icon('spark')}<span><b>Free AI</b><small>Public model, basic quality</small></span>${own ? '' : icon('check', 'chk')}</button>` : ''}${all.map(row).join('')}
      ${state.model ? `<button class="pop-item" data-pick="own">${icon('cpu')}<span><b>${esc(state.model.model)}</b><small>${esc(state.model.provider)} · your own</small></span>${own ? icon('check', 'chk') : ''}</button>` : ''}
      <div class="pop-sep"></div><button class="pop-item" data-pick="setup">${icon('sliders')}<span><b>Use your own model</b><small>A key for this tab only, or LM Studio / Ollama</small></span></button>`,
      (v) => {
        if (v === 'setup') openModel();
        else if (v === 'own') { if (!LOCAL_PROVIDERS.includes(state.model.providerId) && !AI.key) openModel(); else { state.choice = state.model.model; paintModel(); } }
        else { state.choice = 'Auto'; state.engine = v.startsWith('e:') ? v.slice(2) : null; store.set('engine', state.engine); paintModel(); }
      });
  }
  function plusMenu(a) {
    popover(a, `<p class="pop-title">Add to your message</p>
      <button class="pop-item" data-pick="files">${icon('clip')}<span><b>Attach files</b><small>The AI reads text, code and CSV files</small></span></button>
      <button class="pop-item" data-pick="folder">${icon('folder')}<span><b>Share a folder's file list</b><small>Names and sizes only</small></span></button>
      <button class="pop-item" data-pick="video">${icon('video')}<span><b>Make a short clip</b><small>One AI picture with camera movement</small></span></button>
      <button class="pop-item" data-pick="search">${icon('search')}<span><b>Look something up</b><small>Wikipedia and DuckDuckGo, with sources</small></span></button>`,
      (v) => {
        if (v === 'files') { $('#fileInput').click(); return; }
        if (v === 'folder') { pickFolder(); return; }
        setStudio(v === 'video' ? 'image' : 'chat');
        $('#prompt').value = { video: 'A 6-second video of ', search: 'Search the web for ' }[v];
        autosize(); const ta = $('#prompt'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      });
  }

  /* Command palette */
  let palItems = [], palIdx = 0;
  function openPalette() {
    openModal('palette');
    $('#palInput').value = '';
    renderPalette();
  }
  function paletteSource() {
    const cmds = [
      { g: 'Actions', label: 'New chat', ico: 'plus', run: newChat, hint: 'N' },
      { g: 'Actions', label: state.model ? 'Change model provider' : 'Set up a model', ico: 'key', run: openModel },
      { g: 'Actions', label: 'Open local folder', ico: 'folder', run: pickFolder },
      { g: 'Actions', label: 'Generate an image', ico: 'image', run: () => { newChat(); setStudio('image'); } },
      { g: 'Actions', label: 'Build with code', ico: 'code', run: () => { newChat(); setStudio('code'); } },
      { g: 'Actions', label: 'Write a document', ico: 'file', run: () => { newChat(); setStudio('doc'); } },
      { g: 'Actions', label: 'Create a video', ico: 'video', run: () => { newChat(); setStudio('image'); $('#prompt').value = 'A 6-second video of '; autosize(); } },
      { g: 'Actions', label: 'Settings', ico: 'settings', run: () => openSettings() },
      { g: 'Actions', label: 'Sign out', ico: 'key', run: signOut },
      { g: 'Actions', label: 'Usage', ico: 'gauge', run: () => openSettings('usage') },
      { g: 'Actions', label: 'Guide & tour', ico: 'compass', run: startTour },
      ...Object.entries(SECTIONS).map(([k, s]) => ({ g: 'Go to', label: s.title, ico: s.icon, run: () => showSection(k) })),
      ...(window.CerevikPro ? window.CerevikPro.paletteItems() : []),
      ...state.convos.filter((c) => !c.archived).map((c) => ({ g: 'Chats', label: c.title, ico: 'search', hint: relTime(c.updated), run: () => openConvo(c.id) })),
    ];
    return cmds;
  }
  function renderPalette() {
    const q = $('#palInput').value.trim().toLowerCase();
    palItems = paletteSource().filter((c) => !q || c.label.toLowerCase().includes(q) || c.g.toLowerCase().includes(q));
    palIdx = 0;
    let g = '';
    $('#palList').innerHTML = palItems.length ? palItems.map((c, i) => {
      const head = c.g !== g ? `<li class="pal-group" role="presentation">${(g = c.g)}</li>` : '';
      return `${head}<li role="option" data-i="${i}" aria-selected="${i === 0}">${icon(c.ico)}<span>${esc(c.label)}</span>${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</li>`;
    }).join('') : '<li class="pal-group" role="presentation">No results. Try “chat”, “image” or “settings”.</li>';
  }
  function palMove(d) {
    if (!palItems.length) return;
    palIdx = (palIdx + d + palItems.length) % palItems.length;
    $$('#palList [role=option]').forEach((li) => li.setAttribute('aria-selected', +li.dataset.i === palIdx));
    const sel = $(`#palList [data-i="${palIdx}"]`); sel && sel.scrollIntoView({ block: 'nearest' });
  }
  function palRun(i) { const c = palItems[i]; if (!c) return; closeModals(); c.run(); }

  /* ---------------- Settings center ----------------
     Left: searchable section list. Right: rows of label + description +
     control. Every change saves immediately to this browser. */
  const PREF_DEFAULTS = {
    displayName: '', fontSize: 'Default', reduceMotion: false,
    defaultMode: 'Normal', autoApproveDefault: false, streamReplies: true,
    capImages: true, capVideo: true, capWeb: false, saveHistory: true,
    instructions: '', tone: 'Balanced', replyLanguage: 'Match my message',
  };
  state.prefs = Object.assign({}, PREF_DEFAULTS, store.get('prefs', {}));
  const savePrefs = () => store.set('prefs', state.prefs);

  const SET_SECTIONS = [
    { id: 'account', label: 'Admin', icon: 'user', rows: [
      { type: 'input', key: 'displayName', label: 'Your name', desc: 'Used in the greeting, and so the AI can address you.', placeholder: 'Your name' },
      { type: 'action', label: 'Sign out', desc: 'Your chats stay saved in this browser.', button: 'Sign out', run: () => { closeModals(); signOut(); } },
    ] },
    { id: 'model', label: 'AI', icon: 'cpu', rows: [
      { type: 'model' },
      { type: 'segment', key: 'defaultMode', label: 'Response mode', desc: 'Plan outlines the steps first. Quick keeps answers short.', options: ['Normal', 'Plan', 'Quick'] },
      { type: 'toggle', key: 'capImages', label: 'Images', desc: 'Make images from a description.' },
      { type: 'toggle', key: 'capVideo', label: 'Clips', desc: 'Make short clips from an AI picture.' },
      { type: 'toggle', key: 'capWeb', label: 'Look up every question', desc: 'Check Wikipedia and DuckDuckGo before each answer.' },
    ] },
    { id: 'customize', label: 'Style', icon: 'wand', rows: [
      { type: 'textarea', key: 'instructions', label: 'Custom instructions', desc: 'What should the AI know about you and how you work?', placeholder: 'e.g. I am a designer. Keep answers short and show examples.' },
      { type: 'segment', key: 'tone', label: 'Detail', desc: 'How much detail replies include.', options: ['Concise', 'Balanced', 'Detailed'] },
      { type: 'select', key: 'replyLanguage', label: 'Reply language', desc: 'Language the AI answers in.', options: ['Match my message', 'English', 'Filipino', 'Español', 'العربية'] },
    ] },
    { id: 'appearance', label: 'Appearance', icon: 'palette', rows: [
      { type: 'segment', key: 'fontSize', label: 'Text size', desc: 'Scale text and controls.', options: ['Small', 'Default', 'Large'] },
      { type: 'toggle', key: 'reduceMotion', label: 'Reduce motion', desc: 'Turn off animation.' },
    ] },
    { id: 'privacy', label: 'Your data', icon: 'shield', rows: [
      { type: 'usage' },
      { type: 'toggle', key: 'saveHistory', label: 'Save chat history', desc: 'Keep chats in this browser after you close the tab.' },
      { type: 'action', label: 'Export chats', desc: 'Download all chats as a JSON file.', button: 'Export', run: () => exportChats() },
      { type: 'action', label: 'Clear all chats', desc: 'Delete every chat from this browser. This can’t be undone.', button: 'Clear chats', danger: true, run: () => clearChats() },
    ] },
  ];
  let setSection = 'account';

  function rowHTML(r) {
    const P = state.prefs;
    const head = (extra = '') => `<div class="set-text"><b>${esc(r.label)}</b>${r.desc ? `<small>${esc(r.desc)}</small>` : ''}${extra}</div>`;
    const id = 'pref-' + (r.key || r.label || r.type).toString().replace(/\W+/g, '-').toLowerCase();
    switch (r.type) {
      case 'heading': return `<h3 class="set-heading">${esc(r.label)}</h3>`;
      case 'input': return `<div class="set-row">${head()}<input class="set-input" id="${id}" type="${r.inputType || 'text'}" data-pref="${r.key}" value="${esc(P[r.key])}" placeholder="${esc(r.placeholder || '')}" aria-label="${esc(r.label)}"></div>`;
      case 'textarea': return `<div class="set-row stack">${head()}<textarea class="set-input set-area" id="${id}" data-pref="${r.key}" rows="4" placeholder="${esc(r.placeholder || '')}" aria-label="${esc(r.label)}">${esc(P[r.key])}</textarea></div>`;
      case 'select': return `<div class="set-row">${head()}<select class="set-input set-select" id="${id}" data-pref="${r.key}" aria-label="${esc(r.label)}">${r.options.map((o) => `<option${o === P[r.key] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
      case 'toggle': {
        const off = r.dependsOn && !P[r.dependsOn];
        return `<div class="set-row${r.sub ? ' sub' : ''}${off ? ' disabled' : ''}">${head()}<button type="button" class="switch" role="switch" id="${id}" data-pref="${r.key}" aria-checked="${!!P[r.key]}" aria-label="${esc(r.label)}"${off ? ' disabled' : ''}></button></div>`;
      }
      case 'segment': return `<div class="set-row">${head()}<div class="segmented" role="radiogroup" aria-label="${esc(r.label)}">${r.options.map((o) => `<button type="button" role="radio" aria-checked="${o === P[r.key]}" data-seg="${r.key}" data-val="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
      case 'action': return `<div class="set-row">${head()}<button type="button" class="${r.danger ? 'btn-ghost danger' : 'btn-ghost'}" data-setaction="${esc(r.label)}">${esc(r.button)}</button></div>`;
      case 'model': {
        const own = ownModelActive(), e = engineNow(), im = AI.backend && AI.backend.images;
        return `<div class="set-row"><div class="set-text"><b>Engine</b><small>${own ? `Your own ${esc(state.model.provider)} model · ${esc(state.model.model)}` : e ? `${esc(e.name)} · ${esc(e.model)}` : 'No AI is connected here.'}${im ? ` · images by ${esc(im.model)}` : ''}</small></div><button type="button" class="btn-ghost" data-setaction="model">${own ? 'Disconnect' : 'Use your own'}</button></div>`;
      }
      case 'usage': return usageHTML();
      default: return '';
    }
  }
  const rowText = (r) => [r.label, r.desc, r.type === 'usage' ? 'usage messages images storage' : '', r.type === 'model' ? 'model engine provider api key connect' : ''].join(' ').toLowerCase();
  function usageHTML() {
    const msgs = state.convos.reduce((n, c) => n + c.messages.filter((m) => m.role === 'user').length, 0);
    const imgs = state.artifacts.filter((a) => a.kind === 'png').length, code = state.artifacts.filter((a) => a.code).length;
    return `<div class="tally">${[[state.convos.length, 'chats'], [msgs, 'messages'], [imgs, 'image sets'], [code, 'code files']].map(([n, l]) => `<span><b>${n}</b>${l}</span>`).join('')}</div>`;
  }

  function renderSettings() {
    const q = ($('#setSearch').value || '').trim().toLowerCase();
    $('#setNav').innerHTML = SET_SECTIONS.map((s) => s.sep ? '<hr>' : `<button type="button" class="set-nav-item${!q && s.id === setSection ? ' active' : ''}" data-sec="${s.id}">${icon(s.icon)}<span>${s.label}</span></button>`).join('');
    const secs = q ? SET_SECTIONS.filter((s) => !s.sep) : SET_SECTIONS.filter((s) => s.id === setSection);
    let html = '';
    for (const s of secs) {
      const rows = q ? s.rows.filter((r) => r.type !== 'heading' && (rowText(r).includes(q) || s.label.toLowerCase().includes(q))) : s.rows;
      if (!rows.length) continue;
      html += `<section class="set-sec"><h2>${s.label}</h2>${rows.map(rowHTML).join('')}</section>`;
    }
    $('#setBody').innerHTML = html || `<p class="set-empty">No settings match “${esc(q)}”.</p>`;
    $('#setBody').scrollTop = 0;
  }
  function openSettings(section) {
    if (section && typeof section === 'string') setSection = section;
    $('#setSearch').value = '';
    renderSettings(); openModal('settingsModal');
  }
  function setPref(key, val) {
    state.prefs[key] = val; savePrefs(); applyPrefs(key);
  }
  function applyPrefs(changed) {
    const P = state.prefs;
    document.body.dataset.fs = P.fontSize.toLowerCase();
    reduced = P.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.body.classList.toggle('calm', !!P.reduceMotion);
    if (!changed || changed === 'defaultMode') { state.mode = P.defaultMode; $('#modeName').textContent = P.defaultMode; }
    if (!changed || changed === 'autoApproveDefault') { state.auto = !!P.autoApproveDefault; $('#autoBtn').setAttribute('aria-pressed', state.auto); }
    if (changed === 'saveHistory' && !P.saveHistory) { try { localStorage.removeItem('cerevik:convos'); } catch { /* storage unavailable */ } }
    if (changed === 'saveHistory' && P.saveHistory) save();
  }
  function exportChats() {
    try {
      const blob = new Blob([JSON.stringify(state.convos.map(({ id, title, updated, messages, pinned, archived, projectId }) => ({ id, title, updated: new Date(updated).toISOString(), pinned: !!pinned, archived: !!archived, projectId: projectId || null, messages: messages.map((m) => ({ role: m.role, text: m.text || m.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() })) })), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = `${state.brand.name.replace(/\W+/g, '-').toLowerCase()}-chats.json`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); toast(`Exported ${state.convos.length} chats`, 'download');
    } catch { toast('Export was blocked by the browser.', 'x'); }
  }
  function clearChats() {
    const body = $('#setBody'); const row = body.querySelector('[data-setaction="Clear all chats"]')?.closest('.set-row'); if (!row) return;
    if (row.classList.contains('confirming')) return;
    row.classList.add('confirming');
    row.insertAdjacentHTML('beforeend', `<div class="set-confirm"><span>Delete all ${state.convos.length} chats?</span><button type="button" class="btn-ghost" data-confirm="no">Cancel</button><button type="button" class="btn-danger" data-confirm="yes">${icon('trash')}Delete all</button></div>`);
  }

  function bindSettings() {
    $('#setSearch').addEventListener('input', renderSettings);
    $('#setNav').addEventListener('click', (e) => { const b = e.target.closest('[data-sec]'); if (!b) return; setSection = b.dataset.sec; $('#setSearch').value = ''; renderSettings(); });
    const body = $('#setBody');
    body.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.pref && el.tagName !== 'SELECT') { state.prefs[el.dataset.pref] = el.value; savePrefs(); }
    });
    body.addEventListener('change', (e) => {
      const el = e.target;
      if (el.tagName === 'SELECT' && el.dataset.pref) { setPref(el.dataset.pref, el.value); toast('Saved'); }
      if (el.dataset.pref && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) toast('Saved');
      if (el.dataset.pref === 'displayName') paintGreeting();
    });
    body.addEventListener('click', async (e) => {
      const t = e.target;
      const sw = t.closest('.switch[data-pref]');
      if (sw && !sw.disabled) { const k = sw.dataset.pref; setPref(k, !state.prefs[k]); const scroll = body.scrollTop; renderSettings(); body.scrollTop = scroll; return; }
      const seg = t.closest('[data-seg]');
      if (seg) { setPref(seg.dataset.seg, seg.dataset.val); $$(`[data-seg="${seg.dataset.seg}"]`, body).forEach((b) => b.setAttribute('aria-checked', b === seg)); return; }
      const act = t.closest('[data-setaction]');
      if (act) {
        const k = act.dataset.setaction;
        if (k === 'model') { if (ownModelActive()) { disconnectModel(); renderSettings(); } else { closeModals(); openModel(); } return; }
        const r = SET_SECTIONS.flatMap((s) => s.rows || []).find((x) => x.label === k); r && r.run(); return;
      }
      const cf = t.closest('[data-confirm]');
      if (cf) {
        if (cf.dataset.confirm === 'yes') { const n = state.convos.length; state.convos = []; state.current = null; save(); newChat(); toast(`Deleted ${n} chats`, 'trash'); log('Cleared all chats'); }
        renderSettings(); return;
      }
    });
  }
  /* Folder & files */
  function pickFolder() { $('#folderInput').click(); }
  function onFolder(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const root = (files[0].webkitRelativePath || files[0].name).split('/')[0] || 'folder';
    const fmt = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
    state.workspace = { name: root, files: files.map((f) => ({ name: (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name, size: fmt(f.size) })) };
    $('#folderName').textContent = root;
    toast(`Opened “${root}” · ${files.length} files`, 'folder');
    log(`Opened local folder "${root}" (${files.length} files)`);
    if (state.section === 'code') renderSection('code');
    e.target.value = '';
  }
  async function onFiles(e) {
    const files = Array.from(e.target.files || []); e.target.value = '';
    const textLike = (f) => /^text\/|json|xml|javascript|csv|markdown|x-sh|x-python|php|sql|yaml/.test(f.type) || /\.(txt|md|csv|tsv|json|js|mjs|ts|jsx|tsx|py|php|html?|css|scss|sql|xml|ya?ml|java|kt|c|h|cpp|cs|go|rs|rb|sh|log|ini|toml|env|vue|svelte)$/i.test(f.name);
    for (const f of files) {
      let text = '';
      if (textLike(f) && f.size < 300000) { try { text = (await f.text()).slice(0, 100000); } catch { /* unreadable */ } }
      state.attachments.push({ name: f.name, text });
    }
    renderAttachments();
    if (files.length) toast(`${files.length} file${files.length > 1 ? 's' : ''} attached${files.some((f) => textLike(f)) ? ' · the agent can read the text' : ''}`, 'clip');
    $('#prompt').focus();
  }

  /* Voice */
  let recog = null;
  function toggleMic() {
    const btn = $('#micBtn');
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (recog) { recog.stop(); return; }
    if (!SR) { toast('Voice input is not available in this browser. Try Chrome or Edge.', 'mic'); return; }
    try {
      recog = new SR(); recog.lang = navigator.language || 'en-US'; recog.interimResults = true;
      const base = $('#prompt').value;
      recog.onresult = (ev) => { $('#prompt').value = (base ? base + ' ' : '') + Array.from(ev.results).map((r) => r[0].transcript).join(''); autosize(); };
      recog.onerror = () => toast('Microphone access was blocked. Allow it in your browser settings.', 'mic');
      recog.onend = () => { recog = null; btn.setAttribute('aria-pressed', 'false'); };
      recog.start(); btn.setAttribute('aria-pressed', 'true');
    } catch { recog = null; toast('Voice input could not start.', 'mic'); }
  }

  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg, 'copy'); }
    catch { toast('Copy was blocked. Select the address bar and copy it instead.', 'x'); }
  }

  /* ---------------- Tour ---------------- */
  const TOUR = [
    { sel: '.sidebar', title: 'Your workspace', text: 'Start a chat, jump to images or code, and find everything you have made in the Library. The top button folds this into a slim bar.' },
    { sel: '#studioTabs', title: 'Pick what to make', text: 'Chat, Image, Code or Document. The message box changes to match.' },
    { sel: '#roleBtn', title: 'Role', text: 'Choose a role such as Accountant or Developer. The AI answers in that role, and its calculators appear on the home page.' },
    { sel: '#modelBtn', title: 'AI engine', text: 'Switch between OpenAI, Claude and Gemini once their keys are on the server.' },
  ];
  let tourI = -1;
  function startTour() {
    showSection('chat');
    if (current() && current().messages.length) newChat();
    closeNav();
    tourI = -1; $('#tour').hidden = false; nextTour();
  }
  function visible(el) { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth; }
  function nextTour() {
    do { tourI++; } while (tourI < TOUR.length && !visible($(TOUR[tourI].sel)));
    if (tourI >= TOUR.length) { endTour(); toast('Tour finished'); return; }
    const s = TOUR[tourI]; const r = $(s.sel).getBoundingClientRect();
    const ring = $('#tourRing'); const pad = 6;
    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    $('#tourStep').textContent = `Step ${tourI + 1} of ${TOUR.length}`;
    $('#tourTitle').textContent = s.title; $('#tourText').textContent = s.text;
    $('#tourNext').textContent = tourI === TOUR.length - 1 ? 'Done' : 'Next';
    const pop = $('#tourPop'); const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = r.right + 16, top = r.top;
    if (left + pw > window.innerWidth - 12) { left = Math.min(Math.max(12, r.left), window.innerWidth - pw - 12); top = r.bottom + 16; }
    if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 16);
    pop.style.left = left + 'px'; pop.style.top = Math.max(12, top) + 'px';
    $('#tourNext').focus();
  }
  function endTour() { $('#tour').hidden = true; tourI = -1; }

  /* ---------------- Events ---------------- */
  function bind() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-action]');
      const sec = e.target.closest('.nav [data-section]');
      const cbBtn = e.target.closest('[data-cb]');
      if (cbBtn) { codeAction(cbBtn); return; }
      const exp = e.target.closest('.msg [data-export]');
      if (exp) { const m = exp.closest('.msg'); exportDoc(exp.dataset.export, m._md, m._title); return; }
      const ma = e.target.closest('.msg [data-msgact="copy"]');
      if (ma) { copy(ma.closest('.msg')._md, 'Reply copied'); return; }
      if (e.target.closest('[data-retry]')) { retryLast(); return; }
      const cmenu = e.target.closest('[data-convo-menu]');
      if (cmenu) { e.preventDefault(); convoMenu(cmenu); return; }
      const conv = e.target.closest('[data-convo]');
      const art = e.target.closest('[data-artifact]');
      const rm = e.target.closest('[data-rm]');
      const pal = e.target.closest('#palList [role=option]');
      const inPopover = e.composedPath().includes($('#popover'));
      if (!inPopover && !e.target.closest('[data-action$="-menu"], [data-convo-menu]')) closePopover();
      if (inPopover) return;
      if (pal) { palRun(+pal.dataset.i); return; }
      if (rm) { state.attachments.splice(+rm.dataset.rm, 1); renderAttachments(); return; }
      if (art) { showSection('artifacts'); renderSection('artifacts', art.dataset.artifact); return; }
      if (conv) { openConvo(conv.dataset.convo); return; }
      if (sec) { showSection(sec.dataset.section); return; }
      if (e.target.classList.contains('modal')) { closeModals(); return; }
      const stu = e.target.closest('[data-studio]');
      if (stu) { if (stu.dataset.fresh) newChat(); setStudio(stu.dataset.studio); closeNav(); return; }
      const sh = e.target.closest('[data-shot]');
      if (sh) { const [k, v] = sh.dataset.shot.split(':'); state.shot[k] = k === 'n' ? +v : v; store.set('shot', state.shot); paintStudio(); return; }
      if (!a) return;
      const act = a.dataset.action;
      const map = {
        'new-chat': newChat,
        'show-archived': () => { state.showArchived = true; renderRecents(); },
        'hide-archived': () => { state.showArchived = false; renderRecents(); },
        'toggle-sidebar': toggleSidebar,
        'open-nav': openNav,
        'close-nav': closeNav,
        'setup-model': openModel,
        'close-modal': closeModals,
        'settings': () => openSettings(),
        'palette': openPalette,
        'tour': startTour,
        'tour-next': nextTour,
        'tour-end': endTour,
        'open-folder': pickFolder,
        'attach': () => $('#fileInput').click(),
        'mode-menu': () => modeMenu(a),
        'plus-menu': () => plusMenu(a),
        'model-menu': () => modelMenu(a),
        'sign-out': signOut,
        'gate-preview': () => enter(true),
        'mic': toggleMic,
        'share': () => copy(location.href, 'Link copied'),
        'activity': () => { const d = $('#activity'); d.hidden = !d.hidden; if (!d.hidden) renderLog(); },
        'voice': () => { state.voice = !state.voice; a.setAttribute('aria-pressed', state.voice); if (!state.voice && 'speechSynthesis' in window) speechSynthesis.cancel(); toast(state.voice ? 'Replies will be read aloud' : 'Read aloud is off', 'volume'); },
        'auto': () => { state.auto = !state.auto; a.setAttribute('aria-pressed', state.auto); toast(state.auto ? 'Auto-approve on: the agent acts without asking' : 'Auto-approve off: the agent asks first'); log(`Auto-approve ${state.auto ? 'on' : 'off'}`); },
      };
      if (map[act]) { e.preventDefault(); map[act](); }
      else if (window.CerevikPro && window.CerevikPro.action(act, a)) e.preventDefault();
    });

    $('#composer').addEventListener('submit', (e) => { e.preventDefault(); send(); });
    $('#prompt').addEventListener('input', () => { autosize(); });
    $('#prompt').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!AI.ctrl) send(); }
    });
    $('#gateForm').addEventListener('submit', signIn);
    $('#recentSearch').addEventListener('input', renderRecents);
    $('#recents').addEventListener('contextmenu', (e) => {
      const row = e.target.closest('[data-row]'); if (!row) return;
      e.preventDefault(); const btn = $('[data-convo-menu]', row); closePopover(); convoMenu(btn);
    });
    $('#modelForm').addEventListener('submit', connectModel);
    $('#providers').addEventListener('click', (e) => {
      const b = e.target.closest('[data-prov]'); if (!b) return;
      provSel = PROVIDERS.find((p) => p.id === b.dataset.prov); paintProv(); $('#modelError').textContent = '';
    });
    bindSettings();
    $('#palInput').addEventListener('input', renderPalette);
    $('#palInput').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); palMove(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); palMove(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); palRun(palIdx); }
    });
    $('#folderInput').addEventListener('change', onFolder);
    $('#fileInput').addEventListener('change', onFiles);

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!state.skin) return;
        e.preventDefault();
        if ($('#palette').hidden) openPalette(); else closeModals();
      } else if (e.key === 'Escape') {
        if (!$('#tour').hidden) endTour();
        else if (!$('#popover').hidden) closePopover();
        else if ($$('.modal').some((m) => !m.hidden)) closeModals();
        else if (!$('#activity').hidden) $('#activity').hidden = true;
        else closeNav();
      }
    });
    window.addEventListener('resize', () => { closePopover(); if (!canDock()) dock(false); if (tourI >= 0) { tourI--; nextTour(); } });
  }

  /* ---------------- Init ---------------- */
  paintLogos();
  if (store.get('collapsed', false) && !window.matchMedia('(max-width: 860px)').matches) $('#app').classList.add('collapsed');
  bind();
  applyPrefs();
  window.addEventListener('load', () => highlight(document));
  if (window.CerevikPro) {
    window.CerevikPro.init({
      state, store, $, $$, esc, icon, toast, log, md, sleep, save, send, newChat, openConvo, showSection, renderRecents,
      popover, closePopover, openSettings, openPalette, pickFolder, startTour, autosize, paintLogos, applyBrand, copy, downloadText, openCode,
      current, aiAvailable: () => aiAvailable(), setStudio, signOut, greeting, isPreview: () => AI.preview,
    });
  }
  renderRecents();
  renderThread();
  log('Session started');
  start();
})();
