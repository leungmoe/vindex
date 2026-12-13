// Generated covers for wines without a label photo. Same name + seed always gives the same cover.
(function () {
  // Generated covers use the app's own family: ink, paper, the wine style colour and the soft highlight colours.
  const I = '#17181A', P = '#FBFBF8';
  const PALS = {
    red: [
      { bg: '#E8737F', a: I, b: '#F6B9CF', c: P, ink: I },
      { bg: '#F4C2C6', a: '#E8737F', b: I, c: P, ink: I },
      { bg: I, a: '#E8737F', b: '#F4C2C6', c: P, ink: P },
      { bg: '#C9505E', a: '#F6B9CF', b: I, c: '#FFD3DC', ink: P }
    ],
    white: [
      { bg: '#EEE6A2', a: I, b: '#D7F25B', c: P, ink: I },
      { bg: '#D7F25B', a: '#EEE6A2', b: I, c: P, ink: I },
      { bg: '#F7F3D4', a: '#CDE6FF', b: I, c: '#EEE6A2', ink: I },
      { bg: '#CDE6FF', a: '#EEE6A2', b: I, c: P, ink: I }
    ],
    orange: [
      { bg: '#F7B066', a: I, b: '#FFDDB0', c: P, ink: I },
      { bg: '#FFDDB0', a: '#F7B066', b: I, c: P, ink: I },
      { bg: I, a: '#F7B066', b: '#FFDDB0', c: P, ink: P },
      { bg: '#E59A4E', a: '#FFDDB0', b: I, c: '#D7F25B', ink: I }
    ],
    rose: [
      { bg: '#F6B9CF', a: I, b: '#FFD3DC', c: P, ink: I },
      { bg: '#FFD3DC', a: '#F6B9CF', b: I, c: P, ink: I },
      { bg: '#E2DBFF', a: '#F6B9CF', b: I, c: P, ink: I },
      { bg: I, a: '#F6B9CF', b: '#FFD3DC', c: P, ink: P }
    ],
    none: [
      { bg: '#E4E5DF', a: I, b: '#CDE6FF', c: P, ink: I },
      { bg: '#CDE6FF', a: I, b: '#E2DBFF', c: P, ink: I },
      { bg: '#E2DBFF', a: '#CDE6FF', b: I, c: P, ink: I },
      { bg: I, a: '#D7F25B', b: '#E4E5DF', c: P, ink: P }
    ]
  };
  const HUE = { Red: 'red', White: 'white', Orange: 'orange', 'Rosé': 'rose', 'Field blend': 'red' };
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const f = n => Math.round(n * 10) / 10;
  const rect = (x, y, w, h) => 'M' + f(x) + ' ' + f(y) + 'h' + f(w) + 'v' + f(h) + 'h' + f(-w) + 'z';
  const circ = (cx, cy, r) => 'M' + f(cx - r) + ' ' + f(cy) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0z';
  const poly = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'z';
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

  function build(fam, r, pal) {
    const L = [], cyc = [pal.a, pal.b, pal.c];
    if (fam === 0) {
      const n = 5 + Math.floor(r() * 4), step = 300 / n, sw = step * (0.45 + r() * 0.3), lean = 90 + r() * 110;
      for (let i = -3; i < n + 3; i++) { const x0 = i * step; L.push([poly([[x0, 0], [x0 + sw, 0], [x0 + sw - lean, 280], [x0 - lean, 280]]), i % 3 === 0 ? pal.b : (i % 2 ? pal.a : pal.c)]); }
    } else if (fam === 1) {
      const cx = 60 + r() * 180, cy = 70 + r() * 130, k = 5 + Math.floor(r() * 3), R = 120 + r() * 70;
      for (let i = 0; i < k; i++) L.push([circ(cx, cy, R - i * (R / k)), i % 2 ? pal.bg : cyc[(i >> 1) % 3]]);
    } else if (fam === 2) {
      const fills = [pal.a, pal.b, pal.c, pal.bg];
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
        const x = col * 100, y = row * 70, fl = fills[Math.floor(r() * 4)];
        if (r() < 0.45) {
          const dx = r() < 0.5 ? 1 : -1, dy = r() < 0.5 ? 1 : -1, s = 70, cx = dx > 0 ? x : x + 100, cy = dy > 0 ? y : y + 70;
          L.push(['M' + cx + ' ' + cy + 'L' + (cx + dx * s) + ' ' + cy + 'A' + s + ' ' + s + ' 0 0 ' + (dx * dy > 0 ? 1 : 0) + ' ' + cx + ' ' + (cy + dy * s) + 'z', fl]);
        } else L.push([rect(x, y, 100, 70), fl]);
      }
    } else if (fam === 3) {
      const k = 7, amp = 8 + r() * 14, ph = r() * 6.28, fr = 1 + r() * 1.5;
      for (let j = 0; j < k; j++) {
        const y0 = 10 + j * 40; let d = 'M0 ' + f(y0 + amp * Math.sin(ph + j));
        for (let x = 20; x <= 300; x += 20) d += 'L' + x + ' ' + f(y0 + amp * Math.sin((x / 300) * 6.28 * fr + ph + j));
        L.push([d + 'L300 280L0 280z', [pal.a, pal.b, pal.c, pal.bg][j % 4]]);
      }
    } else if (fam === 4) {
      const fx = 70 + r() * 160, fy = 60 + r() * 140, cols = 13, sp = 300 / cols;
      L.push([circ(fx, fy, 70 + r() * 20), rgba(pal.b, 0.92)]);
      let d1 = '', d2 = '';
      for (let j = 0; j < 13; j++) for (let i = 0; i < cols + 1; i++) {
        const x = i * sp + (j % 2) * sp / 2, y = j * sp, dist = Math.hypot(x - fx, y - fy), rr = Math.max(0, (1 - dist / 260) * sp * 0.62);
        if (rr > 0.8) { d1 += circ(x, y, rr); d2 += circ(x + 3.5, y + 3.5, rr); }
      }
      L.push([d2, rgba(pal.c, 0.7)]); L.push([d1, rgba(pal.a, 0.95)]);
    } else if (fam === 5) {
      for (let j = 0; j < 10; j++) { const y = -20 + j * 32, sx = (r() - 0.5) * 70; L.push([poly([[sx, y], [150 + sx, y + 80], [300 + sx, y], [300 + sx, y + 28], [150 + sx, y + 108], [sx, y + 28]]), cyc[j % 3]]); }
    } else if (fam === 6) {
      const cx = 100 + r() * 100; let i = 0;
      for (let w = 270; w > 30; w -= 36 + r() * 8) {
        const top = 280 - 30 - w * 0.95, cy = top + w / 2;
        L.push(['M' + f(cx - w / 2) + ' 280L' + f(cx - w / 2) + ' ' + f(cy) + 'A' + f(w / 2) + ' ' + f(w / 2) + ' 0 0 1 ' + f(cx + w / 2) + ' ' + f(cy) + 'L' + f(cx + w / 2) + ' 280z', [pal.a, pal.c, pal.b, pal.bg][i++ % 4]]);
      }
    } else {
      L.push([circ(60 + r() * 180, 55 + r() * 40, 30 + r() * 20), rgba(pal.a, 0.95)]);
      for (let j = 0; j < 5; j++) {
        const y = 110 + j * 34, a = 14 + r() * 22;
        L.push(['M0 ' + f(y) + 'C60 ' + f(y - a) + ' 120 ' + f(y + a) + ' 180 ' + f(y - a / 2) + 'S270 ' + f(y + a) + ' 300 ' + f(y - a / 3) + 'L300 280L0 280z', [pal.c, pal.a, pal.b, pal.c, pal.b][j]]);
      }
    }
    return L;
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Wine style colours, shared by the whole app: the same soft family as the highlight colours, one step deeper
  // so they read as marks (and red stays clearly apart from rosé).
  // Field blend is red and white grown and made together, so its mark is split between the two (a CSS background; canvas draws it with VX_SPLIT).
  const STYLE = window.VX_STYLE = { Red: '#E8737F', White: '#EEE6A2', Orange: '#F7B066', 'Rosé': '#F6B9CF', 'Field blend': 'linear-gradient(135deg,#E8737F 50%,#EEE6A2 50%)' };
  window.VX_SPLIT = { 'Field blend': ['#E8737F', '#EEE6A2'] };
  const BUBBLES = '<svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="4.2" cy="9.6" r="2.7"/><circle cx="9.8" cy="9.9" r="2"/><circle cx="7.6" cy="3.9" r="2.2"/></svg>';

  // Band colours: keep the label's hue, but make sure the text reads. Text is paper on dark bands and ink on light ones;
  // a mid-tone band too close to call is deepened (same hue) until paper text stands out.
  const INK = '#17181A', PAPER = '#FBFBF8';
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const rgbOf = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const lumOf = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const toHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  // Wine-style mark: a dot in the wine's colour (same shades as the colour tabs), bubbles when sparkling. Nothing when neither is set.
  window.styleChip = function (hue, fizz) {
    const fill = STYLE[hue];
    const d = fill ? '<span class="cb-dot" style="background:' + fill + '"></span>' : '';
    return d || fizz ? '<span class="cb-style">' + d + (fizz ? BUBBLES : '') + '</span>' : '';
  };
  window.bandColors = function (bg) {
    if (!/^#[0-9a-f]{6}$/i.test(bg || '')) return [INK, PAPER];
    const lp = lumOf(rgbOf(PAPER)), li = lumOf(rgbOf(INK));
    let c = rgbOf(bg);
    if (ratio(lumOf(c), lp) >= 6) return [bg, PAPER];
    if (ratio(lumOf(c), li) >= 7.5) return [bg, INK];
    for (let i = 0; i < 40 && ratio(lumOf(c), lp) < 6; i++) c = c.map(v => v * 0.94);
    return [toHex(c), PAPER];
  };
  // The name band every tile shares. Fixed type sizes, whatever the length of the text.
  // Everything sits on the band's bottom edge: producer, then the name; vintage and style mark close the last line on the right.
  const STYLE_NAME = { Red: 'Red', White: 'White', Orange: 'Orange', 'Rosé': 'Rosé', 'Field blend': 'Field blend' };
  // The band under every cover, in the label's colour: producer, wine name, grapes, then style and vintage. Same type sizes on every tile.
  function band(o, bg, ink) {
    const style = [o.fizz ? 'Sparkling' : '', STYLE_NAME[o.hue] || ''].filter(Boolean).join(' ');
    return '<div class="cc" style="background:' + bg + ';color:' + ink + '">' +
      '<div class="cc-pro">' + esc(o.producer || '') + '</div>' +
      '<div class="cc-name"><span>' + esc(o.label || '') + '</span></div>' +
      '<div class="cc-grapes">' + esc(o.grapes || '') + '</div>' +
      '<div class="cc-foot"><span class="cc-style">' + window.styleChip(o.hue, o.fizz) + (style ? '<span>' + esc(style) + '</span>' : '') + '</span>' +
      (o.vintage ? '<span class="cc-v">' + esc(o.vintage) + '</span>' : '') + '</div></div>';
  }

  // Returns HTML for a cover. opts: { label (wine name), producer, hue, vintage, seed, fizz, photo (html), band ("#bg #ink") }
  // With photo: the cropped label photo fills the top, the band takes the label's colour.
  // Without: a generated pattern from the wine's name and colour.
  // Just the picture part of a cover: the cropped label photo, or the generated pattern.
  window.coverArt = function (o) {
    if (o.photo) return '<div class="cv-photo">' + o.photo + '</div>';
    const label = String(o.label || 'Untitled');
    const key = (o.producer ? o.producer + ' ' : '') + label;
    const seed = (((o.seed | 0) * 7919) + hash(key)) >>> 0;
    const r = mulberry(seed);
    const pal = PALS[HUE[o.hue] || 'none'][Math.floor(r() * 4)];
    const fam = Math.floor(r() * 8);
    const layers = build(fam, r, pal);
    if (o.fizz) { let d = ''; for (let i = 0; i < 18; i++) d += circ(18 + r() * 264, 18 + r() * 244, 2 + r() * 3.6); layers.push([d, rgba(pal.c, 0.9)]); }
    return '<div class="cv-photo" style="background:' + pal.bg + '" data-bg="' + pal.bg + '">' +
      '<svg viewBox="0 0 300 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + layers.map(l => '<path d="' + l[0] + '" fill="' + l[1] + '"/>').join('') + '</svg></div>';
  };
  // A whole cover: picture on top, the band under it.
  window.coverHTML = function (o) {
    const art = window.coverArt(o);
    const bg = o.photo ? String(o.band || '').split(/\s+/)[0] : (art.match(/data-bg="([^"]+)"/) || [])[1];
    const b = window.bandColors(bg);
    return '<div class="cover">' + art + band(o, b[0], b[1]) + '</div>';
  };
})();
