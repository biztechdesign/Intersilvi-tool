/* State, UI panels and actions. */
(function () {
  const C = PX.config;
  const { esc, isGlitter, motifMm } = PX.render;
  const { $, icon, toast, list, write, showCartCount, openModal } = PX.ui;
  const { money, quantity, totals, uploadField, tabButtons } = PX.dialogs;
  const partInfo = id => C.parts.find(p => p.id === id);
  const number = id => C.parts.findIndex(p => p.id === id) + 1;
  const clone = o => JSON.parse(JSON.stringify(o));
  const isDisc = id => id === 'disc';

  /* ---------- design model ---------- */

  // Each part prints in one ink. Ribbons and rings: a metallic or black. The centre disc: a metallic or CMYK.
  const INKS = ['gold', 'silver', 'black', 'bronze'];
  const METALS = ['gold', 'silver', 'bronze'];
  const MAX_MOTIFS = 10, MAX_TEXTS = 5; // per part
  const MAX_ROWS = 200; // different texts per design
  const MOTIF_MM = [5, 60];
  const degrees = v => ((Math.round(v) % 360) + 360) % 360;

  /* stacked: upright letters below each other. New text on a ribbon is stacked, as in the live designer. */
  const ORIENTATIONS = ['stacked', 'horizontal'];
  const turned = new WeakSet(); // texts from older designs that ran sideways and are now stacked
  const newText = (id, value = '') => ({ value, font: C.fonts[0], size: 8, bold: false, italic: false, align: 'center',
    orientation: partInfo(id).type === 'ribbon' ? 'stacked' : 'horizontal', rotate: 0, dx: 0, dy: 0 });
  const newMotif = (key, id) => ({ key, size: motifMm(partInfo(id)), flipX: false, flipY: false, rotate: 0, dx: 0, dy: 0 });
  const newLogo = (image, size = 35) => ({ sample: null, src: null, description: '', account: '', size, original: false, rotate: 0, flipX: false, flipY: false, dx: 0, dy: 0, ...image });

  function defaultDesign() {
    const parts = {};
    for (const p of C.parts) {
      parts[p.id] = { enabled: !p.optional, colour: p.colour, pattern: null, motifs: [], texts: [], logo: null, ink: isDisc(p.id) ? 'gold' : 'black', cmyk: '#141414' };
    }
    parts.disc.logo = newLogo({ sample: 'intersilvi' });
    parts.centre.texts = [{ ...newText('centre', 'BEST IN SHOW'), bold: true }];
    parts.centre.motifs = [newMotif('paw', 'centre')];
    PX.render.arrange(partInfo('centre'), parts.centre);
    parts.centre.motifs[0].dy = 400; // near the end of the ribbon, so the text has room to grow
    // layout 2: every item has its own place. Older designs are converted in sanitize.
    return { layout: 2, parts, quantity: 1, variants: { part: 'centre', rows: [] } };
  }

  const hasPrint = d => !!(d.logo || d.pattern || d.motifs.length || d.texts.some(t => t.value.trim()));

  /* Saved and shared designs are untrusted input: copy over only valid values. */
  function sanitize(raw) {
    const d = defaultDesign();
    if (!raw || typeof raw !== 'object' || !raw.parts) return d;
    const num = (v, min, max, fallback) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    const oneOf = (v, list, fallback) => list.includes(v) ? v : fallback;
    const own = (obj, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
    const hex = (v, fallback) => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;
    const ribbonColours = [...C.colours, ...C.glitters].map(c => c[1]);
    const discColours = C.discColours.map(c => c[1]);
    const offset = o => ({ dx: num(o.dx, -400, 400, 0), dy: num(o.dy, -800, 800, 0) });
    const str = v => typeof v === 'string' ? v.slice(0, C.maxTextLength).split('\n').slice(0, C.maxTextLines).join('\n') : '';

    for (const p of C.parts) {
      const s = raw.parts[p.id], t = d.parts[p.id];
      if (!s) continue;
      const disc = isDisc(p.id);
      t.enabled = p.optional ? !!s.enabled : true;
      t.colour = oneOf(s.colour, disc ? discColours : ribbonColours, t.colour);
      // Designs saved before one ink per part have a print colour on each item; the first one is kept.
      const motifs = Array.isArray(s.motifs) ? s.motifs : [s.motif];
      const old = [s.logo, s.text, ...motifs, s.pattern].map(x => x?.print).filter(Boolean);
      if (disc) {
        t.ink = oneOf(s.ink, [...METALS, 'cmyk'], old[0] === 'cmyk' || old[0] === 'black' ? 'cmyk' : oneOf(old[0], METALS, 'gold'));
        t.cmyk = hex(s.cmyk, '#141414');
      } else {
        t.ink = oneOf(s.ink, INKS, oneOf(old.find(k => k !== 'cmyk'), INKS, 'black'));
      }
      t.pattern = !disc && s.pattern && own(PX.patterns, s.pattern.key) ? { key: s.pattern.key } : null;
      t.motifs = motifs.filter(m => m && own(PX.motifs, m.key)).slice(0, MAX_MOTIFS).map(m => ({
        key: m.key, size: num(m.size, ...MOTIF_MM, motifMm(p)), flipX: !!m.flipX, flipY: !!m.flipY, rotate: num(m.rotate, 0, 359, 0), ...offset(m)
      }));

      t.logo = null;
      const l = s.logo;
      if (l) {
        const src = typeof l.src === 'string' && /^data:image\/(png|jpeg|svg\+xml);base64,[a-z0-9+/=]+$/i.test(l.src) ? l.src : null;
        const sample = own(PX.sampleLogos, l.sample) ? l.sample : null;
        if (src || sample) {
          t.logo = { src, sample: src ? null : sample, description: src && typeof l.description === 'string' ? l.description.slice(0, 100) : '',
            account: src && C.uploadAccounts.includes(l.account) ? l.account : '', size: num(l.size, 5, 50, 35),
            original: !!src && (l.original === true || l.print === 'cmyk'), rotate: num(l.rotate, 0, 359, 0), flipX: !!l.flipX, flipY: !!l.flipY, ...offset(l) };
        }
      }
      // Designs saved before several texts existed have a single `text`.
      const texts = Array.isArray(s.texts) ? s.texts : s.text && typeof s.text.value === 'string' && s.text.value.trim() ? [s.text] : [];
      t.texts = texts.filter(x => x && typeof x === 'object').slice(0, MAX_TEXTS).map(x => {
        const text = {
          value: str(x.value), font: oneOf(x.font, C.fonts, C.fonts[0]), size: num(x.size, 3, 30, 8), bold: !!x.bold, italic: !!x.italic,
          align: oneOf(x.align, ['left', 'center', 'right'], 'center'),
          orientation: oneOf(x.orientation, ORIENTATIONS, x.orientation === 'vertical' ? 'stacked' : newText(p.id).orientation),
          rotate: num(x.rotate, -180, 180, 0), ...offset(x)
        };
        if (text.orientation === 'stacked' && x.orientation !== 'stacked') turned.add(text);
        return text;
      });
      // Glitter cannot be printed on.
      if (isGlitter(t.colour)) Object.assign(t, { pattern: null, motifs: [], texts: [], logo: null });
      if (raw.layout !== 2) PX.render.arrange(p, t);
    }
    d.quantity = Math.round(num(raw.quantity, 1, 999, 1));
    const v = raw.variants || {};
    // Designs saved before quantities existed have `texts` only.
    const rows = Array.isArray(v.rows) ? v.rows : Array.isArray(v.texts) ? v.texts.map(text => ({ text, qty: 1 })) : [];
    d.variants = {
      part: C.parts.some(p => p.id === v.part) ? v.part : 'centre',
      rows: rows.filter(Boolean).slice(0, MAX_ROWS).map(x => ({ text: str(x.text), qty: quantity(x.qty) }))
    };
    return d;
  }

  const pieces = d => d.variants.rows.reduce((sum, x) => sum + x.qty, 0) || d.quantity;
  /* All amounts for a design. Product and printing exclude tax. */
  function prices(d) {
    const used = C.parts.filter(p => d.parts[p.id].enabled);
    const n = pieces(d);
    const product = C.pricing.base + used.filter(p => p.optional).length * C.pricing.extraPart +
      used.filter(p => isGlitter(d.parts[p.id].colour)).length * C.pricing.glitterRibbon;
    const disc = d.parts.disc;
    const printing = disc.ink === 'cmyk' && hasPrint(disc) ? C.pricing.fullColourLogo : 0;
    return { n, unit: product + printing, ...totals(product * n, printing * n) };
  }

  /* Text, motifs and logo on the centre disc are one print design with its own tool number.
     The same design always gets the same number. A placeholder until production numbers exist. */
  function toolNumber(d) {
    const disc = d.parts.disc;
    if (!hasPrint(disc)) return null;
    const logo = disc.logo && { ...disc.logo, src: disc.logo.src ? disc.logo.src.length + disc.logo.src.slice(-64) : null };
    const key = JSON.stringify([disc.ink, disc.ink === 'cmyk' ? disc.cmyk : '', disc.texts, disc.motifs, logo]);
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
    return 'TL-' + ((h >>> 0) & 0xffffff).toString(16).toUpperCase().padStart(6, '0');
  }

  /* ---------- state ---------- */

  let design = sanitize(PX.ui.decodeLink() || PX.ui.read('px.current', null));
  let selected = 'centre', tab = 'colour', zoom = 100, showAll = false;
  let colourGroup = 'plain', colourSearch = '';
  let motifIndex = 0, textIndex = 0; // which motif and text of the part are being edited
  let history = [JSON.stringify(design)], future = [];

  const current = () => design.parts[selected];
  const currentMotif = () => current().motifs[Math.min(motifIndex, current().motifs.length - 1)];
  const currentText = () => current().texts[Math.min(textIndex, current().texts.length - 1)];
  /* Editing an optional part adds it to the rosette. */
  const edited = () => { current().enabled = true; return current(); };

  /* Records an undo step and autosaves. */
  function commit() {
    const snap = JSON.stringify(design);
    if (snap !== history[history.length - 1]) {
      history.push(snap);
      if (history.length > 60) history.shift();
      future = [];
      write('px.current', design);
    }
    $('undoBtn').disabled = history.length < 2;
    $('redoBtn').disabled = !future.length;
  }

  function travel(from) {
    if (from === history) {
      if (history.length < 2) return;
      future.push(history.pop());
    } else {
      if (!future.length) return;
      history.push(future.pop());
    }
    design = JSON.parse(history[history.length - 1]);
    write('px.current', design);
    renderAll();
  }

  /* ---------- boundaries: everything stays on its own part ---------- */

  const hit = document.createElement('canvas').getContext('2d');
  const shapes = {};
  const NS = 'http://www.w3.org/2000/svg';

  function contains(p, x, y, margin = -6) {
    if (p.radius) return Math.hypot(x - PX.render.centre.x, y - PX.render.centre.y) <= p.radius + margin;
    shapes[p.id] = shapes[p.id] || new Path2D(p.shape);
    return hit.isPointInPath(shapes[p.id], x, y);
  }

  /* The part seen at a point: the last one drawn there, so parts on top hide the ones below.
     Items on a ribbon or band (id) stay a little clear of the round parts. */
  function partAt(x, y, id) {
    let top = null;
    const margin = partInfo(id).radius ? -6 : 8;
    for (const k of C.drawOrder) if (design.parts[k].enabled && contains(partInfo(k), x, y, margin)) top = k;
    return top;
  }

  /* How many sample points of a text, motif or logo fall outside its part. Text is sampled letter by letter. */
  function outside(el, id) {
    const root = $('preview').querySelector('svg')?.getScreenCTM();
    if (!root) return 0;
    const toRoot = root.inverse();
    let n = 0;
    const check = (node, points) => {
      const m = toRoot.multiply(node.getScreenCTM());
      for (const [x, y] of points) {
        const q = new DOMPoint(x, y).matrixTransform(m);
        if (partAt(q.x, q.y, id) !== id) n++;
      }
    };
    const texts = el.querySelectorAll('text');
    if (texts.length) {
      for (const t of texts) {
        for (let i = 0; i < t.getNumberOfChars(); i++) {
          let r;
          try { r = t.getExtentOfChar(i); } catch { continue; }
          if (!r.width) continue;
          const ix = r.width * 0.1, iy = r.height * 0.22;
          check(t, [[r.x + ix, r.y + iy], [r.x + r.width - ix, r.y + iy], [r.x + ix, r.y + r.height - iy], [r.x + r.width - ix, r.y + r.height - iy]]);
        }
      }
    } else {
      const b = el.getBBox(), xs = [b.x, b.x + b.width / 2, b.x + b.width], ys = [b.y, b.y + b.height / 2, b.y + b.height];
      check(el, xs.flatMap(x => ys.map(y => [x, y])));
    }
    return n;
  }

  const find = (id, kind, index) => $('preview').querySelector(
    `.movable[data-part="${id}"][data-kind="${kind}"]${kind === 'logo' ? '' : `[data-index="${index}"]`}`);
  const dataOf = (id, kind, index) => kind === 'logo' ? design.parts[id].logo : design.parts[id][kind + 's'][index];

  /* Bounding box of an element in preview coordinates. */
  function box(el) {
    const m = $('preview').querySelector('svg').getScreenCTM().inverse().multiply(el.getScreenCTM()), b = el.getBBox();
    const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    return { l: Math.min(...pts.map(p => p.x)), r: Math.max(...pts.map(p => p.x)), t: Math.min(...pts.map(p => p.y)), b: Math.max(...pts.map(p => p.y)) };
  }

  /* How many other items of the part this one covers. */
  function overlaps(el, id) {
    const a = box(el);
    return [...$('preview').querySelectorAll(`.movable[data-part="${id}"]`)].filter(o => o !== el).filter(o => {
      const b = box(o);
      return a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    }).length;
  }

  /* Moves an item that sticks out of its part to the nearest spot where it fits, if there is one.
     A new item (free) also looks for a spot where it does not cover other items. Long text may have to move further. */
  function settle(id, kind, index, free = false) {
    const el = find(id, kind, index), data = dataOf(id, kind, index);
    if (!el || !data) return;
    const cost = () => outside(el, id) * 100 + (free ? overlaps(el, id) : 0);
    let best = { n: cost(), dx: data.dx, dy: data.dy };
    search: for (let r = 8; best.n && r <= (free || kind === 'text' ? 320 : 160); r += 8) {
      for (let a = 0; a < 12; a++) {
        const dx = Math.round(data.dx + Math.cos(a / 6 * Math.PI) * r), dy = Math.round(data.dy + Math.sin(a / 6 * Math.PI) * r);
        el.setAttribute('transform', `translate(${dx} ${dy})`);
        const n = cost();
        if (n < best.n) { best = { n, dx, dy }; if (!n) break search; }
      }
    }
    data.dx = best.dx; data.dy = best.dy;
  }

  /* Stacked text is longer than the sideways text of older designs: moves it back on its part, clear of other items. */
  function settleTurned() {
    let any = false;
    for (const p of C.parts) design.parts[p.id].texts.forEach((t, i) => {
      if (!turned.has(t)) return;
      settle(p.id, 'text', i, true);
      any = true;
    });
    return any;
  }

  /* The item being edited in the open tab. */
  function active() {
    const d = current();
    if (!d.enabled) return null;
    if (tab === 'text' && currentText()) return ['text', Math.min(textIndex, d.texts.length - 1)];
    if (tab === 'motif' && currentMotif()) return ['motif', Math.min(motifIndex, d.motifs.length - 1)];
    if (tab === 'logo' && d.logo) return ['logo'];
    return null;
  }

  /* A new item found no free spot (e.g. text next to the logo on the centre disc): the part's items are
     placed below each other again, smaller if needed. Parts with several texts or motifs are left as they are. */
  function makeRoom([kind, index]) {
    const p = partInfo(selected), d = current();
    if (p.type === 'ring' || d.texts.length > 1 || d.motifs.length > 1 || !overlaps(find(selected, kind, index), selected)) return;
    const items = [d.logo, ...d.texts, ...d.motifs].filter(Boolean);
    for (const item of items) item.dx = item.dy = 0;
    PX.render.arrange(p, d);
    renderPreview();
    settle(selected, kind, index, true);
  }

  /* Re-renders after an item changed size or place, keeping it on its part, and records an undo step.
     free: the item is new, so it also moves off other items. */
  function placed(free = false) {
    renderAll();
    const a = active();
    if (a) {
      settle(selected, a[0], a[1], free);
      if (free) { renderPreview(); makeRoom(a); }
      renderPreview();
    }
    commit();
  }

  /* ---------- rendering ---------- */

  /* Frame around the edited item, with a corner handle to resize it and a top handle to rotate it.
     Sizes are in screen pixels, so the handles look the same at every zoom. The white line under
     the dashed one keeps the frame visible on dark parts. */
  function drawFrame() {
    const a = active(), el = a && find(selected, ...a);
    if (!el) return;
    const b = el.getBBox(), px = 1 / el.getScreenCTM().a, pad = 5 * px;
    const x0 = b.x - pad, y0 = b.y - pad, x1 = b.x + b.width + pad, y1 = b.y + b.height + pad, cx = (x0 + x1) / 2, stem = 24 * px;
    const line = 'vector-effect="non-scaling-stroke" pointer-events="none"';
    const knob = (kind, x, y, title) => `<circle class="handle ${kind}" data-handle="${kind}" cx="${x}" cy="${y}" r="${8 * px}" fill="#fff" stroke="#1E3A78" stroke-width="2" vector-effect="non-scaling-stroke"><title>${title}</title></circle>`;
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'frame');
    g.setAttribute('transform', el.getAttribute('transform'));
    g.innerHTML = `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="#fff" stroke-width="3.5" ${line}/>` +
      `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="#1E3A78" stroke-width="1.5" stroke-dasharray="6 4" ${line}/>` +
      `<line x1="${cx}" y1="${y0}" x2="${cx}" y2="${y0 - stem}" stroke="#fff" stroke-width="3.5" ${line}/><line x1="${cx}" y1="${y0}" x2="${cx}" y2="${y0 - stem}" stroke="#1E3A78" stroke-width="1.5" ${line}/>` +
      knob('rotate', cx, y0 - stem, 'Drag to rotate') + knob('resize', x1, y1, 'Drag to resize');
    el.after(g);
  }

  function renderPreview() {
    $('preview').innerHTML = PX.render.svg(design, { uid: 'main', selected });
    $('preview').style.height = `${zoom}%`;
    $('zoomLabel').textContent = `${zoom}%`;
    drawFrame();
  }

  function renderParts() {
    const visible = showAll ? C.parts : C.parts.slice(0, 9);
    $('parts').innerHTML = visible.map(p => {
      const d = design.parts[p.id];
      return `<button class="part-card ${p.id === selected ? 'on' : ''} ${d.enabled ? '' : 'off'}" data-action="part" data-value="${p.id}">
        ${PX.render.partThumb(p, d.colour)}<b>${number(p.id)}</b><span>${p.name}</span></button>`;
    }).join('');
    $('toggleParts').innerHTML = showAll ? `Show fewer parts ${icon('expand_less')}` : `Show all parts (${C.parts.length}) ${icon('expand_more')}`;
  }

  const swatch = (action, value, name, background, on) =>
    `<button class="swatch ${on ? 'on' : ''}" data-action="${action}" data-value="${value}" aria-pressed="${on}"><i style="background:${background}"></i><span>${name}</span></button>`;

  const gradient = stops => `linear-gradient(110deg, ${stops.join(',')})`;
  const inkSwatch = v => gradient(v.stops);
  const RAINBOW = 'linear-gradient(110deg,#e53935,#fb8c00,#fdd835,#43a047,#1e88e5,#8e24aa)';

  const iconButton = (action, value, label, inner, on) =>
    `<button class="icon ${on ? 'on' : ''}" data-action="${action}" data-value="${value}" title="${label}" aria-label="${label}">
      <svg viewBox="0 0 100 100">${inner}</svg></button>`;

  const noneButton = (action, label, on) =>
    `<button class="icon ${on ? 'on' : ''}" data-action="${action}" data-value="" title="${label}" aria-label="${label}">${icon('block')}</button>`;

  function colourSwatches() {
    const source = isDisc(selected) ? C.discColours : colourGroup === 'plain' ? C.colours : C.glitters;
    const q = colourSearch.toLowerCase();
    const found = source.filter(c => c[0].toLowerCase().includes(q));
    return found.map(([name, hex]) => swatch('colour', hex, name,
      hex === C.rainbow ? RAINBOW : isGlitter(hex) ? gradient([hex, '#fff6', hex]) + ',' + hex : hex, current().colour === hex)).join('')
      || '<p class="hint">No colour matches your search.</p>';
  }

  /* The one ink for everything printed on the part. */
  function inkPicker() {
    const d = current();
    if (!isDisc(selected)) {
      return `<h3>Print colour</h3><p class="hint">One colour for everything printed on this part: texts, motifs, logo and pattern.</p>
        <div class="swatches">${INKS.map(k => swatch('ink', k, C.printColours[k].name, inkSwatch(C.printColours[k]), d.ink === k)).join('')}</div>`;
    }
    const cmyk = d.ink === 'cmyk';
    return `<h3>Centre print</h3><div class="segmented">
        <button class="${cmyk ? '' : 'on'}" data-action="discMode" data-value="metallic" aria-pressed="${!cmyk}">Metallic</button>
        <button class="${cmyk ? 'on' : ''}" data-action="discMode" data-value="cmyk" aria-pressed="${cmyk}">CMYK</button></div>
      <p class="hint">Metallic and CMYK cannot be combined: everything on the centre prints the same way.</p>
      ${cmyk ? `<div class="swatches">${C.cmykColours.map(([name, hex]) => swatch('cmyk', hex, name, hex, d.cmyk === hex)).join('')}</div>
        <label class="field inline-colour">Other colour<input type="color" id="cmykColour" value="${d.cmyk}"></label>`
        : `<div class="swatches">${METALS.map(k => swatch('ink', k, C.printColours[k].name, inkSwatch(C.printColours[k]), d.ink === k)).join('')}</div>`}`;
  }

  function toolNote() {
    const n = isDisc(selected) && toolNumber(design);
    return n ? `<div class="notice info">${icon('info')}<div>Text, motifs and logo on the centre are combined into one print design.<br><b>Tool Number (Logo): ${n}</b></div></div>` : '';
  }

  const glitterNotice = () => `<div class="notice amber">${icon('warning')}<div><b>Glitter cannot be printed on.</b> Choose a plain colour in the Colour tab to add text, motifs, a logo or a pattern to this part.</div></div>`;

  /* Rotation in degrees with − and + buttons; kind is motif or logo. */
  const rotation = (kind, value) => `<label class="field" for="${kind}Rotate">Rotation</label><div class="stepper">
      <button type="button" data-action="${kind}Rotate" data-value="-5" aria-label="Decrease rotation by 5 degrees">${icon('remove')}</button>
      <input type="number" id="${kind}Rotate" aria-label="Rotation in degrees" value="${value}">
      <button type="button" data-action="${kind}Rotate" data-value="5" aria-label="Increase rotation by 5 degrees">${icon('add')}</button></div>`;

  const tool = (action, value, label, name, on = false) =>
    `<button type="button" class="icon-btn outline ${on ? 'on' : ''}" data-action="${action}" data-value="${value}" title="${label}" aria-label="${label}" ${/Flip$/.test(action) ? `aria-pressed="${!!on}"` : ''}>${icon(name)}</button>`;

  /* Buttons to choose which text or motif of the part to edit. */
  const picker = (action, items, index, name) => items.length > 1 ? `<div class="row">${items.map((x, i) =>
    `<button class="toggle ${i === index ? 'on' : ''}" data-action="${action}" data-value="${i}" aria-pressed="${i === index}">${name(x, i)}</button>`).join('')}</div>` : '';

  const variantsCallout = () => `<div class="callout"><b>Want different texts?</b> Order several rosettes with the same design. Each text replaces Text 1.
    <button class="wide blue" data-action="variants">${icon('library_add')} Same design, different texts ${icon('arrow_forward')}</button></div>`;

  const tabBodies = {
    colour: () => isDisc(selected) ? `
      <div class="notice">${icon('error')}<div><b>Please select the centre colour.</b> Colours may look different on screen.</div></div>
      <input type="search" id="colourSearch" placeholder="Search colour…" value="${esc(colourSearch)}">
      <div class="swatches" id="colourList">${colourSwatches()}</div>` : `
      <div class="notice">${icon('error')}<div><b>Please select your ribbon colour.</b> Colours may look different on screen. Order colour samples to see them in real life.</div></div>
      <div class="segmented">
        <button class="${colourGroup === 'plain' ? 'on' : ''}" data-action="colourGroup" data-value="plain">Plain colours</button>
        <button class="${colourGroup === 'glitter' ? 'on' : ''}" data-action="colourGroup" data-value="glitter">Glitter ribbon</button>
      </div>
      ${colourGroup === 'glitter' ? `<p class="hint">Glitter cannot be printed on. Choosing glitter removes this part's text, motifs, logo and pattern. +${money(C.pricing.glitterRibbon)} per glitter part.</p>` : ''}
      <input type="search" id="colourSearch" placeholder="Search colour…" value="${esc(colourSearch)}">
      <div class="swatches" id="colourList">${colourSwatches()}</div>`,

    motif: () => {
      const d = current(), m = currentMotif();
      return `<h3>Add a motif</h3><p class="hint">Each click adds a motif to this part.</p><div class="icons">
        ${Object.entries(PX.motifs).map(([k, v]) => iconButton('addMotif', k, `Add ${v[0]}`, v[1])).join('')}</div>
        ${!m ? '' : `<h3 class="edit-title">Motif ${d.motifs.indexOf(m) + 1} of ${d.motifs.length} – ${PX.motifs[m.key][0]}</h3>
        ${picker('pickMotif', d.motifs, d.motifs.indexOf(m), (x, i) => `${i + 1}. ${PX.motifs[x.key][0]}`)}
        <label class="field">Motif size: <output>${m.size}</output> mm<input type="range" id="motifSize" min="${MOTIF_MM[0]}" max="${MOTIF_MM[1]}" value="${m.size}"></label>
        <div class="row">
          ${tool('motifFlip', 'flipX', 'Flip horizontally', 'flip', m.flipX)}
          <span class="quarter">${tool('motifFlip', 'flipY', 'Flip vertically', 'flip', m.flipY)}</span>
          ${tool('motifDuplicate', '', 'Duplicate', 'content_copy')}
          ${tool('motifDelete', '', 'Delete this motif', 'delete')}</div>
        ${rotation('motif', m.rotate)}
        ${inkPicker()}`}${toolNote()}`;
    },

    pattern: () => {
      const d = current();
      return `<h3>Repeating pattern</h3><div class="icons">
        ${noneButton('pattern', 'No pattern', !d.pattern)}
        ${Object.entries(PX.patterns).map(([k, v]) => iconButton('pattern', k, v[0], v[1], d.pattern?.key === k)).join('')}</div>
        ${d.pattern ? inkPicker() : ''}`;
    },

    text: () => {
      const d = current(), t = currentText(), ring = partInfo(selected).type === 'ring';
      const add = `<button class="wide blue" data-action="addText">${icon('add')} ${d.texts.length ? 'Add another text' : 'Add text'}</button>`;
      if (!t) return `${add}${variantsCallout()}${toolNote()}`;
      const i = d.texts.indexOf(t);
      return `${picker('pickText', d.texts, i, (x, n) => `Text ${n + 1}`)}${add}
        <h3 class="edit-title">Text ${i + 1}</h3>
        <label class="field">Text (up to ${C.maxTextLines} lines)
          <textarea id="textValue" rows="3" maxlength="${C.maxTextLength}">${esc(t.value)}</textarea>
          <small id="textCount">${t.value.length} / ${C.maxTextLength}</small></label>
        <label class="field">Font<select data-text="font">${C.fonts.map(f => `<option ${f === t.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <div class="row">
          <button class="toggle ${t.bold ? 'on' : ''}" data-action="bold" title="Bold" aria-label="Bold" aria-pressed="${t.bold}">${icon('format_bold')}</button>
          <button class="toggle ${t.italic ? 'on' : ''}" data-action="italic" title="Italic" aria-label="Italic" aria-pressed="${t.italic}">${icon('format_italic')}</button>
          ${ring ? '' : ['left', 'center', 'right'].map(a => {
            const side = t.orientation === 'stacked' ? { left: 'top', center: 'center', right: 'bottom' }[a] : a;
            return `<button class="toggle ${t.align === a ? 'on' : ''}" data-action="align" data-value="${a}" title="Align ${side}" aria-label="Align ${side}" aria-pressed="${t.align === a}">${icon((t.orientation === 'stacked' ? 'vertical_align_' : 'format_align_') + side)}</button>`;
          }).join('')}
          ${tool('deleteText', '', `Delete text ${i + 1}`, 'delete')}
        </div>
        <label class="field">Text size: <output>${t.size}</output> mm<input type="range" data-text="size" min="3" max="30" value="${t.size}"></label>
        <label class="field">Rotate: <output>${t.rotate}</output>°<input type="range" data-text="rotate" min="-180" max="180" step="5" value="${t.rotate}"></label>
        ${ring ? '<p class="hint">Text on rings follows the curve on one line.</p>' : `<div class="segmented">
          ${[['stacked', 'Stacked'], ['horizontal', 'Horizontal']].map(([k, name]) =>
            `<button class="${t.orientation === k ? 'on' : ''}" data-action="orientation" data-value="${k}" aria-pressed="${t.orientation === k}">${name}</button>`).join('')}</div>`}
        <p class="warn" id="fitWarning"></p>
        ${inkPicker()}${variantsCallout()}${toolNote()}`;
    },

    logo: () => {
      const d = current(), l = d.logo, disc = isDisc(selected);
      return `${uploadField(disc ? 'With CMYK the logo keeps its own colours.' : 'Ribbons print in one colour, so a transparent background works best.')}
        <div class="icons">${noneButton('logo', 'No logo', !l)}
          ${Object.entries(PX.sampleLogos).map(([k, v]) => iconButton('logo', k, k, v, l?.sample === k)).join('')}
          ${l?.src ? `<button class="icon on" title="Your upload"><img src="${esc(l.src)}" alt="${esc(l.description || 'Your uploaded logo')}"></button>` : ''}</div>
        ${l ? `<h3 class="edit-title">Logo</h3>
          <label class="field">Logo size: <output>${l.size}</output> mm<input type="range" id="logoSize" min="5" max="50" value="${l.size}"></label>
          <div class="row">
            ${tool('logoFlip', 'flipX', 'Flip horizontally', 'flip', l.flipX)}
            <span class="quarter">${tool('logoFlip', 'flipY', 'Flip vertically', 'flip', l.flipY)}</span>
            ${tool('logo', '', 'Delete the logo', 'delete')}</div>
          ${rotation('logo', l.rotate)}
          ${disc && d.ink === 'cmyk' && l.src ? `<div class="segmented">
            <button class="${l.original ? 'on' : ''}" data-action="logoOriginal" data-value="1" aria-pressed="${l.original}">Original colours</button>
            <button class="${l.original ? '' : 'on'}" data-action="logoOriginal" data-value="0" aria-pressed="${!l.original}">Print colour</button></div>` : ''}
          ${inkPicker()}` : ''}${toolNote()}`;
    }
  };

  function updateFitWarning() {
    const el = $('fitWarning'), p = partInfo(selected), t = currentText();
    if (!el || !t) return;
    const width = p.type === 'ring' ? p.arcRadius * Math.PI * 0.9
      : p.type === 'disc' ? 140 : p.box.w;
    const value = p.type === 'ring' ? t.value.replace(/\n+/g, ' ') : t.value;
    const fit = p.type !== 'ring' && t.orientation === 'stacked'
      ? PX.render.fitStackedOn(p, t) : PX.render.fitText({ ...t, value }, width);
    el.textContent = value.trim() && fit.shrunk
      ? 'Text was made smaller to fit this part.' : '';
  }

  function renderEditor() {
    const p = partInfo(selected), d = current();
    $('editorTitle').textContent = `2. Edit part ${number(selected)} – ${p.name}`;
    const remove = p.optional
      ? `<button class="wide" id="removePart" data-action="removePart" ${d.enabled ? '' : 'hidden'}>${icon('delete')} Remove this part</button>` : '';
    // No patterns on the centre disc.
    const tabs = [['colour', 'Colour', 'palette'], ['pattern', 'Pattern', 'texture'], ['motif', 'Motif', 'star'], ['text', 'Text', 'text_fields'], ['logo', 'Logo', 'image']]
      .filter(t => !(isDisc(selected) && t[0] === 'pattern'));
    $('tabs').innerHTML = tabButtons(tabs, tab);
    $('tabs').classList.toggle('four', tabs.length === 4);
    $('tabBody').innerHTML = remove + (tab !== 'colour' && isGlitter(d.colour) ? glitterNotice() : tabBodies[tab]());
    updateFitWarning();
  }

  function renderSummary() {
    const several = design.variants.rows.length > 0;
    $('qty').value = pieces(design);
    $('qty').disabled = several;
    $('qty').title = several ? 'Set by the list of different texts' : '';
    const p = prices(design);
    $('unitPrice').textContent = money(p.unit);
    PX.dialogs.renderPrices(p, p.n);
    showCartCount();
  }

  function renderAll() {
    renderParts(); renderEditor(); renderPreview(); renderSummary();
    $('undoBtn').disabled = history.length < 2;
    $('redoBtn').disabled = !future.length;
  }

  const changed = () => { renderAll(); commit(); };

  /* ---------- dialogs ---------- */

  const thumb = (d, uid) => `<div class="thumb">${PX.render.svg(d, { uid })}</div>`;

  function showDesigns() {
    const items = list('px.designs');
    openModal('My designs', items.length ? items.map((it, i) =>
      `<div class="item">${thumb(sanitize(it.design), 'sv' + i)}<div><b>${esc(it.name)}</b></div>
        <button data-action="openDesign" data-value="${i}">${icon('folder_open')} Open</button>
        <button data-action="deleteDesign" data-value="${i}">${icon('delete')} Delete</button></div>`).join('')
      : '<p>No saved designs yet. Use Save to keep one in this browser.</p>');
  }

  /* Add to cart shows a summary to check before the design goes in the cart, as in the trophy designer.
     The tool number goes with the design. */
  function addToCart() {
    const used = C.parts.filter(p => design.parts[p.id].enabled);
    const nameOf = (hex, source) => source.find(c => c[1] === hex)?.[0] || hex;
    const tool = toolNumber(design);
    // Each part's colour, then each print colour once.
    const inks = new Map();
    for (const p of used) {
      const d = design.parts[p.id];
      if (!hasPrint(d)) continue;
      if (d.ink === 'cmyk') inks.set('cmyk:' + d.cmyk, { name: `${C.printColours.cmyk.name}: ${nameOf(d.cmyk, C.cmykColours)}`, background: d.cmyk });
      else inks.set(d.ink, { name: `Print: ${C.printColours[d.ink].name}`, background: inkSwatch(C.printColours[d.ink]) });
    }
    PX.dialogs.addToCart({
      specs: [
        ['Size', C.model.size],
        ['Quantity', `${pieces(design)} pcs`],
        ['Parts', used.map(p => p.name).join(', ')],
        ...(tool ? [['Tool Number (Logo)', tool]] : [])
      ],
      colours: [
        ...used.map(p => {
          const hex = design.parts[p.id].colour;
          return { name: `${p.name}: ${nameOf(hex, isDisc(p.id) ? C.discColours : [...C.colours, ...C.glitters])}`,
            background: hex === C.rainbow ? RAINBOW : isGlitter(hex) ? gradient([hex, '#fff6', hex]) : hex };
        }),
        ...inks.values()
      ],
      price: prices(design),
      onConfirm: () => {
        const items = list('px.cart');
        items.push({ design: clone(design), toolNumber: tool });
        if (write('px.cart', items)) { showCartCount(); toast('Added to cart'); }
      }
    });
  }

  function showVariants() {
    const v = design.variants, part = selected, d = current();
    if (isGlitter(d.colour)) return toast('Glitter cannot be printed on. Choose a plain colour first.');
    const text = d.texts[0]?.value || '';
    const own = v.part === part && v.rows.length;
    PX.dialogs.showTexts({
      hint: `Texts for Text 1 on part ${number(part)}, ${partInfo(part).name}.${v.rows.length && !own ? ` This replaces the list for ${partInfo(v.part).name}.` : ''}`,
      rows: own ? v.rows : [{ text, qty: design.quantity }], locked: !!text.trim(),
      maxLines: C.maxTextLines, maxLength: C.maxTextLength, maxRows: MAX_ROWS, filename: 'rosette-texts.csv',
      onSubmit: (rows, single) => {
        const target = design.parts[part], before = find(part, 'text', 0), covered = before ? overlaps(before, part) : 0;
        if (single.text.trim()) {
          target.enabled = true;
          if (target.texts[0]) target.texts[0].value = single.text;
          else target.texts.push(newText(part, single.text));
        }
        if (!rows.length) design.quantity = single.qty;
        design.variants = { part, rows };
        renderAll();
        // A longer text stays on its part and moves off items it did not cover before.
        const el = find(part, 'text', 0);
        if (el) settle(part, 'text', 0, overlaps(el, part) > covered);
        changed();
        if (rows.length) toast(`${pieces(design)} rosettes with ${rows.length} different texts. The preview shows the first.`);
      }
    });
  }

  /* ---------- export ---------- */

  function download() {
    PX.ui.downloadPng(PX.render.svg(design, { uid: 'dl' }), 1200, 2480, 'printxpand-rosette.png');
  }

  function share() {
    const copy = clone(design);
    let dropped = false;
    for (const d of Object.values(copy.parts)) if (d.logo?.src) { d.logo = null; dropped = true; }
    PX.ui.shareDialog(PX.ui.encodeLink(copy), dropped);
  }

  /* ---------- actions ---------- */

  /* A new motif or text goes beside the others: along a ribbon, sideways elsewhere. */
  function besides(n, step) {
    const along = partInfo(selected).type === 'ribbon';
    const shift = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * step;
    return along ? { dx: 0, dy: shift } : { dx: shift, dy: 0 };
  }

  const actions = {
    part: v => {
      selected = v; motifIndex = 0; textIndex = 0;
      if (isDisc(v) && tab === 'pattern') tab = 'colour';
      if (isDisc(v)) colourGroup = 'plain';
      changed();
    },
    toggleParts: () => { showAll = !showAll; renderParts(); },
    removePart: () => {
      current().enabled = false;
      if (design.variants.part === selected) design.variants.rows = [];
      changed();
    },
    tab: v => { tab = v; renderEditor(); renderPreview(); },
    colourGroup: v => { colourGroup = v; renderEditor(); },
    colour: v => {
      const d = edited();
      // Glitter cannot be printed on: everything printed on the part is removed.
      if (isGlitter(v) && hasPrint(d)) {
        Object.assign(d, { texts: [], motifs: [], logo: null, pattern: null });
        if (design.variants.part === selected) design.variants.rows = [];
        toast('Glitter cannot be printed on, so the text, motifs, logo and pattern of this part were removed. Undo brings them back.');
      }
      d.colour = v;
      changed();
    },
    addMotif: v => {
      const d = edited();
      if (d.motifs.length >= MAX_MOTIFS) return toast(`A part can have up to ${MAX_MOTIFS} motifs`);
      const m = newMotif(v, selected);
      d.motifs.push({ ...m, ...besides(d.motifs.length, m.size * C.unitsPerMm + 12) });
      motifIndex = d.motifs.length - 1;
      placed(true);
    },
    pickMotif: v => { motifIndex = Number(v); renderEditor(); renderPreview(); },
    motifFlip: v => { edited(); currentMotif()[v] = !currentMotif()[v]; changed(); },
    motifDuplicate: () => {
      const d = edited(), m = currentMotif();
      if (d.motifs.length >= MAX_MOTIFS) return toast(`A part can have up to ${MAX_MOTIFS} motifs`);
      // Place the copy beside the original: below it on long ribbons, to the right elsewhere.
      const ribbon = partInfo(selected).type === 'ribbon', step = m.size * C.unitsPerMm + 12;
      d.motifs.push({ ...m, dx: m.dx + (ribbon ? 0 : step), dy: m.dy + (ribbon ? step : 0) });
      motifIndex = d.motifs.length - 1;
      placed(true);
    },
    motifDelete: () => {
      const d = edited();
      d.motifs.splice(d.motifs.indexOf(currentMotif()), 1);
      motifIndex = Math.max(0, d.motifs.length - 1);
      changed();
    },
    motifRotate: v => { edited(); currentMotif().rotate = degrees(currentMotif().rotate + Number(v)); placed(); },
    pattern: v => { edited().pattern = v ? { key: v } : null; changed(); },
    logo: v => {
      const d = edited(), old = d.logo;
      d.logo = v ? newLogo({ sample: v }, old?.size || 35) : null;
      placed(!old);
    },
    logoFlip: v => { const l = edited().logo; l[v] = !l[v]; placed(); },
    logoRotate: v => { const l = edited().logo; l.rotate = degrees(l.rotate + Number(v)); placed(); },
    logoOriginal: v => { edited().logo.original = v === '1'; changed(); },
    ink: v => { const d = edited(); d.ink = v; if (d.logo && v !== 'cmyk') d.logo.original = false; changed(); },
    discMode: v => {
      const d = edited();
      if (v === 'cmyk' && d.ink !== 'cmyk') d.ink = 'cmyk';
      if (v === 'metallic' && d.ink === 'cmyk') { d.ink = 'gold'; if (d.logo) d.logo.original = false; }
      changed();
    },
    cmyk: v => { edited().cmyk = v; changed(); },
    addText: () => {
      const d = edited();
      if (d.texts.length >= MAX_TEXTS) return toast(`A part can have up to ${MAX_TEXTS} texts`);
      const t = newText(selected, 'Your text');
      if (partInfo(selected).type === 'ring') t.rotate = (d.texts.length % 2 ? 1 : -1) * Math.ceil(d.texts.length / 2) * 50;
      d.texts.push(t);
      textIndex = d.texts.length - 1;
      placed(true);
      $('textValue').focus();
      $('textValue').select();
    },
    pickText: v => { textIndex = Number(v); renderEditor(); renderPreview(); },
    deleteText: () => {
      const d = edited();
      const i = d.texts.indexOf(currentText());
      d.texts.splice(i, 1);
      // The list of different texts replaces Text 1, so it goes when the part has no text left.
      if (!d.texts.length && design.variants.part === selected) design.variants.rows = [];
      textIndex = Math.max(0, d.texts.length - 1);
      changed();
    },
    bold: () => { edited(); currentText().bold = !currentText().bold; placed(); },
    italic: () => { edited(); currentText().italic = !currentText().italic; placed(); },
    align: v => { edited(); currentText().align = v; placed(); },
    orientation: v => { edited(); currentText().orientation = v; placed(); },

    undo: () => travel(history),
    redo: () => travel(future),
    zoomIn: () => { zoom = Math.min(250, zoom + 25); renderPreview(); },
    zoomOut: () => { zoom = Math.max(50, zoom - 25); renderPreview(); },
    view: () => openModal('Preview', `<div class="big">${PX.render.svg(design, { uid: 'view' })}</div>`),
    share,
    copyLink: PX.ui.copyLink,
    download,
    save: () => {
      const items = list('px.designs');
      items.unshift({ name: `${C.model.name} – ${new Date().toLocaleString()}`, design: clone(design) });
      if (write('px.designs', items.slice(0, 20))) toast('Design saved in this browser');
    },
    designs: showDesigns,
    openDesign: v => { design = sanitize(list('px.designs')[v]?.design); $('modal').close(); renderAll(); settleTurned(); changed(); },
    deleteDesign: v => { const items = list('px.designs'); items.splice(Number(v), 1); write('px.designs', items); showDesigns(); },
    addToCart,
    variants: showVariants,
    closeModal: () => $('modal').close()
  };

  /* ---------- events ---------- */

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (el && !el.disabled) actions[el.dataset.action]?.(el.dataset.value);
  });

  /* The text being typed or resized: where it was, and how many items it covered. */
  let editing = null;
  const startEditing = () => {
    const i = current().texts.indexOf(currentText()), el = find(selected, 'text', i), t = currentText();
    editing = editing || { dx: t.dx, dy: t.dy, covered: el ? overlaps(el, selected) : 0 };
  };

  // Live updates while typing or sliding; the panel is not rebuilt, so focus is kept.
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.closest('dialog')) return;
    if (el.id === 'colourSearch') { colourSearch = el.value; $('colourList').innerHTML = colourSwatches(); return; }
    if (el.id === 'textValue') {
      const lines = el.value.split('\n');
      if (lines.length > C.maxTextLines) el.value = lines.slice(0, C.maxTextLines).join('\n');
      edited();
      startEditing();
      currentText().value = el.value;
      if (design.variants.part === selected && design.variants.rows.length && textIndex === 0) design.variants.rows[0].text = el.value;
      $('textCount').textContent = `${el.value.length} / ${C.maxTextLength}`;
    } else if (el.dataset.text) {
      edited();
      startEditing();
      currentText()[el.dataset.text] = el.type === 'range' ? Number(el.value) : el.value;
      if (el.dataset.text === 'size') Object.assign(currentText(), { dx: editing.dx, dy: editing.dy });
    } else if (el.id === 'motifRotate') {
      edited();
      currentMotif().rotate = degrees(Number(el.value) || 0);
    } else if (el.id === 'motifSize') {
      edited();
      currentMotif().size = Number(el.value);
    } else if (el.id === 'logoRotate') {
      edited().logo.rotate = degrees(Number(el.value) || 0);
    } else if (el.id === 'logoSize') {
      edited().logo.size = Number(el.value);
    } else if (el.id === 'cmykColour') {
      edited().cmyk = el.value.toLowerCase();
    } else return;
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = el.value;
    if ($('removePart')?.hidden) { $('removePart').hidden = false; renderParts(); renderSummary(); }
    renderPreview();
    // Growing text moves only as far as needed to stay on its part, and back when it shrinks.
    if (el.dataset.text === 'size') {
      settle(selected, 'text', current().texts.indexOf(currentText()));
      renderPreview();
    }
    updateFitWarning();
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.closest('dialog')) return;
    if (el.id === 'qty') {
      design.quantity = Math.min(999, Math.max(1, Math.round(Number(el.value)) || 1));
      renderSummary();
    }
    if (el.id === 'motifRotate') el.value = currentMotif().rotate;
    if (el.id === 'logoRotate') el.value = current().logo.rotate;
    if (el.id === 'logoFile') { uploadLogo(el.files[0]); el.value = ''; return; }
    // A bigger or rotated item may stick out of its part: move it back on.
    if (['textValue', 'motifRotate', 'motifSize', 'logoSize', 'logoRotate'].includes(el.id) || el.dataset.text) {
      const a = active();
      if (a) {
        // Longer text also moves off items it did not cover before.
        const item = find(selected, ...a);
        settle(selected, ...a, el.id === 'textValue' && !!item && !!editing && overlaps(item, selected) > editing.covered);
        renderPreview();
      }
      editing = null;
      if (el.id === 'textValue' || el.id === 'motifSize') renderEditor();
    }
    if (el.id === 'cmykColour') renderEditor();
    commit();
  });

  function uploadLogo(file) {
    const id = selected, disc = isDisc(id);
    PX.dialogs.uploadImage(file, {
      oneColour: !disc || design.parts.disc.ink !== 'cmyk',
      onPlace: (image, inColour) => {
        const d = design.parts[id];
        d.enabled = true;
        d.logo = newLogo(image, d.logo?.size || 35);
        if (disc && inColour) {
          // CMYK and metallic cannot be combined on the centre, so all of it switches to CMYK.
          if (d.ink !== 'cmyk') { d.ink = 'cmyk'; toast('The centre now prints in CMYK. Metallic and CMYK cannot be combined.'); }
          d.logo.original = true;
        } else if (inColour) {
          toast(`Ribbons print in one colour, so the logo prints in ${C.printColours[d.ink].name.toLowerCase()}.`);
        }
        tab = 'logo';
        placed(true);
      }
    });
  }

  /* Size limits in millimetres and how rotation is kept, for each kind of item. */
  const LIMITS = { text: [3, 30], logo: [5, 50], motif: MOTIF_MM };
  const keepAngle = (kind, v) => kind === 'text' ? ((Math.round(v) + 540) % 360) - 180 : degrees(v);

  /* Click a part to select it. Drag text, logo or motif to move it within its part,
     its corner handle to resize it and its top handle to rotate it. */
  let drag = null;
  $('preview').addEventListener('pointerdown', e => {
    if (e.button) return;
    const handle = e.target.closest('[data-handle]'), a = active();
    if (handle && a) {
      const [kind, index] = a, el = find(selected, kind, index), data = dataOf(selected, kind, index), b = el.getBBox();
      // Text on a ring turns around the ring's centre; everything else around its own middle.
      const ringText = kind === 'text' && partInfo(selected).type === 'ring';
      const c = ringText ? new DOMPoint(PX.render.centre.x, PX.render.centre.y).matrixTransform(el.getScreenCTM())
        : new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(el.getScreenCTM());
      drag = { mode: handle.dataset.handle, id: selected, kind, index, data, c, size: data.size, rotate: data.rotate || 0,
        dx: data.dx, dy: data.dy,
        dist: Math.max(5, Math.hypot(e.clientX - c.x, e.clientY - c.y)), angle: Math.atan2(e.clientY - c.y, e.clientX - c.x), n: outside(el, selected) };
      $('preview').setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    const partEl = e.target.closest('[data-part]');
    if (!partEl) return;
    const id = partEl.dataset.part;
    const item = e.target.closest('.movable');
    if (id !== selected) { motifIndex = 0; textIndex = 0; }
    selected = id;
    if (item) {
      const kind = item.dataset.kind, index = Number(item.dataset.index);
      tab = kind;
      if (kind === 'motif') motifIndex = index;
      if (kind === 'text') textIndex = index;
      const scale = item.parentNode.getScreenCTM();
      drag = { id, kind, index, data: dataOf(id, kind, index), x: e.clientX, y: e.clientY, dx: 0, dy: 0, scale: scale.a };
      drag.dx = drag.data.dx; drag.dy = drag.data.dy;
      $('preview').setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    renderParts(); renderEditor(); renderPreview();
    if (drag) drag.n = outside(find(id, drag.kind, drag.index), id);
  });

  $('preview').addEventListener('pointermove', e => {
    if (!drag) return;
    if (drag.mode) return transform(e);
    const el = find(drag.id, drag.kind, drag.index);
    if (!el) return;
    const want = [Math.round(drag.dx + (e.clientX - drag.x) / drag.scale), Math.round(drag.dy + (e.clientY - drag.y) / drag.scale)];
    const was = [drag.data.dx, drag.data.dy];
    if (want[0] === was[0] && want[1] === was[1]) return;
    // Accept a move that keeps the item on its part, or brings a stray item back; else try one direction only.
    const tryAt = (dx, dy) => {
      el.setAttribute('transform', `translate(${dx} ${dy})`);
      const n = outside(el, drag.id);
      if (n && n > drag.n) return false;
      Object.assign(drag.data, { dx, dy });
      drag.n = n;
      return true;
    };
    if (!tryAt(...want) && !tryAt(want[0], was[1]) && !tryAt(was[0], want[1])) el.setAttribute('transform', `translate(${was[0]} ${was[1]})`);
    el.nextElementSibling?.classList.contains('frame') && el.nextElementSibling.setAttribute('transform', el.getAttribute('transform'));
    drag.moved = true;
  });

  /* Resize or rotate with a handle. A change that would push the item over the edge of its part is not made.
     Growing text first moves as far as needed to stay on its part. */
  function transform(e) {
    const { kind, data } = drag, key = drag.mode === 'resize' ? 'size' : 'rotate', was = data[key], at = { dx: data.dx, dy: data.dy };
    let value;
    if (key === 'size') {
      const [min, max] = LIMITS[kind];
      value = Math.round(Math.min(max, Math.max(min, drag.size * Math.hypot(e.clientX - drag.c.x, e.clientY - drag.c.y) / drag.dist)));
    } else {
      value = keepAngle(kind, drag.rotate + (Math.atan2(e.clientY - drag.c.y, e.clientX - drag.c.x) - drag.angle) * 180 / Math.PI);
    }
    if (value === was) return;
    data[key] = value;
    const slides = kind === 'text' && key === 'size' && partInfo(drag.id).type !== 'ring';
    if (slides) Object.assign(data, { dx: drag.dx, dy: drag.dy });
    renderPreview();
    if (slides && outside(find(drag.id, kind, drag.index), drag.id)) { settle(drag.id, kind, drag.index); renderPreview(); }
    const n = outside(find(drag.id, kind, drag.index), drag.id);
    if (n && n > drag.n) { data[key] = was; Object.assign(data, at); renderPreview(); return; }
    drag.n = n;
    drag.moved = true;
  }

  const endDrag = () => {
    if (!drag) return;
    const { moved, mode } = drag;
    drag = null;
    if (!moved) return;
    renderPreview();
    if (mode) renderEditor(); // the size and rotation fields show the new values
    commit();
  };
  $('preview').addEventListener('pointerup', endDrag);
  $('preview').addEventListener('pointercancel', endDrag);

  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(e.target.tagName) || $('modal').open) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); actions.undo(); }
    else if (key === 'y' || key === 'z') { e.preventDefault(); actions.redo(); }
  });

  $('clientName').textContent = C.client;
  $('modelName').textContent = C.model.name;
  $('modelSize').textContent = C.model.size;
  renderAll();
  if (settleTurned()) {
    history = [JSON.stringify(design)];
    write('px.current', design);
    renderAll();
  }
})();
