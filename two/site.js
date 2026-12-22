{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (t, text, cls) => { const e = document.createElement(t); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const link = (href, text, cls) => { const a = el('a', text, cls); a.href = href; return a; };
  const money = n => '£' + Math.round(n).toLocaleString('en-GB');

  // ---- Ad tracking. Nothing from Meta, Google or TikTok loads until the visitor says yes.
  // We never send answers, names, numbers or the repair problem: only that a step happened.
  const ids = JSON.parse($('#track')?.textContent || '{}'), on = Object.values(ids).some(Boolean);
  const store = { get: () => { try { return localStorage.getItem('ads-ok'); } catch { return null; } }, set: v => { try { localStorage.setItem('ads-ok', v); } catch {} } };
  let ready = false;
  const load = src => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.append(s); };
  const start = () => {
    if (ready) return; ready = true;
    if (ids.meta) {
      const n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; window._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      load('https://connect.facebook.net/en_US/fbevents.js'); fbq('set', 'autoConfig', false, ids.meta); fbq('init', ids.meta); fbq('track', 'PageView');
    }
    if (ids.ga4 || ids.googleAds) {
      window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
      gtag('consent', 'default', { ad_storage: 'granted', analytics_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
      load('https://www.googletagmanager.com/gtag/js?id=' + (ids.ga4 || ids.googleAds)); gtag('js', new Date()); [ids.ga4, ids.googleAds].filter(Boolean).forEach(i => gtag('config', i));
    }
    if (ids.tiktok) {
      const t = window.ttq = window.ttq || []; window.TiktokAnalyticsObject = 'ttq';
      t.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie'];
      t.methods.forEach(m => t[m] = (...a) => t.push([m, ...a])); const u = 'https://analytics.tiktok.com/i18n/pixel/events.js';
      t._i = { [ids.tiktok]: [] }; t._i[ids.tiktok]._u = u; t._t = { [ids.tiktok]: +new Date() }; t._o = { [ids.tiktok]: {} };
      load(`${u}?sdkid=${ids.tiktok}&lib=ttq`); t.page();
    }
  };
  // our step name -> [Meta, TikTok, Google Ads label]. Lead means WhatsApp was opened with a filled-in request, not that it was sent.
  const map = { lead: ['Lead', 'Lead', ids.googleLeadLabel], call: ['Contact', 'Contact', ids.googleCallLabel], whatsapp: ['Contact', 'Contact'], check_done: ['ViewContent', 'ViewContent'] };
  const log = window.steps = [];
  const track = step => {
    log.push(step); if (!ready) return; const [m, t, g] = map[step] || [];
    if (window.fbq) m ? fbq('track', m) : fbq('trackCustom', step);
    if (window.ttq && t) ttq.track(t);
    if (window.gtag) { gtag('event', step); if (g && ids.googleAds) gtag('event', 'conversion', { send_to: `${ids.googleAds}/${g}` }); }
  };
  const ask = $('[data-consent]');
  if (on && ask) {
    if (store.get() === 'yes') start(); else if (store.get() !== 'no') ask.hidden = false;
    $$('button', ask).forEach(b => b.addEventListener('click', () => { const was = ready; store.set(b.value); ask.hidden = true; if (b.value === 'yes') start(); else if (was) location.reload(); }));
    $('[data-choices]')?.addEventListener('click', () => { ask.hidden = false; $('button', ask).focus(); });
  }
  document.addEventListener('click', e => { if (e.target.closest('a[href^="tel:"]')) track('call'); });

  // Keep the ad's labels in the address as people move round the site, so nothing needs storing.
  const utm = [...new URLSearchParams(location.search)].filter(([k, v]) => /^utm_(source|medium|campaign|content)$/.test(k) && /^[\w.\- ]{1,60}$/.test(v));
  if (utm.length) document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (!a || a.origin !== location.origin || a.getAttribute('href').startsWith('#')) return; const u = new URL(a.href); utm.forEach(([k, v]) => u.searchParams.set(k, v)); a.href = u; }, true);
  const ref = utm.filter(([k]) => k !== 'utm_medium').map(x => x[1]).join(' / ');

  // ---- Rent receipt
  const r = $('[data-receipt]');
  if (r) {
    const rent = $('#r-rent', r), per = $('#r-per', r), range = $('#r-ago', r);
    const say = m => m < 12 ? `${m} month${m > 1 ? 's' : ''}` : `${Math.floor(m / 12)} year${m > 23 ? 's' : ''}${m % 12 ? ` ${m % 12} month${m % 12 > 1 ? 's' : ''}` : ''}`;
    const draw = () => {
      const m = +range.value, n = Math.max(0, Math.min(5000, parseFloat(rent.value) || 0)), total = per.value === 'month' ? n * m : n * 52 / 12 * m;
      $('[data-ago]', r).textContent = say(m) + ' ago'; range.setAttribute('aria-valuetext', say(m) + ' ago'); $('[data-total]', r).textContent = money(total);
    };
    let used; r.addEventListener('input', () => { draw(); if (!used) { used = true; track('rent_tool'); $('[data-eg]', r).textContent = 'Based on the figures you entered.'; } const o = $(`[name=ago][value="${+range.value < 3 ? '2 weeks to 3 months' : +range.value < 12 ? '3 months to a year' : '1 to 6 years'}"]`); if (o) o.checked = true; });
    draw();
  }

  // ---- The check: one question at a time, then a next step for everyone
  const f = $('[data-check]');
  if (f) {
    const E = f.elements, steps = $$('[data-step]', f), out = $('[data-result]', f), contact = $('[data-contact]', f), nav = $('.nav', f), err = $('.err', f), sent = $('.sent', f), bar = $('.bar i', f);
    const val = n => E[n]?.value || '';
    const list = () => { const l = steps.filter(s => !s.hasAttribute('data-set')).map(s => s.dataset.step); return l.filter(s => !(s === 'ago' && val('told') === 'No, not yet') && !(s !== 'landlord' && /^(Private|I own)/.test(val('landlord')))); };
    let at = 'landlord', began = false;
    const paint = move => {
      const l = list(), i = l.indexOf(at); steps.forEach(s => s.hidden = s.dataset.step !== at); out.hidden = contact.hidden = at !== 'end'; err.textContent = '';
      $('[data-back]', f).hidden = at === 'landlord'; $('[data-next]', f).hidden = at === 'end'; bar.style.width = (at === 'end' ? 100 : (i + .15) / l.length * 100) + '%';
      $('.count-q', f).textContent = at === 'end' ? 'Your next step' : `Question ${i + 1} of ${l.length}`;
      if (move) { const t = at === 'end' ? out : $('legend', steps.find(s => s.dataset.step === at)); t.tabIndex = -1; t.focus({ preventScroll: true }); if (f.getBoundingClientRect().top < 0) f.scrollIntoView(); }
    };
    const next = () => {
      if (!val(at)) { err.textContent = 'Choose one to carry on.'; return; }
      if (!began) { began = true; track('check_started'); }
      const l = list(), i = l.indexOf(at); at = l[i + 1] || 'end'; if (at === 'end') { result(); track('check_done'); } paint(true);
    };
    const result = () => {
      const who = val('landlord'), old = val('ago'), R = []; let h, p, talk = true;
      if (val('danger') === 'Yes') R.push(['strong', 'First, ring your landlord’s emergency repairs line. If you smell gas, get out and ring 0800 111 999. If a life is at risk, ring 999.']);
      if (/^Private/.test(who)) { talk = false; h = 'We can’t act for you, but free help is available'; p = 'Your council’s environmental health team can inspect your home and order a private landlord to act. Shelter’s advice is free.'; R.push(['a', 'Get help from Shelter', 'https://england.shelter.org.uk/housing_advice/repairs']); }
      else if (/^I own/.test(who)) { talk = false; h = 'Start with your lease'; p = 'It says who has to repair what. The Leasehold Advisory Service can help you read it, for free.'; R.push(['a', 'Get help from LEASE', 'https://www.lease-advice.org/']); }
      else if (val('told') === 'No, not yet') { h = 'Report it today'; p = 'Your landlord’s duty usually starts once it knows. Send a message now and keep a copy. If it isn’t fixed, come back to us.'; const s = E.problem.options ? E.problem.selectedOptions[0].dataset.slug : [...$$('[name=problem]', f)].find(x => x.checked || x.type === 'hidden')?.dataset.slug; R.push(['a', 'Copy a message to send', s ? `${f.dataset.base}problems/${s}/#say` : `${f.dataset.base}problems/`]); }
      else if (old === 'Less than 2 weeks') { h = 'Keep a note of the deadline'; p = 'For a serious risk, your landlord has 10 working days to investigate and 5 more to make it safe. Note the date you reported it. We can talk through what to do if they miss it.'; }
      else if (old === 'More than 6 years') { h = 'Get advice soon'; p = 'There’s usually a 6-year limit on repair claims, and 3 years for an injury or illness. If the problem is still there, you may still have options. A call will help you find out.'; }
      else { h = 'We may be able to help'; p = 'You told them, and it still isn’t fixed. We’ll go through what happened and whether a solicitor can take it on. Not every case becomes a claim, and we’ll say so if yours won’t.'; }
      out.replaceChildren(el('h3', h), ...R.filter(x => x[0] === 'strong').map(x => el('p', x[1], 'urgent')), el('p', p), ...R.filter(x => x[0] === 'a').map(x => { const w = el('p'); w.append(link(x[2], x[1], 'btn')); return w; }));
      contact.toggleAttribute('data-off', !talk); f.dataset.talk = talk ? '1' : '';
    };
    f.classList.add('live'); paint(false);
    $('[data-next]', f).addEventListener('click', next);
    $('[data-back]', f).addEventListener('click', () => { const l = list(); at = at === 'end' ? l.at(-1) : l[Math.max(0, l.indexOf(at) - 1)]; paint(true); });
    // A tap moves on by itself. Arrow keys only select, so keyboard users press Next.
    $$('.opt', f).forEach(o => o.addEventListener('click', e => { if (e.target.tagName !== 'INPUT' && e.detail) setTimeout(next, 160); }));
    f.addEventListener('submit', async e => {
      e.preventDefault(); err.textContent = ''; sent.replaceChildren(); if (at !== 'end') return next(); if (!f.dataset.talk || E.website.value) return;
      const stop = (t, n) => { err.textContent = t; n.focus(); };
      if (!E.name.value.trim()) return stop('Enter your name so we know who to ask for.', E.name);
      if (!/^(\+44|0044|0)\d{9,10}$/.test(E.phone.value.replace(/[\s()-]/g, ''))) return stop('Enter a UK phone number, like 07700 900123.', E.phone);
      const tel = () => $('.top .tel').cloneNode(true), fail = () => sent.replaceChildren('We couldn’t send your request. Please ring us instead.', tel());
      const lines = [['Name', E.name.value.trim()], ['Phone', E.phone.value.trim()], ['Rents from', val('landlord')], ['Problem', val('problem')], ['Told them', val('told')], ['How long ago', val('told') === 'No, not yet' ? '' : val('ago')], ['In danger now', val('danger')], ['Ref', ref || E.page.value]].filter(x => x[1]);
      if (f.hasAttribute('data-wa')) { // The visitor presses send in WhatsApp, so never claim it has been sent
        if (!f.dataset.wa) return fail();
        const url = `https://wa.me/${f.dataset.wa}?text=${encodeURIComponent('Please call me about my repairs.\n\n' + lines.map(x => x.join(': ')).join('\n'))}`;
        sent.replaceChildren(el('strong', 'Press send in WhatsApp to finish.'), el('p', 'We’ll call you within 24 hours of getting your message.'), link(url, 'Open WhatsApp again'), el('p', 'Not on WhatsApp? Ring us instead.'), tel());
        track('lead'); const w = window.open(url, '_blank'); if (w) w.opener = null; else location.href = url; return;
      }
      const btn = $('[type=submit]', contact); btn.disabled = true;
      try { const d = new FormData(f); d.set('ref', ref); const r = await fetch(f.action, { method: 'POST', body: d, headers: { Accept: 'application/json' } }); if (!r.ok) throw 0; contact.replaceChildren(el('h3', 'We’ve got your request'), el('p', 'We’ll call you within 24 hours on the number you gave us.')); track('lead'); }
      catch { fail(); btn.disabled = false; }
    });
  }

  // ---- Copy a message
  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => { const t = document.getElementById(b.dataset.copy), was = b.textContent; try { await navigator.clipboard.writeText(t.textContent); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren(t); b.textContent = 'Selected. Copy it now'; } track('message_copied'); setTimeout(() => b.textContent = was, 2500); }));

  // ---- Question search, shared by the search box and the chat
  let data;
  const stop = new Set('a an the my our your i me we you it is are am be was do does did can could will would should have has had to of in on for and or if what how when who why which with from at by not get there this that they their them im ive any so as about much many council housing association landlord house home flat wont dont cant isnt best good fix'.split(' '));
  const same = [['mould', 'mold', 'mildew', 'moldy', 'mouldy', 'fungus'], ['damp', 'wet', 'condensation'], ['evict', 'evicted', 'eviction', 'kicked', 'thrown'], ['compensation', 'compo', 'payout', 'money', 'pay', 'paid'], ['cost', 'fee', 'price', 'free', 'charge'], ['boiler', 'heating', 'heat', 'radiator', 'cold', 'hot'], ['leak', 'water', 'flood', 'drip'], ['rat', 'mice', 'mouse', 'pest', 'cockroach', 'bedbug', 'vermin', 'infestation'], ['solicitor', 'lawyer', 'legal'], ['ill', 'sick', 'health', 'asthma', 'breathing'], ['child', 'baby', 'kid'], ['proof', 'evidence', 'photo'], ['electric', 'socket', 'wiring', 'wire', 'electrical'], ['claim', 'sue', 'court'], ['long', 'deadline', 'time', 'days'], ['door', 'lock'], ['rent', 'arrears'], ['above', 'upstairs', 'neighbour']];
  const stem = w => w.replace(/(ings?|ed|es|s)$/, m => w.length - m.length > 2 ? '' : m);
  const words = t => t.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const near = (a, b) => { // one typo apart, including swapped letters
    if (a === b) return true; if (a.length < 4 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)); };
  const groups = same.map(g => g.map(stem));
  const get = async () => data ||= (await (await fetch('/thetenantfirst/two/questions.json')).json()).map(d => ({ ...d, tq: words(d.q).map(stem), tk: words(d.k).map(stem), ta: new Set(words(d.a).map(stem)) }));
  const hit = (list, t) => list.some(w => w === t || (t.length > 3 && w.startsWith(t))) ? 1 : list.some(w => near(w, t)) ? .7 : 0;
  const rank = (text, loose) => {
    const all = words(text), key = all.filter(w => !stop.has(w)); let terms = (key.length ? key : all).map(stem);
    if (loose) terms = terms.filter(t => t.length > 2 && (groups.some(g => g.some(w => near(w, t))) || data.some(d => d.tq.includes(t)))); if (!terms.length) return [];
    return data.map(d => {
      let s = 0, n = 0;
      for (const t of terms) {
        const g = groups.find(g => g.some(w => near(w, t))) || [], syn = g.some(w => d.tq.includes(w));
        const p = Math.max(hit(d.tq, t) * 6, hit(d.tk, t) * 4, syn ? 3 : 0, d.ta.has(t) ? 1.500 : 0); if (p) n++; s += p;
      }
      return [n * 2 < terms.length ? 0 : s * (n / terms.length) + (d.q.toLowerCase().includes(text.toLowerCase().trim()) ? 4 : 0), d];
    }).filter(x => x[0] >= 2).sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1]);
  };

  // Question search: answers stay out of the way until someone looks for them
  const box = $('[data-finder]');
  if (box) {
    const input = $('input', box), hits = $('.hits', box), count = $('.count', box), browse = $('[data-browse]');
    let timer;
    const show = async () => {
      const t = input.value.trim(); if (t.length < 3) { hits.replaceChildren(); count.textContent = ''; if (browse) browse.hidden = false; return; }
      try { await get(); } catch { count.textContent = 'Search isn’t working right now. Browse by subject instead.'; return; }
      const r = rank(t); if (browse) browse.hidden = true;
      if (!r.length) { count.textContent = 'We haven’t got an answer to that yet.'; const d = el('div', '', 'none'); d.append(el('p', 'Answer five quick questions instead, and ask us when we call you.'), link('/thetenantfirst/two/check/#check', 'Check where I stand', 'btn')); hits.replaceChildren(d); }
      else {
        count.textContent = r.length === 1 ? '1 answer' : `${r.length} closest answers`;
        hits.replaceChildren(...r.map((d, i) => {
          const q = el('details', '', 'qa'), s = el('summary'), b = el('div'), w = el('p', '', 'where'); q.open = !i; s.append(el('h3', d.q)); b.append(el('p', d.a));
          w.append(link(`/thetenantfirst/two/questions/${d.c}/#${d.i}`, 'More answers like this')); if (d.s) w.append(' | Source: ', link(d.s, d.n)); b.append(w); q.append(s, b); return q; }));
      }
      clearTimeout(timer); timer = setTimeout(() => track('question_search'), 1200);
    };
    let wait; input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(show, 120); });
    input.addEventListener('focus', () => get().catch(() => {}), { once: true });
    $('form', box).addEventListener('submit', e => { e.preventDefault(); show(); });
    $$('[data-try]').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.try; show(); box.scrollIntoView({ block: 'nearest' }); }));
    const q = new URLSearchParams(location.search).get('q'); if (q) { input.value = q; show(); }
  }

  // ---- Chat: automatic answers from the question library, then a person on WhatsApp or the phone
  const panel = $('[data-chat]'), out = $('.log', panel), ci = $('#chat-in'), callLink = $('.dock a[href^="tel:"]').href, callText = $('.tel').textContent;
  let opener, asked = '', greeted = false;
  const bubble = (cls, ...kids) => { const d = el('div', '', 'msg ' + cls); d.append(...kids); out.append(d); d.scrollIntoView({ block: 'nearest' }); out.scrollTop = cls === 'you' ? out.scrollHeight : Math.max(0, d.offsetTop - 60); return d; };
  const picks = list => { const d = el('div', '', 'picks'); list.forEach(([t, go]) => { const b = el('button', t); b.type = 'button'; b.addEventListener('click', go); d.append(b); }); return d; };
  const ways = () => { const d = el('div', '', 'picks'), w = link('#', 'Carry on in WhatsApp'), c = link(callLink, 'Call ' + callText); w.dataset.whatsapp = $('[data-whatsapp]').dataset.whatsapp; w.target = '_blank'; w.rel = 'noopener'; d.append(w, c); return d; };
  const answer = d => { const more = el('p', '', 'where'); if (d.s) more.append('Source: ', link(d.s, d.n)); return [el('strong', d.q), el('p', d.a), more]; };
  const reply = async text => {
    const t = text.toLowerCase();
    if (/suicid|kill myself|end my life|self.?harm/.test(t)) return bubble('us', el('p', 'I’m sorry things are this hard. You can ring Samaritans free on 116 123, at any time. If you’re in danger now, ring 999.'));
    if (/^(hi|hiya|hello|hey|thanks|thank you|cheers|ok|okay)\b.{0,12}$/.test(t)) return bubble('us', el('p', /^(th|ch|ok)/.test(t) ? 'You’re welcome. Ask me anything else about your repairs.' : 'Hello. What’s wrong with your home, or what would you like to know?'));
    if (/\bgas\b|gas leak|spark|electric shock|shocks\b|collaps|carbon monoxide|\bon fire\b/.test(t)) bubble('us urgent', el('p', 'In danger now? If you smell gas, get out and ring 0800 111 999. If a life is at risk, ring 999. Then ring your landlord’s emergency repairs line.'));
    if (/\b(human|real person|a person|agent|adviser|speak to|talk to|call me|ring me)\b/.test(t)) return bubble('us', el('p', 'You can reach a person on WhatsApp or by phone.'), ways());
    try { await get(); } catch { return bubble('us', el('p', 'I can’t load the answers right now. Please message or call us instead.'), ways()); }
    let r = rank(text); if (!r.length) r = rank(text, true);
    if (!r.length) return bubble('us', el('p', 'I haven’t got an answer to that. Try a few words, like “mould in bedroom”, or ask a person.'), ways());
    bubble('us', ...answer(r[0]), ...(r[1] ? [el('p', 'Did you mean one of these?', 'also'), picks(r.slice(1, 3).map(d => [d.q, () => { bubble('you', el('p', d.q)); asked = d.q; bubble('us', ...answer(d), ways()); }]))] : []), ways());
  };
  const send = async text => { asked = text; bubble('you', el('p', text)); await reply(text); };
  const openChat = from => {
    opener = from || document.activeElement; panel.hidden = false; toast.hidden = true;
    if (!greeted) { greeted = true; track('chat_opened'); bubble('us', el('p', 'Hello. I give automatic answers about council and housing association repairs in England. What do you need help with?'), picks(['Mould keeps coming back', 'No heating or hot water', 'How much compensation?', 'Can I be evicted?'].map(x => [x, () => send(x)]))); get().catch(() => {}); }
    ci.focus();
  };
  const closeChat = () => { panel.hidden = true; opener?.focus?.(); };
  $$('[data-chat-open]').forEach(b => b.addEventListener('click', () => panel.hidden ? openChat(b) : closeChat()));
  $('[data-chat-close]').addEventListener('click', closeChat);
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') closeChat(); });
  $('form', panel).addEventListener('submit', e => { e.preventDefault(); const t = ci.value.trim(); if (!t) return ci.focus(); ci.value = ''; send(t); });

  // ---- WhatsApp buttons: say what it's about and which advert it came from
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-whatsapp]'); if (!a) return;
    if (!a.dataset.whatsapp) { e.preventDefault(); if (panel.hidden) openChat(a); bubble('us', el('p', 'WhatsApp isn’t connected in this draft yet. Please call instead.'), (() => { const d = el('div', '', 'picks'); d.append(link(callLink, 'Call ' + callText)); return d; })()); return; }
    const inChat = panel.contains(a) && asked, about = a.dataset.about;
    a.href = `https://wa.me/${a.dataset.whatsapp}?text=${encodeURIComponent(`Hello, I’d like some help with repairs to my home.${about ? `\nProblem: ${about}` : ''}${inChat ? `\nMy question: ${asked}` : ''}${ref ? `\nRef: ${ref}` : ''}`)}`; track('whatsapp');
  }, true);

  // ---- Fact cards: one at a time, never over a form someone is filling in. Closing one stops them for the visit.
  const toast = $('[data-toast]'), cards = [...$('[data-facts]').content.children], mem = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };
  let turn = +mem.get('fact') || 0, left = 0, held = false;
  const busy = () => { const c = $('[data-check]')?.getBoundingClientRect(); return document.hidden || !panel.hidden || (ask && !ask.hidden) || /INPUT|SELECT/.test(document.activeElement?.tagName) || (innerWidth < 761 && ((c && c.top < innerHeight && c.bottom > 0) || ($('.hero .cta')?.getBoundingClientRect().bottom > 60))); };
  const tick = () => {
    if (mem.get('fact-off') || turn >= cards.length) { if (!toast.hidden && !held && --left <= 0) toast.hidden = true; if (toast.hidden) clearInterval(clock); return; }
    if (!toast.hidden) { if (busy()) { toast.hidden = true; left = 12; } else if (!held && --left <= 0) { toast.hidden = true; left = 18; } return; }
    if (--left > 0 || busy()) return;
    $('[data-toast-body]', toast).replaceChildren(cards[turn].cloneNode(true)); mem.set('fact', ++turn); toast.hidden = false; left = 11;
  };
  left = 6; const clock = setInterval(tick, 1000);
  ['mouseenter', 'focusin'].forEach(n => toast.addEventListener(n, () => held = true)); ['mouseleave', 'focusout'].forEach(n => toast.addEventListener(n, () => held = false));
  $('[data-toast-close]').addEventListener('click', () => { mem.set('fact-off', '1'); toast.hidden = true; });

  // Open the answer someone linked to
  const jump = () => { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t?.matches('details')) { t.open = true; t.scrollIntoView(); } };
  addEventListener('hashchange', jump); jump();
}
