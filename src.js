// TFRRS roster → ZIP bookmarklet (port of run.php).
// Run it while viewing a TFRRS team page, e.g.
//   https://www.tfrrs.org/teams/NY_college_f_Cornell.html?config_hnd=440
// Build with: node build.js
(() => {
  const PANEL_ID = '__tfrrs_bm';
  if (document.getElementById(PANEL_ID)) return;

  const m = location.pathname.match(/\/teams\/(?:[a-z]+\/)?([^/]+?)\.html/i);
  if (!/tfrrs\.org$/i.test(location.hostname) || !m) {
    alert('Open a TFRRS team roster page (tfrrs.org/teams/…) first, then click the bookmarklet.');
    return;
  }
  const teamId = m[1];

  // ---- Season detection (replaces checkSeason + options.json) ---------------
  // The team page's season dropdown names the selected season, e.g.
  // "2026 NCAA DII Cross Country", "2027 NCAA Indoor", "2026 Outdoor".
  const sportFromText = (t) =>
    /cross/i.test(t) ? 'xc' : /indoor/i.test(t) ? 'indoor' : /outdoor/i.test(t) ? 'outdoor' : '';
  const seasonOpt =
    document.querySelector('select[name="config_hnd"] option[selected]') ||
    document.querySelector('select[name="config_hnd"] option:checked');
  const seasonName = seasonOpt ? seasonOpt.textContent.trim().replace(/\s+/g, ' ') : '';
  const detectSport = () =>
    sportFromText(seasonName) ||
    sportFromText(txt(document.getElementById('team-gender-and-sport'))); // "MEN'S CROSS COUNTRY"

  // ---- Helpers --------------------------------------------------------------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const txt = (el) => (el ? el.textContent : '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Minimal ZIP writer (stored, no compression) — no external libraries needed.
  const CRC = new Uint32Array(256).map((_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const crc32 = (b) => {
    let c = ~0;
    for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  };
  const makeZip = (files) => {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    for (const f of files) {
      const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
      const hdr = (sig, central) => {
        const h = new DataView(new ArrayBuffer(central ? 46 : 30));
        let p = 0;
        const u32 = (v) => { h.setUint32(p, v, true); p += 4; };
        const u16 = (v) => { h.setUint16(p, v, true); p += 2; };
        u32(sig);
        if (central) u16(20);
        u16(20); u16(0x0800); u16(0); u16(dosTime); u16(dosDate); // UTF-8 names, stored
        u32(crc); u32(data.length); u32(data.length); u16(name.length); u16(0);
        if (central) { u16(0); u16(0); u16(0); u32(0); u32(offset); }
        return new Uint8Array(h.buffer);
      };
      const local = hdr(0x04034b50, false);
      parts.push(local, name, data);
      central.push(hdr(0x02014b50, true), name);
      offset += local.length + name.length + data.length;
    }
    const cdSize = central.reduce((s, a) => s + a.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  };

  // ---- Athlete page → HTML + JSON (port of getResults) ----------------------
  const DIS = { xc: 'Cross Country', indoor: 'Indoor Track &amp; Field', outdoor: 'Outdoor Track &amp; Field' };

  const parseAthlete = (doc, sport) => {
    const json = { best_marks: {}, meet_marks: {} };
    let out = '';

    for (const s of sport === 'xc' ? ['xc'] : ['indoor', 'outdoor']) {
      const marks = [];
      doc.querySelectorAll(`table.${s}_bests tr`).forEach((row) => {
        const td = row.querySelectorAll('td');
        if (td.length < 2) return;
        marks.push({ event: txt(td[0]).trim(), mark: txt(td[1]) });
        if (td.length >= 4 && txt(td[2]).trim()) marks.push({ event: txt(td[2]).trim(), mark: txt(td[3]) });
      });
      out += `<h3>${DIS[s]} Personal Best Marks</h3>\n<table class ="wu-table-bioresults">\n<tr><th>Event</th><th>Mark</th></tr>`;
      json.best_marks[s] = [];
      for (const mk of marks) {
        const mark = mk.mark.replace(/ /g, '').replace(/\s+/g, ' ').trim();
        out += `<tr> <td>${esc(mk.event)}</td> <td>${esc(mark)}</td></tr>`;
        json.best_marks[s].push({ event: mk.event, mark });
      }
      out += '</table>';
    }

    const title = sport === 'xc' ? DIS.xc : 'Track & Field';
    out += `<h3>Complete ${title} Results</h3>\n<table class ="wu-table-bioresults">\n<tr><th>Date</th><th>Meet</th><th>Event</th><th>Mark</th><th>Place</th></tr>`;
    json.meet_marks[sport] = [];

    doc.querySelectorAll('#meet-results table' + (sport === 'xc' ? '.xc' : '')).forEach((meet) => {
      const a = meet.querySelector('th a');
      const meetname = txt(a).trim();
      const meetdate = txt(meet.querySelector('th span')).trim();
      meet.querySelectorAll('tr').forEach((row, i) => {
        if (i === 0) return; // header
        const c = row.children;
        if (c.length < 3) return;
        const event = txt(c[0]).trim();
        const place = txt(c[2]).trim();
        const cell = c[1].cloneNode(true);
        cell.querySelectorAll('[style]').forEach((e) => e.removeAttribute('style'));
        const result = cell.innerHTML;
        const cls = (row.getAttribute('class') || '').split(' ')[0];
        out += `<tr class="${esc(cls)}">
                    <td>${esc(meetdate)}</td>
                    <td>${esc(meetname)}</td>
                    <td>${esc(event)}</td>
                    <td>${result}</td>
                    <td>${esc(place)}</td>

                    </tr>\n`;

        const ra = c[1].querySelector('a'), rs = c[1].querySelector('span');
        const wind = rs && txt(rs).match(/\((.*)\)/);
        json.meet_marks[sport].push({
          date: meetdate,
          meet_name: meetname,
          event,
          temp: ra && wind ? 1 : 0,
          link: ra ? ra.getAttribute('href') : null,
          result: ra ? txt(ra).trim() : txt(c[1]).trim(),
          wind: wind ? wind[1].trim() : null,
          place,
        });
      });
    });
    out += '</table>';
    return { out, json };
  };

  // ---- Per-file wrapper (iframe scripts + CSS), same as run.php ------------
  const CSS = `
    <style>
        /* Bio Results Table */

        .wu-table-bioresults h3 { margin:20px 0 0 0; }
        .wu-table-bioresults { border-collapse: collapse; width:100%;}
        .wu-table-bioresults td, .wu-table-bioresults th {text-align:left;border-bottom:1px solid #eee; padding:3px 5px; font-size:11px;}
        .wu-table-bioresults a.marked {font-weight:bold;}
        .wu-table-bioresults a.marked::after {content: ' \\02605';}

        #bioresults{font-family: arial;}
        #bioresults a{color: #000;}
    </style>\n\n\n`;
  const header = (cssUrl) => `
    <base target="_blank" />
    <script type="text/javascript">
        window.onload = function() {window.parent.postMessage(document.body.scrollHeight,"*")};
    </script>` + (cssUrl ? `<link rel="stylesheet" href="${esc(cssUrl)}" type="text/css" />` : CSS);

  // ---- UI -------------------------------------------------------------------
  // The panel lives in a shadow root so tfrrs.org's Bootstrap styles can't leak in.
  const host = document.createElement('div');
  host.id = PANEL_ID;
  host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647';
  const root = host.attachShadow({ mode: 'open' });
  const detected = detectSport();
  const SPORT_NAMES = { xc: 'Cross Country', indoor: 'Indoor Track', outdoor: 'Outdoor Track' };
  root.innerHTML = `<style>
    :host{all:initial}
    *{box-sizing:border-box}
    .p{width:340px;max-height:85vh;display:flex;flex-direction:column;background:#fff;color:#1f2328;border-radius:12px;
       box-shadow:0 12px 40px rgba(0,0,0,.25),0 0 0 1px rgba(0,0,0,.06);font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;overflow:hidden}
    .h{display:flex;align-items:flex-start;gap:8px;padding:14px 16px;background:linear-gradient(135deg,#0b3d91,#1a5fb4);color:#fff}
    .h div{flex:1;min-width:0}
    .t{font-weight:700;font-size:15px}
    .s{opacity:.85;font-size:12px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .x{border:0;background:rgba(255,255,255,.15);color:#fff;width:26px;height:26px;border-radius:6px;font-size:16px;line-height:1;cursor:pointer}
    .x:hover{background:rgba(255,255,255,.3)}
    .b{padding:14px 16px;overflow:auto}
    label{display:block;font-size:12px;font-weight:600;color:#57606a;margin:0 0 12px}
    select,input{display:block;width:100%;margin-top:4px;padding:7px 9px;font:inherit;font-weight:400;color:#1f2328;background:#f6f8fa;
       border:1px solid #d0d7de;border-radius:8px;outline:none}
    select:focus,input:focus{border-color:#1a5fb4;box-shadow:0 0 0 3px rgba(26,95,180,.2);background:#fff}
    .go{width:100%;padding:9px;border:0;border-radius:8px;background:#1a5fb4;color:#fff;font:inherit;font-weight:600;cursor:pointer}
    .go:hover{background:#0b3d91}
    .go:disabled{background:#8c959f;cursor:default}
    .bar{height:6px;background:#eaeef2;border-radius:3px;margin-top:14px;overflow:hidden;display:none}
    .bar i{display:block;height:100%;width:0;background:#2da44e;transition:width .2s}
    .log{margin-top:10px;max-height:220px;overflow:auto;white-space:pre-wrap;font:11px/1.5 ui-monospace,Menlo,Consolas,monospace;color:#57606a}
    .log:empty{display:none}
    .season{background:#f6f8fa;border:1px solid #d0d7de;border-radius:8px;padding:9px 11px;margin-bottom:12px}
    .season span{display:block;font-size:12px;font-weight:600;color:#57606a}
    .season b{display:block;font-size:15px}
    .season small{display:block;color:#57606a;font-size:12px}
    .season.bad{background:#ffebe9;border-color:#ff8182}
    .season.bad b{color:#cf222e}
  </style>
  <div class="p">
    <div class="h"><div><div class="t">TFRRS → ZIP</div><div class="s" title="${esc(teamId)}">${esc(teamId)}</div></div>
      <button class="x" data-x title="Close">✕</button></div>
    <div class="b">
      <div class="season${detected ? '' : ' bad'}">
        <span>Season</span>
        ${detected
          ? `<b>${esc(SPORT_NAMES[detected])}</b><small>${esc(seasonName)}</small>`
          : `<b>Couldn't detect the season</b><small>Open a TFRRS team roster page and try again.</small>`}
      </div>
      <label>Custom CSS URL <span style="font-weight:400">(optional)</span>
        <input data-css type="url" placeholder="https://…/bio.css"></label>
      <button class="go" data-go>Build ZIP</button>
      <div class="bar" data-bar><i></i></div>
      <div class="log" data-status></div>
    </div>
  </div>`;
  document.body.appendChild(host);
  const $ = (s) => root.querySelector(`[data-${s}]`);
  if (!detected) $('go').disabled = true;
  $('x').onclick = () => host.remove();
  const status = $('status');
  const bar = $('bar');
  const progress = (n, total) => { bar.style.display = 'block'; bar.firstChild.style.width = (100 * n / total) + '%'; };
  const log = (s) => { status.textContent += s + '\n'; status.scrollTop = status.scrollHeight; };

  $('go').onclick = async () => {
    const sport = detected, cssUrl = $('css').value.trim();
    $('go').disabled = true;
    $('go').textContent = 'Working…';
    status.textContent = '';
    progress(0, 1);

    // Roster: the page we are on is the roster (same selector as run.php)
    const athletes = [];
    const seen = new Set();
    document.querySelectorAll('.col-lg-4 table tbody tr td a').forEach((a) => {
      const id = (a.getAttribute('href') || '').match(/athletes\/(\d+)/);
      if (!id || seen.has(id[1])) return;
      seen.add(id[1]);
      const [last, first = ''] = txt(a).trim().split(', ');
      athletes.push({ code: id[1], name: first + last, fullname: `${first} ${last}`.trim() });
    });
    if (!athletes.length) { log('No athletes found on this page.'); $('go').disabled = false; $('go').textContent = 'Build ZIP'; return; }
    log(`Roster: ${athletes.length} athletes (${sport})`);

    const files = [], results = {}, errors = [];
    const head = header(cssUrl);
    let done = 0;

    const work = async (ath) => {
      let body = '';
      try {
        const res = await fetch(`/athletes/${ath.code}`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        const r = parseAthlete(doc, sport);
        body = r.out;
        results[ath.name] = r.json;
      } catch (e) {
        errors.push(`<li>ERROR Creating ${esc(ath.name)}.htm (${esc(e.message)})</li>`);
        results[ath.name] = null;
      }
      files.push({ name: ath.fullname, data: head + '<div id="bioresults">' + body + '</div>' });
      log(`${++done}/${athletes.length} ${ath.fullname}${body ? '' : '  ✗'}`);
      progress(done, athletes.length);
    };

    // Small pool so we don't hammer tfrrs.org
    const queue = athletes.slice();
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (queue.length) { await work(queue.shift()); await sleep(250); }
    }));

    // Keep roster order in the zip, like run.php
    const order = new Map(athletes.map((a, i) => [a.fullname, i]));
    files.sort((a, b) => order.get(a.name) - order.get(b.name));
    if (errors.length) files.push({ name: 'ERRORS.HTM', data: `<ul>${errors.join('')}</ul>` });
    files.push({ name: 'results.json', data: JSON.stringify(results) });

    const url = URL.createObjectURL(makeZip(files));
    const dl = document.createElement('a');
    dl.href = url;
    dl.download = teamId + '.zip';
    document.body.appendChild(dl);
    dl.click();
    dl.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    log(`Done — ${teamId}.zip${errors.length ? ` (${errors.length} errors)` : ''}`);
    $('go').disabled = false;
    $('go').textContent = 'Build ZIP';
  };
})();
