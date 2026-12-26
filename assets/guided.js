/* Guided demo: 24 steps from data/demo.json, grouped into five phases, with autopilot. */
(function () {
  const Q = window.QA, E = Q.esc;
  const $ = (id) => document.getElementById(id);

  const PHASES = [
    { name: 'Understand', from: 0, to: 2 },
    { name: 'Generate', from: 3, to: 7 },
    { name: 'Run', from: 8, to: 13 },
    { name: 'Decide', from: 14, to: 15 },
    { name: 'Scale', from: 16, to: 23 },
  ];
  const AGENTS = {
    'cortex-intro': ['Cortex', 'Knowledge', 'Code review', 'Generate', 'Browser agent', 'Claude (MCP)', 'Learning'],
    ingest: ['Knowledge', 'Understand First'], cr: ['Code review'], generate: ['Generate'], dedupe: ['Generate · dedupe'],
    qc: ['Suite QC'], gate: ['Quality gate'], 'mcp-generate': ['Claude (MCP)'], 'cua-advisory': ['Browser agent'],
    'cua-manual': ['Browser agent'], 'cua-testset': ['Browser agent'], hybrid: ['Hybrid QA Agent'], investigation: ['Browser agent', 'QA lead sign-off'],
    evidence: ['Browser agent'], bug: ['You decide'], 'jira-panel': ['Jira'], bva: ['Script · no AI'], 'ui-design': ['Generate', 'Browser agent'],
    pagespeed: ['PageSpeed QA'], learning: ['Learning'], rules: ['Jira rules'], cortex: ['Cortex', 'All six agents'], opcost: ['Cost'], done: ['Done'],
  };

  let D, J, cur = 0, playing = false, t0 = 0, raf = 0, seen = new Set(), gateAuto = 0;

  /* ---------------- helpers ---------------- */
  const money = (s) => (String(s).match(/\$[\d,]+\.\d\d/g) || []);
  const tone = (v) => ({ PASS: 'pass', FAIL: 'fail', BLOCKED: 'warn', defect: 'fail', validated: 'pass', inconclusive: 'warn', pass: 'pass', warn: 'warn', cr: 'violet', fail: 'fail' }[v] || 'info');
  const rows = (list, fn) => list.map((x, i) => fn(x, i)).join('');
  const delay = (i) => `style="animation-delay:${Math.min(i * 90, 900)}ms"`;
  const gateState = () => { try { return JSON.parse(Q.gate.get() || '{}'); } catch (e) { return {}; } };

  /* ---------------- renderers ---------------- */
  const R = {};

  // labels on the right half of the brain sit to the left of their node, so they never run off the edge
  const label = (a, name) => { const r = a.x + 20 > 260, x = r ? -10 : 10, anc = r ? ' text-anchor="end"' : ''; return `<text x="${x}" y="3"${anc}>${E(name)}</text><text class="sub" x="${x}" y="12"${anc}>${E(a.note)}</text>`; };
  R.cortex = (s) => {
    const live = s.id === 'cortex';
    const nodes = s.agents.map((a) => {
      const name = { generate: 'Generate', 'code-review': 'Code review', knowledge: 'Knowledge', cua: 'Browser agent', mcp: 'Claude (MCP)', learning: 'Learning' }[a.id] || a.id;
      const st = live ? a.state : 'intro';
      return `<g class="node ${st}" transform="translate(${a.x + 20},${a.y + 10})"><circle class="halo" r="7"/><circle class="core" r="5"/>${label(a, name)}</g>`;
    }).join('');
    const syn = [];
    for (let i = 0; i < s.agents.length; i++) for (let j = i + 1; j < s.agents.length; j++) {
      const a = s.agents[i], b = s.agents[j];
      syn.push(`<line class="syn" x1="${a.x + 20}" y1="${a.y + 10}" x2="${b.x + 20}" y2="${b.y + 10}"/>`);
    }
    let extra = '';
    if (live) {
      extra = `<div class="v-stack" style="margin-top:14px">
        ${rows(s.tasks, (t, i) => `<div class="v-row ${t.state === 'run' ? 'good' : ''}" ${delay(i)}><span class="l"><b>${E(t.task)}</b><small>${E(t.agent === 'cua' ? 'Browser agent' : 'Claude (MCP)')}</small></span><span class="r"><span class="tag ${t.state === 'run' ? 'pass' : 'warn'}">${E(t.state === 'run' ? 'running' : 'waiting')}</span></span></div>`)}
        <div class="panel"><div class="v-title"><span>${E(s.runs.title)}</span></div><div class="strip">${s.runs.strip.split('').map((c) => `<i class="${c}" title="${{ P: 'pass', F: 'fail', E: 'error', R: 'running' }[c]}"></i>`).join('')}</div><p class="v-note" style="margin-top:8px">${E(s.runs.lines.join(' · '))}</p></div>
      </div>`;
    } else {
      extra = `<div class="agents6">${rows(s.agents, (a) => `<div><b>${E({ generate: 'Generate', 'code-review': 'Code review', knowledge: 'Knowledge', cua: 'Browser agent', mcp: 'Claude (MCP)', learning: 'Learning' }[a.id])}</b>${E(a.note)}</div>`)}</div>`;
    }
    return `<div class="cortex card deep"><svg viewBox="0 0 380 190" role="img" aria-label="Six agents on one brain">
      <ellipse class="lobe" cx="120" cy="95" rx="105" ry="78"/><ellipse class="lobe" cx="250" cy="95" rx="115" ry="80"/>
      ${syn.join('')}${nodes}</svg></div>${extra}`;
  };

  R.ticket = (s) => {
    const t = s.ticket;
    return `<div class="jira"><div class="jira-top"><span class="tag info">${E(t.key)}</span><span>${E(t.type)}</span><span class="tag warn">1 partial</span></div>
      <h4>${E(t.summary)}</h4>
      <ol class="ac">${rows(t.ac, (a, i) => `<li class="${i === 2 ? 'partial' : ''}" ${delay(i)}><span>${E(a)}</span>${i === 2 ? '<span class="tag warn">Partial</span>' : '<span class="tag pass">In code</span>'}</li>`)}</ol>
      <dl class="kv meta">${rows(t.meta, (m) => `<dt>${E(m.k)}</dt><dd>${E(m.v)}</dd>`)}</dl></div>`;
  };

  R.cr = (s) => `<div class="v-stack">${rows(s.mrs, (m, i) => `<div class="mr" ${delay(i)}><div class="mr-h"><b>${E(m.label)}</b><span class="tag ${m.bugs.length ? 'warn' : 'pass'}">${E(m.verdict)}</span></div>
      ${m.bugs.length ? `<div class="bugl">${rows(m.bugs, (b) => `<div><span class="tag ${b.sev === 'HIGH' ? 'fail' : 'warn'}">${E(b.sev)}</span><span class="tag violet">${E(b.f)}</span><span>${E(b.t)}</span></div>`)}</div>` : '<p class="v-note" style="margin-top:8px">No findings · target ' + E(m.target) + '</p>'}</div>`)}
      <p class="v-note">${E(s.note)}</p></div>`;

  R.generate = (s) => `<div class="v-stack">${rows(s.progress, (p, i) => `<div class="v-row" ${delay(i)}><span class="l">${E(p.t)}</span><span class="r"><span class="tag pass">✓</span></span></div>`)}
      <div class="panel"><div class="v-title"><span>Sample cases</span><span class="cost">${E(s.result)}</span></div>
      ${rows(s.casesPreview, (c) => `<div class="v-row"><span class="l"><b>#${c.n} ${E(c.s)}</b><small>${E(c.p)} priority</small></span><span class="r"><span class="tag ${c.badge === 'From CR' ? 'violet' : 'info'}">${E(c.badge)}</span></span></div>`)}</div></div>`;

  R.dedupe = (s) => `<div class="big"><span class="mono" id="dd-from">${s.before}</span><span class="arrow">→</span><span class="to mono" id="dd-to">${s.before}</span></div>
      <p class="v-note" style="margin:6px 0 14px">checked pair by pair · ${E(s.note.split('·')[0])}</p>
      <div class="v-stack">${rows(s.merges, (m, i) => `<div class="v-row" ${delay(i)}><span class="l"><b class="mono">${E(m.from)} → ${E(m.into)}</b><small>${E(m.why)}</small></span><span class="r"><span class="tag info">merged</span></span></div>`)}
      ${rows(s.rejected, (m, i) => `<div class="v-row good" ${delay(i + 5)}><span class="l"><b class="mono">${E(m.pair)}</b><small>${E(m.why)}</small></span><span class="r"><span class="tag pass">both kept</span></span></div>`)}</div>`;

  R.qc = (s) => `<div class="v-stack">${rows(s.rows, (r, i) => `<div class="v-row" ${delay(i)}><span class="l"><b>${E(r.l)}</b><small>${E(r.v)}</small></span><span class="r"><span class="tag ${tone(r.tone)}">${E(r.tone === 'cr' ? 'review' : r.tone)}</span></span></div>`)}<p class="v-note">${E(s.note)}</p></div>`;

  R.gate = (s) => {
    const first = s.scores.map((x) => ({ ...x, s: /Backend/.test(x.l) ? 60 : x.s }));
    const avg = Math.floor(first.reduce((a, b) => a + b.s, 0) / first.length);
    const bars = (list) => rows(list, (x) => `<div class="bar ${x.s < s.passMin ? 'low' : ''}"><span>${E(x.l)}</span><span class="t"><i style="width:${x.s}%"></i></span><span class="n">${x.s}</span></div>`);
    return `<div class="gate-head"><div class="dial"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="42"/><circle class="val" id="dial-val" cx="50" cy="50" r="42" stroke-dasharray="263.9" stroke-dashoffset="${263.9 * (1 - 0.76)}" stroke="#ffb4ab"/></svg>
        <div><b class="mono" id="dial-n">76</b><small id="dial-l" style="color:var(--err)">HELD · avg ${avg}</small></div></div>
        <div class="seg" role="group" aria-label="Review"><button type="button" aria-pressed="true" data-g="first">First review</button><button type="button" aria-pressed="false" data-g="fixed">After fix</button></div></div>
      <div class="bars" id="gate-bars" data-first='${JSON.stringify(first.map((x) => x.s))}' data-fixed='${JSON.stringify(s.scores.map((x) => x.s))}'>${bars(first)}</div>
      <div class="floor-key"><span><i></i>Floor ${s.passMin} · every area</span><span>${rows(s.extras.slice(2), (x) => `${E(x.k)}: ${E(x.v)} · `).replace(/ · $/, '')}</span></div>`;
  };

  R.mcp = (s) => `<div class="panel" style="margin-bottom:12px"><dl class="kv"><dt>Signed in as</dt><dd>${E(s.whoami)}</dd><dt>Run</dt><dd class="mono">${E(s.runId)}</dd></dl></div>
      <div class="chat">${rows(s.thread, (m, i) => `<div class="msg ${m.who}" style="animation-delay:${i * 450}ms">${E(m.text)}</div>`)}</div><p class="v-note" style="margin-top:12px">${E(s.note)}</p>`;

  R['cua-advisory'] = (s) => `<div class="v-stack">${rows(s.advisories, (a, i) => `<div class="v-row ${a.kind === 'missing' || a.kind === 'invented' ? 'hot' : ''}" ${delay(i)}><span class="l"><b>${E(a.case)}</b><small>${E(a.why)}</small></span><span class="r"><span class="tag ${a.kind === 'missing' || a.kind === 'invented' ? 'fail' : 'info'}">${E(a.kind)}</span><span class="tag violet">${E(a.action)}</span></span></div>`)}<p class="v-note">${E(s.summary)}</p></div>`;

  R['cua-manual'] = (s) => `<div class="panel"><div class="v-title"><span>Typed by the tester</span><span class="tag pass">${E(s.verdict)}</span></div><p style="font-size:15px">“${E(s.intent)}”</p></div>
      <div class="v-stack" style="margin-top:12px">${rows(s.plan, (p, i) => `<div class="v-row" style="animation-delay:${300 + i * 380}ms"><span class="l"><b>${i + 1}. ${E(p)}</b></span><span class="r"><span class="tag pass">✓</span></span></div>`)}
      <p class="v-note">${E(s.cost)} · ${E(s.artifacts.join(' · '))}</p></div>`;

  R['cua-testset'] = (s) => `<div class="v-title"><span>${E(s.set.key)} · ${E(s.set.env)}</span><span class="cost">${s.set.selected} of ${s.set.total} · ${E(s.set.cost)}</span></div>
      <div class="v-stack">${rows(s.runs, (r, i) => `<div class="v-row ${r.v === 'FAIL' ? 'hot' : ''}" ${delay(i)}><span class="l"><b>${E(r.case)}</b>${r.note ? `<small>${E(r.note)}</small>` : ''}</span><span class="r"><span class="cost">${E(r.cost)}</span><span class="tag ${tone(r.v)}">${E(r.v)}</span></span></div>`)}<p class="v-note">${E(s.batch)}</p></div>`;

  R.hybrid = (s) => `<div class="v-title"><span>${E(s.env)}</span><span class="cost">${E(s.cost)}</span></div><div class="v-stack">${rows(s.rows, (r, i) => `<div class="v-row ${r.v === 'FAIL' ? 'hot' : ''}" ${delay(i)}><span class="l"><b>${E(r.case)}</b><small>${E(r.why)} · <span class="mono">${E(r.route)}</span></small></span><span class="r"><span class="cost">${E(r.cost)}</span><span class="tag ${tone(r.v)}">${E(r.v)}</span></span></div>`)}<p class="v-note">${E(s.batch)}</p></div>`;

  R.investigation = (s) => `<div class="panel"><dl class="kv"><dt>Objective</dt><dd>${E(s.charter.objective)}</dd><dt>Signed off</dt><dd>${E(s.charter.approvedBy)} · ${s.charter.mandatory} mandatory risks</dd><dt>Must hold</dt><dd>${E(s.charter.invariants.join(' · '))}</dd></dl></div>
      <div class="v-stack" style="margin-top:12px">${rows(s.risks, (r, i) => `<div class="v-row ${r.v === 'defect' ? 'hot' : ''}" ${delay(i)}><span class="l"><b><span class="mono">${E(r.id)}</span> · ${E(r.risk)}</b><small>${E(r.note)}</small></span><span class="r"><span class="tag ${tone(r.v)}">${E(r.v)}</span></span></div>`)}<p class="v-note">${E(s.verdict)} · ${E(s.cost)}</p></div>`;

  /* Evidence inspector: the shopper's screen next to the server's answer, same moment. */
  R.evidence = (s) => {
    if (s.id === 'ui-design') return R.uidesign(s);
    const it = Object.fromEntries(s.items.map((x) => [x.k, x.v]));
    const [shown, expected] = money(it['Page held']);
    const ingest = Q.step(D, 'ingest').ticket, bug = Q.step(D, 'bug').bug, ps = Q.step(D, 'pagespeed');
    const fee = money(ingest.ac[1])[0] || '';
    const product = (bug.repro[0].match(/with (.+)$/) || [])[1] || 'Item';
    const host = String(ps.url || '').replace(/^https?:\/\//, '');
    const call = it['Server said'];
    return `<div class="inspector">
      <div class="browser"><div class="browser-bar"><span class="dots"><i></i><i></i><i></i></span><span class="url">🔒 ${E(host)}</span><span class="tag info">Screen</span></div>
        <div class="browser-body">
          <div class="toast"><span aria-hidden="true">✓</span>Gift wrap added<span class="tag pass" style="margin-left:auto">toast shown</span></div>
          <div class="line"><div class="row"><b>Northwind ${E(product)}</b><b class="mono">${E(shown)}</b></div><small>Qty 1 · size 10</small>
            <div class="row" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)"><span>☑ Express gift wrap (+${E(fee)})</span><span class="tag info">on</span></div></div>
          <div class="subtotal"><div>Subtotal<small>expected ${E(expected)} · unchanged</small></div><b>${E(shown)}</b></div>
        </div></div>
      <div class="trace">
        <div class="net"><div class="row"><span>${E(call.replace(/\s*→.*$/, ''))}</span><span class="code">${E((call.match(/→\s*(\d+)/) || [])[1] || '')} error</span></div><p style="margin-top:6px;color:var(--muted)">The server rejected the wrap, but the page showed success anyway.</p></div>
        <div class="assert"><span class="k">ASSERTION FAILED · CASE #8</span>expect(subtotal).toBe(${E(expected.replace('$', ''))}) // got ${E(shown.replace('$', ''))}</div>
        <div class="chain"><span class="k">EVIDENCE TRAIL</span>Recording <em>→</em> Case #8 <em>→</em> <span class="f">Finding F1</span> <em>→</em> ${E(ingest.key)} AC2</div>
      </div></div>
      <dl class="kv ev-list">${rows(s.items.slice(3), (x) => `<dt>${E(x.k)}</dt><dd>${E(x.v)}</dd>`)}</dl>`;
  };

  R.uidesign = (s) => {
    const it = Object.fromEntries(s.items.map((x) => [x.k, x.v]));
    const px = (it['#21 FAIL'].match(/\d+ px/g) || []);
    return `<div class="ui-grid"><div class="phone" aria-label="Phone layout: the wrap row covers the total"><div class="scr">
        <div class="blk">Northwind Trail Boot · size 10</div>
        <div class="blk wraprow">Gift wrap · ribbon preview <span class="px" style="top:8px">${E(px[0] || '')}</span></div>
        <div class="blk total">Total <span class="px" style="bottom:8px">${E(px[1] || '')}</span></div>
        <div class="blk" style="text-align:center;background:#111;color:#fff">Checkout</div></div></div>
      <dl class="kv">${rows(s.items, (x) => `<dt>${E(x.k)}</dt><dd>${x.k.includes('FAIL') ? `<span class="tag fail">FAIL</span> ` : ''}${E(x.v)}</dd>`)}</dl></div>`;
  };

  /* Human gate: the visitor decides. The choice carries to the Jira panel and the case study. */
  R.bug = (s) => {
    const b = s.bug, st = gateState();
    return `<div class="defect"><div class="jira-top"><span class="tag warn" id="bug-status">${st.decision ? (st.decision === 'sync' ? 'synced by you' : 'dismissed by you') : 'awaiting your review'}</span><span class="tag fail">${E(b.sev)}</span><span>Drafted from Case #8</span></div>
      <h4>${E(b.summary)}</h4><p class="v-note">${E(b.covers)}</p>
      <ol>${rows(b.repro, (r) => `<li>${E(r)}</li>`)}</ol>
      <div class="verdicts" role="group" aria-label="Was the failure real?">${rows(b.actions, (a, i) => `<button type="button" data-v="${i}" aria-pressed="${String(st.verdict === i || (st.verdict == null && i === 0 && !!st.decision))}">${E(a)}</button>`)}</div>
      <div class="decide"><button class="btn primary" type="button" data-d="sync">Sync defect to Jira</button><button class="btn danger" type="button" data-d="dismiss">Dismiss</button></div>
      <div class="gate-msg ${st.decision === 'sync' ? 'ok' : st.decision === 'dismiss' ? 'no' : ''}" id="gate-msg" aria-live="polite">${gateMsg(st)}</div></div>`;
  };
  function gateMsg(st) {
    if (st.decision === 'sync') return 'Synced. The Jira panel (next step) now links this defect to Case #8.';
    if (st.decision === 'dismiss') return 'Dismissed and marked. Case #8 still fails, so the Story stays Not ready.';
    return 'Nothing goes to Jira on its own. Mark the result, then sync or dismiss.';
  }

  R['jira-panel'] = (s) => {
    const p = s.panel, st = gateState();
    const link = st.decision === 'sync' ? 'Defect from Case #8 synced by you · linked to F1' : st.decision === 'dismiss' ? 'Defect dismissed by you · Case #8 still fails' : 'Defect draft waiting for your review (step 15)';
    return `<div class="jpanel"><div class="jp-h"><div><b>${E(p.title)}</b><small>${E(p.issue)} · ${E(p.summary)}</small></div><span class="jp-verdict">${E(p.verdict)}</span></div>
      <div class="jp-tabs" role="tablist" aria-label="Environments">${rows(p.envs, (e, i) => `<button type="button" role="tab" data-env="${i}" aria-selected="${i === 1}"><span class="st ${e.state}"></span>${E(e.n)}</button>`)}</div>
      <div class="jp-body"><p class="jp-env" id="jp-env">${E(p.envs[1].n)} · ${E(p.envs[1].note)}</p>
        ${rows(p.cases, (c) => {
          let note = c.note || '';
          if (c.id === '#8' && st.decision) note = st.decision === 'sync' ? 'Defect synced by you · recording attached' : 'Defect dismissed by you · case still fails';
          const has = (c.has || []).map((h) => { const n = parseInt(h.replace(/\D/g, ''), 10) || 1; return n + (h.includes('📷') ? ' screenshot' : ' comment') + (n > 1 ? 's' : ''); }).join(' · ');
          return `<div class="jp-case"><span class="id">${E(c.id)}</span><span>${E(c.t)}${note ? `<small>${E(note)}</small>` : ''}${has ? `<small>${E(has)}</small>` : ''}</span><span class="jp-r ${c.r.replace(' ', '')}">${E(c.r)}</span></div>`;
        })}
        <div class="jp-gate">${E(link)}</div></div></div><p class="v-note" style="margin-top:10px">${E(p.mode)} · ${E(s.note)}</p>`;
  };

  R.bva = (s) => `<div class="v-title"><span class="mono">${E(s.product)}</span><span class="cost">${E(s.cost)} · ${E(s.elapsed)}</span></div><div class="v-stack">${rows(s.runs, (r, i) => `<div class="v-row ${r.v === 'FAIL' ? 'hot' : ''}" ${delay(i)}><span class="l"><b>${E(r.case)}</b><small>${E(r.note)}</small></span><span class="r"><span class="tag ${tone(r.v)}">${E(r.v)}</span></span></div>`)}<p class="v-note">${E(s.note)}</p></div>`;

  R.pagespeed = (s) => `<div class="v-title"><span class="mono">${E(s.url.replace(/^https?:\/\//, ''))}</span><span class="cost">${E(s.device)}</span></div>
      <div class="rings">${rows(s.metrics, (m) => `<div class="ring ${m.tone}"><svg viewBox="0 0 70 70"><circle class="trk" cx="35" cy="35" r="29"/><circle class="val" cx="35" cy="35" r="29" stroke-linecap="round" stroke-dasharray="182.2" stroke-dashoffset="${182.2 * (1 - m.s / 100)}"/></svg><b>${E(m.raw)}</b><span>${E(m.l)}</span></div>`)}</div>
      <div class="ai-box"><div class="v-title" style="margin:0"><span>AI read-out · measured numbers only</span><span class="tag fail">${E(s.ai.verdict)}</span></div><b>${E(s.ai.headline)}</b><ul>${rows(s.ai.bullets, (b) => `<li>${E(b)}</li>`)}</ul></div><p class="v-note" style="margin-top:10px">${E(s.compare)}</p>`;

  R.learning = (s) => `<div class="rings stats4">${rows(s.stats, (x) => `<div class="ring" style="padding:12px"><b style="font-size:13px">${E(x.v)}</b><span>${E(x.l)}</span></div>`)}</div>
      <div class="v-stack" style="margin-top:12px" id="rules">${rows(s.rules, (r, i) => `<div class="v-row good" ${delay(i)} data-rule="${i}"><span class="l"><b>${E(r.split(' · ')[0])}</b><small>${E(r.split(' · ')[1] || '')} · proposed from tester edits</small></span><span class="r"><span class="seg"><button type="button" aria-pressed="true" data-a="1">Approved</button><button type="button" aria-pressed="false" data-a="0">Reject</button></span></span></div>`)}
      <p class="v-note" id="rules-note">${s.rules.length} of ${s.rules.length} approved · ${E(s.note)} · analyse ${E(s.analyseCost)}</p></div>`;

  R.rules = (s) => `<div class="panel"><div class="v-title"><span>${E(s.rule.name)}</span><span class="tag warn">${E(s.rule.mode)}</span></div><dl class="kv">${rows(s.rule.settings, (x) => `<dt>${E(x.k)}</dt><dd>${x.tone ? `<span class="tag ${tone(x.tone)}">${E(x.v)}</span>` : E(x.v)}</dd>`)}</dl></div>
      <div class="v-stack feed" style="margin-top:12px"><div class="v-title" style="margin:0"><span>${E(s.feedTitle)}</span></div>${rows(s.feed, (f, i) => `<div class="v-row" style="animation-delay:${i * 500}ms"><span class="l"><b><span class="mono">${E(f.at)} · ${E(f.key)}</span> · ${E(f.text)}</b><small>${E(f.note)}</small></span><span class="r"><span class="tag ${{ done: 'pass', running: 'info', stopped: 'warn', waiting: 'violet' }[f.state]}">${E(f.state)}</span></span></div>`)}</div>
      <div class="panel" style="margin-top:12px"><div class="v-title" style="margin-bottom:6px"><span>${E(s.gate.title)}</span></div><div class="codes">${rows(s.gate.codes, (c) => `<span class="tag ${tone(c.tone || '')}">exit ${E(c.code)} · ${E(c.l)}</span>`)}</div><p class="v-note" style="margin-top:8px">${E(s.note)}</p></div>`;

  R.opcost = (s) => {
    const val = (v) => parseFloat(String(v).replace(/[^\d.]/g, '')) || 0, max = Math.max(...s.parts.map((p) => val(p.v)));
    return `<div class="big" style="font-size:clamp(44px,6vw,72px)"><span class="to mono" id="cost-n">${E(s.total)}</span></div><p class="v-note" style="margin:6px 0 16px">sample AI spend for this whole QA loop</p>
      <div class="v-stack">${rows(s.parts, (p) => `<div class="cbar"><span>${E(p.l)}</span><b class="mono" style="text-align:right">${E(p.v)}</b><span class="t"><i data-w="${(val(p.v) / max) * 100}"></i></span><small>${E(p.calls)}</small></div>`)}</div><p class="v-note" style="margin-top:12px">${E(s.note)}</p>`;
  };

  R.done = (s) => `<div class="done-grid">${rows(s.summary, (x, i) => `<div class="reveal in" ${delay(i)}><b>${E(x.l)}</b>${E(x.v)}</div>`)}</div>
      <div class="decide"><button class="btn primary" type="button" id="re-go">Run it again ↺</button><a class="btn" href="case-study/">Read the case study</a><a class="btn" href="live/">Fly through it in 3D</a></div>`;

  /* ---------------- stage ---------------- */
  const phaseOf = (i) => PHASES.findIndex((p) => i >= p.from && i <= p.to);

  function renderPhases() {
    const pi = phaseOf(cur);
    $('phases').innerHTML = PHASES.map((p, i) => `<button class="phase" role="tab" type="button" data-p="${i}" aria-selected="${i === pi}"><i>0${i + 1}</i>${p.name}</button>`).join('');
    const p = PHASES[pi];
    let html = '';
    for (let i = p.from; i <= p.to; i++) {
      const s = J[i];
      html += `<button class="sstep ${seen.has(i) ? 'seen' : ''}" type="button" role="listitem" data-i="${i}" ${i === cur ? 'aria-current="step"' : ''}><i>${String(i + 1).padStart(2, '0')}</i>${E(s.phase.replace(/^\d+\s*·\s*/, ''))}</button>`;
    }
    $('steps').innerHTML = html;
    const act = $('steps').querySelector('[aria-current]');
    // scroll only the step strip sideways; scrolling the page here would cancel GO's scroll to the tour
    if (act) { const st = $('steps'); st.scrollLeft = Math.max(0, act.offsetLeft - (st.clientWidth - act.offsetWidth) / 2); }
    fitTour();
  }
  /* The controls (phases, steps, progress) and the whole step card fit on one screen under the slim bar:
     the card's height leaves room for the controls above it (CSS reads --tour-h), so its bottom edge and
     the "more below" arrow are always in view. */
  function fitTour() {
    const bar = document.querySelector('.tour-bar'), st = $('stage');
    if (!bar || !st) return;
    const h = Math.round(st.getBoundingClientRect().top - bar.getBoundingClientRect().top);
    if (h > 0 && h < 600 && h !== fitTour.h) { fitTour.h = h; document.documentElement.style.setProperty('--tour-h', h + 'px'); }
  }

  function show(i, opts) {
    cur = Math.max(0, Math.min(J.length - 1, i));
    seen.add(cur);
    const s = J[cur];
    const st = $('stage');
    st.classList.remove('swap'); void st.offsetWidth; st.classList.add('swap');
    $('st-phase').textContent = `${PHASES[phaseOf(cur)].name} · step ${String(cur + 1).padStart(2, '0')}`;
    $('st-title').textContent = s.title;
    $('st-voice').textContent = s.voice || '';
    $('st-agent').innerHTML = (AGENTS[s.id] || []).map((a) => `<span class="chip cyan">${E(a)}</span>`).join('');
    const fn = R[s.ui] || ((x) => `<p class="lead">${E(x.title)}</p>`);
    $('st-visual').innerHTML = fn(s);
    $('counter').textContent = `STEP ${String(cur + 1).padStart(2, '0')} / ${J.length}`;
    $('prev').disabled = cur === 0; $('next').disabled = cur === J.length - 1;
    renderPhases();
    after(s);
    if (!(opts && opts.keepHash)) history.replaceState(null, '', '#step=' + s.id);
    st.scrollTop = 0; shownAt = performance.now();
    held = false; clearTimeout(idleT);
    if (playing) playLabel('Pause');
    t0 = performance.now();
    dwell = dwellFor(); planParts();
    // a step chosen from the controls, the arrows, a key or a swipe: bring the controls and the whole card into view
    if (!(opts && opts.keepHash)) toTour();
    if (!playing) startPacer();
    if (!playing) $('progress').style.width = ((cur + 1) / J.length) * 100 + '%';
    if (Q.updateHead) Q.updateHead();
  }

  /* Small motions that run after a step draws. */
  function after(s) {
    clearTimeout(gateAuto);
    if (s.ui === 'dedupe') Q.countTo($('dd-to'), s.before, s.after, 1400);
    if (s.ui === 'gate') { gateAuto = setTimeout(() => setGate('fixed'), Q.reduced ? 0 : 2200); }
    if (s.ui === 'opcost') requestAnimationFrame(() => document.querySelectorAll('.cbar i').forEach((i) => (i.style.width = i.dataset.w + '%')));
  }

  function setGate(which) {
    const bars = $('gate-bars'); if (!bars) return;
    const vals = JSON.parse(bars.dataset[which]);
    const fixed = which === 'fixed';
    bars.querySelectorAll('.bar').forEach((b, k) => { b.querySelector('i').style.width = vals[k] + '%'; b.querySelector('.n').textContent = vals[k]; b.classList.toggle('low', vals[k] < 70); });
    document.querySelectorAll('.seg [data-g]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === which)));
    const n = fixed ? 96 : 76, dv = $('dial-val');
    dv.style.strokeDashoffset = 263.9 * (1 - n / 100); dv.style.stroke = fixed ? '#2dd4bf' : '#ffb4ab';
    Q.countTo($('dial-n'), fixed ? 76 : 96, n, 700);
    const l = $('dial-l'); l.textContent = fixed ? 'PASS · every area ≥ 70' : 'HELD · backend depth 60'; l.style.color = fixed ? 'var(--teal)' : 'var(--err)';
  }

  /* ---------------- autopilot ----------------
     Works like today's live demo. A step stays up for its duration in demo.json or the time it takes
     to read it (165 ms a word), whichever is longer. The step card is at most 560 px tall and scrolls
     inside; as each part of the step appears, the autopilot scrolls the card down to it at reading
     pace. Scrolling yourself (wheel, touch, keys or the scrollbar) holds it. It carries on 1.5 s after
     you stop, from where you left the card, and never jumps back. A hidden tab holds it too. */
  const MS_PER_WORD = 165, USER_IDLE_MS = 1500, SCROLL_PAD = 56, RESUME_MIN_MS = 800, RESUME_MAX_MS = 5000;
  const SWIPE_MIN = 50, SWIPE_LOCK = 14, SWIPE_EDGE = 24;
  let dwell = 4500, held = false, heldElapsed = 0, idleT = 0, touching = false, barHeld = false, parts = [], lastReveal = 0, shownAt = 0;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const words = (t) => String(t || '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const port = () => $('stage');
  const canScroll = () => port().scrollHeight > port().clientHeight + 2;
  function dwellFor() {
    return Math.min(24000, Math.max((J[cur].duration || 4500) * 1.25, 900 + words($('stage').innerText) * MS_PER_WORD));
  }
  // the parts of a step in reading order; anything taller than 220 px is split into its children
  function partsOf(root) {
    const out = [];
    const walk = (el) => { for (const c of el.children) { const h = c.getBoundingClientRect().height; if (!h) continue; if (h > 220 && c.children.length > 1) walk(c); else out.push(c); } };
    walk(root);
    return out;
  }
  const ms = (v) => { v = String(v || '0s').split(',')[0].trim(); return v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000; };
  // when a part has finished appearing (its own and its parents' entry animations), from the step's start
  function readyAt(el) {
    let t = 0;
    for (let n = el; n && n !== port(); n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.animationName && cs.animationName !== 'none' && cs.animationIterationCount !== 'infinite') t = Math.max(t, ms(cs.animationDelay) + ms(cs.animationDuration));
    }
    return Q.reduced ? 0 : t;
  }
  // give each part a moment: when it has appeared and the reader has had time to read what comes before it
  function planParts() {
    let acc = words(document.querySelector('.stage-copy').innerText);
    parts = partsOf($('st-visual')).map((el) => { const w = words(el.innerText), p = { el, w, acc, seen: false, ready: readyAt(el) }; acc += w; return p; });
    const total = acc || 1;
    parts.forEach((p) => { p.at = Math.max(p.ready, dwell * 0.88 * (p.acc / total)); });
  }
  // scroll the card (never the page) so a part shows; only ever down, and never past the part's top
  function revealInStage(el) {
    const p = port();
    if (!canScroll() || held || touching) return;
    const pr = p.getBoundingClientRect(), r = el.getBoundingClientRect();
    const below = r.bottom - pr.bottom + SCROLL_PAD;
    if (below <= 0) return;
    const delta = Math.min(below, r.top - pr.top - 16);
    if (delta > 0) p.scrollBy({ top: delta, behavior: Q.reduced ? 'auto' : 'smooth' });
  }
  const tourInView = () => { const r = $('tour').getBoundingClientRect(); return r.bottom > 80 && r.top < innerHeight; };
  const headBottom = () => (Q.headBottom ? Q.headBottom() : 0);
  const dockTop = () => { const d = document.querySelector('.tour-ctrl'); return d && getComputedStyle(d).position === 'fixed' ? innerHeight - d.offsetHeight - 10 : innerHeight; };
  // the step card is "in use" when most of it is on screen; then the keys and swipes work on it
  const tourActive = () => { const r = $('stage').getBoundingClientRect(); return r.top < innerHeight - 120 && r.bottom > headBottom() + 120; };
  // at the start of each step: the controls and the whole card in view, or on a short screen the whole card right under the header
  function toTour(force, instant, min) {
    if (!force && !tourInView()) return;
    const hb = Q.barH ? Q.barH() : headBottom(), floor = dockTop() - 12, bar = document.querySelector('.tour-bar').getBoundingClientRect(), st = $('stage').getBoundingClientRect();
    let d = bar.top - hb - 8;
    if (st.bottom - d > floor) d = st.top - hb - 8;
    if (Math.abs(d) <= (min || 24)) return;
    scrollTo({ top: scrollY + d, behavior: Q.reduced || instant ? 'auto' : 'smooth' });
    // content above can change height while the page glides (the hero's live feed): settle once it has stopped
    if (!min && !instant && !Q.reduced) { clearTimeout(toTour.t); toTour.t = setTimeout(() => { if (!held) toTour(true, false, 3); }, 1100); }
  }
  function loop(t) {
    if (!playing) return;
    if (!held) {
      const e = t - t0, k = Math.min(1, e / dwell);
      $('progress').style.width = ((cur + k) / J.length) * 100 + '%';
      if (t - lastReveal > 380) {
        const next = parts.find((p) => !p.seen && e >= p.at);
        if (next) { next.seen = true; lastReveal = t; revealInStage(next.el); }
      }
      if (k >= 1) { if (cur >= J.length - 1) { setPlay(false); return; } show(cur + 1); }
    }
    raf = requestAnimationFrame(loop);
  }
  const playLabel = (txt, title) => { $('play').querySelector('.pl').textContent = txt; $('play').title = title || ''; };
  /* A step opened by hand (autopilot off) also scrolls its card at reading pace, but only while the card is
     on screen, and it stops for good on that step as soon as the reader scrolls the card themselves. */
  let pacerOff = true, pe = 0, plast = 0, praf = 0;
  function startPacer() { pacerOff = false; pe = 0; plast = 0; cancelAnimationFrame(praf); if (!Q.reduced) praf = requestAnimationFrame(pacer); }
  function pacer(t) {
    if (playing || pacerOff) return;
    const dt = plast ? Math.min(100, t - plast) : 0; plast = t;
    if (tourActive() && !document.hidden) pe += dt;
    if (t - lastReveal > 380) {
      const next = parts.find((p) => !p.seen && pe >= p.at);
      if (next) { next.seen = true; lastReveal = t; revealInStage(next.el); }
    }
    if (parts.some((p) => !p.seen)) praf = requestAnimationFrame(pacer);
  }
  /* The reader is scrolling: hold until they have finished. onCard: the card itself was scrolled. */
  function userScrolled(onCard) {
    if (!playing) { if (onCard === true) pacerOff = true; return; }
    if (!held) {
      held = true; heldElapsed = performance.now() - t0;
      const p = port(); p.scrollTo({ top: p.scrollTop, behavior: 'auto' }); // stop a smooth auto-scroll still gliding
      playLabel('Holding', 'Holding while you scroll · it carries on when you stop');
    }
    armIdle();
  }
  function armIdle() {
    clearTimeout(idleT);
    idleT = setTimeout(() => {
      if (!held) return;
      if (touching || barHeld || document.hidden) { armIdle(); return; }
      resume();
    }, USER_IDLE_MS);
  }
  /* Carry on at reading pace from wherever the reader left the card: what they scrolled to counts as read
     after a short wait for it, and the parts still below follow at reading pace. */
  function resume() {
    held = false; clearTimeout(idleT);
    t0 = performance.now() - heldElapsed;
    const pb = port().getBoundingClientRect().bottom;
    let owed = 0;
    parts.forEach((p) => { if (!p.seen && p.el.getBoundingClientRect().bottom <= pb + 4) { p.seen = true; owed += clamp(300 + p.w * MS_PER_WORD, 700, 4200); } });
    let at = heldElapsed + clamp(owed, RESUME_MIN_MS, RESUME_MAX_MS);
    parts.forEach((p) => { if (p.seen) return; p.at = Math.max(at, p.ready); at = p.at + clamp(300 + p.w * MS_PER_WORD, 700, 4200); });
    dwell = Math.max(dwell, at + 600, heldElapsed + RESUME_MIN_MS);
    if (playing) playLabel('Pause');
  }
  function setPlay(on) {
    playing = on;
    Q.awake(on);
    held = false; clearTimeout(idleT);
    const b = $('play');
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('.pi').textContent = on ? '❚❚' : '▶';
    playLabel(on ? 'Pause' : 'Autopilot');
    cancelAnimationFrame(raf);
    pacerOff = true;
    if (on) { t0 = performance.now(); dwell = dwellFor(); planParts(); raf = requestAnimationFrame(loop); }
  }
  Q.toTour = () => toTour(true);
  /* Autopilot pressed on a step the reader is already on (opened by hand, or paused): the time spent on it
     and what is already on screen count as read, so it carries on from there at once instead of starting
     the step's reading time over. What is still below follows at reading pace; with nothing left below it
     moves on within a few seconds. */
  function playFromHere() {
    const spent = performance.now() - shownAt, pb = port().getBoundingClientRect().bottom;
    let owed = words(document.querySelector('.stage-copy').innerText) * MS_PER_WORD;
    parts.forEach((p) => { if (p.el.getBoundingClientRect().bottom <= pb + 4) { p.seen = true; owed += clamp(300 + p.w * MS_PER_WORD, 700, 4200); } });
    let at = clamp(owed - spent, RESUME_MIN_MS, 2500); // pressing Autopilot should show it working within a few seconds
    parts.forEach((p) => { if (p.seen) return; p.at = Math.max(at, p.ready - spent); at = p.at + clamp(300 + p.w * MS_PER_WORD, 700, 4200); });
    t0 = performance.now(); dwell = at + 600;
  }
  const togglePlay = () => {
    if (!playing && cur >= J.length - 1) { show(0); setPlay(true); return; }
    setPlay(!playing);
    if (playing) { playFromHere(); toTour(); }
  };
  // "Open this in the autopilot" (product tour): show that step and play from it
  Q.playFrom = (id) => { const k = J.findIndex((s) => s.id === id); if (k < 0) return; show(k); setPlay(true); toTour(true); };
  // Next and Previous keep the autopilot as it is: playing carries on from the new step
  const go = (d) => { if (cur + d < 0 || cur + d > J.length - 1) return; show(cur + d); };

  /* Keys, as on today's live demo. On the step card: ↑ ↓ and Space scroll the card, PageUp and PageDown
     scroll it further, Home and End go to its top and bottom, ← → and [ ] change step, P pauses. When the
     card is at its end the key scrolls the page on, like a wheel would. Away from the card the keys
     scroll the page as usual. */
  function onKey(e) {
    const t = e.target || document.body;
    if (t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === ' ' || e.key === 'Spacebar') && t.closest && t.closest('button, a')) return;
    const stepPx = Math.max(48, Math.round(innerHeight * 0.12)), pagePx = Math.max(96, Math.round(innerHeight * 0.32));
    const by = ({ ArrowDown: stepPx, Down: stepPx, ArrowUp: -stepPx, Up: -stepPx, PageDown: pagePx, PageUp: -pagePx, ' ': e.shiftKey ? -stepPx : stepPx, Spacebar: e.shiftKey ? -stepPx : stepPx })[e.key];
    const edge = e.key === 'Home' ? -1 : e.key === 'End' ? 1 : 0;
    if (!tourActive()) { if (by !== undefined || edge) userScrolled(); return; }
    // don't let a focused Previous, Pause or Next button swallow the arrows
    if (t.closest && t.closest('.tour-bar .btn, .steps-strip button, .phases button')) t.blur();
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePlay(); return; }
    if (['ArrowRight', 'Right', ']'].includes(e.key)) { e.preventDefault(); go(1); return; }
    if (['ArrowLeft', 'Left', '['].includes(e.key)) { e.preventDefault(); go(-1); return; }
    const p = port();
    if (by !== undefined) {
      userScrolled(true);
      const room = by > 0 ? p.scrollHeight - p.clientHeight - p.scrollTop : p.scrollTop;
      if (room < 2) return; // the card is at its end: the page scrolls on
      e.preventDefault();
      p.scrollBy({ top: by, behavior: Q.reduced ? 'auto' : 'smooth' });
      return;
    }
    if (edge && canScroll()) {
      e.preventDefault(); userScrolled(true);
      p.scrollTo({ top: edge < 0 ? 0 : p.scrollHeight, behavior: Q.reduced ? 'auto' : 'smooth' });
    }
  }

  /* Touch, as on today's live demo: up and down scroll the card natively (and the page once the card is
     at its end); a clear left or right swipe changes step. A tap or a sideways swipe is not scrolling. */
  function insideSideScroller(node, stop) {
    for (let n = node; n && n !== stop; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
    }
    return false;
  }
  function bindSwipe(card) {
    let g = null; // { x, y, lastX, lastY, axis: '' | 'side' | 'scroll' }
    const opts = { passive: true };
    const track = (t) => {
      g.lastX = t.clientX; g.lastY = t.clientY;
      const dx = Math.abs(t.clientX - g.x), dy = Math.abs(t.clientY - g.y);
      // decide once, early: a thumb often arcs, so what happens later must not change it
      if (!g.axis && Math.max(dx, dy) >= SWIPE_LOCK) g.axis = dx >= dy ? 'side' : 'scroll';
    };
    const finish = () => {
      const d = g; g = null;
      if (!d) return;
      const dx = d.lastX - d.x, dy = d.lastY - d.y;
      // up to about 45 degrees of slant still counts as left or right
      if (d.axis !== 'side' || Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= Math.abs(dy)) return;
      go(dx < 0 ? 1 : -1);
    };
    card.addEventListener('touchstart', (e) => {
      touching = true;
      const t = e.touches[0];
      const usable = e.touches.length === 1 && t.clientX > SWIPE_EDGE && t.clientX < innerWidth - SWIPE_EDGE && !insideSideScroller(e.target, card);
      g = usable ? { x: t.clientX, y: t.clientY, lastX: t.clientX, lastY: t.clientY, axis: '' } : null;
    }, opts);
    card.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) g = null;
      if (g) track(e.touches[0]);
      if (!g || g.axis === 'scroll') userScrolled(true);
    }, opts);
    card.addEventListener('touchend', (e) => {
      touching = e.touches.length > 0;
      if (held) armIdle(); // the wait starts when the finger lifts
      if (g) track(e.changedTouches[0]);
      finish();
    }, opts);
    // some in-app browsers cancel the touch once they start scrolling the card
    card.addEventListener('touchcancel', () => { touching = false; if (!g || g.axis !== 'side') userScrolled(true); finish(); }, opts);
  }

  /* ---------------- hero ---------------- */
  function hero() {
    const ing = Q.step(D, 'ingest').ticket;
    $('tc-summary').textContent = ing.summary.replace(/\s*\(.*\)$/, '');
    $('tc-sub').textContent = `Northwind storefront · ${ing.ac.length} acceptance criteria · ${ing.meta.find((m) => m.k === 'Designs').v} · ${ing.meta.find((m) => m.k === 'Merge requests').v.split(' ·')[0]} merge requests`;
    const live = [
      ['info', 'Knowledge', `Reading AC1–AC${ing.ac.length} and the design frames`],
      ['violet', 'Code review', '3 merge requests · F1 High · F2 Medium'],
      ['warn', 'Understand First', ing.meta[0].v],
      ['info', 'Generate', '61 drafted → 47 kept'],
      ['pass', 'Quality gate', 'Held at 76 → passed at 96'],
      ['fail', 'Browser agent', 'Case #8 FAIL · toast says added, total unchanged'],
    ];
    // the hero brain's captions, from the same data as the steps
    if (Q.cortexStory) {
      const mc = (D.scenes || []).find((x) => x.id === 'mcp-claude'), ask = mc && mc.thread && mc.thread[3];
      Q.cortexStory({
        'Knowledge': `reads the Story: ${ing.ac.length} acceptance criteria and the design frames`,
        'Code review': `${live[1][2]} · each bug becomes a required test`,
        'Generate': `${live[3][2]} · quality gate ${live[4][2].charAt(0).toLowerCase()}${live[4][2].slice(1)}`,
        'Claude (MCP)': ask ? `from chat: “${ask.text}” · runs after your yes` : undefined,
        'Browser agent': `on the sandbox store: ${live[5][2]}`,
      });
    }
    let k = 0;
    const box = $('tc-live');
    const push = () => {
      const [t, a, v] = live[k % live.length];
      const row = document.createElement('div');
      row.className = 'tcl-row';
      row.innerHTML = `<span class="tag ${t}">${E(a)}</span><span>${E(v)}</span>`;
      box.appendChild(row);
      while (box.children.length > 3) box.removeChild(box.firstChild);
      k++;
    };
    box.innerHTML = ''; push(); push();
    if (!Q.reduced) setInterval(push, 2200);

    // type the prompt
    const tt = $('type-target'), full = D.landing.prompt || 'test my Story';
    if (!Q.reduced) {
      tt.textContent = '';
      let i = 0; const ty = () => { tt.textContent = full.slice(0, ++i); if (i < full.length) setTimeout(ty, 70); };
      setTimeout(ty, 500);
    }
    $('hint').textContent = D.landing.hint;
  }

  /* ---------------- events ---------------- */
  function wire() {
    $('go-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const b = $('go-btn'); b.classList.remove('fire'); void b.offsetWidth; b.classList.add('fire');
      document.querySelector('.prompt').classList.add('armed');
      if (Q.igniteCortex) Q.igniteCortex();
      setTimeout(() => { show(0); setPlay(true); toTour(true); }, Q.reduced ? 0 : 650);
    });
    // scrolling anywhere holds the autopilot; on the card a sideways swipe is not scrolling (bindSwipe decides)
    addEventListener('wheel', (e) => userScrolled(!!(e.target.closest && e.target.closest('#stage'))), { passive: true });
    addEventListener('touchstart', () => { touching = true; }, { passive: true });
    addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('#stage')) userScrolled(); }, { passive: true });
    addEventListener('touchend', (e) => { touching = e.touches.length > 0; if (held) armIdle(); }, { passive: true });
    addEventListener('touchcancel', () => { touching = false; }, { passive: true });
    // capture, so a focused button can't eat the keys first
    addEventListener('keydown', onKey, true);
    bindSwipe(port());
    Q.moreHint(port());
    port().addEventListener('moreclick', () => userScrolled(true));
    // a flick keeps scrolling after the finger lifts: wait until the card (or page) stands still
    port().addEventListener('scroll', () => { if (held) armIdle(); }, { passive: true });
    addEventListener('scroll', () => { if (held) armIdle(); }, { passive: true });
    // dragging the card's scrollbar counts as scrolling too
    port().addEventListener('pointerdown', (e) => {
      const c = e.currentTarget;
      if (e.pointerType !== 'mouse' || e.target !== c || e.clientX - c.getBoundingClientRect().left < c.clientWidth) return;
      barHeld = true; userScrolled(true);
    });
    addEventListener('pointerup', () => { if (barHeld && held) armIdle(); barHeld = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (playing) userScrolled(); } else if (held) armIdle(); });
    $('prev').onclick = () => go(-1);
    $('next').onclick = () => go(1);
    $('play').onclick = togglePlay;
    $('phases').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) show(PHASES[+b.dataset.p].from); };
    $('steps').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i); };
    // phones: the controls sit at the bottom of the screen while the step card is in use
    const ctrlDock = () => document.body.classList.toggle('tour-on', tourActive() || (tourInView() && $('stage').getBoundingClientRect().top < innerHeight * 0.75 && $('stage').getBoundingClientRect().bottom > headBottom()));
    addEventListener('scroll', ctrlDock, { passive: true }); addEventListener('resize', ctrlDock); ctrlDock();
    addEventListener('resize', fitTour); fitTour();
    // "Browse the steps": land with the controls and the whole card in view, not at the section's top edge
    const bb = $('browse-btn'); if (bb) bb.addEventListener('click', (e) => { e.preventDefault(); toTour(true); });
    $('st-visual').addEventListener('click', (e) => {
      const g = e.target.closest('[data-g]'); if (g) { clearTimeout(gateAuto); setGate(g.dataset.g); return; }
      const v = e.target.closest('[data-v]');
      if (v) { const st = gateState(); st.verdict = +v.dataset.v; Q.gate.set(JSON.stringify(st)); v.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === v))); return; }
      const d = e.target.closest('[data-d]');
      if (d) {
        setPlay(false);
        const st = gateState(); st.decision = d.dataset.d; if (st.verdict == null) st.verdict = 0;
        Q.gate.set(JSON.stringify(st));
        const m = $('gate-msg'); m.textContent = gateMsg(st); m.className = 'gate-msg ' + (st.decision === 'sync' ? 'ok' : 'no');
        $('bug-status').textContent = st.decision === 'sync' ? 'synced by you' : 'dismissed by you';
        document.querySelectorAll('[data-v]').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.v === st.verdict)));
        return;
      }
      const env = e.target.closest('[data-env]');
      if (env) { const p = J[cur].panel, k = +env.dataset.env; document.querySelectorAll('[data-env]').forEach((x) => x.setAttribute('aria-selected', String(x === env))); $('jp-env').textContent = `${p.envs[k].n} · ${p.envs[k].note}`; return; }
      const a = e.target.closest('[data-a]');
      if (a) {
        a.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === a)));
        a.closest('.v-row').classList.toggle('good', a.dataset.a === '1');
        const total = document.querySelectorAll('[data-rule]').length, on = document.querySelectorAll('[data-rule] [data-a="1"][aria-pressed="true"]').length;
        const n = $('rules-note'); n.textContent = `${on} of ${total} approved · only approved rules reach the next generate, review and run`;
        return;
      }
      if (e.target.id === 're-go') { show(0); setPlay(true); }
    });
  }

  Q.load('').then((data) => {
    D = data; J = data.journey;
    if (data.product && data.product.authorUrl) $('author').href = data.product.authorUrl;
    hero(); wire();
    const m = /^#step=([\w-]+)$/.exec(location.hash);
    const at = m ? Math.max(0, J.findIndex((s) => s.id === m[1])) : 0;
    show(at, { keepHash: !m });
    if (m) requestAnimationFrame(() => toTour(true, true));
    if (location.hash === '#go') $('go-form').requestSubmit();
    window.addEventListener('hashchange', () => {
      const h = /^#step=([\w-]+)$/.exec(location.hash); if (!h) return;
      const k = J.findIndex((s) => s.id === h[1]);
      if (k >= 0 && k !== cur) { setPlay(false); show(k, { keepHash: true }); toTour(true); }
    });
  }).catch((err) => {
    $('st-title').textContent = 'The demo data could not load.';
    $('st-voice').textContent = String(err);
  });
})();
