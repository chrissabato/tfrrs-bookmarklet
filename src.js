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
  const configHnd = new URLSearchParams(location.search).get('config_hnd') || '';

  // ---- Season detection (replaces checkSeason + options.json) ---------------
  // Season ids from options.json, grouped by sport. Newer ids fall back to the
  // season name shown on the page, and the user can always override in the panel.
  const SEASON_IDS = {
    xc: [96,97,98,99,115,116,117,118,138,139,140,141,167,168,169,170,195,196,197,198,222,223,224,225,264,265,266,267,303,304,305,306,348,349,350,351,396,397,398,399,440,441,442,443],
    indoor: [102,103,104,107,123,124,125,128,146,147,148,149,176,177,178,179,203,204,205,206,238,239,240,241,320,321,322,323,367,368,369,370,414,415,416,417,462,463,464,465],
    outdoor: [89,91,92,93,108,109,110,111,129,130,131,135,157,158,159,160,187,188,189,190,214,215,216,217,248,249,254,255,333,334,335,336,380,381,382,383,432,433,434,435],
  };
  const sportFromText = (t) =>
    /cross/i.test(t) ? 'xc' : /indoor/i.test(t) ? 'indoor' : /outdoor/i.test(t) ? 'outdoor' : '';
  const detectSport = () => {
    for (const k in SEASON_IDS) if (SEASON_IDS[k].includes(+configHnd)) return k;
    const sel = document.querySelector('option[selected], select option:checked');
    return (sel && sportFromText(sel.textContent)) || '';
  };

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
  const header = (platform, sport, cssUrl) => {
    const css = cssUrl ? `<link rel="stylesheet" href="${esc(cssUrl)}" type="text/css" />` : CSS;
    if (platform === '1')
      return `
    <base target="_blank" />
    <script type="text/javascript">
        window.onload = function() {window.parent.postMessage(document.body.scrollHeight,"*")};
    </script>` + css;
    if (platform === '2')
      return `
    <base target="_blank" />
    <script type="text/javascript">
        window.onload = function() {window.parent.postMessage({event_id: "cors_message", data:{sport:"tfrrs-${sport}", height:document.body.scrollHeight}},"*")};
    </script>` + css;
    return '';
  };

  // ---- UI -------------------------------------------------------------------
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.style.cssText =
    'position:fixed;top:16px;right:16px;z-index:2147483647;width:340px;max-height:80vh;overflow:auto;background:#fff;color:#111;border:1px solid #888;border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,.3);padding:12px;font:13px/1.4 system-ui,sans-serif';
  const detected = detectSport();
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <b>TFRRS → ZIP: ${esc(teamId)}</b><button data-x style="border:0;background:none;font-size:18px;cursor:pointer">×</button>
    </div>
    <label style="display:block;margin:4px 0">Season type
      <select data-sport style="width:100%">
        <option value="">— choose —</option>
        <option value="xc">Cross Country</option>
        <option value="indoor">Indoor Track</option>
        <option value="outdoor">Outdoor Track</option>
      </select></label>
    <label style="display:block;margin:4px 0">Platform
      <select data-platform style="width:100%">
        <option value="0">None (bare HTML)</option>
        <option value="1">1 – postMessage(height)</option>
        <option value="2" selected>2 – postMessage(cors_message)</option>
      </select></label>
    <label style="display:block;margin:4px 0">Custom CSS URL (optional)
      <input data-css type="url" style="width:100%;box-sizing:border-box" placeholder="https://…/bio.css"></label>
    <button data-go style="margin-top:8px;width:100%;padding:6px;cursor:pointer">Build ZIP</button>
    <div data-status style="margin-top:8px;white-space:pre-wrap;font:11px/1.4 ui-monospace,monospace"></div>`;
  document.body.appendChild(panel);
  const $ = (s) => panel.querySelector(`[data-${s}]`);
  $('sport').value = detected;
  $('x').onclick = () => panel.remove();
  const status = $('status');
  const log = (s) => { status.textContent += s + '\n'; status.scrollIntoView?.({ block: 'end' }); };

  $('go').onclick = async () => {
    const sport = $('sport').value, platform = $('platform').value, cssUrl = $('css').value.trim();
    if (!sport) return alert('Choose the season type.');
    $('go').disabled = true;
    status.textContent = '';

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
    if (!athletes.length) { log('No athletes found on this page.'); $('go').disabled = false; return; }
    log(`Roster: ${athletes.length} athletes (${sport})`);

    const files = [], results = {}, errors = [];
    const head = header(platform, sport, cssUrl);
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
  };
})();
