/* Helpers shared by the rosette and trophy designers. */
(function () {
  const $ = id => document.getElementById(id);

  // Google Material Symbols; each name used must also be listed in the page's font link.
  const icon = name => `<span class="ms" aria-hidden="true">${name}</span>`;

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3000);
  }

  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const list = key => { const v = read(key, []); return Array.isArray(v) ? v : []; };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { toast('Browser storage is full or blocked – not saved'); return false; }
  };

  /* The live shop has one cart for every product, so the count adds up both designers' items. */
  function showCartCount() {
    const n = list('px.cart').length + list('px.trophy.cart').length;
    $('cartCount').textContent = n ? `(${n})` : '';
  }

  function openModal(title, html) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = html;
    if (!$('modal').open) $('modal').showModal();
  }

  /* Share links carry the design in the URL hash. */
  function encodeLink(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    return location.href.split('#')[0] + '#d=' + btoa(String.fromCharCode(...bytes));
  }
  function decodeLink() {
    const m = location.hash.match(/^#d=([A-Za-z0-9+/=]+)$/);
    if (!m) return null;
    try {
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))));
    } catch { return null; }
  }

  function shareDialog(link, droppedLogo) {
    openModal('Share design', `<textarea id="shareLink" rows="5" readonly>${link}</textarea>
      <button class="wide blue" data-action="copyLink">${icon('content_copy')} Copy link</button>
      <p class="hint">${droppedLogo ? 'Uploaded logos are not included in the link. ' : ''}${location.protocol === 'file:'
        ? 'While the tool runs from a local file, this link only works on this computer.' : ''}</p>`);
  }

  function copyLink() {
    $('shareLink').select();
    const manual = () => toast('Press Ctrl+C to copy');
    if (navigator.clipboard) navigator.clipboard.writeText($('shareLink').value).then(() => toast('Link copied'), manual);
    else manual();
  }

  function downloadPng(svg, width, height, filename) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const fail = () => { URL.revokeObjectURL(url); toast('Could not create the image'); };
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(blob => {
        if (!blob) return fail();
        URL.revokeObjectURL(url);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }, 'image/png');
    };
    img.onerror = fail;
    img.src = url;
  }

  PX.ui = { $, icon, toast, read, list, write, showCartCount, openModal, encodeLink, decodeLink, shareDialog, copyLink, downloadPng };
})();
