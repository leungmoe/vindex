// Storage for the iPhone app: keeps the catalog in your Dropbox, works offline and syncs when it can.
// With an "App folder" Dropbox app (recommended) every path below is inside Dropbox/Apps/<your app>, and the app
// cannot see anything else in your Dropbox. An older "Full Dropbox" app uses the VINDEX folder instead.
(function () {
  const CFG_KEY = 'vx-dbx', DATA_KEY = 'vx-dbx-data', OPS_KEY = 'vx-dbx-ops';
  const BASE = Object.assign({ api: 'https://api.dropboxapi.com', content: 'https://content.dropboxapi.com', www: 'https://www.dropbox.com' }, read('vx-dbx-base') || {});
  let FOLDER = '', CSV_PATH = '/wines.csv';
  const setFolder = f => { FOLDER = f; CSV_PATH = f + '/wines.csv'; };
  const place = () => FOLDER ? 'Dropbox' + FOLDER : 'Dropbox › Apps › your VINDEX app';
  const REDIRECT = location.origin + location.pathname;

  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  const cfg = () => read(CFG_KEY) || {};
  const setCfg = p => write(CFG_KEY, Object.assign(cfg(), p));
  // The catalog copy and unsynced edits live in IndexedDB: localStorage tops out around 5 MB on iPhone,
  // which a growing catalog would outgrow, and a failed write there would silently drop offline edits.
  const MEM = { data: null, ops: { upsert: {}, del: [] } };
  const IDB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((ok, bad) => {
      const r = indexedDB.open('vindex', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); r.onblocked = () => bad(new Error('blocked'));
    }));
    const tx = (mode, fn) => open().then(db => new Promise((ok, bad) => {
      const t = db.transaction('kv', mode), req = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(req.result); t.onerror = () => bad(t.error); t.onabort = () => bad(t.error || new Error('aborted'));
    }));
    return { get: k => tx('readonly', st => st.get(k)), set: (k, v) => tx('readwrite', st => st.put(v, k)) };
  })();
  async function persist(k, v) {
    try { await IDB.set(k, v); }
    catch (e) { if (!write(k, v)) throw new Error('This phone is out of storage space for VINDEX.'); }
  }
  let loaded = null;
  function loadLocal() {
    return loaded || (loaded = (async () => {
      let d = null, o = null;
      try { d = await IDB.get(DATA_KEY); o = await IDB.get(OPS_KEY); } catch (e) {}
      const lsD = read(DATA_KEY), lsO = read(OPS_KEY);
      d = d || lsD; o = o || lsO;
      MEM.data = d || null; MEM.ops = o || { upsert: {}, del: [] };
      if (lsD || lsO) {   // move an older version's copy out of localStorage
        try { if (d) await IDB.set(DATA_KEY, d); if (o) await IDB.set(OPS_KEY, MEM.ops); localStorage.removeItem(DATA_KEY); localStorage.removeItem(OPS_KEY); } catch (e) {}
      }
    })());
  }
  const clone = o => JSON.parse(JSON.stringify(o));
  const ops = () => clone(MEM.ops);
  const setOps = o => { MEM.ops = clone(o); return persist(OPS_KEY, MEM.ops); };
  const setData = d => { MEM.data = d; return persist(DATA_KEY, d); };
  const hasIdColumn = text => String(text).replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0].split(',').indexOf('id') >= 0;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Dropbox-API-Arg must be ASCII: escape everything else as \uXXXX
  const argHeader = o => JSON.stringify(o).replace(/[\u007f-￿]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  const b64url = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  class Offline extends Error {}

  // ---------- auth ----------
  // Sign-in. On iPhone a home-screen app may hand the Dropbox page to a separate browser sheet, and Dropbox's
  // reply then lands there, where this app's storage can't be seen. So the secret half of the sign-in (the PKCE
  // verifier) stays in the app's own storage, and if the reply lands in the sheet, the sheet shows a one-time code
  // to paste back into the app. The verifier never leaves the app, so that code is useless to anyone else.
  const PKCE_KEY = 'vx-dbx-pkce';
  async function startAuth(appKey) {
    const rnd = new Uint8Array(48); crypto.getRandomValues(rnd);
    const st = new Uint8Array(12); crypto.getRandomValues(st);
    const verifier = b64url(rnd), state = b64url(st);
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    write(PKCE_KEY, { verifier, state, at: Date.now() });
    setCfg({ appKey });
    const url = BASE.www + '/oauth2/authorize?' + new URLSearchParams({
      client_id: appKey, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256',
      token_access_type: 'offline', redirect_uri: REDIRECT, state
    });
    setupScreen();   // shows the paste-code box, for when Dropbox opens in a sheet and the app stays behind it
    setTimeout(() => { location.href = url; }, 50);
  }
  const pending = () => { const p = read(PKCE_KEY); return p && Date.now() - p.at < 30 * 60000 ? p : null; };
  async function tokenCall(params) {
    const r = await fetch(BASE.api + '/oauth2/token', { method: 'POST', body: new URLSearchParams(params) });
    if (!r.ok) throw new Error('Dropbox sign-in failed (' + r.status + '): ' + (await r.text()).slice(0, 200));
    return r.json();
  }
  async function finishAuth(code) {
    const c = cfg();
    const p = pending();
    if (!p || !c.appKey) throw new Error('That sign-in has expired. Tap Connect Dropbox to start again.');
    const j = await tokenCall({ code, grant_type: 'authorization_code', code_verifier: p.verifier, client_id: c.appKey, redirect_uri: REDIRECT });
    if (!j.refresh_token) throw new Error('Dropbox didn’t give a lasting sign-in. Tap Connect Dropbox to try again.');
    setCfg({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 14400) * 1000 - 60000 });
    localStorage.removeItem(PKCE_KEY);
  }
  async function token(force) {
    const c = cfg();
    if (!force && c.access && c.exp > Date.now()) return c.access;
    if (!navigator.onLine) throw new Offline('offline');
    let j;
    try { j = await tokenCall({ grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.appKey }); }
    catch (e) { if (e instanceof TypeError) throw new Offline('offline'); throw e; }
    setCfg({ access: j.access_token, exp: Date.now() + (j.expires_in || 14400) * 1000 - 60000 });
    return j.access_token;
  }
  async function call(url, opts, retry) {
    let r;
    try { r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + await token(false) }, opts.headers) })); }
    catch (e) { if (e instanceof Offline || e instanceof TypeError) throw new Offline('offline'); throw e; }
    if (r.status === 401 && !retry) { await token(true); return call(url, opts, true); }
    return r;
  }
  async function rpc(path, args) {
    const r = await call(BASE.api + '/2/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch (e) {}
    if (!r.ok) { const err = new Error((j && j.error_summary) || ('Dropbox ' + r.status)); err.status = r.status; err.summary = (j && j.error_summary) || ''; throw err; }
    return j;
  }
  async function download(path, asBlob) {
    const r = await call(BASE.content + '/2/files/download', { method: 'POST', headers: { 'Dropbox-API-Arg': argHeader({ path }) } });
    if (r.status === 409) { const t = await r.text(); if (/not_found/.test(t)) return null; throw new Error('Dropbox: ' + t.slice(0, 200)); }
    if (!r.ok) { const e = new Error('Dropbox ' + r.status); e.status = r.status; e.wait = +(r.headers.get('Retry-After') || 0); throw e; }
    let meta = {}; try { meta = JSON.parse(r.headers.get('Dropbox-API-Result') || '{}'); } catch (e) {}
    return { body: asBlob ? await r.blob() : await r.text(), rev: meta.rev || null };
  }
  async function upload(path, body, rev) {
    const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'overwrite' };
    const r = await call(BASE.content + '/2/files/upload', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': argHeader({ path, mode, autorename: false, mute: true }) }, body });
    if (r.status === 409) { const t = await r.text(); const e = new Error('conflict'); e.conflict = /conflict/.test(t); e.detail = t; throw e; }
    if (!r.ok) throw new Error('Dropbox upload ' + r.status);
    return (await r.json()).rev;
  }

  // ---------- catalog sync ----------
  function applyOps(rows, o) {
    const byId = {}; rows.forEach((r, i) => { byId[r.id] = i; });
    const out = rows.slice();
    Object.keys(o.upsert).forEach(id => { if (id in byId) out[byId[id]] = Object.assign({}, out[byId[id]], o.upsert[id]); else out.unshift(o.upsert[id]); });
    return o.del.length ? out.filter(r => o.del.indexOf(r.id) < 0) : out;
  }
  let syncing = null;
  async function sync() {
    if (syncing) { await syncing.catch(() => {}); }
    syncing = (async () => {
      for (let attempt = 0; attempt < 4; attempt++) {
        await loadLocal();
        await findCatalog();
        const snap = ops();
        const remote = await download(CSV_PATH);
        if (remote && remote.body.trim() && !hasIdColumn(remote.body)) throw new Error('wines.csv in Dropbox looks damaged, so nothing was overwritten. Restore a backup from the Mac.');
        let rows, restoring = false;
        if (remote) rows = VXCSV.parse(remote.body);
        else if (MEM.data && MEM.data.csv) { rows = VXCSV.parse(MEM.data.csv); restoring = rows.length > 0; }   // file gone from Dropbox: put this phone's copy back
        else rows = [];
        const hasOps = Object.keys(snap.upsert).length || snap.del.length;
        let rev = remote ? remote.rev : null;
        if (hasOps || restoring) {
          rows = applyOps(rows, snap);
          try { rev = await upload(CSV_PATH, VXCSV.stringify(rows), rev); }
          catch (e) { if (e.conflict) continue; throw e; }
          const now = ops();   // drop the ops we just wrote, keep any made meanwhile
          Object.keys(snap.upsert).forEach(id => { if (JSON.stringify(now.upsert[id]) === JSON.stringify(snap.upsert[id])) delete now.upsert[id]; });
          now.del = now.del.filter(id => snap.del.indexOf(id) < 0);
          await setOps(now);
        }
        await setData({ rev, csv: VXCSV.stringify(rows) });
        return { rows, rev };
      }
      throw new Error('Dropbox kept changing while saving; try again.');
    })();
    try { return await syncing; } finally { syncing = null; }
  }
  // Where the catalog is: the app folder's top level, or VINDEX for a Full Dropbox app. Checked until found.
  async function findCatalog() {
    if (cfg().folder != null) return;
    const at = async p => { try { await rpc('files/get_metadata', { path: p }); return true; } catch (e) { if (e.status === 409) return false; throw e; } };
    if (await at('/wines.csv')) { setCfg({ folder: '' }); setFolder(''); }
    else if (await at('/VINDEX/wines.csv')) { setCfg({ folder: '/VINDEX' }); setFolder('/VINDEX'); }
    else setFolder('');
  }
  function cachedRows() { const d = MEM.data; return applyOps(d ? VXCSV.parse(d.csv) : [], ops()); }
  async function queue(fn) { await loadLocal(); const o = ops(); fn(o); await setOps(o); }

  // Same rule as the Mac: the last 10, the last of each day for 30 days, the last of each month for 2 years.
  async function pruneBackups() {
    const j = await rpc('files/list_folder', { path: FOLDER + '/backups' });
    const names = j.entries.map(e => e.name).filter(n => /^wines-\d{8}-\d{6}\.csv$/.test(n)).sort().reverse();
    const p = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
    const dayCut = ymd(new Date(Date.now() - 30 * 864e5)), m = new Date(); m.setMonth(m.getMonth() - 24); const monCut = ymd(m).slice(0, 6);
    const keep = new Set(names.slice(0, 10)), days = {}, mons = {};
    names.forEach(n => { const d = n.slice(6, 14), mo = n.slice(6, 12); if (d >= dayCut && !days[d]) days[d] = n; if (mo >= monCut && !mons[mo]) mons[mo] = n; });
    Object.values(days).concat(Object.values(mons)).forEach(n => keep.add(n));
    const drop = names.filter(n => !keep.has(n)).map(n => ({ path: FOLDER + '/backups/' + n }));
    if (drop.length) await rpc('files/delete_batch', { entries: drop });
  }

  // ---------- clips from the "Send to VINDEX" Shortcut (inbox folder) ----------
  async function inbox() {
    let j; try { j = await rpc('files/list_folder', { path: FOLDER + '/inbox' }); } catch (e) { return []; }
    const files = j.entries.filter(e => e['.tag'] === 'file' && /\.json$/i.test(e.name)).map(e => e.name).sort();
    const out = [];
    for (const n of files) {
      try {
        const d = await download(FOLDER + '/inbox/' + n); if (!d) continue;
        const c = JSON.parse(d.body), url = String(c.url || c.URL || '').trim(); let site = '';
        try { site = new URL(url).hostname.replace(/^www\./, ''); } catch (e) {}
        const paragraphs = String(c.body || c.text || c.Body || '').replace(/\r\n?/g, '\n').split(/\n+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 2).slice(0, 40);
        const images = [];
        if (c.image && /^[\w.\- ]{1,120}$/.test(String(c.image))) { const im = await download(FOLDER + '/inbox/' + c.image, true); if (im) images.push(URL.createObjectURL(im.body)); }
        if (!images.length && Array.isArray(c.images)) c.images.map(String).filter(u => /^https?:\/\//.test(u)).slice(0, 6).forEach(u => images.push(u));   // sent from the Mac's browser bookmark
        out.push({ id: n, url, site, title: String(c.title || c.Title || '').trim(), paragraphs, images, image: c.image || '', fromPhone: c.source !== 'browser' });
      } catch (e) {}
    }
    return out;
  }
  async function inboxDone(id) {
    const entries = [{ path: FOLDER + '/inbox/' + id }];
    try { const d = await download(FOLDER + '/inbox/' + id); const c = d && JSON.parse(d.body); if (c && c.image) entries.push({ path: FOLDER + '/inbox/' + c.image }); } catch (e) {}
    await rpc('files/delete_batch', { entries });
  }

  // ---------- images ----------
  // Label photos: kept on the phone after the first download. At most 4 download at once, so a first
  // launch with hundreds of covers doesn't trip Dropbox's rate limit; a rate-limited one waits and retries.
  const urls = {}, inflight = {}, waiting = [];
  let active = 0;
  const slot = fn => new Promise((ok, bad) => {
    const run = () => { active++; fn().then(ok, bad).finally(() => { active--; const n = waiting.shift(); if (n) n(); }); };
    if (active < 4) run(); else waiting.push(run);
  });
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  function imageURL(name, small) {
    const file = small ? name.replace(/\.jpg$/, '_t.jpg') : name;
    if (urls[file]) return Promise.resolve(urls[file]);
    return inflight[file] || (inflight[file] = (async () => {
      const key = 'https://vindex.local/img/' + file;
      let cache = null; try { cache = await caches.open('vx-images'); } catch (e) {}
      const res = cache && await cache.match(key);
      if (res) return (urls[file] = URL.createObjectURL(await res.blob()));
      const d = await slot(async () => {
        for (let i = 0; ; i++) {
          try { return await download(FOLDER + '/images/' + file, true); }
          catch (e) { if (e.status !== 429 || i >= 3) throw e; await pause((e.wait || 2) * 1000 * (i + 1)); }
        }
      });
      if (!d) return '';
      if (cache) { try { await cache.put(key, new Response(d.body, { headers: { 'Content-Type': 'image/jpeg' } })); } catch (e) {} }
      return (urls[file] = URL.createObjectURL(d.body));
    })().finally(() => { delete inflight[file]; }));
  }
  async function dataURLtoBlob(u) { return (await fetch(u)).blob(); }

  // ---------- setup screen ----------
  // Shown when Dropbox's reply lands outside the app (the sheet): hand the code back by copy and paste.
  function codeScreen(code) {
    const box = document.createElement('div');
    box.className = 'setup';
    box.innerHTML = '<div class="setup-in"><div class="wordmark" style="font-size:30px"><b>VIN</b><span>DEX</span></div>' +
      '<h1>One more step</h1><p>Copy this code, close this page, and paste it into VINDEX on your home screen.</p>' +
      '<code class="setup-code">' + esc(code) + '</code><button class="primary" id="vxCopy">Copy code</button></div>';
    document.body.appendChild(box);
    box.querySelector('#vxCopy').onclick = async e => {
      try { await navigator.clipboard.writeText(code); e.target.textContent = 'Copied. Now switch back to VINDEX.'; }
      catch (err) { const r = document.createRange(); r.selectNodeContents(box.querySelector('.setup-code')); getSelection().removeAllRanges(); getSelection().addRange(r); }
    };
  }
  function setupScreen(message) {
    const c = cfg(), wait = pending();
    document.querySelectorAll('.setup').forEach(n => n.remove());
    const box = document.createElement('div');
    box.className = 'setup';
    box.innerHTML = '<div class="setup-in"><div class="wordmark" style="font-size:30px"><b>VIN</b><span>DEX</span></div>' +
      '<h1>Connect your Dropbox</h1>' +
      '<p>Your catalog lives in your VINDEX app’s folder in Dropbox (Apps › your app), the same one the Mac app uses. VINDEX can’t see anything else in your Dropbox. Connect once and it stays signed in on this phone.</p>' +
      (message ? '<p class="setup-err">' + esc(message) + '</p>' : '') +
      '<label for="vxKey">Dropbox app key</label><input id="vxKey" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(c.appKey || '') + '" placeholder="From your Dropbox app’s Settings tab">' +
      '<button class="primary" id="vxGo">Connect Dropbox</button>' +
      (wait ? '<div class="setup-paste"><label for="vxCode">Dropbox showed you a code instead?</label><input id="vxCode" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste it here"><button id="vxFinish">Finish connecting</button></div>' : '') +
      '<details><summary>Redirect URI for your Dropbox app</summary><p>Add this exact address under OAuth 2 › Redirect URIs in your Dropbox app’s Settings:</p><code>' + esc(REDIRECT) + '</code></details></div>';
    document.body.appendChild(box);
    box.querySelector('#vxGo').onclick = () => {
      const k = box.querySelector('#vxKey').value.trim();
      if (!k) { box.querySelector('#vxKey').focus(); return; }
      startAuth(k);
    };
    const fin = box.querySelector('#vxFinish');
    if (fin) fin.onclick = async () => {
      const code = box.querySelector('#vxCode').value.trim();
      if (!code) { box.querySelector('#vxCode').focus(); return; }
      fin.disabled = true; fin.textContent = 'Connecting…';
      try { await finishAuth(code); location.replace(REDIRECT); }
      catch (e) { setupScreen(e.message); }
    };
  }

  window.VXStore = {
    kind: 'dropbox',
    async ready() {
      const q = new URLSearchParams(location.search);
      if (q.get('code')) {
        const p = pending();
        // Reply landed somewhere that didn't start this sign-in (the sheet): show the code to paste into the app.
        if (!p || !cfg().appKey) { history.replaceState(null, '', REDIRECT); codeScreen(q.get('code')); return new Promise(() => {}); }
        if (q.get('state') !== p.state) { history.replaceState(null, '', REDIRECT); codeScreen(q.get('code')); return new Promise(() => {}); }   // another window's sign-in
        try { await finishAuth(q.get('code')); }
        catch (e) { history.replaceState(null, '', REDIRECT); setupScreen(e.message); return new Promise(() => {}); }
        history.replaceState(null, '', REDIRECT);
      } else if (q.get('error')) {
        history.replaceState(null, '', REDIRECT); setupScreen('Dropbox said: ' + (q.get('error_description') || q.get('error'))); return new Promise(() => {});
      }
      if (!cfg().refresh) { setupScreen(); return new Promise(() => {}); }
      await loadLocal();
      const c = cfg();
      if (c.folder != null) setFolder(c.folder);
      else if (MEM.data) setCfg({ folder: '/VINDEX' }), setFolder('/VINDEX');   // set up by an earlier version
    },
    // On launch the saved copy shows at once ({ cached: true }); the app then asks again with { fresh: true }
    // to sync with Dropbox in the background, like Notes does.
    async load(opts) {
      if (!(opts && opts.fresh) && MEM.data && MEM.data.csv) {
        const o = MEM.ops, waiting = Object.keys(o.upsert || {}).length + (o.del || []).length;
        return { rows: cachedRows(), place: place(), version: MEM.data.rev, cached: true, offline: waiting > 0 };
      }
      try {
        const s = await sync();
        const r = { rows: s.rows, place: place(), version: s.rev };
        if (!s.rev && !s.rows.length) r.notice = 'Connected to Dropbox, but your catalog isn’t in this app’s folder yet. On your Mac, choose File › Change Catalog Folder… and pick Dropbox › Apps › your VINDEX app. It will show up here by itself.';
        return r;
      }
      catch (e) {
        if (e instanceof Offline || !navigator.onLine) return { rows: cachedRows(), place: place(), version: (MEM.data || {}).rev, offline: true };
        throw e;
      }
    },
    async version() { try { const m = await rpc('files/get_metadata', { path: CSV_PATH }); return m.rev; } catch (e) { if (e.status === 409) return null; throw e; } },
    async saveWine(row) {
      row = Object.assign({}, row, { updated: new Date().toISOString().slice(0, 19) });   // same clock format as the Mac, so clashing edits merge by time
      await queue(o => { o.upsert[row.id] = row; o.del = o.del.filter(x => x !== row.id); });
      try { const s = await sync(); return { savedAt: Date.now(), version: s.rev, rows: s.rows }; }
      catch (e) { if (e instanceof Offline || !navigator.onLine) return { queued: true }; throw e; }
    },
    async deleteWine(id) {
      await queue(o => { delete o.upsert[id]; if (o.del.indexOf(id) < 0) o.del.push(id); });
      try { const s = await sync(); return { version: s.rev }; } catch (e) { if (e instanceof Offline) return { queued: true }; throw e; }
    },
    async backupNow(auto) {
      const last = +(localStorage.getItem('vx-dbx-lastbk') || 0);
      if (auto && Date.now() - last < 30 * 60 * 1000) return {};
      const d = new Date(), p = n => String(n).padStart(2, '0');
      const name = 'wines-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.csv';
      await rpc('files/copy_v2', { from_path: CSV_PATH, to_path: FOLDER + '/backups/' + name, autorename: true });
      localStorage.setItem('vx-dbx-lastbk', String(Date.now()));
      pruneBackups().catch(() => {});
      return { backup: name };
    },
    async listBackups() {
      let j;
      try { j = await rpc('files/list_folder', { path: FOLDER + '/backups' }); } catch (e) { if (e.status === 409) return { backups: [], where: place() + ' › backups' }; throw e; }
      const backups = j.entries.filter(e => /^wines-\d{8}-\d{6}\.csv$/.test(e.name)).map(e => {
        const m = e.name.match(/(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/);
        return { name: e.name, at: new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(), wines: null };
      }).sort((a, b) => b.at - a.at);
      return { backups, where: place() + ' › backups' };
    },
    // A photo by its web address: Dropbox fetches it for us (the phone can't, most sites block that), we read it back, then tidy up.
    async fetchImage(url) {
      if (!/^https?:\/\//.test(url)) throw new Error('not a web address');
      const path = FOLDER + '/.incoming/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let j = await rpc('files/save_url', { path, url });
      for (let i = 0; i < 30 && j && j['.tag'] === 'async_job_id'; i++) {
        await new Promise(ok => setTimeout(ok, i < 5 ? 400 : 1000));
        const s = await rpc('files/save_url/check_job_status', { async_job_id: j.async_job_id });
        if (s['.tag'] === 'complete') { j = s; break; }
        if (s['.tag'] === 'failed') throw new Error('Dropbox couldn’t get that photo');
      }
      try {
        const d = await download(path, true); if (!d) throw new Error('photo missing');
        const head = new Uint8Array(await d.body.slice(0, 12).arrayBuffer()), hx = Array.from(head.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join('');
        const type = hx.startsWith('ffd8') ? 'image/jpeg' : hx === '89504e47' ? 'image/png' : hx === '47494638' ? 'image/gif'
          : (hx === '52494646' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP') ? 'image/webp' : String.fromCharCode(...head.slice(4, 12)).indexOf('ftypavif') === 0 ? 'image/avif' : '';
        if (!type) throw new Error('not an image');
        return new Blob([d.body], { type });
      } finally { rpc('files/delete_v2', { path }).catch(() => {}); }
    },
    async restore(name) {
      await this.backupNow(false).catch(() => {});
      const d = await download(FOLDER + '/backups/' + name);
      if (!d) throw new Error('Backup not found');
      if (d.body.trim() && !hasIdColumn(d.body)) throw new Error('That backup is unreadable.');
      const cur = await download(CSV_PATH);
      const rev = await upload(CSV_PATH, d.body, cur ? cur.rev : null);
      await setOps({ upsert: {}, del: [] });
      await setData({ rev, csv: d.body });
      return { rows: VXCSV.parse(d.body), version: rev };
    },
    exportCSV(rows) {
      const blob = new Blob([VXCSV.stringify(rows || cachedRows())], { type: 'text/csv' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vindex-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
    },
    async saveImage(id, full, thumb) {
      const name = id + '-' + Date.now() + '.jpg';
      const fb = await dataURLtoBlob(full), tb = await dataURLtoBlob(thumb);
      await upload(FOLDER + '/images/' + name, fb, null);
      await upload(FOLDER + '/images/' + name.replace(/\.jpg$/, '_t.jpg'), tb, null);
      urls[name] = URL.createObjectURL(fb); urls[name.replace(/\.jpg$/, '_t.jpg')] = URL.createObjectURL(tb);
      return name;
    },
    imageURL,
    inbox, inboxDone,
    async disconnect() { localStorage.removeItem(CFG_KEY); localStorage.removeItem(DATA_KEY); try { await IDB.set(DATA_KEY, null); } catch (e) {} location.reload(); }
  };
})();
