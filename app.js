/** One page: GO first · CTA → journey · scroll-scrubbed tour. */

const VH_PER_UNIT = 3.1; // deep runway — next frame waits
/** Cap catch-up so fast wheel never skips a frame (units / second). */
const MAX_UNITS_PER_SEC = 0.9;
/** Within a chapter: hold current until HOLD, then blend until END. */
const HOLD_UNTIL = 0.68;
const BLEND_END = 0.94;
/** Keyboard nudge as fraction of one chapter. */
const KEY_STEP = 0.22;
/** Autopilot pace: how long a viewer gets to read, in ms. Raise MS_PER_WORD to slow everything. */
const MS_PER_WORD = 165;
const BLOCK_BASE_MS = 300;
const BLOCK_MIN_MS = 700;
const BLOCK_MAX_MS = 4200;
const INTRO_MIN_MS = 2500;
const INTRO_MAX_MS = 6500;
const END_HOLD_MS = 2200;
const SCROLL_PAD = 56;
/** Autopilot carries on this long after the viewer's last scroll movement */
const USER_IDLE_MS = 1500;
/** First move after that: time to read what the viewer scrolled to, within these limits */
const RESUME_MIN_MS = 800;
const RESUME_MAX_MS = 5000;
const STAGE_BLOCKS = [
  '.pill-row', '.ticket-box > h3', '.ticket-box li', '.meta-cell', '.mr-card header', '.bug-line',
  '.checklist li', '#gen-result', '.case-preview > *', '.cua-steps li', '.rejected-dedupe .kicker', '.rejected-dedupe li', '#dedupe-list li',
  '#investig-list li', '.mcp-thread li', '.advisory-list li', '.intent-box', '.plan-list li',
  '.score-orb', '.param', '.metric', '.ai-verdict', '.ai-bullets li', '.evidence-list li',
  '.bug-card h3', '.bug-actions', '.learn-rules li', '.opcost-hero', '.opcost-list li',
  '.summary-grid > div', '.done-cta', '.result-banner', '.note', '.stats > *',
  '.cx-map', '.cx-agents li', '.cx-tasks li', '.cx-cards > div',
  '.jp-head', '.jp-envs', '.jp-cases li', '.rule-feed li', '.gate-codes',
].join(', ');
let data = null;
let scenes = [];
let activeScene = -1;
let step = -1;
let timer = null;
let paused = false;
let checklistTimers = [];
let replayOnResume = false;
let mode = 'home';
let lastMeta = -1;
let scrollTarget = 0;
let scrollSmooth = 0;
let scrubRaf = 0;
let lastScrubTs = 0;
let idleFrames = 0;
let sceneNodes = [];
/** While set, scrub loop won't pull progress back to lagging scrollY (Home/End/dots). */
let pinProgressUntil = 0;
/** Autopilot header step timer */
let apTickRaf = 0;
let apStepStarted = 0;
let apStepDur = 0;
let apElapsedBeforePause = 0;
/** Playback is on hold because the viewer is scrolling */
let holding = false;
let idleTimer = 0;
/** The viewer scrolled while paused: Resume carries on from where they are */
let userMoved = false;
/** Reading time still owed for blocks the viewer scrolled to */
let owedMs = 0;
/** The mouse button is down on the card's scrollbar */
let scrollbarHeld = false;
/** A finger is on the autopilot card */
let touching = false;
/** Paused because the tab was hidden (not by the viewer), so it may resume by itself */
let autoPaused = false;
/** Phones, upright or sideways. Keep in step with the same query in styles.css. */
const PHONE_QUERY = window.matchMedia('(max-width: 600px), (pointer: coarse) and (max-height: 500px)');
const SWIPE_MIN = 50;
/** Finger travel at which a gesture is decided to be a swipe or a scroll */
const SWIPE_LOCK = 14;
/** Swipes starting this close to a side edge belong to the browser's back gesture */
const SWIPE_EDGE = 24;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function easeInOut(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}
/** Local 0..1 → blend 0..1. Long hold, short crossfade. */
function chapterBlend(local) {
  local = clamp(local, 0, 1);
  if (local <= HOLD_UNTIL) return 0;
  if (local >= BLEND_END) return 1;
  return easeInOut((local - HOLD_UNTIL) / (BLEND_END - HOLD_UNTIL));
}

function el(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v != null) n.setAttribute(k, String(v));
  }
  for (const c of [].concat(kids)) {
    if (c == null || c === false) continue;
    n.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return n;
}

function pill(text, kind = '') {
  return el('span', { className: `pill ${kind}`.trim(), text });
}

function clearStepTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
}

/** Reveal / scroll timer that Pause can hold and Resume can continue. */
function later(fn, ms) {
  const task = { fn, left: ms, started: 0, id: 0 };
  checklistTimers.push(task);
  if (!paused) runTask(task);
}

function runTask(task) {
  task.started = performance.now();
  task.id = setTimeout(() => {
    checklistTimers = checklistTimers.filter((t) => t !== task);
    task.fn();
  }, task.left);
}

function holdTasks() {
  checklistTimers.forEach((task) => {
    if (!task.id) return;
    clearTimeout(task.id);
    task.id = 0;
    task.left = Math.max(0, task.left - (performance.now() - task.started));
  });
}

function resumeTasks() {
  checklistTimers.forEach((task) => {
    if (!task.id) runTask(task);
  });
}

function clearTimers() {
  clearStepTimer();
  checklistTimers.forEach((task) => clearTimeout(task.id));
  checklistTimers = [];
}

function setAurora(m) {
  const a = document.querySelector('.aurora');
  a.className = 'aurora';
  if (m) a.classList.add(m);
}

function burstFx() {
  const ring = document.querySelector('.fx-ring');
  ring.classList.remove('on');
  void ring.offsetWidth;
  ring.classList.add('on');
}

/* ---------- Tour scene builders ---------- */

function buildScene(d) {
  const root = el('article', { className: 'scene', 'data-id': d.id, 'aria-hidden': 'true' });
  root.append(el('h2', { text: d.title }));
  if (d.body) root.append(el('p', { className: 'body', text: d.body }));

  switch (d.id) {
    case 'hero':
      root.append(
        el(
          'div',
          { className: 'stats' },
          (d.stats || []).map((s) =>
            el('div', { className: 'stat' }, [el('strong', { text: s.v }), el('span', { text: s.l })]),
          ),
        ),
        el('div', { className: 'pill-row', style: 'margin-top:1rem' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            text: 'Launch Autopilot ↑',
            onclick: () => goToAutopilot(),
          }),
        ]),
      );
      break;
    case 'pain':
      root.append(
        el(
          'div',
          { className: 'card-grid' },
          (d.cards || []).map((c) =>
            el('div', { className: `mini-card ${c.bad ? 'bad' : 'good'}` }, [
              el('h3', { text: c.h }),
              el('p', { text: c.p }),
            ]),
          ),
        ),
      );
      break;
    case 'mcp-claude':
      root.append(
        el('div', { className: 'pill-row' }, [
          pill('Claude MCP', 'cr'),
          d.runId ? pill(d.runId, 'pass') : null,
          d.whoami ? pill(d.whoami) : null,
        ]),
        el('div', { className: 'mcp-cols' }, [
          el(
            'ul',
            { className: 'mcp-thread tour-static' },
            (d.thread || []).map((line) =>
              el('li', { className: line.who === 'you' ? 'mcp-you on' : 'mcp-agent on' }, [
                el('span', { className: 'mcp-who', text: line.who === 'you' ? 'You' : 'Agent' }),
                el('span', { className: 'mcp-text', text: line.text }),
              ]),
            ),
          ),
          el('div', {}, [
            el('p', { className: 'mcp-cmds-head', text: 'Slash commands' }),
            el(
              'ul',
              { className: 'mcp-cmds' },
              (d.commands || []).map((c) =>
                el('li', {}, [el('code', { className: 'cmd', text: c.cmd }), el('span', { text: c.p })]),
              ),
            ),
          ]),
        ]),
      );
      break;
    case 'loop':
      root.append(
        el(
          'div',
          { className: 'steps-row' },
          (d.steps || []).map((s) =>
            el('div', { className: 'step' }, [
              el('span', { className: 'n', text: s.n }),
              el('strong', { text: s.h }),
              el('p', { text: s.p }),
            ]),
          ),
        ),
      );
      break;
    case 'generate': {
      const t = d.ticket || {};
      root.append(
        el('div', { className: 'pill-row' }, (d.pills || []).map((p) => pill(p, 'pass'))),
        el('div', { className: 'ticket-box' }, [
          el('div', { className: 'ticket-key', text: t.key || '' }),
          el('h3', { text: t.summary || '' }),
          el(
            'ul',
            {},
            (t.ac || []).map((line) => el('li', { text: line })),
          ),
        ]),
      );
      break;
    }
    case 'dedupe':
      root.append(
        el('div', { className: 'pill-row' }, [
          pill(`${d.before ?? 61} cases`, 'warn'),
          pill('→', ''),
          pill(`${d.after ?? 47} cases`, 'pass'),
          pill('Verify each pair', 'cr'),
        ]),
        el(
          'ul',
          { className: 'points' },
          (d.highlights || []).map((h) => el('li', { text: h })),
        ),
      );
      break;
    case 'qc':
      root.append(
        el(
          'div',
          { className: 'pill-row' },
          (d.highlights || []).map((h) => pill(h, 'pass')),
        ),
        el('p', {
          style: 'margin-top:0.75rem;font-size:0.88rem;color:var(--muted)',
          text: 'Suite QC and the quality gate are separate: fix lint first, then the reviewer scores the suite.',
        }),
      );
      break;
    case 'cr':
      root.append(
        el(
          'div',
          { className: 'mr-row' },
          (d.mrs || []).map((mr) =>
            el('div', { className: 'mr-card' }, [
              el('header', {}, [
                el('strong', { text: mr.label }),
                pill(mr.iid, 'cr'),
                pill(mr.verdict, mr.verdict === 'Clean' ? 'pass' : 'warn'),
              ]),
              ...(mr.bugs || []).length
                ? mr.bugs.map((b) =>
                    el('div', { className: 'bug-line' }, [
                      pill(b.sev, b.sev === 'HIGH' ? 'high' : 'warn'),
                      ' ',
                      pill(`→ ${b.f}`, 'cr'),
                      el('div', { text: b.t, style: 'margin-top:0.25rem' }),
                    ]),
                  )
                : [el('div', { className: 'bug-line', text: 'No findings · locale checks ran' })],
            ]),
          ),
        ),
      );
      break;
    case 'gate':
      root.append(
        el('div', { className: 'gate-layout' }, [
          el('div', { className: 'score-orb' }, [
            el('div', { className: 'big', text: String(d.overall) }),
            el('div', { className: 'sub', text: '/ 100' }),
            pill(d.passed ? 'Pass · strong' : 'Below', d.passed ? 'pass' : 'warn'),
          ]),
          el('div', {}, [
            ...(d.scores || []).map((p) =>
              el('div', { className: 'param' }, [
                el('span', { text: p.l }),
                el('span', { className: 'bar' }, [el('i', { style: `width:${p.s}%` })]),
                el('span', { text: String(p.s) }),
              ]),
            ),
            el('div', { className: 'note', text: d.dedupe || '' }),
            el(
              'div',
              { className: 'house-pills' },
              (d.house || []).map((h) => pill(h, 'pass')),
            ),
          ]),
        ]),
      );
      break;
    case 'run':
      root.append(
        el(
          'div',
          { className: 'run-panels' },
          (d.panels || []).map((p) =>
            el('div', { className: 'run-panel' }, [
              pill(p.tag, 'cr'),
              el('h3', { text: p.h, style: 'margin:0.4rem 0 0;font-size:1.02rem' }),
              el(
                'ol',
                {},
                (p.lines || []).map((line) => el('li', { text: line })),
              ),
            ]),
          ),
        ),
      );
      break;
    case 'hybrid':
      root.append(
        el(
          'div',
          { className: 'hy-ladder' },
          (d.ladder || []).map((s) =>
            el('div', { className: 'step' }, [
              el('span', { className: 'n', text: s.n }),
              el('strong', { text: s.h }),
              el('p', { text: s.p }),
            ]),
          ),
        ),
        el('ul', { className: 'hy-rows tour-static' }, (d.rows || []).map((r) => hybridRow(r, 'on'))),
        el('p', { className: 'note hy-note', text: d.note || '' }),
      );
      break;
    case 'platform':
      root.append(
        el(
          'div',
          { className: 'plat-grid' },
          (d.grid || []).map((g) =>
            el('div', { className: 'mini-card' }, [el('h3', { text: g.h }), el('p', { text: g.p })]),
          ),
        ),
      );
      break;
    case 'close':
      root.append(
        el('div', { className: 'cta-line' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            text: d.cta || 'Run Autopilot →',
            onclick: () => {
              goToAutopilot();
              setTimeout(startJourney, 480);
            },
          }),
        ]),
      );
      break;
    default:
      break;
  }
  return root;
}

function totalUnits() {
  // 0 = GO→scene0, then +1 per remaining scene → last index n-1
  return Math.max(1, scenes.length);
}

function layoutTrack() {
  const track = document.getElementById('scroll-track');
  const units = totalUnits() + 0.4;
  track.style.height = `${Math.round(units * VH_PER_UNIT * window.innerHeight)}px`;
}

function updateMeta(i) {
  if (i === lastMeta || i < 0 || i >= scenes.length) return;
  lastMeta = i;
  activeScene = i;
  const s = scenes[i];
  document.getElementById('scene-index').textContent = String(i + 1).padStart(2, '0');
  document.getElementById('scene-kicker').textContent = s.kicker || '';
  document.getElementById('scroll-hint-tour')?.classList.toggle('hide', i > 0);
  document.querySelectorAll('.scene-dots button').forEach((btn, idx) => {
    btn.setAttribute('aria-current', idx === i ? 'true' : 'false');
  });
}

/** Opacity + Y only. No blur / clip-path (those cause jank). */
function paintScene(node, vis, dir) {
  if (!node) return;
  const v = clamp(vis, 0, 1);
  const inv = 1 - v;
  const y = dir < 0 ? -24 * inv : dir > 0 ? 36 * inv : 0;
  node.style.opacity = v.toFixed(4);
  node.style.transform = `translate3d(0,${y.toFixed(2)}px,0)`;
  node.style.visibility = v < 0.01 ? 'hidden' : 'visible';
  node.style.pointerEvents = v > 0.65 ? 'auto' : 'none';
  node.style.zIndex = String(dir > 0 ? 5 : Math.round(v * 4));
  node.setAttribute('aria-hidden', v > 0.5 ? 'false' : 'true');
  // Visual only: light the tiles and roll the numbers each time a screen becomes current.
  const on = v > 0.6;
  if (on !== node.classList.contains('tour-on')) {
    node.classList.toggle('tour-on', on);
    if (on) rollNumbers(node);
  }
}

/** Count up the single number in each stat when its tour screen arrives ("47", "96%", "61 → 47" stays as is). */
function rollNumbers(node) {
  if (!window.QAFX || window.QAFX.reduce) return;
  node.querySelectorAll('.stat strong, .score-orb .big').forEach((n) => {
    const m = /^(\D*)(\d{1,4})(\D*)$/.exec(n.dataset.fxText || n.textContent.trim());
    if (!m) return;
    n.dataset.fxText = m[0];
    const to = +m[2];
    window.QAFX.countTo(n, Math.round(to * 0.4), to, 900, (x) => `${m[1]}${x}${m[3]}`);
  });
}

/** Only ever touch the active pair — never flash a third frame. t already eased. */
function showPair(a, b, t) {
  const e = clamp(t, 0, 1);
  const n = sceneNodes.length;
  for (let i = 0; i < n; i++) {
    if (i !== a && i !== b) {
      const node = sceneNodes[i];
      if (node.style.opacity !== '0' && node.style.opacity !== '') {
        node.style.opacity = '0';
        node.style.visibility = 'hidden';
        node.style.pointerEvents = 'none';
        node.style.zIndex = '0';
      }
    }
  }
  if (a === b || e <= 0.001) {
    paintScene(sceneNodes[a], 1, 0);
    if (b !== a) paintScene(sceneNodes[b], 0, 1);
    updateMeta(a);
    return;
  }
  if (e >= 0.999) {
    paintScene(sceneNodes[a], 0, -1);
    paintScene(sceneNodes[b], 1, 0);
    updateMeta(b);
    return;
  }
  paintScene(sceneNodes[a], 1 - e, -1);
  paintScene(sceneNodes[b], e, 1);
  updateMeta(e > 0.5 ? b : a);
}

/** Side/bottom rail: where you are in current → next. */
function updateChapterRail(opts) {
  const rail = document.getElementById('chapter-rail');
  if (!rail) return;
  const { from, to, local, blend } = opts;
  const fromEl = document.getElementById('rail-from');
  const toEl = document.getElementById('rail-to');
  const fill = document.getElementById('rail-fill');
  const thumb = document.getElementById('rail-thumb');
  const hold = document.getElementById('rail-hold');

  rail.hidden = false;
  rail.dataset.phase = blend <= 0 ? 'hold' : blend >= 1 ? 'done' : 'blend';
  if (fromEl) fromEl.textContent = from;
  if (toEl) toEl.textContent = to;

  const pct = clamp(local, 0, 1) * 100;
  if (fill) fill.style.width = `${pct}%`;
  if (thumb) thumb.style.left = `${pct}%`;
  if (hold) hold.style.width = `${HOLD_UNTIL * 100}%`;
}

function hideChapterRail() {
  const rail = document.getElementById('chapter-rail');
  if (rail) rail.hidden = true;
}

function setLayers(goVis, tourVis) {
  const go = document.getElementById('layer-go');
  const tour = document.getElementById('layer-tour');
  const cue = document.getElementById('scroll-cue');
  const g = clamp(goVis, 0, 1);
  const t = clamp(tourVis, 0, 1);

  go.style.opacity = g.toFixed(4);
  go.style.transform = `translate3d(0,${((-40 * (1 - g))).toFixed(2)}px,0)`;
  go.style.pointerEvents = g > 0.6 ? 'auto' : 'none';
  go.style.visibility = g < 0.01 ? 'hidden' : 'visible';
  go.style.zIndex = g >= t ? '3' : '1';

  tour.style.opacity = t.toFixed(4);
  tour.style.transform = `translate3d(0,${((48 * (1 - t))).toFixed(2)}px,0)`;
  tour.style.pointerEvents = t > 0.6 ? 'auto' : 'none';
  tour.style.visibility = t < 0.01 ? 'hidden' : 'visible';
  tour.style.zIndex = t > g ? '3' : '2';

  if (cue) cue.classList.toggle('hide', g < 0.88);
  const onTour = t > 0.55;
  document.body.dataset.frame = onTour ? 'tour' : 'go';
  document.body.classList.toggle('on-tour', onTour);
}

function readScrollTarget() {
  const track = document.getElementById('scroll-track');
  const max = Math.max(1, track.offsetHeight - window.innerHeight);
  const y = clamp(window.scrollY, 0, max);
  const bar = document.getElementById('progress-bar');
  if (bar) bar.style.width = `${(y / max) * 100}%`;
  return (y / max) * totalUnits();
}

function paintProgress(progress) {
  if (performance.now() >= navAimUntil) syncRailNav(navPosition(progress));
  if (mode === 'journey') return;
  const n = scenes.length;
  if (!n) {
    setLayers(1, 0);
    hideChapterRail();
    return;
  }

  // Unit 0: GO → scene 0 (long hold on GO, then blend)
  if (progress < 1) {
    const local = clamp(progress, 0, 1);
    const blend = chapterBlend(local);
    setLayers(1 - blend, blend);
    showPair(0, 0, 0);
    paintScene(sceneNodes[0], blend, 1);
    if (blend > 0.35) updateMeta(0);
    const s0 = scenes[0];
    updateChapterRail({
      kind: 'go',
      from: 'Autopilot',
      to: s0 ? `${String(1).padStart(2, '0')} ${s0.kicker || s0.title}` : 'Tour',
      local,
      blend,
    });
    return;
  }

  setLayers(0, 1);
  if (n === 1) {
    showPair(0, 0, 0);
    updateChapterRail({
      kind: 'tour',
      from: `01 ${scenes[0].kicker || scenes[0].title}`,
      to: 'End',
      local: 1,
      blend: 1,
    });
    return;
  }

  // progress 1 → n : scenes 0 → n-1. Long hold, short blend via chapterBlend.
  const pos = clamp(progress - 1, 0, n - 1 - 1e-6);
  const i = Math.floor(pos);
  const local = pos - i;
  const blend = chapterBlend(local);
  const j = Math.min(n - 1, i + 1);
  showPair(i, j, blend);

  const a = scenes[i];
  const b = scenes[j];
  updateChapterRail({
    kind: 'tour',
    from: `${String(i + 1).padStart(2, '0')} ${a.kicker || a.title}`,
    to: i === j ? 'End' : `${String(j + 1).padStart(2, '0')} ${b.kicker || b.title}`,
    local,
    blend,
  });
}

function scrubTick(ts) {
  if (mode === 'journey') {
    scrubRaf = 0;
    lastScrubTs = 0;
    idleFrames = 0;
    return;
  }
  if (!lastScrubTs) lastScrubTs = ts;
  const dt = Math.min(0.05, (ts - lastScrubTs) / 1000);
  lastScrubTs = ts;

  scrollTarget = readScrollTarget();
  if (ts < pinProgressUntil) {
    // Keep intentional snap until window.scrollY catches up
    paintProgress(scrollSmooth);
  } else {
    const delta = scrollTarget - scrollSmooth;
    // Small wheel: rate-limit. Big jumps: snap so UI never lags chapters behind.
    let maxStep = MAX_UNITS_PER_SEC * dt;
    if (Math.abs(delta) > 1.25) maxStep = Math.abs(delta);
    else if (Math.abs(delta) > 0.55) maxStep = Math.max(maxStep, 2.8 * dt);
    if (Math.abs(delta) <= maxStep) scrollSmooth = scrollTarget;
    else scrollSmooth += Math.sign(delta) * maxStep;
    paintProgress(scrollSmooth);
  }

  if (Math.abs(scrollTarget - scrollSmooth) < 1e-4) {
    idleFrames += 1;
    if (idleFrames > 12) {
      scrubRaf = 0;
      lastScrubTs = 0;
      idleFrames = 0;
      return;
    }
  } else {
    idleFrames = 0;
  }
  scrubRaf = requestAnimationFrame(scrubTick);
}

function startScrubLoop() {
  idleFrames = 0;
  if (scrubRaf) return;
  lastScrubTs = 0;
  scrubRaf = requestAnimationFrame(scrubTick);
}

function stopScrubLoop() {
  if (scrubRaf) cancelAnimationFrame(scrubRaf);
  scrubRaf = 0;
  lastScrubTs = 0;
  idleFrames = 0;
}

function onScroll() {
  scrollTarget = readScrollTarget();
  startScrubLoop();
}

function scrubFromScroll() {
  scrollTarget = readScrollTarget();
  scrollSmooth = scrollTarget;
  paintProgress(scrollSmooth);
}

function scrollMax() {
  const track = document.getElementById('scroll-track');
  return Math.max(1, track.offsetHeight - window.innerHeight);
}

function snapProgress(unit, scrollTop, smooth) {
  const max = scrollMax();
  window.scrollTo({ top: scrollTop ?? 0, behavior: smooth ? 'smooth' : 'auto' });
  scrollTarget = unit;
  scrollSmooth = unit;
  pinProgressUntil = performance.now() + (smooth ? 900 : 120);
  paintProgress(scrollSmooth);
  startScrubLoop();
}

function jumpToScene(i) {
  const max = scrollMax();
  const units = totalUnits();
  // Land in hold zone of scene i (progress = 1 + i + small)
  const unit = clamp(1 + i + HOLD_UNTIL * 0.35, 0, units);
  snapProgress(unit, (unit / units) * max, true);
}

// Prev / Next buttons. Position 0 is the GO screen, 1..n are the chapters.
let navAim = 0;
let navAimUntil = 0;

function navPosition(progress) {
  return clamp(Math.round(progress - HOLD_UNTIL * 0.35), 0, scenes.length);
}

function syncRailNav(pos) {
  const prev = document.getElementById('rail-prev');
  const next = document.getElementById('rail-next');
  if (prev) prev.disabled = pos <= 0;
  if (next) next.disabled = pos >= scenes.length;
}

function stepChapter(dir) {
  const now = performance.now();
  // Quick repeat clicks count from where the last click is heading, not from mid-scroll.
  const from = now < navAimUntil ? navAim : navPosition(readScrollTarget());
  navAim = clamp(from + dir, 0, scenes.length);
  navAimUntil = now + 1500;
  if (navAim === 0) {
    snapProgress(0, 0, false);
    window.scrollTo(0, 0);
  } else {
    jumpToScene(navAim - 1);
  }
  syncRailNav(navAim);
}

function nudgeScroll(deltaUnits, smooth) {
  if (mode === 'journey') return;
  const max = scrollMax();
  const units = totalUnits();
  const cur = (window.scrollY / max) * units;
  const next = clamp(cur + deltaUnits, 0, units);
  window.scrollTo({ top: (next / units) * max, behavior: smooth ? 'smooth' : 'auto' });
  startScrubLoop();
}

function onKeyNav(e) {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
  // Leave browser shortcuts (Cmd/Ctrl/Alt) and Space on a focused control alone
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === ' ' || e.key === 'Spacebar') && e.target?.closest?.('button, a')) return;

  // Journey keys: scroll card · Left/Right change step · P pause
  if (mode === 'journey') {
    if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      togglePause();
      return;
    }
    // Don't let focused Prev/Pause/Next/Exit swallow Space / arrows
    if (e.target?.closest?.('.top-actions, .btn')) {
      e.target.blur?.();
    }
    // Smaller steps + smooth — avoid jumpy scroll
    const stepPx = Math.max(48, Math.round(window.innerHeight * 0.12));
    const pagePx = Math.max(96, Math.round(window.innerHeight * 0.32));
    switch (e.key) {
      case 'ArrowDown':
      case 'Down':
        e.preventDefault();
        scrollJourney(stepPx, true);
        break;
      case 'ArrowUp':
      case 'Up':
        e.preventDefault();
        scrollJourney(-stepPx, true);
        break;
      case ' ':
      case 'Spacebar':
        e.preventDefault();
        scrollJourney(e.shiftKey ? -stepPx : stepPx, true);
        break;
      case 'PageDown':
        e.preventDefault();
        scrollJourney(pagePx, true);
        break;
      case 'PageUp':
        e.preventDefault();
        scrollJourney(-pagePx, true);
        break;
      case 'Home':
        e.preventDefault();
        userScrolled();
        journeyScrollPort()?.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'End':
        e.preventDefault();
        {
          userScrolled();
          const el = journeyScrollPort();
          if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        }
        break;
      case 'ArrowRight':
      case 'Right':
      case ']':
        e.preventDefault();
        skip();
        break;
      case 'ArrowLeft':
      case 'Left':
      case '[':
        e.preventDefault();
        prevStep();
        break;
      default:
        break;
    }
    return;
  }

  const units = totalUnits();
  switch (e.key) {
    case 'ArrowDown':
    case 'Down':
    case 'PageDown':
      e.preventDefault();
      nudgeScroll(e.key === 'PageDown' ? 0.85 : KEY_STEP, true);
      break;
    case 'ArrowUp':
    case 'Up':
    case 'PageUp':
      e.preventDefault();
      nudgeScroll(e.key === 'PageUp' ? -0.85 : -KEY_STEP, true);
      break;
    case ' ':
    case 'Spacebar':
      e.preventDefault();
      nudgeScroll(e.shiftKey ? -KEY_STEP : KEY_STEP, true);
      break;
    case 'Home':
      e.preventDefault();
      snapProgress(0, 0, false);
      break;
    case 'End':
      e.preventDefault();
      snapProgress(totalUnits(), scrollMax(), false);
      break;
    case 'ArrowRight':
    case 'Right':
      e.preventDefault();
      // Jump toward next chapter hold
      {
        const pos = (window.scrollY / scrollMax()) * units;
        const nextChapter = Math.min(units, Math.floor(pos) + 1 + HOLD_UNTIL * 0.3);
        nudgeScroll(nextChapter - pos, true);
      }
      break;
    case 'ArrowLeft':
    case 'Left':
      e.preventDefault();
      {
        const pos = (window.scrollY / scrollMax()) * units;
        const prevChapter = Math.max(0, Math.ceil(pos) - 1 - (1 - HOLD_UNTIL * 0.3));
        nudgeScroll(prevChapter - pos, true);
      }
      break;
    default:
      break;
  }
}

function goToAutopilot() {
  document.body.dataset.frame = 'go';
  document.body.classList.remove('on-tour');
  snapProgress(0, 0, true);
  setTimeout(() => document.getElementById('story-input')?.focus(), 420);
}

/* ---------- Journey renderers ---------- */

/** Brain map for the Cortex step: a drawing only, every label is HTML below it so nothing clips on a phone. */
function cortexMap(agents) {
  const hub = { x: 190, y: 98 };
  // One group per agent, so playback can light its line and dot together.
  const spokes = agents.map((a) => {
    const bend = `${(hub.x + a.x) / 2} ${Math.min(hub.y, a.y) - 18}`;
    return `<g class="cx-ag" data-agent="${a.id}"><path class="cx-link ${a.state}" d="M${hub.x} ${hub.y} Q${bend} ${a.x} ${a.y}"/>`
      + `<circle class="cx-ring" cx="${a.x}" cy="${a.y}" r="12"/><circle class="cx-node ${a.state}" cx="${a.x}" cy="${a.y}" r="7"/></g>`;
  }).join('');
  return el('div', {
    className: 'cx-map',
    'aria-hidden': 'true',
    html: `<canvas class="cx-field"></canvas><svg viewBox="0 0 360 180" focusable="false">
      <path class="cx-brain" d="M42 98C38 58 82 22 142 20C172 4 228 8 252 26C300 28 336 58 332 96C338 120 318 134 300 134C304 160 266 172 238 156C224 166 204 160 196 148C160 170 108 162 104 138C70 140 44 124 42 98Z"/>
      <path class="cx-fold" d="M80 62q26 8 22 34M150 34q-6 26 22 34M226 32q18 20 2 42M290 62q-22 14-10 36M112 112q30-8 46 14M214 124q24-14 52 0"/>
      ${spokes}<circle class="cx-hub" cx="${hub.x}" cy="${hub.y}" r="10"/></svg>`,
  });
}

function hybridRow(r, cls = '') {
  const tone = r.v === 'PASS' ? 'pass' : r.v === 'FAIL' ? 'fail' : '';
  return el('li', { className: cls }, [
    el('span', { className: 'hy-case' }, [el('strong', { text: r.case }), el('small', { text: r.why })]),
    el('span', { className: 'row-end' }, [pill(r.route, 'cr'), pill(r.v, tone), pill(r.cost)]),
  ]);
}

/* ---------- View counter (free counter service, no cookies) ---------- */
const VIEWS_BASE = 1000; // the shown count starts at 1,000
const VIEWS_API = 'https://abacus.jasoncameron.dev';
const VIEWS_KEY = 'qa-genai-agent-demo/home-views';
/** Counts one view per browser tab session. A visit with ?v= or ?me=1 marks the browser as the owner's: never counted. */
function initViews() {
  const box = document.getElementById('views');
  if (!box) return;
  const store = (kind, key, val) => { try { const s = window[kind]; if (val === undefined) return s.getItem(key); s.setItem(key, val); } catch (e) { return null; } };
  // Owner's own links carry ?v= (or ?me=1): remember this browser and never count it.
  const qs = new URLSearchParams(location.search);
  if (qs.has('me') || qs.has('v')) store('localStorage', 'qa-demo-owner', '1');
  const skip = store('localStorage', 'qa-demo-owner') === '1' || store('sessionStorage', 'qa-demo-viewed') === '1';
  fetch(`${VIEWS_API}/${skip ? 'get' : 'hit'}/${VIEWS_KEY}`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((j) => {
      if (!skip) store('sessionStorage', 'qa-demo-viewed', '1');
      const n = VIEWS_BASE + (Number(j.value) || 0), out = document.getElementById('views-n');
      const fmt = (v) => v.toLocaleString('en-US');
      out.textContent = fmt(n);
      box.hidden = false;
      if (window.QAFX) window.QAFX.countTo(out, Math.max(VIEWS_BASE, n - 40), n, 1200, fmt);
    })
    .catch(() => {});
}

let stageField = null;
const LIVE_URL = 'live/';
function liveLink(text) {
  return el('a', { className: 'live-link in-stage', href: LIVE_URL, html: `<span class="live-new">3D</span><span>${text}</span><span aria-hidden="true">→</span>` });
}

function renderStage(j) {
  const wrap = el('div', { className: 'stage-inner' });
  if (stageField) { stageField.destroy(); stageField = null; }

  switch (j.ui) {
    case 'mcp':
      wrap.append(
        el('div', { className: 'pill-row' }, [
          pill('Claude MCP', 'cr'),
          pill(j.runId || '', 'pass'),
          j.whoami ? pill(j.whoami) : null,
        ]),
        el(
          'ul',
          { className: 'mcp-thread', id: 'mcp-thread' },
          (j.thread || []).map((line) =>
            el('li', { className: line.who === 'you' ? 'mcp-you' : 'mcp-agent' }, [
              el('span', { className: 'mcp-who', text: line.who === 'you' ? 'You' : 'Agent' }),
              el('span', { className: 'mcp-text', text: line.text }),
            ]),
          ),
        ),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    case 'ticket': {
      const t = j.ticket;
      wrap.append(
        el('div', { className: 'ticket-box' }, [
          el('div', { className: 'pill-row' }, [pill(t.key, 'cr'), t.type ? pill(t.type) : null]),
          el('h3', { text: t.summary }),
          el(
            'ul',
            {},
            t.ac.map((line) => el('li', { text: line })),
          ),
          t.meta
            ? el(
                'div',
                { className: 'meta-grid' },
                t.meta.map((m) =>
                  el('div', { className: 'meta-cell' }, [
                    el('span', { className: 'l', text: m.k }),
                    el('span', { className: 'v', text: m.v }),
                  ]),
                ),
              )
            : null,
        ]),
      );
      break;
    }
    case 'generate': {
      const list = el('ul', { className: 'checklist', id: 'gen-list' });
      (j.progress || []).forEach((row, i) => {
        list.append(
          el('li', { 'data-i': String(i) }, [
            el('span', { className: 'tick', text: '✓' }),
            el('span', { text: row.t }),
          ]),
        );
      });
      wrap.append(list);
      if (j.result) wrap.append(el('div', { className: 'result-banner', text: j.result, id: 'gen-result', hidden: true }));
      if (j.casesPreview?.length) {
        wrap.append(
          el(
            'div',
            { className: 'case-preview', id: 'gen-preview', hidden: true },
            j.casesPreview.map((c) =>
              el('div', { className: 'case-row' }, [
                el('span', { className: 'n', text: `#${c.n}` }),
                pill(c.p),
                c.badge ? pill(c.badge, 'cr') : null,
                el('span', { text: c.s }),
              ]),
            ),
          ),
        );
      }
      break;
    }
    case 'dedupe': {
      const afterPill = pill(`After ${j.after ?? '—'}`, 'pass');
      const row = el('div', { className: 'pill-row' }, [
        pill(`Before ${j.before ?? '—'}`, 'warn'),
        pill('→', ''),
        afterPill,
        pill('Merge mode', 'cr'),
      ]);
      if (Number.isFinite(j.before) && Number.isFinite(j.after)) {
        Object.assign(row.dataset, { fxDedupe: '1', fxBefore: j.before, fxAfter: j.after });
        afterPill.dataset.fxCount = '1';
      }
      wrap.append(
        row,
        (j.rejected || []).length
          ? el('div', { className: 'rejected-dedupe' }, [
              el('div', { className: 'kicker', text: 'Verifier kept both' }),
              el(
                'ul',
                { className: 'muted-list' },
                j.rejected.map((r) => el('li', { text: `${r.pair} — ${r.why}` })),
              ),
            ])
          : null,
        el(
          'ul',
          { className: 'advisory-list', id: 'dedupe-list' },
          (j.merges || []).map((m) =>
            el('li', {}, [
              el('div', { className: 'pill-row' }, [pill(m.from, 'warn'), pill('→', ''), pill(m.into, 'pass')]),
              el('p', { text: m.why }),
            ]),
          ),
        ),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    }
    case 'qc':
      wrap.append(
        el(
          'div',
          { className: 'meta-grid' },
          (j.rows || []).map((r) =>
            el('div', { className: `meta-cell tone-${r.tone || 'ok'}` }, [
              el('span', { className: 'l', text: r.l }),
              el('span', { className: 'v', text: r.v }),
            ]),
          ),
        ),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    case 'cr':
      wrap.append(
        el(
          'div',
          { className: 'mr-grid' },
          (j.mrs || []).map((mr) =>
            el('div', { className: 'mr-card' }, [
              el('header', {}, [
                el('span', { text: mr.label }),
                mr.target ? pill(mr.target) : null,
                mr.bugs?.length ? pill(mr.verdict || 'Needs decision', 'warn') : pill(mr.verdict || 'Clean', 'pass'),
              ]),
              ...(mr.bugs || []).length
                ? mr.bugs.map((b) =>
                    el('div', { className: 'bug-line' }, [
                      pill(b.sev, b.sev === 'HIGH' ? 'high' : 'warn'),
                      ' ',
                      b.rule ? pill(b.rule) : null,
                      ' ',
                      pill(`→ ${b.f}`, 'cr'),
                      el('div', { text: b.t, style: 'margin-top:0.25rem' }),
                    ]),
                  )
                : [el('div', { className: 'bug-line', text: 'No findings · locale checks OK' })],
            ]),
          ),
        ),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    case 'gate': {
      // The orb opens at the first review score and climbs once the fixed scores appear.
      const first = parseInt((j.extras || []).find((x) => /first review/i.test(x.k))?.v, 10);
      const climb = j.passed && Number.isFinite(first) && first < j.overall;
      const orb = el('div', { className: climb ? 'orb fx-held' : 'orb' }, [
        el('div', { className: 'big', text: String(climb ? first : j.overall) }),
        el('div', { className: 'sub', text: '/ 100' }),
        climb ? pill('Held · fix needed', 'warn') : pill(j.passed ? 'Pass · strong' : 'Below', j.passed ? 'pass' : 'warn'),
      ]);
      if (climb) Object.assign(orb.dataset, { fxFrom: first, fxTo: j.overall });
      wrap.append(
        el('div', { className: 'gate' }, [
          orb,
          el('div', {}, [
            ...(j.scores || []).map((p) =>
              el('div', { className: 'param' }, [
                el('span', { text: p.l }),
                el('span', { className: 'bar' }, [el('i', { style: `width:${p.s}%` })]),
                el('span', { text: String(p.s) }),
              ]),
            ),
            j.extras
              ? el(
                  'div',
                  { className: 'meta-grid tight' },
                  j.extras.map((x) =>
                    el('div', { className: 'meta-cell' }, [
                      el('span', { className: 'l', text: x.k }),
                      el('span', { className: 'v', text: x.v }),
                    ]),
                  ),
                )
              : null,
          ]),
        ]),
      );
      break;
    }
    case 'cua-advisory':
      wrap.append(
        el(
          'ul',
          { className: 'advisory-list', id: 'cua-list' },
          (j.advisories || []).map((a) =>
            el('li', {}, [
              el('div', { className: 'pill-row' }, [
                pill(a.kind, a.kind === 'merge' ? 'cr' : 'warn'),
                pill(a.action, a.action === 'Group' ? 'pass' : 'warn'),
              ]),
              el('strong', { text: a.case }),
              el('p', { text: a.why }),
            ]),
          ),
        ),
        j.summary ? el('div', { className: 'result-banner', text: j.summary }) : null,
      );
      break;
    case 'hybrid':
      wrap.append(
        el('div', { className: 'pill-row' }, [
          pill('Hybrid QA Agent', 'cr'),
          pill(j.env || ''),
          pill(`${j.selected} cases from written steps`),
          pill(j.cost || ''),
        ]),
        el('ul', { className: 'cua-steps hy-rows', id: 'cua-list' }, (j.rows || []).map((r) => hybridRow(r))),
        j.batch ? el('div', { className: 'result-banner', text: j.batch }) : null,
      );
      break;
    case 'cua-testset': {
      const set = j.set || {};
      wrap.append(
        el('div', { className: 'pill-row' }, [
          pill(set.key || 'Test Set', 'cr'),
          pill(set.env || ''),
          pill(`${set.selected}/${set.total} cases`),
          pill(set.cost || ''),
        ]),
        el(
          'ul',
          { className: 'cua-steps', id: 'cua-list' },
          (j.runs || []).map((r) =>
            el('li', { className: r.v === 'FAIL' ? 'fail-row' : '' }, [
              el('div', {}, [el('div', { text: r.case }), r.note ? el('div', { className: 'muted', text: r.note }) : null]),
              el('span', { className: 'row-end' }, [pill(r.v, r.v === 'FAIL' ? 'fail' : 'pass'), pill(r.cost || '')]),
            ]),
          ),
        ),
        j.batch ? el('div', { className: 'result-banner', text: j.batch }) : null,
      );
      break;
    }
    case 'cua-manual':
      wrap.append(
        el('div', { className: 'intent-box' }, [
          el('div', { className: 'kicker', text: 'Manual intent' }),
          el('p', { text: j.intent }),
        ]),
        el('div', { className: 'pill-row' }, [
          pill(`Verdict ${j.verdict}`, j.verdict === 'PASS' ? 'pass' : 'fail'),
          pill(j.cost || ''),
          ...(j.artifacts || []).map((a) => pill(a)),
        ]),
        el(
          'ol',
          { className: 'plan-list', id: 'cua-list' },
          (j.plan || []).map((line) => el('li', { text: line })),
        ),
      );
      break;
    case 'investigation': {
      const ch = j.charter || {};
      wrap.append(
        el('div', { className: 'intent-box' }, [
          el('div', { className: 'kicker', text: 'Investigation charter' }),
          el('p', { text: ch.objective || '' }),
          el('div', { className: 'pill-row', style: 'margin-top:0.45rem' }, [
            pill(`${ch.mandatory ?? 0} mandatory risks`, 'cr'),
            ch.approvedBy ? pill(`Approved · ${ch.approvedBy}`, 'pass') : null,
            pill(j.verdict || '', 'warn'),
            pill(j.cost || ''),
          ]),
          ch.invariants?.length
            ? el('p', { className: 'muted', text: `Invariants: ${ch.invariants.join(' · ')}` })
            : null,
        ]),
        el(
          'div',
          { className: 'pill-row' },
          (j.reportTabs || []).map((t) => pill(t, 'cr')),
        ),
        el(
          'ul',
          { className: 'cua-steps', id: 'investig-list' },
          (j.risks || []).map((r) =>
            el('li', { className: r.v === 'defect' ? 'fail-row' : '' }, [
              el('div', {}, [
                el('div', {}, [pill(r.id, 'cr'), ' ', r.risk]),
                el('div', { className: 'muted', text: r.note }),
              ]),
              pill(r.v, r.v === 'defect' ? 'fail' : r.v === 'inconclusive' ? 'warn' : 'pass'),
            ]),
          ),
        ),
      );
      break;
    }
    case 'bva':
      wrap.append(
        el('div', { className: 'pill-row' }, [
          pill('BVA script', 'cr'),
          pill(j.product || ''),
          pill(j.cost || '$0'),
          pill(j.elapsed || ''),
        ]),
        el(
          'ul',
          { className: 'cua-steps', id: 'cua-list' },
          (j.runs || []).map((r) =>
            el('li', { className: r.v === 'FAIL' ? 'fail-row' : '' }, [
              el('div', {}, [
                el('div', { text: r.case }),
                r.note ? el('div', { className: 'muted', text: r.note }) : null,
              ]),
              pill(r.v, r.v === 'FAIL' ? 'fail' : 'pass'),
            ]),
          ),
        ),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    case 'cortex': {
      const card = (c, agent, extra) => el('div', { 'data-agent': agent }, [
        el('h4', { text: c.title }),
        extra,
        ...c.lines.map((line) => el('p', { text: line })),
      ]);
      const tone = { P: 'pass', F: 'fail', R: 'run', E: 'other' };
      wrap.append(
        cortexMap(j.agents),
        el('ul', { className: 'cx-agents' }, j.agents.map((a) => el('li', { className: a.state, 'data-agent': a.id }, [
          el('strong', { text: a.id }),
          el('small', { text: `${a.lobe} · ${a.role}` }),
          el('span', { text: a.state === 'intro' ? a.note : `${a.state} · ${a.note}` }),
        ]))),
      );
      if (!j.tasks) break; // the opening slide only introduces the agents
      wrap.append(
        el('ul', { className: 'cx-tasks' }, j.tasks.map((t) => el('li', { className: t.state, 'data-agent': t.agent }, [
          el('strong', { text: t.agent }), el('span', { text: t.task }), el('em', { text: t.state }),
        ]))),
        el('div', { className: 'cx-cards' }, [
          card(j.kb, 'knowledge', null),
          card(j.runs, 'cua', el('div', { className: 'cx-strip', 'aria-hidden': 'true' },
            [...j.runs.strip].map((k) => el('i', { className: tone[k] })))),
        ]),
        el('div', { className: 'note live-note' }, [liveLink('Fly into this brain in 3D')]),
      );
      break;
    }
    case 'evidence':
      wrap.append(
        el(
          'ul',
          { className: 'evidence-list' },
          (j.items || []).map((it) => el('li', {}, [el('strong', { text: it.k }), el('span', { text: it.v })])),
        ),
      );
      break;
    case 'bug': {
      const b = j.bug;
      wrap.append(
        el('div', { className: 'bug-card' }, [
          el('div', {}, [pill(b.status, 'warn'), ' ', pill(b.sev, 'high')]),
          el('h3', { text: b.summary }),
          el('p', { text: b.covers }),
          b.repro
            ? el(
                'ol',
                { className: 'plan-list' },
                b.repro.map((line) => el('li', { text: line })),
              )
            : null,
          el(
            'div',
            { className: 'bug-actions' },
            (b.actions || []).map((a, i) => el('span', { className: i === 0 ? 'primary' : '', text: a })),
          ),
        ]),
      );
      break;
    }
    case 'learning':
      wrap.append(
        el('div', { className: 'pill-row' }, [
          j.model ? pill(j.model, 'cr') : null,
          j.analyseCost ? pill(j.analyseCost) : null,
          pill('Generate · CR · CUA', 'pass'),
        ]),
        el(
          'div',
          { className: 'meta-grid' },
          (j.stats || []).map((s) =>
            el('div', { className: 'meta-cell' }, [
              el('span', { className: 'l', text: s.l }),
              el('span', { className: 'v', text: s.v }),
            ]),
          ),
        ),
        el('div', { className: 'learn-box' }, [
          el('div', { className: 'kicker', text: 'Validated rules riding prompts' }),
          el(
            'ul',
            { className: 'learn-rules' },
            (j.rules || []).map((r) => el('li', { text: r })),
          ),
        ]),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    case 'opcost':
      wrap.append(
        el('div', { className: 'opcost-hero' }, [
          el('div', { className: 'kicker', text: 'This loop · AI spend' }),
          el('div', { className: 'opcost-total', text: j.total || '—' }),
        ]),
        el(
          'ul',
          { className: 'opcost-list' },
          (j.parts || []).map((p) =>
            el('li', {}, [
              el('div', {}, [
                el('strong', { text: p.l }),
                p.calls ? el('div', { className: 'muted', text: p.calls }) : null,
              ]),
              el('span', { className: 'opcost-v', text: p.v }),
            ]),
          ),
        ),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    case 'pagespeed': {
      const ai = j.ai;
      const verdictKind = ai?.verdict === 'GOOD' ? 'pass' : ai?.verdict === 'BAD' ? 'fail' : 'warn';
      wrap.append(
        el('div', { className: 'pill-row' }, [
          pill(j.device || 'PSI', 'cr'),
          el('span', { className: 'ticket-key', text: j.url }),
        ]),
        el(
          'div',
          { className: 'metric-grid' },
          (j.metrics || []).map((m) =>
            el('div', { className: `metric tone-${m.tone || 'ok'}` }, [
              el('strong', { text: m.raw || String(m.s) }),
              el('span', { text: m.l }),
            ]),
          ),
        ),
        ai
          ? el('div', { className: `ai-verdict ${verdictKind}` }, [
              el('div', { className: 'pill-row' }, [pill(`AI verdict · ${ai.verdict}`, verdictKind)]),
              el('h3', { text: ai.headline }),
              el(
                'ul',
                { className: 'ai-bullets' },
                (ai.bullets || []).map((b) => el('li', { text: b })),
              ),
            ])
          : null,
        j.compare ? el('div', { className: 'result-banner', text: j.compare }) : null,
      );
      break;
    }
    case 'jira-panel': {
      const p = j.panel || {};
      const tone = { PASS: 'pass', FAIL: 'fail', 'TO DO': 'warn' };
      wrap.append(
        el('div', { className: 'pill-row' }, [
          pill('Jira panel', 'cr'),
          pill(p.issue || ''),
          p.mode ? pill(p.mode, 'pass') : null,
        ]),
        el('div', { className: 'jp-panel' }, [
          el('div', { className: 'jp-head' }, [
            el('div', {}, [
              el('div', { className: 'kicker', text: p.title || 'QA tests' }),
              el('strong', { text: p.summary || '' }),
            ]),
            pill(p.verdict || '', p.verdict === 'Ready' ? 'pass' : p.verdict === 'Not ready' ? 'fail' : 'warn'),
          ]),
          el('div', { className: 'jp-envs', role: 'list' }, [
            ...(p.envs || []).map((e) =>
              el('span', { className: `jp-env ${e.state || ''}`, role: 'listitem' }, [
                el('b', { text: e.n }),
                el('small', { text: e.note || '' }),
              ]),
            ),
            p.more ? el('span', { className: 'jp-env more', role: 'listitem', text: p.more }) : null,
          ]),
          el(
            'ul',
            { className: 'jp-cases' },
            (p.cases || []).map((c) =>
              el('li', { className: c.r === 'FAIL' ? 'fail-row' : '' }, [
                el('i', { className: `jp-dot ${c.r === 'TO DO' ? 'empty' : tone[c.r] || ''}`, 'aria-hidden': 'true' }),
                el('div', {}, [
                  el('div', {}, [el('span', { className: 'jp-id', text: c.id }), ' ', c.t]),
                  c.note ? el('div', { className: 'muted', text: c.note }) : null,
                ]),
                el('span', { className: 'row-end' }, [
                  ...(c.has || []).map((h) => el('span', { className: 'jp-has', title: h, text: h })),
                  pill(c.r, tone[c.r] || ''),
                ]),
              ]),
            ),
          ),
        ]),
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    }
    case 'rules': {
      const r = j.rule || {};
      const state = { picked: 'cr', running: 'warn', done: 'pass', stopped: 'fail', waiting: '' };
      wrap.append(
        el('div', { className: 'pill-row' }, [
          pill('Jira rule', 'cr'),
          pill(r.name || ''),
          r.mode ? pill(r.mode, 'warn') : null,
        ]),
        el(
          'div',
          { className: 'meta-grid' },
          (r.settings || []).map((m) =>
            el('div', { className: `meta-cell${m.tone ? ` tone-${m.tone}` : ''}` }, [
              el('span', { className: 'l', text: m.k }),
              el('span', { className: 'v', text: m.v }),
            ]),
          ),
        ),
        el('div', { className: 'kicker rule-kicker', text: j.feedTitle || 'Live activity' }),
        el(
          'ul',
          { className: 'cua-steps rule-feed' },
          (j.feed || []).map((f) =>
            el('li', { className: f.state === 'stopped' ? 'fail-row' : '' }, [
              el('div', {}, [
                el('div', {}, [el('span', { className: 'jp-id', text: f.at }), ' ', el('strong', { text: f.key }), ' ', f.text]),
                f.note ? el('div', { className: 'muted', text: f.note }) : null,
              ]),
              pill(f.state, state[f.state] || ''),
            ]),
          ),
        ),
        j.gate
          ? el('div', { className: 'gate-codes' }, [
              el('div', { className: 'kicker', text: j.gate.title }),
              el(
                'div',
                { className: 'gate-row' },
                (j.gate.codes || []).map((g) =>
                  el('span', { className: `gate-code tone-${g.tone || ''}` }, [el('b', { text: g.code }), el('small', { text: g.l })]),
                ),
              ),
            ])
          : null,
        j.note ? el('div', { className: 'result-banner', text: j.note }) : null,
      );
      break;
    }
    case 'done':
      wrap.append(
        el(
          'div',
          { className: 'summary-grid' },
          (j.summary || []).map((s) =>
            el('div', {}, [el('div', { className: 'l', text: s.l }), el('div', { className: 'v', text: s.v })]),
          ),
        ),
        el('div', { className: 'done-cta' }, [
          el('button', { type: 'button', className: 'btn btn-primary', text: 'Run again', onclick: () => restart() }),
          el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            text: 'Product tour ↓',
            onclick: () => {
              exitJourney();
              setTimeout(() => jumpToScene(0), 120);
            },
          }),
          el('button', { type: 'button', className: 'btn btn-ghost', text: 'Back to GO', onclick: () => exitJourney() }),
        ]),
        el('div', { className: 'note live-note' }, [liveLink('Watch the whole loop in 3D'),
          el('a', { className: 'case-link', href: 'case-study/', text: 'Read the case study →' })]),
      );
      break;
    default:
      break;
  }

  document.getElementById('j-stage').replaceChildren(wrap);
  const field = wrap.querySelector('.cx-field');
  if (field && window.QAFX) {
    const stage = document.getElementById('j-stage');
    stageField = new window.QAFX.BrainField(field, {
      agents: j.agents,
      count: PHONE_QUERY.matches ? 420 : 650,
      // light the agents the autopilot has reached
      getLit: () => [...stage.querySelectorAll('.cx-ag.lit')].map((n) => n.dataset.agent),
    });
  }
}

/** The viewer is scrolling the autopilot card: stop everything until they have finished. */
function userScrolled() {
  if (mode !== 'journey' || step < 0) return;
  const card = journeyScrollPort();
  if (card.scrollHeight <= card.clientHeight + 2) return; // nothing to scroll: carry on
  if (paused) {
    userMoved = true;
    return;
  }
  if (!holding) {
    holding = true;
    apElapsedBeforePause += performance.now() - apStepStarted;
    clearStepTimer();
    holdTasks();
    stopApTick();
    // Stops a smooth auto-scroll that is still gliding
    const port = journeyScrollPort();
    if (port) port.scrollTo({ top: port.scrollTop, behavior: 'auto' });
    if (!isLastStep(step)) document.getElementById('ap-state').textContent = 'Scrolling';
  }
  armIdle();
}

function armIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!holding) return;
    if (touching || scrollbarHeld) {
      armIdle();
      return;
    }
    endHold();
    document.getElementById('ap-state').textContent = isLastStep(step) ? 'Complete' : 'Auto-running';
    resumeFromView();
  }, USER_IDLE_MS);
}

function endHold() {
  clearTimeout(idleTimer);
  idleTimer = 0;
  holding = false;
}

/** Light whatever has come into view, so it can be read while scrolling. Returns the rest. */
function lightVisible() {
  const port = journeyScrollPort();
  const viewBottom = port.getBoundingClientRect().bottom;
  return stageBlocks().filter((node) => {
    if (node.closest('[hidden]') || node.getBoundingClientRect().bottom > viewBottom + 4) return true;
    if (!node.classList.contains('on')) {
      owedMs += readMs(blockWords(node));
      showBlock(node);
    }
    return false;
  });
}

/** Carry on at reading pace from wherever the viewer left the card. Never jumps back. */
function resumeFromView() {
  const port = journeyScrollPort();
  if (!port || step < 0) return;
  clearTimers();
  stopApTick();
  const below = lightVisible();
  const left = playBlocks(below, clamp(owedMs, RESUME_MIN_MS, RESUME_MAX_MS));
  owedMs = 0;
  const autoNext = data.journey[step].duration > 0 && !isLastStep(step);
  apStepDur = autoNext ? apElapsedBeforePause + left : 0;
  apStepStarted = performance.now();
  if (autoNext) {
    runApTick();
    timer = setTimeout(() => {
      if (!paused) showStep(step + 1);
    }, left);
  }
}

/** Dragging the scrollbar counts as scrolling too. */
function onCardPointerDown(e) {
  const card = e.currentTarget;
  if (e.pointerType !== 'mouse' || e.target !== card) return;
  if (e.clientX - card.getBoundingClientRect().left < card.clientWidth) return;
  scrollbarHeld = true;
  userScrolled();
}

/** Scroll journey card so node sits in view (smooth, port-local). */
function revealInStage(node) {
  const port = document.getElementById('journey');
  if (!node || !port || paused) return;
  if (touching || holding) return; // the viewer is scrolling
  const pRect = port.getBoundingClientRect();
  const nRect = node.getBoundingClientRect();
  const below = nRect.bottom - pRect.bottom + SCROLL_PAD;
  if (below <= 0) return; // already in view: do not move
  // Only move down, and never push the top of the new block out of sight.
  const delta = Math.min(below, nRect.top - pRect.top - 16);
  if (delta > 0) port.scrollBy({ top: delta, behavior: 'smooth' });
}

function wordCount(text) {
  return String(text || '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function readMs(words) {
  return clamp(BLOCK_BASE_MS + words * MS_PER_WORD, BLOCK_MIN_MS, BLOCK_MAX_MS);
}

/** Readable blocks of the current step, top to bottom (outermost match only). */
function stageBlocks() {
  const stage = document.getElementById('j-stage');
  if (!stage) return [];
  const all = [...stage.querySelectorAll(STAGE_BLOCKS)];
  return all.filter((n) => !all.some((other) => other !== n && other.contains(n)));
}

/** textContent glues neighbouring elements together, so count each text node on its own. */
function blockWords(node) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let words = 0;
  while (walker.nextNode()) words += wordCount(walker.currentNode.nodeValue);
  return words;
}

function showBlock(node) {
  node.classList.add('on', 'ap-seen');
  if (node.dataset.agent) pointBrain(node);
  if (window.QAFX) window.QAFX.onBlock(node);
  const hiddenBox = node.closest('[hidden]');
  if (hiddenBox) hiddenBox.hidden = false;
}

/** Cortex step: light the agent this box is about, and ring it as the current one. */
function pointBrain(node) {
  const stage = document.getElementById('j-stage');
  if (!stage) return;
  stage.querySelectorAll('.cx-now').forEach((n) => n.classList.remove('cx-now'));
  node.classList.add('cx-now');
  const spoke = stage.querySelector(`.cx-ag[data-agent="${node.dataset.agent}"]`);
  if (spoke) spoke.classList.add('lit', 'cx-now');
}

/** Light up one block at a time and wait long enough to read it. Returns the step length in ms. */
function playStage(j) {
  const blocks = stageBlocks();
  let at = clamp(wordCount(`${j.title} ${j.voice}`) * MS_PER_WORD, INTRO_MIN_MS, INTRO_MAX_MS);
  return playBlocks(blocks, at);
}

/** Queue blocks from `start` ms. Returns when the step is over, in ms from now. */
function playBlocks(blocks, start) {
  let at = start;
  blocks.forEach((node) => {
    const ms = readMs(blockWords(node));
    later(() => {
      showBlock(node);
      revealInStage(node);
    }, at);
    // A block taller than the card: show its lower part halfway through its reading time.
    later(() => revealInStage(node), at + ms / 2);
    at += ms;
  });
  return Math.round(at + END_HOLD_MS);
}

function stopApTick() {
  if (apTickRaf) cancelAnimationFrame(apTickRaf);
  apTickRaf = 0;
}

function paintApHeader(i, journeyLen, phase, running) {
  const state = document.getElementById('ap-state');
  const stepEl = document.getElementById('ap-step');
  const phaseEl = document.getElementById('top-phase');
  const overall = document.getElementById('ap-fill-overall');
  const track = document.getElementById('ap-track');
  if (state) state.textContent = running ? 'Auto-running' : 'Paused';
  if (stepEl) stepEl.textContent = `${i + 1} / ${journeyLen}`;
  if (phaseEl) phaseEl.textContent = phase || 'Autopilot';
  const pct = Math.round(((i + 1) / journeyLen) * 100);
  if (overall) overall.style.width = `${pct}%`;
  if (track) track.setAttribute('aria-valuenow', String(pct));
}

function isLastStep(i) {
  return !!data && i === data.journey.length - 1;
}

function runApTick() {
  stopApTick();
  const fill = document.getElementById('ap-fill-step');
  if (!fill || apStepDur <= 0) return;
  const tick = (now) => {
    if (paused) {
      apTickRaf = requestAnimationFrame(tick);
      return;
    }
    const elapsed = apElapsedBeforePause + (now - apStepStarted);
    const t = clamp(elapsed / apStepDur, 0, 1);
    fill.style.width = `${Math.round(t * 100)}%`;
    if (t < 1) apTickRaf = requestAnimationFrame(tick);
    else apTickRaf = 0;
  };
  apTickRaf = requestAnimationFrame(tick);
}

function startApTick(duration) {
  stopApTick();
  const fill = document.getElementById('ap-fill-step');
  if (fill) fill.style.width = '0%';
  apStepDur = Math.max(0, duration || 0);
  apElapsedBeforePause = 0;
  apStepStarted = performance.now();
  if (apStepDur > 0) runApTick();
  else if (fill) fill.style.width = '100%';
}

function showStep(i, opts = {}) {
  const stayPaused = !!opts.keepPaused && paused;
  clearTimers();
  stopApTick();
  const journey = data.journey;
  if (i < 0 || i >= journey.length) return;
  step = i;
  replayOnResume = false;
  endHold();
  userMoved = false;
  owedMs = 0;
  if (!stayPaused) setPaused(false);

  const j = journey[i];
  document.getElementById('j-phase').textContent = j.phase;
  document.getElementById('j-title').textContent = j.title;
  document.getElementById('j-voice').textContent = j.voice;
  document.getElementById('j-progress').style.width = `${Math.round(((i + 1) / journey.length) * 100)}%`;
  document.getElementById('rail').style.transform = `scaleY(${(i + 1) / journey.length})`;
  paintApHeader(i, journey.length, j.phase, !stayPaused && !paused);
  const done = isLastStep(i);
  if (done) {
    setPaused(false);
    document.getElementById('ap-state').textContent = 'Complete';
  }
  document.getElementById('btn-pause').hidden = done;
  document.getElementById('btn-prev').disabled = i === 0;
  document.getElementById('btn-next').disabled = done;

  const panel = document.getElementById('journey');
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');

  renderStage(j);
  panel.scrollTop = 0;
  if (
    j.ui === 'investigation' ||
    j.ui === 'bug' ||
    (j.ui === 'jira-panel' && j.panel?.verdict === 'Not ready') ||
    (j.ui === 'bva' && (j.runs || []).some((r) => r.v === 'FAIL')) ||
    (j.ui === 'pagespeed' && j.ai?.verdict === 'BAD')
  ) {
    setAurora('fail');
  } else if (j.ui === 'done' || j.ui === 'learning' || (j.ui === 'pagespeed' && j.ai?.verdict === 'GOOD')) {
    setAurora('done');
  } else setAurora('running');

  if (stayPaused) {
    // Stay paused after Left/Right: show the whole screen, replay at reading pace on Resume.
    const fill = document.getElementById('ap-fill-step');
    if (fill) fill.style.width = '0%';
    apStepDur = 0;
    apElapsedBeforePause = 0;
    stageBlocks().forEach(showBlock);
    // Everything is shown at once here, so no box is the "current" one.
    document.querySelectorAll('#j-stage .cx-now').forEach((n) => n.classList.remove('cx-now'));
    replayOnResume = true;
    focusJourneyCard();
    return;
  }

  const total = playStage(j);
  const autoNext = j.duration > 0; // the last step stays on screen
  startApTick(autoNext ? total : 0);
  if (autoNext) {
    timer = setTimeout(() => {
      if (!paused) showStep(i + 1);
    }, total);
  }
  if (document.visibilityState === 'hidden') onVisibility();
}

function setBodyMode(next) {
  // Never wipe className — that dropped `ready` and blanked the page (opacity:0).
  document.body.classList.remove('mode-home', 'mode-journey', 'launching', 'on-tour');
  document.body.classList.add(next, 'ready');
}

function startJourney(startAt = 0) {
  if (mode === 'journey') return;
  if (typeof startAt !== 'number') startAt = 0; // click events pass an Event
  burstFx();
  document.getElementById('go-btn').classList.add('launching');
  document.body.classList.add('launching');
  window.scrollTo(0, 0);

  setTimeout(() => {
    mode = 'journey';
    stopScrubLoop();
    hideChapterRail();
    setBodyMode('mode-journey');
    layoutSnaps();
    document.body.dataset.frame = 'journey';
    document.documentElement.classList.add('lock-scroll');
    document.getElementById('pin-wrap').hidden = true;
    const fj = document.getElementById('frame-journey');
    fj.hidden = false;
    document.getElementById('ap-progress').hidden = false;
    document.getElementById('top-actions').hidden = false;
    fj.classList.add('enter');
    setAurora('running');
    showStep(clamp(startAt, 0, data.journey.length - 1));
  }, 420);
}

function exitJourney() {
  clearTimers();
  stopApTick();
  step = -1;
  mode = 'home';
  autoPaused = false;
  touching = false;
  scrollbarHeld = false;
  endHold();
  userMoved = false;
  replayOnResume = false; // no step left to replay: unpausing must not try to
  setPaused(false);
  document.documentElement.classList.remove('lock-scroll');
  setBodyMode('mode-home');
  document.body.dataset.frame = 'go';
  const fj = document.getElementById('frame-journey');
  fj.hidden = true;
  fj.classList.remove('enter');
  document.getElementById('pin-wrap').hidden = false;
  document.getElementById('ap-progress').hidden = true;
  document.getElementById('top-actions').hidden = true;
  document.getElementById('go-btn').classList.remove('launching');
  setAurora('');
  lastMeta = -1;
  layoutSnaps();
  snapProgress(0, 0, false);
}

function restart() {
  clearTimers();
  setAurora('running');
  showStep(0);
}

function journeyScrollPort() {
  return document.getElementById('journey');
}

function focusJourneyCard() {
  const card = document.getElementById('journey');
  if (!card) return;
  try {
    card.focus({ preventScroll: true });
  } catch {
    card.focus();
  }
}

function setPaused(next) {
  const was = paused;
  paused = !!next;
  document.body.classList.toggle('is-paused', paused);
  const btn = document.getElementById('btn-pause');
  if (btn) {
    btn.textContent = paused ? 'Resume' : 'Pause';
    btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
  }
  const state = document.getElementById('ap-state');
  if (state) state.textContent = paused ? 'Paused' : 'Auto-running';
  if (paused && !was) {
    if (holding) {
      // Pause pressed during a manual scroll: the clock is already stopped
      endHold();
      userMoved = true;
    } else {
      apElapsedBeforePause += performance.now() - apStepStarted;
      clearStepTimer();
      holdTasks();
    }
    focusJourneyCard();
  } else if (!paused && was) {
    if (userMoved && step >= 0) {
      userMoved = false;
      replayOnResume = false;
      resumeFromView();
      return;
    }
    apStepStarted = performance.now();
    if (apStepDur > 0 && apElapsedBeforePause < apStepDur) runApTick();
    resumeTasks();
    if (replayOnResume) {
      replayOnResume = false;
      const port = document.getElementById('journey');
      if (port) port.scrollTop = 0;
      startApTick(playStage(data.journey[step]));
    }
  }
}

function scrollJourney(dy, smooth = true) {
  const el = journeyScrollPort();
  if (!el) return;
  userScrolled();
  el.scrollBy({ top: dy, behavior: smooth ? 'smooth' : 'auto' });
}

/** Wheel over overlay or card → scroll journey (works playing + paused). */
function onJourneyWheel(e) {
  if (mode !== 'journey') return;
  const el = journeyScrollPort();
  if (!el) return;
  if (el.scrollHeight <= el.clientHeight + 2) return;
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
  e.preventDefault();
  if (!e.deltaY) return;
  userScrolled();
  el.scrollTop += e.deltaY;
}

function togglePause() {
  if (step < 0 || isLastStep(step)) return;
  autoPaused = false;
  setPaused(!paused);
  if (paused) {
    clearStepTimer();
  } else if (!timer && data.journey[step].duration > 0 && step < data.journey.length - 1) {
    const left = Math.max(350, apStepDur - apElapsedBeforePause);
    timer = setTimeout(() => {
      if (!paused) showStep(step + 1);
    }, left);
  }
}

function skip() {
  if (step < 0 || step >= data.journey.length - 1) return;
  showStep(step + 1, { keepPaused: paused });
}

function prevStep() {
  if (step <= 0) return;
  showStep(step - 1, { keepPaused: paused });
}

/** Hidden tab: stop autoplay. Back again: resume, but never undo the viewer's own Pause. */
function onVisibility() {
  if (mode !== 'journey') return;
  if (document.visibilityState === 'hidden') {
    if (!paused && step >= 0 && !isLastStep(step)) {
      togglePause();
      autoPaused = true;
    }
  } else if (autoPaused && paused) {
    togglePause();
  }
}

/* ---------- Phone gestures and control placement ---------- */

function insideSideScroller(node, stop) {
  for (let n = node; n && n !== stop; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}

/** Up/down scrolls the card natively; a clear left/right swipe changes step. */
function bindSwipe(card) {
  let g = null; // { x, y, lastX, lastY, axis: '' | 'side' | 'scroll' }
  const opts = { passive: true };
  const track = (t) => {
    g.lastX = t.clientX;
    g.lastY = t.clientY;
    const dx = Math.abs(t.clientX - g.x);
    const dy = Math.abs(t.clientY - g.y);
    // Decide once, early: a thumb often arcs, so what happens later must not change it.
    if (!g.axis && Math.max(dx, dy) >= SWIPE_LOCK) g.axis = dx >= dy ? 'side' : 'scroll';
  };
  const finish = () => {
    const done = g;
    g = null;
    if (!done) return;
    const dx = done.lastX - done.x;
    const dy = done.lastY - done.y;
    // Up to about 45 degrees of slant still counts as left or right.
    if (done.axis !== 'side' || Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < 0) skip();
    else prevStep();
  };
  card.addEventListener('touchstart', (e) => {
    touching = true;
    const t = e.touches[0];
    const usable = e.touches.length === 1
      && t.clientX > SWIPE_EDGE && t.clientX < window.innerWidth - SWIPE_EDGE
      && !insideSideScroller(e.target, card);
    g = usable ? { x: t.clientX, y: t.clientY, lastX: t.clientX, lastY: t.clientY, axis: '' } : null;
  }, opts);
  card.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) g = null;
    if (g) track(e.touches[0]);
    // A tap or a left/right swipe is not scrolling
    if (!g || g.axis === 'scroll') userScrolled();
  }, opts);
  card.addEventListener('touchend', (e) => {
    touching = e.touches.length > 0;
    if (holding) armIdle(); // the wait starts when the finger lifts
    if (g) track(e.changedTouches[0]);
    finish();
  }, opts);
  // Some in-app browsers cancel the touch once they start scrolling the card.
  card.addEventListener('touchcancel', () => {
    touching = false;
    if (!g || g.axis !== 'side') userScrolled();
    finish();
  }, opts);
}

/** One set of buttons: top bar on desktop, bottom of the screen on phones. */
function placeControls() {
  const phone = PHONE_QUERY.matches;
  const apNav = document.getElementById('ap-nav');
  if (phone) document.getElementById('ap-dock').append(apNav);
  else document.getElementById('top-actions').prepend(apNav);
  const prev = document.getElementById('rail-prev');
  const next = document.getElementById('rail-next');
  const rail = document.getElementById('chapter-rail');
  if (phone) {
    rail.prepend(prev);
    rail.append(next);
  } else {
    document.getElementById('tour-nav-top').append(prev, next);
  }
  document.body.classList.toggle('has-top-nav', !phone);
}

/** Phone tour: one flick moves one chapter, using the browser's own scroll snapping. */
function layoutSnaps() {
  const wrap = document.getElementById('pin-wrap');
  wrap.querySelectorAll('.snap-pt').forEach((n) => n.remove());
  const on = PHONE_QUERY.matches && mode !== 'journey';
  document.documentElement.classList.toggle('snap-tour', on);
  if (!on) return;
  const units = totalUnits();
  const max = scrollMax();
  const stops = [0, ...scenes.map((_, i) => (clamp(1 + i + HOLD_UNTIL * 0.35, 0, units) / units) * max)];
  stops.forEach((y) => {
    wrap.append(el('div', { className: 'snap-pt', 'aria-hidden': 'true', style: `top:${Math.round(y)}px` }));
  });
}

/* ---------- Boot ---------- */

async function main() {
  const res = await fetch(`data/demo.json?v=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`demo.json ${res.status}`);
  data = await res.json();
  scenes = data.scenes || [];
  document.title = data.product.name;
  document.getElementById('foot-note').textContent = data.product.disclaimer;
  const author = data.product.author || 'Farukh Shiekh';
  const authorUrl = data.product.authorUrl || 'https://www.linkedin.com/in/farukh-shiekh-genaiqa';
  document.querySelectorAll('.js-author').forEach((n) => {
    n.textContent = author;
    if (n.tagName === 'A') {
      n.href = authorUrl;
      n.target = '_blank';
      n.rel = 'noopener noreferrer';
    }
  });

  const L = data.landing;
  document.getElementById('landing-greet').textContent = L.greeting;
  document.getElementById('landing-prompt').textContent = L.prompt;
  document.getElementById('landing-hint').textContent = L.hint;
  document.getElementById('go-label').textContent = L.cta;
  document.getElementById('story-input').value = L.placeholder;
  initViews();
  const lb = document.getElementById('landing-brain');
  const intro = data.journey.find((s) => s.id === 'cortex-intro');
  if (lb && intro && window.QAFX) {
    new window.QAFX.BrainField(lb, { agents: intro.agents, mode: 'bg', alpha: 1, count: PHONE_QUERY.matches ? 1000 : 2200 });
  }

  document.getElementById('stage-frame').replaceChildren(...scenes.map(buildScene));
  sceneNodes = [...document.querySelectorAll('#stage-frame > .scene')];
  document.getElementById('scene-dots').replaceChildren(
    ...scenes.map((s, i) =>
      el('button', {
        type: 'button',
        title: s.kicker || s.title,
        'aria-label': s.kicker || s.title,
        onclick: () => jumpToScene(i),
      }),
    ),
  );

  layoutTrack();
  sceneNodes.forEach((node) => {
    node.classList.remove('active');
    paintScene(node, 0, 1);
  });

  document.getElementById('go-btn').addEventListener('click', startJourney);
  document.getElementById('story-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') startJourney();
  });
  document.getElementById('btn-pause').addEventListener('click', () => {
    togglePause();
  });
  document.getElementById('btn-prev').addEventListener('click', prevStep);
  document.getElementById('btn-next').addEventListener('click', skip);
  document.getElementById('btn-exit').addEventListener('click', exitJourney);
  document.getElementById('btn-to-go').addEventListener('click', goToAutopilot);
  document.getElementById('frame-journey').addEventListener('wheel', onJourneyWheel, { passive: false });
  document.getElementById('brand-home').addEventListener('click', (e) => {
    if (mode === 'journey') {
      e.preventDefault();
      exitJourney();
    }
  });

  document.getElementById('rail-prev').addEventListener('click', () => stepChapter(-1));
  document.getElementById('rail-next').addEventListener('click', () => stepChapter(1));

  window.addEventListener('scroll', onScroll, { passive: true });
  // Capture so Pause-button focus can't eat Arrow/Space before we handle them
  window.addEventListener('keydown', onKeyNav, true);
  window.addEventListener('resize', () => {
    layoutTrack();
    layoutSnaps();
    scrubFromScroll();
  });
  document.addEventListener('visibilitychange', onVisibility);
  // The phone header wraps to one or two rows; the autopilot slide starts right under it.
  const topbar = document.querySelector('.topbar');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--top-h', `${topbar.offsetHeight}px`);
  }).observe(topbar);
  const card = document.getElementById('journey');
  bindSwipe(card);
  // A flick keeps scrolling after the finger lifts: wait until the card stands still
  card.addEventListener('scroll', () => {
    if (holding) armIdle();
    if (holding || (paused && userMoved)) lightVisible();
  }, { passive: true });
  card.addEventListener('pointerdown', onCardPointerDown);
  window.addEventListener('pointerup', () => {
    if (scrollbarHeld && holding) armIdle();
    scrollbarHeld = false;
  });
  PHONE_QUERY.addEventListener('change', () => {
    placeControls();
    layoutSnaps();
  });
  placeControls();
  layoutSnaps();

  const deep = /^#step=([\w-]+)$/.exec(location.hash);
  const deepAt = deep ? data.journey.findIndex((s, n) => s.id === deep[1] || String(n + 1) === deep[1]) : -1;
  if (deepAt >= 0) {
    // Opened from the 3D page: start the autopilot at that step.
    setTimeout(() => startJourney(deepAt), 120);
  } else if (location.hash === '#go' || location.hash === '#autopilot') {
    goToAutopilot();
  } else if (location.hash === '#tour') {
    setTimeout(() => jumpToScene(0), 80);
  }

  scrubFromScroll();
  startScrubLoop();
  document.body.classList.add('ready');
}

main().catch((err) => {
  console.error(err);
  document.getElementById('landing-hint').textContent = 'The demo could not load. Please reload the page.';
  document.getElementById('go-btn').disabled = true;
  document.body.classList.add('ready');
});
