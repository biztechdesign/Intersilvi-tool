/* Turns a design (plain data) into a standalone SVG string.
   The same output is used for the preview, thumbnails and PNG download. */
(function () {
  const C = PX.config;
  const CX = 300, CY = 232;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const part = id => C.parts.find(p => p.id === id);
  const measure = document.createElement('canvas').getContext('2d');

  function shade(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const mix = v => Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount);
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => mix(v).toString(16).padStart(2, '0')).join('');
  }

  const isMetallic = hex => C.metallics.some(m => m[1] === hex);

  function satin(id, colour) {
    const s = isMetallic(colour) ? [-0.35, 0.6, -0.1, 0.45, -0.3] : [-0.22, 0.14, -0.04, 0.1, -0.2];
    return `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0.15">` +
      s.map((a, i) => `<stop offset="${i / (s.length - 1)}" stop-color="${shade(colour, a)}"/>`).join('') + '</linearGradient>';
  }

  /* Pleated ring: alternating light and dark wedges with a scalloped edge. */
  function ring(r, colour) {
    const n = Math.round(r / 4.2);
    const pt = (a, rad) => `${(CX + Math.cos(a) * rad).toFixed(1)} ${(CY + Math.sin(a) * rad).toFixed(1)}`;
    let out = '';
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, m = (a + b) / 2;
      out += `<path d="M${CX} ${CY}L${pt(a, r - 7)}Q${pt(m, r + 7)} ${pt(b, r - 7)}Z" fill="${shade(colour, i % 2 ? 0.1 : -0.1)}"/>`;
      out += `<path d="M${CX} ${CY}L${pt(a, r - 7)}L${pt(a + (b - a) * 0.22, r - 3)}Z" fill="${shade(colour, -0.3)}"/>`;
    }
    return out;
  }

  function partShape(p, colour, uid) {
    if (p.type === 'ring') return ring(p.radius, colour);
    if (p.type === 'disc') {
      return `<circle cx="${CX}" cy="${CY}" r="${p.radius}" fill="url(#${uid}-f-${p.id})" stroke="${shade(colour, -0.35)}" stroke-width="3"/>`;
    }
    return `<path d="${p.shape}" fill="url(#${uid}-f-${p.id})" stroke="${shade(colour, -0.3)}" stroke-width="1.5"/>`;
  }

  function clipFor(p, uid) {
    const shape = p.type === 'ring' || p.type === 'disc'
      ? `<circle cx="${CX}" cy="${CY}" r="${p.radius - 4}"/>`
      : `<path d="${p.shape}"/>`;
    return `<clipPath id="${uid}-c-${p.id}">${shape}</clipPath>`;
  }

  const paint = (colour, uid) => colour === 'cmyk' ? '#141414' : `url(#${uid}-p-${colour})`;

  function motifSvg(m, x, y, size, uid, active) {
    const k = size / 100;
    return `<g transform="translate(${x} ${y}) rotate(${m.rotate}) scale(${m.flipX ? -k : k} ${m.flipY ? -k : k}) translate(-50 -50)" fill="${paint(m.print, uid)}">${PX.motifs[m.key][1]}` +
      (active ? '<rect x="-4" y="-4" width="108" height="108" fill="none" stroke="#1E3A78" stroke-width="3" stroke-dasharray="8 6"/>' : '') + '</g>';
  }

  /* All motifs of a part start from the same spot; each has its own offset. */
  const motifsSvg = (p, d, x, y, size, uid, active) =>
    d.motifs.map((m, i) => movable('motif', p.id, m, motifSvg(m, x, y, size, uid, m === active), i)).join('');

  function logoSvg(logo, x, y, size, uid, maskId) {
    const left = x - size / 2, top = y - size / 2;
    if (logo.src) {
      const img = `<image href="${esc(logo.src)}" x="${left}" y="${top}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/>`;
      if (logo.print === 'cmyk') return img;
      // Single-colour print: use the logo's transparency as a stencil.
      return `<mask id="${maskId}" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="${left}" y="${top}" width="${size}" height="${size}">${img}</mask>` +
        `<rect x="${left}" y="${top}" width="${size}" height="${size}" fill="${paint(logo.print, uid)}" mask="url(#${maskId})"/>`;
    }
    return `<g transform="translate(${left} ${top}) scale(${size / 100})" fill="${paint(logo.print, uid)}">${PX.sampleLogos[logo.sample]}</g>`;
  }

  /* Largest size (up to the requested one) at which the widest line still fits. */
  function fitText(t, maxWidth) {
    const lines = t.value.split('\n');
    const wanted = t.size * C.unitsPerMm;
    measure.font = `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}100px "${t.font}"`;
    const widest = Math.max(1, ...lines.map(l => measure.measureText(l).width));
    const size = Math.min(wanted, maxWidth / widest * 100);
    return { lines, size, shrunk: size < wanted - 0.5 };
  }

  const textAttrs = (t, size, uid) =>
    `font-family="${esc(t.font)}" font-size="${size.toFixed(1)}" font-weight="${t.bold ? 700 : 400}" font-style="${t.italic ? 'italic' : 'normal'}" fill="${paint(t.print, uid)}"`;

  function movable(kind, partId, offset, inner, index) {
    return `<g class="movable" data-part="${partId}" data-kind="${kind}"${index === undefined ? '' : ` data-index="${index}"`} transform="translate(${offset.dx} ${offset.dy})">${inner}</g>`;
  }

  /* Rings: text follows an arc, logo and motif sit at the bottom of the band. */
  function ringContent(p, d, uid, active) {
    let out = '';
    const band = 38;
    const t = d.text;
    if (t.value.trim()) {
      const r = p.arcRadius;
      const line = t.value.replace(/\n+/g, ' ');
      const fit = fitText({ ...t, value: line }, r * Math.PI * 0.9);
      const id = `${uid}-a-${p.id}`;
      out += movable('text', p.id, t,
        `<g transform="rotate(${t.rotate} ${CX} ${CY})"><path id="${id}" d="M${CX - r} ${CY}A${r} ${r} 0 0 1 ${CX + r} ${CY}" fill="none"/>` +
        `<text ${textAttrs(t, Math.min(fit.size, band), uid)} text-anchor="middle" dominant-baseline="central"><textPath href="#${id}" startOffset="50%">${esc(line)}</textPath></text></g>`);
    }
    const y = CY + p.arcRadius;
    if (d.logo) out += movable('logo', p.id, d.logo, logoSvg(d.logo, CX, y, Math.min(d.logo.size * C.unitsPerMm, band), uid, `${uid}-m-${p.id}`));
    out += motifsSvg(p, d, d.logo ? CX + 45 : CX, y - (d.logo ? 8 : 0), band, uid, active);
    return out;
  }

  /* Disc, ribbons and bands: logo, text and motif stacked and centred in the part's box. */
  function boxContent(p, d, uid, active) {
    const box = p.type === 'disc' ? { x: CX, y: CY, w: 140, h: 150 } : p.box;
    const horizontalPart = box.w > box.h;
    const t = d.text;
    const items = [];

    if (d.logo) {
      const size = Math.min(d.logo.size * C.unitsPerMm, box.w * 1.1, box.h);
      items.push({ kind: 'logo', data: d.logo, h: size, draw: (x, y) => logoSvg(d.logo, x, y, size, uid, `${uid}-m-${p.id}`) });
    }
    if (t.value.trim()) {
      const vertical = t.orientation === 'vertical';
      const fit = fitText(t, vertical ? box.h * 0.8 : box.w);
      const lh = fit.size * 1.15;
      const block = lh * fit.lines.length;
      const width = Math.max(...fit.lines.map(l => (measure.measureText(l).width / 100) * fit.size));
      const h = vertical ? width : block;
      items.push({
        kind: 'text', data: t, h,
        draw: (x, y) => {
          const anchor = { left: 'start', center: 'middle', right: 'end' }[t.align];
          const span = vertical ? width : box.w;
          const tx = x + (t.align === 'left' ? -span / 2 : t.align === 'right' ? span / 2 : 0);
          const angle = t.rotate + (vertical ? -90 : 0);
          return `<g transform="rotate(${angle} ${x} ${y})"><text ${textAttrs(t, fit.size, uid)} text-anchor="${anchor}">` +
            fit.lines.map((l, i) => `<tspan x="${tx}" y="${(y - block / 2 + lh * i + lh * 0.76).toFixed(1)}">${esc(l) || ' '}</tspan>`).join('') +
            '</text></g>';
        }
      });
    }
    if (d.motifs.length) {
      const size = Math.min(box.w * 0.6, box.h * 0.8, 90);
      items.push({ kind: 'motif', h: size, draw: (x, y) => motifsSvg(p, d, x, y, size, uid, active) });
    }
    if (!items.length) return '';

    const gap = horizontalPart ? 4 : p.type === 'disc' ? 2 : 36;
    const total = items.reduce((s, i) => s + i.h, 0) + gap * (items.length - 1);
    const k = Math.min(1, box.h / total);
    let y = box.y - total / 2;
    const placed = items.map(item => {
      const cy = y + item.h / 2;
      y += item.h + gap;
      const drawn = item.draw(box.x, cy);
      return item.kind === 'motif' ? drawn : movable(item.kind, p.id, item.data, drawn);
    }).join('');
    return k < 1 ? `<g transform="translate(${box.x} ${box.y}) scale(${k.toFixed(3)}) translate(${-box.x} ${-box.y})">${placed}</g>` : placed;
  }

  function tiled(p, d, uid) {
    if (!d.pattern) return '';
    return `<rect x="0" y="0" width="600" height="1240" fill="url(#${uid}-t-${p.id})" opacity="0.8" clip-path="url(#${uid}-c-${p.id})" pointer-events="none"/>`;
  }

  /* options: uid (unique id prefix), selected (part id to outline), motif (motif object to outline) */
  function svg(design, options = {}) {
    const uid = options.uid || 'px';
    let defs = '', body = '';

    for (const [key, v] of Object.entries(C.printColours)) {
      if (!v.stops) continue;
      defs += `<linearGradient id="${uid}-p-${key}" x1="0" x2="1" y1="0" y2="1">` +
        v.stops.map((c, i) => `<stop offset="${i / 2}" stop-color="${c}"/>`).join('') + '</linearGradient>';
    }

    for (const id of C.drawOrder) {
      const p = part(id), d = design.parts[id];
      if (!d.enabled) continue;
      defs += satin(`${uid}-f-${id}`, d.colour) + clipFor(p, uid);
      if (d.pattern) {
        // Plain fill rather than a gradient: gradients do not resolve inside tiles.
        const ink = C.printColours[d.pattern.print].stops[d.pattern.print === 'black' ? 0 : 1];
        defs += `<pattern id="${uid}-t-${id}" patternUnits="userSpaceOnUse" width="60" height="60">` +
          `<g transform="scale(0.6)" fill="${ink}">${PX.patterns[d.pattern.key][1]}</g></pattern>`;
      }
      const content = p.type === 'ring' ? ringContent(p, d, uid, options.motif) : boxContent(p, d, uid, options.motif);
      body += `<g class="part" data-part="${id}">${partShape(p, d.colour, uid)}${tiled(p, d, uid)}${content}</g>`;
    }

    if (options.selected && design.parts[options.selected].enabled) {
      const p = part(options.selected);
      const style = 'fill="none" stroke="#1E3A78" stroke-width="4" stroke-dasharray="12 8" pointer-events="none"';
      body += p.radius ? `<circle cx="${CX}" cy="${CY}" r="${p.radius + 3}" ${style}/>` : `<path d="${p.shape}" ${style}/>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 1240" width="600" height="1240"><defs>${defs}</defs>${body}</svg>`;
  }

  /* Small icon of one part, cropped to its shape. */
  function partThumb(p, colour) {
    const uid = 'th-' + p.id;
    const view = p.radius ? `${CX - 220} ${CY - 220} 440 440`
      : p.type === 'bow' ? '150 385 300 240'
      : p.type === 'band' ? `140 ${p.box.y - 160} 320 320`
      : p.id.startsWith('back') ? (p.id === 'backL' ? '-300 230 880 880' : '20 230 880 880')
      : '-180 240 960 960';
    return `<svg viewBox="${view}" aria-hidden="true"><defs>${satin(`${uid}-f-${p.id}`, colour)}</defs>${partShape(p, colour, uid)}</svg>`;
  }

  PX.render = { svg, partThumb, fitText, esc };
})();
