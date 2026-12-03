// Tiny RFC 4180 CSV parser/writer shared by the app, the phone app and the Mac app's server.
(function (root) {
  const COLUMNS = ['id', 'kind', 'producer', 'title', 'vintages', 'color', 'style', 'country', 'region', 'grapes', 'rating',
    'tasting', 'notes', 'notes_html', 'sources', 'image', 'crop', 'band', 'cover_seed', 'added', 'rated', 'updated', 'order', 'flag'];

  function parse(text) {
    text = String(text || '').replace(/^﻿/, '');
    const rows = []; let row = [], field = '', i = 0, q = false;
    while (i < text.length) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } q = false; i++; continue; }
        field += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === ',') { row.push(field); field = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += c; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    if (!rows.length) return [];
    const head = rows[0];
    return rows.slice(1).filter(r => r.length > 1 || (r[0] || '') !== '').map(r => {
      const o = {}; head.forEach((h, k) => { o[h] = r[k] == null ? '' : r[k]; }); return o;
    });
  }

  function cell(v) {
    v = v == null ? '' : String(v);
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function stringify(rows) {
    const extra = [];
    rows.forEach(r => Object.keys(r).forEach(k => { if (COLUMNS.indexOf(k) < 0 && extra.indexOf(k) < 0 && k[0] !== '_') extra.push(k); }));
    const cols = COLUMNS.concat(extra);
    return cols.join(',') + '\n' + rows.map(r => cols.map(c => cell(r[c])).join(',')).join('\n') + (rows.length ? '\n' : '');
  }

  const api = { COLUMNS, parse, stringify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VXCSV = api;
})(typeof self !== 'undefined' ? self : this);
