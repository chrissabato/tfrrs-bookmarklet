# TFRRS → ZIP bookmarklet

A bookmarklet that builds a ZIP of athlete bio-results pages (plus `results.json`) for a TFRRS team roster, entirely in the browser.

**Install:** open the [install page](https://chrissabato.github.io/tfrrs-bookmarklet/) and drag the button to your bookmarks bar.

**Use:** open a team roster on tfrrs.org with the season selected (URL has `?config_hnd=…`), click the bookmark, check the options, then click **Build ZIP**.

## Files
- `src.js` – readable source
- `build.js` – `node build.js` regenerates `bookmarklet.txt` and `index.html` (needs `terser`)
- `index.html` – install page (GitHub Pages)
- `bookmarklet.txt` – raw `javascript:` URL
