// Info sheet: one wine as a JPG to message to the bar team.
// Drawn straight onto a canvas (no HTML-to-image tricks), so it works the same in the Mac app and on iPhone.
// Layout: a header in the wine's band colour with the label and the name; then region and grapes,
// tasting notes and the rest of the note; a small VINDEX footer.
(function () {
  const W = 1080, M = 72, INK = '#17181A', PAPER = '#FBFBF8', MUT = '#4B4E52', LINE = '#D4D5CE';
  const HL = { region: '#CDE6FF', grapes: '#FFDDB0', taste: '#D7F25B', who: '#FFD3DC', notes: '#E2DBFF' };
  const STYLE = window.VX_STYLE;
  const UI = 'Archivo, system-ui, sans-serif', SERIF = 'Fraunces, Georgia, serif';

  function setFont(ctx, weight, size, family, narrow, italic) {
    const stretch = narrow ? 'extra-condensed' : 'normal';
    if ('fontStretch' in ctx) { ctx.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + family; ctx.fontStretch = stretch; }   // setting font resets the stretch
    else ctx.font = (italic ? 'italic ' : '') + (narrow ? 'extra-condensed ' : '') + weight + ' ' + size + 'px ' + family;
  }
  // Break text into lines that fit `max` pixels; very long words are split.
  function wrap(ctx, text, max) {
    const out = [];
    String(text || '').split('\n').forEach(par => {
      let line = '';
      par.split(/\s+/).filter(Boolean).forEach(word => {
        const tryLine = line ? line + ' ' + word : word;
        if (ctx.measureText(tryLine).width <= max) { line = tryLine; return; }
        if (line) out.push(line);
        while (ctx.measureText(word).width > max) {
          let k = word.length - 1; while (k > 1 && ctx.measureText(word.slice(0, k) + '-').width > max) k--;
          out.push(word.slice(0, k) + '-'); word = word.slice(k);
        }
        line = word;
      });
      out.push(line);
    });
    return out;
  }
  const loadImg = src => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('image')); i.src = src; });

  // Draw an image into box (x,y,w,h), framed like the covers: crop "x y w h" (0–1) picks the part to keep.
  function drawFramed(ctx, img, crop, x, y, w, h) {
    const IW = img.naturalWidth, IH = img.naturalHeight, A = w / h;
    let c = String(crop || '').split(' ').map(Number);
    if (c.length !== 4 || c.some(isNaN)) c = [0, 0, 1, 1];
    let rw = c[2] * IW, rh = c[3] * IH;
    if (rw / rh > A) rh = rw / A; else rw = rh * A;
    const k = Math.min(1, IW / rw, IH / rh); rw *= k; rh *= k;
    const x0 = Math.min(Math.max((c[0] + c[2] / 2) * IW - rw / 2, 0), IW - rw), y0 = Math.min(Math.max((c[1] + c[3] / 2) * IH - rh / 2, 0), IH - rh);
    ctx.drawImage(img, x0, y0, rw, rh, x, y, w, h);
  }

  const BULLET = /^[-–—•*·]\s+/;   // lines written as lists ("- ", "• ", "– ") get the VINDEX bullet
  // The notes, as blocks: { kind: 'h'|'s'|'q'|'m'|'li'|'p', text }. Title, producer, #, @, ~ and links are shown elsewhere.
  function noteBlocks(w) {
    const out = [];
    if (w.notes_html) {
      const d = document.createElement('div'); d.innerHTML = w.notes_html;
      Array.from(d.children).forEach((b, i) => {
        const t = (b.textContent || '').replace(/\s+/g, ' ').trim(), ty = b.getAttribute('data-t') || '';
        if (ty === 'rule' || /^(-{3,}|—{2,}|_{3,})$/.test(t)) { out.push({ kind: 'rule', text: '' }); return; }
        if (!t || i === 0 || /^(title|producer|grape|region|taste|who|sheet|drank|link)$/.test(ty) || /^[#@~>+%]/.test(t) || /^https?:\/\//i.test(t)) return;
        if (i === 1 && /^by\s/i.test(t)) return;
        const m = t.match(BULLET);
        out.push(b.hasAttribute('data-li') ? { kind: 'li', text: t } : m ? { kind: 'li', text: t.slice(m[0].length) } : { kind: b.getAttribute('data-p') || 'p', text: t });
      });
      return out;
    }
    String(w.notes || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(t => {
      if (/^(-{3,}|—{2,}|_{3,})$/.test(t)) { out.push({ kind: 'rule', text: '' }); return; }
      if (/^[#@~>+%]/.test(t) || /^https?:\/\//i.test(t)) return;
      const m = t.match(BULLET);
      out.push(m ? { kind: 'li', text: t.slice(m[0].length) } : { kind: 'p', text: t });
    });
    return out;
  }

  // What's marked for the team: "~" lines and lime highlights are tasting; ">" lines and pink highlights say who it's for.
  function marked(w) {
    const taste = [], who = [], notes = [], add = (list, t) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t && list.indexOf(t) < 0) list.push(t); };
    const lines = String(w.notes || '').split('\n');
    lines.forEach(l => { l = l.trim(); if (l[0] === '~') add(taste, l.slice(1)); else if (l[0] === '>') add(who, l.slice(1)); else if (l[0] === '+') add(notes, l.slice(1)); });
    if (w.notes_html) {
      const d = document.createElement('div'); d.innerHTML = w.notes_html;
      d.querySelectorAll('[style*="background"]').forEach(el => {
        const c = (el.getAttribute('style') || '').toLowerCase().replace(/\s+/g, '');
        if (/215,242,91|#d7f25b/.test(c)) add(taste, el.textContent);
        else if (/255,211,220|#ffd3dc/.test(c)) add(who, el.textContent);
        else if (/226,219,255|#e2dbff/.test(c)) add(notes, el.textContent);
      });
    }
    if (!taste.length && w.tasting) add(taste, w.tasting);
    return { taste: taste.join('\n'), who: who.join('\n'), notes };
  }

  // o: { wine, short, photo (image URL or ''), art (generated cover SVG string or ''), artBg, band: [bg, ink], hue, fizz, place, grapes, vintage, date }
  async function render(o) {
    const w = o.wine, mk = marked(w);
    try {
      await Promise.all(['800 80px Archivo', '500 34px Archivo', '700 26px Archivo', '400 34px Fraunces', 'italic 400 34px Fraunces']
        .map(f => document.fonts && document.fonts.load(f)));
    } catch (e) {}
    let pic = null;
    if (o.photo) { try { pic = await loadImg(o.photo); } catch (e) {} }
    let art = null, artURL = null;
    if (!pic && o.art) {
      try {
        const svg = o.art.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="840" ');
        artURL = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        art = await loadImg(artURL);
      } catch (e) {}
    }
    const draw = (ctx, withArt) => {
      const [bg, ink] = o.band;
      // ---- header ----
      const PW = 400, PH = 560, TX = M + PW + 52, TW = W - TX - M;
      setFont(ctx, 500, 34, UI); const pro = w.producer ? wrap(ctx, w.producer, TW) : [];
      setFont(ctx, 800, 84, UI, true); const name = wrap(ctx, w.title || '', TW);
      const grapes = [];   // grapes are listed just below, with the region
      const textH = pro.length * 44 + (pro.length ? 12 : 0) + name.length * 82 + (grapes.length ? 20 + grapes.length * 44 : 0) + 96;
      const HH = Math.max(PH, textH) + 2 * M;
      let y = 0;
      if (ctx.canvas.width) {
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, HH);
        if (pic) drawFramed(ctx, pic, w.crop, M, M, PW, PH);
        else if (withArt && art) { ctx.fillStyle = o.artBg || bg; ctx.fillRect(M, M, PW, PH); drawFramed(ctx, art, '', M, M, PW, PH); }
        else { ctx.fillStyle = o.artBg || 'rgba(255,255,255,.12)'; ctx.fillRect(M, M, PW, PH); }
        ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic';
        let ty = M + 30;
        setFont(ctx, 500, 34, UI); pro.forEach(l => { ctx.fillText(l, TX, ty); ty += 44; });
        if (pro.length) ty += 12;
        setFont(ctx, 800, 84, UI, true); ty += 52; name.forEach(l => { ctx.fillText(l, TX, ty); ty += 82; }); ty -= 82;
        setFont(ctx, 500, 34, UI); if (grapes.length) { ty += 20; grapes.forEach(l => { ty += 44; ctx.fillText(l, TX, ty); }); }
        // style dot and vintage sit on the bottom edge, like the covers
        const by = HH - M - 4;
        const style = [o.fizz ? 'Sparkling' : '', o.hue || ''].filter(Boolean).join(' ');
        let sx = TX;
        if (STYLE[o.hue]) {
          const cx = sx + 15, cy = by - 12, sp = (window.VX_SPLIT || {})[o.hue];
          if (sp) {   // split dot: two halves on the diagonal
            ctx.beginPath(); ctx.arc(cx, cy, 14, Math.PI * 0.75, Math.PI * 1.75); ctx.closePath(); ctx.fillStyle = sp[0]; ctx.fill();
            ctx.beginPath(); ctx.arc(cx, cy, 14, Math.PI * 1.75, Math.PI * 2.75); ctx.closePath(); ctx.fillStyle = sp[1]; ctx.fill();
          } else { ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 7); ctx.fillStyle = STYLE[o.hue]; ctx.fill(); }
          ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = ink; ctx.stroke(); sx += 44;
        }
        if (style) { ctx.fillStyle = ink; setFont(ctx, 500, 34, UI); ctx.fillText(style, sx, by); }
        if (o.vintage) { setFont(ctx, 800, 60, UI, true); ctx.fillStyle = ink; const vw = ctx.measureText(o.vintage).width; ctx.fillText(o.vintage, W - M - vw, by + 4); }
      }
      y = HH + 64;
      // ---- facts: region and grapes, labelled with the editor's highlight colours ----
      const facts = [['Region', o.place, HL.region], ['Grapes', o.grapes, HL.grapes], ['For', mk.who, HL.who]].filter(f => f[1]);
      const LW = 210, VX = M + LW, VW = W - VX - M;
      facts.forEach(([label, val, col]) => {
        setFont(ctx, 400, 36, SERIF); const lines = wrap(ctx, val, VW);
        if (ctx.canvas.width) {
          setFont(ctx, 700, 26, UI); const lw = ctx.measureText(label).width;
          ctx.fillStyle = col; ctx.fillRect(M - 8, y - 26, lw + 16, 36); ctx.fillStyle = INK; ctx.fillText(label, M, y);
          setFont(ctx, 400, 36, SERIF); ctx.fillStyle = INK; lines.forEach((l, i) => ctx.fillText(l, VX, y + 2 + i * 48));
        }
        y += lines.length * 48 + 22;
      });
      if (facts.length) y += 26;
      // ---- tasting ----
      if (mk.taste) {
        if (ctx.canvas.width) { ctx.fillStyle = LINE; ctx.fillRect(M, y - 40, W - 2 * M, 2); }
        y += 34;
        setFont(ctx, 700, 26, UI);
        if (ctx.canvas.width) { const lw = ctx.measureText('Tasting').width; ctx.fillStyle = HL.taste; ctx.fillRect(M - 8, y - 26, lw + 16, 36); ctx.fillStyle = INK; ctx.fillText('Tasting', M, y); }
        y += 62;
        setFont(ctx, 400, 40, SERIF); const lines = wrap(ctx, mk.taste, W - 2 * M);
        if (ctx.canvas.width) { ctx.fillStyle = INK; lines.forEach((l, i) => ctx.fillText(l, M, y + i * 56)); }
        y += lines.length * 56 + 30;
      }
      // ---- notes marked for the sheet (+ lines, lilac highlights) ----
      if (mk.notes.length) {
        if (ctx.canvas.width) { ctx.fillStyle = LINE; ctx.fillRect(M, y - 40, W - 2 * M, 2); }
        y += 34;
        setFont(ctx, 700, 26, UI);
        if (ctx.canvas.width) { const lw = ctx.measureText('Notes').width; ctx.fillStyle = HL.notes; ctx.fillRect(M - 8, y - 26, lw + 16, 36); ctx.fillStyle = INK; ctx.fillText('Notes', M, y); }
        y += 62;
        mk.notes.forEach(n => {
          const li = BULLET.test(n), t = li ? n.replace(BULLET, '') : n, ind = li ? 46 : 0;
          setFont(ctx, 400, 36, SERIF); const lines = wrap(ctx, t, W - 2 * M - ind);
          if (ctx.canvas.width) {
            ctx.fillStyle = INK; lines.forEach((l, i) => ctx.fillText(l, M + ind, y + i * 52));
            if (li) { const s = 17; ctx.fillRect(M + 6, y - 23, s, s); ctx.fillStyle = '#B8F23A'; ctx.fillRect(M + 6, y - 23 + s * 0.7, s, s * 0.3); }
          }
          y += lines.length * 52 + 14;
        });
        y += 16;
      }
      // ---- the rest of the note ----
      const blocks = o.short ? [] : noteBlocks(w);
      if (blocks.length) {
        if (ctx.canvas.width) { ctx.fillStyle = LINE; ctx.fillRect(M, y - 6, W - 2 * M, 2); }
        y += 64;
        blocks.forEach(b => {
          if (b.kind === 'rule') { if (ctx.canvas.width) { ctx.fillStyle = INK; ctx.fillRect(M, y - 10, W - 2 * M, 3); } y += 40; return; }
          const S = { h: [800, 44, UI, 58, 18], s: [700, 34, UI, 46, 10], q: [400, 34, SERIF, 50, 0], m: [400, 28, SERIF, 40, 0], li: [400, 34, SERIF, 50, 0], p: [400, 34, SERIF, 50, 0] }[b.kind] || [400, 34, SERIF, 50, 0];
          const ind = b.kind === 'li' ? 46 : b.kind === 'q' ? 40 : 0;
          setFont(ctx, S[0], S[1], S[2], false, b.kind === 'q');
          const lines = wrap(ctx, b.text, W - 2 * M - ind);
          y += S[4];
          if (ctx.canvas.width) {
            ctx.fillStyle = b.kind === 'q' || b.kind === 'm' ? MUT : INK;
            lines.forEach((l, i) => ctx.fillText(l, M + ind, y + i * S[3]));
            if (b.kind === 'li') { const s = 17; ctx.fillStyle = INK; ctx.fillRect(M + 6, y - 23, s, s); ctx.fillStyle = '#B8F23A'; ctx.fillRect(M + 6, y - 23 + s * 0.7, s, s * 0.3); }
            if (b.kind === 'q') { ctx.fillStyle = LINE; ctx.fillRect(M + 4, y - 30, 4, lines.length * S[3]); }
          }
          y += lines.length * S[3] + 8;
        });
      }
      // ---- footer ----
      if (o.noFooter) return y + 24;   // in a tasting sheet, one footer goes at the very end
      y += 40;
      if (ctx.canvas.width) {
        ctx.fillStyle = INK; ctx.fillRect(M, y, W - 2 * M, 4);
        setFont(ctx, 900, 34, UI); ctx.fillText('VIN', M, y + 62); const vw = ctx.measureText('VIN').width;
        setFont(ctx, 300, 34, UI); ctx.fillText('DEX', M + vw, y + 62);
        setFont(ctx, 500, 28, UI); ctx.fillStyle = MUT; const dw = ctx.measureText(o.date).width; ctx.fillText(o.date, W - M - dw, y + 60);
      }
      return y + 62 + M - 10;
    };
    // measure, then draw
    const probe = document.createElement('canvas').getContext('2d'); probe.canvas.width = 0;
    const H = Math.ceil(draw(probe, false));
    const paint = withArt => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d'); ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
      draw(ctx, withArt); return cv;
    };
    const toBlob = (cv, type, q) => new Promise((ok, bad) => { try { cv.toBlob(b => b ? ok(b) : bad(new Error('blob')), type, q); } catch (e) { bad(e); } });
    let cv = paint(true), jpg;
    try { jpg = await toBlob(cv, 'image/jpeg', 0.9); }
    catch (e) { cv = paint(false); jpg = await toBlob(cv, 'image/jpeg', 0.9); }   // some browsers won't export a drawn SVG
    if (artURL) URL.revokeObjectURL(artURL);
    return { jpg, png: () => toBlob(cv, 'image/png'), width: W, height: H, marked: !!(mk.taste || mk.who || mk.notes.length), canvas: cv };
  }
  // A tasting sheet: several wines' sheets one under another, with a title on top and one footer.
  async function stack(rs, o) {
    const HEAD = 210, GAP = 28, FOOT = 140;
    const H = HEAD + rs.reduce((a, r) => a + r.canvas.height, 0) + GAP * (rs.length - 1) + FOOT;
    const k = Math.min(1, 15000 / H);   // phones won't make pictures much taller than this
    const cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const ctx = cv.getContext('2d'); ctx.scale(k, k);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK; setFont(ctx, 800, 96, UI, true); ctx.fillText(o.title, M, 128);
    setFont(ctx, 500, 32, UI); ctx.fillStyle = MUT; ctx.fillText(o.date + '  ·  ' + rs.length + (rs.length === 1 ? ' wine' : ' wines'), M, 178);
    let y = HEAD;
    rs.forEach((r, i) => {
      ctx.drawImage(r.canvas, 0, y); y += r.canvas.height;
      if (i < rs.length - 1) { ctx.fillStyle = INK; ctx.fillRect(0, y + GAP / 2 - 3, W, 6); y += GAP; }
    });
    y += 30; ctx.fillStyle = INK; ctx.fillRect(M, y, W - 2 * M, 4);
    setFont(ctx, 900, 34, UI); ctx.fillText('VIN', M, y + 62); const vw = ctx.measureText('VIN').width;
    setFont(ctx, 300, 34, UI); ctx.fillText('DEX', M + vw, y + 62);
    const toBlob = (c, type, q) => new Promise((ok, bad) => { try { c.toBlob(b => b ? ok(b) : bad(new Error('blob')), type, q); } catch (e) { bad(e); } });
    const jpg = await toBlob(cv, 'image/jpeg', 0.88);
    return { jpg, png: () => toBlob(cv, 'image/png'), marked: rs.some(r => r.marked), canvas: cv };
  }
  window.VXSheet = { render, stack };
})();
