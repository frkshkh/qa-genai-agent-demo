/* Hero background: a particle "cortex" with the six agents and you. One ticket travels through them
   in the order the QA loop runs, and a caption under the brain says what each one is doing, so the
   motion always means something. Plain 2D canvas, pauses when off screen. */
(function () {
  const cv = document.getElementById('cortex-bg');
  if (!cv) return;
  const cx = cv.getContext('2d');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cap = document.getElementById('cx-cap'), capT = document.getElementById('cx-t'), capN = document.getElementById('cx-n');
  let W = 0, H = 0, dpr = 1, pts = [], nodes = [], mx = 0, my = 0, tmx = 0, tmy = 0, run = true, last = 0, mobile = false;
  let ox = 0, oy = 0, rx = 0, ry = 0;

  // the agents, in the order a ticket moves through them; "short" is the label on a phone
  const AG = [
    { name: 'Knowledge', short: 'Knowledge', c: '#8ed5ff', say: 'reads the Story, its acceptance criteria and the designs' },
    { name: 'Code review', short: 'Code review', c: '#ffb4ab', say: 'reads the merge requests and turns each bug into a required test' },
    { name: 'Generate', short: 'Generate', c: '#2dd4bf', say: 'drafts the cases, drops duplicates and passes the quality gate' },
    { name: 'Claude (MCP)', short: 'Claude', c: '#bdc2ff', say: 'runs the same cases from chat, after your yes on the cost' },
    { name: 'Browser agent', short: 'Browser', c: '#ffc176', say: 'runs each case in a real browser on the sandbox store' },
    { name: 'You', short: 'You', c: '#ffffff', say: 'decide: nothing is filed without your yes' },
    { name: 'Learning', short: 'Learning', c: '#2dd4bf', say: 'turns your fixes into rules for the next ticket' },
  ];
  const HOLD = 2600, MOVE = 1100; // ms at each agent, ms between two agents
  let at = 0, phase = 'hold', t0 = 0, speed = 1;

  function size() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
  }

  function build() {
    mobile = W < 700;
    const space = document.querySelector('.hero-space'), cr = cv.getBoundingClientRect();
    const capH = cap ? 76 : 0; // a fixed two-line slot, so a longer caption never pushes into the text below
    if (space && space.offsetHeight > 120) {
      // the brain fills the empty slot of the hero, with the caption right under it
      const sr = space.getBoundingClientRect(), avail = sr.height - capH;
      ox = sr.left - cr.left + sr.width / 2; oy = sr.top - cr.top + avail * 0.5;
      rx = Math.min(sr.width * (mobile ? 0.4 : 0.46), 380, avail * 0.95); ry = Math.min(rx * 0.6, avail * 0.36);
      if (cap) { cap.style.top = sr.top - cr.top + avail + 4 + 'px'; cap.style.left = ox + 'px'; cap.style.width = Math.min(sr.width - 8, 420) + 'px'; }
    } else {
      ox = mobile ? W * 0.5 : W * 0.72; oy = mobile ? H * 0.12 : H * 0.36;
      rx = mobile ? W * 0.46 : Math.min(W * 0.25, 380); ry = rx * 0.6;
    }
    const n = mobile ? 520 : 1300;
    pts = [];
    for (let i = 0; i < n; i++) {
      // two lobes plus a ring: reads as a brain from far, a galaxy up close
      const a = Math.random() * Math.PI * 2;
      const lobe = Math.random();
      let x, y, z = Math.random();
      if (lobe < 0.36) { const r = Math.sqrt(Math.random()); x = ox - rx * 0.32 + Math.cos(a) * rx * 0.5 * r; y = oy + Math.sin(a) * ry * 0.75 * r; }
      else if (lobe < 0.72) { const r = Math.sqrt(Math.random()); x = ox + rx * 0.32 + Math.cos(a) * rx * 0.5 * r; y = oy + Math.sin(a) * ry * 0.75 * r; }
      else { const j = 1 + (Math.random() - 0.5) * 0.08; x = ox + Math.cos(a) * rx * 1.15 * j; y = oy + Math.sin(a) * ry * 1.15 * j; z = 0.4 + Math.random() * 0.6; }
      pts.push({ x, y, z, a: Math.random() * Math.PI * 2, s: 0.4 + Math.random() * 1.3, c: Math.random() < 0.18 ? 1 : 0 });
    }
    // six agents on a ring in loop order, you in the middle
    const ring = AG.filter((g) => g.name !== 'You');
    nodes = AG.map((g) => {
      if (g.name === 'You') return Object.assign({}, g, { x: ox, y: oy + ry * 0.1, heat: 0 });
      const i = ring.indexOf(g), a = -Math.PI / 2 + (i / ring.length) * Math.PI * 2;
      return Object.assign({}, g, { x: ox + Math.cos(a) * rx * 0.8, y: oy + Math.sin(a) * ry * 0.84, heat: 0 });
    });
  }

  function say(i) {
    const g = nodes[i]; if (!g || !capT) return;
    if (capN) capN.textContent = `${String(i + 1).padStart(2, '0')} / ${String(nodes.length).padStart(2, '0')} · ${g.name}`;
    capT.textContent = g.say;
    if (cap && !reduced) { cap.classList.remove('swap'); void cap.offsetWidth; cap.classList.add('swap'); }
  }

  function frame(t) {
    if (!run) return;
    const dt = Math.min(50, t - (last || t)); last = t;
    if (!t0) t0 = t;
    mx += (tmx - mx) * 0.05; my += (tmy - my) * 0.05;
    const px = (x) => x + mx * 14, py = (y) => y + my * 10;
    cx.clearRect(0, 0, W, H);
    // dust
    for (const p of pts) {
      p.a += 0.002 * p.s * (dt / 16);
      cx.globalAlpha = 0.3 + p.z * 0.6;
      cx.fillStyle = p.c ? '#bdc2ff' : '#8ed5ff';
      cx.fillRect(px(p.x + Math.cos(p.a) * 1.6), py(p.y + Math.sin(p.a) * 1.6), p.s * 1.3, p.s * 1.3);
    }
    cx.globalAlpha = 1;
    // the loop: each agent hands to the next; the hand-over in progress is bright
    const nxt = (at + 1) % nodes.length;
    cx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i], b = nodes[(i + 1) % nodes.length], live = i === at;
      cx.setLineDash(live ? [] : [3, 5]);
      cx.strokeStyle = live ? 'rgba(45,212,191,0.55)' : 'rgba(142,213,255,0.16)';
      cx.beginPath(); cx.moveTo(px(a.x), py(a.y)); cx.lineTo(px(b.x), py(b.y)); cx.stroke();
    }
    cx.setLineDash([]);
    // the ticket
    const el = (t - t0) * speed;
    if (phase === 'hold' && el > HOLD) { phase = 'move'; t0 = t; }
    else if (phase === 'move' && el > MOVE) { phase = 'hold'; t0 = t; at = nxt; nodes[at].heat = 1; say(at); speed = Math.max(1, speed * 0.8); }
    const a = nodes[at], b = nodes[nxt], u = phase === 'move' ? Math.min(1, ((t - t0) * speed) / MOVE) : 0, e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    const kx = px(a.x + (b.x - a.x) * e), ky = py(a.y + (b.y - a.y) * e);
    const g = cx.createRadialGradient(kx, ky, 0, kx, ky, 16);
    g.addColorStop(0, 'rgba(45,212,191,0.95)'); g.addColorStop(1, 'rgba(45,212,191,0)');
    cx.fillStyle = g; cx.beginPath(); cx.arc(kx, ky, 16, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = '#e6fffb'; cx.beginPath(); cx.arc(kx, ky, 3, 0, Math.PI * 2); cx.fill();
    // agents, each with its name; the one holding the ticket is lit
    cx.font = (mobile ? '600 11px' : '600 12px') + ' "IBM Plex Sans", system-ui, sans-serif';
    nodes.forEach((n, i) => {
      if (i !== at) n.heat *= 0.97;
      const on = i === at && phase === 'hold', x = px(n.x), y = py(n.y), r = 5 + n.heat * 4;
      const glow = cx.createRadialGradient(x, y, 0, x, y, 24 + n.heat * 18);
      glow.addColorStop(0, n.c + (on ? 'dd' : '99')); glow.addColorStop(1, n.c + '00');
      cx.fillStyle = glow; cx.beginPath(); cx.arc(x, y, 24 + n.heat * 18, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = n.c; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill();
      const txt = `${i + 1} ${mobile ? n.short : n.name}`, w = cx.measureText(txt).width;
      // phones: the name sits under the node, kept inside the canvas; wider screens: to its right
      let lx = mobile ? x - w / 2 : x + 12, ly = mobile ? y + 22 : y + 4;
      lx = Math.max(4, Math.min(W - w - 4, lx));
      cx.fillStyle = on ? '#ffffff' : 'rgba(220,226,246,0.62)';
      cx.fillText(txt, lx, ly);
    });
    if (!reduced) requestAnimationFrame(frame);
  }

  window.addEventListener('pointermove', (e) => { tmx = e.clientX / window.innerWidth - 0.5; tmy = e.clientY / window.innerHeight - 0.5; }, { passive: true });
  window.addEventListener('resize', () => { size(); if (reduced) frame(performance.now()); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { const was = run; run = e.isIntersecting; if (run && !was && !reduced) { last = 0; requestAnimationFrame(frame); } }).observe(cv);
  }
  window.QA = window.QA || {};
  /* Called by the GO button: every agent lights up and the ticket speeds round the loop. */
  window.QA.igniteCortex = () => { nodes.forEach((n) => (n.heat = 1)); speed = 3; };
  /* The guided demo hands in captions drawn from demo.json, so the numbers match the steps. */
  window.QA.cortexStory = (byName) => { AG.forEach((g) => { if (byName[g.name]) g.say = byName[g.name]; }); nodes.forEach((n) => { if (byName[n.name]) n.say = byName[n.name]; }); say(at); };

  size();
  nodes[0].heat = 1; say(0);
  requestAnimationFrame(frame);
})();
