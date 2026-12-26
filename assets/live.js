/* 3D flight: a particle brain (Cortex) with six agent orbs. Each chapter flies the camera to the
   agent at work, and a bright "ticket" packet carries evidence between them. Facts come from demo.json. */
const Q = window.QA, E = Q.esc;
const $ = (id) => document.getElementById(id);

/* ---------- agents on the brain (local coordinates) ---------- */
const AG = {
  knowledge: { name: 'Knowledge', p: [-1.7, -0.55, 0.9], c: 0x8ed5ff, seq: 1, conf: 0.9, risk: 0 },
  review: { name: 'Code review', p: [0.5, 1.35, 0.55], c: 0xffb4ab, seq: 2, conf: 0.8, risk: 1 },
  generate: { name: 'Generate', p: [-2.0, 0.75, 0.15], c: 0x2dd4bf, seq: 3, conf: 0.96, risk: 0.2 },
  browser: { name: 'Browser agent', p: [2.15, 0.25, 0.2], c: 0xffc176, seq: 4, conf: 0.7, risk: 1 },
  mcp: { name: 'Claude (MCP)', p: [1.35, -1.05, -0.5], c: 0xbdc2ff, seq: 5, conf: 0.85, risk: 0 },
  learning: { name: 'Learning', p: [-0.3, 0.2, 1.35], c: 0x2dd4bf, seq: 6, conf: 0.9, risk: 0 },
  you: { name: 'You · human gate', p: [0.15, -0.35, 2.4], c: 0xffffff, seq: 7, conf: 1, risk: 0 },
};

function chapters(D) {
  const ing = Q.step(D, 'ingest').ticket, cr = Q.step(D, 'cr'), gate = Q.step(D, 'gate'), ev = Q.step(D, 'evidence');
  const it = Object.fromEntries(ev.items.map((x) => [x.k, x.v]));
  const jp = Q.step(D, 'jira-panel').panel, rules = Q.step(D, 'rules').rule, learn = Q.step(D, 'learning');
  const mc = (D.scenes || []).find((x) => x.id === 'mcp-claude');
  return [
    { id: 'start', eb: 'QA GenAI Agent · Live', hero: true, h: 'Fly through <em>one ticket</em> becoming evidence.', p: 'Six AI agents, one QA loop, and a person who makes the final call. Scroll to fly in, or press play.', focus: null, cam: [0, 0.6, 9.5] },
    { id: 'ingest', eb: '01 · The ticket', h: 'A gap, before a single test.', p: `${ing.key} · ${ing.summary}. The Story, designs and code changes are read together. AC3, the checkout wrap icon, is only partly in the code.`, facts: [ing.meta[0].v, `${ing.ac.length} acceptance criteria`], focus: 'knowledge', path: ['knowledge'] },
    { id: 'cortex', eb: '02 · Cortex', h: 'Six agents. <em>One brain.</em>', p: 'Each agent owns a region. Cortex lights up the one that is working right now, so you can see the loop move.', facts: ['Knowledge', 'Code review', 'Generate', 'Browser agent', 'Claude (MCP)', 'Learning'], focus: 'all', cam: [0, 1.2, 7.2] },
    { id: 'cr', eb: '03 · Code review', h: 'No test has run. Two bugs found.', p: cr.mrs[0].bugs.map((b) => `${b.f}: ${b.t}`).join(' '), facts: ['F1 · High', 'F2 · Medium', '1 MR clean'], focus: 'review', path: ['knowledge', 'review'], risk: true },
    { id: 'generate', eb: '04 · Generate', h: '<span class="num">61</span> cases drafted. <em>47 kept.</em>', p: 'Cases come from the Story first, then from the diff and both findings. True duplicates merge pair by pair; a different moment is a different test.', facts: ['61 → 47', '9 merge groups', '118/118 proven'], focus: 'generate', path: ['review', 'generate'] },
    { id: 'gate', eb: '05 · Quality gate', h: 'A high average is not a pass.', p: `First review: a 92 average, held at 76 because backend depth scored 60. Fixed and reviewed again: ${gate.overall}. Every area must reach ${gate.passMin}.`, facts: ['Held · 76', `Pass · ${gate.overall}`, `Floor ${gate.passMin}`], focus: 'generate', gate: true },
    { id: 'connector', eb: '06 · Claude connector', h: 'Run the same QA <em>from chat.</em>', p: mc.body, facts: ['Generate → run → report → bug', mc.thread[5].text.split(' · ').slice(0, 2).join(' · '), 'Report shared · bug drafted with evidence', 'claude.ai · Claude Code'], focus: 'mcp', path: ['you', 'mcp', 'generate', 'browser'], step: 'mcp-generate' },
    { id: 'browser', eb: '07 · Real browser', h: 'The toast says “added”. <em>The total disagrees.</em>', p: `Case #8 runs on sandbox and forces the wrap API to fail. ${it['Shopper saw'].split('·')[0].trim()}. ${it['Page held']}. ${it['Server said']}.`, facts: ['Case #8 FAIL', it['Server said'], it['Recording']], focus: 'browser', path: ['generate', 'browser'], risk: true, flash: true },
    { id: 'trace', eb: '08 · Trace', h: 'Every failure has a source.', p: 'Recording → Case #8 → Finding F1 → AC2. Screen, network and run records of the same moment disagree, and that disagreement is the bug.', facts: ['Recording', 'Case #8', 'F1', 'AC2'], focus: 'browser', path: ['browser', 'review', 'knowledge'] },
    { id: 'gate-human', eb: '09 · Human gate', h: 'Nothing is filed <em>without you.</em>', p: 'The failed run drafts a defect with its evidence. You review it, then sync or dismiss, and mark whether the fail was real.', facts: ['0 auto-filed', 'Real bug · false fail'], focus: 'you', path: ['browser', 'you'], step: 'bug' },
    { id: 'jira', eb: '10 · Jira panel', h: 'The ticket says it: <em>Not ready.</em>', p: `Results show inside the Jira ticket, one tab per environment. ${jp.envs[1].n}: ${jp.envs[1].note}. One failing environment makes the Story ${jp.verdict}.`, facts: jp.envs.map((e) => `${e.n} · ${e.state === 'fail' ? 'fail' : 'waits'}`), focus: 'you', path: ['you', 'mcp'], risk: true, step: 'jira-panel' },
    { id: 'learning', eb: '11 · Learning', h: 'Correct it once. <em>It remembers.</em>', p: `${learn.rules[0].split(' · ')[0]}. Repeated fixes become rules, and nothing applies until a person approves it.`, facts: learn.stats.slice(2).map((s) => s.v), focus: 'learning', path: ['you', 'learning'] },
    { id: 'rules', eb: '12 · Jira rules', h: 'Next ticket? <em>It runs itself.</em>', p: `${rules.name}: every new Ready for QA ticket gets cases, runs and bug drafts, with a budget per ticket and a Stop button.`, facts: rules.settings.slice(2, 5).map((s) => s.v), focus: 'all', path: ['knowledge', 'review', 'generate', 'browser', 'you', 'learning'], step: 'rules' },
    { id: 'end', eb: 'The whole loop', h: 'From one gap to <em>one decision.</em>', p: 'A gap found before testing, two bugs found in review, a suite that had to earn its pass, a defect that waited for a person, and results shown right in the ticket.', facts: ['1 gap', '2 bugs', '61 → 47', '0 auto-filed'], focus: 'all', cam: [0, 0.4, 10], end: true },
  ];
}

const MOMENTS = [['cr', 'Code review bugs (F1, F2)'], ['gate', 'Gate held 76 → 96'], ['connector', 'Claude connector'], ['browser', 'Case #8 fail'], ['gate-human', 'Human gate'], ['jira', 'Jira: Not ready'], ['cortex', 'Cortex']];
const LEGEND = { time: 'LAYER · TIME · the order each agent works in', confidence: 'LAYER · CONFIDENCE · gate floor 70, final 96', risk: 'LAYER · RISK · F1 High · F2 Medium · Case #8 fail' };

/* ---------- page ---------- */
// read the deep link (#chapter) before the chapter observer starts rewriting the hash
const START_HASH = location.hash.slice(1);
let CH = [], cur = -1, playing = false, playT = 0, layer = 'time';

function buildPage() {
  $('chapters').innerHTML = CH.map((c, i) => `<section class="chap ${c.hero ? 'first' : ''}" id="ch-${c.id}" data-i="${i}"><div class="wrap"><div class="chap-card">
      <span class="eyebrow ${c.hero ? 'pill' : ''}">${E(c.eb)}</span>
      ${c.hero ? `<h1 class="display">${c.h}</h1>` : `<h2>${c.h}</h2>`}
      <p>${E(c.p)}</p>
      ${c.facts ? `<div class="facts">${c.facts.map((f) => `<span class="chip">${E(f)}</span>`).join('')}</div>` : ''}
      ${c.hero ? `<div class="cta"><button class="btn primary" type="button" data-play>▶ Play the flight</button><a class="btn" href="../#go">Guided demo</a></div>` : ''}
      ${c.step ? `<div class="cta"><a class="btn sm" href="../#step=${c.step}">Open this step in the guided demo →</a></div>` : ''}
      ${c.end ? `<div class="cta"><a class="btn primary" href="../#go">See every screen →</a><button class="btn" type="button" data-again>↺ Fly again</button><a class="btn" href="../case-study/">Read the case study</a></div>` : ''}
    </div></div></section>`).join('');
  $('rail').innerHTML = CH.map((c, i) => `<button type="button" data-go="${i}"><span>${E(c.eb.replace(/^\d+ · /, '').replace('QA GenAI Agent · Live', 'Start'))}</span><i>${i ? String(i).padStart(2, '0') : '··'}</i></button>`).join('');
  $('moments').innerHTML = MOMENTS.map(([id, l]) => `<button type="button" data-moment="${id}">${E(l)}</button>`).join('');

  const io = new IntersectionObserver((ents) => {
    ents.forEach((en) => { if (en.isIntersecting) setChapter(+en.target.dataset.i, false); });
  }, { rootMargin: '-45% 0px -45% 0px' });
  document.querySelectorAll('.chap').forEach((s) => io.observe(s));

  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { stop(); jump(+g.dataset.go); return; }
    const m = e.target.closest('[data-moment]'); if (m) { stop(); jump(CH.findIndex((c) => c.id === m.dataset.moment)); return; }
    if (e.target.closest('[data-play]') || e.target.id === 'play') { playing ? stop() : play(); return; }
    if (e.target.closest('[data-again]')) { jump(0); setTimeout(play, 600); return; }
    const l = e.target.closest('[data-layer]');
    if (l) { layer = l.dataset.layer; document.querySelectorAll('[data-layer]').forEach((b) => b.setAttribute('aria-pressed', String(b === l))); $('legend').textContent = LEGEND[layer]; applyLayer(); }
  });
  // as on today's 3D page: any wheel, touch or key stops autoplay (except on the play button itself). A hidden tab holds it.
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, (e) => { if (playing && !(e.target.closest && e.target.closest('#play,[data-play]'))) stop(); }, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) hold(); else { clearTimeout(idleT); unhold(); } });
  bindPaging();
  requestAnimationFrame(autoTick);
}

/* Paging, as on today's 3D page: one wheel push, one swipe or one key press (↓ PageDown Space, or
   ↑ PageUp Shift+Space) moves exactly one chapter. Past the last chapter the page scrolls as usual. */
let glideTo = -1, glideUntil = 0;
const gliding = () => performance.now() < glideUntil;
const chapEl = (i) => $('ch-' + CH[i].id);
function nearest() {
  let best = 0, bd = Infinity;
  CH.forEach((c, i) => { const r = chapEl(i).getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - innerHeight / 2); if (d < bd) { bd = d; best = i; } });
  return best;
}
function pastEnd() { const r = chapEl(CH.length - 1).getBoundingClientRect(); return r.top + r.height / 2 < innerHeight / 2 - 8; }
function inFlight(dir) { // should this gesture page the flight, or scroll the page as normal?
  if (pastEnd()) return false;
  const at = gliding() ? glideTo : nearest();
  return dir > 0 ? at < CH.length - 1 : at > 0;
}
function page(dir) {
  const to = Math.max(0, Math.min(CH.length - 1, (gliding() ? glideTo : nearest()) + dir));
  if (playing) stop();
  glideTo = to; glideUntil = performance.now() + 900;
  jump(to);
}
function bindPaging() {
  let wheelLock = 0, lastWheel = 0, lastMag = 0, wheelAcc = 0;
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; // pinch zoom or sideways
    if (e.target.closest && e.target.closest('.rail')) return;
    const dir = Math.sign(e.deltaY); if (!dir || !inFlight(dir)) return;
    e.preventDefault();
    const now = performance.now(), mag = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    // a new push: after a pause, or clearly stronger than the fading momentum
    const fresh = now - lastWheel > 220 || (mag > lastMag * 1.6 && mag > 24 && !gliding());
    lastWheel = now; lastMag = mag;
    if (fresh) wheelAcc = 0;
    if (now < wheelLock && !fresh) return;
    wheelAcc += mag;
    if (wheelAcc < 18) return; // ignore a tiny brush of the trackpad
    wheelAcc = -1e9; wheelLock = now + 900; // one move per push
    page(dir);
  }, { passive: false });
  // touch: a swipe pages the flight; native scrolling only after it
  let tY = null, tDir = 0;
  addEventListener('touchstart', (e) => { tY = e.touches.length === 1 ? e.touches[0].clientY : null; tDir = 0; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (tY === null) return;
    const dy = tY - e.touches[0].clientY;
    if (!tDir && Math.abs(dy) > 6) tDir = Math.sign(dy);
    if (tDir && inFlight(tDir) && e.cancelable) e.preventDefault();
  }, { passive: false });
  addEventListener('touchend', (e) => {
    if (tY === null) return;
    const dy = tY - (e.changedTouches[0] ? e.changedTouches[0].clientY : tY); tY = null;
    if (Math.abs(dy) > 36 && inFlight(Math.sign(dy)) && !e.target.closest('a,button')) page(Math.sign(dy));
  }, { passive: true });
  addEventListener('touchcancel', () => { tY = null; }, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === ' ' || e.key === 'Spacebar') && e.target.closest && e.target.closest('button,a')) return;
    const dir = ['ArrowDown', 'PageDown', ' ', 'Spacebar'].includes(e.key) ? (e.shiftKey && e.key === ' ' ? -1 : 1) : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
    if (!dir || !inFlight(dir)) return;
    e.preventDefault();
    if (!e.repeat || !gliding()) page(dir);
  });
  // anything else that leaves the page between chapters (scrollbar drag, find in page) settles on the nearest
  let snapT = 0;
  addEventListener('scroll', () => {
    clearTimeout(snapT);
    snapT = setTimeout(() => {
      if (playing || gliding() || tY !== null || scrollY < 10 || pastEnd()) return;
      const i = nearest(), r = chapEl(i).getBoundingClientRect();
      if (r.height > innerHeight + 4) return; // a chapter taller than the screen is read by scrolling
      if (Math.abs(r.top + r.height / 2 - innerHeight / 2) > 6) { glideTo = i; glideUntil = performance.now() + 700; jump(i); }
    }, 180);
  }, { passive: true });
}

/* Autoplay pacing follows the data: each chapter holds for the time it takes to read its card
   (165 ms a word, as in the guided demo), at least 3.2 s (4.6 s on the brain-wide chapters), at most 9 s. */
let held = false, heldAt = 0, idleT = 0;
function holdMs(c) {
  const words = [c.h.replace(/<[^>]+>/g, ''), c.p, ...(c.facts || [])].join(' ').split(/\s+/).filter(Boolean).length;
  return Math.min(9000, Math.max(c.focus === 'all' || c.id === 'cortex' ? 4600 : 3200, 900 + words * 165));
}
function autoTick() {
  if (playing && !held && cur >= 0 && performance.now() - playT > holdMs(CH[cur])) { if (cur < CH.length - 1) jump(cur + 1); else stop(); }
  requestAnimationFrame(autoTick);
}
function hold() { if (!playing || held) return; held = true; heldAt = performance.now() - playT; }
function unhold() { if (!held) return; held = false; playT = performance.now() - heldAt; if (playing) $('play').textContent = '❚❚ Pause'; }

function jump(i) { const el = $('ch-' + CH[i].id); el.scrollIntoView({ behavior: Q.reduced ? 'auto' : 'smooth', block: 'center' }); setChapter(i, true); }
function play() { playing = true; Q.awake(true); $('play').textContent = '❚❚ Pause'; $('play').setAttribute('aria-pressed', 'true'); playT = performance.now(); if (cur >= CH.length - 1) jump(0); }
function stop() { playing = false; Q.awake(false); held = false; clearTimeout(idleT); $('play').textContent = '▶ Play'; $('play').setAttribute('aria-pressed', 'false'); }

function setChapter(i, force) {
  if (i === cur && !force) return;
  cur = i;
  document.body.classList.toggle('at-start', i === 0);
  document.querySelectorAll('.chap').forEach((s) => s.classList.toggle('active', +s.dataset.i === i));
  document.querySelectorAll('[data-go]').forEach((b) => b.setAttribute('aria-current', String(+b.dataset.go === i)));
  // short screens: the rail scrolls, so keep the current chapter in view
  const rail = $('rail'), on = rail.querySelector('[aria-current="true"]');
  if (on && rail.scrollHeight > rail.clientHeight) rail.scrollTo({ top: on.offsetTop - (rail.clientHeight - on.offsetHeight) / 2, behavior: 'smooth' });
  document.querySelectorAll('[data-moment]').forEach((b) => b.classList.toggle('on', b.dataset.moment === CH[i].id));
  history.replaceState(null, '', '#' + CH[i].id);
  playT = performance.now();
  if (scene) scene.onChapter(CH[i]);
}

/* ---------- 3D ---------- */
let scene = null;
async function start3D() {
  let THREE;
  try {
    THREE = await import('three');
  } catch (e) { return false; }
  const cv = $('gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false }); } catch (e) { return false; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0x050a15, 1);
  const sc = new THREE.Scene();
  sc.fog = new THREE.FogExp2(0x050a15, 0.045);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  cam.position.set(0, 0.6, 9.5);
  const brain = new THREE.Group();
  sc.add(brain);

  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

  // brain: two lobes of folded particles
  const mobile = innerWidth < 700, N = mobile ? 7000 : 16000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), base = new Float32Array(N * 3);
  const cA = new THREE.Color(0x38bdf8), cB = new THREE.Color(0xbdc2ff), cC = new THREE.Color(0x2dd4bf), tmp = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const side = i % 2 ? 1 : -1;
    const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
    const fold = 1 + 0.09 * Math.sin(u * 7 + v * 5) + 0.05 * Math.sin(v * 13);
    const r = (0.86 + Math.random() * 0.14) * fold;
    let x = Math.sin(v) * Math.cos(u) * 1.25 * r, y = Math.cos(v) * 1.05 * r, z = Math.sin(v) * Math.sin(u) * 1.7 * r;
    x = x + side * 1.1;
    if (y < -0.6) { x *= 0.85; z *= 0.9; }
    pos[i * 3] = base[i * 3] = x * 1.15; pos[i * 3 + 1] = base[i * 3 + 1] = y * 1.15; pos[i * 3 + 2] = base[i * 3 + 2] = z * 0.95;
    tmp.copy(cA).lerp(Math.random() < 0.5 ? cB : cC, Math.random() * 0.8);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const bm = new THREE.PointsMaterial({ size: mobile ? 0.05 : 0.038, map: dot, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  brain.add(new THREE.Points(bg, bm));

  // halo ring
  const RN = 2600, rp = new Float32Array(RN * 3);
  for (let i = 0; i < RN; i++) { const a = Math.random() * Math.PI * 2, rr = 4.1 + (Math.random() - 0.5) * 0.35; rp[i * 3] = Math.cos(a) * rr; rp[i * 3 + 1] = (Math.random() - 0.5) * 0.12; rp[i * 3 + 2] = Math.sin(a) * rr * 0.62; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const ringMat = new THREE.PointsMaterial({ size: 0.04, map: dot, color: 0x8ed5ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Points(rg, ringMat); ring.rotation.x = 0.28; sc.add(ring);

  // stars
  const SN = 1800, sp = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) { sp[i * 3] = (Math.random() - 0.5) * 120; sp[i * 3 + 1] = (Math.random() - 0.5) * 80; sp[i * 3 + 2] = -10 - Math.random() * 60; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sc.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.12, map: dot, color: 0x9fb4d8, transparent: true, opacity: 0.6, depthWrite: false })));

  // agent orbs
  const orbs = {};
  const labels = $('labels');
  Object.entries(AG).forEach(([k, a]) => {
    const mat = new THREE.SpriteMaterial({ map: dot, color: a.c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(mat); s.scale.setScalar(k === 'you' ? 0.9 : 0.7); s.position.set(...a.p);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    core.scale.setScalar(0.22); s.add(core);
    brain.add(s);
    const el = document.createElement('div'); el.className = 'lbl'; el.innerHTML = `${E(a.name)}<small>${String(a.seq).padStart(2, '0')}</small>`; labels.appendChild(el);
    orbs[k] = { s, mat, el, heat: 0, base: s.scale.x, a };
  });

  // ticket packet + trail
  const packet = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  packet.scale.setScalar(0.5); brain.add(packet);
  const TR = 60, tp = new Float32Array(TR * 3), tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
  const trail = new THREE.Points(tg, new THREE.PointsMaterial({ size: 0.12, map: dot, color: 0x2dd4bf, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
  brain.add(trail);
  let route = [], rt = 0;
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), mid = new THREE.Vector3();

  // gate ring (red → teal)
  // depthWrite off: a faded ring must not hide the particles behind it (it showed as a dark band)
  const gateMat = new THREE.MeshBasicMaterial({ color: 0xffb4ab, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const gateRing = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.025, 8, 160), gateMat); gateRing.rotation.x = Math.PI / 2.2; sc.add(gateRing);
  let gateT = -1, flashT = -1;

  // camera targets
  const camPos = new THREE.Vector3().copy(cam.position), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(0, 0.6, 9.5), wantLook = new THREE.Vector3();
  let focus = null, risk = false;
  const wp = new THREE.Vector3();

  function onChapter(c) {
    focus = c.focus; risk = !!c.risk;
    if (c.cam) {
      wantPos.set(...c.cam);
      const narrow = innerWidth < 900;
      // keep the brain beside the copy: to the right on desktop, above it on phones
      if (c.hero || c.end) { wantLook.set(narrow ? 0 : -2.5, narrow ? -1.2 : 0.2, 0); wantPos.x += narrow ? 0 : -2.5; wantPos.y += narrow ? -1.2 : 0; wantPos.z += narrow ? 1.6 : 2.2; }
      else wantLook.set(0, 0, 0);
    }
    else if (c.focus && c.focus !== 'all') {
      orbs[c.focus].s.getWorldPosition(wp);
      const dir = wp.clone().setY(0).normalize();
      wantPos.copy(wp).add(new THREE.Vector3(dir.x * 3.2, 1.0, Math.max(2.6, dir.z * 3.2 + 2.4)));
      wantLook.copy(wp).multiplyScalar(0.6);
    } else {
      // whole-brain chapters: frame it on the side opposite the chapter card
      const narrow = innerWidth < 900;
      wantPos.set(narrow ? 0 : -2.6, narrow ? -1.0 : 1.4, narrow ? 9 : 7.4); wantLook.set(narrow ? 0 : -2.6, narrow ? -1.0 : 0, 0);
    }
    if (Q.reduced) { camPos.copy(wantPos); camLook.copy(wantLook); }
    route = (c.path || []).map((k) => orbs[k].s.position.clone());
    if (route.length === 1) route.unshift(new THREE.Vector3(0, 3, 4));
    rt = 0;
    gateT = c.gate ? 0 : -1; flashT = c.flash ? 0 : -1;
    if (c.focus && orbs[c.focus]) orbs[c.focus].heat = 1;
    if (c.focus === 'all') Object.values(orbs).forEach((o) => (o.heat = 0.8));
    applyLayer();
  }

  function applyLayerImpl() {
    Object.entries(orbs).forEach(([k, o]) => {
      let c = new THREE.Color(o.a.c), tag = String(o.a.seq).padStart(2, '0');
      if (layer === 'confidence') { c = new THREE.Color().lerpColors(new THREE.Color(0xf1a02b), new THREE.Color(0x2dd4bf), Math.max(0, (o.a.conf - 0.7) / 0.3)); tag = Math.round(o.a.conf * 100) + '%'; }
      if (layer === 'risk') { c = o.a.risk ? new THREE.Color(0xff6b5e) : new THREE.Color(0x3e5a70); tag = o.a.risk ? (k === 'review' ? 'F1 · F2' : 'Case #8') : 'low'; }
      o.mat.color.copy(c);
      o.el.querySelector('small').textContent = tag; o.w = 0;
      o.el.classList.toggle('risk', layer === 'risk' && !!o.a.risk);
    });
  }

  const ndc = new THREE.Vector3();
  let t0 = performance.now(), last = t0;
  function frame(t) {
    const dt = Math.max(0, Math.min(0.05, (t - last) / 1000)); last = t; // the first rAF time can be earlier than performance.now()
    const time = (t - t0) / 1000;
    // breathing brain
    brain.rotation.y = Math.sin(time * 0.12) * 0.35 + (focus === 'all' || !focus ? time * 0.04 : 0);
    const arr = bg.attributes.position.array;
    for (let i = 0; i < N; i += 3) { const k = i * 3; arr[k + 1] = base[k + 1] + Math.sin(time * 1.2 + base[k] * 2) * 0.015; }
    bg.attributes.position.needsUpdate = true;
    ring.rotation.z += dt * 0.05;
    // camera
    const lerp = Q.reduced ? 1 : 1 - Math.pow(0.001, dt * 0.6);
    camPos.lerp(wantPos, lerp); camLook.lerp(wantLook, lerp);
    cam.position.copy(camPos); cam.position.x += Math.sin(time * 0.3) * 0.08; cam.lookAt(camLook);
    // orbs + labels
    const W = innerWidth, H = innerHeight;
    Object.entries(orbs).forEach(([k, o]) => {
      const on = focus === k || focus === 'all';
      o.heat = Math.max(on ? 0.55 : 0, o.heat * 0.985);
      const pulse = 1 + Math.sin(time * 4 + o.a.seq) * 0.08 * (on ? 1 : 0.3);
      o.s.scale.setScalar(o.base * (1 + o.heat * 0.9) * pulse);
      o.mat.opacity = 0.55 + o.heat * 0.45;
      o.s.getWorldPosition(ndc); ndc.project(cam);
      const vis = ndc.z < 1 && Math.abs(ndc.x) < 1.1 && Math.abs(ndc.y) < 1.1;
      o.el.style.display = vis ? '' : 'none';
      o.px = (ndc.x * 0.5 + 0.5) * W; o.py = (-ndc.y * 0.5 + 0.5) * H; o.pz = ndc.z; o.vis = vis;
      if (vis) o.el.style.transform = `translate(${o.px}px, ${o.py}px) translate(-50%, -160%)`;
      o.el.classList.toggle('on', on && focus !== 'all');
      o.el.classList.toggle('dim', !!focus && focus !== 'all' && !on);
    });
    // when two labels collide, the one further back fades so both names stay readable
    const placed = [];
    Object.values(orbs).filter((o) => o.vis).sort((a, b) => (b.el.classList.contains('on') - a.el.classList.contains('on')) || a.pz - b.pz).forEach((o) => {
      const w = (o.w = o.w || o.el.offsetWidth || 120), h = 26;
      const hit = placed.some((p) => Math.abs(p.x - o.px) < (p.w + w) / 2 && Math.abs(p.y - o.py) < h);
      o.el.classList.toggle('behind', hit);
      if (!hit) placed.push({ x: o.px, y: o.py, w });
    });
    // packet along route
    if (route.length >= 2) {
      rt += dt * 0.45;
      const segs = route.length - 1, f = Math.min(rt, segs), si = Math.min(segs - 1, Math.floor(f)), lt = f - si;
      vA.copy(route[si]); vB.copy(route[si + 1]); mid.copy(vA).add(vB).multiplyScalar(0.5); mid.y += 0.9; mid.z += 0.6;
      const p = new THREE.Vector3().copy(vA).multiplyScalar((1 - lt) * (1 - lt)).add(mid.clone().multiplyScalar(2 * (1 - lt) * lt)).add(vB.clone().multiplyScalar(lt * lt));
      packet.position.copy(p); packet.material.opacity = 1;
      for (let i = TR - 1; i > 0; i--) { tp[i * 3] = tp[(i - 1) * 3]; tp[i * 3 + 1] = tp[(i - 1) * 3 + 1]; tp[i * 3 + 2] = tp[(i - 1) * 3 + 2]; }
      tp[0] = p.x; tp[1] = p.y; tp[2] = p.z; tg.attributes.position.needsUpdate = true;
      if (rt > segs + 1.2) rt = 0;
      trail.material.color.set(risk ? 0xff8a7e : 0x2dd4bf);
    } else { packet.material.opacity *= 0.9; }
    // gate ring: red then teal
    if (gateT >= 0) {
      gateT += dt;
      gateMat.opacity = Math.min(0.9, gateT * 1.5);
      gateMat.color.set(gateT < 2.4 ? 0xffb4ab : 0x2dd4bf);
      gateRing.scale.setScalar(gateT < 2.4 ? 1 : 1 + Math.min(0.15, (gateT - 2.4) * 0.3));
    } else gateMat.opacity *= Math.pow(0.92, dt * 60);
    gateRing.visible = gateMat.opacity > 0.01;
    // failure flash on the browser agent
    if (flashT >= 0) { flashT += dt; const f = Math.max(0, Math.sin(flashT * 6)) * Math.max(0, 1 - flashT / 3); orbs.browser.mat.color.lerpColors(new THREE.Color(AG.browser.c), new THREE.Color(0xff3b30), f); }
    renderer.render(sc, cam);
    requestAnimationFrame(frame);
  }
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < 700 ? 62 : 50; cam.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  requestAnimationFrame(frame);
  scene = { onChapter, applyLayer: applyLayerImpl };
  return true;
}

function applyLayer() { if (scene) scene.applyLayer(); }

/* Flat fallback: the connected-cortex diagram. */
function fallback() {
  $('gl').style.display = 'none';
  document.body.classList.add('flat');
  // show the diagram straight after the opening chapter, where the 3D brain would be
  const first = $('chapters').firstElementChild; if (first) first.after($('nogl'));
  $('nogl').hidden = false;
  const order = ['knowledge', 'review', 'generate', 'browser', 'mcp', 'learning'];
  const sub = { knowledge: 'AC3 gap flagged', review: '2 MR bugs (F1, F2)', generate: '47 cases · gate 96', browser: 'Case #8 · HTTP 500', mcp: 'Same run in chat', learning: 'Rules after approval' };
  $('nogl-diagram').innerHTML = `<div class="flow">${order.slice(0, 3).map((k, i) => `<div class="node-card"><span class="mono" style="font-size:11px;color:var(--dim)">0${i + 1} · ${E(AG[k].name.toUpperCase())}</span><b>${E(sub[k])}</b></div>`).join('')}
    <div class="core">SHOP-2048 · CORTEX · closed loop → human gate</div>
    ${order.slice(3).map((k, i) => `<div class="node-card"><span class="mono" style="font-size:11px;color:var(--dim)">0${i + 4} · ${E(AG[k].name.toUpperCase())}</span><b>${E(sub[k])}</b></div>`).join('')}</div>`;
}

Q.load('../').then(async (D) => {
  CH = chapters(D);
  buildPage();
  const msgs = ['WAKING THE AGENTS', 'FOLDING THE CORTEX', 'READING THE TICKET'];
  let mi = 0; const mt = setInterval(() => { $('loader-t').textContent = msgs[++mi % msgs.length]; }, 700);
  // ?flat shows the flat diagram, the same view as a device without WebGL
  const ok = /[?&]flat\b/.test(location.search) ? 'flat' : await Promise.race([start3D(), new Promise((r) => setTimeout(() => r('slow'), 9000))]);
  clearInterval(mt);
  if (ok !== true) fallback();
  $('loader').classList.add('done');
  const h = START_HASH, at = Math.max(0, CH.findIndex((c) => c.id === h));
  if (at) jump(at); else setChapter(0, true);
});
