/* Shared helpers for all three pages: data loader, escaping, reveal-on-scroll. */
(function () {
  const Q = (window.QA = window.QA || {});

  Q.esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  Q.load = (base) => fetch((base || '') + 'data/demo.json', { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error('demo.json ' + r.status);
    return r.json();
  });

  Q.step = (data, id) => data.journey.find((s) => s.id === id) || {};

  Q.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  Q.reveal = (root) => {
    const els = (root || document).querySelectorAll('.reveal:not(.in)');
    if (!('IntersectionObserver' in window) || Q.reduced) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
  };

  /* Count a number up inside an element. */
  Q.countTo = (el, from, to, ms, fmt) => {
    fmt = fmt || ((v) => String(Math.round(v)));
    if (Q.reduced) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /* The human-gate choice is shared by the guided demo and the case study (same tab session). */
  Q.gate = {
    get() { try { return sessionStorage.getItem('proto-gate') || ''; } catch (e) { return ''; } },
    set(v) { try { sessionStorage.setItem('proto-gate', v); } catch (e) {} },
  };

  /* A card that scrolls inside fades at the bottom while there is more below... */
  /* ...and shows a light arrow at its bottom edge, so a reader scrolling by hand knows to scroll the card.
     A tap on the arrow scrolls the card down; the card raises "moreclick" so the page can treat it as the
     reader scrolling. */
  Q.moreHint = (el) => {
    const wrap = document.createElement('div');
    wrap.className = 'more-wrap';
    el.parentNode.insertBefore(wrap, el); wrap.appendChild(el);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'more-btn'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
    b.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    wrap.appendChild(b);
    b.addEventListener('click', () => { el.dispatchEvent(new CustomEvent('moreclick')); el.scrollBy({ top: Math.round(el.clientHeight * 0.7), behavior: Q.reduced ? 'auto' : 'smooth' }); });
    const f = () => { const more = el.scrollTop + el.clientHeight < el.scrollHeight - 8; el.classList.toggle('more', more); wrap.classList.toggle('has-more', more); };
    el.addEventListener('scroll', f, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(f).observe(el);
    // rows slide in from below, which makes the card briefly taller: check again once they have settled
    let late = 0;
    new MutationObserver(() => { requestAnimationFrame(f); clearTimeout(late); late = setTimeout(f, 1600); }).observe(el, { childList: true, subtree: true });
    el.addEventListener('animationend', f);
    f();
    return f;
  };

  /* One header at a time. The full header scrolls away with the page; once it is gone, a slim bar
     takes its place: the logo, the heading of the card you are reading (or the page name), and the
     page links (behind a menu button on phones). Pages opt in with data-mini on their header. */
  Q.updateHead = () => {};
  Q.headBottom = () => { const h = document.querySelector('.site-head'); return h ? Math.max(0, h.getBoundingClientRect().bottom) : 0; };
  function miniHead() {
    const head = document.querySelector('.site-head[data-mini]'), brand = head && head.querySelector('.brand'), nav = head && head.querySelector('.nav');
    if (!brand || !nav) return;
    const here = nav.querySelector('[aria-current]'), pageName = here ? here.textContent.trim() : '';
    const bar = document.createElement('div');
    bar.className = 'mini-head';
    bar.innerHTML = `<div class="wrap"><a class="mini-logo" href="${brand.getAttribute('href')}" aria-label="QA GenAI Agent, top of the guided demo"><img src="${brand.querySelector('img').getAttribute('src')}" alt="" width="30" height="30" /></a>
      <div class="mini-title" aria-hidden="true"><span class="eyebrow"></span><b></b></div>
      <button class="mini-menu" type="button" aria-expanded="false" aria-controls="mini-nav" aria-label="Demo pages">☰</button>
      <nav class="mini-nav" id="mini-nav" aria-label="Demo pages">${nav.innerHTML}</nav></div>`;
    bar.inert = true;
    document.body.appendChild(bar);
    const menu = bar.querySelector('.mini-menu'), eb = bar.querySelector('.mini-title .eyebrow'), tl = bar.querySelector('.mini-title b');
    const closeMenu = () => { bar.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); };
    menu.addEventListener('click', () => { const o = !bar.classList.contains('open'); bar.classList.toggle('open', o); menu.setAttribute('aria-expanded', String(o)); });
    bar.querySelector('.mini-nav').addEventListener('click', closeMenu);
    addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
    let on = false;
    const setOn = (v) => {
      if (v === on) return;
      on = v; bar.classList.toggle('on', v); bar.inert = !v;
      if (!v) closeMenu();
      Q.updateHead();
    };
    Q.headBottom = () => (on ? bar.getBoundingClientRect().bottom : Math.max(0, head.getBoundingClientRect().bottom));
    // what covers the top of the screen once the page is scrolled down to a card: the slim bar
    Q.barH = () => bar.offsetHeight;
    // the heading of the card under the bar, once that heading has scrolled out of sight
    let raf = 0, shown = null;
    const check = () => {
      raf = 0;
      setOn(head.getBoundingClientRect().bottom < 0);
      if (!on) return;
      const hb = Q.headBottom(), probe = hb + 56;
      let hit = null;
      for (const card of document.querySelectorAll('[data-head]')) {
        const r = card.getBoundingClientRect();
        if (r.top > probe || r.bottom < probe) continue;
        const h = card.querySelector('[data-head-title]') || card.querySelector('h2, h3');
        if (h && h.textContent.trim() && h.getBoundingClientRect().bottom < Math.max(hb, r.top) + 6) hit = { card, h };
        break;
      }
      const key = hit ? hit.h.textContent.trim() : '';
      if (key === shown) return;
      shown = key;
      const e = hit && hit.card.querySelector('.eyebrow');
      eb.textContent = hit ? (e ? e.textContent.trim() : '') : 'QA GenAI Agent';
      tl.textContent = hit ? key : pageName;
      bar.classList.remove('swap'); void bar.offsetWidth; bar.classList.add('swap');
    };
    Q.updateHead = () => { if (!raf) raf = requestAnimationFrame(check); };
    // capture: scrolling inside a card does not bubble, but it does pass the window on the way down
    addEventListener('scroll', Q.updateHead, { passive: true, capture: true });
    addEventListener('resize', Q.updateHead);
    Q.updateHead();
  }

  /* Keep the screen on while a run plays (guided autopilot, 3D flight), so a phone does not dim or lock
     mid-run. Uses the Screen Wake Lock API where the browser has it; the browser drops the lock when the
     tab is hidden, so it is taken again when the tab is shown and the run is still playing. */
  let wantAwake = false, lock = null, asking = false;
  async function takeLock() {
    if (!wantAwake || lock || asking || document.hidden || !('wakeLock' in navigator)) return;
    asking = true;
    try {
      const l = await navigator.wakeLock.request('screen');
      l.addEventListener('release', () => { if (lock === l) lock = null; });
      lock = l;
      if (!wantAwake) dropLock();
    } catch (e) { lock = null; } finally { asking = false; }
  }
  function dropLock() { const l = lock; lock = null; if (l) l.release().catch(() => {}); }
  Q.awake = (on) => { wantAwake = !!on; if (wantAwake) takeLock(); else dropLock(); };
  Q.isAwake = () => !!lock;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) takeLock(); });
  // some browsers only grant the lock from a tap: retry on the next tap if a run is playing without one
  addEventListener('pointerdown', () => { if (wantAwake && !lock) takeLock(); }, { passive: true, capture: true });

  document.addEventListener('DOMContentLoaded', () => { Q.reveal(); miniHead(); });
})();
