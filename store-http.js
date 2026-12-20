// Storage for the Mac app (and the browser version): talks to the small server running on this computer.
(function () {
  async function getJSON(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
  async function postJSON(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
  }
  async function sheetCall(action, blob, name) {
    const b = new Uint8Array(await blob.arrayBuffer()); let bin = '';
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    const r = await fetch('/api/sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, name, data: btoa(bin) }) });
    if (r.status === 404) return null;
    const j = await r.json(); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j;
  }
  window.VXStore = {
    kind: 'local',
    needsSetup: () => false,
    async ready() {},
    async load() { const j = await getJSON('/api/wines'); return { rows: j.rows, place: j.data_dir, version: j.version }; },
    async version() { return (await getJSON('/api/version')).version; },
    async saveWine(row) { const j = await postJSON('/api/wine', { wine: row }); return { savedAt: j.saved_at, version: j.version }; },
    async deleteWine(id) { const j = await postJSON('/api/wine/delete', { id }); return { version: j.version }; },
    async backupNow() { return postJSON('/api/backup', {}); },
    async listBackups() { const j = await getJSON('/api/backups'); return { backups: j.backups, where: j.dir }; },
    async restore(name) { const j = await postJSON('/api/backups/restore', { name }); return { rows: j.rows, version: j.version }; },
    exportCSV() { const a = document.createElement('a'); a.href = '/api/export.csv'; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); },
    async saveImage(id, full, thumb) { return (await postJSON('/api/image', { id, full, thumb })).image; },
    async exportPDF(range) {
      const r = await fetch('/api/export-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ range }) });
      if (r.status === 404) { window.open('print.html?style=index&range=' + (range || 0) + '&print=1', '_blank'); return { opened: true }; }
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j;
    },
    // Info sheet: the Mac app saves with a Save dialog and copies to the clipboard natively. In the browser version
    // these answer null, and the app falls back to a download or the web clipboard.
    async saveSheet(blob, name) { return sheetCall('save', blob, name); },
    async copySheet(blob) { const r = await sheetCall('copy', blob, ''); return r && r.copied; },
    // Read a retailer page into a clip (the Mac app reads it; the browser version can't, and answers null).
    async clip(url) {
      const r = await fetch('/api/clip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
      if (r.status === 404) return null;
      const j = await r.json();
      if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.blocked = j.blocked || 0; throw e; }
      return j;
    },
    // Where the text on the clipboard was copied from (the Mac app reads it; elsewhere '').
    async photoSearch(wine, shops) { const r = await fetch('/api/photo-search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wine, shops }) }); if (!r.ok) throw new Error('search failed'); return r.json(); },
    async bridge() { const r = await fetch('/api/bridge'); if (!r.ok) return null; return r.json(); },
    async bridgeCall(what, body) { return postJSON('/api/bridge/' + what, body || {}); },
    async clipSource() { try { const r = await fetch('/api/clipboard-source'); if (!r.ok) return ''; return (await r.json()).url || ''; } catch (e) { return ''; } },
    async inbox() { const r = await fetch('/api/inbox'); if (!r.ok) return []; return (await r.json()).clips || []; },
    async inboxDone(id) { await fetch('/api/inbox/done', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }); },
    async fetchImage(url) {
      const j = await postJSON('/api/fetch-image', { url });
      const bin = atob(j.data), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new Blob([u], { type: j.type });
    },
    imageURL(name, small) { return '/images/' + (small ? name.replace(/\.jpg$/, '_t.jpg') : name); }
  };
})();
