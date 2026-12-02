/* State, UI panels and actions. */
(function () {
  const C = PX.config;
  const { esc } = PX.render;
  const { $, icon, toast, list, write, openModal } = PX.ui;
  const { money, quantity, totals, uploadField, tabButtons } = PX.dialogs;
  const partInfo = id => C.parts.find(p => p.id === id);
  const number = id => C.parts.findIndex(p => p.id === id) + 1;
  const clone = o => JSON.parse(JSON.stringify(o));
  /* ---------- design model ---------- */

  const newText = () => ({ value: '', font: C.fonts[0], size: 8, bold: false, italic: false, align: 'center', orientation: 'horizontal', rotate: 0, print: 'black', dx: 0, dy: 0 });

  const newMotif = key => ({ key, print: 'black', flipX: false, flipY: false, rotate: 0, dx: 0, dy: 0 });
  const MAX_MOTIFS = 10; // per part
  const MAX_ROWS = 200; // different texts per design
  const degrees = v => ((Math.round(v) % 360) + 360) % 360;

  function defaultDesign() {
    const parts = {};
    for (const p of C.parts) {
      parts[p.id] = { enabled: !p.optional, colour: p.colour, pattern: null, motifs: [], logo: null, text: newText() };
    }
    parts.disc.logo = { sample: 'intersilvi', src: null, size: 35, print: 'black', dx: 0, dy: 0 };
    parts.centre.text.value = 'BEST\nIN\nSHOW';
    parts.centre.text.bold = true;
    parts.centre.motifs = [newMotif('paw')];
    return { parts, quantity: 1, variants: { part: 'centre', rows: [] } };
  }

  /* Saved and shared designs are untrusted input: copy over only valid values. */
  function sanitize(raw) {
    const d = defaultDesign();
    if (!raw || typeof raw !== 'object' || !raw.parts) return d;
    const num = (v, min, max, fallback) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    const oneOf = (v, list, fallback) => list.includes(v) ? v : fallback;
    const own = (obj, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
    const colourList = [...C.colours, ...C.metallics].map(c => c[1]);
    const prints = Object.keys(C.printColours);
    const inks = prints.filter(k => k !== 'cmyk');
    const offset = o => ({ dx: num(o.dx, -400, 400, 0), dy: num(o.dy, -800, 800, 0) });
    const str = v => typeof v === 'string' ? v.slice(0, C.maxTextLength).split('\n').slice(0, C.maxTextLines).join('\n') : '';

    for (const p of C.parts) {
      const s = raw.parts[p.id], t = d.parts[p.id];
      if (!s) continue;
      t.enabled = p.optional ? !!s.enabled : true;
      t.colour = oneOf(s.colour, colourList, t.colour);
      t.pattern = s.pattern && own(PX.patterns, s.pattern.key) ? { key: s.pattern.key, print: oneOf(s.pattern.print, inks, 'black') } : null;
      // Designs saved before duplicates existed have a single `motif`.
      const motifs = Array.isArray(s.motifs) ? s.motifs : [s.motif];
      t.motifs = motifs.filter(m => m && own(PX.motifs, m.key)).slice(0, MAX_MOTIFS).map(m => ({
        key: m.key, print: oneOf(m.print, inks, 'black'), flipX: !!m.flipX, flipY: !!m.flipY, rotate: num(m.rotate, 0, 359, 0), ...offset(m)
      }));

      t.logo = null;
      const l = s.logo;
      if (l) {
        const src = typeof l.src === 'string' && /^data:image\/(png|jpeg|svg\+xml);base64,[a-z0-9+/=]+$/i.test(l.src) ? l.src : null;
        const sample = own(PX.sampleLogos, l.sample) ? l.sample : null;
        if (src || sample) {
          t.logo = { src, sample: src ? null : sample, description: src && typeof l.description === 'string' ? l.description.slice(0, 100) : '', size: num(l.size, 5, 50, 35), print: oneOf(l.print, p.fullColour && src ? prints : inks, 'black'), ...offset(l) };
        }
      }
      const x = s.text || {};
      t.text = {
        value: str(x.value), font: oneOf(x.font, C.fonts, C.fonts[0]), size: num(x.size, 3, 30, 8), bold: !!x.bold, italic: !!x.italic,
        align: oneOf(x.align, ['left', 'center', 'right'], 'center'), orientation: oneOf(x.orientation, ['horizontal', 'vertical'], 'horizontal'),
        rotate: num(x.rotate, -180, 180, 0), print: oneOf(x.print, inks, 'black'), ...offset(x)
      };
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
    const product = C.pricing.base + used.filter(p => p.optional).length * C.pricing.extraPart;
    const printing = used.filter(p => d.parts[p.id].logo?.print === 'cmyk').length * C.pricing.fullColourLogo;
    return { n, unit: product + printing, ...totals(product * n, printing * n) };
  }
  /* Print colours that appear on the rosette. */
  function usedPrints(d) {
    const used = new Set();
    for (const p of C.parts) {
      const { enabled, pattern, motifs, logo, text } = d.parts[p.id];
      if (!enabled) continue;
      for (const item of [pattern, logo, ...motifs, text.value.trim() ? text : null]) if (item) used.add(item.print);
    }
    return Object.keys(C.printColours).filter(k => used.has(k));
  }
  /* Cart dialog choices: only known values are kept. */
  const cartChoices = raw => Object.fromEntries(C.cartOptions.map(o => [o.id, o.values.includes(raw?.[o.id]) ? raw[o.id] : o.values[0]]));

  /* ---------- state ---------- */

  function loadInitial() {
    return sanitize(PX.ui.decodeLink() || PX.ui.read('px.current', null));
  }

  let design = loadInitial();
  let selected = 'centre', tab = 'colour', zoom = 100, showAll = false;
  let colourGroup = 'plain', colourSearch = '';
  let motifIndex = 0; // which of the part's motifs the Motif tab edits
  let choices = cartChoices(null);
  const motifSections = { print: true, rotate: false };
  let history = [JSON.stringify(design)], future = [];

  const current = () => design.parts[selected];
  const currentMotif = () => current().motifs[Math.min(motifIndex, current().motifs.length - 1)];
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

  function travel(from, to) {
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

  /* ---------- rendering ---------- */

  function renderPreview() {
    $('preview').innerHTML = PX.render.svg(design, { uid: 'main', selected, motif: tab === 'motif' ? currentMotif() : null });
    $('preview').style.height = `${zoom}%`;
    $('zoomLabel').textContent = `${zoom}%`;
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
    `<button class="swatch ${on ? 'on' : ''}" data-action="${action}" data-value="${value}"><i style="background:${background}"></i><span>${name}</span></button>`;

  const gradient = stops => `linear-gradient(110deg, ${stops.join(',')})`;

  const inkFill = v => v.stops ? gradient(v.stops) : 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)';

  function printSwatches(target, value, allowCmyk) {
    return `${target === 'motif' ? '' : '<h3>Print colour</h3>'}<div class="swatches">` + Object.entries(C.printColours)
      .filter(([k]) => k !== 'cmyk' || allowCmyk)
      .map(([k, v]) => swatch('print', `${target}:${k}`, v.name, inkFill(v), value === k)).join('') + '</div>';
  }

  const iconButton = (action, value, label, inner, on) =>
    `<button class="icon ${on ? 'on' : ''}" data-action="${action}" data-value="${value}" title="${label}" aria-label="${label}">
      <svg viewBox="0 0 100 100">${inner}</svg></button>`;

  const noneButton = (action, label, on) =>
    `<button class="icon ${on ? 'on' : ''}" data-action="${action}" data-value="" title="${label}" aria-label="${label}">${icon('block')}</button>`;

  function colourSwatches() {
    const source = colourGroup === 'plain' ? C.colours : C.metallics;
    const q = colourSearch.toLowerCase();
    const found = source.filter(c => c[0].toLowerCase().includes(q));
    return found.map(([name, hex]) => swatch('colour', hex, name,
      colourGroup === 'plain' ? hex : gradient([hex, '#fff6', hex]) + ',' + hex, current().colour === hex)).join('')
      || '<p class="hint">No colour matches your search.</p>';
  }

  const tabBodies = {
    colour: () => `
      <div class="notice">${icon('error')}<div><b>Please select your ribbon colour.</b> Colours may look different on screen. Order colour samples to see them in real life.</div></div>
      <div class="segmented">
        <button class="${colourGroup === 'plain' ? 'on' : ''}" data-action="colourGroup" data-value="plain">Plain colours</button>
        <button class="${colourGroup === 'metal' ? 'on' : ''}" data-action="colourGroup" data-value="metal">Metallic band</button>
      </div>
      <input type="search" id="colourSearch" placeholder="Search colour…" value="${esc(colourSearch)}">
      <div class="swatches" id="colourList">${colourSwatches()}</div>`,

    motif: () => {
      const m = currentMotif();
      const tool = (action, value, label, name, on = false, disabled = '') =>
        `<button type="button" class="icon-btn outline ${on ? 'on' : ''}" data-action="${action}" data-value="${value}" title="${label}" aria-label="${label}" ${action === 'motifFlip' ? `aria-pressed="${!!on}"` : ''} ${disabled}>${icon(name)}</button>`;
      const section = (key, title, body) => `<details class="section" data-section="${key}" ${motifSections[key] ? 'open' : ''}>
        <summary>${title} ${icon('expand_more')}</summary><div>${body}</div></details>`;
      return `<h3>Motif</h3><div class="icons">
        ${noneButton('motif', 'No motif', !m)}
        ${Object.entries(PX.motifs).map(([k, v]) => iconButton('motif', k, v[0], v[1], m?.key === k)).join('')}</div>
        ${!m ? '' : `${current().motifs.length > 1 ? '<p class="hint">Click a motif in the preview to choose which one to edit.</p>' : ''}
        <h3>Flip</h3><div class="row">
          ${tool('motifFlip', 'flipX', 'Flip horizontally', 'flip', m.flipX)}
          <span class="quarter">${tool('motifFlip', 'flipY', 'Flip vertically', 'flip', m.flipY)}</span></div>
        <h3>Tools</h3><div class="row">
          ${tool('motifDuplicate', '', 'Duplicate', 'content_copy')}
          ${tool('motifDelete', '', 'Delete', 'delete')}
          ${tool('motifCrop', '', 'Crop is not available for motifs', 'crop', false, 'disabled')}</div>
        ${section('print', 'Printing colour', printSwatches('motif', m.print))}
        ${section('rotate', 'Rotation', `<div class="stepper">
          <button type="button" data-action="motifRotate" data-value="-5" aria-label="Decrease rotation by 5 degrees">${icon('remove')}</button>
          <input type="number" id="motifRotate" aria-label="Rotation in degrees" value="${m.rotate}">
          <button type="button" data-action="motifRotate" data-value="5" aria-label="Increase rotation by 5 degrees">${icon('add')}</button></div>`)}`}`;
    },

    pattern: () => {
      const d = current();
      return `<h3>Repeating pattern</h3><div class="icons">
        ${noneButton('pattern', 'No pattern', !d.pattern)}
        ${Object.entries(PX.patterns).map(([k, v]) => iconButton('pattern', k, v[0], v[1], d.pattern?.key === k)).join('')}</div>
        ${d.pattern ? printSwatches('pattern', d.pattern.print) : ''}`;
    },

    text: () => {
      const t = current().text, ring = partInfo(selected).type === 'ring';
      return `<label class="field">Text (up to ${C.maxTextLines} lines)
          <textarea id="textValue" rows="3" maxlength="${C.maxTextLength}">${esc(t.value)}</textarea>
          <small id="textCount">${t.value.length} / ${C.maxTextLength}</small></label>
        <div class="callout"><b>Want different texts?</b> Order several rosettes with the same design.
          <button class="wide blue" data-action="variants">${icon('library_add')} Same design, different texts ${icon('arrow_forward')}</button></div>
        <label class="field">Font<select data-text="font">${C.fonts.map(f => `<option ${f === t.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <div class="row">
          <button class="toggle ${t.bold ? 'on' : ''}" data-action="bold" title="Bold" aria-label="Bold">${icon('format_bold')}</button>
          <button class="toggle ${t.italic ? 'on' : ''}" data-action="italic" title="Italic" aria-label="Italic">${icon('format_italic')}</button>
          ${ring ? '' : ['left', 'center', 'right'].map(a => `<button class="toggle ${t.align === a ? 'on' : ''}" data-action="align" data-value="${a}" title="Align ${a}" aria-label="Align ${a}">${icon('format_align_' + a)}</button>`).join('')}
        </div>
        <label class="field">Text size: <output>${t.size}</output> mm<input type="range" data-text="size" min="3" max="30" value="${t.size}"></label>
        <label class="field">Rotate: <output>${t.rotate}</output>°<input type="range" data-text="rotate" min="-180" max="180" step="5" value="${t.rotate}"></label>
        ${ring ? '<p class="hint">Text on rings follows the curve on one line.</p>' : `<div class="segmented">
          <button class="${t.orientation === 'horizontal' ? 'on' : ''}" data-action="orientation" data-value="horizontal">${icon('text_rotation_none')} Across ribbon</button>
          <button class="${t.orientation === 'vertical' ? 'on' : ''}" data-action="orientation" data-value="vertical">${icon('text_rotate_vertical')} Along ribbon</button></div>`}
        <p class="warn" id="fitWarning"></p>
        ${printSwatches('text', t.print)}`;
    },

    logo: () => {
      const p = partInfo(selected), l = current().logo;
      return `${uploadField('Single-colour printing needs a transparent background.')}
        <div class="icons">${noneButton('logo', 'No logo', !l)}
          ${Object.entries(PX.sampleLogos).map(([k, v]) => iconButton('logo', k, k, v, l?.sample === k)).join('')}
          ${l?.src ? `<button class="icon on" title="Your upload"><img src="${esc(l.src)}" alt="${esc(l.description || 'Your uploaded logo')}"></button>` : ''}</div>
        ${l ? `<label class="field">Logo size: <output>${l.size}</output> mm<input type="range" id="logoSize" min="5" max="50" value="${l.size}"></label>
          ${printSwatches('logo', l.print, p.fullColour && !!l.src)}` : ''}
        <div class="notice ${p.fullColour ? 'ok' : 'amber'}">${icon(p.fullColour ? 'check_circle' : 'warning')}<div>${p.fullColour
          ? 'This part allows full colour (CMYK) for uploaded logos.'
          : 'This part does not allow full colour (CMYK) logos.'}</div></div>`;
    }
  };

  function updateFitWarning() {
    const el = $('fitWarning'), p = partInfo(selected), t = current().text;
    if (!el) return;
    const width = p.type === 'ring' ? p.arcRadius * Math.PI * 0.9
      : p.type === 'disc' ? 140 : t.orientation === 'vertical' ? p.box.h * 0.8 : p.box.w;
    const value = p.type === 'ring' ? t.value.replace(/\n+/g, ' ') : t.value;
    el.textContent = value.trim() && PX.render.fitText({ ...t, value }, width).shrunk
      ? 'Text was made smaller to fit this part.' : '';
  }

  function renderEditor() {
    const p = partInfo(selected), d = current();
    $('editorTitle').textContent = `2. Edit part ${number(selected)} – ${p.name}`;
    const remove = p.optional
      ? `<button class="wide" id="removePart" data-action="removePart" ${d.enabled ? '' : 'hidden'}>${icon('delete')} Remove this part</button>` : '';
    $('tabs').innerHTML = tabButtons([['colour', 'Colour', 'palette'], ['pattern', 'Pattern', 'texture'], ['motif', 'Motif', 'star'], ['text', 'Text', 'text_fields'], ['logo', 'Logo', 'image']], tab);
    $('tabBody').innerHTML = remove + tabBodies[tab]();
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
    $('cartCount').textContent = list('px.cart').length;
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

  function showCart() {
    const items = list('px.cart');
    let sum = 0;
    const rows = items.map((it, i) => {
      const d = sanitize(it.design);
      const p = prices(d), chosen = cartChoices(it.options);
      sum += p.total;
      const lines = C.cartOptions.filter(o => chosen[o.id] !== o.values[0]).map(o => `${o.name}: ${chosen[o.id]}`).join(' · ');
      return `<div class="item">${thumb(d, 'ct' + i)}<div><b>${C.model.name}</b><br>${p.n} × ${money(p.unit)} excl. tax${lines ? `<br><small>${lines}</small>` : ''}</div>
        <button data-action="openCart" data-value="${i}">${icon('edit')} Edit copy</button>
        <button data-action="removeCart" data-value="${i}">${icon('delete')} Remove</button></div>`;
    }).join('');
    openModal('Cart', items.length
      ? `${rows}<p class="total">Total price, incl. tax: ${money(sum)}</p><p class="hint">Checkout is not part of this prototype.</p>`
      : '<p>Your cart is empty.</p>');
  }

  function showAddToCart() {
    PX.dialogs.addToCart({
      options: C.cartOptions, choices, price: prices(design),
      colours: usedPrints(design).map(k => ({ name: C.printColours[k].name, background: inkFill(C.printColours[k]) })),
      onConfirm: chosen => {
        const items = list('px.cart');
        items.push({ design: clone(design), options: cartChoices(chosen) });
        if (write('px.cart', items)) { choices = cartChoices(null); renderSummary(); toast('Added to cart'); }
      }
    });
  }

  function showVariants() {
    const v = design.variants, text = current().text.value, part = selected;
    const own = v.part === part && v.rows.length;
    PX.dialogs.showTexts({
      hint: `Texts for part ${number(part)}, ${partInfo(part).name}.${v.rows.length && !own ? ` This replaces the list for ${partInfo(v.part).name}.` : ''}`,
      rows: own ? v.rows : [{ text, qty: design.quantity }], locked: !!text.trim(),
      maxLines: C.maxTextLines, maxLength: C.maxTextLength, maxRows: MAX_ROWS, filename: 'rosette-texts.csv',
      onSubmit: (rows, single) => {
        const d = design.parts[part];
        if (single.text.trim()) { d.enabled = true; d.text.value = single.text; }
        if (!rows.length) design.quantity = single.qty;
        design.variants = { part, rows };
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

  const offsets = { dx: 0, dy: 0 };
  const actions = {
    part: v => { selected = v; motifIndex = 0; changed(); },
    toggleParts: () => { showAll = !showAll; renderParts(); },
    removePart: () => {
      current().enabled = false;
      if (design.variants.part === selected) design.variants.rows = [];
      changed();
    },
    tab: v => { tab = v; renderEditor(); renderPreview(); },
    colourGroup: v => { colourGroup = v; renderEditor(); },
    colour: v => { edited().colour = v; changed(); },
    motif: v => {
      const d = edited(), m = currentMotif();
      if (!v) d.motifs = [];
      else if (m) m.key = v;
      else d.motifs = [newMotif(v)];
      changed();
    },
    motifFlip: v => { edited(); currentMotif()[v] = !currentMotif()[v]; changed(); },
    motifDuplicate: () => {
      const d = edited(), m = currentMotif();
      if (d.motifs.length >= MAX_MOTIFS) return toast(`A part can have up to ${MAX_MOTIFS} motifs`);
      // Place the copy beside the original: below it on long ribbons, to the right elsewhere.
      const ribbon = partInfo(selected).type === 'ribbon';
      d.motifs.push({ ...m, dx: m.dx + (ribbon ? 0 : 50), dy: m.dy + (ribbon ? 90 : 0) });
      motifIndex = d.motifs.length - 1;
      changed();
    },
    motifDelete: () => {
      const d = edited();
      d.motifs.splice(d.motifs.indexOf(currentMotif()), 1);
      motifIndex = Math.max(0, d.motifs.length - 1);
      changed();
    },
    motifRotate: v => { edited(); currentMotif().rotate = degrees(currentMotif().rotate + Number(v)); changed(); },
    pattern: v => { edited().pattern = v ? { key: v, print: current().pattern?.print || 'black' } : null; changed(); },
    logo: v => {
      const old = current().logo;
      const print = old && old.print !== 'cmyk' ? old.print : 'black';
      edited().logo = v ? { sample: v, src: null, size: old?.size || 35, print, ...offsets } : null;
      changed();
    },
    print: v => { const [target, key] = v.split(':'); const d = edited(); (target === 'motif' ? currentMotif() : d[target]).print = key; changed(); },
    bold: () => { edited().text.bold = !current().text.bold; changed(); },
    italic: () => { edited().text.italic = !current().text.italic; changed(); },
    align: v => { edited().text.align = v; changed(); },
    orientation: v => { edited().text.orientation = v; changed(); },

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
    openDesign: v => { design = sanitize(list('px.designs')[v]?.design); $('modal').close(); changed(); },
    deleteDesign: v => { const items = list('px.designs'); items.splice(Number(v), 1); write('px.designs', items); showDesigns(); },
    addToCart: showAddToCart,
    cart: showCart,
    openCart: v => { const it = list('px.cart')[v]; design = sanitize(it?.design); choices = cartChoices(it?.options); $('modal').close(); changed(); },
    removeCart: v => { const items = list('px.cart'); items.splice(Number(v), 1); write('px.cart', items); showCart(); renderSummary(); },
    variants: showVariants,
    closeModal: () => $('modal').close()
  };

  /* ---------- events ---------- */

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (el && !el.disabled) actions[el.dataset.action]?.(el.dataset.value);
  });

  // Live updates while typing or sliding; the panel is not rebuilt, so focus is kept.
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.closest('dialog')) return;
    if (el.id === 'colourSearch') { colourSearch = el.value; $('colourList').innerHTML = colourSwatches(); return; }
    if (el.id === 'textValue') {
      const lines = el.value.split('\n');
      if (lines.length > C.maxTextLines) el.value = lines.slice(0, C.maxTextLines).join('\n');
      edited().text.value = el.value;
      if (design.variants.part === selected && design.variants.rows.length) design.variants.rows[0].text = el.value;
      $('textCount').textContent = `${el.value.length} / ${C.maxTextLength}`;
    } else if (el.dataset.text) {
      edited().text[el.dataset.text] = el.type === 'range' ? Number(el.value) : el.value;
    } else if (el.id === 'motifRotate') {
      edited();
      currentMotif().rotate = degrees(Number(el.value) || 0);
    } else if (el.id === 'logoSize') {
      edited().logo.size = Number(el.value);
    } else return;
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = el.value;
    if ($('removePart')?.hidden) { $('removePart').hidden = false; renderParts(); renderSummary(); }
    renderPreview();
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
    if (el.id === 'logoFile') { uploadLogo(el.files[0]); el.value = ''; return; }
    commit();
  });

  function uploadLogo(file) {
    const part = partInfo(selected);
    PX.dialogs.uploadImage(file, {
      fullColour: part.fullColour, reason: `Not available for ${part.name}: this part does not allow full colour.`,
      onPlace: image => {
        const d = design.parts[part.id];
        d.enabled = true;
        d.logo = { sample: null, ...image, size: d.logo?.size || 35, print: part.fullColour ? 'cmyk' : 'black', ...offsets };
        changed();
      }
    });
  }

  /* Click a part to select it; drag text, logo or motif to move it. */
  let drag = null;
  $('preview').addEventListener('pointerdown', e => {
    const partEl = e.target.closest('[data-part]');
    if (!partEl) return;
    const id = partEl.dataset.part;
    const item = e.target.closest('.movable');
    if (id !== selected) motifIndex = 0;
    selected = id;
    if (item) {
      tab = { text: 'text', logo: 'logo', motif: 'motif' }[item.dataset.kind];
      if (item.dataset.kind === 'motif') motifIndex = Number(item.dataset.index);
      const data = item.dataset.kind === 'motif' ? design.parts[id].motifs[motifIndex] : design.parts[id][item.dataset.kind];
      const scale = item.parentNode.getScreenCTM();
      drag = { data, kind: item.dataset.kind, index: item.dataset.index, id, x: e.clientX, y: e.clientY, dx: data.dx, dy: data.dy, scale: scale.a };
      $('preview').setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    renderParts(); renderEditor(); renderPreview();
  });
  $('preview').addEventListener('pointermove', e => {
    if (!drag) return;
    drag.data.dx = Math.round(drag.dx + (e.clientX - drag.x) / drag.scale);
    drag.data.dy = Math.round(drag.dy + (e.clientY - drag.y) / drag.scale);
    $('preview').querySelector(`.movable[data-part="${drag.id}"][data-kind="${drag.kind}"]${drag.index ? `[data-index="${drag.index}"]` : ''}`)
      ?.setAttribute('transform', `translate(${drag.data.dx} ${drag.data.dy})`);
  });
  const endDrag = () => { if (drag) { drag = null; renderPreview(); commit(); } };
  $('preview').addEventListener('pointerup', endDrag);
  $('preview').addEventListener('pointercancel', endDrag);

  // Remembers which option groups are open; toggle events do not bubble.
  document.addEventListener('toggle', e => {
    const key = e.target.dataset?.section;
    if (key) motifSections[key] = e.target.open;
  }, true);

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
})();
