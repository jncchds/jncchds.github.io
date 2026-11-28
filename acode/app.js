/* ACode UI. Data and sync: sync.js (window.ACodeStore). Reading/writing codes: codec.js. */
(function () {
  'use strict';
  const { Store } = ACodeStore;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const app = $('#app');

  // ---------- codec ----------
  ZXingWASM.prepareZXingModule({
    overrides: { locateFile: (path, prefix) => path.endsWith('.wasm')
      ? new URL('vendor/' + path + '?v=' + encodeURIComponent(window.ACODE_VERSION || 'dev'), location.href).href : prefix + path },
  });
  const codec = ACodeCodec(ZXingWASM);

  // ---------- icons ----------
  const I = (d, extra) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>';
  const ICON = {
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    camera: I('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    scan: I('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>'),
    image: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>'),
    keyboard: I('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
    more: I('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
    chevron: I('<path d="m6 9 6 6 6-6"/>'),
    close: I('<path d="M6 6l12 12M18 6 6 18"/>'),
    check: I('<path d="m5 12 5 5L20 7"/>'),
    edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    trash: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    undo: I('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
    expand: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    flash: I('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
    drive: I('<path d="M8 3h8l6 10-4 7H6l-4-7z"/><path d="M8 3l6 10H2M16 3 10 13l-4 7M22 13H10"/>'),
    sheet: I('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>'),
    sync: I('<path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 13a8 8 0 0 0 14 4.5l2-2.5"/><path d="M4 4v5h5M20 20v-5h-5"/>'),
    logout: I('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>'),
    theme: I('<circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor"/>'),
    settings: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    cloud: I('<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>'),
    clock: I('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
    empty: I('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
    google: '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>',
  };

  // ---------- colours ----------
  const SURROUNDS = ['#e7ecfc', '#fde2e4', '#e3f6e8', '#fff1d6', '#efe4fb', '#dff3f6', '#f1efe9', '#ffffff', '#1f2430', '#2b1d3a', '#0f3b2e', '#3a1f1f'];
  const ACCENTS = ['#3b5bdb', '#d64569', '#1f9d55', '#d98a00', '#8a4fd8', '#138a9e', '#6b5e4a', '#ff7a59', '#f5c518', '#111111', '#e64980', '#2b8a3e'];
  const PAIRS = [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [8, 8], [9, 10], [10, 8], [11, 7]];
  function lum(hex) {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '');
    if (!m) return 1;
    const c = m.slice(1).map(x => { const v = parseInt(x, 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  }
  const onColor = hex => lum(hex) > .36 ? '#16181d' : '#ffffff';
  const validHex = s => /^#[\da-f]{6}$/i.test(s || '');
  function cardStyle(c) {
    const bg = validHex(c.bg) ? c.bg : SURROUNDS[0], ac = validHex(c.accent) ? c.accent : ACCENTS[0];
    return '--bg:' + bg + ';--ac:' + ac + ';--on-bg:' + onColor(bg) + ';--on-ac:' + onColor(ac);
  }
  function randomPair() {
    const p = PAIRS[Math.floor(Math.random() * PAIRS.length)];
    return { bg: SURROUNDS[p[0]], accent: ACCENTS[p[1]] };
  }

  // ---------- RGB colour picker ----------
  const hex2rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const rgb2hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  function rgb2hsv([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let hh = 0;
    if (d) hh = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(hh * 60 + 360) % 360, max ? d / max : 0, max];
  }
  function hsv2rgb(hh, s, v) {
    const f = n => { const k = (n + hh / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
    return [f(5), f(3), f(1)];
  }
  /**
   * Inline picker: saturation/brightness square, hue, R/G/B sliders and a hex field, all in sync.
   * onChange(hex) fires while dragging.
   */
  function colorPicker(box, hex, onChange) {
    box.innerHTML = '<div class="picker"><div class="sv"><span class="knob"></span></div>' +
      '<label class="slider"><b>H</b><input type="range" min="0" max="360" step="1" data-k="h" aria-label="Hue"><output></output></label>' +
      ['R', 'G', 'B'].map((n, i) => '<label class="slider"><b>' + n + '</b><input type="range" min="0" max="255" step="1" data-k="' + i + '" aria-label="' +
        ['Red', 'Green', 'Blue'][i] + '"><output></output></label>').join('') +
      '<div class="hexrow"><span class="prev"></span><input class="field mono" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Hex colour"></div></div>';
    const sv = $('.sv', box), knob = $('.sv .knob', box), hexIn = $('.hexrow input', box), prev = $('.prev', box);
    let rgb = hex2rgb(validHex(hex) ? hex : '#3b5bdb'), hsv = rgb2hsv(rgb);
    const paint = (skipHex) => {
      const [hh, s, v] = hsv;
      sv.style.setProperty('--h', hh);
      knob.style.left = s * 100 + '%'; knob.style.top = (1 - v) * 100 + '%';
      knob.style.background = rgb2hex(rgb);
      const hr = $('[data-k="h"]', box);
      hr.value = Math.round(hh); hr.nextElementSibling.value = Math.round(hh) + '°';
      hr.style.setProperty('--track', 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)');
      [0, 1, 2].forEach(i => {
        const inp = $('[data-k="' + i + '"]', box);
        inp.value = Math.round(rgb[i]); inp.nextElementSibling.value = Math.round(rgb[i]);
        const lo = rgb.slice(), hi = rgb.slice(); lo[i] = 0; hi[i] = 255;
        inp.style.setProperty('--track', 'linear-gradient(to right, ' + rgb2hex(lo) + ', ' + rgb2hex(hi) + ')');
      });
      prev.style.background = rgb2hex(rgb);
      if (!skipHex) hexIn.value = rgb2hex(rgb).toUpperCase();
    };
    const emit = skipHex => { paint(skipHex); onChange(rgb2hex(rgb)); };
    const fromSv = e => {
      const r = sv.getBoundingClientRect();
      hsv = [hsv[0], Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height))];
      rgb = hsv2rgb(hsv[0], hsv[1], hsv[2]);
      emit();
    };
    sv.addEventListener('pointerdown', e => { sv.setPointerCapture(e.pointerId); fromSv(e); });
    sv.addEventListener('pointermove', e => { if (sv.hasPointerCapture(e.pointerId)) fromSv(e); });
    box.addEventListener('input', e => {
      const k = e.target.dataset && e.target.dataset.k;
      if (k === 'h') { hsv = [Number(e.target.value), hsv[1], hsv[2]]; rgb = hsv2rgb(hsv[0], hsv[1], hsv[2]); emit(); }
      else if (k != null) {
        rgb = rgb.slice(); rgb[Number(k)] = Number(e.target.value);
        const n = rgb2hsv(rgb);
        hsv = [n[1] && n[2] ? n[0] : hsv[0], n[2] ? n[1] : hsv[1], n[2]]; // keep hue/saturation on greys and black
        emit();
      } else if (e.target === hexIn) {
        let v = hexIn.value.trim(); if (v[0] !== '#') v = '#' + v;
        if (/^#[\da-f]{3}$/i.test(v)) v = '#' + v.slice(1).split('').map(c => c + c).join('');
        if (validHex(v)) { rgb = hex2rgb(v); hsv = rgb2hsv(rgb); emit(true); }
      }
    });
    paint();
    return { set(h) { if (validHex(h)) { rgb = hex2rgb(h); hsv = rgb2hsv(rgb); paint(); } } };
  }

  // ---------- rendered codes (memoised) ----------
  const pics = new Map();
  const picKey = c => [c.format, c.recipe && c.recipe.input, c.recipe && c.recipe.options, c.recipe && c.recipe.input === 'bytes' ? c.bytes : c.text].join('\u0001');
  function pic(c) {
    const k = picKey(c);
    if (!pics.has(k)) {
      const p = codec.render(c).catch(e => ({ error: String(e.message || e) }));
      p.then(v => { p.value = v; });
      pics.set(k, p);
    }
    return pics.get(k);
  }
  function svgSlot(c, cls) {
    const p = pic(c);
    if (p.value) return slotHtml(p.value, cls);
    return '<div class="svg ' + (cls || '') + '" data-svg="' + h(picKey(c)) + '"><div class="spinner"></div></div>';
  }
  function slotHtml(v, cls) {
    if (v.error) return '<div class="svg ' + (cls || '') + '"><div class="bad">Can’t draw this code: ' + h(v.error) + '</div></div>';
    const wide = v.linear || v.width / v.height > 1.6; // barcodes, PDF417: full width
    return '<div class="svg ' + (wide ? 'linear ' : '') + (cls || '') + '">' + v.svg + '</div>';
  }
  function fillSlots(root, codes) {
    $$('[data-svg]', root).forEach(el => {
      const c = codes.find(x => picKey(x) === el.dataset.svg);
      if (!c) return;
      pic(c).then(v => { if (el.isConnected) el.outerHTML = slotHtml(v, el.className.replace(/\bsvg\b/, '').trim()); });
    });
  }

  // ---------- helpers ----------
  const fmtDate = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  function daysLeft(c) {
    const days = Number(Store.settings.retentionDays);
    if (!(days > 0) || !c.usedAt) return null;
    return Math.max(0, Math.ceil((Date.parse(c.usedAt) + days * 86400000 - Date.now()) / 86400000));
  }
  function guessTitle(scan) {
    const t = String(scan.text || '');
    const m = /^https?:\/\/([^/?#]+)/i.exec(t);
    if (m) return m[1].replace(/^www\./, '');
    if (/^WIFI:/i.test(t)) { const s = /S:([^;]*)/.exec(t); return 'Wi-Fi' + (s ? ' ' + s[1] : ''); }
    if (/^BEGIN:VCARD/i.test(t)) { const n = /\nFN:([^\r\n]*)/.exec(t); return n ? n[1] : 'Contact'; }
    if (/^M1/.test(t) && /PDF417|Aztec|QR/.test(scan.format)) return 'Boarding pass';
    return codec.label(scan.format);
  }
  let toastTimer = null;
  function toast(msg, action, fn, ms) {
    $$('.toast').forEach(t => t.remove());
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = '<span>' + h(msg) + '</span>' + (action ? '<button>' + h(action) + '</button>' : '');
    if (action) t.querySelector('button').onclick = () => { t.remove(); fn(); };
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), ms || 4000);
  }
  function sheet(html, opts) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey); if (opts && opts.onClose) opts.onClose(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    scrim.addEventListener('click', e => { if (e.target === scrim && !(opts && opts.modal)) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(scrim);
    $$('[data-close]', scrim).forEach(b => { b.onclick = close; });
    return { el: scrim.firstChild, close };
  }
  const head = (title, closable) => '<div class="sheet-head"><h2>' + h(title) + '</h2>' +
    (closable === false ? '' : '<button class="icon" data-close aria-label="Close">' + ICON.close + '</button>') + '</div>';

  // ---------- theme ----------
  function applyTheme() {
    let t = null; try { t = localStorage.getItem('acode.theme'); } catch (e) {}
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  }
  applyTheme();

  // ---------- screens ----------
  let screen = '';
  const HOME_URL = (window.ACODE_CONFIG || {}).homeUrl || 'https://jncchds.github.io/acode/';
  // open: expanded cards; expanded: cards whose original-image panel is shown
  const ui = { filter: 'active', query: '', open: new Set(), expanded: new Set(), hidden: new Set() };

  // The codes live on the device; Google Drive sync is optional (Settings), so there is one screen.
  function route() {
    if (!screen) { screen = 'main'; renderShell(); }
    updateMain();
  }

  function renderShell() {
    app.innerHTML =
      '<header><div class="bar"><a class="logo" href="' + h(HOME_URL) + '" title="ACode on the web"><img src="icon-192.png" alt="ACode"></a>' +
      '<h1>ACode</h1><span id="status"></span><button class="avatar" id="account" aria-label="Settings and sync"></button></div>' +
      '<div class="filters" id="filters"></div></header>' +
      '<main><div id="searchBox" class="search hidden"><input class="field" id="search" type="search" placeholder="Search codes" autocomplete="off"></div>' +
      '<div id="list"></div><p class="fineprint" style="text-align:center;margin-top:28px"><a href="privacy.html">About ACode and privacy</a></p></main>' +
      '<button class="fab" id="add">' + ICON.plus + 'Add code</button>';
    $('#add').onclick = openAdd;
    $('#account').onclick = openSettings;
    $('#search').oninput = e => { ui.query = e.target.value.trim().toLowerCase(); updateList(); };
    $('#list').addEventListener('click', onListClick);
    $('#filters').addEventListener('click', e => {
      const b = e.target.closest('[data-filter]');
      if (b) { ui.filter = b.dataset.filter; updateMain(); window.scrollTo({ top: 0 }); }
    });
  }

  function statusHtml() {
    if (!Store.user) return ''; // local only
    const waiting = Store.outbox.length;
    if (Store.conflicts.length && Store.status !== 'auth') return '<button class="pill warn" id="conflicts"><span class="dot"></span>' +
      Store.conflicts.length + (Store.conflicts.length === 1 ? ' conflict' : ' conflicts') + '</button>';
    if (Store.status === 'auth') return '<button class="pill act" id="reauth">' + ICON.google.replace('width="20" height="20"', 'width="14" height="14"') + 'Sign in to sync</button>';
    if (Store.status === 'syncing') return '<span class="pill"><span class="spinner" style="width:12px;height:12px;border-width:2px"></span>Syncing</span>';
    if (Store.status === 'offline') return '<span class="pill warn"><span class="dot"></span>Offline' + (waiting ? ' · ' + waiting + ' waiting' : '') + '</span>';
    if (Store.status === 'error') return '<button class="pill err" id="syncErr"><span class="dot"></span>Sync problem</button>';
    if (waiting) return '<span class="pill warn"><span class="dot"></span>' + waiting + ' waiting</span>';
    return Store.lastSync ? '<span class="pill" title="Last synced ' + h(new Date(Store.lastSync).toLocaleString()) + '"><span class="dot" style="color:var(--ok)"></span>Synced</span>' : '';
  }

  function visibleCodes() {
    return Store.codes.filter(c => !ui.hidden.has(c.id));
  }
  function filtered() {
    const all = visibleCodes();
    let list = ui.filter === 'used' ? all.filter(c => c.kind === 'single' && c.usedAt)
      : all.filter(c => !(c.kind === 'single' && c.usedAt));
    if (ui.filter === 'permanent') list = list.filter(c => c.kind !== 'single');
    if (ui.filter === 'single') list = list.filter(c => c.kind === 'single');
    if (ui.query) list = list.filter(c => (c.title + '\n' + c.text + '\n' + (c.note || '') + '\n' + codec.label(c.format)).toLowerCase().includes(ui.query));
    const key = c => ui.filter === 'used' ? c.usedAt : c.createdAt;
    return list.slice().sort((a, b) => String(key(b)).localeCompare(String(key(a))));
  }

  function updateMain() {
    const u = Store.user;
    const av = $('#account');
    const avHtml = !u ? ICON.settings : u.photo ? '<img src="' + h(u.photo) + '" alt="" referrerpolicy="no-referrer">' : h((u.name || '?').slice(0, 1).toUpperCase());
    if (av.dataset.v !== avHtml) { av.innerHTML = avHtml; av.dataset.v = avHtml; }
    $('#status').innerHTML = statusHtml();
    const re = $('#reauth');
    if (re) re.onclick = () => ACodeStore.signIn('').catch(e => toast(e.message || String(e)));
    const cf = $('#conflicts');
    if (cf) cf.onclick = openConflicts;
    const se = $('#syncErr');
    if (se) se.onclick = () => sheetMessage('Sync problem', Store.error || 'Unknown error', 'Try again', () => ACodeStore.sync());
    const all = visibleCodes();
    const used = all.filter(c => c.kind === 'single' && c.usedAt).length;
    const active = all.length - used;
    const counts = { active, permanent: all.filter(c => c.kind !== 'single').length, single: all.filter(c => c.kind === 'single' && !c.usedAt).length, used };
    $('#filters').innerHTML = [['active', 'All'], ['permanent', 'Permanent'], ['single', 'Single-use'], ['used', 'Used']]
      .filter(([k]) => k !== 'used' || used || ui.filter === 'used')
      .map(([k, l]) => '<button class="chip' + (ui.filter === k ? ' on' : '') + '" data-filter="' + k + '">' + l + '<span class="n">' + counts[k] + '</span></button>').join('');
    $('#searchBox').classList.toggle('hidden', all.length < 6 && !ui.query);
    updateList();
  }

  /**
   * A code card. In the list it starts collapsed: title bar with the type, a "Full screen" button and
   * a chevron. Expanded: the code, note, actions, and the original image behind its own small
   * expand button (collapsed by default). preview = the editor's live preview (expanded, no actions).
   */
  function cardHtml(c, preview) {
    const used = c.kind === 'single' && !!c.usedAt;
    const left = used ? daysLeft(c) : null;
    const open = preview || ui.open.has(c.id);
    const imgOpen = !preview && ui.expanded.has(c.id);
    const kind = c.kind === 'single' ? (used ? '<span class="kind used">Used</span>' : '<span class="kind">Single-use</span>') : '';
    const sub = used ? 'Used ' + fmtDate(c.usedAt) + (left != null ? ' · deleted in ' + left + (left === 1 ? ' day' : ' days') : '')
      : codec.label(c.format) + (c.note && !open ? ' · ' + c.note.split('\n')[0] : '');
    const txt = c.text ? '<div class="txt' + (codec.isMatrix(c.format) ? '' : ' linear') + ' mono">' + h(c.text) + '</div>' : '';
    const titleHtml = '<h3>' + h(c.title || codec.label(c.format)) + '</h3><span class="cc-sub">' + kind + '<span class="t">' + h(sub) + '</span></span>';
    const headHtml = preview ? '<div class="cc-head"><div class="cc-toggle">' + titleHtml + '</div></div>'
      : '<div class="cc-head"><button class="cc-toggle" data-act="toggle" aria-expanded="' + open + '">' + titleHtml + '</button>' +
        '<button class="cc-full" data-act="show">' + ICON.expand + 'Full screen</button>' +
        '<button class="expand" data-act="toggle" aria-expanded="' + open + '" aria-label="' + (open ? 'Collapse' : 'Expand') + '">' + ICON.chevron + '</button></div>';
    let body = '';
    if (open) {
      let foot = '';
      if (!preview) {
        let btns = '';
        if (c.kind === 'single' && !used) btns = '<button class="cc-btn" data-act="use">Mark as used</button>';
        if (used) btns = '<button class="cc-btn ghost" data-act="unuse">Not used</button><button class="cc-btn ghost" data-act="del">Delete</button>';
        foot = '<div class="cc-foot">' + btns + '<span class="grow"></span>' +
          '<button class="icon" data-act="menu" aria-label="More">' + ICON.more + '</button>' +
          '<button class="expand img-toggle" data-act="img" aria-expanded="' + imgOpen + '" aria-label="' + (imgOpen ? 'Hide' : 'Show') +
          ' the original image" title="Original image">' + ICON.image + ICON.chevron + '</button></div>' +
          '<div class="cc-img"' + (imgOpen ? '' : ' hidden') + ' data-img="' + h(c.id) + '"></div>';
      }
      body = '<div class="cc-body"><button class="cc-code" data-act="show" aria-label="Show full screen">' + svgSlot(c) + txt + '</button>' +
        (c.note ? '<div class="cc-note">' + h(c.note) + '</div>' : '') + foot + '</div>';
    }
    return '<article class="cc' + (used ? ' is-used' : '') + (open ? ' open' : '') + '" style="' + cardStyle(c) + '" data-id="' + h(c.id) + '">' +
      headHtml + body + '</article>';
  }

  function updateList() {
    const list = $('#list');
    if (!list) return;
    const codes = filtered();
    if (!codes.length) {
      const msg = ui.query ? ['Nothing found', 'Try another word.'] : ui.filter === 'used' ? ['No used codes', 'Single-use codes you mark as used show up here until they’re deleted.']
        : !Store.codes.length && Store.status === 'syncing' ? ['Loading…', ''] : ['No codes yet', 'Tap “Add code” to scan a QR code or barcode, take a photo of one, or pick a screenshot.'];
      list.innerHTML = '<div class="empty">' + ICON.empty + '<b>' + h(msg[0]) + '</b>' + h(msg[1]) + '</div>';
      return;
    }
    list.innerHTML = '<div class="cards">' + codes.map(c => cardHtml(c)).join('') + '</div>';
    fillSlots(list, codes);
    codes.filter(c => ui.expanded.has(c.id)).forEach(c => loadImg(c));
  }

  async function loadImg(c) {
    const box = $('[data-img="' + CSS.escape(c.id) + '"]');
    if (!box) return;
    if (!c.imageId) { box.innerHTML = '<div class="none">No original image for this code.</div>'; return; }
    if (!box.querySelector('img')) box.innerHTML = '<div class="none"><span class="spinner" style="display:inline-block"></span></div>';
    const url = await ACodeStore.imageUrl(c.imageId);
    if (!box.isConnected) return;
    box.innerHTML = url ? '<img src="' + url + '" alt="Original image of ' + h(c.title) + '">' : '<div class="none">The image isn’t available offline.</div>';
  }

  function onListClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const card = b.closest('[data-id]');
    const c = card && Store.codes.find(x => x.id === card.dataset.id);
    if (!c) return;
    const act = b.dataset.act;
    if (act === 'toggle') {
      if (ui.open.has(c.id)) ui.open.delete(c.id); else ui.open.add(c.id);
      const tmp = document.createElement('div');
      tmp.innerHTML = cardHtml(c);
      const fresh = tmp.firstChild;
      card.replaceWith(fresh);
      fillSlots(fresh, [c]);
      if (ui.expanded.has(c.id)) loadImg(c);
    } else if (act === 'img') {
      const box = card.querySelector('.cc-img');
      const open = box.hidden;
      box.hidden = !open;
      b.setAttribute('aria-expanded', String(open));
      if (open) { ui.expanded.add(c.id); loadImg(c); } else ui.expanded.delete(c.id);
    } else if (act === 'show') showFull(c);
    else if (act === 'menu') openMenu(c);
    else if (act === 'use') markUsed(c, true);
    else if (act === 'unuse') markUsed(c, false);
    else if (act === 'del') deleteCode(c);
  }

  function markUsed(c, used) {
    ACodeStore.setUsed(c.id, used);
    if (used) {
      const left = Number(Store.settings.retentionDays);
      toast('Marked as used' + (left > 0 ? ', deleted in ' + left + ' days' : ''), 'Undo', () => ACodeStore.setUsed(c.id, false));
    }
  }

  function deleteCode(c) {
    ui.hidden.add(c.id);
    updateMain();
    let undone = false;
    toast('“' + (c.title || codec.label(c.format)) + '” deleted', 'Undo', () => { undone = true; ui.hidden.delete(c.id); updateMain(); }, 5000);
    setTimeout(() => { if (!undone) { ui.hidden.delete(c.id); ACodeStore.removeCode(c.id); } }, 5200);
  }

  function openMenu(c) {
    const used = c.kind === 'single' && c.usedAt;
    const s = sheet(head(c.title || codec.label(c.format)) + '<div class="menu">' +
      '<button data-m="show">' + ICON.expand + 'Show full screen</button>' +
      '<button data-m="edit">' + ICON.edit + 'Edit title, colours, type</button>' +
      (c.kind === 'single' ? '<button data-m="use">' + (used ? ICON.undo + 'Mark as not used' : ICON.check + 'Mark as used') + '</button>' : '') +
      '<button data-m="copy">' + ICON.sheet + 'Copy content</button>' +
      '<button data-m="del" style="color:var(--err)">' + ICON.trash + 'Delete</button></div>' +
      '<p class="fineprint">' + h(codec.label(c.format)) + ' · added ' + h(fmtDate(c.createdAt)) + (c.recipe && c.recipe.match === 'identical' ? ' · regenerated identically' : '') + '</p>');
    s.el.addEventListener('click', e => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      s.close();
      const m = b.dataset.m;
      if (m === 'show') showFull(c);
      else if (m === 'edit') openEditor({ code: c });
      else if (m === 'use') markUsed(c, !used);
      else if (m === 'copy') navigator.clipboard.writeText(c.text).then(() => toast('Copied'), () => toast('Couldn’t copy'));
      else if (m === 'del') deleteCode(c);
    });
  }

  function sheetMessage(title, text, action, fn) {
    const s = sheet(head(title) + '<p>' + h(text) + '</p><div class="actions"><button class="btn" data-close>Close</button>' +
      (action ? '<button class="btn primary" id="msgAct">' + h(action) + '</button>' : '') + '</div>');
    if (action) $('#msgAct', s.el).onclick = () => { s.close(); fn(); };
    return s;
  }

  // ---------- full screen ----------
  async function showFull(c) {
    const el = document.createElement('div');
    el.className = 'full';
    el.setAttribute('style', cardStyle(c));
    const canUse = c.kind === 'single' && !c.usedAt;
    const kind = c.kind === 'single' ? (c.usedAt ? '<span class="kind used">Used</span>' : '<span class="kind">Single-use</span>') : '';
    el.innerHTML = '<div class="full-top"><h2>' + h(c.title || codec.label(c.format)) + '</h2>' + kind +
      '<button class="icon" data-x aria-label="Close">' + ICON.close + '</button></div>' +
      '<div class="full-code"><div class="full-box">' + svgSlot(c) + (c.text ? '<div class="full-txt mono">' + h(c.text) + '</div>' : '') + '</div></div>' +
      (c.note ? '<div class="full-note">' + h(c.note) + '</div>' : '') +
      (canUse ? '<div class="full-foot"><button class="cc-btn" data-u>Mark as used</button></div>' : '');
    document.body.appendChild(el);
    fillSlots(el, [c]);
    let lock = null;
    try { if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); } catch (e) {}
    const close = () => { el.remove(); if (lock) lock.release().catch(() => {}); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    $('[data-x]', el).onclick = close;
    const u = $('[data-u]', el);
    if (u) u.onclick = () => { close(); markUsed(c, true); };
  }

  // ---------- adding ----------
  function openAdd() {
    const cam = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    const s = sheet(head('Add a code') + '<div class="options">' +
      (cam ? '<button class="option" data-o="scan"><span class="oi">' + ICON.scan + '</span><span><b>Scan with the camera</b><small>Point at a QR code or barcode</small></span></button>' : '') +
      '<button class="option" data-o="photo"><span class="oi">' + ICON.camera + '</span><span><b>Take a photo</b><small>The photo is kept with the code</small></span></button>' +
      '<button class="option" data-o="files"><span class="oi">' + ICON.image + '</span><span><b>Choose images</b><small>Screenshots, photos, tickets — several at once</small></span></button>' +
      '<button class="option" data-o="manual"><span class="oi">' + ICON.keyboard + '</span><span><b>Type it in</b><small>Pick the format and enter the number or text</small></span></button>' +
      '</div>');
    s.el.addEventListener('click', e => {
      const b = e.target.closest('[data-o]');
      if (!b) return;
      s.close();
      const o = b.dataset.o;
      if (o === 'scan') openCamera();
      else if (o === 'photo') $('#pickPhoto').click();
      else if (o === 'files') $('#pickFiles').click();
      else openEditor({ manual: true });
    });
  }
  for (const id of ['pickPhoto', 'pickFiles']) {
    $('#' + id).addEventListener('change', e => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length) processFiles(files);
    });
  }

  function loadBitmap(blob) {
    if (self.createImageBitmap) return createImageBitmap(blob).catch(() => imgElement(blob));
    return imgElement(blob);
  }
  function imgElement(blob) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('This file isn’t an image the browser can open.'));
      img.src = URL.createObjectURL(blob);
    });
  }
  function drawScaled(src, max) {
    const w = src.width || src.videoWidth, hgt = src.height || src.videoHeight;
    const k = Math.min(1, max / Math.max(w, hgt));
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * k); cv.height = Math.round(hgt * k);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0, cv.width, cv.height);
    return cv;
  }
  const toJpeg = cv => new Promise(r => cv.toBlob(r, 'image/jpeg', .85));

  /** Codes in a picture: tries a normal size first, then the full resolution (small codes in big photos). */
  async function findCodes(src) {
    const w = src.width || src.videoWidth, hgt = src.height || src.videoHeight;
    let scans = [];
    for (const max of [2000, 4000]) {
      const cv = drawScaled(src, max);
      scans = await codec.scan(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height));
      if (scans.length || Math.max(w, hgt) <= max) break;
    }
    const photo = await toJpeg(drawScaled(src, 1600));
    return { scans, photo };
  }

  async function processFiles(files) {
    const busy = sheet(head('Reading', false) + '<div class="busy"><div class="spinner"></div><span id="busyMsg">Looking for codes…</span></div>', { modal: true });
    const queue = [], misses = [];
    try {
      for (let i = 0; i < files.length; i++) {
        $('#busyMsg', busy.el).textContent = files.length > 1 ? 'Looking for codes… (' + (i + 1) + ' of ' + files.length + ')' : 'Looking for codes…';
        try {
          const bmp = await loadBitmap(files[i]);
          const { scans, photo } = await findCodes(bmp);
          if (scans.length) queue.push({ scans, photo, name: files[i].name });
          else misses.push({ photo, name: files[i].name });
        } catch (e) { misses.push({ error: e.message || String(e), name: files[i].name }); }
      }
    } finally { busy.close(); }
    runQueue(queue, misses);
  }

  /** One editor after another: picked codes from each image, then the images without a code. */
  async function runQueue(queue, misses) {
    const items = [];
    for (const q of queue) {
      const picked = q.scans.length > 1 ? await pickScans(q) : q.scans;
      picked.forEach(s => items.push({ scan: s, photo: q.photo }));
    }
    for (let i = 0; i < items.length; i++) {
      const ok = await openEditor({ scan: items[i].scan, photo: items[i].photo, step: items.length > 1 ? (i + 1) + ' of ' + items.length : '' });
      if (ok === 'stop') return;
    }
    for (const m of misses) {
      const r = await new Promise(resolve => {
        const s = sheet(head('No code found') + '<p>' + (m.error ? h(m.error) : 'ACode couldn’t find a code in ' + h(m.name || 'this image') + '.') + '</p>' +
          (m.photo ? '<img class="preview-photo" alt="" src="' + URL.createObjectURL(m.photo) + '">' +
            '<p class="muted" style="font-size:14px">Tips: crop the image to the code, take the photo straight on and close enough, avoid glare. You can also type the code in and keep this image with it.</p>' : '') +
          '<div class="actions"><button class="btn" data-close>Skip</button>' + (m.photo ? '<button class="btn primary" id="typeIn">Type it in</button>' : '') + '</div>',
          { onClose: () => resolve('skip') });
        const t = $('#typeIn', s.el);
        if (t) t.onclick = () => { resolve('manual'); s.close(); };
      });
      if (r === 'manual') await openEditor({ manual: true, photo: m.photo });
    }
  }

  function pickScans(q) {
    return new Promise(resolve => {
      let done = false;
      const s = sheet(head(q.scans.length + ' codes in this image') + '<p class="muted" style="margin-top:0">Choose the ones to keep.</p><div class="found">' +
        q.scans.map((sc, i) => '<label><input type="checkbox" data-i="' + i + '" checked><span style="min-width:0"><b>' + h(codec.label(sc.format)) + '</b>' +
          '<div class="t mono">' + h(sc.text) + '</div></span></label>').join('') + '</div>' +
        '<div class="actions"><button class="btn" data-close>Skip</button><button class="btn primary" id="pickOk">Continue</button></div>',
        { onClose: () => { if (!done) resolve([]); } });
      $('#pickOk', s.el).onclick = () => {
        done = true;
        const picked = $$('input[data-i]', s.el).filter(x => x.checked).map(x => q.scans[Number(x.dataset.i)]);
        s.close();
        resolve(picked);
      };
    });
  }

  // ---------- camera ----------
  async function openCamera() {
    const el = document.createElement('div');
    el.className = 'cam';
    el.innerHTML = '<video playsinline muted autoplay></video><div class="frame"></div>' +
      '<div class="top"><button class="icon" data-x aria-label="Close">' + ICON.close + '</button><span style="flex:1"></span>' +
      '<button class="icon hidden" data-torch aria-label="Torch">' + ICON.flash + '</button></div>' +
      '<div class="bottom"><div class="msg">Point the camera at a code</div><button class="shutter" data-shot aria-label="Take a photo"></button></div>';
    document.body.appendChild(el);
    const video = $('video', el), msg = $('.msg', el);
    let stream = null, stopped = false, torch = false;
    const stop = () => { stopped = true; if (stream) stream.getTracks().forEach(t => t.stop()); el.remove(); };
    $('[data-x]', el).onclick = stop;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      stop();
      sheetMessage('Camera not available', (e && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in the browser settings, or take a photo instead.' : 'The camera couldn’t be opened (' + (e.message || e.name) + ').'),
        'Take a photo', () => $('#pickPhoto').click());
      return;
    }
    if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
    video.srcObject = stream;
    try { await video.play(); } catch (e) {}
    const track = stream.getVideoTracks()[0];
    try {
      if (track.getCapabilities && track.getCapabilities().torch) {
        const tb = $('[data-torch]', el);
        tb.classList.remove('hidden');
        tb.onclick = () => { torch = !torch; track.applyConstraints({ advanced: [{ torch }] }).catch(() => {}); };
      }
    } catch (e) {}
    const finish = async (scans) => {
      const full = drawScaled(video, 4000);
      stop();
      const res = await findCodes(full);
      const use = res.scans.length ? res.scans : scans;
      if (use.length) runQueue([{ scans: use, photo: res.photo }], []);
      else runQueue([], [{ photo: res.photo, name: 'the photo' }]);
    };
    $('[data-shot]', el).onclick = () => { if (video.videoWidth) finish([]); };
    // Scan a downscaled frame a few times a second until something is found.
    while (!stopped) {
      await new Promise(r => setTimeout(r, 180));
      if (stopped || !video.videoWidth) continue;
      try {
        const cv = drawScaled(video, 1280);
        const scans = await codec.scan(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height), { maxNumberOfSymbols: 4 });
        if (scans.length && !stopped) {
          $('.frame', el).classList.add('hit');
          msg.textContent = codec.label(scans[0].format) + ' found';
          if (navigator.vibrate) navigator.vibrate(40);
          await finish(scans);
          return;
        }
      } catch (e) { msg.textContent = 'Scanner error: ' + (e.message || e); }
    }
  }

  // ---------- editor ----------
  /**
   * New code from a scan ({scan, photo}), typed in ({manual, photo}) or an existing one ({code}).
   * Resolves 'saved', 'cancel' or 'stop' (closed in the middle of a queue).
   */
  function openEditor(opts) {
    return new Promise(async resolve => {
      const existing = opts.code;
      const colors = existing ? { bg: existing.bg, accent: existing.accent } : randomPair();
      const d = existing ? Object.assign({}, existing) : Object.assign({ title: '', kind: 'permanent', note: '', usedAt: '' }, colors);
      let photo = opts.photo || null;
      let recipeInfo = null;
      if (opts.scan) {
        const sc = opts.scan;
        Object.assign(d, { format: sc.format, text: sc.text, bytes: sc.bytes, title: guessTitle(sc) });
        d.recipe = { input: 'text', options: '', match: 'pending' };
      }
      if (opts.manual) Object.assign(d, codec.manual('QRCode', ''), { title: '' });
      const isNew = !existing;
      let saved = false;
      const title = isNew ? (opts.manual ? 'Type in a code' : 'New code') : 'Edit code';
      const s = sheet(head(title + (opts.step ? ' · ' + opts.step : '')) +
        '<div id="edPreview"></div>' +
        '<div id="edInfo"></div>' +
        (opts.manual ? '<label class="lbl" for="edFormat">Format</label><select class="field" id="edFormat">' +
          codec.FORMATS.map(f => '<option value="' + f[0] + '">' + h(f[1]) + '</option>').join('') + '</select>' +
          '<label class="lbl" for="edText">Content</label><textarea class="field mono" id="edText" rows="2" placeholder="https://example.com"></textarea><div class="error" id="edErr"></div>' : '') +
        '<label class="lbl" for="edTitle">Title</label><input class="field" id="edTitle" maxlength="80" placeholder="e.g. Gym card, Train ticket">' +
        '<label class="lbl">Type</label><div class="seg" id="edKind"><button data-k="permanent">Permanent</button><button data-k="single">Single-use</button></div>' +
        '<div class="muted" style="font-size:13px;margin-top:6px" id="edKindHint"></div>' +
        '<label class="lbl">Surrounding colour</label><div class="swatches" id="edBg"></div>' +
        '<label class="lbl">Accent colour</label><div class="swatches" id="edAc"></div>' +
        '<label class="lbl" for="edNote">Note (optional)</label><textarea class="field" id="edNote" rows="2" maxlength="500" placeholder="PIN, seat, valid until…"></textarea>' +
        '<label class="lbl">Original image</label><div id="edPhoto"></div>' +
        '<div class="actions">' + (existing ? '<button class="btn danger" id="edDel">' + ICON.trash + 'Delete</button>' : '<button class="btn" data-close>' + (opts.step ? 'Skip' : 'Cancel') + '</button>') +
        '<button class="btn primary" id="edSave">' + ICON.check + 'Save</button></div>',
        { onClose: () => resolve(saved ? 'saved' : opts.step ? 'skip' : 'cancel') });
      const el = s.el;
      $('#edTitle', el).value = d.title || '';
      $('#edNote', el).value = d.note || '';

      const preview = () => {
        $('#edPreview', el).innerHTML = d.text || !opts.manual ? cardHtml(d, true)
          : '<div class="cc" style="' + cardStyle(d) + '"><div class="cc-head"><h3>' + h(d.title || 'New code') + '</h3></div><div class="cc-code"><div class="bad" style="color:#666">Enter the content below</div></div></div>';
        fillSlots($('#edPreview', el), [d]);
        if (opts.manual && d.text) pic(d).then(v => { const er = $('#edErr', el); if (er) er.textContent = v.error ? v.error.replace(/^Error \d+: /, '').replace(/ \(retval: \d+\)$/, '') : ''; });
      };
      const info = () => {
        if (opts.manual) { $('#edInfo', el).innerHTML = ''; return; }
        const m = d.recipe && d.recipe.match;
        const badge = m === 'pending' ? '<span class="badge"><span class="spinner" style="width:10px;height:10px;border-width:2px;display:inline-block;vertical-align:-1px"></span> checking the copy…</span>'
          : m === 'identical' ? '<span class="badge ok">✓ identical to the original</span>'
            : m === 'content' ? '<span class="badge ok">✓ same format and content</span>'
              : m === 'manual' ? '<span class="badge">typed in</span>'
                : '<span class="badge warn">couldn’t reproduce exactly</span>';
        $('#edInfo', el).innerHTML = '<div class="info"><span class="badge">' + h(codec.label(d.format)) + '</span>' + badge + '</div>' +
          '<label class="lbl">Content</label><div class="content-box mono">' + h(d.text) + '</div>';
      };
      const kind = () => {
        $$('#edKind button', el).forEach(b => b.classList.toggle('on', b.dataset.k === d.kind));
        const days = Number(Store.settings.retentionDays);
        $('#edKindHint', el).textContent = d.kind === 'single'
          ? 'A ticket or coupon: mark it as used when it’s scanned' + (days > 0 ? '; it’s deleted ' + days + ' days later.' : '.')
          : 'A loyalty card, membership, Wi-Fi… kept until you delete it.';
      };
      // Preset swatches plus a rainbow button that opens the full RGB picker under the row.
      const swatches = (box, list, key) => {
        const row = $(box, el);
        const marks = () => {
          const cur = String(d[key]).toLowerCase();
          const custom = validHex(cur) && list.indexOf(cur) < 0;
          $$('[data-c]', row).forEach(b => b.classList.toggle('on', b.dataset.c === cur));
          const cb = $('.custom', row);
          cb.classList.toggle('on', custom);
          cb.style.setProperty('--cc', custom ? cur : 'transparent');
        };
        row.innerHTML = list.map(c => '<button class="sw" style="--c:' + c + '" data-c="' + c + '" aria-label="' + c + '"></button>').join('') +
          '<button class="sw custom" aria-label="Any colour" title="Any colour" aria-expanded="false"><span class="cur"></span></button>';
        const pickBox = document.createElement('div');
        pickBox.hidden = true;
        row.after(pickBox);
        let picker = null;
        row.onclick = e => {
          const b = e.target.closest('[data-c]');
          if (b) { d[key] = b.dataset.c; marks(); if (picker) picker.set(d[key]); preview(); return; }
          const cb = e.target.closest('.custom');
          if (!cb) return;
          pickBox.hidden = !pickBox.hidden;
          cb.setAttribute('aria-expanded', String(!pickBox.hidden));
          if (!picker) picker = colorPicker(pickBox, d[key], hex => { d[key] = hex; marks(); preview(); });
        };
        marks();
      };
      let photoUrl = '';
      const photoBox = async () => {
        const box = $('#edPhoto', el);
        let src = '';
        if (photo) { if (photoUrl) URL.revokeObjectURL(photoUrl); photoUrl = URL.createObjectURL(photo); src = photoUrl; }
        else if (existing && existing.imageId) src = await ACodeStore.imageUrl(existing.imageId);
        box.innerHTML = (src ? '<img class="preview-photo" alt="" src="' + src + '">' : '<div class="muted" style="font-size:14px">' + (existing && existing.imageId ? 'Not available offline.' : 'None') + '</div>') +
          '<div class="row" style="margin-top:8px"><button class="btn small" id="edPhotoPick">' + ICON.image + (src ? 'Replace image' : 'Add an image') + '</button></div>';
        $('#edPhotoPick', el).onclick = () => {
          const inp = document.createElement('input');
          inp.type = 'file'; inp.accept = 'image/*';
          inp.onchange = async () => {
            const f = inp.files && inp.files[0];
            if (!f) return;
            try { photo = await toJpeg(drawScaled(await loadBitmap(f), 1600)); photoBox(); } catch (e) { toast(e.message || String(e)); }
          };
          inp.click();
        };
      };

      kind();
      swatches('#edBg', SURROUNDS, 'bg');
      swatches('#edAc', ACCENTS, 'accent');
      info();
      preview();
      photoBox();
      $('#edKind', el).onclick = e => { const b = e.target.closest('[data-k]'); if (b) { d.kind = b.dataset.k; if (d.kind !== 'single') d.usedAt = ''; kind(); preview(); } };
      $('#edTitle', el).oninput = e => { d.title = e.target.value; preview(); };
      $('#edNote', el).oninput = e => { d.note = e.target.value; preview(); };
      if (opts.manual) {
        const upd = () => {
          const f = $('#edFormat', el).value, t = $('#edText', el).value.replace(/\r/g, '');
          const keep = { title: d.title, kind: d.kind, bg: d.bg, accent: d.accent, note: d.note, usedAt: d.usedAt };
          Object.assign(d, codec.manual(f, t), keep);
          const ex = codec.FORMATS.find(x => x[0] === f);
          $('#edText', el).placeholder = ex ? ex[2] : '';
          preview();
        };
        $('#edFormat', el).onchange = upd;
        let tm = null;
        $('#edText', el).oninput = () => { clearTimeout(tm); tm = setTimeout(upd, 250); };
      }
      if (opts.scan) {
        // The best way to write the same code (input, options) is found once and stored with it.
        codec.recipeFor(opts.scan).then(r => { d.recipe = r; if (el.isConnected) { info(); preview(); } })
          .catch(e => { d.recipe = { input: 'text', options: '', match: 'none' }; if (el.isConnected) info(); console.error(e); });
      }
      const del = $('#edDel', el);
      if (del) del.onclick = () => { s.close(); deleteCode(existing); };
      $('#edSave', el).onclick = async () => {
        if (opts.manual && !d.text) { $('#edErr', el).textContent = 'Enter the content of the code.'; return; }
        if (d.recipe && d.recipe.match === 'pending') { toast('One moment, still checking the code…'); return; }
        const v = await pic(d);
        if (v.error) { const er = $('#edErr', el); if (er) er.textContent = v.error; else toast('Can’t draw this code: ' + v.error); return; }
        const code = { id: d.id, title: (d.title || '').trim() || guessTitle(d), kind: d.kind, format: d.format, text: d.text, bytes: d.bytes,
          recipe: { input: d.recipe.input, options: d.recipe.options, match: d.recipe.match }, bg: d.bg, accent: d.accent,
          imageId: existing ? existing.imageId : '', note: (d.note || '').trim(), createdAt: d.createdAt, usedAt: d.kind === 'single' ? (d.usedAt || '') : '' };
        ACodeStore.saveCode(code, photo && (isNew || photo !== opts.photo) ? photo : null);
        saved = true;
        s.close();
        if (isNew) { ui.filter = ui.filter === 'used' ? 'active' : ui.filter; toast('Saved'); }
      };
    });
  }

  // ---------- conflicts (several devices on one Drive copy) ----------
  const FIELD_LABELS = { title: 'Title', kind: 'Type', bg: 'Surrounding colour', accent: 'Accent colour', note: 'Note',
    usedAt: 'Used', imageId: 'Original image', content: 'Code' };
  function valueHtml(field, v) {
    if (field === 'bg' || field === 'accent') return validHex(v) ? '<span class="sw" style="--c:' + v + ';width:18px;height:18px;display:inline-block;vertical-align:-4px"></span> ' + h(v) : '—';
    if (field === 'usedAt') return v ? 'used ' + h(fmtDate(v)) : 'not used';
    if (field === 'kind') return v === 'single' ? 'single-use' : 'permanent';
    if (field === 'imageId') return v ? 'an image' : 'no image';
    if (field === 'content') return v ? h(codec.label(v.format)) + ': <span class="mono">' + h(String(v.text).slice(0, 60)) + '</span>' : '—';
    return v ? '“' + h(String(v).slice(0, 80)) + '”' : 'empty';
  }
  function conflictHtml(k) {
    const t = '<b>' + h(k.title || 'A code') + '</b>';
    const from = h(k.otherFrom || 'another device');
    let text = '', acts = '';
    if (k.type === 'field') {
      text = t + ' · ' + h(FIELD_LABELS[k.field] || k.field) + ' was changed on both devices. Kept the newer ' + valueHtml(k.field, k.kept) +
        '; the other (' + from + ') was ' + valueHtml(k.field, k.other) + '.';
      acts = '<button class="btn small" data-k="other">Use the other</button>';
    } else if (k.type === 'deleted') {
      text = t + ' was deleted on ' + from + ', so the changes made here were not applied.';
      acts = '<button class="btn small" data-k="restore">Restore it</button>';
    } else if (k.type === 'kept') {
      text = t + ' was changed on ' + from + ' after you deleted it here, so it was kept.';
      acts = '<button class="btn small danger" data-k="delete">Delete anyway</button>';
    } else if (k.type === 'restored') {
      text = t + ' was deleted on ' + from + ', but it was edited here afterwards, so it was brought back.';
      acts = '<button class="btn small danger" data-k="delete">Delete it</button>';
    }
    return '<div class="conflict" data-cid="' + h(k.cid) + '"><div>' + text + '</div><div class="row" style="margin-top:8px">' + acts +
      '<button class="btn small" data-k="ok">OK</button></div></div>';
  }
  function openConflicts() {
    const s = sheet(head('Sync conflicts') + '<p class="muted" style="margin-top:0;font-size:14px">Changes made on several devices at once were merged automatically. Check these and switch where needed.</p>' +
      '<div class="list" id="cfList"></div><div class="actions"><button class="btn" id="cfAll">Dismiss all</button></div>');
    const draw = () => {
      if (!Store.conflicts.length) { s.close(); return; }
      $('#cfList', s.el).innerHTML = Store.conflicts.map(conflictHtml).join('');
    };
    draw();
    $('#cfAll', s.el).onclick = () => { Store.conflicts.slice().forEach(k => ACodeStore.dismissConflict(k.cid)); s.close(); };
    $('#cfList', s.el).onclick = e => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const k = Store.conflicts.find(x => x.cid === b.closest('[data-cid]').dataset.cid);
      if (!k) return;
      const cur = Store.codes.find(c => c.id === k.codeId);
      const act = b.dataset.k;
      if (act === 'other' && cur) {
        const patch = k.field === 'content' ? k.other : { [k.field]: k.other };
        ACodeStore.saveCode(Object.assign({}, cur, patch));
      } else if (act === 'restore' && k.code) ACodeStore.saveCode(Object.assign({}, k.code, { deletedAt: '' }), null, { restore: true });
      else if (act === 'delete' && cur) ACodeStore.removeCode(cur.id);
      ACodeStore.dismissConflict(k.cid);
      draw();
    };
  }

  // ---------- settings ----------
  function openSettings() {
    const u = Store.user || {};
    const r = Store.remote;
    let theme = 'auto'; try { theme = localStorage.getItem('acode.theme') || 'auto'; } catch (e) {}
    const days = String(Store.settings.retentionDays);
    const linked = !!Store.user;
    const syncHtml = linked
      ? '<div class="row" style="flex-wrap:nowrap;gap:12px;margin:4px 0 6px"><span class="avatar" style="width:44px;height:44px">' +
        (u.photo ? '<img src="' + h(u.photo) + '" alt="" referrerpolicy="no-referrer">' : h((u.name || '?').slice(0, 1))) + '</span>' +
        '<span style="min-width:0"><b>' + h(u.name || '') + '</b><div class="muted" style="font-size:14px;overflow-wrap:anywhere">' + h(u.email || '') + '</div></span></div>' +
        '<div class="muted" style="font-size:13px">Synced with Google Drive: <b>My Drive › ACode data</b></div>'
      : '<p style="margin:4px 0 0">Your codes are stored on this device only.</p>' +
        (ACodeStore.canSync()
          ? '<button class="gbtn" id="stLink">' + ICON.google + 'Sync with Google Drive</button>' +
            '<p class="fineprint" style="margin-top:8px">Keeps a copy in your own Google Drive (folder <b>ACode data</b>: a spreadsheet and an images folder), so the codes survive a lost phone and show up on your other devices. ACode can only see the files it creates.</p>'
          : '<p class="fineprint">Google Drive sync isn’t set up for this copy of the app (no Google client id in config.js).</p>');
    const s = sheet(head('Settings') +
      '<label class="lbl" style="margin-top:4px">Google Drive sync</label>' + syncHtml +
      '<label class="lbl" for="stRet">Delete used single-use codes</label><select class="field" id="stRet">' +
      [['1', 'after 1 day'], ['7', 'after 7 days'], ['30', 'after 30 days'], ['90', 'after 90 days'], ['365', 'after a year'], ['0', 'never']]
        .map(([v, l]) => '<option value="' + v + '"' + (v === days ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      '<label class="lbl" for="stTheme">Appearance</label><select class="field" id="stTheme">' +
      [['auto', 'Same as the device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => '<option value="' + v + '"' + (v === theme ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      (linked ? '<div class="menu" style="margin-top:14px">' +
      (r && r.folderUrl && r.folderUrl() ? '<a href="' + h(r.folderUrl()) + '" target="_blank" rel="noopener">' + ICON.drive + 'Open “ACode data” in Google Drive</a>' : '') +
      (r && r.sheetUrl && r.sheetUrl() ? '<a href="' + h(r.sheetUrl()) + '" target="_blank" rel="noopener">' + ICON.sheet + 'Open the spreadsheet</a>' : '') +
      '<button id="stSync">' + ICON.sync + 'Sync now' + (Store.lastSync ? '<span class="muted" style="font-size:13px;margin-left:auto">last ' + h(new Date(Store.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) + '</span>' : '') + '</button>' +
      '<button id="stOut" style="color:var(--err)">' + ICON.logout + 'Stop syncing</button></div>' +
      '<p class="fineprint">When you stop syncing, the codes stay on this device and in your Google Drive.</p>' : '') +
      '<p class="fineprint"><a href="' + h(HOME_URL) + '" target="_blank" rel="noopener">ACode</a> · <a href="privacy.html">Privacy</a> · ' + Store.codes.length + ' codes on this device</p>');
    const link = $('#stLink', s.el);
    if (link) link.onclick = () => {
      s.close();
      ACodeStore.signIn('select_account').then(() => toast('Syncing with Google Drive')).catch(e => toast(e.message || String(e), null, null, 6000));
    };
    $('#stRet', s.el).onchange = e => { ACodeStore.setSetting('retentionDays', e.target.value); updateMain(); };
    $('#stTheme', s.el).onchange = e => {
      try { e.target.value === 'auto' ? localStorage.removeItem('acode.theme') : localStorage.setItem('acode.theme', e.target.value); } catch (er) {}
      applyTheme();
    };
    if (!linked) return;
    $('#stSync', s.el).onclick = () => {
      s.close();
      if (Store.status === 'auth' || !ACodeStore.hasToken()) ACodeStore.signIn('').catch(e => toast(e.message || String(e)));
      else ACodeStore.sync();
    };
    $('#stOut', s.el).onclick = () => {
      const waiting = Store.outbox.length;
      s.close();
      if (waiting) sheetMessage('Stop syncing?', waiting + ' change(s) haven’t reached Google Drive yet. They stay on this device, and are sent if you turn sync on again.', 'Stop syncing', () => ACodeStore.signOut());
      else ACodeStore.signOut();
    };
  }

  // ---------- start ----------
  Store.on(route);
  ACodeStore.init({ clientId: (window.ACODE_CONFIG || {}).clientId, remote: window.ACODE_MOCK_REMOTE });
  route();
  if ('serviceWorker' in navigator && window.isSecureContext && !window.ACODE_MOCK_REMOTE) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // A new version was installed while this one runs: offer to switch (never reload by surprise).
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) toast('A new version of ACode is ready', 'Reload', () => location.reload(), 30000);
    });
  }
  window.ACODE = { openAdd, openEditor, processFiles, openSettings, showFull, openMenu, Store, codec, ui, updateMain };
})();
