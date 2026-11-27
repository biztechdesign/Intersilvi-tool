/* Trophy designer: product data, drawing, editor and actions. */
(function () {
  const { $, icon, toast, list, write, openModal } = PX.ui;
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
    plates: {
      gold: ['Gold', ['#c9962c', '#f9e08a', '#d3a63c']],
      silver: ['Silver', ['#a9adb2', '#f3f4f5', '#b7bbc0']],
      bronze: ['Bronze', ['#b5703c', '#f0b583', '#bb7842']]
    },
    plate: { x: 205, y: 676, w: 190, h: 82 }
  };

  /* ---------- design model ---------- */

  const defaultDesign = () => ({
    size: 25, method: 'laser', plate: 'gold', quantity: 1, variants: [],
    text: { value: 'CHAMPIONS\n2025', font: 'Georgia', align: 'center', scale: 100, colour: '#111111' },
    logo: null, motif: null
  });

  const sizeInfo = cm => T.sizes.find(s => s.cm === cm);
  const clampText = v => typeof v === 'string' ? v.slice(0, T.maxLength).split('\n').slice(0, T.maxLines).join('\n') : '';

  /* Saved and shared designs are untrusted input: copy over only valid values. */
  function sanitize(raw) {
    const d = defaultDesign();
    if (!raw || typeof raw !== 'object' || !raw.text) return d;
    const num = (v, min, max, fallback) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    const oneOf = (v, options, fallback) => options.includes(v) ? v : fallback;
    const own = (obj, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
    const sizes = T.sizes.map(s => s.cm);
    d.size = oneOf(raw.size, sizes, 25);
    d.method = oneOf(raw.method, ['laser', 'cmyk'], 'laser');
    d.plate = own(T.plates, raw.plate) ? raw.plate : 'gold';
    d.quantity = Math.round(num(raw.quantity, 1, 999, 1));
    d.variants = (Array.isArray(raw.variants) ? raw.variants : []).slice(0, 100).filter(Boolean)
      .map(v => ({ size: oneOf(v.size, sizes, d.size), text: clampText(v.text), qty: Math.round(num(v.qty, 1, 999, 1)) }));
    const t = raw.text;
    d.text = {
      value: clampText(t.value), font: oneOf(t.font, C.fonts, 'Georgia'), align: oneOf(t.align, ['left', 'center', 'right'], 'center'),
      scale: num(t.scale, 50, 150, 100), colour: /^#[0-9a-f]{6}$/i.test(t.colour) ? t.colour : '#111111'
    };
    const l = raw.logo;
    if (l) {
      const src = typeof l.src === 'string' && /^data:image\/(png|jpeg|svg\+xml);base64,[a-z0-9+/=]+$/i.test(l.src) ? l.src : null;
      const sample = own(PX.sampleLogos, l.sample) ? l.sample : null;
      if (src || sample) d.logo = { src, sample: src ? null : sample, scale: num(l.scale, 50, 130, 100) };
    }
    d.motif = own(PX.motifs, raw.motif) ? raw.motif : null;
    return d;
  }

  /* Rows of "different texts", or the single design when there are none. */
  const lines = d => d.variants.length ? d.variants : [{ size: d.size, qty: d.quantity }];
  const unitPrice = (d, cm = d.size) => sizeInfo(cm).price + (d.method === 'cmyk' ? T.fullColourExtra : 0);
  const totalPrice = d => lines(d).reduce((sum, l) => sum + unitPrice(d, l.size) * l.qty, 0);
  const count = d => lines(d).reduce((sum, l) => sum + l.qty, 0);
  const money = v => `${v.toFixed(2)} ${C.currency}`;

  /* ---------- drawing ---------- */

  const measure = document.createElement('canvas').getContext('2d');

  function plateContent(d, uid) {
    const P = T.plate, cy = P.y + P.h / 2, ink = d.method === 'cmyk' ? d.text.colour : '#17130c';
    const side = 46, pad = 8, hasText = !!d.text.value.trim();
    let left = P.x + pad, right = P.x + P.w - pad, out = '';

    const art = (shapes, x, size, fill) =>
      `<g transform="translate(${x - size / 2} ${cy - size / 2}) scale(${size / 100})" fill="${fill}">${shapes}</g>`;

    if (d.logo) {
      const size = Math.min(P.h - 6, 52 * d.logo.scale / 100);
      const x = hasText || d.motif ? left + side / 2 : P.x + P.w / 2;
      if (d.logo.src) {
        const img = `<image href="${esc(d.logo.src)}" x="${x - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/>`;
        // Laser engraving is one colour: use the logo's transparency as a stencil.
        out += d.method === 'cmyk' ? img
          : `<mask id="${uid}-m" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="${x - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}">${img}</mask>` +
            `<rect x="${x - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" fill="${ink}" mask="url(#${uid}-m)"/>`;
      } else out += art(PX.sampleLogos[d.logo.sample], x, size, ink);
      left += side;
    }
    if (d.motif) {
      const x = hasText || d.logo ? right - side / 2 : P.x + P.w / 2;
      out += art(PX.motifs[d.motif][1], x, 36, ink);
      right -= side;
    }
    if (hasText) {
      const t = d.text, rows = t.value.split('\n'), width = right - left;
      measure.font = `100px "${t.font}"`;
      const widest = Math.max(1, ...rows.map(r => measure.measureText(r).width));
      const size = Math.min(18 * t.scale / 100, width / widest * 100, (P.h - pad) / (rows.length * 1.15));
      const lh = size * 1.15, top = cy - lh * rows.length / 2;
      const anchor = { left: 'start', center: 'middle', right: 'end' }[t.align];
      const x = { left, center: left + width / 2, right }[t.align];
      out += `<text font-family="${esc(t.font)}" font-size="${size.toFixed(1)}" font-weight="700" fill="${ink}" text-anchor="${anchor}">` +
        rows.map((r, i) => `<tspan x="${x}" y="${(top + lh * i + lh * 0.77).toFixed(1)}">${esc(r) || ' '}</tspan>`).join('') + '</text>';
    }
    return out;
  }

  const grad = (id, stops) => `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0">` +
    stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('') + '</linearGradient>';

  const CUP = `<path d="M165 130H435C435 300 380 380 330 400H270C220 380 165 300 165 130Z"/>
    <ellipse cx="300" cy="130" rx="135" ry="20"/>
    <path d="M270 398H330L318 440Q345 455 318 470L316 540Q320 575 390 590V615H210V590Q280 575 284 540L282 470Q255 455 282 440Z"/>`;
  const HANDLES = `<path d="M172 160C70 140 70 300 230 350M428 160C530 140 530 300 370 350" fill="none" stroke-width="20" stroke-linecap="round"/>`;

  /* options: uid, plateOnly, thumb */
  function svg(d, options = {}) {
    const uid = options.uid || 'tr';
    const P = T.plate;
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
      ${options.thumb ? '' : plateContent(d, uid)}</svg>`;
  }

  /* ---------- state ---------- */

  let design = sanitize(PX.ui.decodeLink() || PX.ui.read('px.trophy.current', null));
  let tab = 'text', plateOnly = false;
  let history = [JSON.stringify(design)], future = [];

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
    write('px.trophy.current', design);
    renderAll();
  }

  /* ---------- rendering ---------- */

  function renderPreview() {
    $('preview').innerHTML = svg(design, { uid: 'main', plateOnly });
    $('preview').className = plateOnly ? 'plate' : 'full';
    $('plateBtn').innerHTML = plateOnly ? `${icon('zoom_out')} Show whole trophy` : `${icon('zoom_in')} Zoom on engraving plate`;
  }

  const choice = (action, value, on, inner) =>
    `<button class="${on ? 'on' : ''}" data-action="${action}" data-value="${value}" aria-pressed="${on}">${inner}</button>`;

  function renderPanels() {
    $('sizes').innerHTML = T.sizes.map((s, i) => choice('size', s.cm, s.cm === design.size,
      `<span class="size-art" style="height:${46 + i * 6}px">${svg(design, { uid: 'sz' + i, thumb: true })}</span><b>${s.cm} cm</b><small>${money(unitPrice(design, s.cm))}</small>`)).join('');

    $('method').innerHTML = `<div class="segmented">
        ${choice('method', 'laser', design.method === 'laser', `${icon('bolt')} Laser engraving`)}
        ${choice('method', 'cmyk', design.method === 'cmyk', `${icon('palette')} Full colour`)}</div>
      <div class="notice info">${icon('info')}<div>${design.method === 'laser'
        ? 'Engraving appears in black. Choose a gold, silver or bronze plate.'
        : `Full colour (CMYK) print on the plate, +${money(T.fullColourExtra)} per trophy.`}</div></div>
      <h3>Plate colour</h3><div class="swatches">${Object.entries(T.plates).map(([k, [name, stops]]) =>
        `<button class="swatch ${design.plate === k ? 'on' : ''}" data-action="plate" data-value="${k}"><i style="background:linear-gradient(110deg,${stops.join(',')})"></i><span>${name}</span></button>`).join('')}</div>`;

    $('tabs').innerHTML = [['text', 'Text', 'text_fields'], ['logo', 'Logo', 'image'], ['motif', 'Motif', 'star']]
      .map(([k, n, i]) => choice('tab', k, tab === k, `${icon(i)} ${n}`)).join('');

    const none = (action, on) => choice(action, '', on, icon('block')).replace('class="', 'title="None" class="icon ');
    const art = (action, key, label, shapes, on) =>
      `<button class="icon ${on ? 'on' : ''}" data-action="${action}" data-value="${key}" title="${label}" aria-label="${label}"><svg viewBox="0 0 100 100">${shapes}</svg></button>`;

    const t = design.text, l = design.logo;
    $('tabBody').innerHTML = {
      text: () => `
        <label class="field">Your text (up to ${T.maxLines} lines)
          <textarea id="textValue" rows="4" maxlength="${T.maxLength}">${esc(t.value)}</textarea>
          <small id="textCount">${t.value.length} / ${T.maxLength}</small></label>
        <label class="field">Font<select data-text="font">${C.fonts.map(f => `<option ${f === t.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <div class="row">${['left', 'center', 'right'].map(a => `<button class="${t.align === a ? 'on' : ''}" data-action="align" data-value="${a}" title="Align ${a}" aria-label="Align ${a}">${icon('format_align_' + a)}</button>`).join('')}</div>
        <label class="field">Text size: <output>${t.scale}</output>%<input type="range" data-text="scale" min="50" max="150" step="5" value="${t.scale}"></label>
        ${design.method === 'cmyk' ? `<label class="field">Print colour<input type="color" data-text="colour" value="${t.colour}"></label>` : ''}`,
      logo: () => `
        <label class="upload">${icon('upload')} <b>Upload new logo</b><small>PNG, JPG or SVG, max ${C.maxLogoBytes / 1048576} MB. Engraving needs a transparent background.</small>
          <input type="file" id="logoFile" accept="image/png,image/jpeg,image/svg+xml" hidden></label>
        <div class="icons">${none('logo', !l)}
          ${Object.entries(PX.sampleLogos).map(([k, v]) => art('logo', k, k, v, l?.sample === k)).join('')}
          ${l?.src ? `<button class="icon on" title="Your upload"><img src="${esc(l.src)}" alt="Your uploaded logo"></button>` : ''}</div>
        ${l ? `<label class="field">Logo size: <output>${l.scale}</output>%<input type="range" id="logoScale" min="50" max="130" step="5" value="${l.scale}"></label>` : ''}`,
      motif: () => `<div class="icons">${none('motif', !design.motif)}
        ${Object.entries(PX.motifs).map(([k, v]) => art('motif', k, v[0], v[1], design.motif === k)).join('')}</div>`
    }[tab]();
  }

  function renderSummary() {
    const multi = design.variants.length > 0;
    $('qty').value = count(design);
    $('qty').disabled = multi;
    $('qty').title = multi ? 'Set by the list of different texts' : '';
    $('modelName').textContent = multi ? `${T.name}, ${design.variants.length} texts` : `${T.name}, ${design.size} cm`;
    $('unitPrice').textContent = multi ? 'Varies by size' : money(unitPrice(design));
    $('totalPrice').textContent = money(totalPrice(design));
    $('cartCount').textContent = list('px.trophy.cart').length;
  }

  function renderAll() { renderPanels(); renderPreview(); renderSummary(); buttons(); }
  const changed = () => { renderAll(); commit(); };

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
      ? items.map((d, i) => `<div class="item">${thumb(d, 'ct' + i)}<div><b>${T.name}</b><br>${count(d)} pcs · ${money(totalPrice(d))}</div>
          <button data-action="openCart" data-value="${i}">${icon('edit')} Edit copy</button>
          <button data-action="removeCart" data-value="${i}" title="Remove" aria-label="Remove">${icon('delete')}</button></div>`).join('')
        + `<p class="total">Total: ${money(items.reduce((s, d) => s + totalPrice(d), 0))}</p><p class="hint">Checkout is not part of this prototype.</p>`
      : '<p>Your cart is empty.</p>');
  }

  /* Different texts: one row per text, with its own size and quantity. */
  let rows = [];
  function showRows() {
    openModal('Trophies with different texts', rows.map((r, i) => `
      <div class="variant" data-row="${i}">
        <select data-field="size" aria-label="Size">${T.sizes.map(s => `<option value="${s.cm}" ${s.cm === r.size ? 'selected' : ''}>${s.cm} cm</option>`).join('')}</select>
        <textarea data-field="text" rows="2" maxlength="${T.maxLength}" aria-label="Text">${esc(r.text)}</textarea>
        <input type="number" data-field="qty" min="1" max="999" value="${r.qty}" aria-label="Quantity">
        <button data-action="removeRow" data-value="${i}" title="Remove row" aria-label="Remove row">${icon('delete')}</button>
      </div>`).join('') + `
      <button data-action="addRow">${icon('add')} Add row</button>
      <button class="wide blue" data-action="applyRows">Apply</button>
      <p class="hint">All rows share the font, plate, logo and motif of this design. Remove every row to go back to one text.</p>`);
  }

  /* ---------- actions ---------- */

  const actions = {
    size: v => { design.size = Number(v); changed(); },
    method: v => { design.method = v; changed(); },
    plate: v => { design.plate = v; changed(); },
    tab: v => { tab = v; renderPanels(); },
    align: v => { design.text.align = v; changed(); },
    logo: v => { design.logo = v ? { sample: v, src: null, scale: design.logo?.scale || 100 } : null; changed(); },
    motif: v => { design.motif = v || null; changed(); },
    plateView: () => { plateOnly = !plateOnly; renderPreview(); },
    undo: () => { if (history.length > 1) { future.push(history.pop()); restore(); } },
    redo: () => { if (future.length) { history.push(future.pop()); restore(); } },
    reset: () => { design = defaultDesign(); changed(); toast('Design reset. Undo brings it back.'); },
    view: () => openModal('Preview', `<div class="big">${svg(design, { uid: 'view' })}</div>`),
    share: () => {
      const copy = clone(design);
      const dropped = !!copy.logo?.src;
      if (dropped) copy.logo = null;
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
    openDesign: v => { design = sanitize(list('px.trophy.designs')[v]?.design); $('modal').close(); changed(); },
    deleteDesign: v => { const items = list('px.trophy.designs'); items.splice(Number(v), 1); write('px.trophy.designs', items); showDesigns(); },
    addToCart: () => {
      const items = list('px.trophy.cart');
      items.push({ design: clone(design) });
      if (write('px.trophy.cart', items)) { renderSummary(); toast('Added to cart'); }
    },
    cart: showCart,
    openCart: v => { design = sanitize(list('px.trophy.cart')[v]?.design); $('modal').close(); changed(); },
    removeCart: v => { const items = list('px.trophy.cart'); items.splice(Number(v), 1); write('px.trophy.cart', items); showCart(); renderSummary(); },
    variants: () => {
      rows = design.variants.length ? clone(design.variants) : [{ size: design.size, text: design.text.value, qty: design.quantity }];
      showRows();
    },
    addRow: () => { if (rows.length < 100) { rows.push({ size: design.size, text: '', qty: 1 }); showRows(); } },
    removeRow: v => { rows.splice(Number(v), 1); showRows(); },
    applyRows: () => {
      design.variants = rows.map(r => ({ ...r, text: clampText(r.text) }));
      if (rows.length) { design.text.value = design.variants[0].text; design.size = design.variants[0].size; }
      $('modal').close();
      changed();
    },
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
    const row = el.closest('[data-row]');
    if (row) {
      const field = el.dataset.field;
      rows[row.dataset.row][field] = field === 'text' ? el.value : field === 'size' ? Number(el.value)
        : Math.min(999, Math.max(1, Math.round(Number(el.value)) || 1));
      return;
    }
    if (el.id === 'textValue') {
      const parts = el.value.split('\n');
      if (parts.length > T.maxLines) el.value = parts.slice(0, T.maxLines).join('\n');
      design.text.value = el.value;
      if (design.variants.length) design.variants[0].text = el.value;
      $('textCount').textContent = `${el.value.length} / ${T.maxLength}`;
    } else if (el.dataset.text) {
      design.text[el.dataset.text] = el.type === 'range' ? Number(el.value) : el.value;
    } else if (el.id === 'logoScale') {
      design.logo.scale = Number(el.value);
    } else return;
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = el.value;
    renderPreview();
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.closest('[data-row]')) return;
    if (el.id === 'qty') {
      design.quantity = Math.min(999, Math.max(1, Math.round(Number(el.value)) || 1));
      renderSummary();
    }
    if (el.id === 'logoFile') return uploadLogo(el.files[0]);
    commit();
  });

  function uploadLogo(file) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) return toast('Please choose a PNG, JPG or SVG file');
    if (file.size > C.maxLogoBytes) return toast(`File is larger than ${C.maxLogoBytes / 1048576} MB`);
    const reader = new FileReader();
    reader.onload = () => { design.logo = { sample: null, src: reader.result, scale: 100 }; changed(); };
    reader.onerror = () => toast('Could not read the file');
    reader.readAsDataURL(file);
  }

  $('clientName').textContent = C.client;
  renderAll();
})();
