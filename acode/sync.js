/*
 * ACode storage: a library on the device, optionally synced with the user's own Google Drive.
 *
 * By default codes live only on the device (localStorage; photos in Cache Storage). Turning sync on
 * signs in with Google (OAuth token client, scope drive.file: the app sees only the files it
 * created) and keeps the library in the user's own Drive:
 *   My Drive/ACode data/ACode       spreadsheet, sheets "Codes" and "Settings"
 *   My Drive/ACode data/images/     original photos of the codes
 *
 * While synced, changes go to an outbox first and are sent when there is a connection and a token;
 * linking queues the whole device library, so it merges with what's already in that Drive.
 */
(function () {
  'use strict';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER_NAME = 'ACode data', IMAGES_NAME = 'images', SHEET_NAME = 'ACode';
  const FOLDER_MIME = 'application/vnd.google-apps.folder', SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
  const COLUMNS = ['id', 'title', 'kind', 'format', 'text', 'bytes', 'recipe', 'bg', 'accent', 'imageId', 'note',
    'createdAt', 'updatedAt', 'usedAt'];
  const SETTINGS_COLUMNS = ['key', 'value'];
  const DEFAULT_SETTINGS = { retentionDays: '30' };
  const DRIVE = 'https://www.googleapis.com/drive/v3', UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
  const IMG_CACHE = 'acode-images';

  // ---------- small helpers ----------
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem('acode.' + k)); } catch (e) { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem('acode.' + k) : localStorage.setItem('acode.' + k, JSON.stringify(v)); } catch (e) {} },
    clearPrefix(p) {
      try { Object.keys(localStorage).filter(k => k.startsWith('acode.' + p)).forEach(k => localStorage.removeItem(k)); } catch (e) {}
    },
  };
  const newId = p => (p || 'c') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const nowIso = () => new Date().toISOString();
  const esc = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  /** Image blobs: Cache Storage when available (https / localhost), memory otherwise (file:// preview). */
  const images = {
    mem: new Map(),
    key: id => 'https://acode.invalid/img/' + encodeURIComponent(id),
    async get(id) {
      if (this.mem.has(id)) return this.mem.get(id);
      if (!self.caches) return null;
      try { const r = await (await caches.open(IMG_CACHE)).match(this.key(id)); return r ? await r.blob() : null; } catch (e) { return null; }
    },
    async put(id, blob) {
      this.mem.set(id, blob);
      if (!self.caches) return;
      try { await (await caches.open(IMG_CACHE)).put(this.key(id), new Response(blob, { headers: { 'Content-Type': blob.type } })); } catch (e) {}
    },
    async remove(id) {
      this.mem.delete(id);
      if (self.caches) try { await (await caches.open(IMG_CACHE)).delete(this.key(id)); } catch (e) {}
    },
    async clear() { this.mem.clear(); if (self.caches) try { await caches.delete(IMG_CACHE); } catch (e) {} },
  };

  class AuthError extends Error { constructor(m) { super(m || 'AUTH_REQUIRED'); this.auth = true; } }

  // ---------- Google APIs ----------
  function GoogleRemote(getToken) {
    async function api(method, url, body, headers) {
      const token = getToken();
      if (!token) throw new AuthError();
      const h = Object.assign({ Authorization: 'Bearer ' + token }, headers || {});
      let payload = body;
      if (body && !(body instanceof Blob) && typeof body !== 'string') { payload = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
      let res;
      try { res = await fetch(url, { method, headers: h, body: payload }); } catch (e) { const err = new Error('Offline'); err.offline = true; throw err; }
      if (res.status === 401) throw new AuthError();
      if (!res.ok) {
        let msg = res.status + ' ' + res.statusText;
        try { const j = await res.json(); if (j.error && j.error.message) msg = j.error.message; } catch (e) {}
        const err = new Error(msg); err.status = res.status; throw err;
      }
      return res;
    }
    const json = async (m, u, b, h) => (await api(m, u, b, h)).json();
    const findFile = async (q) => (await json('GET', DRIVE + '/files?spaces=drive&pageSize=10&fields=files(id,name)&orderBy=createdTime&q=' +
      encodeURIComponent(q + ' and trashed=false'))).files[0] || null;
    const create = async (name, mimeType, parent) => json('POST', DRIVE + '/files?fields=id', { name, mimeType, parents: [parent] });
    const fileOk = async id => {
      try { const f = await json('GET', DRIVE + '/files/' + id + '?fields=id,trashed'); return !f.trashed; } catch (e) { if (e.status === 404) return false; throw e; }
    };
    const range = (tab, a1) => encodeURIComponent(tab + '!' + a1);

    let ids = null;
    return {
      kind: 'google',
      async user() {
        const u = (await json('GET', DRIVE + '/about?fields=user(displayName,emailAddress,photoLink)')).user;
        return { email: u.emailAddress, name: u.displayName || u.emailAddress, photo: u.photoLink || '' };
      },
      /** Finds or creates ACode data/, images/ and the spreadsheet; known ids are checked, not searched. */
      async setup(known) {
        if (ids) return ids; // checked once per session
        if (known && known.sheet && await fileOk(known.sheet) && await fileOk(known.images)) { ids = known; return ids; }
        const folder = (await findFile("name='" + esc(FOLDER_NAME) + "' and mimeType='" + FOLDER_MIME + "' and 'root' in parents")) ||
          await create(FOLDER_NAME, FOLDER_MIME, 'root');
        const imgs = (await findFile("name='" + esc(IMAGES_NAME) + "' and mimeType='" + FOLDER_MIME + "' and '" + folder.id + "' in parents")) ||
          await create(IMAGES_NAME, FOLDER_MIME, folder.id);
        const sheet = (await findFile("name='" + esc(SHEET_NAME) + "' and mimeType='" + SHEET_MIME + "' and '" + folder.id + "' in parents")) ||
          await create(SHEET_NAME, SHEET_MIME, folder.id);
        const meta = await json('GET', SHEETS + '/' + sheet.id + '?fields=sheets.properties(sheetId,title)');
        const tabs = meta.sheets.map(s => s.properties);
        const reqs = [];
        const has = title => tabs.some(x => x.title === title);
        // A new spreadsheet has one empty tab named in the user's language: that one becomes Codes.
        if (!has('Codes') && tabs.length === 1 && !has('Settings')) {
          reqs.push({ updateSheetProperties: { properties: { sheetId: tabs[0].sheetId, title: 'Codes' }, fields: 'title' } });
        } else if (!has('Codes')) reqs.push({ addSheet: { properties: { title: 'Codes' } } });
        if (!has('Settings')) reqs.push({ addSheet: { properties: { title: 'Settings' } } });
        if (reqs.length) await json('POST', SHEETS + '/' + sheet.id + ':batchUpdate', { requests: reqs });
        const meta2 = await json('GET', SHEETS + '/' + sheet.id + '?fields=sheets.properties(sheetId,title)');
        const tabId = t => meta2.sheets.map(s => s.properties).find(p => p.title === t).sheetId;
        ids = { folder: folder.id, images: imgs.id, sheet: sheet.id, codesTab: tabId('Codes'), settingsTab: tabId('Settings') };
        // Header rows (kept when they already exist), frozen and bold.
        for (const [tab, cols, tid] of [['Codes', COLUMNS, ids.codesTab], ['Settings', SETTINGS_COLUMNS, ids.settingsTab]]) {
          const head = (await json('GET', SHEETS + '/' + ids.sheet + '/values/' + range(tab, '1:1'))).values;
          if (!head || !head[0] || !head[0].length) {
            await json('PUT', SHEETS + '/' + ids.sheet + '/values/' + range(tab, 'A1') + '?valueInputOption=RAW', { values: [cols] });
            await json('POST', SHEETS + '/' + ids.sheet + ':batchUpdate', { requests: [
              { updateSheetProperties: { properties: { sheetId: tid, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
              { repeatCell: { range: { sheetId: tid, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
            ] });
          }
        }
        return ids;
      },
      /** Rows of a tab as objects (by header name) with their 1-based row number in _row. */
      async read(tab) {
        const res = await json('GET', SHEETS + '/' + ids.sheet + '/values/' + range(tab, 'A1:Z') + '?valueRenderOption=UNFORMATTED_VALUE');
        const values = res.values || [];
        const head = (values[0] || []).map(String);
        return { head, rows: values.slice(1).map((r, i) => {
          const o = { _row: i + 2 };
          head.forEach((h, j) => { o[h] = r[j] == null ? '' : String(r[j]); });
          return o;
        }).filter(o => o[head[0]]) };
      },
      async cell(tab, a1) {
        const v = (await json('GET', SHEETS + '/' + ids.sheet + '/values/' + range(tab, a1))).values;
        return v && v[0] ? String(v[0][0]) : '';
      },
      async writeHead(tab, head) {
        await json('PUT', SHEETS + '/' + ids.sheet + '/values/' + range(tab, 'A1') + '?valueInputOption=RAW', { values: [head] });
      },
      async update(tab, row, values) {
        await json('PUT', SHEETS + '/' + ids.sheet + '/values/' + range(tab, 'A' + row) + '?valueInputOption=RAW', { values: [values] });
      },
      async append(tab, values) {
        const r = await json('POST', SHEETS + '/' + ids.sheet + '/values/' + range(tab, 'A1') +
          ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { values: [values] });
        const m = /![A-Z]+(\d+)/.exec((r.updates && r.updates.updatedRange) || '');
        return m ? Number(m[1]) : null;
      },
      async deleteRow(tab, row) {
        const sheetId = tab === 'Codes' ? ids.codesTab : ids.settingsTab;
        await json('POST', SHEETS + '/' + ids.sheet + ':batchUpdate', { requests: [
          { deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row } } }] });
      },
      async upload(blob, name) {
        const boundary = 'acode' + Math.random().toString(36).slice(2);
        const meta = JSON.stringify({ name, parents: [ids.images], mimeType: blob.type || 'image/jpeg' });
        const body = new Blob(['--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + boundary +
          '\r\nContent-Type: ' + (blob.type || 'image/jpeg') + '\r\n\r\n', blob, '\r\n--' + boundary + '--'], { type: 'multipart/related; boundary=' + boundary });
        return (await json('POST', UPLOAD + '/files?uploadType=multipart&fields=id', body, { 'Content-Type': 'multipart/related; boundary=' + boundary })).id;
      },
      async trash(id) {
        try { await json('PATCH', DRIVE + '/files/' + id + '?fields=id', { trashed: true }); } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
      },
      async download(id) { return (await api('GET', DRIVE + '/files/' + id + '?alt=media')).blob(); },
      folderUrl() { return ids ? 'https://drive.google.com/drive/folders/' + ids.folder : ''; },
      sheetUrl() { return ids ? 'https://docs.google.com/spreadsheets/d/' + ids.sheet + '/edit' : ''; },
    };
  }

  // ---------- rows <-> codes ----------
  function codeFromRow(r) {
    let recipe = {};
    try { recipe = r.recipe ? JSON.parse(r.recipe) : {}; } catch (e) {}
    return { id: r.id, title: r.title, kind: r.kind === 'single' ? 'single' : 'permanent', format: r.format, text: r.text,
      bytes: r.bytes, recipe, bg: r.bg, accent: r.accent, imageId: r.imageId, note: r.note,
      createdAt: r.createdAt, updatedAt: r.updatedAt, usedAt: r.usedAt };
  }
  function rowFromCode(c, head) {
    return head.map(h => {
      if (h === 'recipe') return JSON.stringify(c.recipe || {});
      const v = c[h];
      return v == null ? '' : String(v);
    });
  }

  // ---------- the store ----------
  const listeners = new Set();
  const Store = {
    user: null,          // {email, name, photo}
    codes: [],
    settings: Object.assign({}, DEFAULT_SETTINGS),
    outbox: [],
    status: 'idle',      // idle | syncing | offline | auth | error | nosetup
    error: '',
    lastSync: '',
    remote: null,
    clientId: '',
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit() { listeners.forEach(fn => { try { fn(Store); } catch (e) { console.error(e); } }); },
  };
  // The device's library ("lib.*") is always there; a linked Google account is optional.
  const userKey = k => 'lib.' + k;
  function persist() {
    ls.set(userKey('codes'), Store.codes);
    ls.set(userKey('settings'), Store.settings);
    ls.set(userKey('outbox'), Store.outbox);
    ls.set(userKey('lastSync'), Store.lastSync);
  }
  function loadLocal() {
    Store.codes = ls.get(userKey('codes')) || [];
    Store.settings = Object.assign({}, DEFAULT_SETTINGS, ls.get(userKey('settings')) || {});
    Store.outbox = ls.get(userKey('outbox')) || [];
    Store.lastSync = ls.get(userKey('lastSync')) || '';
  }

  // ----- token -----
  let token = null; // {value, exp}
  let tokenClient = null;
  const tokenValid = () => token && token.exp > Date.now() + 60000;
  function waitForGis() {
    return new Promise((resolve, reject) => {
      let n = 0;
      (function check() {
        if (window.google && google.accounts && google.accounts.oauth2) return resolve();
        if (++n > 100) return reject(new Error('Google sign-in did not load. Check the connection.'));
        setTimeout(check, 100);
      })();
    });
  }
  /** Opens Google's sign-in popup; call it from a click. prompt '' = no questions when already allowed. */
  async function signIn(prompt) {
    if (Store.remote && Store.remote.kind === 'mock') { await afterSignIn(); return; }
    if (!Store.clientId) throw new Error('No Google client id configured (app/config.js).');
    await waitForGis();
    const resp = await new Promise((resolve, reject) => {
      if (!tokenClient) {
        tokenClient = google.accounts.oauth2.initTokenClient({ client_id: Store.clientId, scope: SCOPE, callback: () => {} });
      }
      tokenClient.callback = r => (r && r.access_token ? resolve(r) : reject(new Error((r && r.error_description) || (r && r.error) || 'Sign-in failed')));
      tokenClient.error_callback = e => reject(new Error(e && e.type === 'popup_closed' ? 'Sign-in window closed' : (e && e.message) || 'Sign-in failed'));
      tokenClient.requestAccessToken({ prompt: prompt == null ? '' : prompt, login_hint: Store.user ? Store.user.email : undefined });
    });
    if (!google.accounts.oauth2.hasGrantedAllScopes(resp, SCOPE)) throw new Error('Access to Google Drive files is needed to store your codes.');
    token = { value: resp.access_token, exp: Date.now() + (Number(resp.expires_in) || 3600) * 1000 };
    ls.set('token', token);
    await afterSignIn();
  }
  /**
   * Linking (or re-linking after a token expired). On a new link everything on the device is queued
   * for upload; the following sync then merges it with what's already in that Drive.
   */
  async function afterSignIn() {
    const u = await Store.remote.user();
    const wasLinked = Store.user && Store.user.email === u.email;
    if (!wasLinked) {
      if (ls.get('lastAccount') !== u.email) await relocalizeImages();
      Store.outbox = [];
      const localImgs = new Set(Store.codes.map(c => c.imageId).filter(id => id && id.startsWith('local-')));
      localImgs.forEach(id => Store.outbox.push({ t: 'img', localId: id, name: id + '.jpg' }));
      Store.codes.forEach(c => Store.outbox.push({ t: 'put', code: c }));
      Object.keys(Store.settings).forEach(k => { if (Store.settings[k] !== DEFAULT_SETTINGS[k]) Store.outbox.push({ t: 'set', key: k, value: Store.settings[k] }); });
    }
    Store.user = u;
    ls.set('user', u);
    ls.set('lastAccount', u.email);
    Store.status = 'idle';
    persist();
    Store.emit();
    await sync();
  }
  /** Photos that live in another account's Drive get local ids again, so they're uploaded to this one. */
  async function relocalizeImages() {
    for (const c of Store.codes) {
      if (!c.imageId || c.imageId.startsWith('local-')) continue;
      const blob = await images.get(c.imageId);
      if (!blob) { c.imageId = ''; continue; }
      const id = newId('local-');
      await images.put(id, blob);
      await images.remove(c.imageId);
      c.imageId = id;
    }
  }
  /** Stops syncing. The codes stay on this device (and in Drive). */
  async function signOut() {
    if (token && window.google && google.accounts && google.accounts.oauth2) {
      try { google.accounts.oauth2.revoke(token.value, () => {}); } catch (e) {}
    }
    token = null; ls.set('token', null); ls.set('user', null);
    Store.user = null; Store.outbox = []; Store.status = 'idle'; Store.error = '';
    persist();
    Store.emit();
  }

  // ----- outbox -----
  function enqueue(op) {
    if (!Store.user) { persist(); Store.emit(); return; } // local only: nothing to send
    if (op.t === 'img') { Store.outbox.push(op); persist(); return; }
    if (op.t === 'put' || op.t === 'del') Store.outbox = Store.outbox.filter(o => !(o.t === 'put' && o.code.id === (op.code ? op.code.id : op.id)));
    if (op.t === 'set') Store.outbox = Store.outbox.filter(o => !(o.t === 'set' && o.key === op.key));
    Store.outbox.push(op);
    persist();
    Store.emit();
    scheduleSync();
  }
  let syncTimer = null;
  function scheduleSync(ms) { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync().catch(() => {}), ms == null ? 400 : ms); }

  let syncing = null;
  function sync() {
    if (syncing) { syncing.again = true; return syncing.p; }
    const run = { again: false };
    run.p = (async () => {
      try { do { run.again = false; await syncOnce(); } while (run.again); } finally { syncing = null; }
    })();
    syncing = run;
    return run.p;
  }
  async function syncOnce() {
    if (!Store.user || !Store.remote) return;
    if (Store.remote.kind === 'google' && !tokenValid()) { Store.status = 'auth'; Store.emit(); return; }
    Store.status = 'syncing'; Store.error = ''; Store.emit();
    try {
      const idsKey = 'ids.' + Store.user.email;
      const ids = await Store.remote.setup(ls.get(idsKey));
      ls.set(idsKey, ids);
      applyRetention();
      let codes = await Store.remote.read('Codes');
      if (Store.outbox.length) {
        await push(codes);
        codes = await Store.remote.read('Codes');
      }
      const settings = await Store.remote.read('Settings');
      Store.settings = Object.assign({}, DEFAULT_SETTINGS);
      settings.rows.forEach(r => { Store.settings[r.key] = r.value; });
      Store.codes = overlay(codes.rows.map(codeFromRow));
      applyRetention();
      if (Store.outbox.length) {
        await push(await Store.remote.read('Codes'));
        Store.codes = overlay((await Store.remote.read('Codes')).rows.map(codeFromRow));
      }
      Store.lastSync = nowIso();
      Store.status = 'idle';
      persist();
      prefetchImages();
    } catch (e) {
      Store.status = e.auth ? 'auth' : e.offline ? 'offline' : 'error';
      Store.error = e.auth ? '' : String(e.message || e);
      if (e.auth) { token = null; ls.set('token', null); }
      persist();
    }
    Store.emit();
  }

  /** Server codes with the still-queued local changes applied (edits made while a sync ran). */
  function overlay(codes) {
    Store.outbox.forEach(op => {
      if (op.t === 'put') {
        const i = codes.findIndex(c => c.id === op.code.id);
        if (i >= 0) codes[i] = op.code; else codes.unshift(op.code);
      } else if (op.t === 'del') codes = codes.filter(c => c.id !== op.id);
    });
    return codes;
  }

  /** Sends the outbox in order; stops at the first failure (the rest stays queued). */
  async function push(sheet) {
    let head = sheet.head;
    if (!head.length || COLUMNS.some(c => head.indexOf(c) < 0)) {
      head = head.length ? head.concat(COLUMNS.filter(c => head.indexOf(c) < 0)) : COLUMNS.slice();
      await Store.remote.writeHead('Codes', head);
    }
    const rows = sheet.rows;
    const idCol = String.fromCharCode(65 + head.indexOf('id'));
    // The row may have moved (another device deleted rows): check the id cell before touching it.
    const rowOf = async id => {
      const r = rows.find(x => x.id === id);
      if (!r) return null;
      if (await Store.remote.cell('Codes', idCol + r._row) === id) return r;
      const fresh = await Store.remote.read('Codes');
      rows.length = 0; fresh.rows.forEach(x => rows.push(x));
      return rows.find(x => x.id === id) || null;
    };
    while (Store.outbox.length) {
      const op = Store.outbox[0];
      if (op.t === 'img') {
        const blob = await images.get(op.localId);
        if (blob) {
          const fileId = await Store.remote.upload(blob, op.name || (op.localId + '.jpg'));
          await images.put(fileId, blob);
          await images.remove(op.localId);
          const swap = c => { if (c && c.imageId === op.localId) c.imageId = fileId; };
          Store.codes.forEach(swap);
          Store.outbox.forEach(o => swap(o.code));
        } else {
          Store.codes.forEach(c => { if (c.imageId === op.localId) c.imageId = ''; });
          Store.outbox.forEach(o => { if (o.code && o.code.imageId === op.localId) o.code.imageId = ''; });
        }
      } else if (op.t === 'put') {
        const r = await rowOf(op.code.id);
        const values = rowFromCode(op.code, head);
        if (r) await Store.remote.update('Codes', r._row, values);
        else {
          const n = await Store.remote.append('Codes', values);
          rows.push(Object.assign({ _row: n || 0 }, op.code));
        }
      } else if (op.t === 'del') {
        const r = await rowOf(op.id);
        if (r) {
          await Store.remote.deleteRow('Codes', r._row);
          rows.splice(rows.indexOf(r), 1);
          rows.forEach(x => { if (x._row > r._row) x._row--; });
        }
        if (op.imageId && !op.imageId.startsWith('local-')) await Store.remote.trash(op.imageId);
      } else if (op.t === 'trash') { // the photo of a code was replaced
        await Store.remote.trash(op.id);
      } else if (op.t === 'set') {
        const s = await Store.remote.read('Settings');
        const r = s.rows.find(x => x.key === op.key);
        if (r) await Store.remote.update('Settings', r._row, [op.key, String(op.value)]);
        else await Store.remote.append('Settings', [op.key, String(op.value)]);
      }
      Store.outbox.shift();
      persist();
    }
  }

  /** Used single-use codes older than the retention period are deleted (row + photo to Drive trash). */
  function applyRetention() {
    const days = Number(Store.settings.retentionDays);
    if (!(days > 0)) return;
    const limit = Date.now() - days * 86400000;
    Store.codes.filter(c => c.kind === 'single' && c.usedAt && Date.parse(c.usedAt) < limit)
      .forEach(c => removeCode(c.id, true));
  }

  // ----- public API used by the UI -----
  function saveCode(code, imageBlob) {
    const c = Object.assign({}, code);
    const prev = Store.codes.find(x => x.id === c.id);
    if (!c.id) { c.id = newId('c'); c.createdAt = nowIso(); }
    c.updatedAt = nowIso();
    if (imageBlob) {
      const localId = newId('local-');
      images.put(localId, imageBlob);
      if (prev && prev.imageId) {
        images.remove(prev.imageId);
        if (prev.imageId.startsWith('local-')) Store.outbox = Store.outbox.filter(o => !(o.t === 'img' && o.localId === prev.imageId));
        else if (Store.user) Store.outbox.push({ t: 'trash', id: prev.imageId });
      }
      c.imageId = localId;
      if (Store.user) Store.outbox.push({ t: 'img', localId, name: 'code-' + c.id + '.jpg' });
    }
    Store.codes = prev ? Store.codes.map(x => x.id === c.id ? c : x) : [c].concat(Store.codes);
    enqueue({ t: 'put', code: c });
    return c;
  }
  function removeCode(id, quiet) {
    const c = Store.codes.find(x => x.id === id);
    if (!c) return;
    Store.codes = Store.codes.filter(x => x.id !== id);
    if (c.imageId && c.imageId.startsWith('local-')) {
      images.remove(c.imageId);
      Store.outbox = Store.outbox.filter(o => !(o.t === 'img' && o.localId === c.imageId));
    } else if (c.imageId) images.remove(c.imageId);
    enqueue({ t: 'del', id, imageId: c.imageId });
    if (!quiet) Store.emit();
  }
  function setUsed(id, used) {
    const c = Store.codes.find(x => x.id === id);
    if (c) saveCode(Object.assign({}, c, { usedAt: used ? nowIso() : '' }));
  }
  function setSetting(key, value) {
    Store.settings[key] = String(value);
    enqueue({ t: 'set', key, value: String(value) });
  }

  /** Object URL of a code's original photo (local cache first, then Drive). */
  const urlCache = new Map();
  async function imageUrl(imageId) {
    if (!imageId) return '';
    if (urlCache.has(imageId)) return urlCache.get(imageId);
    let blob = await images.get(imageId);
    if (!blob && !imageId.startsWith('local-') && Store.remote && (Store.remote.kind !== 'google' || tokenValid())) {
      try { blob = await Store.remote.download(imageId); await images.put(imageId, blob); } catch (e) { return ''; }
    }
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    urlCache.set(imageId, url);
    return url;
  }
  async function prefetchImages() {
    for (const c of Store.codes) {
      if (c.imageId && !c.imageId.startsWith('local-') && !(await images.get(c.imageId))) {
        try { await images.put(c.imageId, await Store.remote.download(c.imageId)); } catch (e) { return; }
      }
    }
  }

  /** Starts from the local copy; syncs right away when a valid token is stored. */
  function init(opts) {
    Store.clientId = (opts && opts.clientId) || '';
    Store.remote = (opts && opts.remote) || GoogleRemote(() => tokenValid() ? token.value : null);
    token = ls.get('token');
    Store.user = ls.get('user');
    loadLocal();
    // Ask the browser not to evict the library (photos live in Cache Storage).
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    applyRetention();
    Store.emit();
    if (Store.user) sync();
    window.addEventListener('online', () => scheduleSync(0));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Store.user) scheduleSync(0); });
  }

  window.ACodeStore = { Store, init, signIn, signOut, sync, saveCode, removeCode, setUsed, setSetting, imageUrl,
    hasToken: () => Store.remote && (Store.remote.kind !== 'google' || tokenValid()), newId,
    canSync: () => !!Store.remote && (Store.remote.kind !== 'google' || !!Store.clientId) };
})();
