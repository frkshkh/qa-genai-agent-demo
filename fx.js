/* QA GenAI Agent · visual effects for the guided demo.
 * Kept apart from app.js so the autopilot logic stays as tested.
 * - BrainField: a particle brain drawn on a 2D canvas (landing background + Cortex step)
 * - onBlock: small "moments" when a box lights up (red flash, toast, count-ups)
 * Sample data only. */
(function () {
  'use strict';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = {
    generate: '#38bdf8', 'code-review': '#f472b6', knowledge: '#a78bfa',
    cua: '#2dd4bf', mcp: '#fbbf24', learning: '#34d399',
  };
  // Same outline as the Cortex SVG (viewBox 0 0 360 180), so both line up.
  const BRAIN_D = 'M42 98C38 58 82 22 142 20C172 4 228 8 252 26C300 28 336 58 332 96C338 120 318 134 300 134C304 160 266 172 238 156C224 166 204 160 196 148C160 170 108 162 104 138C70 140 44 124 42 98Z';
  const HUB = { x: 190, y: 98 };
  const VB = { w: 360, h: 180 };
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

  class BrainField {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{agents:Array<{id:string,x:number,y:number}>, count?:number, mode?:'bg'|'cortex', getLit?:()=>string[], alpha?:number}} o
     */
    constructor(canvas, o) {
      this.c = canvas; this.ctx = canvas.getContext('2d');
      this.agents = (o.agents || []).map((a) => ({ ...a, rgb: rgb(COLORS[a.id] || '#38bdf8') }));
      this.mode = o.mode || 'cortex';
      this.getLit = o.getLit || (() => []);
      this.alpha = o.alpha ?? 1;
      this.count = o.count || 700;
      this.sparks = []; this.lastSpark = 0; this.cycle = 0; this.cycleAt = 0;
      this.mx = 0; this.my = 0; this.tmx = 0; this.tmy = 0;
      this.raf = 0; this.visible = true; this.dead = false;
      this.path = new Path2D(BRAIN_D);
      this.sample();
      this.resize = this.resize.bind(this); this.frame = this.frame.bind(this);
      this.ro = window.ResizeObserver ? new ResizeObserver(this.resize) : null;
      if (this.ro) this.ro.observe(canvas); else window.addEventListener('resize', this.resize);
      this.io = window.IntersectionObserver ? new IntersectionObserver((es) => { this.visible = es[0].isIntersecting; this.kick(); }) : null;
      if (this.io) this.io.observe(canvas);
      this.onVis = () => this.kick(); document.addEventListener('visibilitychange', this.onVis);
      if (this.mode === 'bg') {
        this.onMove = (e) => { this.tmx = e.clientX / innerWidth - 0.5; this.tmy = e.clientY / innerHeight - 0.5; };
        window.addEventListener('pointermove', this.onMove, { passive: true });
      }
      this.resize();
    }
    /** Fill the outline with particles, denser near the edge and on the folds. */
    sample() {
      const oc = document.createElement('canvas'); oc.width = VB.w; oc.height = VB.h;
      const x = oc.getContext('2d'); const pts = []; let guard = 0;
      while (pts.length < this.count && guard++ < this.count * 30) {
        const px = 36 + Math.random() * 300, py = 4 + Math.random() * 172;
        if (!x.isPointInPath(this.path, px, py)) continue;
        // keep more points near folds and edges for a textured look
        const fold = Math.abs(Math.sin(px * 0.11 + Math.sin(py * 0.09) * 2) * Math.cos(py * 0.12 + px * 0.03));
        const edge = x.isPointInPath(this.path, px + 7, py) && x.isPointInPath(this.path, px - 7, py) && x.isPointInPath(this.path, px, py + 7) && x.isPointInPath(this.path, px, py - 7) ? 0 : 1;
        if (Math.random() > 0.22 + 0.55 * fold + 0.6 * edge) continue;
        pts.push({ hx: px, hy: py, ph: Math.random() * 6.28, s: Math.random() < 0.06 ? 1.9 : 0.8 + Math.random() * 0.7, edge });
      }
      this.pts = pts;
    }
    resize() {
      const r = this.c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width || !r.height) return;
      this.W = r.width; this.H = r.height;
      this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
      this.ctx.setTransform(d, 0, 0, d, 0, 0);
      // Same placement as an SVG with the default "xMidYMid meet".
      const k = Math.min(this.W / VB.w, this.H / VB.h);
      this.k = k; this.ox = (this.W - VB.w * k) / 2; this.oy = (this.H - VB.h * k) / 2;
      this.kick();
    }
    kick() {
      if (this.dead) return;
      if (reduce) { this.draw(performance.now()); return; }
      if (!this.raf && this.visible && !document.hidden) this.raf = requestAnimationFrame(this.frame);
    }
    lit(now) {
      if (this.mode !== 'bg') return this.getLit();
      // Landing: light one agent after another.
      if (now - this.cycleAt > 1700) { this.cycleAt = now; this.cycle = (this.cycle + 1) % Math.max(1, this.agents.length); }
      return this.agents.length ? [this.agents[this.cycle].id] : [];
    }
    spark(now, lit) {
      const gap = this.mode === 'bg' ? 420 : 300;
      if (reduce || now - this.lastSpark < gap || !this.agents.length) return;
      this.lastSpark = now;
      const pool = lit.length ? this.agents.filter((a) => lit.includes(a.id)) : this.agents;
      const to = pool[Math.floor(Math.random() * pool.length)];
      const out = Math.random() < 0.5;
      this.sparks.push({ a: out ? HUB : to, b: out ? to : HUB, t0: now, dur: 900 + Math.random() * 400, rgb: to.rgb });
    }
    frame(now) {
      this.raf = 0;
      if (this.dead || !this.visible || document.hidden) return;
      this.draw(now);
      this.raf = requestAnimationFrame(this.frame);
    }
    draw(now) {
      const g = this.ctx, k = this.k, t = now / 1000;
      if (!this.W) return;
      g.clearRect(0, 0, this.W, this.H);
      this.mx += (this.tmx - this.mx) * 0.05; this.my += (this.tmy - this.my) * 0.05;
      const lit = this.lit(now), litA = this.agents.filter((a) => lit.includes(a.id));
      const breathe = this.mode === 'bg' ? 1 + Math.sin(t * 0.6) * 0.012 : 1;
      const cx = VB.w / 2, cy = VB.h / 2;
      const X = (x) => this.ox + (cx + (x - cx) * breathe) * k + this.mx * 18;
      const Y = (y) => this.oy + (cy + (y - cy) * breathe) * k + this.my * 12;
      g.globalCompositeOperation = 'lighter';
      for (const p of this.pts) {
        const x = p.hx + Math.sin(t * 0.9 + p.ph) * 0.8, y = p.hy + Math.cos(t * 0.8 + p.ph) * 0.8;
        let r = 70, gg = 120, b = 210, a = (p.edge ? 0.55 : 0.32);
        for (const ag of litA) {
          const d = Math.hypot(x - ag.x, y - ag.y);
          if (d < 58) { const w = Math.pow(1 - d / 58, 1.4); r += (ag.rgb[0] - r) * w; gg += (ag.rgb[1] - gg) * w; b += (ag.rgb[2] - b) * w; a += w * 0.6; }
        }
        a *= (0.75 + 0.25 * Math.sin(t * 2 + p.ph * 3)) * this.alpha;
        g.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${Math.min(1, a).toFixed(3)})`;
        const s = p.s * Math.max(1, k * 0.9);
        g.fillRect(X(x) - s / 2, Y(y) - s / 2, s, s);
      }
      // Glow under each lit agent.
      for (const ag of litA) {
        const R = 34 * k, gr = g.createRadialGradient(X(ag.x), Y(ag.y), 0, X(ag.x), Y(ag.y), R);
        gr.addColorStop(0, `rgba(${ag.rgb.join(',')},${0.35 * this.alpha})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(X(ag.x), Y(ag.y), R, 0, 7); g.fill();
      }
      // Signals between the hub and the agents, along the same bend as the SVG spokes.
      this.spark(now, lit);
      this.sparks = this.sparks.filter((s) => {
        const u = (now - s.t0) / s.dur; if (u >= 1) return false;
        const bx = (s.a.x + s.b.x) / 2, by = Math.min(s.a.y, s.b.y) - 18;
        for (let i = 0; i < 7; i++) {
          const v = u - i * 0.03; if (v < 0) break;
          const px = (1 - v) * (1 - v) * s.a.x + 2 * (1 - v) * v * bx + v * v * s.b.x;
          const py = (1 - v) * (1 - v) * s.a.y + 2 * (1 - v) * v * by + v * v * s.b.y;
          const f = (1 - i / 7) * this.alpha, rad = (i ? 1.6 : 3) * Math.max(1, k * 0.8);
          g.fillStyle = `rgba(${s.rgb.map((c) => Math.min(255, c + 60)).join(',')},${(0.9 * f).toFixed(3)})`;
          g.beginPath(); g.arc(X(px), Y(py), rad, 0, 7); g.fill();
        }
        return true;
      });
      g.globalCompositeOperation = 'source-over';
    }
    destroy() {
      this.dead = true; cancelAnimationFrame(this.raf);
      if (this.ro) this.ro.disconnect(); else window.removeEventListener('resize', this.resize);
      if (this.io) this.io.disconnect();
      document.removeEventListener('visibilitychange', this.onVis);
      if (this.onMove) window.removeEventListener('pointermove', this.onMove);
    }
  }

  /* ---------- Moments ---------- */
  function countTo(node, from, to, ms, fmt) {
    if (!node) return;
    const set = (v) => { node.textContent = fmt ? fmt(v) : String(v); };
    if (reduce) { set(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - u, 3);
      set(Math.round(from + (to - from) * e));
      if (u < 1 && node.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** Called by the autopilot every time a box lights up. */
  function onBlock(node) {
    if (!node || node.dataset.fxDone) return;
    // Code review: a High finding flashes red.
    if (node.matches('.bug-line') && node.querySelector('.pill.high')) {
      node.dataset.fxDone = '1'; node.classList.add('fx-flash');
    }
    // Browser run: the failed case shows the green toast, then the red total.
    if (node.matches('.cua-steps li.fail-row')) {
      node.dataset.fxDone = '1';
      const toast = document.createElement('span');
      toast.className = 'fx-toast'; toast.setAttribute('aria-hidden', 'true'); toast.textContent = '✓ Gift wrap added';
      node.appendChild(toast);
      setTimeout(() => node.classList.add('fx-fail'), reduce ? 0 : 900);
    }
    // De-dupe: the "After" count rolls down from the "Before" count.
    if (node.matches('.pill-row') && node.closest('.stage-inner') && node.dataset.fxDedupe) {
      node.dataset.fxDone = '1';
      const after = node.querySelector('[data-fx-count]');
      if (after) countTo(after, +node.dataset.fxBefore, +node.dataset.fxAfter, 1400, (v) => `After ${v}`);
    }
    // Quality gate: the first score after the fix moves the orb from held to pass.
    if (node.matches('.param')) {
      const orb = node.closest('.gate')?.querySelector('.orb[data-fx-from]');
      if (orb && !orb.dataset.fxDone) {
        orb.dataset.fxDone = '1';
        const big = orb.querySelector('.big'), pillEl = orb.querySelector('.pill');
        countTo(big, +orb.dataset.fxFrom, +orb.dataset.fxTo, 1600);
        setTimeout(() => {
          orb.classList.remove('fx-held'); orb.classList.add('fx-pass');
          if (pillEl) { pillEl.textContent = 'Pass · strong'; pillEl.className = 'pill pass'; }
        }, reduce ? 0 : 1600);
      }
    }
  }

  window.QAFX = { BrainField, onBlock, countTo, COLORS, reduce };
})();
