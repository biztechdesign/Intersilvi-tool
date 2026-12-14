/* Trophy designer: product data, drawing, editor and actions. */
(function () {
  const { $, icon, toast, list, write, openModal } = PX.ui;
  const { money, quantity, totals, uploadField, tabButtons } = PX.dialogs;
  const { esc } = PX.render;
  const C = PX.config;
  const clone = o => JSON.parse(JSON.stringify(o));

  /* ---------- product data (prices are sample values) ---------- */

  const T = {
    name: 'Classic Cup',
    sizes: [{ cm: 25, price: 24.9 }, { cm: 30, price: 29.9 }, { cm: 35, price: 34.9 }, { cm: 40, price: 39.9 }],
    fullColourExtra: 3,
    maxLines: 4,
    maxLength: 100,
    maxItems: 12, // texts, logos and motifs on one plate
    plates: {
      gold: ['Gold', ['#c9962c', '#f9e08a', '#d3a63c']],
      silver: ['Silver', ['#a9adb2', '#f3f4f5', '#b7bbc0']],
      bronze: ['Bronze', ['#b5703c', '#f0b583', '#bb7842']]
    },
    plate: { x: 205, y: 676, w: 190, h: 82 },
    // Quick choices for full colour printing; any other colour can be picked too.
    inks: [['Black', '#111111'], ['White', '#ffffff'], ['Red', '#d40f2a'], ['Royal blue', '#0a4fd0'],
      ['Navy', '#0a3f72'], ['Green', '#1c553c'], ['Gold', '#d9a038'], ['Grey', '#9d9d9d']]
  };

  /* Objects may only be placed inside the printing area: the plate less a small margin. */
  const P = T.plate;
  const AREA = { x: P.x + 5, y: P.y + 5, w: P.w - 10, h: P.h - 10 };
  const MID = { x: AREA.x + AREA.w / 2, y: AREA.y + AREA.h / 2 };
  const LIMITS = { text: [6, 40], art: [12, Math.min(AREA.w, AREA.h)] };
  const LASER_INK = '#17130c';
  const BLACK = '#111111';

  /* ---------- design model ---------- */

  /* A design holds a list of objects. Each has its own position (x, y is its centre), size and colour. */
  const newText = value => ({ kind: 'text', value, font: 'Georgia', align: 'center', size: 18, colour: BLACK, ...MID });
  const newLogo = image => ({ kind: 'logo', sample: null, src: null, description: '', account: '', size: 46, colour: BLACK, ...MID, ...image });
  const newMotif = key => ({ kind: 'motif', key, size: 36, colour: BLACK, ...MID });

  const defaultDesign = () => ({
    size: 25, method: 'laser', plate: 'gold', quantity: 1, variants: [],
    items: [{ id: 1, ...newText('CHAMPIONS\n2025') }]
  });

  const sizeInfo = cm => T.sizes.find(s => s.cm === cm);
  const clampText = v => typeof v === 'string' ? v.slice(0, T.maxLength).split('\n').slice(0, T.maxLines).join('\n') : '';
  const num = (v, min, max, fallback) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  const oneOf = (v, options, fallback) => options.includes(v) ? v : fallback;
  const own = (obj, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
  const hex = (v, fallback = BLACK) => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;
  const imageSrc = v => typeof v === 'string' && /^data:image\/(png|jpeg|svg\+xml);base64,[a-z0-9+/=]+$/i.test(v) ? v : null;

  /* One saved object; returns null when it is not valid. */
  function cleanItem(r) {
    if (!r || typeof r !== 'object') return null;
    const at = { x: num(r.x, AREA.x, AREA.x + AREA.w, MID.x), y: num(r.y, AREA.y, AREA.y + AREA.h, MID.y) };
    if (r.kind === 'text') {
      return { kind: 'text', value: clampText(r.value), font: oneOf(r.font, C.fonts, 'Georgia'), align: oneOf(r.align, ['left', 'center', 'right'], 'center'),
        size: num(r.size, ...LIMITS.text, 18), colour: hex(r.colour), ...at };
    }
    if (r.kind === 'motif') {
      return own(PX.motifs, r.key) ? { kind: 'motif', key: r.key, size: num(r.size, ...LIMITS.art, 36), colour: hex(r.colour), ...at } : null;
    }
    if (r.kind === 'logo') {
      const src = imageSrc(r.src), sample = !src && own(PX.sampleLogos, r.sample) ? r.sample : null;
      if (!src && !sample) return null;
      return { kind: 'logo', src, sample, description: src && typeof r.description === 'string' ? r.description.slice(0, 100) : '',
        account: src && C.uploadAccounts.includes(r.account) ? r.account : '', size: num(r.size, ...LIMITS.art, 46),
        // Only uploaded images have colours of their own.
        colour: src && r.colour === 'original' ? 'original' : hex(r.colour, src ? 'original' : BLACK), ...at };
    }
    return null;
  }

  /* Designs saved before objects could be moved have one text, logo and motif in fixed places. */
  function legacyItems(raw) {
    const t = raw.text || {}, scale = v => num(v, 50, 150, 100) / 100;
    const value = clampText(t.value), colour = hex(t.colour);
    const logo = cleanItem({ ...raw.logo, kind: 'logo', colour: imageSrc(raw.logo?.src) ? 'original' : colour });
    const motif = own(PX.motifs, raw.motif) ? newMotif(raw.motif) : null;
    const side = 46, pad = 8, hasText = !!value.trim();
    let left = P.x + pad, right = P.x + P.w - pad;
    const items = [];
    if (logo) {
      logo.size = Math.min(P.h - 6, 52 * scale(raw.logo.scale));
      logo.x = hasText || motif ? left + side / 2 : P.x + P.w / 2;
      items.push(logo);
      left += side;
    }
    if (motif) {
      Object.assign(motif, { colour, x: hasText || logo ? right - side / 2 : P.x + P.w / 2 });
      items.push(motif);
      right -= side;
    }
    if (hasText) {
      const text = cleanItem({ kind: 'text', value, font: t.font, align: t.align, size: 18 * scale(t.scale), colour });
      text.x = (left + right) / 2;
      items.push(text);
    }
    return items;
  }

  /* Saved and shared designs are untrusted input: copy over only valid values. */
  function sanitize(raw) {
    const d = defaultDesign();
    if (!raw || typeof raw !== 'object' || !(raw.items || raw.text)) return d;
    const sizes = T.sizes.map(s => s.cm);
    d.size = oneOf(raw.size, sizes, 25);
    d.method = oneOf(raw.method, ['laser', 'cmyk'], 'laser');
    d.plate = own(T.plates, raw.plate) ? raw.plate : 'gold';
    d.quantity = Math.round(num(raw.quantity, 1, 999, 1));
    d.variants = (Array.isArray(raw.variants) ? raw.variants : []).slice(0, 100).filter(Boolean)
      .map(v => ({ size: oneOf(v.size, sizes, d.size), text: clampText(v.text), qty: Math.round(num(v.qty, 1, 999, 1)) }));
    const source = Array.isArray(raw.items) ? raw.items.filter(r => cleanItem(r)) : legacyItems(raw);
    // Ids give the numbering (Text 1, Text 2) and stay the same when the drawing order changes.
    const kept = source.slice(0, T.maxItems), ids = new Set();
    const valid = r => Number.isInteger(r.id) && r.id > 0 && r.id < 100000;
    let next = Math.max(0, ...kept.filter(valid).map(r => r.id)) + 1;
    d.items = kept.map(r => {
      const id = valid(r) && !ids.has(r.id) ? r.id : next++;
      ids.add(id);
      return fit({ id, ...cleanItem(r) });
    });
    return d;
  }

  /* Rows of "different texts", or the single design when there are none. */
  const lines = d => d.variants.length ? d.variants : [{ size: d.size, qty: d.quantity }];
  const unitPrice = (d, cm = d.size) => sizeInfo(cm).price + (d.method === 'cmyk' ? T.fullColourExtra : 0);
  /* All amounts for a design. Product and printing exclude tax. */
  const prices = d => totals(
    lines(d).reduce((sum, l) => sum + sizeInfo(l.size).price * l.qty, 0),
    d.method === 'cmyk' ? T.fullColourExtra * count(d) : 0);
  const count = d => lines(d).reduce((sum, l) => sum + l.qty, 0);

  /* ---------- object sizes and the printing area ---------- */

  const measure = document.createElement('canvas').getContext('2d');

  /* Text is made smaller when it would not fit the printing area. */
  function textBox(t) {
    const rows = t.value.split('\n');
    measure.font = `700 100px "${t.font}"`;
    const perUnit = Math.max(1, ...rows.map(r => measure.measureText(r).width)) / 100;
    const fs = Math.min(t.size, AREA.w / perUnit, AREA.h / (rows.length * 1.15));
    return { rows, fs, w: perUnit * fs, h: rows.length * 1.15 * fs };
  }
  const box = it => it.kind === 'text' ? textBox(it) : { w: it.size, h: it.size };

  /* Keeps an object, and all of it, inside the printing area. Returns the object. */
  function fit(it) {
    if (it.kind !== 'text') it.size = num(it.size, ...LIMITS.art, 36);
    const b = box(it), half = 0.5;
    const keep = (v, lo, hi) => Math.round((lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v))) / half) * half;
    it.x = keep(it.x, AREA.x + b.w / 2, AREA.x + AREA.w - b.w / 2);
    it.y = keep(it.y, AREA.y + b.h / 2, AREA.y + AREA.h - b.h / 2);
    return it;
  }

  /* ---------- drawing ---------- */

  /* Content of one object, centred on 0,0. Laser engraving is always one colour. */
  function itemContent(it, d, uid) {
    const ink = d.method === 'cmyk' && it.colour !== 'original' ? it.colour : LASER_INK;
    if (it.kind === 'text') {
      const b = textBox(it), lh = b.fs * 1.15, top = -b.h / 2;
      const anchor = { left: 'start', center: 'middle', right: 'end' }[it.align];
      const x = { left: -b.w / 2, center: 0, right: b.w / 2 }[it.align].toFixed(1);
      return `<text font-family="${esc(it.font)}" font-size="${b.fs.toFixed(1)}" font-weight="700" fill="${ink}" text-anchor="${anchor}">` +
        b.rows.map((r, i) => `<tspan x="${x}" y="${(top + lh * i + lh * 0.77).toFixed(1)}">${esc(r) || ' '}</tspan>`).join('') + '</text>';
    }
    const s = it.size, h = s / 2;
    const art = shapes => `<g transform="translate(${-h} ${-h}) scale(${s / 100})" fill="${ink}">${shapes}</g>`;
    if (it.kind === 'motif') return art(PX.motifs[it.key][1]);
    if (!it.src) return art(PX.sampleLogos[it.sample]);
    const img = `<image href="${esc(it.src)}" x="${-h}" y="${-h}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet"/>`;
    if (d.method === 'cmyk' && it.colour === 'original') return img;
    // One colour: use the image's transparency as a stencil.
    const id = `${uid}-m${it.id}`;
    return `<mask id="${id}" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="${-h}" y="${-h}" width="${s}" height="${s}">${img}</mask>` +
      `<rect x="${-h}" y="${-h}" width="${s}" height="${s}" fill="${ink}" mask="url(#${id})"/>`;
  }

  const at = it => `transform="translate(${it.x} ${it.y})"`;
  const line = 'fill="none" stroke="#1E3A78" vector-effect="non-scaling-stroke" pointer-events="none"';

  /* edit: objects can be clicked and dragged; selected: the id of the object with a frame and a resize handle. */
  function plateContent(d, uid, edit, selected, handle) {
    let out = '', overlay = '';
    for (const it of d.items) {
      fit(it);
      const b = box(it), w = Math.max(b.w, 10), h = Math.max(b.h, 10);
      const hit = edit ? `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="#fff" fill-opacity="0"/>` : '';
      out += `<g class="${edit ? 'item movable' : 'item'}" data-id="${it.id}" ${at(it)}>${hit}${itemContent(it, d, uid)}</g>`;
      if (edit && it.id === selected) {
        const x = w / 2 + 2, y = h / 2 + 2;
        overlay = `<rect x="${AREA.x}" y="${AREA.y}" width="${AREA.w}" height="${AREA.h}" ${line} stroke-width="1" stroke-dasharray="4 3" opacity=".6"/>` +
          `<g data-id="${it.id}" ${at(it)}><rect x="${-x}" y="${-y}" width="${x * 2}" height="${y * 2}" ${line} stroke-width="1.5" stroke-dasharray="5 3"/>` +
          `<circle class="handle" data-handle="resize" cx="${x}" cy="${y}" r="${handle}" fill="#fff" stroke="#1E3A78" stroke-width="1.5" vector-effect="non-scaling-stroke"><title>Drag to resize</title></circle></g>`;
      }
    }
    return out + overlay;
  }

  const grad = (id, stops) => `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0">` +
    stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('') + '</linearGradient>';

  const CUP = `<path d="M165 130H435C435 300 380 380 330 400H270C220 380 165 300 165 130Z"/>
    <ellipse cx="300" cy="130" rx="135" ry="20"/>
    <path d="M270 398H330L318 440Q345 455 318 470L316 540Q320 575 390 590V615H210V590Q280 575 284 540L282 470Q255 455 282 440Z"/>`;
  const HANDLES = `<path d="M172 160C70 140 70 300 230 350M428 160C530 140 530 300 370 350" fill="none" stroke-width="20" stroke-linecap="round"/>`;

  /* options: uid, plateOnly, thumb, edit, selected */
  function svg(d, options = {}) {
    const uid = options.uid || 'tr';
    // Larger sizes are drawn slightly taller in the size list.
    const view = options.plateOnly ? `${P.x - 15} ${P.y - 25} ${P.w + 30} ${P.h + 50}` : '60 80 480 730';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="480" height="730"><defs>
      ${grad(uid + '-cup', ['#8a6210', '#f7da7a', '#b98a1f', '#fbe99f', '#8f6713'])}
      ${grad(uid + '-base', ['#050505', '#3a3a3a', '#101010', '#2b2b2b', '#050505'])}
      ${grad(uid + '-plate', T.plates[d.plate][1])}</defs>
      <g stroke="url(#${uid}-cup)">${HANDLES}</g>
      <g fill="url(#${uid}-cup)" stroke="#8a6414" stroke-width="2">${CUP}</g>
      <path d="M185 190Q300 215 415 190M190 215Q300 245 410 215" fill="none" stroke="#fff4c2" stroke-width="4" opacity=".7"/>
      <rect x="200" y="612" width="200" height="22" rx="6" fill="url(#${uid}-base)"/>
      <path d="M185 634H415L430 790H170Z" fill="url(#${uid}-base)"/>
      <rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" rx="3" fill="url(#${uid}-plate)" stroke="#00000055"/>
      ${options.thumb ? '' : plateContent(d, uid, options.edit, options.selected, options.plateOnly ? 3 : 5.5)}</svg>`;
  }

  /* ---------- state ---------- */

  let design = sanitize(PX.ui.decodeLink() || PX.ui.read('px.trophy.current', null));
  let tab = 'text', plateOnly = false;
  let selected = null; // id of the object being edited
  let history = [JSON.stringify(design)], future = [];

  const item = id => design.items.find(it => it.id === id);
  const current = () => item(selected) || null;
  /* Objects of one kind in the order they were added. */
  const added = kind => design.items.filter(it => it.kind === kind).sort((a, b) => a.id - b.id);
  const firstText = () => added('text')[0];
  selected = firstText()?.id ?? null;
  const nextId = () => Math.max(0, ...design.items.map(it => it.id)) + 1;
  const KIND = { text: 'Text', logo: 'Logo', motif: 'Motif' };
  const label = it => `${KIND[it.kind]} ${added(it.kind).indexOf(it) + 1}`;
  const inkName = v => v === 'original' ? 'Original colours' : (T.inks.find(i => i[1] === v)?.[0] || v.toUpperCase());

  function buttons() {
    $('undoBtn').disabled = history.length < 2;
    $('redoBtn').disabled = !future.length;
  }

  function commit() {
    const snap = JSON.stringify(design);
    if (snap !== history[history.length - 1]) {
      history.push(snap);
      if (history.length > 60) history.shift();
      future = [];
      write('px.trophy.current', design);
    }
    buttons();
  }

  function restore() {
    design = JSON.parse(history[history.length - 1]);
    if (!current()) selected = null;
    write('px.trophy.current', design);
    renderAll();
  }

  /* ---------- rendering ---------- */

  function renderPreview() {
    $('preview').innerHTML = svg(design, { uid: 'main', plateOnly, edit: true, selected });
    $('preview').className = plateOnly ? 'plate' : 'full';
    $('plateBtn').innerHTML = plateOnly ? `${icon('zoom_out')} Show whole trophy` : `${icon('zoom_in')} Zoom on engraving plate`;
  }

  const choice = (action, value, on, inner) =>
    `<button class="${on ? 'on' : ''}" data-action="${action}" data-value="${value}" aria-pressed="${on}">${inner}</button>`;

  const tool = (action, value, label, symbol) =>
    `<button type="button" class="icon-btn outline" data-action="${action}" data-value="${value}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;

  /* Colour of one object. Laser engraving has no colour choice. */
  function colourField(it) {
    if (design.method !== 'cmyk') {
      return `<p class="hint">Laser engraving is one colour. Choose <b>Full colour</b> above to give each text, logo and motif its own colour.</p>`;
    }
    const upload = it.kind === 'logo' && it.src, original = it.colour === 'original';
    const modes = upload ? `<div class="segmented">
        ${choice('logoColour', 'original', original, 'Original colours')}${choice('logoColour', 'one', !original, 'One colour')}</div>` : '';
    if (original) return `<h3>Print colour</h3>${modes}`;
    return `<h3>Print colour</h3>${modes}<div class="swatches">${T.inks.map(([name, value]) =>
        `<button class="swatch ${it.colour === value ? 'on' : ''}" data-action="colour" data-value="${value}" aria-pressed="${it.colour === value}"><i style="background:${value}"></i><span>${name}</span></button>`).join('')}</div>
      <label class="field inline-colour">Other colour<input type="color" data-prop="colour" value="${it.colour}"></label>`;
  }

  /* Settings of the selected object, shown in its tab. */
  function editor(it) {
    const tools = `<div class="row">${tool('duplicate', '', 'Duplicate', 'content_copy')}${tool('centre', '', 'Centre on the plate', 'align_horizontal_center')}${tool('layer', 'front', 'Bring to front', 'flip_to_front')}${tool('layer', 'back', 'Send to back', 'flip_to_back')}${tool('remove', it.id, 'Delete', 'delete')}</div>`;
    const head = `<h3 class="edit-title">Editing ${label(it)}</h3>`;
    if (it.kind === 'text') {
      return `${head}
        <label class="field">Your text (up to ${T.maxLines} lines)
          <textarea id="textValue" rows="3" maxlength="${T.maxLength}">${esc(it.value)}</textarea>
          <small id="textCount">${it.value.length} / ${T.maxLength}</small></label>
        <label class="field">Font<select data-prop="font">${C.fonts.map(f => `<option ${f === it.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <div class="row">${['left', 'center', 'right'].map(a => `<button class="${it.align === a ? 'on' : ''}" data-action="align" data-value="${a}" title="Align ${a}" aria-label="Align ${a}" aria-pressed="${it.align === a}">${icon('format_align_' + a)}</button>`).join('')}</div>
        <label class="field">Text size: <output>${Math.round(it.size)}</output><input type="range" data-prop="size" min="${LIMITS.text[0]}" max="${LIMITS.text[1]}" step="1" value="${Math.round(it.size)}"></label>
        <p class="warn" id="fitWarning"></p>
        ${colourField(it)}${tools}`;
    }
    return `${head}
      <label class="field">${KIND[it.kind]} size: <output>${Math.round(it.size)}</output><input type="range" data-prop="size" min="${LIMITS.art[0]}" max="${LIMITS.art[1]}" step="1" value="${Math.round(it.size)}"></label>
      ${colourField(it)}${tools}`;
  }

  function updateFitWarning() {
    const el = $('fitWarning'), it = current();
    if (el && it?.kind === 'text') el.textContent = it.value.trim() && textBox(it).fs < it.size - 0.5 ? 'Text was made smaller to fit the plate.' : '';
  }

  /* All objects on the plate; choose one here or on the preview. */
  function renderLayers() {
    const items = design.items;
    const detail = it => it.kind === 'text' ? it.value.split('\n')[0] : it.kind === 'motif' ? PX.motifs[it.key][0]
      : it.src ? (it.description || 'Your upload') : it.sample;
    const dot = it => design.method !== 'cmyk' ? '' : `<i class="dot" title="${inkName(it.colour)}" style="background:${it.colour === 'original' ? 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' : it.colour}"></i>`;
    $('layers').innerHTML = `<h3>On the plate (${items.length})</h3>` + (items.length
      ? `<p class="hint">Select an object here or on the trophy to edit it. Drag it to move it and drag its corner to resize it.</p>
        <div class="layers">${[...items].sort((a, b) => a.id - b.id).map(it => `<div class="layer">
          <button class="${it.id === selected ? 'on' : ''}" data-action="select" data-value="${it.id}" aria-pressed="${it.id === selected}">
            ${icon({ text: 'text_fields', logo: 'image', motif: 'star' }[it.kind])}<b>${label(it)}</b><small>${esc(detail(it))}</small>${dot(it)}</button>
          ${tool('remove', it.id, `Delete ${label(it)}`, 'delete')}</div>`).join('')}</div>`
      : '<p class="hint">Nothing on the plate yet. Add a text, a logo or a motif below.</p>');
  }

  function renderPanels() {
    $('sizes').innerHTML = T.sizes.map((s, i) => choice('size', s.cm, s.cm === design.size,
      `<span class="size-art" style="height:${46 + i * 6}px">${svg(design, { uid: 'sz' + i, thumb: true })}</span><b>${s.cm} cm</b><small>${money(unitPrice(design, s.cm))}</small>`)).join('');

    $('method').innerHTML = `<div class="segmented">
        ${choice('method', 'laser', design.method === 'laser', `${icon('bolt')} Laser engraving`)}
        ${choice('method', 'cmyk', design.method === 'cmyk', `${icon('palette')} Full colour`)}</div>
      <div class="notice info">${icon('info')}<div>${design.method === 'laser'
        ? 'Engraving appears in black. Choose a gold, silver or bronze plate.'
        : `Full colour (CMYK) print on the plate, +${money(T.fullColourExtra)} per trophy. Each text, logo and motif has its own colour.`}</div></div>
      <h3>Plate colour</h3><div class="swatches">${Object.entries(T.plates).map(([k, [name, stops]]) =>
        `<button class="swatch ${design.plate === k ? 'on' : ''}" data-action="plate" data-value="${k}"><i style="background:linear-gradient(110deg,${stops.join(',')})"></i><span>${name}</span></button>`).join('')}</div>`;

    renderLayers();
    $('tabs').innerHTML = tabButtons([['text', 'Text', 'text_fields'], ['logo', 'Logo', 'image'], ['motif', 'Motif', 'star']], tab);

    const art = (action, key, label, shapes) =>
      `<button class="icon" data-action="${action}" data-value="${key}" title="Add ${label}" aria-label="Add ${label}"><svg viewBox="0 0 100 100">${shapes}</svg></button>`;
    const it = current(), mine = it?.kind === tab ? editor(it) : '';
    const pick = `<p class="hint">Select a ${tab} on the plate to edit it, or add a new one.</p>`;
    const has = design.items.some(i => i.kind === tab);

    $('tabBody').innerHTML = {
      text: () => `<button class="wide blue" data-action="addText">${icon('add')} Add text</button>${mine || (has ? pick : '')}`,
      logo: () => `${uploadField(design.method === 'laser' ? 'Engraving needs a transparent background.' : 'Prints in its own colours or in one colour.')}
        <h3>Or add a sample logo</h3><div class="icons">${Object.entries(PX.sampleLogos).map(([k, v]) => art('logo', k, `logo ${k}`, v)).join('')}</div>${mine || (has ? pick : '')}`,
      motif: () => `<h3>Add a motif</h3><div class="icons">${Object.entries(PX.motifs).map(([k, v]) => art('motif', k, v[0], v[1])).join('')}</div>${mine || (has ? pick : '')}`
    }[tab]();
    updateFitWarning();
  }

  function renderSummary() {
    const multi = design.variants.length > 0;
    $('qty').value = count(design);
    $('qty').disabled = multi;
    $('qty').title = multi ? 'Set by the list of different texts' : '';
    $('modelName').textContent = multi ? `${T.name}, ${design.variants.length} texts` : `${T.name}, ${design.size} cm`;
    $('unitPrice').textContent = multi ? 'Varies by size' : money(unitPrice(design));
    PX.dialogs.renderPrices(prices(design), count(design));
    $('cartCount').textContent = list('px.trophy.cart').length;
  }

  function renderAll() { renderPanels(); renderPreview(); renderSummary(); buttons(); }
  const changed = () => { renderAll(); commit(); };
  const select = id => { selected = id; if (current()) tab = current().kind; };

  /* Adds an object in the middle of the plate and selects it. */
  function add(it) {
    if (design.items.length >= T.maxItems) { toast(`A plate can have up to ${T.maxItems} objects`); return null; }
    it.id = nextId();
    design.items.push(fit(it));
    select(it.id);
    changed();
    return it;
  }

  /* ---------- dialogs ---------- */

  const thumb = (d, uid) => `<div class="thumb wide-thumb">${svg(d, { uid })}</div>`;

  function showDesigns() {
    const items = list('px.trophy.designs');
    openModal('My trophy designs', items.length ? items.map((it, i) =>
      `<div class="item">${thumb(sanitize(it.design), 'sv' + i)}<div><b>${esc(it.name)}</b></div>
        <button data-action="openDesign" data-value="${i}">${icon('folder_open')} Open</button>
        <button data-action="deleteDesign" data-value="${i}" title="Delete" aria-label="Delete">${icon('delete')}</button></div>`).join('')
      : '<p>No saved designs yet. Use Save to keep one in this browser.</p>');
  }

  function showCart() {
    const items = list('px.trophy.cart').map(it => sanitize(it.design));
    openModal('Trophy cart', items.length
      ? items.map((d, i) => `<div class="item">${thumb(d, 'ct' + i)}<div><b>${T.name}</b><br>${count(d)} pcs · ${money(prices(d).total)} incl. tax</div>
          <button data-action="openCart" data-value="${i}">${icon('edit')} Edit copy</button>
          <button data-action="removeCart" data-value="${i}" title="Remove" aria-label="Remove">${icon('delete')}</button></div>`).join('')
        + `<p class="total">Total price, incl. tax: ${money(items.reduce((s, d) => s + prices(d).total, 0))}</p><p class="hint">Checkout is not part of this prototype.</p>`
      : '<p>Your cart is empty.</p>');
  }

  function showAddToCart() {
    const bySize = T.sizes.map(s => [s.cm, lines(design).filter(l => l.size === s.cm).reduce((sum, l) => sum + l.qty, 0)]).filter(x => x[1]);
    const printed = design.items.filter(it => it.kind !== 'text' || it.value.trim());
    const cmyk = design.method === 'cmyk';
    PX.dialogs.addToCart({
      specs: [
        ['Size', bySize.map(([cm, n]) => bySize.length > 1 ? `${cm} cm × ${n}` : `${cm} cm`).join(', ')],
        ['Printing method', cmyk ? 'Full colour' : 'Laser engraving'],
        ['Plate colour', T.plates[design.plate][0]]
      ],
      // Full colour: each object with its own colour.
      colours: !printed.length ? [] : cmyk
        ? printed.map(it => ({ name: `${label(it)}: ${inkName(it.colour)}`,
          background: it.colour === 'original' ? 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' : it.colour }))
        : [{ name: C.printColours.black.name, background: C.printColours.black.stops[0] }],
      price: prices(design),
      onConfirm: () => {
        const items = list('px.trophy.cart');
        items.push({ design: clone(design) });
        if (write('px.trophy.cart', items)) { renderSummary(); toast('Added to cart'); }
      }
    });
  }

  /* Different texts: one row per text, with its own size and quantity. The rows replace Text 1. */
  function showVariants() {
    const text = firstText()?.value || '';
    PX.dialogs.showTexts({
      hint: 'Each row replaces Text 1. All trophies share the plate, the other texts, the logos and the motifs.',
      rows: design.variants.length ? design.variants : [{ size: design.size, text, qty: design.quantity }], locked: !!text.trim(),
      sizes: T.sizes.map(s => s.cm), maxLines: T.maxLines, maxLength: T.maxLength, maxRows: 100, filename: 'trophy-texts.csv',
      onSubmit: (rows, single) => {
        const first = firstText();
        if (first) fit(Object.assign(first, { value: single.text }));
        else if (single.text.trim() && design.items.length < T.maxItems) design.items.push(fit({ id: nextId(), ...newText(single.text) }));
        design.size = single.size;
        if (!rows.length) design.quantity = single.qty;
        design.variants = rows;
        changed();
        if (rows.length) toast(`${count(design)} trophies with ${rows.length} different texts. The preview shows the first.`);
      }
    });
  }

  /* ---------- actions ---------- */

  const edit = fn => { const it = current(); if (it) { fn(it); fit(it); changed(); } };

  const actions = {
    size: v => { design.size = Number(v); changed(); },
    method: v => { design.method = v; changed(); },
    plate: v => { design.plate = v; changed(); },
    tab: v => {
      tab = v;
      // Show the most recent object of this kind, if there is one.
      if (current()?.kind !== v) selected = [...design.items].reverse().find(it => it.kind === v)?.id ?? null;
      renderPanels(); renderPreview();
    },
    select: v => { select(Number(v)); renderPanels(); renderPreview(); },
    remove: v => {
      const i = design.items.findIndex(it => it.id === Number(v));
      if (i < 0) return;
      design.items.splice(i, 1);
      if (selected === Number(v)) selected = null;
      changed();
    },
    addText: () => {
      if (!add(newText('Your text'))) return;
      $('textValue').focus();
      $('textValue').select();
    },
    logo: v => add(newLogo({ sample: v })),
    motif: v => add(newMotif(v)),
    duplicate: () => {
      const it = current();
      if (it) add({ ...clone(it), x: it.x + 12, y: it.y + 8 });
    },
    centre: () => edit(it => { it.x = MID.x; }),
    // Objects later in the list are drawn on top.
    layer: v => edit(it => {
      design.items.splice(design.items.indexOf(it), 1);
      if (v === 'front') design.items.push(it); else design.items.unshift(it);
    }),
    align: v => edit(it => { it.align = v; }),
    colour: v => edit(it => { it.colour = v; }),
    logoColour: v => edit(it => { it.colour = v === 'original' ? 'original' : BLACK; }),
    plateView: () => { plateOnly = !plateOnly; renderPreview(); },
    undo: () => { if (history.length > 1) { future.push(history.pop()); restore(); } },
    redo: () => { if (future.length) { history.push(future.pop()); restore(); } },
    reset: () => { design = defaultDesign(); selected = null; changed(); toast('Design reset. Undo brings it back.'); },
    view: () => openModal('Preview', `<div class="big">${svg(design, { uid: 'view' })}</div>`),
    share: () => {
      const copy = clone(design);
      const kept = copy.items.filter(it => !(it.kind === 'logo' && it.src));
      const dropped = kept.length < copy.items.length;
      copy.items = kept;
      PX.ui.shareDialog(PX.ui.encodeLink(copy), dropped);
    },
    copyLink: PX.ui.copyLink,
    download: () => PX.ui.downloadPng(svg(design, { uid: 'dl' }), 960, 1460, 'printxpand-trophy.png'),
    save: () => {
      const items = list('px.trophy.designs');
      items.unshift({ name: `${T.name} – ${new Date().toLocaleString()}`, design: clone(design) });
      if (write('px.trophy.designs', items.slice(0, 20))) toast('Design saved in this browser');
    },
    designs: showDesigns,
    openDesign: v => { design = sanitize(list('px.trophy.designs')[v]?.design); selected = null; $('modal').close(); changed(); },
    deleteDesign: v => { const items = list('px.trophy.designs'); items.splice(Number(v), 1); write('px.trophy.designs', items); showDesigns(); },
    addToCart: showAddToCart,
    cart: showCart,
    openCart: v => { design = sanitize(list('px.trophy.cart')[v]?.design); selected = null; $('modal').close(); changed(); },
    removeCart: v => { const items = list('px.trophy.cart'); items.splice(Number(v), 1); write('px.trophy.cart', items); showCart(); renderSummary(); },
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
    const el = e.target, it = current();
    if (el.closest('dialog') || !it) return;
    if (el.id === 'textValue') {
      const parts = el.value.split('\n');
      if (parts.length > T.maxLines) el.value = parts.slice(0, T.maxLines).join('\n');
      it.value = el.value;
      if (design.variants.length && it === firstText()) design.variants[0].text = el.value;
      $('textCount').textContent = `${el.value.length} / ${T.maxLength}`;
    } else if (el.dataset.prop) {
      it[el.dataset.prop] = el.type === 'range' ? Number(el.value) : el.value;
    } else return;
    fit(it);
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = el.value;
    renderPreview();
    updateFitWarning();
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.closest('dialog')) return;
    if (el.id === 'qty') {
      design.quantity = quantity(el.value);
      renderSummary();
    }
    if (el.id === 'logoFile') { uploadLogo(el.files[0]); el.value = ''; return; }
    if (el.id === 'textValue' || el.dataset.prop === 'colour') renderLayers();
    if (el.dataset.prop === 'colour') renderPanels();
    commit();
  });

  function uploadLogo(file) {
    PX.dialogs.uploadImage(file, {
      oneColour: design.method === 'laser',
      onPlace: (image, inColour) => {
        // Laser engraving is one colour, so an image placed for its colours needs full colour.
        if (inColour && design.method === 'laser') {
          design.method = 'cmyk';
          toast('Printing method changed to Full colour');
        }
        add(newLogo({ ...image, colour: 'original' }));
      }
    });
  }

  /* Click an object to select it, drag it to move it, drag the corner handle to resize it. */
  let drag = null;
  function svgPoint(e) {
    const el = $('preview').querySelector('svg'), m = el.getScreenCTM();
    if (!m) return null;
    const p = el.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(m.inverse());
  }

  $('preview').addEventListener('pointerdown', e => {
    if (e.button) return;
    const handle = e.target.closest('[data-handle]'), el = e.target.closest('.item[data-id]');
    const it = handle ? current() : el && item(Number(el.dataset.id));
    if (!it) {
      if (selected !== null) { selected = null; renderPanels(); renderPreview(); }
      return;
    }
    const p = svgPoint(e);
    if (!p) return;
    if (it.id !== selected) { select(it.id); renderPanels(); renderPreview(); }
    drag = { it, resize: !!handle, start: p, x: it.x, y: it.y, size: it.size, dist: Math.max(4, Math.hypot(p.x - it.x, p.y - it.y)), moved: false };
    $('preview').setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  $('preview').addEventListener('pointermove', e => {
    if (!drag) return;
    const p = svgPoint(e), it = drag.it;
    if (!p) return;
    if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 0.8) return;
    drag.moved = true;
    if (drag.resize) {
      it.size = it.kind === 'text'
        ? num(drag.size * Math.hypot(p.x - it.x, p.y - it.y) / drag.dist, ...LIMITS.text, it.size)
        : num(2 * Math.max(Math.abs(p.x - it.x), Math.abs(p.y - it.y)) - 4, ...LIMITS.art, it.size);
      fit(it);
      renderPreview();
      const range = document.querySelector('[data-prop="size"]');
      if (range) { range.value = Math.round(it.size); range.parentElement.querySelector('output').textContent = Math.round(it.size); }
      updateFitWarning();
    } else {
      it.x = drag.x + p.x - drag.start.x;
      it.y = drag.y + p.y - drag.start.y;
      fit(it);
      for (const g of $('preview').querySelectorAll(`[data-id="${it.id}"]`)) g.setAttribute('transform', `translate(${it.x} ${it.y})`);
    }
  });

  const endDrag = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (moved) { renderPreview(); commit(); }
  };
  $('preview').addEventListener('pointerup', endDrag);
  $('preview').addEventListener('pointercancel', endDrag);

  /* Keyboard: arrows move the selected object (Shift moves further), Delete removes it, Escape deselects. */
  document.addEventListener('keydown', e => {
    if ($('modal').open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); actions.undo(); }
      else if (key === 'y' || key === 'z') { e.preventDefault(); actions.redo(); }
      return;
    }
    const it = current();
    if (!it || e.target.closest?.('[role=tab]')) return;
    const step = e.shiftKey ? 5 : 1;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) {
      e.preventDefault();
      it.x += move[0]; it.y += move[1];
      fit(it);
      renderPreview();
      commit();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      actions.remove(it.id);
    } else if (e.key === 'Escape') {
      selected = null;
      renderPanels(); renderPreview();
    }
  });

  $('clientName').textContent = C.client;
  renderAll();
})();
