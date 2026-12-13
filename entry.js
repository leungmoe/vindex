// Reads a typed entry line ("Donna Paolina Fiano di Avellino 2023") into its parts:
// producer, wine name, grapes, vintage, plus colour and sparkling when the words say so.
// Producers are recognised from your own catalog (full name, or a distinctive surname like "Foillard"),
// from a separator ("Producer - Wine", "Wine by Producer"), or from a producer word ("Domaine", "Bodegas"…).
// Anything it can't place stays in the wine name: nothing is guessed.
(function (root) {
  const fold = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const norm = x => fold(x).replace(/[^a-z0-9]+/g, ' ').trim();

  // Common grapes, with the colour they usually make. Bare "Pinot" is left out on purpose (ambiguous).
  const GRAPES = ('Red:Gamay,Pinot Noir,Pinot Nero,Spätburgunder,Syrah,Shiraz,Grenache,Garnacha,Cannonau,Mourvèdre,Monastrell,Carignan,Cariñena,Cinsault,Cabernet Franc,' +
    'Cabernet Sauvignon,Merlot,Malbec,Côt,Tempranillo,Sangiovese,Nebbiolo,Barbera,Dolcetto,Freisa,Grignolino,Pelaverga,Ruché,Aglianico,Nerello Mascalese,Nerello Cappuccio,' +
    'Frappato,Nero d\'Avola,Perricone,Primitivo,Zinfandel,Negroamaro,Montepulciano,Lagrein,Schiava,Teroldego,Corvina,Rondinella,Refosco,Schioppettino,Pignolo,Lambrusco,' +
    'Sagrantino,Ciliegiolo,Piedirosso,Pallagrello Nero,Casavecchia,Gaglioppo,Mencía,Bobal,Graciano,Mazuelo,Trousseau,Poulsard,Ploussard,Pineau d\'Aunis,Grolleau,Mondeuse,' +
    'Persan,Négrette,Fer Servadou,Tannat,Petit Verdot,Carménère,País,Mission,Cinsaut,Pinotage,Zweigelt,Blaufränkisch,Lemberger,St. Laurent,Kadarka,Kekfrankos,Xinomavro,' +
    'Agiorgitiko,Mavrud,Plavac Mali,Saperavi,Touriga Nacional,Baga,Castelão,Alicante Bouschet,Counoise,Vaccarèse,Terret Noir,Braucol,Prieto Picudo,Listán Negro,Juan García,' +
    'Rufete,Sumoll,Moristel,Valdiguié,Lambrusco di Sorbara,Croatina,Vespolina,Uva Rara,Nerello,Magliocco,Susumaniello,Tintilia,Bonarda,Nero di Troia|' +
    'White:Chardonnay,Sauvignon Blanc,Chenin Blanc,Riesling,Grüner Veltliner,Pinot Gris,Pinot Grigio,Pinot Blanc,Pinot Bianco,Gewürztraminer,Traminer,Muscat,Moscato,Muskateller,' +
    'Sémillon,Viognier,Marsanne,Roussanne,Grenache Blanc,Garnacha Blanca,Picpoul,Clairette,Bourboulenc,Rolle,Vermentino,Melon de Bourgogne,Melon,Aligoté,Savagnin,Jacquère,' +
    'Altesse,Chasselas,Romorantin,Menu Pineau,Arbois,Sylvaner,Silvaner,Auxerrois,Muscadelle,Albariño,Alvarinho,Godello,Treixadura,Loureiro,Verdejo,Viura,Macabeo,Xarel·lo,' +
    'Xarello,Parellada,Malvasia,Malvasía,Palomino,Pedro Ximénez,Hondarrabi Zuri,Listán Blanco,Fiano,Greco,Falanghina,Coda di Volpe,Pallagrello Bianco,Asprinio,Trebbiano,' +
    'Garganega,Verdicchio,Pecorino,Passerina,Cortese,Arneis,Timorasso,Nascetta,Erbaluce,Favorita,Friulano,Ribolla Gialla,Malvasia Istriana,Vitovska,Glera,Catarratto,Grillo,' +
    'Inzolia,Ansonica,Carricante,Zibibbo,Grechetto,Albana,Pigato,Bombino,Verdeca,Nuragus,Nosiola,Kerner,Müller-Thurgau,Furmint,Hárslevelű,Welschriesling,Rotgipfler,Zierfandler,' +
    'Neuburger,Assyrtiko,Malagousia,Savatiano,Moschofilero,Robola,Rkatsiteli,Mtsvane,Kisi,Encruzado,Arinto,Fernão Pires,Rabigato,Gouveio,Sercial,Verdelho,Bual,Torrontés,' +
    'Moscatel,Petit Manseng,Gros Manseng,Colombard,Ugni Blanc,Mauzac,Len de l\'El,Tocai,Vidal,Seyval Blanc|' +
    'Pink:Pinot Meunier,Meunier,Grenache Gris,Pinot Grigio Ramato,Grauburgunder,Roter Veltliner')
    .split('|').reduce((all, grp) => { const [col, list] = grp.split(':'); list.split(',').forEach(g => { all.push({ name: g.trim(), color: col === 'Red' ? 'Red' : col === 'White' ? 'White' : '' }); }); return all; }, []);

  const PREFIX = ['domaine', 'domaines', 'chateau', 'clos', 'bodegas', 'bodega', 'cantina', 'cantine', 'azienda agricola', 'az agr', 'tenuta', 'fattoria', 'podere',
    'weingut', 'quinta', 'celler', 'cellers', 'maison', 'vignoble', 'vignobles', 'cascina', 'agricola', 'mas', 'les vignerons', 'cave', 'caves', 'herdade', 'adega', 'vina', 'vinas'];
  const PARTICLE = /^(de|du|des|la|le|les|l|d|di|del|della|dei|delle|da|dal|van|von|y|i|el|lo|sant|saint|st|ste|san|santa)$/;
  const cap = s => s.replace(/(^|[\s\-'’(])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());

  function tokenize(s) { const out = []; s.replace(/\S+/g, (m) => { out.push({ raw: m, n: norm(m) }); }); return out.filter(t => t.n); }
  const join = (tk, a, b) => tk.slice(a, b).map(t => t.n).join(' ');
  const text = (tk, a, b) => tk.slice(a, b).map(t => t.raw).join(' ').replace(/^[\s,–—\-\/|]+|[\s,–—\-\/|]+$/g, '');

  // known: [{ name }] producers already in the catalog; extraGrapes: grape names already in the catalog
  function parse(raw, known, extraGrapes) {
    raw = String(raw || '').replace(/\s+/g, ' ').trim();
    const out = { producer: '', title: '', grapes: [], vintage: '', color: '', sparkling: false, how: '' };
    if (!raw) return out;
    const years = raw.match(/\b(19|20)\d\d\b/g) || [];
    out.vintage = years.length ? Array.from(new Set(years)).join(', ') : /\bNV\b/.test(raw) ? 'NV' : '';
    let rest = raw.replace(/\b(19|20)\d\d\b/g, ' ').replace(/\bNV\b/g, ' ').replace(/\s+/g, ' ').replace(/[\s,–—\-]+$/, '').trim();

    // producers from the catalog: full names, names without "Domaine" etc., and a unique surname
    const names = new Map(), last = new Map();
    (known || []).forEach(p => {
      const full = String(p || '').trim(); if (!full) return;
      const n = norm(full); names.set(n, full);
      const bare = n.replace(new RegExp('^(' + PREFIX.join('|') + ')( (de|du|des|la|le|les|l|d|di|del|della))* '), '');
      if (bare !== n && bare.split(' ').length >= 1 && bare.length >= 4) names.set(bare, full);
      const parts = n.split(' '); if (parts.length >= 2) { const s = parts[parts.length - 1]; if (s.length >= 5) last.set(s, last.has(s) && last.get(s) !== full ? null : full); }
    });
    last.forEach((full, s) => { if (full && !names.has(s)) names.set(s, full); });
    const knownOf = s => names.get(norm(s));

    // 1. an explicit split: "Wine by Producer", "Producer - Wine", "Producer / Wine", "Producer: Wine"
    let m = rest.match(/^(.+?)\s+by\s+(.+)$/i);
    if (m) { out.producer = knownOf(m[2]) || m[2]; rest = m[1]; out.how = 'by'; }
    else if ((m = rest.match(/^(.+?)\s*(?:\s[-–—\/|]\s|:\s)\s*(.+)$/))) {
      if (knownOf(m[2]) && !knownOf(m[1])) { out.producer = knownOf(m[2]); rest = m[1]; } else { out.producer = knownOf(m[1]) || m[1]; rest = m[2]; }
      out.how = 'split';
    }
    let tk = tokenize(rest);
    // 2. a producer you already have, at the start or the end (longest match wins)
    if (!out.producer && tk.length > 1) {
      for (let b = tk.length - 1; b >= 1 && !out.producer; b--) { const f = names.get(join(tk, 0, b)); if (f) { out.producer = f; tk = tk.slice(b); out.how = 'known'; } }
      for (let a = 1; a < tk.length && !out.producer; a++) { const f = names.get(join(tk, a, tk.length)); if (f) { out.producer = f; tk = tk.slice(0, a); out.how = 'known'; } }
    }
    // 3. a producer word at the start: "Domaine de la Grand'Cour Fleurie" -> producer "Domaine de la Grand'Cour"
    if (!out.producer && tk.length > 2) {
      for (const p of PREFIX) {
        const pw = p.split(' ').length;
        if (join(tk, 0, pw) !== p) continue;
        let b = pw; while (b < tk.length - 1 && PARTICLE.test(tk[b].n)) b++;
        if (b < tk.length - 1) { b++; out.producer = names.get(join(tk, pw, b)) || text(tk, 0, b); tk = tk.slice(b); out.how = 'prefix'; }   // "Bodegas Aizpurua" -> your "Aizpurua"
        break;
      }
    }
    // 4. grapes in the name; one at the very end is taken out of the name ("Morgon Gamay" -> Morgon + Gamay)
    const extra = []; (extraGrapes || []).forEach(g => String(g).split(/\s*(?:[,&+\/]|\band\b)\s*/).forEach(x => { x = x.trim(); if (x.length > 2) extra.push({ name: x, color: '' }); }));
    const grapeList = GRAPES.concat(extra);
    const byNorm = new Map(); grapeList.forEach(g => { const n = norm(g.name); if (n && !byNorm.has(n)) byNorm.set(n, g); });
    const maxLen = 4, found = [];
    for (let a = 0; a < tk.length; a++) {
      for (let b = Math.min(tk.length, a + maxLen); b > a; b--) {
        const g = byNorm.get(join(tk, a, b));
        if (g) { found.push({ a, b, g }); a = b - 1; break; }
      }
    }
    found.forEach(f => { if (out.grapes.indexOf(f.g.name) < 0) out.grapes.push(f.g.name); });
    const tail = found[found.length - 1];
    if (tail && tail.b === tk.length && tail.a > 0) {
      // only when everything after the name is grapes: "Morgon Gamay", "Cuvée X Grenache Syrah"
      let a = tail.a; for (let i = found.length - 2; i >= 0 && found[i].b === a; i--) a = found[i].a;
      if (a > 0) tk = tk.slice(0, a);
    }
    out.title = text(tk, 0, tk.length);
    if (!out.title && out.producer && out.how !== 'known') { out.title = out.producer; out.producer = ''; }

    // colour and sparkling from the words, else from the grapes when they agree
    const low = fold(raw);
    out.color = /field[- ]blend|gemischter satz|co-?planted/.test(low) ? 'Field blend' : /ros[eé]|rosato|rosado|\bclairet\b/.test(low) ? 'Rosé' : /\borange\b|amber|skin contact|ramato/.test(low) ? 'Orange'
      : /\bblanc\b|bianco|\bwhite\b|blanco|\bweiss/.test(low) && !/sauvignon blanc|chenin blanc|pinot blanc|grenache blanc|cabernet blanc|blanc de noirs/.test(low) ? 'White'
      : /\brouge\b|rosso|\bred\b|tinto/.test(low) ? 'Red' : '';
    if (!out.color) { const cols = Array.from(new Set(found.map(f => f.g.color).filter(Boolean))); if (cols.length === 1) out.color = cols[0]; }
    out.sparkling = /p[eé]t-?nat|petillant|frizzante|\bbrut\b|\bcava\b|champagne|cr[eé]mant|sparkling|spumante|\bsekt\b|col fondo|ancestral/.test(low);
    if (raw === raw.toLowerCase()) { out.title = cap(out.title); if (out.how !== 'known') out.producer = cap(out.producer); }
    return out;
  }
  const api = { parse };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VXEntry = api;
})(typeof window !== 'undefined' ? window : globalThis);
