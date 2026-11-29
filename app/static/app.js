// All page scripts live here (no inline JS), so the Content-Security-Policy can forbid inline scripts.
(() => {
  const $ = id => document.getElementById(id);

  // <form data-confirm="..."> and <button data-confirm="...">: ask before submitting.
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-confirm]');
    if (b && !confirm(b.dataset.confirm)) e.preventDefault();
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.dataset.confirm && !(e.submitter && e.submitter.dataset.confirm) && !confirm(f.dataset.confirm)) e.preventDefault();
  });
  // <form data-remember="name"> (GET filters): the last choice is kept in this browser and used when the page is opened
  // with no choices in the address. "Clear" links (data-forget) throw it away.
  const memory = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const remembered = document.querySelector('form[data-remember]');
  if (remembered && memory) {
    const key = 'cs.' + remembered.dataset.remember;
    if (!location.search) { const saved = memory.getItem(key); if (saved) location.replace(location.pathname + saved); }
    else memory.setItem(key, location.search);
    document.addEventListener('click', e => { if (e.target.closest('[data-forget]')) memory.removeItem(key); });
  }
  // <button data-print>
  document.addEventListener('click', e => { if (e.target.closest('[data-print]')) window.print(); });

  // The pattern settings: show the chosen craft's own fields, and switch to its catalogue unless a palette was picked.
  document.querySelectorAll('[data-pattern-form]').forEach(f => {
    const craft = f.querySelector('[data-craft]'), pal = f.querySelector('[data-palette]'); let picked = false;
    pal.addEventListener('change', () => { picked = true; });
    craft.addEventListener('change', () => {
      f.querySelectorAll('[data-for-craft]').forEach(fs => { fs.hidden = fs.dataset.forCraft !== craft.value; });
      const cat = craft.selectedOptions[0].dataset.catalogue;
      if (!picked) pal.value = cat ? 'catalogue:' + cat : 'free';
    });
  });
  // The chart: zoom in and out (the picture is drawn at full size; Fit shows it all).
  document.querySelectorAll('[data-chart-view]').forEach(v => {
    const img = v.querySelector('img'); let z = 1;
    document.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => {
      const step = +b.dataset.zoom; z = step ? Math.min(8, Math.max(1, z * (step > 0 ? 1.5 : 1 / 1.5))) : 1;
      img.style.width = (z * 100) + '%';
    }));
  });

  // <form data-busy>: importing fetches another site, which takes a few seconds. Show that it's working, once.
  document.addEventListener('submit', e => {
    const f = e.target, b = e.submitter || (f.querySelector && f.querySelector('button'));
    if (e.defaultPrevented || !f.matches('form[data-busy]') || !b) return;
    setTimeout(() => { b.dataset.label = b.innerHTML; b.textContent = 'Working…'; b.disabled = true; }, 0);   // after the form data is taken
  });
  window.addEventListener('pageshow', () => document.querySelectorAll('form[data-busy] button[data-label]').forEach(b => {
    b.innerHTML = b.dataset.label; b.disabled = false; delete b.dataset.label; }));   // back from the next page

  // Colour inputs: phone and tablet browsers often show only a short preset list for <input type=color>,
  // so every colour input also gets a hex box and hue / saturation / lightness sliders that work everywhere.
  const toHsl = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, Math.round(l * 100)];
    const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [Math.round((h * 60 + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
  };
  const toHex = (h, s, l) => {
    s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
    return '#' + f(0) + f(8) + f(4);
  };
  const cleanHex = v => { v = v.trim().replace(/^#/, '').toLowerCase(); if (/^[0-9a-f]{3}$/.test(v)) v = [...v].map(c => c + c).join(''); return /^[0-9a-f]{6}$/.test(v) ? '#' + v : null; };
  document.querySelectorAll('input[type=color]').forEach(c => {
    const label = c.getAttribute('aria-label') || c.closest('.field')?.querySelector('span')?.textContent || 'Colour';
    const tools = document.createElement('span'); tools.className = 'colour-tools';
    const hex = Object.assign(document.createElement('input'), {type: 'text', value: c.value, maxLength: 7, spellcheck: false, autocomplete: 'off', className: 'hex-in'});
    hex.setAttribute('aria-label', label + ' (hex code)'); hex.setAttribute('autocapitalize', 'off'); hex.placeholder = '#d98ca3';
    const more = Object.assign(document.createElement('button'), {type: 'button', className: 'btn secondary sm', textContent: 'Sliders'});
    more.setAttribute('aria-expanded', 'false');
    const box = document.createElement('div'); box.className = 'hsl'; box.hidden = true;
    const sliders = [['Hue', 360], ['Saturation', 100], ['Lightness', 100]].map(([name, max]) => {
      const r = Object.assign(document.createElement('input'), {type: 'range', min: 0, max, step: 1, className: 'hsl-r'});
      r.setAttribute('aria-label', `${label} ${name.toLowerCase()}`);
      const row = document.createElement('div'); row.className = 'hsl-row'; row.append(Object.assign(document.createElement('span'), {textContent: name}), r); box.append(row);
      return r;
    });
    tools.append(hex, more); c.after(tools); tools.after(box);
    const paintTracks = ([h, s, l]) => {
      sliders[1].style.background = `linear-gradient(90deg, hsl(${h} 0% ${l}%), hsl(${h} 100% ${l}%))`;
      sliders[2].style.background = `linear-gradient(90deg, #000, hsl(${h} ${s}% 50%), #fff)`;
    };
    const sync = from => {
      const hsl = from === 'sliders' ? sliders.map(r => +r.value) : toHsl(c.value);
      if (from !== 'hex') hex.value = c.value;
      if (from !== 'sliders') sliders.forEach((r, i) => r.value = hsl[i]);
      paintTracks(hsl);
    };
    const set = (v, from) => {
      c.value = v; sync(from);
      c.dispatchEvent(new Event('input', {bubbles: true}));   // other listeners (theme preview, "show swatch") react as if picked
    };
    c.addEventListener('input', e => { if (e.isTrusted) sync('picker'); });
    c.addEventListener('change', () => sync('picker'));
    hex.addEventListener('input', () => { const v = cleanHex(hex.value); hex.classList.toggle('bad', !v && hex.value.trim() !== ''); if (v) set(v, 'hex'); });
    hex.addEventListener('blur', () => { hex.value = c.value; hex.classList.remove('bad'); });
    sliders.forEach(r => r.addEventListener('input', () => set(toHex(...sliders.map(x => +x.value)), 'sliders')));
    more.addEventListener('click', () => { box.hidden = !box.hidden; more.setAttribute('aria-expanded', String(!box.hidden)); });
    sync('init');
  });
  // Item form: choosing a swatch colour turns the swatch on.
  document.querySelectorAll('input[type=color][name=hex]').forEach(c => c.addEventListener('input', () => {
    const tick = c.form && c.form.elements.has_hex; if (tick) tick.checked = true;
  }));

  // Shopping list: copy as text.
  $('copy')?.addEventListener('click', async e => {
    const t = [...document.querySelectorAll('[data-line]')].map(n => '- ' + n.dataset.line).join('\n');
    const b = e.currentTarget;     // currentTarget is gone after the await
    try { await navigator.clipboard.writeText(t); b.lastChild.textContent = 'Copied'; } catch (_) { prompt('Copy this list:', t); }
  });
  // Shopping list: fill every empty "bought" box with the suggested amount.
  $('fill')?.addEventListener('click', () => {
    document.querySelectorAll('input[data-suggest]').forEach(i => { if (!i.value) i.value = i.dataset.suggest; });
  });

  // Appearance: live preview and contrast check for custom colours.
  const f = $('theme-form');
  if (f && $('custom-preview')) {
    const pv = $('custom-preview').firstElementChild, out = $('contrast'),
      rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4,
      L = h => { const [r, g, b] = rgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * b; },
      CR = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); },
      v = n => f.elements[n].value, custom = () => { f.querySelector('input[name=theme][value=custom]').checked = true; };
    const paint = () => {
      const ac = v('accent'), t = CR(v('ink'), v('surface')), a = CR(ac, v('surface'));
      pv.style.cssText = `--bg:${v('bg')};--surface:${v('surface')};--ink:${v('ink')};--accent:${ac};--accent-ink:${CR(ac, '#ffffff') >= CR(ac, '#111322') ? '#ffffff' : '#111322'}`;
      out.textContent = `Text on cards: ${t.toFixed(1)}:1 ${t >= 4.5 ? '(good)' : '(hard to read, aim for 4.5 or more)'}. Accent on cards: ${a.toFixed(1)}:1 ${a >= 3 ? '(good)' : '(low, aim for 3 or more)'}.`;
    };
    ['bg', 'surface', 'ink', 'accent'].forEach(n => f.elements[n].addEventListener('input', () => { custom(); paint(); }));
    f.elements.mode.addEventListener('change', custom);
    f.querySelectorAll('input[name=theme]').forEach(r => r.addEventListener('change', () => {
      if (r.dataset.bg) { ['bg', 'surface', 'ink', 'accent'].forEach(n => { f.elements[n].value = r.dataset[n]; f.elements[n].dispatchEvent(new Event('change')); }); f.elements.mode.value = r.dataset.mode; paint(); }
    }));
    paint();
  }

  // Admin self-test: follow a run live.
  const panel = $('status-panel');
  if (panel && panel.dataset.status) {
    let since = 0, total = 0, seen = 0;
    const ms = v => v >= 10 ? Math.round(v).toLocaleString() + ' ms' : v.toFixed(1) + ' ms';
    const cell = (tr, text, cls) => { const td = document.createElement('td'); td.textContent = text; if (cls) td.className = cls; tr.appendChild(td); return td; };
    const pill = (text, cls) => { const s = document.createElement('span'); s.className = 'pill ' + cls; s.textContent = text; $('summary').appendChild(s); };
    const render = e => {
      if (e.event === 'start') { total = e.total; $('bar').max = total + 1; panel.hidden = false; $('features-panel').hidden = false; }
      else if (e.event === 'check') {
        seen++; $('bar').value = seen; $('counter').textContent = seen + ' of ' + total + ' checks';
        const tr = document.createElement('tr'); cell(tr, e.status === 'pass' ? 'PASS' : e.status === 'fail' ? 'FAIL' : 'ERROR', 'pill ' + (e.status === 'pass' ? 'ok' : 'bad'));
        cell(tr, e.category); const td = cell(tr, e.name);
        if (e.error) { const d = document.createElement('div'); d.className = 'small'; d.style.color = 'var(--danger)'; d.textContent = e.error; td.appendChild(d); }
        cell(tr, ms(e.ms)); cell(tr, String(e.requests)); cell(tr, e.slowest ? e.slowest.method + ' ' + e.slowest.path + ' ' + ms(e.slowest.total) : ''); $('rows').appendChild(tr);
      } else if (e.event === 'perf') {
        $('perf-panel').hidden = false; $('bar').value = total; const tr = document.createElement('tr'); cell(tr, e.page); cell(tr, ms(e.cold)); cell(tr, ms(e.median) + (e.slow ? ' (slow)' : ''), e.slow ? 'pill warn' : '');
        cell(tr, ms(e.p95)); cell(tr, ms(e.ttfb)); cell(tr, e.kb.toFixed(1) + ' KB'); $('perf').appendChild(tr);
      } else if (e.event === 'done') {
        const s = e.summary; $('bar').value = $('bar').max; $('headline').textContent = s.failed ? s.failed + ' of ' + s.total + ' checks need attention' : 'All ' + s.total + ' checks passed';
        $('summary').textContent = ''; pill(s.passed + ' passed', 'ok'); if (s.failed) pill(s.failed + ' failed', 'bad'); pill(s.duration_s + ' s total', ''); pill('median page ' + ms(s.median_load), ''); pill('slowest ' + ms(s.slowest_load), '');
        $('report').hidden = false; $('json').hidden = false;
      } else if (e.event === 'log') { panel.hidden = false; $('headline').textContent = e.text; }
    };
    const poll = async () => {
      try {
        const r = await fetch(panel.dataset.status + '?since=' + since, {credentials: 'same-origin'}); const d = await r.json(); since += d.events.length; d.events.forEach(render);
        $('run').disabled = d.state === 'running';
        if (d.state === 'running') setTimeout(poll, 700); else if (d.state === 'error') $('headline').textContent = $('headline').textContent || 'The self-test could not run';
      } catch (err) { setTimeout(poll, 2000); }
    };
    poll();
  }
  // Photo-first adding: preview the chosen photo and suggest swatch colours from it, worked out in the browser
  // so the photo is only uploaded once, when the item is saved.
  const nameOf = hex => {
    const [h, s, l] = toHsl(hex);
    if (l < 12) return 'Black'; if (l > 92) return 'White';
    const tone = l < 32 ? 'Dark ' : l > 72 ? 'Light ' : '';
    if (s < 14) return l < 32 ? 'Charcoal' : l > 72 ? 'Light grey' : 'Grey';
    if (h >= 15 && h < 45 && l < 45) return tone + 'brown';
    const hue = [[15, 'red'], [40, 'orange'], [65, 'yellow'], [160, 'green'], [195, 'teal'], [255, 'blue'], [290, 'purple'], [335, 'pink'], [361, 'red']].find(([m]) => h < m)[1];
    const n = tone + hue; return n[0].toUpperCase() + n.slice(1);
  };
  const coloursIn = img => {
    // centre crop (the subject is usually in the middle), small canvas, then colour buckets weighted towards the centre
    const N = 72, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const side = Math.min(img.naturalWidth, img.naturalHeight) * 0.7;
    const ctx = cv.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, N, N);
    const px = ctx.getImageData(0, 0, N, N).data, buckets = new Map();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4; if (px[o + 3] < 128) continue;
      const r = px[o], g = px[o + 1], b = px[o + 2], k = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);
      const w = 2 - Math.hypot(x - N / 2, y - N / 2) / (N / 2);   // 2 in the middle, about 0.6 in the corners
      const e = buckets.get(k) || {w: 0, r: 0, g: 0, b: 0}; e.w += w; e.r += r * w; e.g += g * w; e.b += b * w; buckets.set(k, e);
    }
    const hex2 = v => Math.round(v).toString(16).padStart(2, '0'), picked = [];
    for (const e of [...buckets.values()].sort((a, b) => b.w - a.w)) {
      const c = [e.r / e.w, e.g / e.w, e.b / e.w];
      if (picked.every(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 56)) picked.push(c);
      if (picked.length === 4) break;
    }
    return picked.map(c => '#' + c.map(hex2).join(''));
  };
  document.querySelectorAll('[data-photo-first]').forEach(box => {
    const form = box.closest('form'), file = box.querySelector('input[type=file]'), preview = box.querySelector('.photo-preview');
    const row = box.querySelector('.photo-colours'), list = box.querySelector('.photo-colour-list');
    const picker = form.querySelector('input[type=color][name=hex]'), colourName = form.elements.colour, tick = form.elements.has_hex;
    if (!picker) return;
    const use = (hex, btn) => {
      picker.value = hex; picker.dispatchEvent(new Event('change')); picker.dispatchEvent(new Event('input', {bubbles: true}));
      if (colourName && (!colourName.value.trim() || colourName.dataset.auto === colourName.value)) colourName.value = colourName.dataset.auto = nameOf(hex);
      list.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    };
    const suggest = (img, auto) => {
      let found; try { found = coloursIn(img); } catch (e) { return; }
      list.replaceChildren(...found.map(hex => {
        const b = Object.assign(document.createElement('button'), {type: 'button', className: 'photo-colour'});
        b.style.setProperty('--c', hex); b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', `Use ${nameOf(hex).toLowerCase()} (${hex})`); b.title = hex;
        b.addEventListener('click', () => use(hex, b)); return b;
      }));
      row.hidden = !found.length;
      if (found.length && auto) use(found[0], list.firstChild);
    };
    const load = (src, auto) => { const img = new Image(); img.onload = () => suggest(img, auto); img.src = src; };
    file.addEventListener('change', () => {
      const f = file.files[0]; if (!f || !f.type.startsWith('image/')) return;
      if (preview.dataset.blob) URL.revokeObjectURL(preview.dataset.blob);
      preview.src = preview.dataset.blob = URL.createObjectURL(f); preview.hidden = false;
      load(preview.src, !tick || !tick.checked || tick.dataset.auto === 'yes');   // never overwrite a swatch the user set
      if (tick && !tick.checked) tick.dataset.auto = 'yes';
    });
    box.querySelector('[data-colour-from-photo]')?.addEventListener('click', () => load(preview.src, false));
  });
  // API token: tap to select, Copy button copies it.
  // Add from a catalogue: filter by search and family, count the ticked colours, and send only the ticked rows
  // (a whole catalogue's quantity and place boxes would be close to the form's field limit).
  document.querySelectorAll('[data-autosubmit]').forEach(s => s.addEventListener('change', () => s.form.submit()));
  document.querySelectorAll('[data-catalogue]').forEach(f => {
    const rows = [...f.querySelectorAll('.cat-row')], search = f.querySelector('[data-cat-search]'),
          onlyTicked = f.querySelector('[data-cat-ticked]'), count = f.querySelector('[data-cat-count]'),
          button = f.querySelector('[data-cat-button]'), fams = [...f.querySelectorAll('[data-fam]')];
    let fam = '';
    const ticked = r => { const c = r.querySelector('input[name=pick]'); return c && c.checked; };
    const update = () => {
      const t = search.value.trim().toLowerCase(); let shown = 0;
      rows.forEach(r => {
        const ok = (!fam || r.dataset.family === fam) && (!t || r.dataset.code.startsWith(t) || r.dataset.name.includes(t)) && (!onlyTicked.checked || ticked(r));
        r.hidden = !ok; if (ok) shown++;
      });
      const n = rows.filter(ticked).length;
      count.textContent = `${shown} of ${rows.length} colours shown, ${n} ticked.`;
      button.textContent = n ? `Add ${n} colour${n === 1 ? '' : 's'}` : 'Add the ticked colours';
    };
    fams.forEach(b => b.addEventListener('click', () => { fam = b.dataset.fam; fams.forEach(x => x.classList.toggle('on', x === b)); update(); }));
    search.addEventListener('input', update); onlyTicked.addEventListener('change', update);
    rows.forEach(r => {
      const c = r.querySelector('input[name=pick]'); if (!c) return;
      c.addEventListener('change', () => { if (c.checked) r.querySelector('.cat-qty input').focus(); update(); });
      r.querySelectorAll('.cat-qty input').forEach(i => i.addEventListener('input', () => { if (i.value && !c.checked) { c.checked = true; update(); } }));
    });
    f.addEventListener('submit', () => rows.forEach(r => { if (!ticked(r)) r.querySelectorAll('.cat-qty input').forEach(i => { i.disabled = true; }); }));
    update();
  });

  document.querySelectorAll('[data-select-all]').forEach(i => i.addEventListener('focus', () => i.select()));
  document.querySelectorAll('[data-copy-token]').forEach(b => b.addEventListener('click', async () => {
    const i = b.parentElement.querySelector('input'); i.select();
    try { await navigator.clipboard.writeText(i.value); b.textContent = 'Copied'; } catch (e) { b.textContent = document.execCommand('copy') ? 'Copied' : 'Selected: copy it'; }
  }));
  // Menus (<details class="menu">): only one open at a time; close on Escape or a click elsewhere.
  const menus = () => document.querySelectorAll('details.menu[open]');
  document.addEventListener('click', e => menus().forEach(m => { if (!m.contains(e.target)) m.open = false; }));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menus().forEach(m => { m.open = false; m.querySelector('summary').focus(); }); });
  document.querySelectorAll('.menu-list a').forEach(a => a.addEventListener('click', () => { a.closest('details').open = false; }));
  document.querySelectorAll('details.menu').forEach(d => d.addEventListener('toggle', () => { if (d.open) menus().forEach(m => { if (m !== d) m.open = false; }); }));
})();

// ---------- guided tours (see tours.py): a spotlight on the real buttons, one note at a time ----------
(() => {
  const data = document.getElementById('tour-data');
  if (!data) return;
  let cfg; try { cfg = JSON.parse(data.dataset.json); } catch (e) { return; }
  const visible = el => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const find = sel => {                       // the first match that can be shown, opening a closed <details> around it
    for (const el of document.querySelectorAll(sel)) {
      if (visible(el)) return el;
      const d = el.closest('details:not([open])');
      if (d && !d.closest('.menu')) { d.open = true; if (visible(el)) { opened.push(d); return el; } d.open = false; }
    }
    return null;
  };
  let steps = [], i = 0, name = '', box, hole, card, opened = [], lastFocus = null;
  const save = status => {
    const f = new FormData(); f.append('name', name); f.append('status', status); f.append('_csrf', data.dataset.csrf);
    fetch(data.dataset.url, {method: 'POST', body: f, credentials: 'same-origin'}).catch(() => {});
  };
  const end = status => {
    if (!box) return;
    box.remove(); box = null; opened.forEach(d => { d.open = false; }); opened = [];
    window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true);
    document.removeEventListener('keydown', keys, true);
    if (status) save(status);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  const place = () => {
    if (!box) return;
    const st = steps[i], el = st.node;
    const pad = 6, vw = innerWidth, vh = innerHeight;
    if (el) {
      const r = el.getBoundingClientRect();
      Object.assign(hole.style, {display: 'block', left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + 2 * pad) + 'px', height: (r.height + 2 * pad) + 'px'});
      box.classList.remove('centre');
      const cw = Math.min(360, vw - 32), ch = card.offsetHeight;
      let top = r.bottom + 14; if (top + ch > vh - 12) top = r.top - ch - 14; if (top < 12) top = Math.max(12, vh - ch - 12);
      const left = Math.min(Math.max(16, r.left + r.width / 2 - cw / 2), vw - cw - 16);
      Object.assign(card.style, {left: left + 'px', top: top + 'px', width: cw + 'px'});
    } else {
      hole.style.display = 'none'; box.classList.add('centre'); Object.assign(card.style, {left: '', top: '', width: ''});
    }
  };
  const show = n => {
    i = n; const st = steps[i];
    card.querySelector('.tour-title').textContent = st.title;
    card.querySelector('.tour-text').textContent = st.text;
    card.querySelector('.tour-count').textContent = `${i + 1} of ${steps.length}`;
    card.querySelector('[data-t=back]').hidden = i === 0;
    card.querySelector('[data-t=next]').textContent = i === steps.length - 1 ? 'Done' : 'Next';
    if (st.node) st.node.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    place(); setTimeout(place, 350);
    card.querySelector('[data-t=next]').focus({preventScroll: true});
  };
  const keys = e => {
    if (!box) return;
    if (e.key === 'Escape') { e.preventDefault(); end('later'); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); i < steps.length - 1 ? show(i + 1) : end('done'); }
    else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); show(i - 1); }
    else if (e.key === 'Tab') {                                   // keep focus inside the card
      const f = [...card.querySelectorAll('button:not([hidden])')], k = f.indexOf(document.activeElement);
      e.preventDefault(); f[(k + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  };
  const start = (list, tourName) => {
    end(); name = tourName; lastFocus = document.activeElement;
    steps = list.map(s => ({...s, node: s.el ? find(s.el) : null})).filter(s => !s.el || s.node);
    if (!steps.length) return;
    box = document.createElement('div'); box.className = 'tour';
    box.innerHTML = '<div class="tour-shade"></div><div class="tour-hole"></div>' +
      '<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title"><button type="button" class="tour-x" data-t="close" aria-label="Close the tour">×</button>' +
      '<p class="tour-count muted small"></p><h2 class="tour-title" id="tour-title"></h2><p class="tour-text" aria-live="polite"></p>' +
      '<div class="tour-actions"><button type="button" class="btn ghost sm" data-t="never" hidden>Don\'t show again</button><span class="grow"></span>' +
      '<button type="button" class="btn secondary sm" data-t="back">Back</button><button type="button" class="btn sm" data-t="next">Next</button></div></div>';
    document.body.appendChild(box);
    hole = box.querySelector('.tour-hole'); card = box.querySelector('.tour-card');
    if (tourName === 'welcome') card.querySelector('[data-t=never]').hidden = false;
    card.addEventListener('click', e => {
      const t = e.target.closest('[data-t]'); if (!t) return;
      ({close: () => end('later'), never: () => end('never'), back: () => show(i - 1),
        next: () => (i < steps.length - 1 ? show(i + 1) : end('done'))})[t.dataset.t]();
    });
    box.querySelector('.tour-shade').addEventListener('click', () => end('later'));
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    document.addEventListener('keydown', keys, true);
    show(0);
  };
  document.querySelectorAll('[data-tour-start]').forEach(b => b.addEventListener('click', () => start(cfg.page, cfg.pageName)));
  if (cfg.auto === 'welcome') setTimeout(() => start(cfg.welcome, 'welcome'), 400);
})();
