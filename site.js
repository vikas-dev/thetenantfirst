{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const track = (event, data = {}) => (window.dataLayer = window.dataLayer || []).push({ event, ...data });
  const telLink = $('.top .tel');
  const makeCall = where => { const a = telLink.cloneNode(true); a.dataset.call = where; return a; };
  const el = (t, text, cls) => { const e = document.createElement(t); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const link = (href, text, cls) => { const a = el('a', text, cls); a.href = href; return a; };

  document.addEventListener('click', e => { const a = e.target.closest('[data-call]'); if (a) track('call_click', { placement: a.dataset.call, page: location.pathname }); });

  // Lead form. Only says "sent" when the server confirms it.
  const f = $('[data-lead]');
  if (f) {
    const rest = $('[data-rest]', f), err = $('.err', f), sent = $('.sent', f), btn = $('button', f), E = f.elements;
    f.addEventListener('change', e => { if (e.target.name === 'landlord') { const no = e.target.value === 'Private landlord'; rest.hidden = no; $('[data-private]', f).hidden = !no; } });
    f.addEventListener('focusin', () => track('form_start', { placement: f.dataset.lead }), { once: true });
    f.addEventListener('submit', async e => {
      e.preventDefault(); err.textContent = ''; sent.replaceChildren();
      if (E.website.value) return;
      const stop = (t, n) => { err.textContent = t; n.focus(); };
      if (!E.landlord.value) return stop('Choose who your landlord is.', $('[name=landlord]', f));
      if (!E.problem.value) return stop('Choose the main problem.', E.problem);
      if (!E.name.value.trim()) return stop('Enter your name so we know who to ask for.', E.name);
      if (!/^(\+44|0044|0)\d{9,10}$/.test(E.phone.value.replace(/[\s()-]/g, ''))) return stop('Enter a UK phone number, like 07700 900123.', E.phone);
      const fail = () => sent.replaceChildren('We couldn’t send your request. Please ring us instead.', makeCall('form-failed'));
      if (f.hasAttribute('data-wa')) { // The visitor presses send in WhatsApp, so never claim it has been sent
        if (!f.dataset.wa) return fail();
        const url = `https://wa.me/${f.dataset.wa}?text=${encodeURIComponent(`Please call me about my repairs.\n\nName: ${E.name.value.trim()}\nPhone: ${E.phone.value.trim()}\nLandlord: ${E.landlord.value}\nProblem: ${E.problem.value}\nPage: ${E.page.value}`)}`;
        sent.replaceChildren(el('strong', 'Press send in WhatsApp to finish.'), el('p', 'We’ll call you within 24 hours of getting your message.'), link(url, 'Open WhatsApp again'), el('p', 'Not on WhatsApp? Ring us instead.'), makeCall('no-whatsapp'));
        track('whatsapp_opened', { placement: f.dataset.lead });
        const w = window.open(url, '_blank'); if (w) w.opener = null; else location.href = url;
        return;
      }
      if (!f.getAttribute('action')) return fail();
      btn.disabled = true; btn.textContent = 'Sending';
      try {
        const r = await fetch(f.action, { method: 'POST', body: new FormData(f), headers: { Accept: 'application/json' } }); if (!r.ok) throw 0;
        f.replaceChildren(el('h2', 'We’ve got your request'), el('p', 'We’ll call you within 24 hours on the number you gave us.', 'promise'), el('p', 'Before then, find any photos, repair reference numbers and the date you first reported the problem.')); f.tabIndex = -1; f.focus();
        track('lead_sent', { placement: f.dataset.lead });
      } catch { fail(); btn.disabled = false; btn.textContent = 'Request my call'; }
    });
  }

  // Question search: answers stay out of the way until someone looks for them
  const box = $('[data-finder]');
  if (box) {
    const input = $('input', box), hits = $('.hits', box), count = $('.count', box), browse = $('[data-browse]');
    let data, timer;
    const stop = new Set('a an the my our your i me we you it is are am be was do does did can could will would should have has had to of in on for and or if what how when who why which with from at by not get there this that they their them im ive any so as about much many council housing association landlord house home flat wont dont cant isnt best good fix'.split(' '));
    const same = [['mould', 'mold', 'mildew', 'moldy', 'mouldy', 'fungus'], ['damp', 'wet', 'condensation'], ['evict', 'evicted', 'eviction', 'kicked', 'thrown'], ['compensation', 'compo', 'payout', 'money', 'pay', 'paid'], ['cost', 'fee', 'price', 'free', 'charge'], ['boiler', 'heating', 'heat', 'radiator', 'cold', 'hot'], ['leak', 'water', 'flood', 'drip'], ['rat', 'mice', 'mouse', 'pest', 'cockroach', 'bedbug', 'vermin', 'infestation'], ['solicitor', 'lawyer', 'legal'], ['ill', 'sick', 'health', 'asthma', 'breathing'], ['child', 'baby', 'kid'], ['proof', 'evidence', 'photo'], ['electric', 'socket', 'wiring', 'wire', 'electrical'], ['claim', 'sue', 'court'], ['long', 'deadline', 'time', 'days'], ['door', 'lock'], ['rent', 'arrears'], ['above', 'upstairs', 'neighbour']];
    const stem = w => w.replace(/(ings?|ed|es|s)$/, m => w.length - m.length > 2 ? '' : m);
    const words = t => t.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(Boolean);
    const near = (a, b) => { // one typo apart, including swapped letters
      if (a === b) return true; if (a.length < 4 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
      let i = 0; while (a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i);
      return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)); };
    const groups = same.map(g => g.map(stem));
    const load = async () => data ||= (await (await fetch('/thetenantfirst/questions.json')).json()).map(d => ({ ...d, tq: words(d.q).map(stem), tk: words(d.k).map(stem), ta: new Set(words(d.a).map(stem)) }));
    const hit = (list, t) => list.some(w => w === t || (t.length > 3 && w.startsWith(t))) ? 1 : list.some(w => near(w, t)) ? .7 : 0;
    const rank = text => {
      const all = words(text), key = all.filter(w => !stop.has(w)), terms = (key.length ? key : all).map(stem); if (!terms.length) return [];
      return data.map(d => {
        let s = 0, n = 0;
        for (const t of terms) {
          const g = groups.find(g => g.some(w => near(w, t))) || [], syn = g.some(w => d.tq.includes(w));
          const p = Math.max(hit(d.tq, t) * 6, hit(d.tk, t) * 4, syn ? 3 : 0, d.ta.has(t) ? 1.500 : 0); if (p) n++; s += p;
        }
        return [n * 2 < terms.length ? 0 : s * (n / terms.length) + (d.q.toLowerCase().includes(text.toLowerCase().trim()) ? 4 : 0), d];
      }).filter(x => x[0] >= 2).sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1]);
    };
    const show = async () => {
      const t = input.value.trim(); if (t.length < 3) { hits.replaceChildren(); count.textContent = ''; if (browse) browse.hidden = false; return; }
      try { await load(); } catch { count.textContent = 'Search isn’t working right now. Browse by subject instead.'; return; }
      const r = rank(t); if (browse) browse.hidden = true;
      if (!r.length) { count.textContent = 'We haven’t got an answer to that yet.'; const d = el('div', '', 'none'); d.append(el('p', 'Send us a few details and ask us when we call you. We’ll ring within 24 hours.'), link('/thetenantfirst/request-a-call/#start', 'Request my call', 'btn')); hits.replaceChildren(d); }
      else {
        count.textContent = r.length === 1 ? '1 answer' : `${r.length} closest answers`;
        hits.replaceChildren(...r.map((d, i) => {
          const q = el('details', '', 'qa'), s = el('summary'), b = el('div'), w = el('p', '', 'where'); q.open = !i; s.append(el('h3', d.q)); b.append(el('p', d.a));
          w.append(link(`/thetenantfirst/questions/${d.c}/#${d.i}`, 'More answers like this')); if (d.s) w.append(' | Source: ', link(d.s, d.n)); b.append(w); q.append(s, b); return q; }));
      }
      clearTimeout(timer); timer = setTimeout(() => track('question_search', { found: r.length, top: r[0]?.i }), 1200);
    };
    let wait; input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(show, 120); });
    input.addEventListener('focus', () => load().catch(() => {}), { once: true });
    $('form', box).addEventListener('submit', e => { e.preventDefault(); show(); });
    $$('[data-try]').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.try; show(); box.scrollIntoView({ block: 'nearest' }); }));
    const q = new URLSearchParams(location.search).get('q'); if (q) { input.value = q; show(); }
  }
  // Open the answer someone linked to
  const jump = () => { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t?.matches('details')) { t.open = true; t.scrollIntoView(); } };
  addEventListener('hashchange', jump); jump();

  // Deadline calculator. Bank holidays: England and Wales, 2025 to 2028.
  const hol = new Set('2025-01-01 2025-04-18 2025-04-21 2025-05-05 2025-05-26 2025-08-25 2025-12-25 2025-12-26 2026-01-01 2026-04-03 2026-04-06 2026-05-04 2026-05-25 2026-08-31 2026-12-25 2026-12-28 2027-01-01 2027-03-26 2027-03-29 2027-05-03 2027-05-31 2027-08-30 2027-12-27 2027-12-28 2028-01-03 2028-04-14 2028-04-17 2028-05-01 2028-05-29 2028-08-28 2028-12-25 2028-12-26'.split(' '));
  const iso = d => d.toISOString().slice(0, 10);
  const add = (d, n) => { d = new Date(d); while (n) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 && !hol.has(iso(d))) n--; } return d; };
  const calc = $('[data-calc]');
  if (calc) {
    const date = $('#cal-date'), now = new Date(), today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())); date.max = iso(today);
    calc.addEventListener('submit', e => {
      e.preventDefault(); const out = $('[data-calc-out]'), type = $('#cal-type').value; if (!date.value) return;
      const d = new Date(date.value + 'T00:00:00Z'), start = type === 'p2' ? '2026-11-30' : '2025-10-27';
      const fmt = x => x.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      const rows = []; out.hidden = false; out.replaceChildren();
      if (date.value < start) out.append(el('h3', 'This was before the rule started'), el('p', `These deadlines began on ${fmt(new Date(start + 'T00:00:00Z'))}. Your landlord still had to fix the problem in a reasonable time, so you may still have a claim.`));
      else {
        if (type === 'em') { const x = new Date(d); x.setUTCDate(x.getUTCDate() + 1); rows.push(['Make it safe within 24 hours, so by', x]); }
        else { const i = add(d, 10); rows.push(['Finish investigating by', i], ['Send you a written summary by', add(i, 3)], ['Make it safe by', add(i, 5)]); }
        const last = rows.at(-1)[1], late = last < today; out.append(el('h3', late ? 'The last date has passed' : 'Your landlord’s latest dates'));
        const dl = el('dl', '', 'rows'); rows.forEach(([a, b]) => { const w = el('div'); w.append(el('dt', a), el('dd', fmt(b))); dl.append(w); }); out.append(dl);
        out.append(el('p', type === 'em' ? 'If you’re in danger now, ring your landlord’s emergency line. Call 999 if a life is at risk.' : 'If your landlord finished investigating sooner, the last two dates are sooner too. This applies to serious hazards, not every repair.'));
      }
      out.append(link('#start', 'Request my call', 'btn')); track('calculator_used', { type });
    });
  }

  // Copy the letter
  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => { const t = document.getElementById(b.dataset.copy), s = $('[data-copied]'); try { await navigator.clipboard.writeText(t.value); s.textContent = 'Copied. Paste it into an email or print it.'; } catch { t.select(); s.textContent = 'The letter is selected. Copy it from here.'; } track('letter_copied'); }));
}
