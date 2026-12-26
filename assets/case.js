/* Case study: proof cards and the Cortex view, all drawn from data/demo.json. */
(function () {
  const Q = window.QA, E = Q.esc;
  const money = (s) => (String(s).match(/\$[\d,]+\.\d\d/g) || []);
  const NAMES = { generate: 'Generate', 'code-review': 'Code review', knowledge: 'Knowledge', cua: 'Browser agent', mcp: 'Claude (MCP)', learning: 'Learning' };

  function proof(D) {
    const cr = Q.step(D, 'cr'), gate = Q.step(D, 'gate'), ev = Q.step(D, 'evidence'), jp = Q.step(D, 'jira-panel').panel, ing = Q.step(D, 'ingest').ticket;
    const it = Object.fromEntries(ev.items.map((x) => [x.k, x.v]));
    const [shown, expected] = money(it['Page held']);
    const first = gate.scores.map((x) => (/Backend/.test(x.l) ? 60 : x.s));
    let st = {}; try { st = JSON.parse(Q.gate.get() || '{}'); } catch (e) {}
    const bugs = [];
    cr.mrs.forEach((m) => m.bugs.forEach((b) => { if (!bugs.find((x) => x.f === b.f)) bugs.push({ ...b, mr: m.label }); }));
    const bar = (l, v) => `<div class="bar ${v < gate.passMin ? 'low' : ''}"><span>${E(l)}</span><span class="t"><i style="width:${v}%"></i></span><span class="n">${v}</span></div>`;
    const decision = st.decision === 'sync' ? 'Synced by you · linked to F1' : st.decision === 'dismiss' ? 'Dismissed by you · case still fails' : 'Awaiting a person · nothing auto-filed';

    return `
    <article class="card proof reveal"><div class="proof-h"><span class="mono">01 · CODE REVIEW</span><span class="chip red mono">${bugs.length} BUGS · 0 TESTS RUN</span></div>
      <h3>Two bugs found before any test ran.</h3>
      <div class="v-stack">${bugs.map((b) => `<div class="v-row ${b.sev === 'HIGH' ? 'hot' : ''}"><span class="l"><b><span class="mono">${E(b.f)}</span> · ${E(b.mr)}</b><small>${E(b.t)}</small></span><span class="r"><span class="tag ${b.sev === 'HIGH' ? 'fail' : 'warn'}">${E(b.sev)}</span></span></div>`).join('')}</div>
      <p class="foot">Each finding becomes a required case. The suite can’t pass while a finding has no test.</p><a class="btn sm more" href="../#step=cr">Open step 03 →</a></article>

    <article class="card proof reveal"><div class="proof-h"><span class="mono">02 · QUALITY GATE</span><span class="chip red mono">HELD AT 76</span></div>
      <h3>A high average is not a pass.</h3>
      <div class="bars">${gate.scores.map((x, i) => bar(x.l, first[i])).join('')}</div>
      <div class="floor-key"><span><i></i>Floor ${gate.passMin}</span><span>First review: average 92, held at 76 · after the fix: 96, every area ≥ ${gate.passMin}</span></div>
      <a class="btn sm more" href="../#step=gate">Watch it pass →</a></article>

    <article class="card proof reveal"><div class="proof-h"><span class="mono">03 · REAL BROWSER</span><span class="chip red mono">CASE #8 FAIL</span></div>
      <h3>The screen celebrates. The server fails.</h3>
      <div class="inspector">
        <div class="browser"><div class="browser-body">
          <div class="toast"><span aria-hidden="true">✓</span>Gift wrap added<span class="tag pass" style="margin-left:auto">what the shopper saw</span></div>
          <div class="subtotal"><div>Subtotal<small>expected ${E(expected)} · unchanged</small></div><b>${E(shown)}</b></div>
        </div></div>
        <div class="trace"><div class="net"><div class="row"><span>${E(it['Server said'].replace(/\s*→.*$/, ''))}</span><span class="code">${E((it['Server said'].match(/→\s*(\d+)/) || [])[1] || '')} error</span></div></div>
          <div class="chain"><span class="k">EVIDENCE TRAIL</span>Recording <em>→</em> Case #8 <em>→</em> <span class="f">Finding F1</span> <em>→</em> ${E(ing.key)} AC2</div></div>
      </div><a class="btn sm more" href="../#step=evidence">Inspect the evidence →</a></article>

    <article class="card proof reveal"><div class="proof-h"><span class="mono">04 · HUMAN GATE + JIRA</span><span class="chip indigo mono">0 AUTO-FILED</span></div>
      <h3>The ticket says it: ${E(jp.verdict)}.</h3>
      <div class="jpanel"><div class="jp-h"><div><b>${E(jp.title)}</b><small>${E(jp.issue)} · ${E(jp.summary.split('·')[0])}</small></div><span class="jp-verdict">${E(jp.verdict)}</span></div>
        <div class="jp-body">${jp.envs.map((e) => `<div class="jp-case" style="grid-template-columns:72px 1fr auto"><span class="id">${E(e.n)}</span><span>${E(e.note)}</span><span class="jp-r ${e.state === 'fail' ? 'FAIL' : 'TODO'}">${e.state === 'fail' ? 'FAIL' : 'WAIT'}</span></div>`).join('')}
        <div class="jp-gate" id="cs-gate">Defect from Case #8: ${E(decision)}</div></div></div>
      <a class="btn sm more" href="../#step=bug">Make the call yourself →</a></article>`;
  }

  // labels on the right half of the brain sit to the left of their node, so they never run off the edge
  const label = (a, name) => { const r = a.x + 20 > 260, x = r ? -10 : 10, anc = r ? ' text-anchor="end"' : ''; return `<text x="${x}" y="3"${anc}>${E(name)}</text><text class="sub" x="${x}" y="12"${anc}>${E(a.note)}</text>`; };
  function cortex(D) {
    const s = Q.step(D, 'cortex');
    const syn = [];
    for (let i = 0; i < s.agents.length; i++) for (let j = i + 1; j < s.agents.length; j++) {
      const a = s.agents[i], b = s.agents[j];
      syn.push(`<line class="syn" x1="${a.x + 20}" y1="${a.y + 10}" x2="${b.x + 20}" y2="${b.y + 10}"/>`);
    }
    const nodes = s.agents.map((a) => `<g class="node ${a.state}" transform="translate(${a.x + 20},${a.y + 10})"><circle class="halo" r="7"/><circle class="core" r="5"/>${label(a, NAMES[a.id])}</g>`).join('');
    return `<div class="cortex card deep reveal"><svg viewBox="0 0 380 190" role="img" aria-label="Cortex: six agents on one brain, the browser agent is running">
      <ellipse class="lobe" cx="120" cy="95" rx="105" ry="78"/><ellipse class="lobe" cx="250" cy="95" rx="115" ry="80"/>${syn.join('')}${nodes}</svg>
      <div class="strip" style="margin-top:12px">${s.runs.strip.split('').map((c) => `<i class="${c}"></i>`).join('')}</div>
      <p class="v-note" style="margin-top:8px">${E(s.runs.title)} · ${E(s.runs.lines[1])} · ${E(s.tasks[0].task)} running</p></div>`;
  }

  Q.load('../').then((D) => {
    if (D.product && D.product.authorUrl) document.getElementById('author').href = D.product.authorUrl;
    document.getElementById('proof-grid').innerHTML = proof(D);
    document.getElementById('cortex-box').innerHTML = cortex(D);
    document.querySelectorAll('#timeline li').forEach((li) => {
      const a = document.createElement('a');
      a.href = '../#step=' + li.dataset.step;
      const i = D.journey.findIndex((s) => s.id === li.dataset.step);
      a.textContent = `See step ${String(i + 1).padStart(2, '0')} →`;
      li.appendChild(a);
    });
    Q.reveal();
  });
})();
