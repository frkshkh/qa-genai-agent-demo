// QA GenAI Agent · Live — a scroll-driven 3D flight through one QA loop.
// Sample data only. Every shape is made of light particles that morph between scenes.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = $('stage'), canvas = $('gl'), film = $('film');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({canvas, antialias:false, alpha:false, powerPreference:'high-performance'});
} catch (e) { $('fallback').classList.add('on'); $('loader').classList.add('done'); throw e; }
const isPhone = () => innerWidth < 761;
const PHONE = isPhone() || (navigator.hardwareConcurrency || 8) <= 4;
const N = PHONE ? 11000 : 26000;
let DPR = Math.min(devicePixelRatio || 1, PHONE ? 1.6 : 1.75);
renderer.setPixelRatio(DPR);
renderer.setClearColor(0x040814, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, .1, 100);
camera.position.set(0, 0, 7.5);
const group = new THREE.Group(); scene.add(group);

let composer = null, bloom = null, useBloom = !PHONE;
function makeComposer() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .8, .45, .2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}
if (useBloom) makeComposer();

/* ------------------------------------------------------------------ */
/* Agents (Cortex)                                                     */
/* ------------------------------------------------------------------ */
const AGENTS = [
  {id:'generate', name:'Generate', area:'Frontal', c:'#38bdf8', p:[-.98, .34, .92], d:'Drafts test cases from the ticket and the code.', s:'61 drafted · 47 kept'},
  {id:'review', name:'Code review', area:'Parietal', c:'#f472b6', p:[.12, .86, .8], d:'Reads merge requests for bugs before any test runs.', s:'3 MRs reviewed · 2 findings'},
  {id:'knowledge', name:'Knowledge', area:'Temporal', c:'#a78bfa', p:[-.3, -.36, 1.06], d:'Answers from the product knowledge base.', s:'Synced 2h ago · 12 feature packs'},
  {id:'browser', name:'Browser agent', area:'Occipital', c:'#2dd4bf', p:[1.08, .22, .82], d:'Runs tests in a real browser, desktop and emulated phones.', s:'Retesting case #8'},
  {id:'mcp', name:'Claude (MCP)', area:'Cerebellum', c:'#fbbf24', p:[.98, -.62, .66], d:'Brings the tool into Claude chat: ask, save, run.', s:'/save queued'},
  {id:'learning', name:'Learning', area:'Insula', c:'#34d399', p:[-.12, .1, 1.16], d:'Turns repeated tester corrections into rules, after a person approves.', s:'3 rules active'}
];
AGENTS.forEach(a => a.rgb = hex(a.c));

/* ------------------------------------------------------------------ */
/* Shape builders: each returns {pos:[], col:[], anchors:[]}           */
/* ------------------------------------------------------------------ */
function shape() { return {pos:[], col:[], anchors:[]}; }
function push(S, x, y, z, r, g, b) { S.pos.push(x, y, z); S.col.push(r, g, b); }

// 2D drawings become flat-ish particle panels with a little depth.
const CW = 1000, CH = 640, SC = 4.2 / CW;
function fromCanvas(draw, {depth = .07, keep = 1, S = shape()} = {}) {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d');
  const labels = draw(x) || [];
  const d = x.getImageData(0, 0, CW, CH).data;
  for (let py = 0; py < CH; py += 2) for (let px = 0; px < CW; px += 2) {
    const i = (py * CW + px) * 4, a = d[i + 3] / 255;
    if (a < .1 || rnd() > a * keep) continue;
    push(S, (px - CW / 2) * SC, -(py - CH / 2) * SC, (rnd() - .5) * depth, d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
  }
  labels.forEach(L => S.anchors.push({p:[(L.x - CW / 2) * SC, -(L.y - CH / 2) * SC, .05], t:L.t, cls:L.cls || '', a:L.a || 'c'}));
  return S;
}
const F = (w, px, fam) => `${w} ${px}px ${fam}`;
const DISPLAY = '"Fraunces", Georgia, serif', MONO = '"IBM Plex Mono", Menlo, monospace';
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

function shLogo() {
  const S = fromCanvas(c => {
    const g = c.createLinearGradient(260, 0, 740, 0); g.addColorStop(0, '#2dd4bf'); g.addColorStop(1, '#38bdf8');
    c.fillStyle = g; c.font = F(700, 360, DISPLAY); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('QA', CW / 2, CH / 2 + 10);
  }, {depth:.35, keep:.55});
  // an orbit of light around the letters
  for (let i = 0; i < N * .22; i++) {
    const a = rnd() * Math.PI * 2, r = 2.55 + (rnd() - .5) * .12, t = (rnd() - .5) * .08;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * .32 + t, z = Math.sin(a) * r * .9;
    const k = .5 + .5 * Math.sin(a * 3);
    push(S, x, y, z, lerp(.65, .3, k), lerp(.55, .8, k), 1);
  }
  return S;
}

function shTicket() {
  return fromCanvas(c => {
    const cw = 860, ch = 560, x = (CW - cw) / 2, y = (CH - ch) / 2, L = [];
    c.strokeStyle = 'rgba(125,211,252,.95)'; c.lineWidth = 4; rr(c, x, y, cw, ch, 30); c.stroke();
    c.fillStyle = '#38bdf8'; c.font = F(600, 62, MONO); c.textBaseline = 'top'; c.fillText('SHOP-2048', x + 56, y + 46);
    c.fillStyle = 'rgba(168,184,204,.6)'; rr(c, x + 56, y + 136, 430, 20, 8); c.fill();
    [.62, .7, .5, .58, .44].forEach((ln, i) => {
      const yy = y + 236 + i * 62, amber = i === 2;
      c.fillStyle = amber ? '#fbbf24' : '#34d399'; c.beginPath(); c.arc(x + 80, yy, 15, 0, 7); c.fill();
      c.fillStyle = amber ? '#fbbf24' : 'rgba(200,215,235,.85)'; rr(c, x + 120, yy - 10, cw * ln, 20, 8); c.fill();
      if (amber) L.push({x:x + 120 + cw * ln + 20, y:yy, t:'AC3 · only partly in the code', cls:'warn', a:'l'});
    });
    L.push({x:x + 56, y:y - 26, t:'5 AC · 3 designs · 3 merge requests', a:'l'});
    return L;
  }, {depth:.05});
}

function lobeTint(x, y, z, r, g, b, boost = 1, only = null) {
  let wsum = 0;
  for (const a of AGENTS) {
    if (only && a.id !== only) continue;
    const dx = x - a.p[0], dy = y - a.p[1], dz = Math.abs(z) - a.p[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), R = .62 * boost;
    if (d < R) { const w = Math.pow(1 - d / R, 1.2); wsum = Math.max(wsum, w); r = lerp(r, a.rgb[0], w); g = lerp(g, a.rgb[1], w); b = lerp(b, a.rgb[2], w); }
  }
  // Keep the tissue dim so the agent regions glow through.
  const k = .42 + .9 * wsum;
  return [r * k, g * k, b * k];
}
function shBrain({learn = false} = {}) {
  const S = shape(), target = N * (learn ? .84 : .93);
  let guard = 0;
  // Cerebrum: two hemispheres with folds; particles gather on the ridges.
  while (S.pos.length / 3 < target * .86 && guard++ < N * 40) {
    const s = rnd() < .5 ? -1 : 1, u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, sq = Math.sqrt(1 - u * u);
    const dx = sq * Math.cos(th), dy = u, dz = sq * Math.sin(th);
    let x = dx * 1.3, y = dy * .98, z = dz * .64;
    if (dz * s < 0) z *= .22;                       // flat inner wall between hemispheres
    if (y < -.32) y = -.32 + (y + .32) * .5;          // flatter base
    if (x < -.6 && y < -.1) { y += .08; }              // temporal pole
    const f = Math.sin(dx * 9.5 + Math.sin(dy * 7) * 1.7) * Math.cos(dy * 8.5 + dz * 5.5 + Math.sin(dx * 4));
    const ridge = Math.abs(f);
    if (rnd() > .18 + .82 * ridge * ridge) continue;
    const k = 1 + .05 * f; x *= k; y *= k; z *= k;
    const X = x, Y = y + .1, Z = z + s * .64, b = .35 + .65 * ridge;
    const [r, g, bb] = lobeTint(X, Y, Z, .28 * b + .05, .45 * b + .08, .95 * b, learn ? .9 : 1, null);
    push(S, X, Y, Z, r, g, bb);
  }
  // Cerebellum: tight horizontal folds at the back.
  for (let i = 0; i < target * .09; i++) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, sq = Math.sqrt(1 - u * u);
    let x = .95 + sq * Math.cos(th) * .5, y = -.64 + u * .3, z = sq * Math.sin(th) * .78;
    if (rnd() > .25 + .75 * Math.abs(Math.sin(y * 62))) { i--; continue; }
    const [r, g, b] = lobeTint(x, y, z, .3, .42, .85);
    push(S, x, y, z, r, g, b);
  }
  // Brain stem.
  for (let i = 0; i < target * .03; i++) {
    const t = rnd(), a = rnd() * Math.PI * 2, rr2 = .13 + rnd() * .02;
    push(S, .38 + t * .14 + Math.cos(a) * rr2 * .6, -.55 - t * .95, Math.sin(a) * rr2, .25, .4, .75);
  }
  // Signal stream into Learning (only in the learning scene).
  if (learn) {
    const L = AGENTS[5].p;
    for (let i = 0; i < N * .1; i++) {
      const t = rnd(), a = t * 14 + rnd() * .4, rad = (1 - t) * .9 + .05;
      push(S, L[0] + Math.cos(a) * rad, lerp(-2.6, L[1], Math.pow(t, .8)), L[2] + Math.sin(a) * rad * .5, .2 + .3 * t, .85, .55);
    }
    S.anchors.push({p:[L[0], L[1] + .32, L[2]], t:'Learning · 3 rules active', cls:'pass'});
    S.anchors.push({p:[L[0] - .2, -2.2, L[2]], t:'Your verdicts and edits', cls:''});
  } else {
    AGENTS.forEach((a, i) => S.anchors.push({p:[a.p[0], a.p[1] + (i === 2 || i === 4 ? -.3 : .3), a.p[2] + .1], t:a.name, cls:'ag', agent:i}));
  }
  return S;
}

function shDiff() {
  return fromCanvas(c => {
    const L = [], x = 110, lh = 36, y0 = 90;
    c.fillStyle = 'rgba(56,189,248,.95)'; c.font = F(600, 30, MONO); c.textBaseline = 'middle'; c.fillText('MR !1042 · storefront', x, y0 - 34);
    const ind = [0, 1, 1, 2, 2, 2, 1, 2, 2, 1, 0, 1, 0, 0], lens = [.42, .55, .36, .6, .48, .66, .4, .52, .3, .64, .38, .5, .28, .2];
    for (let i = 0; i < 14; i++) {
      const y = y0 + i * lh + 20, kind = i === 5 ? 'F1' : i === 9 ? 'F2' : [2, 3, 7].includes(i) ? '+' : ' ';
      c.fillStyle = 'rgba(120,140,170,.5)'; c.fillRect(x, y - 3, 34, 6);
      const xx = x + 70 + ind[i] * 44, w = 760 * lens[i];
      c.fillStyle = kind === 'F1' || kind === 'F2' ? '#fb7185' : kind === '+' ? '#34d399' : 'rgba(168,184,204,.62)';
      rr(c, xx, y - 7, w, 14, 6); c.fill();
      if (kind === 'F1') L.push({x:xx + w + 16, y, t:'F1 · High · wrap reply never checked', cls:'fail', a:'l'});
      if (kind === 'F2') L.push({x:xx + w + 16, y, t:'F2 · Medium · shows in Canada', cls:'fail', a:'l'});
    }
    return L;
  }, {depth:.04});
}

const TWINS = new Set([3, 9, 14, 18, 22, 27, 31, 36, 40, 44, 47, 51, 55, 58]);
function cardPos(i) {
  const cols = 11, col = i % cols, row = Math.floor(i / cols), R = 5.2, a = (col - 5) * .082;
  return [Math.sin(a) * R, (2.5 - row) * .54, Math.cos(a) * R - R];
}
function shCards(merged) {
  const S = shape(), per = Math.floor(N * .9 / 61), w = .36, h = .44;
  for (let i = 0; i < 61; i++) {
    const tw = TWINS.has(i);
    let home = i; if (merged && tw) { home = i - 1; while (TWINS.has(home)) home--; }
    const [cx, cy, cz] = cardPos(home);
    const col = merged ? (i === 7 ? '#fb7185' : '#38bdf8') : (tw ? '#a78bfa' : i === 7 ? '#fb7185' : '#38bdf8');
    const [r, g, b] = hex(col);
    for (let k = 0; k < per; k++) {
      let x, y, q = rnd();
      if (q < .6) { // outline
        const t = rnd() * 2 * (w + h);
        if (t < w) { x = -w / 2 + t; y = h / 2; } else if (t < w + h) { x = w / 2; y = h / 2 - (t - w); } else if (t < 2 * w + h) { x = w / 2 - (t - w - h); y = -h / 2; } else { x = -w / 2; y = -h / 2 + (t - 2 * w - h); }
      } else { // two text lines
        const line = q < .8 ? 0 : 1; x = -w * .32 + rnd() * w * (line ? .4 : .64); y = line ? -h * .05 : h * .15;
      }
      const j = merged && tw ? .02 : 0;
      push(S, cx + x + (rnd() - .5) * j, cy + y + (rnd() - .5) * j, cz + (rnd() - .5) * .03, r * .9, g * .9, b * .9);
    }
  }
  S.anchors.push({p:[0, 2.5 * .54 + .52, 0], t:merged ? '14 merged into their twin · 47 kept' : 'Violet = reads like another case', cls:merged ? 'pass' : ''});
  return S;
}

function shGate(fixed) {
  const S = fromCanvas(c => {
    c.fillStyle = '#f4f7fb'; c.font = F(700, 230, DISPLAY); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(fixed ? '96' : '76', CW / 2, CH / 2);
  }, {depth:.12, keep:.8});
  const R = 1.75, tube = .13, n = 8, count = N * .55;
  for (let i = 0; i < count; i++) {
    const seg = Math.floor(rnd() * n), bad = seg === 6 && !fixed;
    let u = rnd(); if (bad) u *= .6;
    const a = Math.PI / 2 - (seg + .06 + u * .88) * 2 * Math.PI / n, t = rnd() * Math.PI * 2;
    const x = (R + tube * Math.cos(t)) * Math.cos(a), y = (R + tube * Math.cos(t)) * Math.sin(a), z = tube * Math.sin(t);
    const [r, g, b] = bad ? hex('#fb7185') : hex(seg % 2 ? '#2dd4bf' : '#38bdf8');
    push(S, x, y, z, r, g, b);
  }
  const am = Math.PI / 2 - 6.5 * 2 * Math.PI / n;
  S.anchors.push({p:[Math.cos(am) * (R + .55), Math.sin(am) * (R + .25), 0], t:fixed ? 'Backend depth 95' : 'Backend depth 60', cls:fixed ? 'pass' : 'fail', a:'r'});
  S.anchors.push({p:[0, -.78, 0], t:fixed ? 'PASSED · every score ≥ 70' : 'HELD BACK · one weak area', cls:fixed ? 'pass' : 'fail'});
  return S;
}

function shBrowser(toast) {
  const S = fromCanvas(c => {
    const w = 900, h = 590, x = (CW - w) / 2, y = (CH - h) / 2, L = [];
    c.strokeStyle = 'rgba(203,213,225,.95)'; c.lineWidth = 4; rr(c, x, y, w, h, 26); c.stroke();
    c.fillStyle = 'rgba(203,213,225,.55)'; c.fillRect(x, y + 64, w, 3);
    ['#fb7185', '#fbbf24', '#34d399'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 36 + i * 30, y + 32, 9, 0, 7); c.fill(); });
    c.fillStyle = 'rgba(168,184,204,.5)'; rr(c, x + 160, y + 18, 440, 28, 14); c.fill();
    c.fillStyle = '#b07a46'; rr(c, x + 50, y + 110, 110, 110, 16); c.fill();
    c.fillStyle = 'rgba(226,232,240,.9)'; rr(c, x + 190, y + 130, 280, 24, 8); c.fill();
    c.fillStyle = 'rgba(168,184,204,.6)'; rr(c, x + 190, y + 172, 190, 18, 8); c.fill();
    c.fillStyle = 'rgba(226,232,240,.92)'; c.font = F(600, 40, MONO); c.textBaseline = 'middle'; c.textAlign = 'right'; c.fillText('$142.00', x + w - 50, y + 150);
    c.fillStyle = toast ? '#38bdf8' : 'rgba(168,184,204,.6)'; rr(c, x + 50, y + 300, 84, 44, 22); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x + (toast ? 112 : 72), y + 322, 16, 0, 7); c.fill();
    c.fillStyle = 'rgba(226,232,240,.85)'; rr(c, x + 160, y + 310, 260, 24, 8); c.fill();
    c.fillStyle = 'rgba(168,184,204,.5)'; c.fillRect(x + 50, y + 420, w - 100, 3);
    c.fillStyle = 'rgba(226,232,240,.8)'; rr(c, x + 50, y + 470, 170, 26, 8); c.fill();
    c.fillStyle = toast ? '#fb7185' : 'rgba(226,232,240,.95)'; c.font = F(700, 56, MONO); c.fillText('$142.00', x + w - 50, y + 484);
    if (toast) {
      c.fillStyle = '#34d399'; rr(c, x + w - 370, y + 92, 320, 64, 14); c.fill();
      c.fillStyle = 'rgba(3,6,13,.9)'; c.fillRect(x + w - 320, y + 120, 210, 9);
      L.push({x:x + w - 210, y:y + 74, t:'Screen: “Gift wrap added”', cls:'pass'});
      L.push({x:x + w - 50, y:y + 540, t:'Expected $150.00', cls:'fail', a:'r'});
      L.push({x:x + 50, y:y + h + 30, t:'Network: POST /api/wrap → 500', cls:'fail', a:'l'});
    } else L.push({x:CW / 2, y:y - 26, t:'sandbox · US · desktop · case #8'});
    return L;
  }, {depth:.05});
  if (toast) { // red shock rings around the wrong total
    const cx = (CW / 2 + 900 / 2 - 50 - 120 - CW / 2) * SC, cy = -((CH - 590) / 2 + 484 - CH / 2) * SC;
    for (let i = 0; i < N * .12; i++) {
      const a = rnd() * Math.PI * 2, ring = Math.floor(rnd() * 3), r = .42 + ring * .2 + (rnd() - .5) * .03;
      push(S, cx + Math.cos(a) * r * 1.4, cy + Math.sin(a) * r * .55, (rnd() - .5) * .1 + ring * .05, 1, .35 - ring * .08, .45 - ring * .1);
    }
  }
  return S;
}

const TRACE = ['AC2 · +$8 in subtotal', 'F1 · reply not checked', 'Case #8', 'Browser run', 'Evidence · 500', 'Defect draft'];
const tracePts = () => TRACE.map((t, i) => new THREE.Vector3(-2.5 + i * 1.0, Math.sin(i * 1.4) * .62, -1.1 * Math.cos(i * .95) + .2));
function shTrace() {
  const S = shape(), P = tracePts(), curve = new THREE.CatmullRomCurve3(P);
  for (let i = 0; i < N * .35; i++) {
    const t = rnd(), q = curve.getPoint(t), red = t > .62;
    const [r, g, b] = red ? hex('#fb7185') : hex('#2dd4bf');
    push(S, q.x + (rnd() - .5) * .03, q.y + (rnd() - .5) * .03, q.z + (rnd() - .5) * .03, r * .7, g * .7, b * .7);
  }
  P.forEach((p, i) => {
    const red = i >= 4, [r, g, b] = red ? hex('#fb7185') : hex('#5eead4');
    for (let k = 0; k < N * .06; k++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, sq = Math.sqrt(1 - u * u), rad = k % 3 ? .2 : .1;
      push(S, p.x + sq * Math.cos(th) * rad, p.y + u * rad, p.z + sq * Math.sin(th) * rad, r * .42, g * .42, b * .42);
    }
    S.anchors.push({p:[p.x, p.y + (i % 2 ? .42 : -.42), p.z], t:TRACE[i], cls:red ? 'fail' : ''});
  });
  return S;
}

function shDecide() {
  return fromCanvas(c => {
    const w = 760, h = 110, x = (CW - w) / 2, gap = 56, y0 = (CH - (h * 3 + gap * 2)) / 2, L = [];
    [['Real bug · correct fail', '#fbbf24'], ['False fail · test problem', 'rgba(168,184,204,.85)'], ['False fail · environment', 'rgba(168,184,204,.85)']].forEach(([t, col], i) => {
      const y = y0 + i * (h + gap);
      c.strokeStyle = col; c.lineWidth = i ? 4 : 6; rr(c, x, y, w, h, h / 2); c.stroke();
      if (!i) { c.fillStyle = 'rgba(251,191,36,.3)'; rr(c, x, y, w, h, h / 2); c.fill(); }
      L.push({x:CW / 2, y:y + h / 2, t, cls:i ? '' : 'warn'});
    });
    return L;
  }, {depth:.06});
}

function shJira() {
  return fromCanvas(c => {
    const w = 860, h = 600, x = (CW - w) / 2, y = (CH - h) / 2, L = [];
    c.strokeStyle = 'rgba(125,211,252,.9)'; c.lineWidth = 4; rr(c, x, y, w, h, 26); c.stroke();
    c.fillStyle = 'rgba(226,232,240,.9)'; rr(c, x + 40, y + 40, 330, 26, 8); c.fill();
    c.fillStyle = 'rgba(168,184,204,.55)'; rr(c, x + 40, y + 82, 220, 16, 8); c.fill();
    c.strokeStyle = '#fb7185'; c.lineWidth = 5; rr(c, x + w - 230, y + 40, 190, 56, 28); c.stroke();
    L.push({x:x + w - 135, y:y + 68, t:'Not ready', cls:'fail'});
    c.fillStyle = 'rgba(203,213,225,.45)'; c.fillRect(x + 40, y + 124, w - 80, 3);
    [['QA', '#fb7185'], ['Sandbox', '#fb7185'], ['Prod', 'rgba(168,184,204,.8)']].forEach(([t, col], i) => {
      const tx = x + 40 + i * 200;
      c.strokeStyle = col; c.lineWidth = 4; rr(c, tx, y + 150, 180, 70, 14); c.stroke();
      L.push({x:tx + 90, y:y + 185, t, cls:i < 2 ? 'fail' : ''});
    });
    [['#fb7185', 1], ['#34d399', 1], ['#34d399', 1], ['rgba(168,184,204,.85)', 0]].forEach(([col, solid], i) => {
      const ry = y + 260 + i * 80;
      c.strokeStyle = 'rgba(203,213,225,.35)'; c.lineWidth = 3; rr(c, x + 40, ry, w - 80, 62, 14); c.stroke();
      c.beginPath(); c.arc(x + 80, ry + 31, 13, 0, 7);
      if (solid) { c.fillStyle = col; c.fill(); } else { c.strokeStyle = col; c.lineWidth = 4; c.stroke(); }
      c.fillStyle = i ? 'rgba(226,232,240,.75)' : 'rgba(251,113,133,.9)'; rr(c, x + 116, ry + 22, 330 - i * 40, 18, 8); c.fill();
    });
    L.push({x:x + w - 60, y:y + 291, t:'#8 · FAIL · 2 screenshots', cls:'fail', a:'r'});
    L.push({x:CW / 2, y:y - 26, t:'Inside the Jira ticket · after Complete execution'});
    return L;
  }, {depth:.05});
}

function shRules() {
  const S = fromCanvas(c => {
    c.fillStyle = '#f4f7fb'; c.font = F(700, 150, DISPLAY); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('$10', CW / 2, CH / 2 - 24);
    c.fillStyle = 'rgba(203,213,225,.95)'; c.font = F(700, 40, MONO); c.fillText('per ticket', CW / 2, CH / 2 + 70);
  }, {depth:.1, keep:.85});
  const R = 1.3, tube = .08, count = N * .5;
  for (let i = 0; i < count; i++) {
    const u = rnd(), a = Math.PI / 2 - u * 2 * Math.PI * .92, t = rnd() * Math.PI * 2;
    const x = (R + tube * Math.cos(t)) * Math.cos(a), y = (R + tube * Math.cos(t)) * Math.sin(a), z = tube * Math.sin(t);
    const [r, g, b] = hex(u < .5 ? '#38bdf8' : '#2dd4bf');
    push(S, x, y, z, r * .8, g * .8, b * .8);
  }
  const ae = Math.PI / 2 - 2 * Math.PI * .92; // arrow head where the loop ends
  for (let i = 0; i < N * .06; i++) { // a triangle pointing along the loop
    const k = Math.sqrt(rnd()), side = (rnd() - .5) * k, tx = Math.cos(ae - Math.PI / 2), ty = Math.sin(ae - Math.PI / 2);
    push(S, Math.cos(ae) * R + tx * (.32 - k * .32) + Math.cos(ae) * side * .42, Math.sin(ae) * R + ty * (.32 - k * .32) + Math.sin(ae) * side * .42, 0, .25, .9, .85);
  }
  [['SHOP-2051 · done', 'pass', .1], ['SHOP-2055 · running', 'warn', .38], ['SHOP-2057 · stopped', 'fail', .62], ['Release gate · 0 1 2 3', '', .84]].forEach(([t, cls, u]) => {
    const a = Math.PI / 2 - u * 2 * Math.PI;
    S.anchors.push({p:[Math.cos(a) * (R + .5), Math.sin(a) * (R + .3), 0], t, cls, a:Math.cos(a) > .2 ? 'l' : Math.cos(a) < -.2 ? 'r' : 'c'});
  });
  return S;
}

function shGalaxy() {
  const S = shape(), arms = 3, tilt = -.5, ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < N * .95; i++) {
    const r = Math.pow(rnd(), .62) * 3.1, arm = i % arms;
    const a = arm * 2 * Math.PI / arms + r * 1.75 + (rnd() - .5) * (.5 / (r + .3));
    let x = Math.cos(a) * r + (rnd() - .5) * .14, z = Math.sin(a) * r + (rnd() - .5) * .14, y = (rnd() - .5) * .14 * (1.2 - r / 3.1);
    const y2 = y * ct - z * st, z2 = y * st + z * ct;
    const t = r / 3.1, col = t < .15 ? [1, .97, .92] : t < .55 ? [lerp(.9, .18, (t - .15) / .4), lerp(.95, .83, (t - .15) / .4), lerp(.9, .75, (t - .15) / .4)] : [lerp(.18, .65, (t - .55) / .45), lerp(.83, .55, (t - .55) / .45), lerp(.75, .98, (t - .55) / .45)];
    push(S, x, y2, z2, col[0] * .5, col[1] * .5, col[2] * .5);
  }
  return S;
}

/* ------------------------------------------------------------------ */
/* Scenes (beats)                                                      */
/* ------------------------------------------------------------------ */
const BEATS = [
  {w:5.4, make:shLogo, cam:7.6, ry:0, rx:0, sway:.18, name:'Start', hero:true,
   eb:'QA GenAI Agent · Live', h:'Fly through <em>one ticket</em> becoming evidence.', p:'Six AI agents, one QA loop, and a person who makes the final call. Scroll to fly in, or press play.'},
  {w:4.3, make:shTicket, cam:6.8, ry:-.34, rx:.04, sway:.05, name:'Ticket',
   eb:'01 · The ticket', h:'A gap, before a single test.', p:'Gift wrap at cart. The story, designs and code changes are read together. One rule is only partly in the code.'},
  {w:2.9, make:() => shBrain(), cam:6.1, ry:-.3, rx:.08, sway:.45, name:'Cortex', brain:true,
   eb:'02 · Cortex', h:'Six agents. <em>One brain.</em>', p:'Each agent owns a region. Tap one to fly closer and see what it is doing right now.'},
  {w:4.4, make:shDiff, cam:6.6, ry:-.36, rx:.02, sway:.05, name:'Review',
   eb:'03 · Code review', h:'No test has run. Two bugs found.', p:'The merge request is read while setup runs. Every bug found here must get its own test.'},
  {w:5.6, make:() => shCards(false), cam:7.4, ry:.18, rx:.05, sway:.06, name:'Draft',
   eb:'04 · Generate', h:'<span class="num">61</span> cases drafted.', p:'From the story first, then from the code changes and the two findings. Coverage is proven, never assumed.'},
  {w:5.6, make:() => shCards(true), cam:7.2, ry:-.12, rx:.05, sway:.06, name:'De-dupe',
   eb:'05 · De-dupe', h:'<span class="num">47</span> unique cases kept.', p:'Two cases that read alike stay if they check a different moment. Only true duplicates merge into their twin.'},
  {w:4.2, make:() => shGate(false), cam:6.9, ry:-.22, rx:.14, sway:.08, name:'Gate',
   eb:'06 · Quality gate', h:'A high average is not a pass.', p:'First review: one weak area. Cases checked the toast, never what the server saved. Held back.'},
  {w:4.2, make:() => shGate(true), cam:6.9, ry:.22, rx:.1, sway:.08, name:'Pass',
   eb:'06 · Quality gate', h:'Fixed. <em>Every score ≥ 70.</em>', p:'Reviewed again after the fix. The gate looks at the weakest area, not the average.'},
  {w:4.2, make:() => shBrowser(false), cam:6.5, ry:-.3, rx:.03, sway:.05, name:'Run',
   eb:'07 · Real browser', h:'Case #8 runs on sandbox.', p:'The wrap API is set to fail for this case, to check the error path the review found.'},
  {w:4.3, make:() => shBrowser(true), cam:6.0, ry:-.16, rx:.03, sway:.05, name:'Fail',
   eb:'07 · Real browser', h:'The toast says “added”. <em>The total disagrees.</em>', p:'The screen celebrates. The server said 500. The subtotal never moved.'},
  {w:5.6, make:shTrace, cam:6.8, ry:.32, rx:.16, sway:.12, name:'Trace', sparks:'trace',
   eb:'08 · Trace', h:'Every failure has a source.', p:'Evidence → run → case → review finding → acceptance criterion. One thread, no loose screenshots.'},
  {w:4, make:shDecide, cam:6.7, ry:-.26, rx:.03, sway:.05, name:'Decide',
   eb:'09 · Human gate', h:'Nothing is filed without you.', p:'The defect is drafted with its evidence and recording. You decide what kind of fail it was.'},
  {w:4.2, make:shJira, cam:6.6, ry:.24, rx:.04, sway:.05, name:'Jira',
   eb:'10 · Jira panel', h:'The ticket says it: <em>Not ready.</em>', p:'After Complete execution, results show inside the Jira ticket, one tab per environment. One failing environment is enough.'},
  {w:3.0, make:() => shBrain({learn:true}), cam:6.3, ry:.38, rx:.08, sway:.4, name:'Learn', brain:true, sparks:'learn',
   eb:'11 · Learning', h:'Correct it once. <em>It remembers.</em>', p:'Repeated fixes become rules for the next draft, review and run, after a person approves them.'},
  {w:4.2, make:shRules, cam:6.9, ry:-.2, rx:.1, sway:.08, name:'Repeat',
   eb:'12 · Jira rules', h:'Next ticket? <em>It runs itself.</em>', p:'Saved as a rule, new Ready for QA tickets are picked, run and drafted, with a budget per ticket. CI calls the same check as a release gate.'},
  {w:6.2, make:shGalaxy, cam:8.2, ry:0, rx:0, sway:0, spin:.06, name:'End', end:true,
   eb:'The whole loop', h:'From one gap to one decision.', p:'Ticket, review, design, gate, run, trace, decide, Jira, learn, repeat. Every step linked, every result explained.'}
];
BEATS[2].sparks = 'brain';

/* ------------------------------------------------------------------ */
/* Particle system: morph between two shapes on the GPU                */
/* ------------------------------------------------------------------ */
const dust = () => { const r = 5 + rnd() * 6, u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, sq = Math.sqrt(1 - u * u); return [sq * Math.cos(th) * r, u * r * .7, sq * Math.sin(th) * r - 3]; };
function fit(S) {
  const n = S.pos.length / 3, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const idx = Array.from({length:n}, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  for (let i = 0; i < N; i++) {
    if (i < n) { const k = idx[i] * 3; pos.set([S.pos[k], S.pos[k + 1], S.pos[k + 2]], i * 3); col.set([S.col[k] * 1.0, S.col[k + 1] * 1.0, S.col[k + 2] * 1.0], i * 3); }
    else { pos.set(dust(), i * 3); const d = .06 + rnd() * .1; col.set([d * .6, d * .8, d * 1.4], i * 3); }
  }
  return {pos, col, anchors:S.anchors};
}

const geo = new THREE.BufferGeometry();
const aA = new THREE.BufferAttribute(new Float32Array(N * 3), 3), aB = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
const cA = new THREE.BufferAttribute(new Float32Array(N * 3), 3), cB = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
const rndA = new Float32Array(N), sizeA = new Float32Array(N);
for (let i = 0; i < N; i++) { rndA[i] = Math.random(); sizeA[i] = Math.random() < .04 ? 2.6 : .7 + Math.random() * .9; }
geo.setAttribute('position', aA); geo.setAttribute('aB', aB); geo.setAttribute('cA', cA); geo.setAttribute('cB', cB);
geo.setAttribute('aRnd', new THREE.BufferAttribute(rndA, 1)); geo.setAttribute('aSize', new THREE.BufferAttribute(sizeA, 1));
const uniforms = {uP:{value:0}, uTime:{value:0}, uScale:{value:10}, uMorph:{value:reduce ? 0 : 1}};
const mat = new THREE.ShaderMaterial({
  uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  vertexShader:`
    attribute vec3 aB; attribute vec3 cA; attribute vec3 cB; attribute float aRnd; attribute float aSize;
    uniform float uP; uniform float uTime; uniform float uScale; uniform float uMorph;
    varying vec3 vCol;
    void main(){
      float d = aRnd * .38;
      float p = smoothstep(d, d + .62, uP);
      vec3 pos = mix(position, aB, p);
      float mid = sin(p * 3.14159);
      // swirl through space while travelling between shapes
      vec3 sw = vec3(sin(aRnd * 41. + uTime * .9), cos(aRnd * 29. + uTime * .7), sin(aRnd * 17. - uTime * .5));
      pos += sw * mid * (.55 + aRnd * .9) * uMorph;
      pos += vec3(sin(uTime * .8 + aRnd * 60.), cos(uTime * .7 + aRnd * 50.), sin(uTime * .6 + aRnd * 40.)) * .01 * uMorph;
      vec4 mv = modelViewMatrix * vec4(pos, 1.);
      gl_Position = projectionMatrix * mv;
      float tw = .75 + .25 * sin(uTime * 2.2 + aRnd * 90.);
      gl_PointSize = aSize * uScale * tw / -mv.z;
      vCol = mix(cA, cB, p) * (1. + mid * .6);
    }`,
  fragmentShader:`
    varying vec3 vCol;
    void main(){
      vec2 c = gl_PointCoord - .5; float r = length(c);
      float a = smoothstep(.5, .0, r); a *= a;
      gl_FragColor = vec4(vCol * a, a);
    }`
});
const points = new THREE.Points(geo, mat); points.frustumCulled = false; group.add(points);

/* Sparks: bright signals that travel along paths, with short trails */
const SPK = 16, TRAIL = 12, SN = SPK * TRAIL;
const sGeo = new THREE.BufferGeometry();
const sPos = new Float32Array(SN * 3), sCol = new Float32Array(SN * 3), sSize = new Float32Array(SN);
for (let i = 0; i < SN; i++) sSize[i] = (1 - (i % TRAIL) / TRAIL) * 7 + 1;
sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3)); sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
const sMat = new THREE.ShaderMaterial({
  uniforms:{uScale:uniforms.uScale}, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, vertexColors:true,
  vertexShader:`attribute float aSize; uniform float uScale; varying vec3 vC;
    void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale * .55 / -mv.z; }`,
  fragmentShader:`varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5,.0,r); gl_FragColor = vec4(vC * a * a, a); }`
});
const sparkPts = new THREE.Points(sGeo, sMat); sparkPts.frustumCulled = false; group.add(sparkPts);
const sparks = Array.from({length:SPK}, () => ({on:false}));
const HUB = new THREE.Vector3(0, .15, .62);
function spawnSpark(kind, now) {
  const s = sparks.find(x => !x.on); if (!s) return;
  let pts, col;
  if (kind === 'brain') {
    const a = AGENTS[Math.floor(Math.random() * 6)], b = AGENTS[Math.floor(Math.random() * 6)];
    if (a === b) return;
    pts = new THREE.CatmullRomCurve3([new THREE.Vector3(...a.p), HUB.clone().add(new THREE.Vector3((Math.random() - .5) * .6, (Math.random() - .5) * .4, .3)), new THREE.Vector3(...b.p)]);
    col = a.rgb;
  } else if (kind === 'learn') {
    const L = AGENTS[5].p, x0 = (Math.random() - .5) * 2.4;
    pts = new THREE.CatmullRomCurve3([new THREE.Vector3(x0, -2.8, .9), new THREE.Vector3(x0 * .4, -1.2, 1.1), new THREE.Vector3(...L)]);
    col = AGENTS[5].rgb;
  } else {
    pts = new THREE.CatmullRomCurve3(tracePts().reverse());
    col = hex('#fb7185');
  }
  Object.assign(s, {on:true, curve:pts, t0:now, dur:kind === 'trace' ? 2600 : 1100 + Math.random() * 600, col, kind});
}
let lastSpawn = 0;
function updateSparks(now, kind, weight) {
  const gap = kind === 'trace' ? 1300 : kind === 'learn' ? 260 : 170;
  if (kind && weight > .6 && !reduce && now - lastSpawn > gap) { lastSpawn = now; spawnSpark(kind, now); }
  sparks.forEach((s, i) => {
    for (let k = 0; k < TRAIL; k++) {
      const o = (i * TRAIL + k) * 3;
      if (!s.on) { sCol[o] = sCol[o + 1] = sCol[o + 2] = 0; continue; }
      const u = (now - s.t0) / s.dur, t = u - k * .016;
      if (u >= 1 + TRAIL * .016) { s.on = false; continue; }
      if (t < 0 || t > 1) { sCol[o] = sCol[o + 1] = sCol[o + 2] = 0; continue; }
      const q = s.curve.getPoint(t); sPos[o] = q.x; sPos[o + 1] = q.y; sPos[o + 2] = q.z;
      const f = (1 - k / TRAIL) * weight, tint = s.kind === 'trace' && t > .5 ? hex('#5eead4') : s.col;
      sCol[o] = (tint[0] * .7 + .3) * f; sCol[o + 1] = (tint[1] * .7 + .3) * f; sCol[o + 2] = (tint[2] * .7 + .3) * f;
    }
  });
  sGeo.attributes.position.needsUpdate = true; sGeo.attributes.color.needsUpdate = true;
}

/* ------------------------------------------------------------------ */
/* Captions, rail, labels                                              */
/* ------------------------------------------------------------------ */
const caps = $('caps'), rail = $('rail'), labelsEl = $('labels');
// Scene → the same step in the guided demo, opened at that step.
const DETAIL = ['', 'ingest', 'cortex-intro', 'cr', 'generate', 'dedupe', 'gate', 'gate', 'cua-testset', 'cua-testset', 'evidence', 'bug', 'jira-panel', 'learning', 'rules', ''];
BEATS.forEach((b, i) => {
  const d = document.createElement('div'); d.className = 'cap'; d.setAttribute('aria-hidden', 'true');
  const H = b.hero ? 'h1' : 'h2';
  d.innerHTML = `<span class="ln eb">${b.eb}</span><${H} class="ln">${b.h}</${H}><p class="ln">${b.p}</p>` +
    (b.hero ? `<div class="ln row"><button class="btn primary" type="button" data-play>▶ Play the flight</button><a class="btn" href="../?s=47">Guided demo</a></div>` : '') +
    (b.end ? `<div class="ln row"><a class="btn primary" href="../?s=47">See every screen →</a><button class="btn" type="button" data-again>↺ Fly again</button></div>` : '') +
    (DETAIL[i] ? `<a class="ln detail" href="../#step=${DETAIL[i]}">See this step in detail →</a>` : '');
  caps.appendChild(d);
  const r = document.createElement('button'); r.type = 'button'; r.setAttribute('aria-label', 'Scene: ' + b.name); r.innerHTML = `<span>${b.name}</span>`;
  r.addEventListener('click', () => { stopAuto(); goTo(i); }); rail.appendChild(r);
});

/* ------------------------------------------------------------------ */
/* Layers: extra dimensions on the same scene (sample values)          */
/* ------------------------------------------------------------------ */
// Per scene: time into the loop, confidence the release is safe, and open risk.
const DIMS = {
  time: {k:'Time', c:'#38bdf8', v:['0:00','0:01','0:01','0:04','0:09','0:11','0:13','0:16','0:19','0:22','0:23','0:25','0:25','0:26','0:26','0:26'],
    n:['Ticket arrives','Gap found in 40 s','Agents assigned','Review runs with setup','61 cases drafted','Pairs checked one by one','First review','Fix and re-review','Case #8 starts','Fail recorded','Evidence linked','Waiting for you','Shown in the ticket','Rule proposed','Next ticket picked up','One loop, start to decision']},
  conf: {k:'Confidence', c:'#34d399', v:[0,18,22,35,52,60,48,84,86,72,80,90,90,93,93,93],
    n:['Nothing tested yet','A gap lowers trust','','Two bugs known','Coverage drafted','No lost checks','Held: backend shallow','Every area ≥ 70','Running on sandbox','A real fail, caught','Cause is proven','Person confirms','Not ready, and why','Next run starts smarter','Same checks, every ticket','Ready to decide']},
  risk: {k:'Open risk', c:'#fb7185', v:[0,40,40,75,70,65,70,45,45,80,60,30,30,25,22,22],
    n:['Unknown','1 partial rule','','+2 bugs from review','Each bug has a test','','Weak area found','Weak area fixed','','Toast lies, total wrong','Thread to the AC','Defect filed by you','Visible to the team','Fewer repeats','Budget caps the spend','Known and owned']}
};
const dimOn = new Set((() => { try { return JSON.parse(localStorage.getItem('qa-live-dims') || '[]'); } catch (e) { return []; } })());
const dimHud = $('dimHud');
function paintDims(i) {
  if (i <= 0) { dimHud.replaceChildren(); return; } // the title screen stays clean
  dimHud.replaceChildren(...[...dimOn].filter(k => DIMS[k]).map(k => {
    const D = DIMS[k], raw = D.v[i], pct = k === 'time' ? (i / (BEATS.length - 1)) * 100 : raw;
    const d = document.createElement('div'); d.className = 'd'; d.style.setProperty('--dc', D.c);
    const val = k === 'time' ? `T+${raw}` : `${raw}%`;
    d.innerHTML = `<div class="k">${D.k}</div><div class="v">${val}</div><div class="bar"><i style="width:${pct}%"></i></div>` + (D.n[i] ? `<span class="n">${D.n[i]}</span>` : '');
    return d;
  }));
}
$('dims').addEventListener('click', e => {
  const b = e.target.closest('[data-dim]'); if (!b) return;
  const k = b.dataset.dim; dimOn.has(k) ? dimOn.delete(k) : dimOn.add(k);
  b.setAttribute('aria-pressed', String(dimOn.has(k)));
  try { localStorage.setItem('qa-live-dims', JSON.stringify([...dimOn])); } catch (err) {}
  paintDims(Math.max(0, capOn));
});
$('dims').querySelectorAll('[data-dim]').forEach(b => b.setAttribute('aria-pressed', String(dimOn.has(b.dataset.dim))));

/* ------------------------------------------------------------------ */
/* Scroll → scene position                                             */
/* ------------------------------------------------------------------ */
const SEG = .9; // viewport heights per scene
function sizeFilm() { film.style.height = `calc(${(BEATS.length - 1) * SEG * 100}vh + 100svh)`; }
function sFromScroll() {
  const y = scrollY - film.offsetTop;
  return clamp(y / (innerHeight * SEG), 0, BEATS.length - 1);
}
// Our own glide (not the browser's smooth scroll, which a trackpad's momentum cancels).
let glideT = null;
function glide(i, ms = 900) {
  const y0 = scrollY, y1 = film.offsetTop + i * innerHeight * SEG;
  if (glideT) cancelAnimationFrame(glideT.raf);
  if (reduce || ms <= 0 || Math.abs(y1 - y0) < 2) { glideT = null; scrollTo(0, y1); return; }
  const g = glideT = {to:i, t0:performance.now(), ms, raf:0};
  const step = now => {
    if (glideT !== g) return;
    const u = clamp((now - g.t0) / ms, 0, 1), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    scrollTo(0, y0 + (y1 - y0) * e);
    if (u < 1) g.raf = requestAnimationFrame(step); else glideT = null;
  };
  g.raf = requestAnimationFrame(step);
}
function gliding() {
  if (glideT && performance.now() - glideT.t0 > glideT.ms + 150) glideT = null; // rAF paused in a hidden tab
  return !!glideT;
}
function goTo(i, instant) { if (instant) { if (glideT) cancelAnimationFrame(glideT.raf); glideT = null; scrollTo(0, film.offsetTop + i * innerHeight * SEG); } else glide(i); }

/* ------------------------------------------------------------------ */
/* Build                                                                */
/* ------------------------------------------------------------------ */
const DATA = [];
var pair = -1; let capOn = -1;
function setPair(i) {
  if (i === pair || !DATA.length) return; pair = i;
  const A = DATA[Math.min(i, DATA.length - 1)], B = DATA[Math.min(i + 1, DATA.length - 1)];
  aA.array.set(A.pos); aB.array.set(B.pos); cA.array.set(A.col); cB.array.set(B.col);
  aA.needsUpdate = aB.needsUpdate = cA.needsUpdate = cB.needsUpdate = true;
}
const LBL = []; // per beat: [{el, v:Vector3}]
function buildLabels(only) {
  DATA.forEach((D, i) => {
    if (LBL[i] || (only !== undefined && i !== only)) return;
    LBL[i] = D.anchors.map(a => {
      const el = document.createElement(a.cls === 'ag' ? 'button' : 'div');
      el.className = 'lbl ' + a.cls; el.textContent = a.t; el.dataset.a = a.a || 'c';
      if (a.cls === 'ag') { const ag = AGENTS[a.agent]; el.style.setProperty('--c', ag.c); el.type = 'button'; el.innerHTML = `${ag.name}<span class="hint">tap</span>`; el.addEventListener('click', () => focusAgent(a.agent)); }
      labelsEl.appendChild(el);
      return {el, v:new THREE.Vector3(...a.p), on:false};
    });
  });
}

/* ------------------------------------------------------------------ */
/* Agent focus                                                          */
/* ------------------------------------------------------------------ */
let focus = -1;
function focusAgent(i) {
  stopAuto(); focus = i; const a = AGENTS[i], card = $('agentCard');
  card.style.setProperty('--c', a.c);
  $('acK').textContent = a.area + ' region'; $('acH').textContent = a.name; $('acP').textContent = a.d; $('acS').textContent = 'Now: ' + a.s + ' (sample)';
  card.classList.add('on'); document.body.classList.add('agent-open');
}
function unfocus() { focus = -1; $('agentCard').classList.remove('on'); document.body.classList.remove('agent-open'); }
$('agentClose').addEventListener('click', unfocus);
addEventListener('keydown', e => { if (e.key === 'Escape') unfocus(); });

/* ------------------------------------------------------------------ */
/* Autoplay: a guided flight that scrolls the page                      */
/* ------------------------------------------------------------------ */
let auto = null;
function startAuto() {
  unfocus();
  let s = sFromScroll(); if (s >= BEATS.length - 1.01) { goTo(0, true); s = 0; }
  let i = Math.round(s), phase = 'hold', t0 = performance.now();
  $('playBtn').textContent = '⏸ Pause';
  const holdFor = k => BEATS[k].brain ? 4600 : k === 0 ? 1600 : 3200;
  const step = now => {
    if (!auto) return;
    if (phase === 'hold' && now - t0 > holdFor(i)) {
      if (i >= BEATS.length - 1) { stopAuto(); return; }
      phase = 'move'; t0 = now;
    }
    if (phase === 'move') {
      const u = clamp((now - t0) / 2000, 0, 1), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      scrollTo(0, film.offsetTop + (i + e) * innerHeight * SEG);
      if (u >= 1) { i++; phase = 'hold'; t0 = now; }
    }
    auto = requestAnimationFrame(step);
  };
  auto = requestAnimationFrame(step);
}
function stopAuto() { if (auto) cancelAnimationFrame(auto); auto = null; $('playBtn').textContent = '▶ Play'; }
$('playBtn').addEventListener('click', () => auto ? stopAuto() : startAuto());
caps.addEventListener('click', e => { if (e.target.closest('[data-play]')) startAuto(); if (e.target.closest('[data-again]')) { stopAuto(); goTo(0); } });
$('again').addEventListener('click', e => { e.preventDefault(); stopAuto(); goTo(0); });
$('home').addEventListener('click', e => { e.preventDefault(); stopAuto(); goTo(0); });
['wheel', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, e => { if (auto && !(e.target.closest && e.target.closest('#playBtn,[data-play]'))) stopAuto(); }, {passive:true}));

// Paging: inside the flight, one gesture moves exactly one scene.
// Wheel and trackpad momentum after the move are swallowed, so a flick never skips two.
const LAST = () => BEATS.length - 1;
function rawS() { return (scrollY - film.offsetTop) / (innerHeight * SEG); }
function inFlight(dir) { // should this gesture page the flight, or scroll the page as normal?
  const r = rawS();
  return dir > 0 ? r >= -.01 && r < LAST() - .01 : r > .01 && r <= LAST() + .01;
}
function page(dir) {
  const r = rawS(), near = Math.round(r);
  const to = clamp(gliding() ? glideT.to + dir // a new push while moving: one more scene
    : Math.abs(r - near) < .05 ? near + dir
    : dir > 0 ? Math.ceil(r) : Math.floor(r), 0, LAST());
  if (auto) stopAuto();
  unfocus();
  glide(to);
}
let wheelLock = 0, lastWheel = 0, lastMag = 0, wheelAcc = 0;
addEventListener('wheel', e => {
  if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; // pinch zoom or sideways
  const dir = Math.sign(e.deltaY); if (!dir || !inFlight(dir)) return;
  e.preventDefault();
  const now = performance.now(), mag = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
  const quiet = now - lastWheel > 220;
  // A new push: after a pause, or clearly stronger than the fading momentum.
  const fresh = quiet || (mag > lastMag * 1.6 && mag > 24 && !gliding());
  lastWheel = now; lastMag = mag;
  if (fresh) wheelAcc = 0;
  if (now < wheelLock && !fresh) return;
  wheelAcc += mag;
  if (wheelAcc < 18) return; // ignore a tiny brush of the trackpad
  wheelAcc = -1e9; // one move per push
  wheelLock = now + 900;
  page(dir);
}, {passive:false});
// Touch: a swipe pages the flight; native scrolling only before/after it.
let tY = null, tDir = 0;
addEventListener('touchstart', e => { tY = e.touches.length === 1 ? e.touches[0].clientY : null; tDir = 0; }, {passive:true});
addEventListener('touchmove', e => {
  if (tY === null) return;
  const dy = tY - e.touches[0].clientY;
  if (!tDir && Math.abs(dy) > 6) tDir = Math.sign(dy);
  if (tDir && inFlight(tDir) && e.cancelable) e.preventDefault();
}, {passive:false});
addEventListener('touchend', e => {
  if (tY === null) return;
  const dy = tY - (e.changedTouches[0] ? e.changedTouches[0].clientY : tY); tY = null;
  if (Math.abs(dy) > 36 && inFlight(Math.sign(dy)) && !e.target.closest('a,button')) page(Math.sign(dy));
}, {passive:true});
addEventListener('touchcancel', () => { tY = null; }, {passive:true});
// Keys
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
  if ((e.key === ' ' || e.key === 'Spacebar') && e.target.closest && e.target.closest('button,a')) return;
  const dir = ['ArrowDown', 'PageDown', ' ', 'Spacebar'].includes(e.key) ? (e.shiftKey && e.key === ' ' ? -1 : 1) : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
  if (!dir || !inFlight(dir)) return;
  e.preventDefault();
  if (!e.repeat || !gliding()) page(dir);
});
// Anything else that leaves the page between scenes (scrollbar drag, find-in-page) settles on the nearest.
let snapT = 0;
addEventListener('scroll', () => {
  clearTimeout(snapT);
  snapT = setTimeout(() => {
    if (auto || gliding() || focus >= 0 || tY !== null) return;
    const r = rawS(), near = Math.round(r);
    if (r <= 0 || r >= LAST() || Math.abs(r - near) < .01) return;
    glide(near, 500);
  }, 260);
}, {passive:true});

/* ------------------------------------------------------------------ */
/* Pointer parallax                                                     */
/* ------------------------------------------------------------------ */
let px = 0, py = 0, tpx = 0, tpy = 0;
stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); tpx = (e.clientX - r.left) / r.width * 2 - 1; tpy = (e.clientY - r.top) / r.height * 2 - 1; });
stage.addEventListener('pointerleave', () => { tpx = tpy = 0; });

/* ------------------------------------------------------------------ */
/* Resize                                                               */
/* ------------------------------------------------------------------ */
let W = 1, H = 1;
function resize() {
  const r = stage.getBoundingClientRect(); W = r.width; H = r.height;
  renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  if (composer) { composer.setSize(W, H); composer.setPixelRatio(DPR); }
  uniforms.uScale.value = H * DPR * .028;
}
addEventListener('resize', () => { resize(); });

/* ------------------------------------------------------------------ */
/* Frame                                                                */
/* ------------------------------------------------------------------ */
const tmp = new THREE.Vector3(), camLook = new THREE.Vector3(), camGoal = new THREE.Vector3();
let running = true, raf = 0, fpsT = 0, fpsN = 0, lowFps = 0, sm = 0, lastNow = 0;
function frame(now) {
  raf = 0; if (!running) return;
  const t = now / 1000;
  uniforms.uTime.value = t;
  const sTarget = sFromScroll();
  const dt = clamp((now - (lastNow || now)) / 16.67, 0, 6); lastNow = now;
  sm = reduce ? sTarget : lerp(sm, sTarget, 1 - Math.pow(.84, dt || 1));
  const s = Math.abs(sm - sTarget) < .0005 ? sTarget : sm;
  const i = Math.min(Math.floor(s), BEATS.length - 2), f = s - i;
  setPair(i);
  const p = smooth(.22, .92, f); uniforms.uP.value = p;
  const A = BEATS[i], B = BEATS[i + 1], e = p;

  // Layout: shapes sit right of the caption on wide screens, above it on phones.
  const phone = W < 761, visH = 2 * Math.tan(THREE.MathUtils.degToRad(20)) * Math.max(5, camera.position.z), visW = visH * (W / H);
  const span = lerp(A.w || 4.4, B.w || 4.4, e); // how wide this scene is in world units
  const scale = phone ? clamp(visW * .94 / span, .32, 1) : clamp(Math.min(visW * .6 / span, visH * .8 / 3.6), .5, 1.1);
  group.scale.setScalar(lerp(group.scale.x || scale, scale, .1));
  group.position.x = lerp(group.position.x, phone ? 0 : visW * .17, .08);
  group.position.y = lerp(group.position.y, phone ? visH * .17 : 0, .08);

  // Rotation per scene, with a slow sway for brain-like scenes.
  const sway = lerp(A.sway, B.sway, e) * (reduce ? 0 : 1);
  const spin = lerp(A.spin || 0, B.spin || 0, e);
  const ry = lerp(A.ry, B.ry, e) + Math.sin(t * .32) * sway + (spin ? t * spin : 0);
  const rx = lerp(A.rx, B.rx, e) + Math.sin(t * .23) * sway * .25;
  group.rotation.y = focus >= 0 ? lerp(group.rotation.y, -.35, .05) : ry;
  group.rotation.x = focus >= 0 ? lerp(group.rotation.x, .05, .05) : rx;

  // Camera: dolly per scene, parallax, and a fly-in when an agent is focused.
  px = lerp(px, tpx, .05); py = lerp(py, tpy, .05);
  let camZ = lerp(A.cam, B.cam, e) - Math.sin(e * Math.PI) * .9;
  camGoal.set(px * .45, -py * .3, camZ); camLook.set(0, 0, 0);
  if (focus >= 0) {
    group.updateMatrixWorld();
    tmp.set(...AGENTS[focus].p).applyMatrix4(group.matrixWorld);
    camLook.copy(tmp); camGoal.set(tmp.x + px * .2, tmp.y - py * .15, tmp.z + 3.1);
  }
  camera.position.lerp(camGoal, focus >= 0 ? .06 : .12);
  camera.lookAt(camLook.lerp ? camLook : camLook);
  if (focus >= 0 && !BEATS[Math.round(s)].brain) unfocus();

  // Sparks follow the scene that is formed.
  const near = Math.round(s), wt = 1 - clamp(Math.abs(s - near) * 3, 0, 1);
  updateSparks(now, BEATS[near].sparks, wt);

  // Captions and rail.
  const cap = clamp(Math.floor(s + .42), 0, BEATS.length - 1);
  if (cap !== capOn) {
    capOn = cap;
    [...caps.children].forEach((d, k) => { d.classList.toggle('on', k === cap); d.setAttribute('aria-hidden', k === cap ? 'false' : 'true'); d.querySelectorAll('a,button').forEach((n) => { n.tabIndex = k === cap ? 0 : -1; }); });
    [...rail.children].forEach((b, k) => b.classList.toggle('on', k === cap));
    $('hint').style.opacity = cap === 0 ? 1 : 0;
    paintDims(cap);
  }
  $('prog').style.width = (s / (BEATS.length - 1) * 100) + '%';

  // 3D-anchored labels: only for the scene that is fully formed.
  group.updateMatrixWorld();
  LBL.forEach((list, k) => {
    const show = s > k - .1 && s < k + .26;
    list.forEach(L => {
      if (show) {
        tmp.copy(L.v).applyMatrix4(group.matrixWorld).project(camera);
        const x = (tmp.x + 1) / 2 * W, y = (1 - tmp.y) / 2 * H, al = L.el.dataset.a;
        const w = L.w || (L.w = L.el.offsetWidth), h = L.el.offsetHeight || 24;
        // keep labels on screen and clear of the chapter rail
        let left = al === 'l' ? x : al === 'r' ? x - w : x - w / 2;
        left = clamp(left, 8, W - w - (W < 761 ? 26 : 46));
        L.el.style.transform = `translate(${left.toFixed(1)}px,${(y - h / 2).toFixed(1)}px)`;
      }
      if (show !== L.on) { L.on = show; L.el.classList.toggle('on', show); }
    });
  });

  if (composer && useBloom) composer.render(); else renderer.render(scene, camera);

  // If frames are slow on this device, drop the glow pass and resolution.
  fpsN++; if (!fpsT) fpsT = now;
  if (now - fpsT > 2000) {
    const fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now;
    if (fps < 34 && !document.hidden) { lowFps++; if (lowFps === 2 && useBloom) { useBloom = false; } else if (lowFps === 4 && DPR > 1) { DPR = 1; renderer.setPixelRatio(1); resize(); } }
  }
  raf = requestAnimationFrame(frame);
}
function start() { if (!raf && running) { lastNow = 0; raf = requestAnimationFrame(frame); } }
document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) start(); else stopAuto(); });
new IntersectionObserver(es => { running = es[0].isIntersecting && !document.hidden; if (running) start(); }, {threshold:0}).observe(stage);

/* ------------------------------------------------------------------ */
/* Boot                                                                 */
/* ------------------------------------------------------------------ */
async function boot() {
  sizeFilm(); resize();
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2000))]); } catch (e) {}
  const msgs = ['Waking the agents', 'Folding the cortex', 'Reading the ticket', 'Tracing the failure'];
  // Build the first scenes, start flying, then build the rest in the background.
  const first = Math.min(BEATS.length, Math.max(3, Math.floor(sFromScroll()) + 2));
  for (let i = 0; i < first; i++) {
    $('loadTxt').textContent = msgs[Math.min(msgs.length - 1, i)];
    DATA.push(fit(BEATS[i].make()));
    await new Promise(r => setTimeout(r, 0));
  }
  buildLabels();
  sm = sFromScroll(); pair = -1;
  (async () => {
    for (let i = DATA.length; i < BEATS.length; i++) {
      await new Promise(r => (window.requestIdleCallback || setTimeout)(r, {timeout:200}));
      DATA.push(fit(BEATS[i].make())); buildLabels(i); pair = -1;
    }
  })();
  addEventListener('scroll', () => start(), {passive:true});
  window.__liveOk = true;
  window.__live = {get bloom(){ return useBloom; }, get dpr(){ return DPR; }, N};
  start();
  setTimeout(() => $('loader').classList.add('done'), 250);
}
boot();
