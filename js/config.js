/* Product data. Edit this file to change colours, parts, prices or add motifs.
   All prices are sample values. */
window.PX = {};

PX.config = {
  client: 'Inter Silvi',
  model: { name: 'Champion Rosette', size: 'Ø 14 cm / Length 40 cm' },
  currency: '€',
  // glitterRibbon: the live designer adds 7 SEK per glitter part; this is the sample value in euros.
  pricing: { base: 12.5, extraPart: 1.0, fullColourLogo: 1.5, glitterRibbon: 0.7, taxRate: 0.25 },
  maxTextLines: 3,
  maxTextLength: 90,
  maxLogoBytes: 2 * 1024 * 1024,
  unitsPerMm: 3, // preview units per millimetre (Ø 140 mm = 420 units)

  colours: [
    ['White', '#f2f2f0'], ['Cream', '#fbf1dc'], ['Ivory', '#efe9df'], ['Lemon', '#ffe873'],
    ['Yellow', '#fdbb0a'], ['Gold', '#d9a038'], ['Orange', '#fb7f2c'], ['Coral', '#f86d72'],
    ['Peach', '#ffd3c9'], ['Pink', '#ffbcd0'], ['Light pink', '#ffd6e0'], ['Cerise', '#ee1763'],
    ['Red', '#d40f2a'], ['Bordeaux', '#98054f'], ['Lilac', '#c591f0'], ['Purple', '#9a5cb4'],
    ['Light blue', '#bcdaf7'], ['Sky blue', '#86d2f3'], ['Turquoise', '#68dccb'], ['Royal blue', '#0a4fd0'],
    ['Navy', '#0a3f72'], ['Mint', '#bbe99b'], ['Lime', '#9ed23c'], ['Green', '#1c553c'],
    ['Dark green', '#136a52'], ['Olive', '#867c45'], ['Brown', '#724826'], ['Chocolate', '#5b3d2c'],
    ['Beige', '#dccfbe'], ['Sand', '#d3c8bb'], ['Grey', '#9d9d9d'], ['Black', '#171717']
  ],
  // Glitter ribbons, as in the live designer. They cannot be printed on.
  glitters: [
    ['Gold glitter', '#d4a537'], ['Silver glitter', '#b9bcc0'], ['Bronze glitter', '#b06a2c'], ['Rainbow glitter', '#c9a0dc'],
    ['Pink glitter', '#e8909f'], ['Blue glitter', '#1f5fbf'], ['Red glitter', '#b5121b'], ['Lavender glitter', '#8f72c0'],
    ['Green glitter', '#2e8b3d'], ['Yellow glitter', '#e3c21c'], ['Rose glitter', '#e3a493'], ['Lilac glitter', '#7b4bb0'],
    ['Navy glitter', '#4a5a8a']
  ],
  rainbow: '#c9a0dc', // the rainbow glitter is drawn in all colours
  // The centre disc has its own colours ("Mittenfärg" in the live designer).
  discColours: [
    ['Cerise', '#d3418f'], ['Baby pink', '#ecaeb6'], ['Navy', '#2b2750'], ['Blue', '#333a8c'], ['Light blue', '#c2cfd8'],
    ['Turquoise', '#20a0c2'], ['Green', '#2a7e34'], ['Light green', '#7cbc5f'], ['Yellow', '#f9d11b'], ['Orange', '#ea5a21'],
    ['Red', '#cc040f'], ['White', '#f7f6f6'], ['Purple', '#8d4f99'], ['Lavender', '#c89cb0'], ['Black', '#080808'],
    ['Bronze', '#996640'], ['Gold', '#857040'], ['Silver', '#8f8f8d'], ['Cream', '#ede4d2'], ['Dark green', '#28473d'],
    ['Burgundy', '#912a3c'], ['Teal', '#008a93'], ['Sea blue', '#9bc7ba'], ['Golden yellow', '#f4a74d'], ['Denim', '#6699c3']
  ],
  // Quick choices for CMYK printing on the centre disc; any other colour can be picked too.
  cmykColours: [['Black', '#141414'], ['White', '#ffffff'], ['Red', '#d40f2a'], ['Royal blue', '#0a4fd0'], ['Navy', '#0a3f72'], ['Green', '#1c553c']],
  printColours: {
    gold: { name: 'Gold metallic', stops: ['#8a6410', '#f6d874', '#a87a17'] },
    silver: { name: 'Silver metallic', stops: ['#777b80', '#f4f5f6', '#8d9196'] },
    bronze: { name: 'Bronze metallic', stops: ['#6e3a12', '#e0995a', '#85491b'] },
    black: { name: 'Black', stops: ['#141414', '#141414', '#141414'] },
    cmyk: { name: 'Full colour (CMYK)' }
  },
  fonts: ['Times New Roman', 'Georgia', 'Arial', 'Verdana', 'Trebuchet MS', 'Courier New', 'Brush Script MT'],

  // Account choice in the Upload image dialog (samples from the mockup); the last one is the default.
  uploadAccounts: ['DEED . (DEED)', 'Akshay Dake'],

  parts: [
    { id: 'outer', name: 'Outer rosette', type: 'ring', radius: 210, arcRadius: 180, colour: '#ee1763' },
    { id: 'inner', name: 'Inner rosette', type: 'ring', radius: 142, arcRadius: 108, colour: '#d9a038' },
    { id: 'disc', name: 'Centre disc', type: 'disc', radius: 86, colour: '#f7f6f6' },
    { id: 'centre', name: 'Centre ribbon', type: 'ribbon', colour: '#d9a038',
      shape: 'M228 250H372L405 1215L352 1165L300 1215L248 1165L195 1215Z', box: { x: 300, y: 690, w: 130, h: 640 }, textLength: 670 },
    { id: 'sideL', name: 'Side ribbon (left)', type: 'ribbon', colour: '#0a4fd0',
      shape: 'M185 250H300L205 1190L158 1140L75 1180Z', box: { x: 165, y: 830, w: 80, h: 420 } },
    { id: 'sideR', name: 'Side ribbon (right)', type: 'ribbon', colour: '#0a4fd0',
      shape: 'M300 250H415L525 1180L442 1140L395 1190Z', box: { x: 435, y: 830, w: 80, h: 420 } },
    { id: 'band', name: 'Top band', type: 'band', colour: '#d9a038', optional: true,
      shape: 'M150 445H450L428 482L450 520H150L172 482Z', box: { x: 300, y: 482, w: 230, h: 66 } },
    { id: 'bow', name: 'Bow', type: 'bow', colour: '#d9a038', optional: true,
      shape: 'M300 455C250 390 150 400 165 455S250 520 300 475C350 520 420 510 435 455S350 390 300 455ZM285 470L215 590L248 585L262 615L310 480ZM315 470L385 590L352 585L338 615L290 480Z',
      box: { x: 300, y: 462, w: 60, h: 40 } },
    { id: 'end', name: 'Ribbon end', type: 'band', colour: '#d9a038', optional: true,
      shape: 'M175 1040H425L408 1075L425 1110H175L192 1075Z', box: { x: 300, y: 1075, w: 200, h: 60 } },
    { id: 'middle', name: 'Middle ring', type: 'ring', radius: 174, arcRadius: 155, colour: '#f2f2f0', optional: true },
    { id: 'backL', name: 'Back ribbon (left)', type: 'ribbon', colour: '#f2f2f0', optional: true,
      shape: 'M140 250H250L100 1110L65 1060L5 1085Z', box: { x: 95, y: 810, w: 60, h: 330 } },
    { id: 'backR', name: 'Back ribbon (right)', type: 'ribbon', colour: '#f2f2f0', optional: true,
      shape: 'M350 250H460L595 1085L535 1060L500 1110Z', box: { x: 505, y: 810, w: 60, h: 330 } }
  ],
  drawOrder: ['backL', 'backR', 'sideL', 'sideR', 'centre', 'end', 'outer', 'middle', 'inner', 'disc', 'band', 'bow']
};

/* Motifs are filled shapes in a 100×100 box (filled, so metallic gradients work). */
(function () {
  const circle = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  const rect = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const path = d => `<path d="${d}"/>`;
  const heart = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 30C-45 0-30-35 0-15C30-35 45 0 0 30Z"/>`;
  const starPath = 'M0-50L12-16H48L19 6L30 41L0 20L-30 41L-19 6L-48-16H-12Z';
  const star = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="${starPath}"/>`;
  const grid = fn => [0, 1, 2, 3, 4].map(i => [0, 1, 2, 3, 4].map(j => fn(i, j)).join('')).join('');

  PX.motifs = {
    paw: ['Paw', path('M50 48C68 48 84 70 76 82S58 80 50 80S32 94 24 82S32 48 50 48Z') + circle(18, 46, 10) + circle(36, 24, 11) + circle(64, 24, 11) + circle(82, 46, 10)],
    horseshoe: ['Horseshoe', path('M22 90C2 50 12 8 50 8S98 50 78 90L60 84C76 54 72 28 50 28S24 54 40 84Z')],
    horsehead: ['Horse head', path('M62 6L66 20C84 34 88 62 80 94H40C44 76 52 66 56 56C46 62 34 62 28 70L14 62C20 46 34 36 42 24C46 18 54 16 56 16Z')],
    horse: ['Horse', path('M10 52C14 40 22 38 34 40H58L72 18L78 10L80 20L94 34L88 40L76 34L70 56V92H63L60 66L40 64L34 92H27L28 62L18 56L12 78L6 74Z')],
    cat: ['Cat', path('M40 10L46 20H56L62 10L64 30C64 38 58 42 54 44C70 56 74 76 68 90H34C34 70 36 54 42 44C36 40 36 32 38 26ZM34 90C14 92 8 70 20 62C16 76 22 84 34 82Z')],
    crown: ['Crown', path('M12 70L8 28L30 48L50 18L70 48L92 28L88 70Z') + rect(12, 76, 76, 10) + circle(8, 24, 6) + circle(50, 14, 6) + circle(92, 24, 6)],
    trophy: ['Trophy', path('M28 10H72V36C72 52 62 60 56 62V76H66V84H34V76H44V62C38 60 28 52 28 36ZM28 16H14C12 36 20 46 32 46V40C24 38 21 32 20 23H28ZM72 16H86C88 36 80 46 68 46V40C76 38 79 32 80 23H72Z') + rect(28, 86, 44, 8)],
    star: ['Star', star(50, 52, 0.95)],
    stars: ['Stars', star(24, 30, 0.35) + star(70, 22, 0.35) + star(48, 52, 0.45) + star(22, 76, 0.35) + star(76, 74, 0.35)],
    hearts: ['Hearts', heart(30, 28, 0.6) + heart(72, 40, 0.5) + heart(40, 72, 0.7)],
    laurel: ['Laurel', [0, 1, 2, 3, 4, 5].map(i => {
      const a = (35 + i * 24) * Math.PI / 180;
      return [-1, 1].map(s => {
        const x = 50 + s * Math.sin(a) * 36, y = 52 + Math.cos(a) * 36;
        return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="5" ry="11" transform="rotate(${(s * (55 + i * -24)).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
      }).join('');
    }).join('')],
    ornament: ['Ornament', path('M50 36L60 50L50 64L40 50Z') + path('M36 50C28 32 8 36 8 48S24 56 24 48C18 52 14 46 18 43S32 44 30 54ZM64 50C72 32 92 36 92 48S76 56 76 48C82 52 86 46 82 43S68 44 70 54Z')]
  };

  // Tiled patterns cover the whole part.
  PX.patterns = {
    diamonds: ['Diamonds', grid((i, j) => path(`M${i * 20 + 10} ${j * 20 + 2}l6 8l-6 8l-6-8Z`))],
    dots: ['Dots', grid((i, j) => circle(i * 20 + (j % 2 ? 15 : 5), j * 20 + 10, 5))],
    stripes: ['Stripes', grid((i, j) => j ? '' : rect(i * 20 + 6, 0, 7, 100))],
    plaid: ['Plaid', [10, 35, 60, 85].map(p => rect(p, 0, 5, 100) + rect(0, p, 100, 5)).join('')],
    chevron: ['Chevron', [0, 25, 50, 75].map(y => path(`M0 ${y + 14}L25 ${y}L50 ${y + 14}L75 ${y}L100 ${y + 14}V${y + 23}L75 ${y + 9}L50 ${y + 23}L25 ${y + 9}L0 ${y + 23}Z`)).join('')],
    confetti: ['Stars repeat', grid((i, j) => (i + j) % 2 ? '' : star(i * 20 + 10, j * 20 + 10, 0.16))]
  };

  const word = '<text x="50" y="66" font-family="Georgia,serif" font-size="17" text-anchor="middle">INTERSILVI</text>';
  const placed = (key, x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${PX.motifs[key][1]}</g>`;
  PX.sampleLogos = {
    intersilvi: placed('horsehead', 32, 6, 0.4) + word + placed('crown', 38, 72, 0.24),
    horse: PX.motifs.horsehead[1],
    paw: PX.motifs.paw[1],
    crown: PX.motifs.crown[1]
  };
})();
