/* Product tour: the 13 screens of today's demo (data.scenes), drawn as one scrolling section.
   The Claude connector chat types itself out when it scrolls into view. */
(function () {
  const Q = window.QA, E = Q.esc;
  const $ = (id) => document.getElementById(id);

  // scene → the autopilot step that shows the same moment in depth
  const STEP = { cr: 'cr', generate: 'generate', dedupe: 'dedupe', qc: 'qc', gate: 'gate', 'mcp-claude': 'mcp-generate', run: 'cua-manual', hybrid: 'hybrid' };
  const AGENT = { Describe: 'Manual QA Agent', 'Test Set': 'Manual QA Agent', Investigation: 'Exploratory QA Agent', 'BVA script': 'Script · no model' };

  const list = (xs, f) => (xs || []).map(f).join('');
  const tone = (v) => (v === 'PASS' ? 'pass' : v === 'FAIL' ? 'fail' : 'warn');

  const V = {
    pain: (s) => `<div class="p-pain">${list(s.cards, (c) => `<div class="p-bad"><span class="x" aria-hidden="true">✕</span><b>${E(c.h)}</b><p>${E(c.p)}</p></div>`)}</div>`,

    loop: (s) => `<ol class="p-rail">${list(s.steps, (x) => `<li class="${/Claude/.test(x.h) ? 'hl' : ''}"><span class="n mono">${E(x.n)}</span><b>${E(x.h)}</b><small>${E(x.p)}</small></li>`)}</ol>`,

    cr: (s) => `<div class="v-stack">${list(s.mrs, (m) => `<div class="v-row ${m.bugs.length ? '' : 'good'}"><span class="l"><b><span class="mono">${E(m.label)} ${E(m.iid)}</span></b>${m.bugs.length ? list(m.bugs, (b) => `<small><span class="tag ${b.sev === 'HIGH' ? 'fail' : 'warn'}">${E(b.sev)} ${E(b.f)}</span> ${E(b.t)}</small>`) : '<small>No findings</small>'}</span><span class="r"><span class="tag ${m.bugs.length ? 'warn' : 'pass'}">${E(m.verdict)}</span></span></div>`)}</div>`,

    generate: (s) => `<div class="panel p-ticket"><div class="mono p-key">${E(s.ticket.key)}</div><b>${E(s.ticket.summary)}</b><ol>${list(s.ticket.ac, (a, i) => `<li><span class="mono">AC${i + 1}</span>${E(a)}</li>`)}</ol></div><div class="p-pills">${list(s.pills, (p) => `<span class="chip cyan">${E(p)}</span>`)}</div>`,

    dedupe: (s) => `<div class="p-big"><span class="mono">${E(s.before)}</span><span class="arr" aria-hidden="true">→</span><span class="mono teal">${E(s.after)}</span><small>cases after merging only true duplicates</small></div><ul class="p-checks">${list(s.highlights, (h) => `<li>${E(h)}</li>`)}</ul>`,

    qc: (s) => `<ul class="p-checks">${list(s.highlights, (h) => `<li class="${/Invented|flagged/.test(h) ? 'hot' : ''}">${E(h)}</li>`)}</ul>`,

    gate: (s) => `<div class="bars">${list(s.scores, (x) => `<div class="bar"><span>${E(x.l)}</span><span class="t"><i style="width:${x.s}%"></i></span><span class="n">${x.s}</span></div>`)}</div><div class="p-pills"><span class="chip teal">Overall ${E(s.overall)} · ${s.passed ? 'passed' : 'held'}</span>${list(s.house, (h) => `<span class="chip">${E(h)}</span>`)}</div>`,

    'mcp-claude': (s) => `<div class="p-claude">
        <div class="p-chatwin" aria-label="Sample chat with the QA connector">
          <div class="p-chathead"><span class="p-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="mono">Claude · QA connector</span><span class="chip teal mono">${E(s.whoami)}</span></div>
          <ol class="p-stages" aria-label="The journey in this chat">${list(STAGES, (x, i) => `<li data-st="${E(x)}"><i class="mono">${i + 1}</i>${E(x)}</li>`)}</ol>
          <div class="chat p-thread" data-thread>${list(s.journey || s.thread, chatItem)}<div class="msg agent p-typing" aria-hidden="true"><i></i><i></i><i></i></div></div>
          <button class="btn sm p-replay" type="button" data-replay>↺ Replay the chat</button>
        </div>
        <div class="p-cmds">
          <p class="eyebrow">Slash commands</p>
          <ul>${list(s.commands, (c) => `<li><code class="mono">${E(c.cmd)}</code><span>${E(c.p)}</span></li>`)}</ul>
          <div class="p-where"><span class="chip cyan">claude.ai · OAuth</span><span class="chip cyan">Claude Code · personal token</span><span class="chip">Your permissions, no shared keys</span></div>
        </div>
      </div>`,

    run: (s) => `<div class="p-agents">${list(s.panels, (p) => `<div class="p-agent"><span class="tag violet">${E(AGENT[p.tag] || 'Agent')}</span><b>${E(p.tag)}</b><small class="mono">${E(p.h)}</small><ol>${list(p.lines, (l) => `<li class="${/FAIL|wrong|says Navy|stays/.test(l) ? 'hot' : ''}">${E(l)}</li>`)}</ol></div>`)}</div>`,

    hybrid: (s) => `<ol class="p-ladder">${list(s.ladder, (x) => `<li><span class="n mono">${E(x.n)}</span><b>${E(x.h)}</b><small>${E(x.p)}</small></li>`)}</ol>
      <div class="v-stack" style="margin-top:12px">${list(s.rows, (r) => `<div class="v-row ${r.v === 'FAIL' ? 'hot' : ''}"><span class="l"><b>${E(r.case)}</b><small>${E(r.why)} · ${E(r.route)}</small></span><span class="r"><span class="tag ${tone(r.v)}">${E(r.v)}</span></span></div>`)}</div>
      <p class="v-note">${E(s.note)}</p>`,

    platform: (s) => `<div class="p-grid">${list(s.grid, (g) => `<div class="${/Claude|Cortex/.test(g.h) ? 'hl' : ''}"><b>${E(g.h)}</b><small>${E(g.p)}</small></div>`)}</div>`,

    close: (s) => `<div class="p-close"><button class="btn primary" type="button" data-launch>${E(s.cta || 'Launch Autopilot →')}</button><a class="btn" href="live/">Fly through it in 3D →</a></div>`,
  };

  /* The chat journey, built from the same data as the guided steps so every number matches:
     generate the cases, run them, share the report, then report the bug with its evidence. Nothing is
     filed without the tester's yes. */
  const STAGES = ['Generate', 'Run', 'Report', 'Bug'];
  function chatJourney(D, s) {
    const st = (id) => Q.step(D, id);
    const mg = st('mcp-generate'), ts = st('cua-testset'), ev = st('evidence'), bug = st('bug').bug, jp = st('jira-panel').panel;
    const dd = ((st('done').summary || []).find((x) => x.l === 'Dedupe') || {}).v || '';
    const fail = ts.runs.find((r) => r.v === 'FAIL') || {}, pass = ts.runs.filter((r) => r.v === 'PASS').length;
    const fkey = (/\((F\d)\)/.exec(fail.case || '') || [])[1] || 'failed';
    const env = jp.envs.find((e) => /sandbox/i.test(e.n)) || jp.envs[0];
    const evidence = ev.items.filter((x) => /Shopper saw|Page held|Server said|Recording/.test(x.k));
    const you = (text) => ({ who: 'you', text }), agent = (text) => ({ who: 'agent', text });
    return [
      { stage: 'Generate' },
      you(`/generate ${jp.issue}`),
      agent(`Drafting from the Story, its acceptance criteria and the code review · run ${mg.runId}`),
      agent(`${mg.thread[1].text}${dd ? ` · dedupe ${dd.split(' · ')[0]}` : ''}`),
      you(mg.thread[2].text),
      agent(mg.thread[3].text),
      you(`/save ${ts.set.key}`),
      agent(mg.thread[7].text),
      { stage: 'Run' },
      you(s.thread[2].text),
      agent(s.thread[3].text),
      you(s.thread[4].text),
      agent(`Running ${ts.set.selected} cases on ${ts.set.env} in a real browser…`),
      agent(s.thread[5].text),
      { stage: 'Report' },
      { who: 'agent', card: 'report', key: ts.set.key, sub: `${ts.set.env} · ${ts.set.cost.split(' ·')[0]}`, pass, total: ts.runs.length, rows: ts.runs, note: ts.batch },
      you('Share the report with the team'),
      agent(`Shared · report link copied · results posted on ${jp.issue} (${env.n} tab) · the Story shows ${jp.verdict}`),
      { stage: 'Bug' },
      you(`Report the ${fkey} bug with the evidence`),
      { who: 'agent', card: 'bug', sev: bug.sev, summary: bug.summary, evidence, repro: bug.repro },
      agent('Draft only · nothing goes to Jira without you · sync it?'),
      you('yes, sync'),
      agent(`Synced to Jira · ${bug.sev} · linked to ${jp.issue} · ${evidence.length} pieces of evidence attached`),
    ];
  }
  const CARD = {
    report: (c) => `<div class="msg agent p-card"><div class="p-card-h"><b>Report · ${E(c.key)}</b><span class="tag ${c.pass < c.total ? 'fail' : 'pass'}">${c.pass}/${c.total} pass</span></div>
      <small class="mono">${E(c.sub)}</small><ul class="p-runs">${list(c.rows, (r) => `<li class="${r.v === 'FAIL' ? 'hot' : ''}"><span>${E(r.case)}</span><span class="mono">${E(r.cost)}</span><span class="tag ${tone(r.v)}">${E(r.v)}</span></li>`)}</ul>${c.note ? `<p class="p-card-n">${E(c.note)}</p>` : ''}</div>`,
    bug: (c) => `<div class="msg agent p-card bug"><div class="p-card-h"><b>Draft defect</b><span class="tag fail">${E(c.sev)}</span></div><p class="p-card-t">${E(c.summary)}</p>
      <p class="eyebrow">Evidence</p><ul class="p-ev">${list(c.evidence, (x) => `<li><span class="mono">${E(x.k)}</span><span>${E(x.v)}</span></li>`)}</ul>
      <p class="eyebrow">Steps to reproduce</p><ol class="p-repro">${list(c.repro, (r) => `<li>${E(r)}</li>`)}</ol></div>`,
  };
  function chatItem(m) {
    if (m.stage) return `<div class="msg p-sep" data-stage="${E(m.stage)}"><span class="mono">${STAGES.indexOf(m.stage) + 1} · ${E(m.stage)}</span></div>`;
    if (m.card) return CARD[m.card](m);
    return `<div class="msg ${m.who === 'you' ? 'you' : 'agent'}">${E(m.text)}</div>`;
  }

  // the typed chat: messages appear one by one at reading pace, with a typing dot before each agent reply;
  // the stage tracker above it lights up as the chat moves from one stage to the next
  function playChat(win) {
    const th = win.querySelector('[data-thread]'), msgs = [...th.querySelectorAll('.msg:not(.p-typing)')], dots = th.querySelector('.p-typing');
    const stages = [...win.querySelectorAll('[data-st]')];
    const mark = (name) => { const k = STAGES.indexOf(name); stages.forEach((x, j) => { x.classList.toggle('on', j === k); x.classList.toggle('done', j < k); }); };
    const readMs = (m) => Math.min(2800, Math.max(700, 300 + words(m.innerText) * 120));
    clearTimeout(win._t);
    if (Q.reduced) { msgs.forEach((m) => m.classList.add('on')); dots.classList.remove('on'); stages.forEach((x) => x.classList.add('done')); return; }
    msgs.forEach((m) => m.classList.remove('on')); mark(''); win.dataset.playing = '';
    let i = 0;
    const next = () => {
      if (i >= msgs.length) { dots.classList.remove('on'); stages.forEach((x) => { x.classList.remove('on'); x.classList.add('done'); }); delete win.dataset.playing; return; }
      const m = msgs[i];
      if (m.dataset.stage) { mark(m.dataset.stage); m.classList.add('on'); follow(m); i++; win._t = setTimeout(next, 500); }
      else if (m.classList.contains('agent')) {
        th.insertBefore(dots, m); dots.classList.add('on'); follow(dots);
        win._t = setTimeout(() => { dots.classList.remove('on'); m.classList.add('on'); follow(m); i++; win._t = setTimeout(next, readMs(m)); }, m.classList.contains('p-card') ? 1300 : 900);
      } else { m.classList.add('on'); follow(m); i++; win._t = setTimeout(next, readMs(m)); }
    };
    next();
  }

  /* Cards scroll inside, like the step card above. When a card is on screen and has more than fits,
     it scrolls itself down to each part at reading pace (165 ms a word). Scrolling it yourself (wheel,
     touch, keys or the scrollbar) holds it; it carries on 1.5 s after you stop, never jumping back. */
  const MS_PER_WORD = 165, IDLE_MS = 1500, PAD = 56;
  const words = (t) => String(t || '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const readMs = (w) => Math.min(4200, Math.max(700, 300 + w * MS_PER_WORD));
  const busy = (c) => c._touch || performance.now() - (c._user || 0) < IDLE_MS;
  // scroll a card so an element shows: only down, and never past the element's top
  function bring(c, el) {
    if (c.scrollHeight <= c.clientHeight + 2 || busy(c)) return;
    const pr = c.getBoundingClientRect(), r = el.getBoundingClientRect();
    const below = r.bottom - pr.bottom + PAD;
    if (below <= 0) return;
    const d = Math.min(below, r.top - pr.top - 16);
    if (d > 0) c.scrollBy({ top: d, behavior: Q.reduced ? 'auto' : 'smooth' });
  }
  function follow(el) { const c = el.closest('.pscene'); if (c) bring(c, el); }
  function partsOf(root) {
    const out = [];
    const walk = (el) => { for (const c of el.children) { const h = c.getBoundingClientRect().height; if (!h) continue; if (h > 220 && c.children.length > 1) walk(c); else out.push(c); } };
    walk(root);
    return out;
  }
  function pace(c) {
    const user = () => { c._user = performance.now(); };
    c.addEventListener('wheel', user, { passive: true });
    c.addEventListener('moreclick', user);
    c.addEventListener('touchstart', () => { c._touch = true; user(); }, { passive: true });
    c.addEventListener('touchmove', user, { passive: true });
    c.addEventListener('touchend', (e) => { c._touch = e.touches.length > 0; user(); }, { passive: true });
    c.addEventListener('touchcancel', () => { c._touch = false; user(); }, { passive: true });
    c.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.clientX - c.getBoundingClientRect().left >= c.clientWidth) user(); });
    c.addEventListener('scroll', () => { if (busy(c)) user(); }, { passive: true }); // a flick: wait until it stands still
    if (Q.reduced || c.querySelector('[data-thread]') || !('IntersectionObserver' in window)) return; // the chat moves itself
    let timer = 0, queue = null;
    const tick = () => {
      timer = 0;
      if (!queue || !queue.length) return;
      if (busy(c)) { timer = setTimeout(tick, 400); return; }
      // what the reader has already scrolled past counts as read
      const pb = c.getBoundingClientRect().bottom;
      while (queue.length && queue[0].getBoundingClientRect().bottom <= pb + 4) queue.shift();
      const el = queue.shift();
      if (!el) return;
      bring(c, el);
      timer = setTimeout(tick, readMs(words(el.innerText)));
    };
    new IntersectionObserver(([en]) => {
      clearTimeout(timer); timer = 0;
      if (!en.isIntersecting || c.scrollHeight <= c.clientHeight + 2) return;
      if (!queue) queue = partsOf(c.querySelector('.p-visual'));
      // start once the copy has been read
      timer = setTimeout(tick, readMs(words(c.querySelector('.p-copy').innerText)));
    }, { threshold: 0.6 }).observe(c);
  }
  // keys: on a card that is in the middle of the screen, ↑ ↓ Space PageUp PageDown scroll the card first,
  // then the page once the card is at its end (the step card above has its own keys)
  function onKey(e) {
    const t = e.target || document.body;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    if ((e.key === ' ' || e.key === 'Spacebar') && t.closest && t.closest('button, a')) return;
    const stepPx = Math.max(48, Math.round(innerHeight * 0.12)), pagePx = Math.max(96, Math.round(innerHeight * 0.32));
    const by = ({ ArrowDown: stepPx, Down: stepPx, ArrowUp: -stepPx, Up: -stepPx, PageDown: pagePx, PageUp: -pagePx, ' ': e.shiftKey ? -stepPx : stepPx, Spacebar: e.shiftKey ? -stepPx : stepPx })[e.key];
    if (by === undefined) return;
    const mid = innerHeight / 2 + 30;
    const c = [...document.querySelectorAll('.pscene')].find((x) => { const r = x.getBoundingClientRect(); return r.top < mid && r.bottom > mid; });
    if (!c) return;
    const room = by > 0 ? c.scrollHeight - c.clientHeight - c.scrollTop : c.scrollTop;
    if (room < 2) return;
    e.preventDefault();
    c._user = performance.now();
    c.scrollBy({ top: by, behavior: Q.reduced ? 'auto' : 'smooth' });
  }

  Q.load('').then((D) => {
    const scenes = D.scenes || [], hero = scenes.find((s) => s.id === 'hero') || {}, rest = scenes.filter((s) => s.id !== 'hero');
    const mc = scenes.find((s) => s.id === 'mcp-claude');
    if (mc) { try { mc.journey = chatJourney(D, mc); } catch (e) { mc.journey = null; } } // falls back to the short chat
    $('p-title').textContent = hero.title || '';
    $('p-body').textContent = hero.body || '';
    $('p-stats').innerHTML = list(hero.stats, (x) => `<div class="stat"><b class="mono">${E(x.v)}</b><span>${E(x.l)}</span></div>`);
    $('p-nav').innerHTML = list(rest, (s, i) => `<a class="chip" href="#p-${E(s.id)}"><span class="mono">${String(i + 1).padStart(2, '0')}</span> ${E(s.kicker)}</a>`);
    $('p-scenes').innerHTML = list(rest, (s, i) => {
      const feat = s.id === 'mcp-claude' || s.id === 'run';
      const deep = STEP[s.id] ? `<a class="btn sm" href="#step=${STEP[s.id]}" data-step>Open this in the autopilot →</a>` : '';
      return `<article class="card pscene scrolls reveal ${feat ? 'feat' : ''} ${s.id === 'close' ? 'closing' : ''}" id="p-${E(s.id)}" aria-labelledby="p-h-${E(s.id)}" tabindex="0" data-head>
        <div class="p-copy"><span class="eyebrow">${String(i + 1).padStart(2, '0')} · ${E(s.kicker)}</span><h3 class="h2" id="p-h-${E(s.id)}" data-head-title>${E(s.title)}</h3><p class="lead">${E(s.body)}</p>${deep}</div>
        <div class="p-visual">${(V[s.id] || (() => ''))(s)}</div></article>`;
    });
    Q.reveal($('product'));
    const cards = [...document.querySelectorAll('.pscene')];
    cards.forEach((c) => { Q.moreHint(c); pace(c); });
    addEventListener('keydown', onKey, true);

    // chat plays when it scrolls into view, once; the replay button runs it again
    const win = document.querySelector('.p-chatwin');
    if (win) {
      if ('IntersectionObserver' in window && !Q.reduced) {
        const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { playChat(win); io.disconnect(); } }, { threshold: 0.4 });
        io.observe(win);
      } else playChat(win);
      win.querySelector('[data-replay]').addEventListener('click', () => playChat(win));
    }
    // "Open this in the autopilot" and "Launch Autopilot" hand over to the guided tour above
    $('p-scenes').addEventListener('click', (e) => {
      if (e.target.closest('[data-launch]')) { $('go-form').requestSubmit(); return; }
      const a = e.target.closest('[data-step]');
      if (a) {
        e.preventDefault();
        const id = a.getAttribute('href').replace('#step=', '');
        if (Q.playFrom) Q.playFrom(id); // the autopilot plays from that step, with its card in view
        else { location.hash = a.getAttribute('href').slice(1); setTimeout(() => Q.toTour && Q.toTour(), 30); }
      }
    });
  }).catch((err) => { $('p-scenes').innerHTML = `<p class="lead">Could not load the product tour (${E(err.message)}).</p>`; });
})();
