// Storage for the Mac app (and the browser version): talks to the small server running on this computer.
(function () {
  async function getJSON(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
  async function postJSON(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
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
    async fetchImage(url) {
      const j = await postJSON('/api/fetch-image', { url });
      const bin = atob(j.data), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new Blob([u], { type: j.type });
    },
    imageURL(name, small) { return '/images/' + (small ? name.replace(/\.jpg$/, '_t.jpg') : name); }
  };
})();
