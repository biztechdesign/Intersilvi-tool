/* State, UI panels and actions. */
(function () {
  const C = PX.config;
  const { esc } = PX.render;
  const { $, icon, toast, list, write, openModal } = PX.ui;
  const partInfo = id => C.parts.find(p => p.id === id);
  const number = id => C.parts.findIndex(p => p.id === id) + 1;
  const clone = o => JSON.parse(JSON.stringify(o));
  /* ---------- design model ---------- */

  const newText = () => ({ value: '', font: C.fonts[0], size: 8, bold: false, italic: false, align: 'center', orientation: 'horizontal', rotate: 0, print: 'black', dx: 0, dy: 0 });

  function defaultDesign() {
    const parts = {};
    for (const p of C.parts) {
      parts[p.id] = { enabled: !p.optional, colour: p.colour, pattern: null, motif: null, logo: null, text: newText() };
    }
    parts.disc.logo = { sample: 'intersilvi', src: null, size: 35, print: 'black', dx: 0, dy: 0 };
    parts.centre.text.value = 'BEST\nIN\nSHOW';
    parts.centre.text.bold = true;
    parts.centre.motif = { key: 'paw', print: 'black', dx: 0, dy: 0 };
    return { parts, quantity: 1, variants: { part: 'centre', texts: [] } };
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
      t.motif = s.motif && own(PX.motifs, s.motif.key) ? { key: s.motif.key, print: oneOf(s.motif.print, inks, 'black'), ...offset(s.motif) } : null;

      t.logo = null;
      const l = s.logo;
      if (l) {
        const src = typeof l.src === 'string' && /^data:image\/(png|jpeg|svg\+xml);base64,[a-z0-9+/=]+$/i.test(l.src) ? l.src : null;
        const sample = own(PX.sampleLogos, l.sample) ? l.sample : null;
        if (src || sample) {
          t.logo = { src, sample: src ? null : sample, size: num(l.size, 5, 50, 35), print: oneOf(l.print, p.fullColour && src ? prints : inks, 'black'), ...offset(l) };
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
    d.variants = {
      part: C.parts.some(p => p.id === v.part) ? v.part : 'centre',
      texts: Array.isArray(v.texts) ? v.texts.slice(0, 200).map(str) : []
    };
    return d;
  }

  const unitPrice = d => {
    const used = C.parts.filter(p => d.parts[p.id].enabled);
    return C.pricing.base
      + used.filter(p => p.optional).length * C.pricing.extraPart
      + used.filter(p => d.parts[p.id].logo?.print === 'cmyk').length * C.pricing.fullColourLogo;
  };
  const money = v => `${v.toFixed(2)} ${C.currency}`;

  /* ---------- state ---------- */

  function loadInitial() {
    return sanitize(PX.ui.decodeLink() || PX.ui.read('px.current', null));
  }

  let design = loadInitial();
  let selected = 'centre', tab = 'colour', zoom = 100, showAll = false;
  let colourGroup = 'plain', colourSearch = '';
  let history = [JSON.stringify(design)], future = [];

  const current = () => design.parts[selected];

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
    $('preview').innerHTML = PX.render.svg(design, { uid: 'main', selected });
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

  function printSwatches(target, value, allowCmyk) {
    return `<h3>Print colour</h3><div class="swatches">` + Object.entries(C.printColours)
      .filter(([k]) => k !== 'cmyk' || allowCmyk)
      .map(([k, v]) => swatch('print', `${target}:${k}`, v.name,
        v.stops ? gradient(v.stops) : 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)', value === k)).join('') + '</div>';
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

    pattern: () => {
      const d = current();
      return `<h3>Motif</h3><div class="icons">
        ${noneButton('motif', 'No motif', !d.motif)}
        ${Object.entries(PX.motifs).map(([k, v]) => iconButton('motif', k, v[0], v[1], d.motif?.key === k)).join('')}</div>
        ${d.motif ? printSwatches('motif', d.motif.print) : ''}
        <h3>Repeating pattern</h3><div class="icons">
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
      return `<label class="upload">${icon('upload')} <b>Upload new logo</b><small>PNG, JPG or SVG, max ${C.maxLogoBytes / 1048576} MB. Single-colour printing needs a transparent background.</small>
          <input type="file" id="logoFile" accept="image/png,image/jpeg,image/svg+xml" hidden></label>
        <div class="icons">${noneButton('logo', 'No logo', !l)}
          ${Object.entries(PX.sampleLogos).map(([k, v]) => iconButton('logo', k, k, v, l?.sample === k)).join('')}
          ${l?.src ? `<button class="icon on" title="Your upload"><img src="${esc(l.src)}" alt="Your uploaded logo"></button>` : ''}</div>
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
    const toggle = p.optional
      ? `<button class="wide ${d.enabled ? '' : 'blue'}" data-action="togglePart">${d.enabled ? `${icon('delete')} Remove this part` : `${icon('add')} Add this part (+${money(C.pricing.extraPart)})`}</button>` : '';
    $('tabs').hidden = !d.enabled;
    $('tabs').innerHTML = [['colour', 'Colour', 'palette'], ['pattern', 'Pattern', 'texture'], ['text', 'Text', 'text_fields'], ['logo', 'Logo', 'image']]
      .map(([k, n, i]) => `<button class="${tab === k ? 'on' : ''}" data-action="tab" data-value="${k}">${icon(i)} ${n}</button>`).join('');
    $('tabBody').innerHTML = toggle + (d.enabled ? tabBodies[tab]() : '');
    updateFitWarning();
  }

  function renderSummary() {
    const n = design.variants.texts.length;
    $('qty').value = n || design.quantity;
    $('qty').disabled = !!n;
    $('qty').title = n ? 'Set by the list of different texts' : '';
    $('unitPrice').textContent = money(unitPrice(design));
    $('totalPrice').textContent = money(unitPrice(design) * (n || design.quantity));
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
      const n = d.variants.texts.length || d.quantity;
      sum += unitPrice(d) * n;
      return `<div class="item">${thumb(d, 'ct' + i)}<div><b>${C.model.name}</b><br>${n} × ${money(unitPrice(d))}</div>
        <button data-action="openCart" data-value="${i}">${icon('edit')} Edit copy</button>
        <button data-action="removeCart" data-value="${i}">${icon('delete')} Remove</button></div>`;
    }).join('');
    openModal('Cart', items.length
      ? `${rows}<p class="total">Total: ${money(sum)}</p><p class="hint">Checkout is not part of this prototype.</p>`
      : '<p>Your cart is empty.</p>');
  }

  function showVariants() {
    const v = design.variants;
    const options = C.parts.filter(p => design.parts[p.id].enabled)
      .map(p => `<option value="${p.id}" ${p.id === v.part ? 'selected' : ''}>${p.name}</option>`).join('');
    openModal('Same design, different texts', `
      <label class="field">Part that gets the different texts<select id="variantPart">${options}</select></label>
      <label class="field">One rosette per block. Separate blocks with an empty line (max ${C.maxTextLines} lines each).
        <textarea id="variantText" rows="10" placeholder="BEST&#10;IN&#10;SHOW&#10;&#10;RESERVE&#10;CHAMPION">${esc(v.texts.join('\n\n'))}</textarea></label>
      <button class="wide blue" data-action="applyVariants">Apply</button>
      <p class="hint">Leave the box empty and apply to go back to one text.</p>`);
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
    part: v => { selected = v; changed(); },
    toggleParts: () => { showAll = !showAll; renderParts(); },
    togglePart: () => {
      current().enabled = !current().enabled;
      if (!current().enabled && design.variants.part === selected) design.variants.texts = [];
      changed();
    },
    tab: v => { tab = v; renderEditor(); },
    colourGroup: v => { colourGroup = v; renderEditor(); },
    colour: v => { current().colour = v; changed(); },
    motif: v => { current().motif = v ? { key: v, print: current().motif?.print || 'black', ...offsets } : null; changed(); },
    pattern: v => { current().pattern = v ? { key: v, print: current().pattern?.print || 'black' } : null; changed(); },
    logo: v => {
      const old = current().logo;
      const print = old && old.print !== 'cmyk' ? old.print : 'black';
      current().logo = v ? { sample: v, src: null, size: old?.size || 35, print, ...offsets } : null;
      changed();
    },
    print: v => { const [target, key] = v.split(':'); current()[target].print = key; changed(); },
    bold: () => { current().text.bold = !current().text.bold; changed(); },
    italic: () => { current().text.italic = !current().text.italic; changed(); },
    align: v => { current().text.align = v; changed(); },
    orientation: v => { current().text.orientation = v; changed(); },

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
    addToCart: () => {
      const items = list('px.cart');
      items.push({ design: clone(design) });
      if (write('px.cart', items)) { renderSummary(); toast('Added to cart'); }
    },
    cart: showCart,
    openCart: v => { design = sanitize(list('px.cart')[v]?.design); $('modal').close(); changed(); },
    removeCart: v => { const items = list('px.cart'); items.splice(Number(v), 1); write('px.cart', items); showCart(); renderSummary(); },
    variants: showVariants,
    applyVariants: () => {
      const part = $('variantPart').value;
      const texts = $('variantText').value.split(/\n\s*\n/)
        .map(b => b.trim().split('\n').slice(0, C.maxTextLines).join('\n').slice(0, C.maxTextLength))
        .filter(Boolean).slice(0, 200);
      design.variants = { part, texts };
      if (texts.length) { design.parts[part].text.value = texts[0]; selected = part; }
      $('modal').close();
      changed();
      if (texts.length) toast(`${texts.length} rosettes with different texts. The preview shows the first.`);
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
    if (el.id === 'colourSearch') { colourSearch = el.value; $('colourList').innerHTML = colourSwatches(); return; }
    if (el.id === 'textValue') {
      const lines = el.value.split('\n');
      if (lines.length > C.maxTextLines) el.value = lines.slice(0, C.maxTextLines).join('\n');
      current().text.value = el.value;
      if (design.variants.part === selected && design.variants.texts.length) design.variants.texts[0] = el.value;
      $('textCount').textContent = `${el.value.length} / ${C.maxTextLength}`;
    } else if (el.dataset.text) {
      current().text[el.dataset.text] = el.type === 'range' ? Number(el.value) : el.value;
    } else if (el.id === 'logoSize') {
      current().logo.size = Number(el.value);
    } else return;
    const out = el.parentElement.querySelector('output');
    if (out) out.textContent = el.value;
    renderPreview();
    updateFitWarning();
  });

  document.addEventListener('change', e => {
    const el = e.target;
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
    const target = current();
    const reader = new FileReader();
    reader.onload = () => {
      target.logo = { sample: null, src: reader.result, size: target.logo?.size || 35, print: partInfo(selected).fullColour ? 'cmyk' : 'black', ...offsets };
      changed();
    };
    reader.onerror = () => toast('Could not read the file');
    reader.readAsDataURL(file);
  }

  /* Click a part to select it; drag text, logo or motif to move it. */
  let drag = null;
  $('preview').addEventListener('pointerdown', e => {
    const partEl = e.target.closest('[data-part]');
    if (!partEl) return;
    const id = partEl.dataset.part;
    const item = e.target.closest('.movable');
    selected = id;
    if (item) {
      tab = { text: 'text', logo: 'logo', motif: 'pattern' }[item.dataset.kind];
      const data = design.parts[id][item.dataset.kind];
      const scale = item.parentNode.getScreenCTM();
      drag = { data, kind: item.dataset.kind, id, x: e.clientX, y: e.clientY, dx: data.dx, dy: data.dy, scale: scale.a };
      $('preview').setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    renderParts(); renderEditor(); renderPreview();
  });
  $('preview').addEventListener('pointermove', e => {
    if (!drag) return;
    drag.data.dx = Math.round(drag.dx + (e.clientX - drag.x) / drag.scale);
    drag.data.dy = Math.round(drag.dy + (e.clientY - drag.y) / drag.scale);
    $('preview').querySelector(`.movable[data-part="${drag.id}"][data-kind="${drag.kind}"]`)
      ?.setAttribute('transform', `translate(${drag.data.dx} ${drag.data.dy})`);
  });
  const endDrag = () => { if (drag) { drag = null; renderPreview(); commit(); } };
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
})();
