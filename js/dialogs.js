/* Popups and the price breakdown shared by the rosette and trophy designers.
   Each popup takes plain data and reports back through a callback; buttons inside use data-do. */
(function () {
  const C = PX.config;
  const { $, icon, openModal } = PX.ui;
  const { esc } = PX.render;
  const money = v => `${v.toFixed(2)} ${C.currency}`;
  const quantity = v => Math.min(999, Math.max(1, Math.round(Number(v)) || 1));
  const handlers = {};

  /* Message with an icon, announced by the element's live region. */
  function say(id, message, ok) {
    const el = $(id);
    if (!el) return;
    el.innerHTML = message ? `${icon(ok ? 'check_circle' : 'error')} <span>${esc(message)}</span>` : '';
    el.classList.toggle('ok', !!ok);
  }

  const stepper = (action, id, label, value, min, max) => `<span class="stepper">
      <button type="button" data-do="${action}" data-value="-1" aria-label="Decrease ${label}">${icon('remove')}</button>
      <input type="number" id="${id}" min="${min}" max="${max}" value="${value}" aria-label="${label}">
      <button type="button" data-do="${action}" data-value="1" aria-label="Increase ${label}">${icon('add')}</button></span>`;

  /* ---------- prices ---------- */

  /* product and printing are totals for all pieces, excluding tax. */
  function totals(product, printing) {
    const net = product + printing;
    const tax = Math.round(Math.round(net * 100) * C.pricing.taxRate) / 100; // in whole cents, so halves round up
    return { product, printing, net, tax, total: net + tax };
  }

  function renderPrices(p, pieces) {
    $('totalPrice').textContent = money(p.total);
    $('priceLines').innerHTML = [
      [`Product price × ${pieces}`, money(p.product)],
      [`Printing price × ${pieces}`, money(p.printing)],
      ['Total price, excl. tax', money(p.net)],
      ['Tax', `${money(p.tax)} (${C.pricing.taxRate * 100}%)`],
      ['Total price', money(p.total)]
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }

  function togglePrices(open) {
    $('priceInfo').hidden = !open;
    $('priceInfoBtn').setAttribute('aria-expanded', open);
  }
  handlers.priceInfo = () => togglePrices($('priceInfo').hidden);

  /* ---------- add to cart ---------- */

  let cart = null;

  /* options: [{ id, name, values }] shown as dropdowns; specs: [[label, value]] read-back; colours: [{ name, background }] */
  function addToCart(setup) {
    cart = setup;
    const { options = [], choices = {}, specs = [], colours, price } = setup;
    openModal('Add to cart', `<div class="cart-form">
      ${specs.length ? `<dl class="specs">${specs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      ${options.map(o => `<label class="field">${o.name}<select data-choice="${o.id}">${o.values.map(v =>
        `<option ${v === choices[o.id] ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}
      <p class="legend">Used colours (${colours.length})</p>
      <ul class="inks">${colours.map(c => `<li><i style="background:${c.background}"></i>${esc(c.name)}</li>`).join('')}</ul>
      <div class="modal-foot"><div><strong class="price-lg">${money(price.total)}</strong><small>Excl. tax: ${money(price.net)}</small></div>
        <button type="button" class="primary" data-do="confirmCart">Add to cart</button></div></div>`);
  }
  handlers.confirmCart = () => {
    const chosen = {};
    for (const el of document.querySelectorAll('[data-choice]')) chosen[el.dataset.choice] = el.value;
    $('modal').close();
    cart.onConfirm(chosen);
  };

  /* ---------- different texts ---------- */

  let texts = null; // the popup's setup; texts.rows is the draft
  // Rows are single-line fields: " / " stands for a line break.
  const toField = text => text.replace(/\n/g, ' / ');
  const cleanText = value => value.replace(/\r\n?/g, '\n').split(/ \/ |\n/).map(l => l.trim()).slice(0, texts.maxLines).join('\n').trim().slice(0, texts.maxLength);

  /* rows: [{ text, qty, size? }]; sizes: cm values for a Size column; locked: the first text is edited in the Text tab */
  function showTexts(setup) {
    texts = { ...setup, rows: setup.rows.map(r => ({ ...r })) };
    openModal('Save design with multiple texts', `<div class="texts-form ${texts.sizes ? 'with-size' : ''}">
      <p class="hint">${esc(texts.hint)} Up to ${texts.maxLines} lines each; type “ / ” between words to start a new line.</p>
      <table><thead><tr><th scope="col">Texts</th>${texts.sizes ? '<th scope="col">Size</th>' : ''}<th scope="col">Quantity</th><th scope="col">Actions</th></tr></thead><tbody id="textRows"></tbody></table>
      <div class="right"><button type="button" class="btn" data-do="addText">${icon('add')} Add more</button></div>
      <label class="upload">${icon('upload')} <b>Upload CSV file here</b><small>Columns: text, quantity${texts.sizes ? ', size in cm' : ''}. Max 1 MB. ${texts.locked ? 'The file replaces the rows below the first.' : 'The file replaces all rows.'}</small>
        <input type="file" id="csvFile" accept=".csv,text/csv" class="sr-only" aria-describedby="csvStatus"></label>
      <p class="field-error" id="csvStatus" role="status"></p>
      <label class="check"><input type="checkbox" id="textsConfirm" aria-describedby="textsError"><span>Please confirm that we will place the texts in the best way. Otherwise, you need to design all of them.</span></label>
      <p class="field-error" id="textsError" role="alert"></p>
      <div class="modal-foot"><button type="button" class="btn" data-do="downloadCsv">${icon('download')} Download CSV</button>
        <button type="button" class="btn blue" data-do="submitTexts">Submit</button></div></div>`);
    renderTexts();
  }

  function renderTexts() {
    $('textRows').innerHTML = texts.rows.map((x, i) => `<tr>
      <td><input type="text" data-text-row="${i}" data-key="text" value="${esc(toField(x.text))}" aria-label="Text ${i + 1}" ${i === 0 && texts.locked ? 'readonly title="Edit this text in the Text tab"' : ''}></td>
      ${texts.sizes ? `<td><select data-text-row="${i}" data-key="size" aria-label="Size ${i + 1}">${texts.sizes.map(s => `<option value="${s}" ${s === x.size ? 'selected' : ''}>${s} cm</option>`).join('')}</select></td>` : ''}
      <td><input type="number" data-text-row="${i}" data-key="qty" min="1" max="999" value="${x.qty}" aria-label="Quantity ${i + 1}"></td>
      <td>${i ? `<button type="button" class="icon-btn" data-do="deleteText" data-value="${i}" title="Delete" aria-label="Delete text ${i + 1}">${icon('delete')}</button>` : ''}</td></tr>`).join('');
  }

  function textsError(message) {
    say('textsError', message);
    $('textsConfirm').setAttribute('aria-invalid', !!message);
  }

  handlers.addText = () => {
    if (texts.rows.length >= texts.maxRows) return say('csvStatus', `You can add up to ${texts.maxRows} texts.`);
    texts.rows.push({ text: '', qty: 1, ...(texts.sizes && { size: texts.rows[0].size }) });
    renderTexts();
    $('textRows').lastElementChild.querySelector('input').focus();
  };
  handlers.deleteText = v => {
    texts.rows.splice(Number(v), 1);
    renderTexts();
    $('textRows').lastElementChild.querySelector('input').focus();
  };
  handlers.submitTexts = () => {
    const rows = texts.rows.map(x => ({ ...x, text: cleanText(x.text) })).filter(x => x.text);
    if (rows.length > 1 && !$('textsConfirm').checked) {
      textsError('Tick the box to confirm before you submit.');
      $('textsConfirm').focus();
      return;
    }
    $('modal').close();
    // One text left: rows is empty and `single` carries its quantity and size.
    texts.onSubmit(rows.length > 1 ? rows : [], { ...texts.rows[0], ...rows[0] });
  };

  /* Reads comma, semicolon or tab separated text with quoted cells. */
  function parseCsv(source) {
    const first = source.split('\n')[0];
    const sep = [';', '\t', ','].find(c => first.includes(c)) || ',';
    const rows = [[]];
    let cell = '', quoted = false;
    const endCell = () => { rows[rows.length - 1].push(cell); cell = ''; };
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (quoted) {
        if (c === '"' && source[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && !cell) quoted = true;
      else if (c === sep) endCell();
      else if (c === '\n') { endCell(); rows.push([]); }
      else cell += c;
    }
    endCell();
    return rows;
  }

  async function uploadCsv(file) {
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) return say('csvStatus', 'Choose a file that ends in .csv.');
    if (file.size > 1048576) return say('csvStatus', `${file.name} is larger than 1 MB. Choose a smaller file.`);
    const target = texts;
    const bytes = await file.arrayBuffer();
    if (target !== texts || !$('textRows')) return; // the popup was closed meanwhile
    let source;
    // Excel may save CSV files in the Windows encoding instead of UTF-8.
    try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { source = new TextDecoder('windows-1252').decode(bytes); }
    let rows = parseCsv(source.replace(/\r\n?/g, '\n')).map(c => {
      const row = { text: cleanText(c[0] || ''), qty: quantity(c[1]) };
      if (texts.sizes) row.size = texts.sizes.includes(parseInt(c[2], 10)) ? parseInt(c[2], 10) : texts.rows[0].size;
      return row;
    }).filter(x => x.text);
    if (/^texts?$/i.test(rows[0]?.text || '')) rows.shift();
    if (!rows.length) return say('csvStatus', 'No texts were found. Put one text per row in the first column.');
    if (texts.locked) {
      const same = rows[0].text === cleanText(texts.rows[0].text);
      rows = [same ? { ...rows[0], text: texts.rows[0].text } : texts.rows[0], ...rows.slice(same ? 1 : 0)];
    }
    texts.rows = rows.slice(0, texts.maxRows);
    renderTexts();
    if (rows.length > texts.maxRows) say('csvStatus', `Only the first ${texts.maxRows} texts were added.`);
    else say('csvStatus', `${file.name} was added.`, true);
  }

  handlers.downloadCsv = () => {
    const cell = t => `"${String(t).replace(/"/g, '""')}"`;
    const head = ['Text', 'Quantity', ...(texts.sizes ? ['Size (cm)'] : [])];
    const body = texts.rows.map(x => [x.text, x.qty, ...(texts.sizes ? [x.size] : [])]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...body].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = texts.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /* ---------- upload image ---------- */

  const MAX_COLOURS = 16;
  let upload = null;

  const uploadField = help => `<label class="upload">${icon('upload')} <b>Upload new logo</b><small>PNG, JPG or SVG, max ${C.maxLogoBytes / 1048576} MB. ${help}</small>
      <input type="file" id="logoFile" accept="image/png,image/jpeg,image/svg+xml" class="sr-only" aria-describedby="logoError"></label>
    <p class="field-error" id="logoError" role="status"></p>`;

  /* setup: fullColour, reason (why the original is unavailable), onPlace({ src, description }) */
  function uploadImage(file, setup) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) return say('logoError', 'Choose a PNG, JPG or SVG file.');
    if (file.size > C.maxLogoBytes) return say('logoError', `${file.name} is larger than ${C.maxLogoBytes / 1048576} MB. Choose a smaller file.`);
    say('logoError', '');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const pixels = await PX.image.load(reader.result);
        upload = { ...setup, src: reader.result, pixels, description: '' };
      } catch { return say('logoError', `${file.name} could not be read. Choose another file.`); }
      showUpload();
    };
    reader.onerror = () => say('logoError', `${file.name} could not be read. Choose another file.`);
    reader.readAsDataURL(file);
  }

  function showUpload() {
    const card = (action, name, title, text, disabled) => `<button type="button" class="choice" data-do="${action}" ${disabled ? 'disabled' : ''}>
      <span class="tile">${icon(name)}</span><span><b>${title}</b><small>${text}</small></span>${icon('chevron_right')}</button>`;
    openModal('Upload image', `<div class="upload-form">
      <label class="field">Image description (optional)<input type="text" id="imageDescription" maxlength="100" placeholder="Enter a short description"></label>
      <p class="legend">How would you like to use this image?</p>
      ${card('convertImage', 'palette', 'Convert image to single / multi colour', 'Customise the image by converting it into a single solid colour or a limited set of colours.')}
      ${card('originalImage', 'image', 'Original image', upload.fullColour
        ? 'Keep the image exactly as uploaded with all its original colours intact.' : esc(upload.reason), !upload.fullColour)}</div>`);
    $('modalTitle').insertAdjacentHTML('afterbegin', `<span class="tile">${icon('upload')}</span>`);
  }

  handlers.convertImage = () => {
    Object.assign(upload, { cleared: null, reduce: false, count: MAX_COLOURS });
    const radio = (value, title, text) => `<label class="option"><input type="radio" name="removal" value="${value}"><span><b>${title}</b><small>${text}</small></span></label>`;
    openModal('Convert image colour', `<div class="convert-form">
      <div class="convert-body">
        <div class="checker"><img id="convertPreview" alt="${esc(upload.description || 'Preview of your image')}"></div>
        <div><fieldset><legend class="sr-only">Remove part of the image</legend>
          ${radio('background', 'Remove image background', 'Give your image a transparent background.')}
          ${radio('white', 'Remove all white', 'This option is ideal if you are designing on a white product.')}</fieldset>
          <button type="button" class="btn block" id="removeBtn" data-do="removeAndPreview" disabled>Remove &amp; preview</button>
          <div class="option">
            <div><label for="reduceColours"><b>Convert to colour count</b></label> <span class="tag" id="colourCount">${MAX_COLOURS}</span>
              <button type="button" class="tip" aria-label="About colour count" aria-describedby="countTip">${icon('info')}<span role="tooltip" id="countTip">The image keeps at most this many colours.</span></button>
              <small id="reduceHelp">${upload.fullColour ? 'Colour detection will be based on the image frame.' : 'Not available: this prints in one colour. Everything that is not transparent is printed.'}</small>
              <div id="countStepper" hidden>${stepper('colourStep', 'colourCountInput', 'colour count', MAX_COLOURS, 1, MAX_COLOURS)}</div></div>
            <input type="checkbox" role="switch" id="reduceColours" aria-describedby="reduceHelp" ${upload.fullColour ? '' : 'disabled'}></div>
        </div>
      </div>
      <div class="modal-foot end"><button type="button" class="btn outline" data-do="closeDialog">Cancel</button><button type="button" class="btn blue" id="applyImage" data-do="applyImage">Apply</button></div></div>`);
    renderConvert();
  };

  function renderConvert() {
    const base = upload.cleared || upload.pixels;
    upload.result = PX.image.toUrl(upload.reduce ? PX.image.reduceColours(base, upload.count) : base);
    $('convertPreview').src = upload.result;
    $('colourCount').textContent = upload.count;
    $('colourCountInput').value = upload.count;
    $('countStepper').hidden = !upload.reduce;
    const [less, more] = $('countStepper').querySelectorAll('button');
    less.disabled = upload.count <= 1;
    more.disabled = upload.count >= MAX_COLOURS;
    // One-colour printing can use an image that is already transparent as it is.
    $('applyImage').disabled = upload.fullColour && !upload.cleared && !upload.reduce;
  }

  function setColourCount(value) {
    upload.count = Math.min(MAX_COLOURS, Math.max(1, Math.round(value) || 1));
    renderConvert();
  }

  function place(src) {
    $('modal').close();
    upload.onPlace({ src, description: upload.description.trim() });
  }
  handlers.originalImage = () => place(upload.src);
  handlers.applyImage = () => place(upload.result);
  handlers.colourStep = v => setColourCount(upload.count + Number(v));
  handlers.closeDialog = () => $('modal').close();
  handlers.removeAndPreview = () => {
    const mode = document.querySelector('[name=removal]:checked')?.value;
    if (!mode) return;
    upload.cleared = mode === 'white' ? PX.image.removeWhite(upload.pixels) : PX.image.removeBackground(upload.pixels);
    renderConvert();
  };

  /* ---------- events ---------- */

  document.addEventListener('click', e => {
    if (!e.target.closest('#priceInfo, #priceInfoBtn')) togglePrices(false);
    if (e.target === $('modal')) return $('modal').close(); // the backdrop
    const el = e.target.closest('[data-do]');
    if (el && !el.disabled) handlers[el.dataset.do]?.(el.dataset.value);
  });

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'imageDescription') upload.description = el.value;
    else if (el.dataset.textRow) {
      const row = texts.rows[el.dataset.textRow], key = el.dataset.key;
      row[key] = key === 'qty' ? quantity(el.value) : key === 'size' ? Number(el.value) : el.value.split(' / ').join('\n');
    }
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.textRow) {
      const row = texts.rows[el.dataset.textRow];
      if (el.dataset.key === 'qty') el.value = row.qty;
      if (el.dataset.key === 'text' && !el.readOnly) { row.text = cleanText(row.text); el.value = toField(row.text); }
    } else if (el.id === 'textsConfirm') textsError('');
    else if (el.id === 'csvFile') { uploadCsv(el.files[0]); el.value = ''; }
    else if (el.name === 'removal') $('removeBtn').disabled = false;
    else if (el.id === 'reduceColours') { upload.reduce = el.checked; renderConvert(); }
    else if (el.id === 'colourCountInput') setColourCount(Number(el.value));
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('priceInfo').hidden) { togglePrices(false); $('priceInfoBtn').focus(); }
    // Tabs: arrow keys, Home and End. Choosing a tab redraws the list, so focus is set afterwards.
    const tab = e.target.closest('[role=tab]');
    if (!tab) return;
    const all = [...tab.parentElement.children], i = all.indexOf(tab), n = all.length;
    const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const list = tab.parentElement;
    all[next].click();
    list.children[next].focus();
  });

  const tabButtons = (tabs, current) => tabs.map(([key, name, symbol]) =>
    `<button type="button" role="tab" aria-selected="${key === current}" aria-controls="tabBody" tabindex="${key === current ? 0 : -1}" class="${key === current ? 'on' : ''}" data-action="tab" data-value="${key}">${icon(symbol)} ${name}</button>`).join('');

  PX.dialogs = { money, quantity, totals, renderPrices, addToCart, showTexts, uploadField, uploadImage, tabButtons };
})();
