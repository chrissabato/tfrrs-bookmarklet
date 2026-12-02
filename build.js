// Builds bookmarklet.txt and index.html from src.js. Requires `terser` on PATH.
const { execFileSync } = require('child_process');
const fs = require('fs');
const min = execFileSync('terser', ['src.js', '-c', '-m', '--ecma', '2020'], { cwd: __dirname }).toString().trim();
const bm = 'javascript:' + encodeURIComponent(min);
fs.writeFileSync(__dirname + '/bookmarklet.txt', bm + '\n');
const attr = bm.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
fs.writeFileSync(__dirname + '/index.html', `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>TFRRS → ZIP bookmarklet</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px}
a.bm{display:inline-block;padding:8px 14px;background:#1a5fb4;color:#fff;border-radius:6px;text-decoration:none;font-weight:600}</style></head>
<body><h1>TFRRS → ZIP bookmarklet</h1>
<p>Drag this to your bookmarks bar: <a class="bm" href="${attr}">TFRRS → ZIP</a></p>
<ol><li>Open a team roster on tfrrs.org, with the season selected (URL has <code>?config_hnd=…</code>).</li>
<li>Click the bookmark, check the options, then click <b>Build ZIP</b>.</li></ol>
</body></html>
`);
console.log('minified', min.length, 'bytes; bookmarklet', bm.length, 'bytes');
