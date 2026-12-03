// Frame a newly added label photo for its wall tile: where to crop in (centred on the label),
// and which colour the name band under it takes. Mirrors tools/photo_frame.py.
(function () {
  const WIN = 3 / (4 * 0.7); // the photo fills the top 70% of a 3:4 tile

  function pixels(src, sx, sy, sw, sh, max) {
    const k = Math.min(1, max / Math.max(sw, sh));
    const W = Math.max(8, Math.round(sw * k)), H = Math.max(8, Math.round(sh * k));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
    const d = c.getContext('2d').getImageData(0, 0, W, H).data;
    const a = new Float32Array(W * H * 3);
    for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { a[j] = d[i] / 255; a[j + 1] = d[i + 1] / 255; a[j + 2] = d[i + 2] / 255; }
    return { a, W, H };
  }
  function blur(m, W, H, r) {
    r = Math.max(1, Math.round(r));
    const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? out : m;
      for (let y = 0; y < H; y++) { let s = 0, n = 0; for (let x = -r; x < W + r; x++) { if (x + r < W) { s += src[y * W + x + r]; n++; } if (x - r - 1 >= 0) { s -= src[y * W + x - r - 1]; n--; } if (x >= 0 && x < W) tmp[y * W + x] = s / n; } }
      for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let y = -r; y < H + r; y++) { if (y + r < H) { s += tmp[(y + r) * W + x]; n++; } if (y - r - 1 >= 0) { s -= tmp[(y - r - 1) * W + x]; n--; } if (y >= 0 && y < H) out[y * W + x] = s / n; } }
    }
    return out;
  }
  function interest(p) {
    const { a, W, H } = p, N = W * H;
    const b = Math.max(2, Math.round(Math.min(W, H) * 0.03)), border = [[], [], []];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < b || y < b || x >= W - b || y >= H - b) for (let c = 0; c < 3; c++) border[c].push(a[(y * W + x) * 3 + c]);
    const bg = border.map(v => v.sort((m, n) => m - n)[v.length >> 1]);
    const g = new Float32Array(N), diff = new Float32Array(N), sat = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = a[i * 3], gg = a[i * 3 + 1], bb = a[i * 3 + 2];
      g[i] = (r + gg + bb) / 3;
      diff[i] = Math.min(1, 3 * Math.hypot(r - bg[0], gg - bg[1], bb - bg[2]));
      const mx = Math.max(r, gg, bb), mn = Math.min(r, gg, bb); sat[i] = mx ? (mx - mn) / mx : 0;
    }
    const e = new Float32Array(N);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; let s = 8 * g[i];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) s -= g[i + dy * W + dx];
      e[i] = Math.min(1, Math.abs(s));
    }
    const eb = blur(e, W, H, W / 60), mb = blur(diff, W, H, W / 40), w = new Float32Array(N);
    let max = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, cx = (x - W / 2) / (0.38 * W), cy = (y - H / 2) / (0.42 * H);
      w[i] = eb[i] * (0.25 + mb[i]) * (0.35 + sat[i]) * (0.2 + Math.exp(-(cx * cx + cy * cy)));
      if (w[i] > max) max = w[i];
    }
    for (let i = 0; i < N; i++) w[i] /= max || 1;
    return w;
  }
  function crop(p) {
    const { W, H } = p, w = interest(p);
    const cut = Array.from(w).sort((m, n) => m - n)[Math.floor(w.length * 0.8)];
    let t = 0, sx = 0, sy = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = w[y * W + x] > cut ? w[y * W + x] : 0; t += v; sx += v * x; sy += v * y; }
    if (!t) return null;
    const cx = sx / t, cy = sy / t; let vx = 0, vy = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = w[y * W + x] > cut ? w[y * W + x] : 0; vx += v * (x - cx) ** 2; vy += v * (y - cy) ** 2; }
    let bw = 3.25 * Math.sqrt(vx / t), bh = 3.25 * Math.sqrt(vy / t);
    if (bw / bh > WIN) bh = bw / WIN; else bw = bh * WIN;
    const s = Math.min(1, W / bw, H / bh); bw *= s; bh *= s;
    const x0 = Math.min(Math.max(cx - bw / 2, 0), W - bw), y0 = Math.min(Math.max(cy - bh / 2, 0), H - bh);
    return [x0 / W, y0 / H, bw / W, bh / H];
  }
  const lin = v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const glum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; // perceived lightness, for picking the band colour
  const satOf = c => { const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };
  const contrast = (p, q) => { const a = lum(p) + 0.05, b = lum(q) + 0.05; return a > b ? a / b : b / a; };
  const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  function band(p) {
    const { a } = p, w = interest(p), N = w.length;
    const C = [];
    // seed centres from the most label-like pixels, spread through the ranking
    const idx = Array.from(w.keys()).sort((m, n) => w[n] - w[m]);
    for (let k = 0; k < 6; k++) { const i = idx[Math.floor((k / 6) * Math.min(N, Math.max(60, N * 0.3)))]; C.push([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]); }
    const lab = new Uint8Array(N);
    for (let it = 0; it < 20; it++) {
      const acc = C.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < N; i++) {
        let best = 0, bd = 9;
        for (let k = 0; k < C.length; k++) { const d = (a[i * 3] - C[k][0]) ** 2 + (a[i * 3 + 1] - C[k][1]) ** 2 + (a[i * 3 + 2] - C[k][2]) ** 2; if (d < bd) { bd = d; best = k; } }
        lab[i] = best; const ww = w[i] + 1e-4; acc[best][0] += a[i * 3] * ww; acc[best][1] += a[i * 3 + 1] * ww; acc[best][2] += a[i * 3 + 2] * ww; acc[best][3] += ww;
      }
      acc.forEach((s, k) => { if (s[3]) C[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    }
    const share = C.map(() => 0); let tot = 0;
    for (let i = 0; i < N; i++) { share[lab[i]] += w[i] + 1e-4; tot += w[i] + 1e-4; }
    let best = 0, bs = -1;
    C.forEach((c, k) => { const L = glum(c), sc = Math.sqrt(share[k] / tot) * (0.12 + satOf(c)) * (L > 0.08 && L < 0.93 ? 1 : 0.35); if (sc > bs) { bs = sc; best = k; } });
    const bg = C[best], dark = [0.09, 0.094, 0.102], light = [0.984, 0.984, 0.973];
    return hex(bg) + ' ' + hex(contrast(dark, bg) >= contrast(light, bg) ? dark : light);
  }
  // Band colour for a chosen part of the photo (box = [x, y, w, h], 0..1), used when you adjust the framing by hand.
  window.frameBand = function (img, box) {
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    return band(pixels(img, box[0] * W, box[1] * H, box[2] * W, box[3] * H, 200));
  };
  // Returns { crop: "x y w h", band: "#bg #ink" } for an image or bitmap.
  window.frameLabel = function (img) {
    const W = img.width, H = img.height;
    const box = crop(pixels(img, 0, 0, W, H, 400));
    if (!box) return { crop: '', band: '' };
    const sub = pixels(img, box[0] * W, box[1] * H, box[2] * W, box[3] * H, 200);
    return { crop: box.map(v => v.toFixed(4)).join(' '), band: band(sub) };
  };
})();
