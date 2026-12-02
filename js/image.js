/* Image processing for uploads. Every function returns new pixels and leaves its input unchanged. */
(function () {
  const MAX_SIDE = 800; // converted images are stored in the design, so keep them small

  const MIN_RANGE = 16; // colours closer than this count as one

  const copy = p => new ImageData(new Uint8ClampedArray(p.data), p.width, p.height);

  function canvasFor(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    return canvas;
  }

  /* Data URL to pixels. Rejects when the file is not a readable image. */
  async function load(src) {
    const img = new Image();
    img.src = src;
    await img.decode();
    const w = img.naturalWidth || MAX_SIDE, h = img.naturalHeight || MAX_SIDE;
    const fit = MAX_SIDE / Math.max(w, h);
    const k = src.startsWith('data:image/svg') ? fit : Math.min(1, fit); // vectors can grow, bitmaps only shrink
    const canvas = canvasFor(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  function toUrl(pixels) {
    const canvas = canvasFor(pixels.width, pixels.height);
    canvas.getContext('2d').putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  }

  /* Clears the area that touches the image edge and matches a corner colour. */
  function removeBackground(pixels) {
    const out = copy(pixels), d = out.data, { width: w, height: h } = out;
    const corners = [0, w - 1, (h - 1) * w, h * w - 1].filter(i => d[i * 4 + 3] > 0)
      .map(i => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
    const matches = i => {
      const o = i * 4;
      return d[o + 3] === 0 || corners.some(c => Math.max(Math.abs(d[o] - c[0]), Math.abs(d[o + 1] - c[1]), Math.abs(d[o + 2] - c[2])) <= 20);
    };
    const seen = new Uint8Array(w * h), stack = new Int32Array(w * h);
    let size = 0;
    const visit = i => { if (!seen[i] && matches(i)) { seen[i] = 1; stack[size++] = i; } };
    for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
    while (size) {
      const i = stack[--size], x = i % w;
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < (h - 1) * w) visit(i + w);
    }
    for (let i = 0; i < seen.length; i++) if (seen[i]) d[i * 4 + 3] = 0;
    return out;
  }

  /* Clears white everywhere, also inside the image. */
  function removeWhite(pixels) {
    const out = copy(pixels), d = out.data;
    for (let o = 0; o < d.length; o += 4) if (Math.min(d[o], d[o + 1], d[o + 2]) >= 240) d[o + 3] = 0;
    return out;
  }

  /* Finds at most `count` colours (median cut), most used first. `map` holds each pixel's colour index; 255 is transparent. */
  function detectColours(pixels, count) {
    const d = pixels.data;
    const keyAt = o => (d[o] >> 3) << 10 | (d[o + 1] >> 3) << 5 | d[o + 2] >> 3;
    const bins = new Map();
    for (let o = 0; o < d.length; o += 4) {
      if (d[o + 3] < 8) continue;
      const key = keyAt(o);
      let b = bins.get(key);
      if (!b) bins.set(key, b = { key, n: 0, c: [0, 0, 0] });
      b.n++;
      for (let k = 0; k < 3; k++) b.c[k] += d[o + k];
    }
    const all = [...bins.values()];
    for (const b of all) b.c = b.c.map(v => v / b.n);

    const describe = list => {
      const n = list.reduce((sum, b) => sum + b.n, 0);
      const ranges = [0, 1, 2].map(k => Math.max(...list.map(b => b.c[k])) - Math.min(...list.map(b => b.c[k])));
      const axis = ranges.indexOf(Math.max(...ranges));
      return { list, n, axis, score: ranges[axis] > MIN_RANGE ? ranges[axis] * Math.sqrt(n) : -1 };
    };
    const boxes = all.length ? [describe(all)] : [];
    while (boxes.length < count) {
      const box = boxes.reduce((best, b) => (b.score > (best?.score ?? 0) ? b : best), null);
      if (!box) break;
      const sorted = [...box.list].sort((a, b) => a.c[box.axis] - b.c[box.axis]);
      let half = 0, cut = 0;
      while (cut < sorted.length - 1 && half < box.n / 2) half += sorted[cut++].n;
      boxes.splice(boxes.indexOf(box), 1, describe(sorted.slice(0, cut)), describe(sorted.slice(cut)));
    }
    boxes.sort((a, b) => b.n - a.n);
    const index = new Map();
    const colours = boxes.map((box, i) => {
      for (const b of box.list) index.set(b.key, i);
      return [0, 1, 2].map(k => Math.round(box.list.reduce((sum, b) => sum + b.c[k] * b.n, 0) / box.n));
    });
    const map = new Uint8Array(d.length / 4);
    for (let i = 0; i < map.length; i++) map[i] = d[i * 4 + 3] < 8 ? 255 : index.get(keyAt(i * 4));
    return { colours, map };
  }

  const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

  /* Draws the detected colours. paints[i] replaces colour i: { rgb, alpha }, or { stops } for a metallic gradient. */
  function recolour(pixels, { colours, map }, paints) {
    const out = copy(pixels), d = out.data, { width: w, height: h } = out;
    const fills = colours.map((rgb, i) => {
      const p = paints[i];
      return p?.stops ? { ramp: p.stops.map(toRgb) } : p || { rgb, alpha: 1 };
    });
    for (let i = 0, o = 0; i < map.length; i++, o += 4) {
      if (map[i] === 255) continue;
      const { ramp, rgb, alpha } = fills[map[i]];
      if (ramp) {
        const at = (i % w / w + i / w / h) / 2 * (ramp.length - 1), k = Math.min(ramp.length - 2, Math.floor(at)), t = at - k;
        for (let c = 0; c < 3; c++) d[o + c] = ramp[k][c] + (ramp[k + 1][c] - ramp[k][c]) * t;
      } else {
        d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2];
        d[o + 3] *= alpha;
      }
    }
    return out;
  }

  /* Hue 0-360, saturation and value 0-1. */
  function toHsv([r, g, b]) {
    const max = Math.max(r, g, b), span = max - Math.min(r, g, b);
    const h = !span ? 0 : max === r ? (g - b) / span : max === g ? (b - r) / span + 2 : (r - g) / span + 4;
    return { h: (h * 60 + 360) % 360, s: max ? span / max : 0, v: max / 255 };
  }
  function fromHsv({ h, s, v }) {
    return [5, 3, 1].map(n => {
      const k = (n + h / 60) % 6;
      return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
    });
  }

  PX.image = { load, toUrl, removeBackground, removeWhite, detectColours, recolour, toRgb, toHex, toHsv, fromHsv };
})();
