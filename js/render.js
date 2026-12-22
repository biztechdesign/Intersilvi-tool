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

  const isGlitter = hex => C.glitters.some(g => g[1] === hex);
  const RAINBOW = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'];

  function satin(id, colour) {
    if (colour === C.rainbow) {
      return `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0.15">` +
        RAINBOW.map((c, i) => `<stop offset="${i / (RAINBOW.length - 1)}" stop-color="${c}"/>`).join('') + '</linearGradient>';
    }
    const s = isGlitter(colour) ? [-0.35, 0.6, -0.1, 0.45, -0.3] : [-0.22, 0.14, -0.04, 0.1, -0.2];
    return `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0.15">` +
      s.map((a, i) => `<stop offset="${i / (s.length - 1)}" stop-color="${shade(colour, a)}"/>`).join('') + '</linearGradient>';
  }

  /* Sparkles drawn over glitter parts: a fixed scatter of light and dark specks. */
  const sparkles = (() => {
    let out = '', seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
      out += `<circle cx="${(rnd() * 30).toFixed(1)}" cy="${(rnd() * 30).toFixed(1)}" r="${(0.5 + rnd() * 0.9).toFixed(2)}" fill="${i % 3 ? '#fff' : '#000'}" fill-opacity="${i % 3 ? 0.75 : 0.3}"/>`;
    }
    return out;
  })();
  const glitterDefs = uid => `<pattern id="${uid}-glitter" patternUnits="userSpaceOnUse" width="30" height="30">${sparkles}</pattern>`;

  /* Pleated ring: alternating light and dark wedges with a scalloped edge. */
  function ring(r, colour) {
    const n = Math.round(r / 4.2);
    const rainbow = colour === C.rainbow;
    const pt = (a, rad) => `${(CX + Math.cos(a) * rad).toFixed(1)} ${(CY + Math.sin(a) * rad).toFixed(1)}`;
    let out = '';
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, m = (a + b) / 2;
      const base = rainbow ? RAINBOW[Math.floor(i / n * RAINBOW.length)] : colour;
      out += `<path d="M${CX} ${CY}L${pt(a, r - 7)}Q${pt(m, r + 7)} ${pt(b, r - 7)}Z" fill="${shade(base, i % 2 ? 0.1 : -0.1)}"/>`;
      out += `<path d="M${CX} ${CY}L${pt(a, r - 7)}L${pt(a + (b - a) * 0.22, r - 3)}Z" fill="${shade(base, -0.3)}"/>`;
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

  /* Everything printed on a part uses the part's one ink: a metallic or black, or a CMYK colour on the centre disc. */
  const inkFill = (d, uid) => d.ink === 'cmyk' ? d.cmyk : `url(#${uid}-p-${d.ink})`;
  const inkPlain = d => d.ink === 'cmyk' ? d.cmyk : C.printColours[d.ink].stops[d.ink === 'black' ? 0 : 1];

  /* Default motif size for a part, in millimetres. */
  function motifMm(p) {
    if (p.type === 'ring') return Math.round(38 / C.unitsPerMm);
    const box = p.type === 'disc' ? { w: 140, h: 150 } : p.box;
    return Math.round(Math.min(box.w * 0.6, box.h * 0.8, 90) / C.unitsPerMm);
  }

  function motifSvg(m, x, y, fill) {
    const k = m.size * C.unitsPerMm / 100;
    return `<g transform="translate(${x} ${y}) rotate(${m.rotate}) scale(${m.flipX ? -k : k} ${m.flipY ? -k : k}) translate(-50 -50)" fill="${fill}">${PX.motifs[m.key][1]}</g>`;
  }

  /* All motifs of a part start from the same spot; each has its own offset. */
  const motifsSvg = (p, d, x, y, uid) =>
    d.motifs.map((m, i) => movable('motif', p.id, m, motifSvg(m, x, y, inkFill(d, uid)), i)).join('');

  function logoSvg(d, x, y, size, uid, maskId) {
    const logo = d.logo, fill = inkFill(d, uid);
    const left = x - size / 2, top = y - size / 2;
    let art;
    if (logo.src) {
      const img = `<image href="${esc(logo.src)}" x="${left}" y="${top}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/>`;
      // One colour: use the logo's transparency as a stencil.
      art = d.ink === 'cmyk' && logo.original ? img
        : `<mask id="${maskId}" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="${left}" y="${top}" width="${size}" height="${size}">${img}</mask>` +
          `<rect x="${left}" y="${top}" width="${size}" height="${size}" fill="${fill}" mask="url(#${maskId})"/>`;
    } else {
      art = `<g transform="translate(${left} ${top}) scale(${size / 100})" fill="${fill}">${PX.sampleLogos[logo.sample]}</g>`;
    }
    return `<g transform="translate(${x} ${y}) rotate(${logo.rotate || 0}) scale(${logo.flipX ? -1 : 1} ${logo.flipY ? -1 : 1}) translate(${-x} ${-y})">${art}</g>`;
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

  /* Splits a line into the letters a reader sees, so accents and emoji stay whole. */
  const segmenter = window.Intl?.Segmenter ? new Intl.Segmenter() : null;
  const letters = line => segmenter ? [...segmenter.segment(line.normalize('NFC'))].map(s => s.segment) : Array.from(line.normalize('NFC'));

  /* Stacked text: upright letters below each other, one column per line of text.
     Row heights and column gaps are in font sizes. Shrinks to fit the part like fitText. */
  const STACK_ROW = 1.1, STACK_SPACE = 0.6, STACK_GAP = 0.3;
  function fitStacked(t, box, room = box.h * 0.8) {
    const wanted = t.size * C.unitsPerMm;
    measure.font = `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}100px "${t.font}"`;
    const columns = t.value.split('\n').map(line => {
      let height = 0, width = 0;
      const rows = letters(line).map(char => {
        const row = { char, top: height, space: !char.trim() };
        height += row.space ? STACK_SPACE : STACK_ROW;
        width = Math.max(width, measure.measureText(char).width / 100);
        return row;
      });
      return { rows, height, width };
    });
    const height = Math.max(0.01, ...columns.map(c => c.height));
    const width = Math.max(0.01, columns.reduce((s, c) => s + c.width, 0) + STACK_GAP * (columns.length - 1));
    const size = Math.min(wanted, room / height, box.w / width);
    return { columns, size, height: height * size, width: width * size, shrunk: size < wanted - 0.5 };
  }

  /* The box items are placed in, and the gap between them. */
  const boxOf = p => p.type === 'disc' ? { x: CX, y: CY, w: 140, h: 150 } : p.box;
  const gapOf = p => boxOf(p).w > boxOf(p).h ? 4 : p.type === 'disc' ? 2 : 36;
  const logoHeight = (p, d) => Math.min(d.logo.size * C.unitsPerMm, boxOf(p).w * 1.1, boxOf(p).h);

  /* The rosette covers the top of the centre ribbon: the first height that can be seen. */
  const visibleTop = p => {
    const top = p.box.y - p.box.h / 2;
    return p.type === 'ribbon' ? Math.max(top, CY + part('outer').radius + 8) : top;
  };

  /* Fits stacked text i of a part. Text 1 leaves room for the logo and motifs it is stacked with. */
  function fitStackedOn(p, d, i) {
    const box = boxOf(p);
    if (i || p.type !== 'ribbon') return fitStacked(d.texts[i], box);
    const others = (d.logo ? logoHeight(p, d) + gapOf(p) : 0) + (d.motifs.length ? motifMm(p) * C.unitsPerMm + gapOf(p) : 0);
    const room = box.y + box.h / 2 - visibleTop(p) - others;
    return fitStacked(d.texts[i], box, Math.min(box.h * 0.8, Math.max(box.h * 0.3, room)));
  }

  const textAttrs = (t, size, fill) =>
    `font-family="${esc(t.font)}" font-size="${size.toFixed(1)}" font-weight="${t.bold ? 700 : 400}" font-style="${t.italic ? 'italic' : 'normal'}" fill="${fill}"`;

  function movable(kind, partId, offset, inner, index) {
    return `<g class="movable" data-part="${partId}" data-kind="${kind}"${index === undefined ? '' : ` data-index="${index}"`} transform="translate(${offset.dx} ${offset.dy})">${inner}</g>`;
  }

  /* Rings: text follows an arc, logo and motif sit at the bottom of the band. */
  function ringContent(p, d, uid) {
    let out = '';
    const band = 38;
    d.texts.forEach((t, i) => {
      if (!t.value.trim()) return;
      const r = p.arcRadius;
      const line = t.value.replace(/\n+/g, ' ');
      const fit = fitText({ ...t, value: line }, r * Math.PI * 0.9);
      const id = `${uid}-a-${p.id}-${i}`;
      out += movable('text', p.id, t,
        `<g transform="rotate(${t.rotate} ${CX} ${CY})"><path id="${id}" d="M${CX - r} ${CY}A${r} ${r} 0 0 1 ${CX + r} ${CY}" fill="none"/>` +
        `<text ${textAttrs(t, Math.min(fit.size, band), inkFill(d, uid))} text-anchor="middle" dominant-baseline="central"><textPath href="#${id}" startOffset="50%">${esc(line)}</textPath></text></g>`, i);
    });
    const y = CY + p.arcRadius;
    if (d.logo) out += movable('logo', p.id, d.logo, logoSvg(d, CX, y, Math.min(d.logo.size * C.unitsPerMm, band), uid, `${uid}-m-${p.id}`));
    out += motifsSvg(p, d, d.logo ? CX + 45 : CX, y - (d.logo ? 8 : 0), uid);
    return out;
  }

  /* Disc, ribbons and bands: logo, texts and motifs stacked and centred in the part's box. */
  function boxContent(p, d, uid) {
    const box = boxOf(p);
    const fill = inkFill(d, uid);
    const items = [];

    if (d.logo) {
      const size = logoHeight(p, d);
      items.push({ kind: 'logo', data: d.logo, h: size, draw: (x, y) => logoSvg(d, x, y, size, uid, `${uid}-m-${p.id}`) });
    }
    const stackedItem = (t, index) => {
      const fit = fitStackedOn(p, d, index);
      return {
        kind: 'text', data: t, index, h: fit.height,
        draw: (x, y) => {
          let left = x - fit.width / 2, out = '';
          for (const c of fit.columns) {
            const cx = left + c.width * fit.size / 2, spare = fit.height - c.height * fit.size;
            // Left, centre and right alignment become top, middle and bottom.
            const top = y - fit.height / 2 + spare * { left: 0, center: 0.5, right: 1 }[t.align];
            for (const r of c.rows) {
              if (!r.space) out += `<tspan x="${cx.toFixed(1)}" y="${(top + (r.top + 0.84) * fit.size).toFixed(1)}">${esc(r.char)}</tspan>`;
            }
            left += (c.width + STACK_GAP) * fit.size;
          }
          return `<g transform="rotate(${t.rotate} ${x} ${y})"><text ${textAttrs(t, fit.size, fill)} text-anchor="middle">${out}</text></g>`;
        }
      };
    };
    const textItem = (t, index) => {
      if (t.orientation === 'stacked') return stackedItem(t, index);
      const vertical = t.orientation === 'vertical';
      const fit = fitText(t, vertical ? box.h * 0.8 : box.w);
      const lh = fit.size * 1.15;
      const block = lh * fit.lines.length;
      const width = Math.max(...fit.lines.map(l => (measure.measureText(l).width / 100) * fit.size));
      return {
        kind: 'text', data: t, index, h: vertical ? width : block,
        draw: (x, y) => {
          const anchor = { left: 'start', center: 'middle', right: 'end' }[t.align];
          const span = vertical ? width : box.w;
          const tx = x + (t.align === 'left' ? -span / 2 : t.align === 'right' ? span / 2 : 0);
          const angle = t.rotate + (vertical ? -90 : 0);
          return `<g transform="rotate(${angle} ${x} ${y})"><text ${textAttrs(t, fit.size, fill)} text-anchor="${anchor}">` +
            fit.lines.map((l, i) => `<tspan x="${tx}" y="${(y - block / 2 + lh * i + lh * 0.76).toFixed(1)}">${esc(l) || ' '}</tspan>`).join('') +
            '</text></g>';
        }
      };
    };
    // Only Text 1 takes a place in the stack, so adding a text never moves the other items.
    // Further texts start at Text 1's place, each with its own offset.
    const first = d.texts[0]?.value.trim() ? textItem(d.texts[0], 0) : null;
    if (first) items.push(first);
    if (d.motifs.length) {
      items.push({ kind: 'motif', h: motifMm(p) * C.unitsPerMm, draw: (x, y) => motifsSvg(p, d, x, y, uid) });
    }
    const more = d.texts.map((t, i) => i && t.value.trim() ? textItem(t, i) : null).filter(Boolean);
    if (!items.length && !more.length) return '';

    const gap = gapOf(p);
    const total = items.reduce((s, i) => s + i.h, 0) + gap * (items.length - 1);
    const k = Math.min(1, box.h / Math.max(total, 1));
    let y = box.y - total / 2, textY = box.y;
    if (p.type === 'ribbon' && k === 1 && first?.data.orientation === 'stacked') y = Math.max(y, visibleTop(p));
    let placed = items.map(item => {
      const cy = y + item.h / 2;
      y += item.h + gap;
      if (item === first) textY = cy;
      const drawn = item.draw(box.x, cy);
      return item.kind === 'motif' ? drawn : movable(item.kind, p.id, item.data, drawn, item.index);
    }).join('');
    placed += more.map(item => movable('text', p.id, item.data, item.draw(box.x, textY), item.index)).join('');
    return k < 1 ? `<g transform="translate(${box.x} ${box.y}) scale(${k.toFixed(3)}) translate(${-box.x} ${-box.y})">${placed}</g>` : placed;
  }

  function tiled(p, d, uid) {
    if (!d.pattern) return '';
    return `<rect x="0" y="0" width="600" height="1240" fill="url(#${uid}-t-${p.id})" opacity="0.8" clip-path="url(#${uid}-c-${p.id})" pointer-events="none"/>`;
  }

  const glitterLayer = (p, uid) =>
    `<rect x="0" y="0" width="600" height="1240" fill="url(#${uid}-glitter)" clip-path="url(#${uid}-c-${p.id})" pointer-events="none"/>`;

  /* options: uid (unique id prefix), selected (part id to outline) */
  function svg(design, options = {}) {
    const uid = options.uid || 'px';
    let defs = glitterDefs(uid), body = '';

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
        defs += `<pattern id="${uid}-t-${id}" patternUnits="userSpaceOnUse" width="60" height="60">` +
          `<g transform="scale(0.6)" fill="${inkPlain(d)}">${PX.patterns[d.pattern.key][1]}</g></pattern>`;
      }
      const content = p.type === 'ring' ? ringContent(p, d, uid) : boxContent(p, d, uid);
      body += `<g class="part" data-part="${id}">${partShape(p, d.colour, uid)}${isGlitter(d.colour) ? glitterLayer(p, uid) : ''}${tiled(p, d, uid)}${content}</g>`;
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

  PX.render = { svg, partThumb, fitText, fitStackedOn, esc, motifMm, isGlitter, centre: { x: CX, y: CY } };
})();
