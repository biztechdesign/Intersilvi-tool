# PrintXpand – Rosette and Trophy Designer (prototype)

Plain HTML/CSS/JavaScript. No install or build step: open `index.html` (rosette) or
`trophy.html` (trophy) in Chrome, Edge or Firefox. Switch between them in the header.

Interface icons are Google Material Symbols Rounded and the Manrope font, loaded from Google Fonts, so an internet
connection is needed for them. The motifs that print on the products are separate vector shapes.

## Files

| File | Contents |
|---|---|
| `js/config.js` | Rosette parts, colours, motifs, patterns, fonts, prices |
| `js/render.js` | Draws a rosette as SVG |
| `js/app.js` | Rosette editor |
| `js/trophy.js` | Trophy data, drawing and editor |
| `js/common.js` | Storage, dialogs, share link, PNG download |
| `css/styles.css` | Desktop and mobile layout for both |

## Rosette designer

- 12 parts (6 optional): colour, motif, repeating pattern, text and logo per part
- Drag text, logo or motif on the preview
- Full-colour (CMYK) logo on the centre disc only
- Several rosettes with different texts

## Trophy designer

- 4 sizes, laser engraving or full colour, 3 plate colours
- Text, logo and motif on the engraving plate, with plate zoom
- Several trophies with different text, size and quantity

## Both

Undo/redo, preview, share link, save, PNG download, cart. On phones and tablets the
preview stays pinned at the top while the controls scroll.

## Limits of the prototype

- Prices are sample values (`js/config.js`, and the top of `js/trophy.js`).
- Designs and carts are stored only in the current browser, with a separate cart per product.
  There is no login, server or checkout.
- Products are drawn illustrations, not photographic renders.
- PNG download is a screen preview, not a print-ready production file.
- Not built yet from the mockups: PDF logo upload, CSV import of texts, trophy medallions,
  glass awards, medals, other languages and the shop pages.
- Tested in Chrome (desktop size and an emulated 390 px phone), not on real devices.

## Suggested next steps

1. Feedback on both editors, then real product data, photos and prices.
2. Medallions, medals and glass awards.
3. Backend: accounts, saved designs, shared cart, product admin.
4. Print-ready PDF output and shop integration.
