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
| `js/image.js` | Background removal, colour detection and recolouring for uploaded images |
| `js/dialogs.js` | Popups and price breakdown for both editors |
| `js/app.js` | Rosette editor |
| `js/trophy.js` | Trophy data, drawing and editor |
| `js/common.js` | Storage, dialogs, share link, PNG download |
| `css/styles.css` | Desktop and mobile layout for both |

When a script or style changes, raise the `?v=` number on the links in both pages, so browsers don't mix old and new files.

## Rosette designer

- 12 parts (6 optional): colour, repeating pattern, motifs, texts and logo per part
- Plain colours or glitter ribbons (the live designer's 13 glitter colours, sample surcharge per glitter part).
  Glitter cannot be printed on: choosing it removes the part's texts, motifs, logo and pattern
- The centre disc has its own colours (from the live designer) and no patterns
- Several texts and several motifs per part. Text on a ribbon is stacked (upright letters below each other) by default, and can also be horizontal; motifs can be resized
  (slider or corner handle), flipped, rotated and duplicated
- Drag text, logo or motif on the preview; each stays inside its own part.
  Every item keeps its own place: resizing or editing one never moves another
- One print colour per part for everything printed on it. The centre disc prints either metallic
  (gold, silver, bronze) or CMYK (any colour; uploaded logos can keep their colours), never both
- Text, motifs and logo on the centre disc form one print design with a Tool Number (Logo).
  The number is a placeholder made from the design until production numbers exist
- Add to cart opens a summary (size, quantity, parts, colours, tool number, price) to check before adding
- Several rosettes with different texts and quantities, with CSV upload and download

## Trophy designer

- 4 sizes, laser engraving or full colour, 3 plate colours
- An uploaded logo in its own or changed colours switches the trophy to full colour
- Text, logo and motif on the engraving plate, with plate zoom
- Several trophies with different text, size and quantity, with CSV upload and download

## Both

The bottom bar shows a price breakdown with tax. In both designers Add to cart opens a summary to check first.
Neither header has a cart: on the live site the shop's one header and
footer wrap the designer. The Add to cart button shows the number of items in the cart, e.g. "Add to cart (2)",
counting both products because the shop has one cart. Uploaded images can have their background or white removed, or
their colours detected (up to 16) and changed one by one.

Undo/redo, preview, share link, save, PNG download. On phones and tablets the
preview stays pinned at the top while the controls scroll.

## Limits of the prototype

- Prices (including the glitter surcharge), the 25% tax rate and the upload accounts are sample values (`js/config.js`, and the top of `js/trophy.js`).
- The Tool Number is a placeholder; real numbers would come from production or the shop.
- Designs and carts are stored only in the current browser, with a separate cart per product.
  There is no login, server or checkout.
- Products are drawn illustrations, not photographic renders.
- PNG download is a screen preview, not a print-ready production file.
- Not built yet from the mockups: PDF logo upload, trophy medallions,
  glass awards, medals, other languages and the shop pages.
- Tested in Chrome (desktop size and an emulated 390 px phone), not on real devices.

## Suggested next steps

1. Feedback on both editors, then real product data, photos and prices.
2. Medallions, medals and glass awards.
3. Backend: accounts, saved designs, shared cart, product admin.
4. Print-ready PDF output and shop integration.
