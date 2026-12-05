/* VINDEX front end. Plain JavaScript, no build step. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fold = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const keyOf = x => fold(x).replace(/[^a-z0-9]/g, '');
  const cap = x => String(x).replace(/(^|[\s\-'’])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const COLORS = ['All', 'Red', 'White', 'Orange', 'Rosé', 'Sparkling', 'No color'];
  const DOT = { Red: 'var(--red)', White: 'var(--whitew)', Orange: 'var(--orange)', 'Rosé': 'var(--rose)' };
  const HUES = ['Red', 'White', 'Orange', 'Rosé'];
  const STAR = '<svg viewBox="0 0 20 20"><path d="M10 2.6L12.2 7.4L17.4 7.9L13.5 11.4L14.6 16.6L10 13.9L5.4 16.6L6.5 11.4L2.6 7.9L7.8 7.4Z"/></svg>';
  const X10 = '<svg viewBox="0 0 10 10"><path d="M1 1L9 9M9 1L1 9" fill="none"/></svg>';
  const PREFS = 'vindex-prefs';
  const PENDING = 'vindex-pending';

  // ---------- state ----------
  const S = {
    wines: [], byId: {}, q: '', color: 'All', filters: [], view: 'grid', lstyle: 'type', size: 'm',
    sort: 'date', dir: -1, period: 3, side: 'grapes', tagQ: '', showAll: false, open: null, pv: null,
    save: 'saved', savedAt: 0, dataDir: '', sheetShort: true, cardPos: 'line', cardSize: null, edScale: 1, expRange: 0, gaps: false, gapKinds: ['style', 'photo'], gq: [], gi: 0, gap: null
  };
  try { Object.assign(S, JSON.parse(localStorage.getItem(PREFS) || '{}')); } catch (e) {}
  S.open = null; S.q = ''; S.filters = S.filters || [];
  const prefs = () => { try { localStorage.setItem(PREFS, JSON.stringify({ view: S.view, lstyle: S.lstyle, size: S.size, sort: S.sort, dir: S.dir, period: S.period, side: S.side, color: S.color, cardPos: S.cardPos, cardSize: S.cardSize, edScale: S.edScale, expRange: S.expRange, gapKinds: S.gapKinds, sheetShort: S.sheetShort })); } catch (e) {} };

  // ---------- data helpers ----------
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function cleanGrapes(g) {
    return String(g || '').replace(/(Blaufrankisch)(Cabernet Franc)(Syrah)/, '$1, $2, $3')
      .split(/,|\band\b|#|\//).map(x => x.replace(/\d+\s*%/g, '').replace(/\b(grape\s+)?(varieties|variety|varietals?)\b\s*:?/gi, '').replace(/\(.*?\)/g, '').trim())
      .filter(x => x.length > 2 && /[a-z]/i.test(x)).map(x => x.charAt(0).toUpperCase() + x.slice(1));
  }
  function fromRow(r) {
    return {
      id: r.id, kind: r.kind || 'wine', producer: r.producer || '', title: r.title || (r.producer ? '' : 'Untitled'), vintages: r.vintages || '', color: r.color || '', style: r.style || 'Still',
      country: r.country || '', region: r.region || '', grapes: r.grapes || '', rating: parseInt(r.rating, 10) || 0, tasting: r.tasting || '',
      notes: r.notes || '', notes_html: r.notes_html || '', sources: r.sources || '', image: r.image || '', crop: r.crop || '', band: r.band || '', cover_seed: parseInt(r.cover_seed, 10) || 0,
      added: r.added || '', rated: r.rated || '', updated: r.updated || '', order: parseInt(r.order, 10) || 0, flag: r.flag || ''
    };
  }
  function toRow(w) {
    return { id: w.id, kind: w.kind, producer: w.producer, title: w.title, vintages: w.vintages, color: w.color, style: w.style, country: w.country, region: w.region,
      grapes: w.grapes, rating: w.rating ? String(w.rating) : '', tasting: w.tasting, notes: w.notes, notes_html: w.notes_html, sources: w.sources,
      image: w.image, crop: w.crop, band: w.band, cover_seed: w.cover_seed ? String(w.cover_seed) : '', added: w.added, rated: w.rated, order: String(w.order || 0), flag: w.flag };
  }
  const firstVintage = w => (w.vintages.split(/[,\s]+/).filter(Boolean)[0] || '');
  const place = w => [w.region, w.country].filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
  const grapesOf = w => cleanGrapes(w.grapes);
  const sparkling = w => w.style === 'Sparkling';
  const imgTag = (name, small, alt) => '<img data-img="' + esc(name) + '"' + (small ? ' data-small="1"' : '') + ' loading="lazy" decoding="async" alt="' + esc(alt || '') + '">';
  function fmtDate(iso) { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; const now = new Date(); return MONTHS[d.getMonth()] + ' ' + d.getDate() + (d.getFullYear() !== now.getFullYear() ? ', ' + d.getFullYear() : ''); }
  function clock(t) { const d = new Date(t); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0'); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m + ' ' + ap; }
  function dayClock(t) { const d = new Date(t); const same = d.toDateString() === new Date().toDateString(); return (same ? 'Today' : MONTHS[d.getMonth()] + ' ' + d.getDate()) + ', ' + clock(t); }
  const stars = n => n ? '★'.repeat(n) : '';
  const fullName = w => [w.producer, w.title].filter(Boolean).join(' ');
  function photoTag(w, big) {
    const c = String(w.crop || '').split(/\s+/).map(Number);
    if (c.length !== 4 || c.some(v => !isFinite(v)) || c[2] <= 0 || c[3] <= 0) return imgTag(w.image, !big).replace('<img ', '<img class="fill" ');
    return imgTag(w.image, !big).replace('<img ', '<img class="fill" data-crop="' + c.join(' ') + '" ');
  }
  const artOpts = (w, big) => ({ label: w.title, producer: w.producer, hue: w.color, vintage: firstVintage(w), seed: w.cover_seed, fizz: sparkling(w),
    photo: w.image ? photoTag(w, big) : '', band: w.band, grapes: grapesOf(w).join(', ') });
  function coverOf(w, big) { return window.coverHTML(artOpts(w, big)); }

  // ---------- load ----------
  const ST = window.VXStore;
  function setRows(rows) {
    S.wines = rows.map(fromRow).filter(w => w.kind === 'wine');
    S.byId = {}; S.wines.forEach(w => { S.byId[w.id] = w; });
  }
  async function load() {
    try {
      await ST.ready();
      const j = await ST.load();
      S.dataDir = j.place || ''; S.version = j.version;
      setRows(j.rows);
      setSave(j.offline ? 'pending' : 'saved', 0);
      if (j.notice) toast(j.notice, null, null, 20000);
      if (j.cached) setTimeout(syncInBackground, 0);   // shown from the phone's copy: now catch up with Dropbox
    } catch (e) {
      setSave('error');
      toast(ST.kind === 'local' ? 'Could not reach VINDEX. Try quitting and reopening it.' : 'Could not reach Dropbox: ' + e.message);
    }
    flushPending();
    render();
  }
  let bgSync = null;
  function syncInBackground() { return bgSync || (bgSync = doSync().finally(() => { bgSync = null; })); }
  async function doSync() {
    try {
      const j = await ST.load({ fresh: true });
      if (j.notice) toast(j.notice, null, null, 20000);
      if (j.version !== S.version || j.offline) { S.version = j.version; applyRemote(j.rows); }
      setSave(j.offline ? 'pending' : 'saved', 0);
    } catch (e) { if (navigator.onLine) toast('Could not reach Dropbox: ' + e.message); }
  }
  // The phone app was updated in the background: offer to switch now (it also switches next launch).
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => {
    if (e.data && e.data.type === 'vx-updated' && !dirty.size) toast('VINDEX was updated.', 'Reload', () => location.reload(), 10000);
  });
  function applyRemote(rows) {
    const keep = S.open ? S.byId[S.open] : null;
    const mine = new Set(dirty);
    const local = {}; S.wines.forEach(w => { if (mine.has(w.id)) local[w.id] = w; });
    setRows(rows);
    Object.values(local).forEach(w => { if (S.byId[w.id]) S.wines = S.wines.map(x => x.id === w.id ? w : x); else S.wines.unshift(w); S.byId[w.id] = w; });
    if (keep) { if (!S.byId[keep.id]) S.wines.unshift(keep); else S.wines = S.wines.map(w => w.id === keep.id ? keep : w); S.byId[keep.id] = keep; }
    const st = $('#main').scrollTop; render(); $('#main').scrollTop = st;
  }
  // Pick up changes made elsewhere (the phone, or the Mac, through Dropbox).
  let checking = false;
  async function checkRemote() {
    if (checking || dirty.size || S.save === 'saving' || document.hidden) return;
    checking = true;
    try {
      const v = await ST.version();
      if (v && (S.version ? v !== S.version : !S.wines.length)) {   // changed elsewhere, or the catalog just appeared
        const j = await ST.load({ fresh: true });
        if (dirty.size) return;
        S.version = j.version;
        applyRemote(j.rows);
        if (S.save === 'pending') setSave('saved');
      } else if (v) S.version = S.version || v;
    } catch (e) { /* offline or busy: try again later */ }
    finally { checking = false; }
  }
  setInterval(checkRemote, ST.kind === 'local' ? 4000 : 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkRemote(); if (S.save === 'pending' || S.save === 'error') flushPending(); } });
  window.addEventListener('online', () => flushPending());

  // ---------- saving ----------
  const dirty = new Set();
  let saveTimer = null;
  function markDirty(w) { dirty.add(w.id); setSave('saving'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700); }
  async function flush() {
    clearTimeout(saveTimer);
    const ids = Array.from(dirty); dirty.clear();
    if (!ids.length) return true;
    let ok = true, queued = false, remoteRows = null;
    for (const id of ids) {
      const w = S.byId[id]; if (!w) continue;
      try {
        const j = await ST.saveWine(toRow(w));
        if (j.queued) { queued = true; removePending(id); continue; }
        S.savedAt = j.savedAt || Date.now(); if (j.version) S.version = j.version; removePending(id);
        if (j.rows) remoteRows = j.rows;
      }
      catch (e) { ok = false; addPending(w); }
    }
    setSave(!ok ? 'error' : queued ? 'pending' : 'saved', S.savedAt);
    if (remoteRows && !dirty.size) applyRemote(remoteRows);
    if (!ok) setTimeout(flushPending, 10000);
    return ok;
  }
  function addPending(w) { try { const p = JSON.parse(localStorage.getItem(PENDING) || '{}'); p[w.id] = toRow(w); localStorage.setItem(PENDING, JSON.stringify(p)); } catch (e) {} }
  function removePending(id) { try { const p = JSON.parse(localStorage.getItem(PENDING) || '{}'); delete p[id]; localStorage.setItem(PENDING, JSON.stringify(p)); } catch (e) {} }
  function flushPending() {
    let p = {}; try { p = JSON.parse(localStorage.getItem(PENDING) || '{}'); } catch (e) {}
    Object.values(p).forEach(r => { const w = fromRow(r); if (!S.byId[w.id]) { S.wines.unshift(w); } S.byId[w.id] = Object.assign(S.byId[w.id] || w, w); dirty.add(w.id); });
    if (Object.keys(p).length || S.save === 'pending') { if (!Object.keys(p).length && ST.kind === 'dropbox') { syncInBackground(); } else flush(); }
  }
  function setSave(state, at) {
    S.save = state; if (at) S.savedAt = at;
    const dots = [$('#saveDot'), $('#cardDot')];
    dots.forEach(d => { d.className = 'dot' + (state === 'saving' ? ' saving' : state === 'error' ? ' error' : state === 'pending' ? ' pending' : ''); });
    const tip = state === 'saving' ? 'Saving' : state === 'error' ? 'Not saved. Click for options' : state === 'pending' ? 'Saved on this device. Will sync when online' : (S.savedAt ? 'Saved ' + dayClock(S.savedAt) + '. Click for backups' : 'All saved. Click for backups');
    $('#saveTip').textContent = tip; $('#saveBtn').setAttribute('aria-label', tip); $('#cardDot').title = tip;
    $('#saveErr').hidden = state !== 'error';
    if (!$('#bk').hidden) renderBackupStatus();
  }
  window.__vxFlush = () => flush();
  window.addEventListener('beforeunload', e => {
    if (dirty.size || S.save === 'saving') { flush(); if (!/Electron/.test(navigator.userAgent)) { e.preventDefault(); e.returnValue = ''; } }
  });

  // ---------- filtering & sorting ----------
  function inColor(w, c) { return c === 'All' || (c === 'Sparkling' ? sparkling(w) : c === 'No color' ? !w.color : w.color === c); }
  function placeKey(w) { return keyOf(w.region || w.country); }
  function passTags(w) { return S.filters.every(f => f.k === 'g' ? grapesOf(w).some(g => keyOf(g) === f.key) : f.k === 'p' ? keyOf(w.producer) === f.key : placeKey(w) === f.key); }
  function withinPeriod(w) {
    if (!S.period) return true;
    const when = w.rated || w.added;
    if (!when) return false;
    const d = new Date(when), lim = new Date(); lim.setMonth(lim.getMonth() - S.period);
    return d >= lim;
  }
  function shown() {
    const toks = fold(S.q).split(/\s+/).filter(Boolean);
    let list = S.wines.filter(w => inColor(w, S.color) && passTags(w));
    if (toks.length) list = list.filter(w => { const h = fold([w.producer, w.title, w.vintages, w.region, w.country, w.grapes, w.notes.slice(0, 600)].join(' ')); return toks.every(t => h.indexOf(t) >= 0); });
    if (S.sort === 'rating') list = list.filter(w => w.rating > 0 && withinPeriod(w));
    const byDate = (a, b) => (a.added || '').localeCompare(b.added || '') || (b.order - a.order);
    const cmp = S.sort === 'name' ? (a, b) => (fullName(a).localeCompare(fullName(b), undefined, { sensitivity: 'base' }) || a.title.localeCompare(b.title)) * S.dir
      : S.sort === 'rating' ? (a, b) => (b.rating - a.rating) || -byDate(a, b)
      : (a, b) => {
        if (!a.added && b.added) return 1; if (a.added && !b.added) return -1;
        if (!a.added && !b.added) return (a.order - b.order) * (S.dir < 0 ? 1 : -1);
        return byDate(a, b) * S.dir;
      };
    return list.slice().sort(cmp);
  }

  // ---------- render ----------
  function render() {
    if (S.gaps && S.gapColor !== S.color) { S.gapColor = S.color; S.gq = gapQueue(); S.gi = 0; }
    const list = shown();
    const n = S.wines.length;
    $('#count').textContent = S.sort === 'rating' ? list.length + ' rated ' + (S.period ? 'in the last ' + (S.period === 12 ? 'year' : S.period + ' months') : 'of ' + n) : list.length === n ? String(n) : list.length + ' of ' + n;
    $('#count').title = n + ' wines';
    // header controls
    $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
    $('#lstyleGrp').hidden = S.view !== 'list';
    $$('[data-lstyle]').forEach(b => b.classList.toggle('on', b.dataset.lstyle === S.lstyle));
    $$('[data-sort]').forEach(b => {
      const on = b.dataset.sort === S.sort; b.classList.toggle('on', on); b.classList.toggle('up', on && S.dir > 0);
      const lab = b.dataset.sort === 'date' ? 'Sort by date' + (on ? (S.dir < 0 ? ', newest first' : ', oldest first') : '') : b.dataset.sort === 'name' ? 'Sort by name' + (on ? (S.dir > 0 ? ', A to Z' : ', Z to A') : '') : 'Top rated';
      b.setAttribute('aria-label', lab); b.title = lab; b.setAttribute('aria-pressed', on);
    });
    $('#periodGrp').hidden = S.sort !== 'rating';
    $$('[data-period]').forEach(b => b.classList.toggle('on', +b.dataset.period === S.period));
    $('#sizeGrp').hidden = S.view !== 'grid';
    $$('[data-size]').forEach(b => b.classList.toggle('on', b.dataset.size === S.size));
    $('#filterBtn').classList.toggle('on', !$('#drawer').hidden || S.filters.length > 0);
    $('#filterCount').textContent = S.filters.length ? S.filters.length : '';
    $('#filterBtn').setAttribute('aria-expanded', !$('#drawer').hidden);
    renderTabs();
    const wall = $('#wall'), lst = $('#list');
    $('#main').hidden = S.gaps; $('#gaps').hidden = !S.gaps;
    if (S.gaps) { renderGaps(); return; }
    wall.hidden = S.view !== 'grid'; lst.hidden = S.view !== 'list';
    if (S.view === 'grid') { wall.className = 'wall ' + S.size; patchWall(wall, list); }
    else lst.innerHTML = listHTML(list);
    const empty = $('#empty');
    empty.hidden = list.length > 0;
    if (!list.length) {
      if (S.sort === 'rating') empty.textContent = S.period ? 'No wines rated in the last ' + (S.period === 12 ? 'year' : S.period + ' months') + ' yet. Open a wine and give it stars.' : 'No rated wines yet. Open a wine and give it stars.';
      else if (S.q.trim()) empty.textContent = 'Nothing matches. Press Enter to add “' + S.q.trim() + '” as a new wine.';
      else empty.textContent = 'Nothing here. Try another color or remove a filter.';
    }
    if (!$('#drawer').hidden) renderTags();
    hydrate($('#main'));
  }
  function renderTabs() {
    const base = S.wines.filter(passTags);
    let h = COLORS.map(c => {
      const n = base.filter(w => inColor(w, c)).length;
      if (c === 'No color' && !n) return '';
      const dot = c === 'All' ? '' : c === 'Sparkling' ? '<span class="cdot ring"></span>' : c === 'No color' ? '<span class="cdot none"></span>' : '<span class="cdot" style="background:' + DOT[c] + '"></span>';
      return '<button class="tx' + (S.color === c ? ' on' : '') + '" data-color="' + esc(c) + '" aria-pressed="' + (S.color === c) + '">' + dot + esc(c) + '<span class="n">' + n + '</span></button>';
    }).join('');
    if (S.q.trim()) {
      const one = shown().length === 1, t = fold(S.q.replace(/\b(19|20)\d\d\b/g, '').replace(/\s+/g, ' ').trim());
      const exact = S.wines.some(w => fold(w.title) === t || fold(fullName(w)) === t);
      h += '<span class="hint">' + (exact || one ? 'Enter opens this wine. Cmd+Enter adds it as a new one.' : 'Enter adds “' + esc(S.q.trim()) + '” as a new wine.') + '</span>';
    }
    h += S.filters.map((f, i) => '<button class="chip" data-unfilter="' + i + '" aria-label="Remove filter ' + esc(f.label) + '">' + (f.k === 'g' ? '#' : f.k === 'p' ? 'by ' : '@') + esc(f.label) + X10 + '</button>').join('');
    const missing = S.wines.filter(w => w.kind === 'wine' && GAPS.some(g => g.miss(w))).length;
    if (missing) h += '<button class="tx gapsBtn' + (S.gaps ? ' on' : '') + '" id="gapsBtn" aria-pressed="' + S.gaps + '">Fill gaps<span class="n">' + missing + '</span></button>';
    $('#tabs').innerHTML = h;
  }
  function tileHTML(w) {
    const sticker = place(w);
    const aria = [w.title, w.producer ? 'by ' + w.producer : '', w.vintages, w.color, sparkling(w) ? 'Sparkling' : '', place(w), w.rating ? w.rating + ' stars' : ''].filter(Boolean).join(', ');
    return '<button class="tile" data-open="' + w.id + '" aria-label="' + esc(aria) + '">' + coverOf(w) +
      (sticker ? '<span class="sticker" aria-hidden="true">' + (w.region && w.country && w.region !== w.country ? esc(w.region) + '<span class="st-c">, ' + esc(w.country) + '</span>' : esc(sticker)) + '</span>' : '') +
      (w.rating ? '<span class="badge" aria-hidden="true">★' + w.rating + '</span>' : '') + '</button>';
  }
  function barColor(w) { return DOT[w.color] || 'var(--line2)'; }
  function listHTML(list) {
    if (S.lstyle === 'region') {
      const g = {}, order = [];
      list.forEach(w => { const k = w.region || w.country || 'No region yet'; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(w); });
      order.sort((a, b) => (a === 'No region yet') - (b === 'No region yet') || a.localeCompare(b));
      return '<div class="l-region">' + order.map(k => '<section><h3>' + esc(k) + '<span>' + g[k].length + '</span></h3>' + g[k].map(w =>
        '<button class="row" data-open="' + w.id + '"><span class="cdot" style="background:' + barColor(w) + '"></span>' +
        '<span style="min-width:0"><span class="t1">' + (w.producer ? '<span class="pr">' + esc(w.producer) + '</span>' : '') + esc(w.title) + '</span><span class="t2">' + esc(grapesOf(w).join(', ') || ' ') + '</span></span>' +
        '<span class="rt"><span>' + esc(w.vintages) + (w.rating ? ' <span class="mini-stars">' + stars(w.rating) + '</span>' : '') + '</span><span style="color:var(--mut)">' + esc(w.added ? fmtDate(w.added) : '') + '</span></span></button>').join('') + '</section>').join('') + '</div>';
    }
    if (S.lstyle === 'preview') {
      const pid = S.pv && list.some(w => w.id === S.pv) ? S.pv : (list[0] && list[0].id);
      const p = S.byId[pid];
      const rows = list.map(w => '<button class="row' + (w.id === pid ? ' sel' : '') + '" data-open="' + w.id + '" data-pv="' + w.id + '"><span class="cdot" style="background:' + barColor(w) + '"></span><span class="t1">' + (w.producer ? '<span class="pr">' + esc(w.producer) + '</span>' : '') + esc(w.title) + '</span><span class="t2">' + esc(firstVintage(w)) + '</span><span class="t2">' + esc(place(w)) + '</span><span class="t3">' + (w.rating ? '<span class="mini-stars">' + stars(w.rating) + '</span>' : esc(w.added ? fmtDate(w.added) : '')) + '</span></button>').join('');
      let pv = '';
      if (p) {
        const body = (p.notes || '').replace(/^\s*[#@~].*$/gm, '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
        pv = '<div class="pv">' + coverOf(p, true) + '<div class="nm">' + (p.producer ? '<span class="pr">' + esc(p.producer) + '</span>' : '') + esc(p.title) + '</div><div class="mt">' + esc([p.vintages, p.color, sparkling(p) ? 'Sparkling' : '', place(p), p.rating ? stars(p.rating) : ''].filter(Boolean).join('  ·  ')) + '</div>' +
          '<div class="gchips">' + grapesOf(p).map(g => '<span>#' + esc(g.toLowerCase()) + '</span>').join('') + '</div>' +
          (p.tasting ? '<div class="tx2" style="background:var(--acc2);padding:6px 10px;font-style:italic">~ ' + esc(p.tasting) + '</div>' : '') +
          '<div class="tx2">' + esc(body.length > 520 ? body.slice(0, 520).replace(/\s+\S*$/, '') + '…' : body) + '</div></div>';
      }
      return '<div class="l-preview"><div class="rows">' + rows + '</div>' + pv + '</div>';
    }
    return '<div class="l-type">' + list.map(w => '<button class="row" data-open="' + w.id + '"><span class="mini">' + window.coverArt(artOpts(w, false)) + '</span><span class="nm">' + (w.producer ? '<span class="pr">' + esc(w.producer) + '</span>' : '') + esc(w.title) + '</span><span class="mt"><span class="dt">' + (w.added ? esc(fmtDate(w.added)) : 'Notes import') + '</span><span class="a">' +
      esc([w.vintages, w.color, sparkling(w) ? 'Sparkling' : ''].filter(Boolean).join('  ') || ' ') + (w.rating ? ' <span class="mini-stars">' + stars(w.rating) + '</span>' : '') + '</span><span class="b">' + esc(place(w)) + '</span></span></button>').join('') + '</div>';
  }

  // Frame a label photo inside its window: the saved crop box marks the label; fit the window around it,
  // whatever the window's shape, without stretching the photo.
  // Only rebuild the tiles that changed; everything else keeps its loaded photo, so the wall doesn't flicker.
  const hashStr = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  function patchWall(wall, list) {
    const old = new Map();
    for (const el of Array.from(wall.children)) if (el.dataset && el.dataset.open) old.set(el.dataset.open, el);
    const frag = document.createDocumentFragment(), tpl = document.createElement('template');
    list.forEach(w => {
      const html = tileHTML(w), sig = hashStr(html);
      let el = old.get(w.id);
      if (!el || el.dataset.sig !== sig) { tpl.innerHTML = html; el = tpl.content.firstElementChild; el.dataset.sig = sig; }
      frag.appendChild(el);
    });
    wall.replaceChildren(frag);
  }
  // Each photo's shape (width / height), remembered so a crop can be applied before the photo has loaded.
  let SHAPES = {};
  try { SHAPES = JSON.parse(localStorage.getItem('vindex-shapes') || '{}'); } catch (e) {}
  let shapesTimer = null;
  function rememberShape(name, r) { if (SHAPES[name] === r) return; SHAPES[name] = r; clearTimeout(shapesTimer); shapesTimer = setTimeout(() => { try { localStorage.setItem('vindex-shapes', JSON.stringify(SHAPES)); } catch (e) {} }, 1000); }
  function applyCrop(img) {
    const c = img.dataset.crop.split(' ').map(Number), box = img.parentElement;
    const shape = img.naturalWidth ? img.naturalWidth / img.naturalHeight : SHAPES[img.dataset.img];
    if (!shape) return;
    if (img.naturalWidth) rememberShape(img.dataset.img, Math.round(shape * 10000) / 10000);
    const IW = shape, IH = 1, A = box && box.clientHeight ? box.clientWidth / box.clientHeight : 1;
    let rw = c[2] * IW, rh = c[3] * IH;
    if (rw / rh > A) rh = rw / A; else rw = rh * A;
    const k = Math.min(1, IW / rw, IH / rh); rw *= k; rh *= k;
    const x0 = Math.min(Math.max((c[0] + c[2] / 2) * IW - rw / 2, 0), IW - rw), y0 = Math.min(Math.max((c[1] + c[3] / 2) * IH - rh / 2, 0), IH - rh);
    const pct = v => (v * 100).toFixed(3) + '%';
    img.classList.remove('fill');
    img.style.cssText = 'width:' + pct(IW / rw) + ';height:' + pct(IH / rh) + ';left:' + pct(-x0 / rw) + ';top:' + pct(-y0 / rh);
    img.dataset.framed = '1';
  }
  function hydrate(root) {
    $$('img[data-crop]:not([data-framed])', root).forEach(img => {
      if ((img.complete && img.naturalWidth) || SHAPES[img.dataset.img]) applyCrop(img);
      if (!(img.complete && img.naturalWidth)) img.addEventListener('load', () => applyCrop(img), { once: true });
    });
    $$('img[data-img]:not([src])', root).forEach(img => {
      if (IO) { if (!img.dataset.watch) { img.dataset.watch = '1'; IO.observe(img); } return; }
      loadImg(img);
    });
  }
  function loadImg(img) {
    const u = ST.imageURL(img.dataset.img, !!img.dataset.small);
    if (typeof u === 'string') img.src = u; else u.then(x => { if (x) img.src = x; }).catch(() => { delete img.dataset.watch; });
  }
  // On the phone, covers are fetched from its saved copy (or Dropbox) only as they come near the screen,
  // so the first screen of covers appears first instead of waiting behind all the others.
  const IO = ST.kind === 'dropbox' && 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return;
    IO.unobserve(en.target);
    if (!en.target.getAttribute('src')) loadImg(en.target);
  }), { root: document.getElementById('main'), rootMargin: '900px 0px' }) : null;   // #main is the scroller

  // ---------- tags drawer ----------
  function renderTags() {
    $$('[data-side]').forEach(b => b.classList.toggle('on', b.dataset.side === S.side));
    const counts = {};
    S.wines.filter(w => inColor(w, S.color)).forEach(w => {
      const xs = S.side === 'grapes' ? grapesOf(w) : S.side === 'producers' ? [w.producer].filter(Boolean) : [w.region || w.country].filter(Boolean);
      xs.forEach(x => { const k = keyOf(x); if (!k) return; counts[k] = counts[k] || { label: x, n: 0 }; counts[k].n++; });
    });
    let tags = Object.keys(counts).map(k => Object.assign({ key: k }, counts[k])).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    const q = fold(S.tagQ.trim());
    if (q) tags = tags.filter(t => fold(t.label).indexOf(q) >= 0);
    const max = tags.reduce((m, t) => Math.max(m, t.n), 1);
    const fk = S.side === 'grapes' ? 'g' : S.side === 'producers' ? 'p' : 'r';
    const limit = S.showAll || q ? tags.length : 14;
    $('#tags').innerHTML = tags.slice(0, limit).map(t => {
      const on = S.filters.some(f => f.k === fk && f.key === t.key);
      return '<button class="tag' + (on ? ' on' : '') + '" data-tag="' + esc(t.key) + '" data-label="' + esc(t.label) + '" aria-pressed="' + on + '"><span class="nm">' + esc(t.label) + '</span><span class="bw"><span class="bf" style="width:' + Math.round(100 * t.n / max) + '%"></span></span><span class="c">' + t.n + '</span></button>';
    }).join('') + (!q && tags.length > 14 ? '<button class="link" id="moreTags" style="margin:8px 8px 0">' + (S.showAll ? 'Show top 14' : 'Show all ' + tags.length) + '</button>' : '') +
      (!tags.length ? '<p style="font-size:13px;color:var(--mut);margin:8px">' + (S.side === 'producers' ? 'No producers yet. In a wine, put “by” and the producer on the line under the name.' : 'No ' + S.side + ' yet. Add them in a wine with # or @.') + '</p>' : '');
  }

  // ---------- the card / editor ----------
  const ed = $('#ed'), card = $('#card');
  const BY = /^by\s+/i;
  function lineType(t, i) { if (i === 0) return 'title'; if (i === 1 && /^by\s/i.test(t)) return 'producer'; if (/^https?:\/\//i.test(t)) return 'link'; if (t[0] === '#') return 'grape'; if (t[0] === '~') return 'taste'; if (t[0] === '>') return 'who'; if (t[0] === '@') return 'region'; return 'text'; }
  function tagBlocks() {
    const isBlock = n => n.nodeType === 1 && /^(DIV|P)$/.test(n.nodeName);
    const lead = [];
    for (const n of Array.from(ed.childNodes)) { if (isBlock(n)) break; lead.push(n); }
    if (lead.length && lead.some(n => (n.textContent || '').length || n.nodeName === 'BR')) {
      const sel = window.getSelection(), an = sel && sel.anchorNode, ao = sel && sel.anchorOffset;
      const d = document.createElement('div'); ed.insertBefore(d, lead[0]); lead.forEach(n => d.appendChild(n));
      try { if (an && an !== ed && d.contains(an)) sel.collapse(an, ao); } catch (e) {}
    }
    return Array.from(ed.children).map((b, i) => { const t = (b.textContent || '').trim(); const ty = lineType(t, i); if (b.getAttribute('data-t') !== ty) b.setAttribute('data-t', ty); return t; });
  }
  function htmlFor(w) {
    const L = [esc(w.title + (w.vintages ? ' ' + w.vintages : ''))];
    if (w.producer) L.push('by ' + esc(w.producer));
    if (place(w)) L.push('@' + esc(place(w)));
    const g = grapesOf(w); if (g.length) L.push(g.map(x => '#' + esc(x.toLowerCase())).join(' '));
    String(w.notes || '').split(/\n+/).map(x => x.trim()).filter(Boolean).forEach(x => L.push(esc(x)));
    if (w.tasting) L.push('~ ' + esc(w.tasting));
    w.sources.split('\n').filter(Boolean).forEach(s => { if (L.indexOf(esc(s)) < 0) L.push(esc(s)); });
    return L.map(l => '<div>' + l + '</div>').join('');
  }
  function readEditor(w) {
    const lines = tagBlocks();
    const first = lines[0] || '';
    const years = first.match(/\b(19|20)\d\d\b/g) || [];
    const nv = /\bNV\b/.test(first);
    const hasPro = lines.length > 1 && lineType(lines[1], 1) === 'producer';
    w.producer = hasPro ? lines[1].replace(BY, '').replace(/\s+/g, ' ').trim() : '';
    w.title = first.replace(/\b(19|20)\d\d\b/g, '').replace(/\bNV\b/, '').replace(/[,\s]+$/, '').replace(/\s+/g, ' ').trim() || (w.producer ? '' : 'Untitled');
    w.vintages = years.length ? Array.from(new Set(years)).join(', ') : nv ? 'NV' : '';
    const grapes = [], taste = [], sources = [], body = [];
    let region = null;
    const start = hasPro ? 2 : 1;
    lines.slice(start).forEach((l, k) => {
      if (!l) return;
      const blk = ed.children[start + k];
      if (l[0] === '#') l.split('#').map(x => x.trim()).filter(Boolean).forEach(g => grapes.push(cap(g)));
      else if (l[0] === '~') taste.push(l.slice(1).trim());
      else if (l[0] === '@') region = l.slice(1).trim();
      else if (/^https?:\/\//i.test(l)) sources.push(l.split(/\s/)[0]);
      body.push(blk && blk.hasAttribute('data-li') ? '- ' + l : l);
    });
    w.grapes = grapes.join(', ');
    w.tasting = taste.join(' ');
    if (region != null) { const parts = region.split(',').map(x => x.trim()).filter(Boolean); w.region = cap(parts[0] || ''); if (parts[1]) w.country = cap(parts[1]); else if (!parts.length) w.country = ''; }
    else { w.region = ''; }
    w.sources = sources.join('\n');
    w.notes = body.join('\n');
    w.notes_html = ed.innerHTML;
  }
  // A wine saved before producers existed keeps its old first line ("Producer Name 2024"). Bring it in line with the split.
  function reconcileProducer(w) {
    const ls = tagBlocks();
    if (!w.producer || !ed.children.length || (ls.length > 1 && lineType(ls[1], 1) === 'producer')) return;
    const first = ed.children[0], bare = fold(ls[0].replace(/\b(19|20)\d\d\b/g, '').replace(/\bNV\b/, '')).replace(/[^a-z0-9]+/g, ' ').trim();
    if (bare === fold(fullName(w)).replace(/[^a-z0-9]+/g, ' ').trim() || bare.indexOf(fold(w.producer).replace(/[^a-z0-9]+/g, ' ').trim()) >= 0) first.textContent = w.title + (w.vintages ? ' ' + w.vintages : '');
    const d = document.createElement('div'); d.textContent = 'by ' + w.producer; first.after(d);
    tagBlocks(); w.notes_html = ed.innerHTML;
  }
  // Select the producer's words in the name line and press Cmd+Shift+P (or the "by" button): they move to their own line.
  function makeProducer() {
    if (!ed.children.length) return;
    tagBlocks();
    const first = ed.children[0], sel = window.getSelection();
    let txt = '';
    if (sel && !sel.isCollapsed && first.contains(sel.anchorNode) && first.contains(sel.focusNode)) {
      txt = sel.toString().replace(/\s+/g, ' ').trim();
      sel.deleteFromDocument();
      first.textContent = first.textContent.replace(/\s+/g, ' ').replace(/^[\s,;:|/–—-]+|[\s,;:|/–—-]+$/g, '').replace(/\s+[,;:|/–—-]\s+/g, ' ').trim();
    }
    let line = ed.children[1] && ed.children[1].getAttribute('data-t') === 'producer' ? ed.children[1] : null;
    if (!line) { line = document.createElement('div'); first.after(line); }
    if (txt) line.textContent = 'by ' + txt.replace(BY, ''); else if (!line.textContent.trim()) line.textContent = 'by\u00a0';
    try { const r = document.createRange(); r.selectNodeContents(line); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); } catch (e) {}
    edited();
  }
  // ---- lists, paragraph styles, highlight colours ----
  const HL = ['#D7F25B', '#CDE6FF', '#FFDDB0', '#FFD3DC']; // tasting, region, grapes, who it's for
  const DASH = /^\s*[-–—•]\s+/;
  const isNote = b => !/^(title|producer)$/.test(b.getAttribute('data-t') || '');
  function blockOf(node) { while (node && node.parentNode !== ed) node = node.parentNode; return node && node.parentNode === ed ? node : null; }
  function selectedBlocks() {
    tagBlocks();
    const sel = window.getSelection(); if (!sel || !sel.rangeCount) return [];
    const r = sel.getRangeAt(0);
    const bs = Array.from(ed.children).filter(b => r.intersectsNode(b));
    if (!bs.length) { const b = blockOf(sel.anchorNode); if (b) bs.push(b); }
    return bs.filter(isNote);
  }
  function stripDash(b) {
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let n, cut = 0;
    while ((n = tw.nextNode())) { if (!n.nodeValue.trim()) continue; const m = n.nodeValue.match(DASH); if (m) { cut = m[0].length; n.nodeValue = n.nodeValue.slice(cut); } return { node: n, cut }; }
    return { node: null, cut: 0 };
  }
  function convertDashes() { tagBlocks(); Array.from(ed.children).forEach((b, i) => { if (i && isNote(b) && !b.hasAttribute('data-li') && DASH.test(b.textContent || '')) { b.setAttribute('data-li', ''); stripDash(b); } }); }
  function toggleList() {
    const bs = selectedBlocks(); if (!bs.length) return;
    const on = !bs.every(b => b.hasAttribute('data-li'));
    bs.forEach(b => { if (on) { b.setAttribute('data-li', ''); stripDash(b); } else b.removeAttribute('data-li'); });
    edited();
  }
  function setPara(v) {
    const bs = selectedBlocks(); if (!bs.length) return;
    bs.forEach(b => { if (v) b.setAttribute('data-p', v); else b.removeAttribute('data-p'); });
    closePmenu(); edited();
  }
  let hlCycle = { at: 0, key: '', i: -1 };
  function cycleHighlight() {
    const sel = window.getSelection(); if (!sel || sel.isCollapsed) return;
    const key = sel.toString(), again = hlCycle.key === key && Date.now() - hlCycle.at < 6000;
    hlCycle = { at: Date.now(), key, i: again ? hlCycle.i + 1 : 0 };
    cmd('styleWithCSS', true);
    if (hlCycle.i >= HL.length) { cmd('hiliteColor', 'transparent'); hlCycle.i = -1; } else cmd('hiliteColor', HL[hlCycle.i]);
    cmd('styleWithCSS', false); edited();
  }
  function applyEdScale() { ed.style.setProperty('--ed-size', S.edScale || 1); const z = $('#zoomVal'); if (z) z.textContent = Math.round((S.edScale || 1) * 100) + '%'; }
  function zoomEd(d) { S.edScale = d ? Math.max(0.8, Math.min(1.6, Math.round(((S.edScale || 1) + d * 0.1) * 10) / 10)) : 1; applyEdScale(); prefs(); }
  function closePmenu() { $('#pmenu').hidden = true; $('#paraBtn').setAttribute('aria-expanded', 'false'); }
  function cmd(n, v) { try { document.execCommand(n, false, v); } catch (e) {} }
  function edited() { const w = S.byId[S.open]; if (!w) return; readEditor(w); S.changed = true; markDirty(w); renderCardSide(w); refreshBehind(w); }
  let behindTimer = null;
  function refreshBehind() { clearTimeout(behindTimer); behindTimer = setTimeout(() => { const keep = S.open; render(); S.open = keep; }, 400); }

  function renderCardSide(w) {
    $('#cardCover').innerHTML = w.image ? imgTag(w.image, false, 'Label photo') : coverOf(w, true);
    hydrate($('#cardCover'));
    $('#photoLabel').textContent = w.image ? 'Find another photo' : 'Find photo';
    $('#shuffleBtn').hidden = !!w.image;
    $('#frameBtn').hidden = !w.image;
    $('#hues').innerHTML = HUES.map(h => '<button class="hue' + (w.color === h ? ' on' : '') + '" data-hue="' + esc(h) + '" style="background:' + DOT[h] + '" title="' + esc(h) + '" aria-label="Color: ' + esc(h) + '" aria-pressed="' + (w.color === h) + '"></button>').join('') +
      '<button class="hue fizz' + (sparkling(w) ? ' on' : '') + '" data-fizz="1" title="Sparkling" aria-label="Sparkling" aria-pressed="' + sparkling(w) + '"><svg viewBox="0 0 14 14"><circle cx="4" cy="9" r="2"/><circle cx="9" cy="5" r="2.4"/><circle cx="10" cy="11" r="1.4"/></svg></button>';
    $('#stars').innerHTML = [1, 2, 3, 4, 5].map(i => '<button class="star' + (i <= w.rating ? ' on' : '') + '" data-star="' + i + '" aria-label="' + i + (i === 1 ? ' star' : ' stars') + '" aria-pressed="' + (i <= w.rating) + '" title="' + (i === w.rating ? 'Clear rating' : i + (i === 1 ? ' star' : ' stars')) + '">' + STAR + '</button>').join('');
    $('#entered').textContent = w.added ? 'Added ' + fmtDate(w.added) : 'From your Notes import';
  }
  function clipFrom(el) {
    const c = card.getBoundingClientRect();
    if (!el) return 'inset(0 100% 100% 0)';
    const t = el.getBoundingClientRect();
    const top = Math.max(0, Math.min(c.height - 10, t.top - c.top)), left = Math.max(0, Math.min(c.width - 10, t.left - c.left));
    const right = Math.max(0, Math.min(c.width - 10, c.right - t.right)), bottom = Math.max(0, Math.min(c.height - 10, c.bottom - t.bottom));
    return 'inset(' + top + 'px ' + right + 'px ' + bottom + 'px ' + left + 'px)';
  }
  // Where the wine card opens: dropping down from the entry line, centred, or docked bottom left.
  function placeCard() {
    const a = $('#app').getBoundingClientRect(), cap = $('.capture').getBoundingClientRect();
    const sz = S.cardSize;
    card.style.width = sz ? Math.min(sz.w, a.width - 16) + 'px' : '';
    card.style.height = sz ? Math.min(sz.h, a.height - 24) + 'px' : '';
    card.dataset.pos = S.cardPos;
    card.style.top = card.style.bottom = card.style.left = '';
    if (S.cardPos === 'center') {
      card.style.maxHeight = 'calc(100% - 48px)';
      const w = card.offsetWidth || Math.min(880, a.width - 64), h = card.offsetHeight || 400;
      card.style.left = Math.max(8, (a.width - w) / 2) + 'px'; card.style.top = Math.max(24, (a.height - h) / 2) + 'px';
    } else if (S.cardPos === 'corner') {
      card.style.maxHeight = 'calc(100% - ' + (cap.bottom - a.top + 16) + 'px)';
      if (!sz) { card.style.width = Math.min(720, a.width - 16) + 'px'; card.style.height = Math.min(Math.round(a.height * 0.62), a.height - (cap.bottom - a.top) - 40) + 'px'; }
      card.style.left = (a.width < 700 ? 8 : 32) + 'px'; card.style.top = 'auto'; card.style.bottom = '24px';
    } else {
      const top = cap.bottom - a.top - 2;
      if (!sz) card.style.width = Math.min(720, a.width - 16) + 'px'; // narrower by default, so the wall stays in view on the right
      card.style.left = (a.width < 700 ? 8 : 32) + 'px'; card.style.top = top + 'px'; card.style.maxHeight = 'calc(100% - ' + (top + 16) + 'px)';
    }
  }
  function showCard() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.style.transition = 'none'; card.style.clipPath = ''; card.style.opacity = ''; card.style.transform = '';
    card.className = 'card' + (reduce ? '' : ' pre-' + S.cardPos);
    card.hidden = false; placeCard();
    void card.offsetWidth; card.style.transition = '';
    if (S.cardPos === 'center') placeCard();
    requestAnimationFrame(() => card.classList.remove('pre-line', 'pre-center', 'pre-corner'));
  }
  function hideCard(instant) {
    if (instant || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { card.hidden = true; card.className = 'card'; return; }
    card.classList.add('pre-' + S.cardPos);
    setTimeout(() => { if (!S.open) { card.hidden = true; card.className = 'card'; } }, 360);
  }
  function openWine(id, fromEl, caretEnd) {
    const w = S.byId[id]; if (!w) return;
    if (S.open && S.open !== id) closeCard(true);
    S.open = id; S.changed = false; checkInbox();
    ed.innerHTML = w.notes_html || htmlFor(w);
    reconcileProducer(w);
    convertDashes();
    applyEdScale();
    renderCardSide(w);
    S.before = JSON.stringify(toRow(w));
    card.scrollTop = 0;
    showCard();
    setTimeout(() => {
      ed.focus();
      try { const r = document.createRange(); const target = ed.lastElementChild || ed; r.selectNodeContents(target); r.collapse(false); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {}
    }, 60);
  }
  function closeCard(instant) {
    const id = S.open; if (!id) return;
    const w = S.byId[id];
    S.open = null;
    if (S.changed) {
      if (w && S.before && S.before !== JSON.stringify(toRow(w))) pushUndo({ kind: 'edit', id, before: JSON.parse(S.before), label: fullName(w) });
      flush().then(ok => { if (ok && S.save === 'saved') ST.backupNow(true).catch(() => {}); });
    }
    S.before = null;
    render();
    hideCard(instant);
    const tile = document.querySelector('[data-open="' + id + '"]');
    if (tile) try { tile.focus({ preventScroll: true }); } catch (e) {}
  }
  // Read the entry line into producer / name / grapes / vintage (entry.js), using the producers and grapes you already have.
  function parseEntry(raw) {
    const pros = [], grapes = new Set();
    S.wines.forEach(w => { if (w.producer) pros.push(w.producer); grapesOf(w).forEach(g => grapes.add(g)); });
    return window.VXEntry ? window.VXEntry.parse(raw, Array.from(new Set(pros)), Array.from(grapes)) : null;
  }
  // Shown under the entry line when Enter would add a new wine, so you can see how it will be read first.
  function showParse() {
    const box = $('#parse'), q = S.q.trim();
    const adds = q && !S.open && (() => { const t = fold(q.replace(/\b(19|20)\d\d\b/g, '').replace(/\s+/g, ' ').trim()); return !S.wines.some(w => fold(w.title) === t) && shown().length !== 1; })();
    const p = adds ? parseEntry(q) : null;
    if (!p || !(p.producer || p.grapes.length || p.vintage)) { box.hidden = true; return; }
    const style = [p.sparkling ? 'Sparkling' : '', p.color].filter(Boolean).join(' ');
    box.innerHTML = (p.producer ? '<span class="pk">by</span><span class="pp">' + esc(p.producer) + '</span>' : '') +
      '<span class="pn">' + esc(p.title || 'Untitled') + '</span>' +
      p.grapes.map(g => '<span class="pg">' + esc(g) + '</span>').join('') +
      (style ? '<span class="ps">' + (p.color ? '<i class="pdot" style="background:' + ({ Red: '#7A1F2B', White: '#E2CF7A', Orange: '#D9822B', 'Rosé': '#EE9AA8' }[p.color] || 'transparent') + '"></i>' : '') + esc(style) + '</span>' : '') +
      (p.vintage ? '<span class="pv">' + esc(p.vintage) + '</span>' : '') +
      '<span class="ph">↩ adds it like this · ⌥↩ adds it as typed</span>';
    box.hidden = false;
  }
  function addWine(raw, asTyped) {
    raw = raw.trim(); if (!raw) return;
    $('#parse').hidden = true;
    const p = asTyped || !window.VXEntry ? null : parseEntry(raw);
    const years = raw.match(/\b(19|20)\d\d\b/g) || [];
    let t = raw.replace(/\b(19|20)\d\d\b/g, '').replace(/\s+/g, ' ').trim() || raw;
    if (t === t.toLowerCase()) t = cap(t);
    const low = fold(raw);
    const color = p ? p.color : /ros[eé]|rosato|rosado/.test(low) ? 'Rosé' : /\borange\b|amber|skin contact/.test(low) ? 'Orange' : /\bblanc\b|bianco|\bwhite\b|blanco/.test(low) ? 'White' : /\brouge\b|rosso|\bred\b|tinto/.test(low) ? 'Red' : '';
    const fizz = p ? p.sparkling : /p[eé]t-?nat|frizzante|\bbrut\b|\bcava\b|champagne|cr[eé]mant|sparkling/.test(low);
    const w = { id: newId(), kind: 'wine', producer: p ? p.producer : '', title: p ? (p.title || 'Untitled') : t, vintages: p ? p.vintage : Array.from(new Set(years)).join(', '), color, style: fizz ? 'Sparkling' : 'Still',
      country: '', region: '', grapes: p ? p.grapes.join(', ') : '', rating: 0, tasting: '', notes: '', notes_html: '', sources: '', image: '', crop: '', band: '', cover_seed: 0, added: new Date().toISOString(), rated: '', updated: '', order: 0, flag: '' };
    S.wines.unshift(w); S.byId[w.id] = w;
    S.q = ''; $('#q').value = '';
    if (S.sort === 'rating') { S.sort = 'date'; S.dir = -1; }
    if (S.color !== 'All' && !inColor(w, S.color)) S.color = 'All';
    S.filters = [];
    render();
    markDirty(w);
    $('#main').scrollTop = 0;
    const el = document.querySelector('[data-open="' + w.id + '"]');
    openWine(w.id, el);
    setTimeout(() => {
      ed.innerHTML = '<div>' + esc(w.title + (w.vintages ? ' ' + w.vintages : '')) + '</div>' +
        (w.producer ? '<div>' + esc('by ' + w.producer) + '</div>' : '') +
        (w.grapes ? '<div>' + esc('#' + grapesOf(w).join(' #')) + '</div>' : '') + '<div><br></div>';
      tagBlocks(); readEditor(w); markDirty(w);
      try { const r = document.createRange(); r.selectNodeContents(ed.lastElementChild); r.collapse(true); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} }, 80);
  }
  async function setPhoto(file) {
    const w = S.byId[S.open] || S.byId[S.gap]; if (!w || !file || !/^image\//.test(file.type)) return;
    try {
      const bmp = await createImageBitmap(file);
      const enc = (max, q) => { const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
      setSave('saving');
      let fr = { crop: '', band: '' };
      try { fr = window.frameLabel(bmp); } catch (e) {}
      w.image = await ST.saveImage(w.id, enc(1600, 0.86), enc(640, 0.82)); w.crop = fr.crop; w.band = fr.band; markDirty(w); S.changed = true; if (S.open === w.id) renderCardSide(w); render();
    } catch (e) { setSave('error'); toast('That photo could not be saved.'); }
  }

  // ---------- backups ----------
  async function openBackups() {
    const bk = $('#bk'); bk.hidden = false; $('#saveBtn').setAttribute('aria-expanded', 'true');
    renderBackupStatus();
    $('.bk-exp').hidden = !ST.exportPDF; renderRanges();
    $('#bkList').innerHTML = '<p style="font-size:13px;color:var(--mut);margin:8px 0">Loading…</p>';
    try {
      const j = await ST.listBackups();
      $('#bkPath').textContent = 'Backups folder: ' + j.where;
      $('#bkList').innerHTML = j.backups.length ? j.backups.map(b => '<div class="bk-row"><b>' + esc(dayClock(b.at)) + '</b><span>' + (b.wines != null ? b.wines + ' wines' : '') + '</span><button data-restore="' + esc(b.name) + '">Restore</button></div>').join('') : '<p style="font-size:13px;color:var(--mut);margin:8px 0">No backups yet.</p>';
    } catch (e) { $('#bkList').innerHTML = '<p style="font-size:13px;color:var(--bad);margin:8px 0">Could not load backups. Is the app window still open?</p>'; }
  }
  function renderBackupStatus() {
    $('#bkStatus').textContent = S.save === 'error' ? 'Your last change could not be saved. VINDEX keeps it in this browser and will retry; you can also download a CSV now.' : S.save === 'saving' ? 'Saving your latest change.' : S.savedAt ? 'Everything is saved. Last saved ' + dayClock(S.savedAt) + '.' : 'Everything is saved. Changes save on their own as you type.';
  }
  // ---------- adjust framing by hand ----------
  // The view is a window of the tile's shape over the photo: centre (cx, cy) and zoom z, all as fractions of the photo.
  const WIN_A = 100 / 93.33; // the photo window on a wall tile, width / height
  const FR = { w: null, img: null, s: 1, cx: .5, cy: .5, z: 1, band: '', bandTimer: null };
  function frBase() { return FR.s > WIN_A ? [WIN_A / FR.s, 1] : [1, FR.s / WIN_A]; }
  function frBox() {
    const [bw, bh] = frBase(), w = bw / FR.z, h = bh / FR.z;
    FR.cx = Math.min(Math.max(FR.cx, w / 2), 1 - w / 2); FR.cy = Math.min(Math.max(FR.cy, h / 2), 1 - h / 2);
    return [FR.cx - w / 2, FR.cy - h / 2, w, h];
  }
  function frFromCrop(crop) {
    const c = String(crop || '').split(/\s+/).map(Number), [bw, bh] = frBase();
    if (c.length !== 4 || c.some(v => !isFinite(v)) || c[2] <= 0) { FR.cx = .5; FR.cy = .5; FR.z = 1; return; }
    let rw = c[2] * FR.s, rh = c[3]; if (rw / rh > WIN_A) rh = rw / WIN_A; else rw = rh * WIN_A;
    FR.cx = c[0] + c[2] / 2; FR.cy = c[1] + c[3] / 2; FR.z = Math.max(1, Math.min(5, bw / (rw / FR.s)));
  }
  function frDraw(quick) {
    const b = frBox(), pct = v => (v * 100).toFixed(3) + '%';
    $('#frImg').style.cssText = 'width:' + pct(1 / b[2]) + ';height:' + pct(1 / b[3]) + ';left:' + pct(-b[0] / b[2]) + ';top:' + pct(-b[1] / b[3]);
    $('#frZoom').value = FR.z;
    clearTimeout(FR.bandTimer);
    FR.bandTimer = setTimeout(() => { try { FR.band = window.frameBand(FR.img, b); } catch (e) {} frPreview(); }, quick ? 160 : 0);
  }
  function frPreview() {
    const w = FR.w; if (!w) return;
    const t = Object.assign({}, w, { crop: frBox().map(v => v.toFixed(4)).join(' '), band: FR.band || w.band });
    $('#frPreview').innerHTML = coverOf(t, true); hydrate($('#frPreview'));
  }
  // ---------- info sheet: one wine as a JPG for the team ----------
  const SV = { blob: null, url: '', name: '', w: null };
  const fileName = w => ([w.producer, w.title, firstVintage(w)].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() || 'Wine') + '.jpg';
  async function openSheet(w) {
    if (!window.VXSheet) return;
    const box = $('#sheetv'); box.hidden = false; box.classList.add('busy');
    $('#svImg').removeAttribute('src');
    const art = window.coverArt(Object.assign(artOpts(w), { photo: '' }));
    const artBg = (art.match(/data-bg="([^"]+)"/) || [])[1] || '';
    let photo = '';
    if (w.image) { try { photo = await ST.imageURL(w.image, false); } catch (e) {} }
    const band = window.bandColors(photo ? String(w.band || '').split(/\s+/)[0] : artBg);
    try {
      const r = await window.VXSheet.render({ wine: w, short: !!S.sheetShort, photo, art: (art.match(/<svg[\s\S]*<\/svg>/) || [''])[0], artBg, band,
        hue: w.color, fizz: sparkling(w), place: place(w), grapes: grapesOf(w).join(', '), vintage: w.vintages || '',
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) });
      if (SV.url) URL.revokeObjectURL(SV.url);
      SV.blob = r.jpg; SV.png = r.png; SV.url = URL.createObjectURL(r.jpg); SV.name = fileName(w); SV.w = w;
      $('#svImg').src = SV.url;
      $$('#svMode button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.mode === 'short') === !!S.sheetShort)));
      const hint = $('#svHint');
      hint.hidden = !(S.sheetShort && !r.marked);
      hint.textContent = 'Nothing marked for the team yet. Start a line with ~ for tasting or > for who it’s for, or highlight text lime (tasting) or pink (who it’s for).';
      const file = new File([r.jpg], SV.name, { type: 'image/jpeg' });
      $('#svShare').hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
      $('#svCopy').hidden = !$('#svShare').hidden || !(ST.copySheet || (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write));
      box.classList.remove('busy');
      ($('#svShare').hidden ? ($('#svCopy').hidden ? $('#svSave') : $('#svCopy')) : $('#svShare')).focus();
    } catch (e) { box.hidden = true; toast('Couldn’t make the info sheet.'); }
  }
  function closeSheet() { $('#sheetv').hidden = true; }
  function saveBlob(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function sheetAction(kind) {
    if (!SV.blob) return;
    try {
      if (kind === 'share') { await navigator.share({ files: [new File([SV.blob], SV.name, { type: 'image/jpeg' })] }); return; }
      if (kind === 'copy') {
        if (ST.copySheet) { const r = await ST.copySheet(SV.blob); if (r) { toast('Copied. Paste it into Messages.'); return; } }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': await SV.png() })]); toast('Copied. Paste it into Messages.'); return;
      }
      if (ST.saveSheet) { const r = await ST.saveSheet(SV.blob, SV.name); if (r && r.saved) { toast('Saved ' + r.saved.split('/').pop()); return; } if (r && r.canceled) return; }
      saveBlob(SV.blob, SV.name);
    } catch (e) { if (e && e.name !== 'AbortError') toast(kind === 'copy' ? 'Couldn’t copy. Try Save JPG.' : 'Couldn’t do that. Try again.'); }
  }
  window.__vxSheet = () => { const w = S.byId[S.open]; if (w) openSheet(w); else toast('Open a wine first.'); };
  function openFramer(w) {
    if (!w || !w.image) return;
    FR.w = w; FR.img = $('#frImg'); FR.band = w.band;
    $('#framer').hidden = false;
    const go = () => { FR.s = FR.img.naturalWidth / FR.img.naturalHeight; frFromCrop(w.crop); frDraw(); };
    FR.img.onload = go;
    const u = ST.imageURL(w.image, false);
    const set = x => { if (FR.img.src === x && FR.img.complete && FR.img.naturalWidth) go(); else FR.img.src = x; };
    if (typeof u === 'string') set(u); else u.then(set);
    setTimeout(() => $('#frDone').focus(), 50);
  }
  function closeFramer(save) {
    const w = FR.w; $('#framer').hidden = true; FR.w = null;
    if (!save || !w) return;
    w.crop = frBox().map(v => v.toFixed(4)).join(' ');
    try { w.band = window.frameBand(FR.img, frBox()); } catch (e) {}
    markDirty(w); if (S.open === w.id) { S.changed = true; renderCardSide(w); }
    render();
  }
  (function framerEvents() {
    const st = $('#frStage'); let drag = null;
    st.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, cx: FR.cx, cy: FR.cy }; st.setPointerCapture(e.pointerId); st.classList.add('grab'); });
    st.addEventListener('pointermove', e => {
      if (!drag) return; const b = frBox(), r = st.getBoundingClientRect();
      FR.cx = drag.cx - (e.clientX - drag.x) / r.width * b[2]; FR.cy = drag.cy - (e.clientY - drag.y) / r.height * b[3]; frDraw(true);
    });
    const end = () => { drag = null; st.classList.remove('grab'); };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    st.addEventListener('wheel', e => { e.preventDefault(); FR.z = Math.max(1, Math.min(5, FR.z * Math.exp(-e.deltaY * 0.0025))); frDraw(true); }, { passive: false });
    $('#frZoom').addEventListener('input', e => { FR.z = +e.target.value; frDraw(true); });
    $('#frDone').addEventListener('click', () => closeFramer(true));
    $('#frCancel').addEventListener('click', () => closeFramer(false));
    $('#svShare').addEventListener('click', () => sheetAction('share'));
    $('#svCopy').addEventListener('click', () => sheetAction('copy'));
    $('#svSave').addEventListener('click', () => sheetAction('save'));
    $('#svClose').addEventListener('click', closeSheet);
    $('#svMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !SV.w) return; S.sheetShort = b.dataset.mode === 'short'; prefs(); openSheet(SV.w); });
    $('#sheetv').addEventListener('mousedown', e => { if (e.target.id === 'sheetv') closeSheet(); });
    $('#sheetv').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(); } });
    $('#frAuto').addEventListener('click', () => { try { const f = window.frameLabel(FR.img); frFromCrop(f.crop); FR.band = f.band; frDraw(); } catch (e) {} });
    $('#frameBtn').addEventListener('click', () => openFramer(S.byId[S.open]));
    $('#framer').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFramer(false); } if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); closeFramer(true); } });
  })();

  // ---------- fill gaps: one wine at a time, only what's missing ----------
  const GAPS = [
    { k: 'style', label: 'Style', miss: w => !w.color },
    { k: 'photo', label: 'Photo', miss: w => !w.image },
    { k: 'producer', label: 'Producer', miss: w => !w.producer },
    { k: 'region', label: 'Region', miss: w => !w.region && !w.country },
    { k: 'grapes', label: 'Grapes', miss: w => !grapesOf(w).length },
  ];
  const gapsOf = w => GAPS.filter(g => S.gapKinds.indexOf(g.k) >= 0 && g.miss(w));
  function gapQueue() {
    const key = w => (fullName(w) || '').toLowerCase().replace(/^[^\p{L}\p{N}]+/u, '');
    return S.wines.filter(w => w.kind === 'wine' && inColor(w, S.color) && gapsOf(w).length).sort((a, b) => key(a).localeCompare(key(b))).map(w => w.id);
  }
  function enterGaps() { if (S.open) closeCard(true); S.gaps = true; S.gq = gapQueue(); S.gi = 0; render(); }
  function exitGaps() { S.gaps = false; S.gap = null; render(); }
  // Edits made here also go into the wine's note, so opening the card shows the same thing.
  function syncNote(w) {
    if (!w.notes_html) return;
    const d = document.createElement('div'); d.innerHTML = w.notes_html;
    const kids = () => Array.from(d.children);
    let pro = kids()[1] && /^by\s/i.test(kids()[1].textContent.trim()) ? kids()[1] : null;
    if (w.producer) { if (!pro) { pro = document.createElement('div'); if (kids()[0]) kids()[0].after(pro); else d.appendChild(pro); } pro.textContent = 'by ' + w.producer; } else if (pro) pro.remove();
    const anchor = () => { const k = kids(); return k[1] && /^by\s/i.test(k[1].textContent.trim()) ? k[1] : k[0]; };
    const line = (ch, val) => {
      let el = kids().find((k, i) => i > 0 && k.textContent.trim()[0] === ch);
      if (val) { if (!el) { el = document.createElement('div'); anchor().after(el); } el.textContent = val; } else if (el) el.remove();
    };
    line('@', place(w) ? '@' + place(w) : '');
    line('#', grapesOf(w).length ? grapesOf(w).map(g => '#' + g.toLowerCase()).join(' ') : '');
    w.notes_html = d.innerHTML;
  }
  function renderGaps() {
    const box = $('#gaps');
    const counts = GAPS.map(g => S.wines.filter(w => w.kind === 'wine' && inColor(w, S.color) && g.miss(w)).length);
    const chips = GAPS.map((g, i) => '<button class="gp-chip" data-gapk="' + g.k + '" aria-pressed="' + (S.gapKinds.indexOf(g.k) >= 0) + '">' + g.label + '<span>' + counts[i] + '</span></button>').join('');
    const w = S.byId[S.gq[S.gi]];
    S.gap = w ? w.id : null;
    const left = S.gq.filter(id => S.byId[id] && gapsOf(S.byId[id]).length).length;
    let h = '<div class="gp-bar"><div class="gp-chips" role="group" aria-label="Show wines missing">' + chips + '</div>' +
      '<div class="gp-prog">' + (S.gq.length ? (S.gi + 1) + ' of ' + S.gq.length + '<span>' + (S.gq.length - left) + ' done</span>' : '') + '</div>' +
      '<button class="secondary" id="gpExit">Done</button></div>';
    if (!w) { box.innerHTML = h + '<p class="gp-empty">' + (S.gapKinds.length ? 'Nothing missing here. Pick another gap above, or press Done.' : 'Pick what to fill in above.') + '</p>'; return; }
    const miss = gapsOf(w).map(g => g.k), mk = k => miss.indexOf(k) >= 0 ? ' miss' : '';
    const note = String(w.notes || '').split('\n').filter(x => x && !/^[#@~]|^https?:/i.test(x)).join(' ').slice(0, 420);
    h += '<div class="gp-body"><div class="gp-cover">' + coverOf(w, true) +
      '<div class="gp-photo' + mk('photo') + '"><button class="txbtn" id="gpFind">' + (w.image ? 'Find another photo' : 'Find photo') + ' <kbd>P</kbd></button>' +
      '<label class="txbtn sub"><input type="file" accept="image/*" id="gpFile" hidden>or choose a file</label>' + (w.image ? '<button class="txbtn sub" id="gpFrame">Adjust framing</button>' : '') +
      '<span class="gp-drop">or drop a photo anywhere</span></div></div>' +
      '<div class="gp-form"><div class="gp-name">' + esc(w.title) + (w.vintages ? ' <span>' + esc(w.vintages) + '</span>' : '') + '</div>' +
      '<label class="gp-field' + mk('producer') + '"><span>Producer</span><input id="gpPro" value="' + esc(w.producer) + '" autocomplete="off"></label>' +
      '<div class="gp-field' + mk('style') + '"><span>Style</span><div class="gp-styles">' + HUES.map((c, i) => '<button class="gp-st' + (w.color === c ? ' on' : '') + '" data-gpcolor="' + esc(c) + '" aria-pressed="' + (w.color === c) + '"><i style="background:' + DOT[c] + '"></i>' + esc(c) + '<kbd>' + (i + 1) + '</kbd></button>').join('') +
        '<button class="gp-st' + (sparkling(w) ? ' on' : '') + '" data-gpfizz="1" aria-pressed="' + sparkling(w) + '">Sparkling<kbd>S</kbd></button></div></div>' +
      '<label class="gp-field' + mk('region') + '"><span>Region, country</span><input id="gpReg" value="' + esc(place(w)) + '" autocomplete="off" placeholder="Beaujolais, France"></label>' +
      '<label class="gp-field' + mk('grapes') + '"><span>Grapes</span><input id="gpGr" value="' + esc(grapesOf(w).join(', ')) + '" autocomplete="off" placeholder="Gamay, Pinot Noir"></label>' +
      (note ? '<p class="gp-note">' + esc(note) + (String(w.notes || '').length > 420 ? '…' : '') + '</p>' : '') +
      '<div class="gp-nav"><button class="secondary" id="gpPrev"' + (S.gi ? '' : ' disabled') + '>Previous</button><button class="primary" id="gpNext">' + (S.gi + 1 < S.gq.length ? 'Next' : 'Finish') + '</button><button class="link" id="gpOpen">Open the full card</button></div>' +
      '<p class="gp-keys">1–4 style, S sparkling, P find photo, Enter or → next, ← previous, Esc done</p></div></div>';
    box.innerHTML = h; hydrate(box);
    const file = $('#gpFile'); if (file) file.addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) setPhoto(f); e.target.value = ''; });
  }
  function gapField(id) {
    const w = S.byId[S.gap]; if (!w) return;
    const v = $('#' + id).value.trim();
    if (id === 'gpPro') w.producer = v;
    if (id === 'gpReg') { const parts = v.split(',').map(x => x.trim()).filter(Boolean); w.region = cap(parts[0] || ''); if (parts[1]) w.country = cap(parts[1]); else if (!parts.length) w.country = ''; }
    if (id === 'gpGr') w.grapes = v.split(/[,;#]/).map(x => cap(x.trim())).filter(Boolean).join(', ');
    syncNote(w); markDirty(w);
    const c = $('#gaps .gp-cover .cover'); if (c) { c.outerHTML = coverOf(w, true); hydrate($('#gaps')); }
  }
  function gapMove(d) {
    $$('#gaps input').forEach(i => { if (i.dataset.dirty) gapField(i.id); });
    const n = S.gi + d;
    if (n >= S.gq.length) { exitGaps(); toast('All done. Nice.'); return; }
    S.gi = Math.max(0, n); render();
    const first = $('#gaps .miss input'); if (first) first.focus();
  }
  document.addEventListener('input', e => { if (e.target.closest && e.target.closest('#gaps') && e.target.tagName === 'INPUT') { e.target.dataset.dirty = '1'; } });
  document.addEventListener('change', e => { if (e.target.closest && e.target.closest('#gaps') && e.target.tagName === 'INPUT' && e.target.type !== 'file') { gapField(e.target.id); delete e.target.dataset.dirty; } });
  document.addEventListener('keydown', e => {
    if (!S.gaps || S.open || !$('#framer').hidden) return;
    if (e.target !== document.body && !e.target.closest('#gaps')) return;
    const inField = e.target.tagName === 'INPUT';
    if (e.key === 'Escape') { e.preventDefault(); if (inField) e.target.blur(); else exitGaps(); return; }
    if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); gapMove(1); return; }
    if (inField || e.metaKey || e.ctrlKey || e.altKey) return;
    const w = S.byId[S.gap]; if (!w) return;
    if (/^[1-4]$/.test(e.key)) { e.preventDefault(); const c = HUES[+e.key - 1]; w.color = w.color === c ? '' : c; markDirty(w); render(); }
    else if (e.key.toLowerCase() === 's') { e.preventDefault(); w.style = sparkling(w) ? 'Still' : 'Sparkling'; markDirty(w); render(); }
    else if (e.key.toLowerCase() === 'p') { e.preventDefault(); findPhoto(w); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); gapMove(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); gapMove(-1); }
  });

  // ---------- PDF export ----------
  const RANGES = [[1, '1 mo'], [3, '3 mo'], [6, '6 mo'], [12, '1 yr'], [0, 'All']];
  function inRange(w, m) { if (!m) return true; if (!w.added) return false; const from = new Date(); from.setMonth(from.getMonth() - m); return new Date(w.added) >= from; }
  function renderRanges() {
    const wines = S.wines.filter(w => w.kind === 'wine');
    $('#ranges').innerHTML = RANGES.map(([m, l]) => { const n = wines.filter(w => inRange(w, m)).length;
      return '<button role="radio" data-range="' + m + '" aria-checked="' + (S.expRange === m) + '"' + (n ? '' : ' disabled') + '>' + l + '<span>' + n + '</span></button>'; }).join('');
  }
  window.__vxExport = () => { openBackups(); setTimeout(() => { const b = $('#expGo'); if (b) { b.scrollIntoView({ block: 'nearest' }); b.focus(); } }, 50); };
  async function exportPDF() {
    if (!ST.exportPDF) { toast('PDF export works on the Mac app and the browser version.'); return; }
    const btn = $('#expGo'); btn.disabled = true; btn.textContent = 'Making the PDF…';
    try {
      const r = await ST.exportPDF(S.expRange);
      if (r && r.saved) toast('Saved ' + r.saved.split(/[\\/]/).pop());
    } catch (e) { toast('Couldn’t make the PDF. ' + (e.message || '')); }
    btn.disabled = false; btn.textContent = 'Export PDF';
  }
  function closeBackups() { $('#bk').hidden = true; $('#saveBtn').setAttribute('aria-expanded', 'false'); }

  let toastTimer = null;
  function toast(msg, actionLabel, action, ms) {
    const t = $('#toast');
    ms = ms || (actionLabel ? 7000 : 3500);
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (actionLabel ? '<button>' + esc(actionLabel) + '</button><span class="bar"></span>' : '');
    if (actionLabel) {
      t.querySelector('button').onclick = () => { t.classList.remove('show'); action(); };
      const bar = t.querySelector('.bar'); bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
    }
    t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  // ---------- undo: deleted wines and whole card edits (text inside the card has its own undo) ----------
  const UNDO = [];
  function pushUndo(x) { UNDO.push(x); if (UNDO.length > 30) UNDO.shift(); }
  let lastUndo = 0;
  function undo(entry) {
    if (Date.now() - lastUndo < 250) return; lastUndo = Date.now();
    let x;
    if (entry) { const i = UNDO.indexOf(entry); if (i < 0) return; x = UNDO.splice(i, 1)[0]; } else x = UNDO.pop();
    if (!x) { toast('Nothing to undo.'); return; }
    if (x.kind === 'delete') {
      const w = fromRow(x.row); S.wines.unshift(w); S.byId[w.id] = w; markDirty(w); render();
      $('#toast').classList.remove('show'); toast('Restored “' + (x.label || 'wine') + '”');
    } else if (x.kind === 'edit') {
      const w = S.byId[x.id]; if (!w) { lastUndo = 0; return undo(); }
      const n = UNDO.length;
      if (S.open === x.id) closeCard(true);
      if (UNDO.length > n) UNDO.pop(); // closing recorded the open card's change; the restore below covers it
      Object.assign(w, fromRow(x.before)); markDirty(w); render(); toast('Undid changes to “' + (x.label || 'wine') + '”');
    }
  }
  // Cmd+Z: inside text it undoes typing; anywhere else it undoes the last delete or card change.
  window.__vxUndo = function () {
    const el = document.activeElement;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName))) { document.execCommand('undo'); return; }
    undo();
  };

  // ---------- events ----------
  $('#q').addEventListener('input', e => { S.q = e.target.value; render(); showParse(); });
  $('#q').addEventListener('blur', () => { setTimeout(() => { if (document.activeElement !== $('#q')) $('#parse').hidden = true; }, 150); });
  $('#q').addEventListener('focus', showParse);
  $('#q').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = S.q.trim(); if (!q) return;
      const t = fold(q.replace(/\b(19|20)\d\d\b/g, '').replace(/\s+/g, ' ').trim());
      const exact = S.wines.find(w => fold(w.title) === t);
      const list = shown();
      const clearQ = () => { S.q = ''; e.target.value = ''; render(); };
      if (e.altKey) addWine(q, true);   // exactly as typed, no producer or grape detection
      else if (e.metaKey || e.ctrlKey) addWine(q);
      else if (exact) { clearQ(); openWine(exact.id); }
      else if (list.length === 1) { clearQ(); openWine(list[0].id); }
      else addWine(q);
      showParse();
    } else if (e.key === 'Escape') { S.q = ''; e.target.value = ''; render(); showParse(); }
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('button, a'); if (!t) { if (!$('#bk').hidden && !e.target.closest('#bk')) closeBackups(); return; }
    if (!t.closest('#bk') && t.id !== 'saveBtn' && !$('#bk').hidden) closeBackups();
    const d = t.dataset;
    if (d.view) { S.view = d.view === 'list' && S.view === 'list' ? 'grid' : d.view; prefs(); render(); }
    else if (d.lstyle) { S.lstyle = d.lstyle; prefs(); render(); }
    else if (d.sort) { if (S.sort === d.sort && d.sort !== 'rating') S.dir = -S.dir; else { S.sort = d.sort; S.dir = d.sort === 'name' ? 1 : -1; } prefs(); render(); }
    else if (d.period != null && t.closest('#periodGrp')) { S.period = +d.period; prefs(); render(); }
    else if (d.size) { S.size = d.size; prefs(); render(); }
    else if (d.color) { S.color = d.color; prefs(); render(); }
    else if (d.unfilter != null) { S.filters.splice(+d.unfilter, 1); render(); }
    else if (d.side) { S.side = d.side; S.showAll = false; S.tagQ = ''; $('#tagQ').value = ''; prefs(); renderTags(); }
    else if (d.tag) {
      const fk = S.side === 'grapes' ? 'g' : S.side === 'producers' ? 'p' : 'r', i = S.filters.findIndex(f => f.k === fk && f.key === d.tag);
      if (i >= 0) S.filters.splice(i, 1); else S.filters.push({ k: fk, key: d.tag, label: d.label });
      render();
    }
    else if (t.id === 'moreTags') { S.showAll = !S.showAll; renderTags(); }
    else if (d.open) { openWine(d.open, t); }
    else if (d.cmd) {
      if (d.cmd === 'producer') { makeProducer(); return; }
      if (d.cmd === 'list') { toggleList(); return; }
      if (d.cmd === 'clear') { cmd('removeFormat'); cmd('styleWithCSS', true); cmd('hiliteColor', 'transparent'); cmd('styleWithCSS', false); }
      else cmd(d.cmd);
      edited();
    }
    else if (d.hl) { cmd('styleWithCSS', true); cmd('hiliteColor', d.hl); cmd('styleWithCSS', false); hlCycle = { at: Date.now(), key: (window.getSelection() || '').toString(), i: HL.indexOf(d.hl) }; edited(); }
    else if (t.id === 'paraBtn') { const m = $('#pmenu'); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); }
    else if (d.para != null) setPara(d.para);
    else if (d.zoom != null) zoomEd(+d.zoom);
    else if (d.star) { const w = S.byId[S.open]; if (w) { const n = +d.star; w.rating = w.rating === n ? 0 : n; w.rated = w.rating ? new Date().toISOString() : ''; S.changed = true; markDirty(w); renderCardSide(w); refreshBehind(); } }
    else if (d.hue) { const w = S.byId[S.open]; if (w) { w.color = w.color === d.hue ? '' : d.hue; S.changed = true; markDirty(w); renderCardSide(w); refreshBehind(); } }
    else if (d.fizz) { const w = S.byId[S.open]; if (w) { w.style = sparkling(w) ? 'Still' : 'Sparkling'; S.changed = true; markDirty(w); renderCardSide(w); refreshBehind(); } }
    else if (d.restore) {
      if (!confirm('Restore this backup? Your current catalog is backed up first, so you can undo this.')) return;
      ST.restore(d.restore).then(j => {
        setRows(j.rows); if (j.version) S.version = j.version;
        closeBackups(); if (S.open) closeCard(true); render(); toast('Backup restored.');
      }).catch(() => toast('Could not restore that backup.'));
    }
    else if (t.id === 'saveBtn') { $('#bk').hidden ? openBackups() : closeBackups(); }
    else if (t.id === 'bkClose') closeBackups();
    else if (t.id === 'bkCsv') { ST.exportCSV(S.wines.map(toRow)); }
    else if (d.range != null && t.closest('#ranges')) { S.expRange = +d.range; prefs(); renderRanges(); }
    else if (t.id === 'expGo') exportPDF();
    else if (t.id === 'gapsBtn') { if (S.gaps) exitGaps(); else enterGaps(); }
    else if (t.id === 'gpExit') exitGaps();
    else if (t.id === 'gpNext') gapMove(1);
    else if (t.id === 'gpPrev') gapMove(-1);
    else if (t.id === 'gpOpen') { const id = S.gap; if (id) openWine(id); }
    else if (t.id === 'gpFind') findPhoto(S.byId[S.gap]);
    else if (t.id === 'gpFrame') openFramer(S.byId[S.gap]);
    else if (d.gapk) { const i = S.gapKinds.indexOf(d.gapk); if (i >= 0) S.gapKinds.splice(i, 1); else S.gapKinds.push(d.gapk); prefs(); S.gq = gapQueue(); S.gi = 0; render(); }
    else if (d.gpcolor) { const w = S.byId[S.gap]; if (w) { w.color = w.color === d.gpcolor ? '' : d.gpcolor; markDirty(w); render(); } }
    else if (d.gpfizz) { const w = S.byId[S.gap]; if (w) { w.style = sparkling(w) ? 'Still' : 'Sparkling'; markDirty(w); render(); } }
    else if (t.id === 'bkNow') { ST.backupNow(false).then(() => { toast('Backed up.'); openBackups(); }).catch(() => toast('Could not back up. Is the app window still open?')); }
    else if (t.id === 'filterBtn') { const dr = $('#drawer'); dr.hidden = !dr.hidden; if (!dr.hidden) { renderTags(); $('#tagQ').focus(); } render(); }
    else if (t.id === 'drawerClose') { $('#drawer').hidden = true; render(); $('#filterBtn').focus(); }
    else if (t.id === 'closeBtn') closeCard();
    else if (t.id === 'sheetBtn') { const w = S.byId[S.open]; if (w) openSheet(w); }
    else if (t.id === 'shuffleBtn') { const w = S.byId[S.open]; if (w) { w.cover_seed = (w.cover_seed || 0) + 1; S.changed = true; markDirty(w); renderCardSide(w); refreshBehind(); } }
    else if (t.id === 'delBtn') {
      const w = S.byId[S.open]; if (!w) return;
      const id = w.id, row = toRow(w); S.open = null; S.before = null; hideCard();
      ST.deleteWine(id).then(j => { if (j && j.version) S.version = j.version; }).then(() => {
        S.wines = S.wines.filter(x => x.id !== id); delete S.byId[id]; render();
        const entry = { kind: 'delete', row, label: fullName(w) }; pushUndo(entry);
        toast('Deleted “' + (fullName(w) || 'wine') + '”', 'Undo', () => undo(entry), 15000);
      }).catch(() => toast('Could not delete. Is the app window still open?'));
    }
  });
  $$('.card-bar button').forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));
  document.addEventListener('mousedown', e => {
    if (!S.open || card.hidden) return;
    if (e.target.closest('#card, [data-open], #drawer, #bk, #toast, #saveBtn, #sheetv, #framer, #clip')) return;
    closeCard();
  });
  // remember the card size after it's resized from its corner
  let resizing = false;
  card.addEventListener('mousedown', e => { const r = card.getBoundingClientRect(); resizing = e.clientX > r.right - 20 && e.clientY > r.bottom - 20; });
  document.addEventListener('mouseup', () => { if (!resizing) return; resizing = false; S.cardSize = { w: card.offsetWidth, h: card.offsetHeight }; prefs(); });
  document.addEventListener('mouseover', e => { const r = e.target.closest('[data-pv]'); if (r && S.pv !== r.dataset.pv) { S.pv = r.dataset.pv; const keep = $('#main').scrollTop; render(); $('#main').scrollTop = keep; } });
  $('#tagQ').addEventListener('input', e => { S.tagQ = e.target.value; renderTags(); });
  $('#photoInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) setPhoto(f); e.target.value = ''; });
  ed.addEventListener('input', edited);
  ed.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeCard(); return; }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key || '').toLowerCase() === 'p') { e.preventDefault(); makeProducer(); return; }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key || '').toLowerCase() === 'h') { e.preventDefault(); cycleHighlight(); return; }
    if ((e.metaKey || e.ctrlKey) && e.altKey && /^Digit[012]$/.test(e.code)) { e.preventDefault(); setPara({ Digit1: 'h', Digit2: 's', Digit0: '' }[e.code]); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      const sel = window.getSelection(), b = sel && blockOf(sel.anchorNode);
      if (b && b.hasAttribute('data-li') && !(b.textContent || '').trim()) { e.preventDefault(); b.removeAttribute('data-li'); edited(); return; }
      if (b && /^[hs]$/.test(b.getAttribute('data-p') || '')) {
        const r = document.createRange(); r.selectNodeContents(b); r.setStart(sel.anchorNode, sel.anchorOffset);
        if (!r.toString().length) { e.preventDefault(); const d = document.createElement('div'); d.appendChild(document.createElement('br')); b.after(d); sel.collapse(d, 0); edited(); return; }
      }
    }
  });
  // Typing "- " at the start of a line starts a list, like Notes.
  ed.addEventListener('beforeinput', e => {
    if (e.inputType !== 'insertText' || e.data !== ' ') return;
    const sel = window.getSelection(), b = sel && blockOf(sel.anchorNode);
    if (!b || b.hasAttribute('data-li') || !isNote(b) || b === ed.firstElementChild) return;
    const before = document.createRange(); before.selectNodeContents(b); before.setEnd(sel.anchorNode, sel.anchorOffset);
    if (/^\s*[-–•]$/.test(before.toString())) {
      e.preventDefault(); b.setAttribute('data-li', ''); stripLead(b, before.toString().length);
      if (!(b.textContent || '').length) { b.innerHTML = '<br>'; sel.collapse(b, 0); }
      else { const r = document.createRange(); r.selectNodeContents(b); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); }
      edited();
    }
  });
  // Enter inside a list item continues the list.
  ed.addEventListener('input', e => {
    if (e.inputType !== 'insertParagraph') return;
    const sel = window.getSelection(), b = sel && blockOf(sel.anchorNode), prev = b && b.previousElementSibling;
    if (b && prev && prev.hasAttribute('data-li') && !b.hasAttribute('data-li')) b.setAttribute('data-li', '');
    if (b && b.hasAttribute('data-p') && prev && prev.getAttribute('data-p') === b.getAttribute('data-p') && /^[hs]$/.test(b.getAttribute('data-p'))) b.removeAttribute('data-p');
  }, true);
  function stripLead(b, n) {
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let t, left = n;
    while ((t = tw.nextNode()) && left > 0) { const k = Math.min(left, t.nodeValue.length); t.nodeValue = t.nodeValue.slice(k); left -= k; if (!left) return { node: t, offset: 0 }; }
    return null;
  }
  document.addEventListener('mousedown', e => { const m = $('#pmenu'); if (!m.hidden && !e.target.closest('.pwrap')) closePmenu(); });
  ed.addEventListener('paste', e => {
    const cd = e.clipboardData; if (!cd) return;
    const img = Array.from(cd.files || []).find(f => /^image\//.test(f.type));
    if (img) { e.preventDefault(); setPhoto(img); return; }
    e.preventDefault();
    const pasted = String(cd.getData('text/plain') || '').trim();
    if (ST.clip && /^https?:\/\/\S+$/.test(pasted) && !/\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(pasted)) { clipURL(pasted); return; }
    const lines = String(cd.getData('text/plain') || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
    cmd('defaultParagraphSeparator', 'div');
    lines.forEach((l, i) => { if (i) cmd('insertParagraph'); if (l) cmd('insertText', l); });
    convertDashes();
    edited();
  });
  function findPhoto(w) {
    const q = [w.producer, w.title, firstVintage(w)].filter(Boolean).join(' ');
    window.open('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(q), '_blank');
    toast('Drag the photo you like onto VINDEX.');
  }
  $('#findPhoto').addEventListener('click', () => { const w = S.byId[S.open]; if (w) findPhoto(w); });

  // ---------- research: look a wine up, then clip notes and a photo from shop and importer pages ----------
  function lookUp(w) {
    const q = [w.producer, w.title, firstVintage(w)].filter(Boolean).join(' ');
    window.open('https://www.google.com/search?q=' + encodeURIComponent(q + ' wine'), '_blank');
    toast(ST.clip ? 'Copy a good page’s link, then click Clip copied link.' : 'On a good page, tap Share › Send to VINDEX.');
  }
  const CL = { c: null, pick: -1, wine: null };
  const firstURL = t => (String(t || '').match(/https?:\/\/[^\s<>"']+/) || [''])[0].replace(/[).,;]+$/, '');
  async function clipCopied() {
    if (!ST.clip) { toast('On iPhone, open the page in Safari and tap Share › Send to VINDEX.'); return; }
    let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) {}
    const url = firstURL(t);
    if (!url) { toast('Copy a shop or importer page’s link first, then click Clip copied link.'); return; }
    clipURL(url);
  }
  async function clipURL(url) {
    const w = S.byId[S.open]; if (!w) return;
    CL.wine = w.id; CL.c = { url, site: url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], title: '', paragraphs: [], images: [] };
    $('#clip').hidden = false; $('#clSite').textContent = CL.c.site; $('#clTitle').textContent = '';
    $('#clWait').hidden = false; $('#clWait').textContent = 'Reading the page…'; $('#clBody').hidden = true; $('#clAdd').disabled = true;
    $('#clCancel').focus();
    try {
      const c = await ST.clip(url);
      if ($('#clip').hidden || !CL.c || CL.c.url !== url) return;   // closed meanwhile
      if (c && c.imageOnly) { closeClip(); photoFromURL(url); return; }
      if (!c || (!c.paragraphs.length && !c.images.length)) { $('#clWait').textContent = 'Couldn’t find a description or photo on that page. You can still add the link.'; return; }
      showClip(c);
    } catch (e) { if (!$('#clip').hidden) $('#clWait').textContent = (e.message || 'Couldn’t read that page.') + ' You can still add the link.'; }
  }
  function showClip(c) {
    const w = S.byId[CL.wine]; CL.c = c;
    $('#clip').hidden = false; $('#clWait').hidden = true; $('#clBody').hidden = false;
    $('#clSite').textContent = c.site || 'Clip'; $('#clTitle').textContent = c.title || '';
    CL.pick = c.images.length && w && !w.image ? 0 : -1;
    const imgs = c.images.map((s, i) => '<button data-pick="' + i + '" aria-pressed="' + (i === CL.pick) + '" title="Use as the cover"><img src="' + esc(s) + '" alt="" referrerpolicy="no-referrer"></button>').join('');
    $('#clImgs').innerHTML = imgs ? imgs + '<button data-pick="-1" aria-pressed="' + (CL.pick < 0) + '">' + (w && w.image ? 'Keep current photo' : 'No photo') + '</button>' : '';
    $('#clParas').innerHTML = c.paragraphs.map((p, i) => {
      const li = DASH.test(p), keep = p.length >= (li ? 8 : 25) && !/^\$|\b\d+\s?ml\b|\bsku\b/i.test(p);
      return '<label class="' + (li ? 'li' : '') + '"><input type="checkbox" data-i="' + i + '"' + (keep ? ' checked' : '') + '><span>' + esc(p) + '</span></label>';
    }).join('');
    clipCount(); $('#clAdd').disabled = false; $('#clAdd').focus();
  }
  function clipCount() { const n = $$('#clParas input:checked').length; $('#clCount').textContent = CL.c && CL.c.paragraphs.length ? n + ' of ' + CL.c.paragraphs.length + ' paragraphs' : 'No text on this page'; }
  function closeClip() { $('#clip').hidden = true; CL.c = null; }
  function appendLines(lines) {
    if (S.open !== CL.wine) return;
    let last = ed.lastElementChild;
    if (last && !(last.textContent || '').trim() && ed.children.length > 1) last.remove();
    lines.forEach(l => { const d = document.createElement('div'); d.textContent = l; ed.appendChild(d); });
    const end = document.createElement('div'); end.innerHTML = '<br>'; ed.appendChild(end);
    convertDashes(); edited();
  }
  async function applyClip(linkOnly) {
    const c = CL.c, w = S.byId[CL.wine]; if (!c || !w) { closeClip(); return; }
    const picked = linkOnly ? [] : $$('#clParas input:checked').map(x => c.paragraphs[+x.dataset.i]);
    const lines = picked.slice(); if (c.url) lines.push(c.url);
    if (lines.length) appendLines(lines);
    const img = !linkOnly && CL.pick >= 0 ? c.images[CL.pick] : '';
    const id = c.id; closeClip();
    if (img) await photoFromURL(img);
    if (id && ST.inboxDone) { try { await ST.inboxDone(id); } catch (e) {} checkInbox(); }
    toast(picked.length ? 'Added ' + picked.length + ' paragraph' + (picked.length === 1 ? '' : 's') + (c.site ? ' from ' + c.site : '') + '.' : 'Link added.');
  }
  // Clips sent from the phone's Share menu wait in the catalog's inbox folder.
  let inboxSeen = '';
  async function checkInbox() {
    if (!ST.inbox) return;
    let list = []; try { list = await ST.inbox(); } catch (e) { return; }
    S.clips = list;
    const b = $('#inboxBtn'), n = list.length;
    b.hidden = !n; b.textContent = n ? (n === 1 ? 'Clip from ' + (list[0].site || 'your phone') : n + ' clips waiting') + ' ›' : '';
    const sig = list.map(c => c.id).join('|');
    if (n && sig !== inboxSeen && !S.open) toast(n === 1 ? 'A clip from ' + (list[0].site || 'your phone') + ' is waiting. Open a wine to add it.' : n + ' clips are waiting. Open a wine to add them.');
    inboxSeen = sig;
  }
  $('#lookupBtn').addEventListener('click', () => { const w = S.byId[S.open]; if (w) lookUp(w); });
  $('#clipBtn').addEventListener('click', clipCopied);
  $('#inboxBtn').addEventListener('click', () => { if (!S.clips || !S.clips.length || !S.open) return; CL.wine = S.open; showClip(S.clips[0]); });
  $('#clAdd').addEventListener('click', () => applyClip(false));
  $('#clLink').addEventListener('click', () => applyClip(true));
  $('#clCancel').addEventListener('click', closeClip);
  $('#clAll').addEventListener('click', () => { $$('#clParas input').forEach(x => { x.checked = true; }); clipCount(); });
  $('#clNone').addEventListener('click', () => { $$('#clParas input').forEach(x => { x.checked = false; }); clipCount(); });
  $('#clParas').addEventListener('change', clipCount);
  $('#clImgs').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; CL.pick = +b.dataset.pick; $$('#clImgs [data-pick]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  $('#clip').addEventListener('mousedown', e => { if (e.target.id === 'clip') closeClip(); });
  $('#clip').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeClip(); } });
  setInterval(() => { if (!document.hidden) checkInbox(); }, 60000);
  setTimeout(checkInbox, 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkInbox(); });
  // While a wine is open, a photo dropped anywhere in the window becomes its cover: files, or images dragged from a browser.
  let dragDepth = 0, innerDrag = false;
  const photoDrag = dt => { const ty = Array.from((dt && dt.types) || []); return ty.includes('Files') || ty.includes('text/uri-list') || ty.includes('text/html'); };
  document.addEventListener('dragstart', () => { innerDrag = true; });
  document.addEventListener('dragend', () => { innerDrag = false; });
  const dropTarget = () => S.open || (S.gaps && S.gap);
  document.addEventListener('dragenter', e => { if (!dropTarget() || innerDrag || !photoDrag(e.dataTransfer)) return; dragDepth++; document.body.classList.add('dropping'); });
  document.addEventListener('dragleave', () => { if (!dragDepth) return; dragDepth--; if (!dragDepth) document.body.classList.remove('dropping'); });
  document.addEventListener('dragover', e => { if (!dropTarget() || innerDrag || !photoDrag(e.dataTransfer)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  document.addEventListener('drop', e => {
    dragDepth = 0; document.body.classList.remove('dropping');
    if (!dropTarget() || innerDrag) return;
    const dt = e.dataTransfer, f = Array.from(dt.files || []).find(x => /^image\//.test(x.type));
    if (f) { e.preventDefault(); e.stopPropagation(); setPhoto(f); return; }
    let src = '';
    const html = dt.getData('text/html');
    if (html) { const img = new DOMParser().parseFromString(html, 'text/html').querySelector('img[src]'); if (img) src = img.getAttribute('src'); }
    if (!src) { const u = (dt.getData('text/uri-list') || '').split(/\r?\n/).find(x => x && x[0] !== '#'); if (u && /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(u)) src = u; }
    if (!src && ST.clip && S.open) {   // a page link (not a picture): read it for notes and photos
      const u = (dt.getData('text/uri-list') || '').split(/\r?\n/).find(x => x && x[0] !== '#');
      if (u && /^https?:/i.test(u)) { e.preventDefault(); e.stopPropagation(); clipURL(u); return; }
    }
    if (!src) return; // plain text: let it drop into the note as usual
    e.preventDefault(); e.stopPropagation();
    photoFromURL(src);
  }, true);
  async function photoFromURL(src) {
    toast('Getting the photo…');
    try {
      let blob;
      if (/^(data:image\/|blob:|\/)/.test(src)) blob = await (await fetch(src)).blob();   // already here (pasted, or a phone clip)
      else if (ST.fetchImage) blob = await ST.fetchImage(src);
      else blob = await (await fetch(src)).blob();
      if (!blob || !/^image\//.test(blob.type)) throw new Error('not an image');
      await setPhoto(blob);
    } catch (err) { toast('Couldn’t get that photo. Try saving it, then drag the file in.'); }
  }
  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if (e.key === 'Escape') {
      if (!$('#clip').hidden) { closeClip(); return; }
      if (!$('#sheetv').hidden) { closeSheet(); return; }
      if (!$('#bk').hidden) { closeBackups(); return; }
      if (S.open) { closeCard(); return; }
      if (!$('#drawer').hidden) { $('#drawer').hidden = true; render(); return; }
    }
    if (!typing && (e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key || '').toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (!typing && (e.key === '/' || ((e.metaKey || e.ctrlKey) && (e.key || '').toLowerCase() === 'k'))) { e.preventDefault(); if (S.open) closeCard(); $('#q').focus(); $('#q').select(); }
  });
  window.addEventListener('resize', () => { if (S.open) placeCard(); });

  load();
})();
