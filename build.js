// Builds bookmarklet.txt and index.html from src.js. Requires `terser` on PATH.
const { execFileSync } = require('child_process');
const fs = require('fs');
const min = execFileSync('terser', ['src.js', '-c', '-m', '--ecma', '2020'], { cwd: __dirname }).toString().trim();
const bm = 'javascript:' + encodeURIComponent(min);
fs.writeFileSync(__dirname + '/bookmarklet.txt', bm + '\n');
const attr = bm.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
fs.writeFileSync(__dirname + '/index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TFRRS → ZIP bookmarklet</title>
<style>
*{box-sizing:border-box}
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2328;background:#f3f5f8}
header{background:linear-gradient(135deg,#0b3d91,#1a5fb4);color:#fff;padding:56px 20px 88px;text-align:center}
header h1{margin:0;font-size:34px;letter-spacing:-.5px}
header p{margin:8px auto 0;max-width:520px;opacity:.9}
main{max-width:680px;margin:-56px auto 48px;padding:0 20px}
.card{background:#fff;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.08),0 0 0 1px rgba(0,0,0,.04);padding:28px 32px;margin-bottom:20px}
.card h2{margin:0 0 12px;font-size:19px}
.drag{text-align:center}
a.bm{display:inline-block;margin:10px 0 6px;padding:12px 22px;background:#2da44e;color:#fff;border-radius:10px;text-decoration:none;
  font-weight:700;font-size:17px;box-shadow:0 4px 12px rgba(45,164,78,.35);cursor:grab}
a.bm:hover{background:#2c974b}
.hint{color:#57606a;font-size:14px;margin:0}
ol{margin:0;padding-left:22px}
li{margin:6px 0}
li::marker{color:#1a5fb4;font-weight:700}
code{background:#f6f8fa;border:1px solid #d0d7de;border-radius:5px;padding:1px 5px;font-size:13px}
ul.out{margin:0;padding-left:20px}
footer{text-align:center;color:#8c959f;font-size:13px;margin-bottom:32px}
footer a{color:inherit}
</style></head>
<body>
<header><h1>TFRRS → ZIP</h1>
<p>Turn a TFRRS team roster into a ZIP of embeddable athlete results pages, all from inside your browser.</p></header>
<main>
<section class="card drag"><h2>Install</h2>
<p class="hint">Drag this button to your bookmarks bar:</p>
<a class="bm" href="${attr}" onclick="alert('Drag this button to your bookmarks bar, then click it while on a TFRRS team page.');return false">TFRRS → ZIP</a>
<p class="hint">Updating? Delete the old bookmark and drag this one again.</p></section>
<section class="card"><h2>Use it</h2>
<ol><li>Open a team roster on tfrrs.org. It shows the current season; use the season dropdown to switch to another one.</li>
<li>Click the <b>TFRRS → ZIP</b> bookmark. The season type is detected for you.</li>
<li>Click <b>Build ZIP</b> and wait while each athlete loads. The ZIP downloads when it's done.</li></ol></section>
<section class="card"><h2>What's in the ZIP</h2>
<ul class="out"><li>One HTML file per athlete with their personal bests and full results for the season type.</li>
<li><code>results.json</code> with the same data, keyed by athlete.</li>
<li><code>ERRORS.HTM</code>, only if some athletes failed to load.</li></ul></section>
</main>
<footer><a href="https://github.com/chrissabato/tfrrs-bookmarklet">Source on GitHub</a></footer>
</body></html>
`);
console.log('minified', min.length, 'bytes; bookmarklet', bm.length, 'bytes');
