/* EduCore — motion layer: entrances, count-ups, sliding indicators, ripples.
   Everything here is decoration: the app works the same with motion turned off. */
(function (EC) {
  'use strict';
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const off = () => media.matches || root.classList.contains('motion-off');

  const setMode = (mode) => {
    EC.db.kv.set('motion', mode);
    root.classList.toggle('motion-off', mode === 'reduced');
  };
  root.classList.toggle('motion-off', EC.db.kv.get('motion', 'full') === 'reduced');

  /* ---------- Numbers that count to their value ---------- */
  const NUMBER = /^([^\d]*)(\d[\d,]*(?:\.\d+)?)(.*)$/;
  const parse = (text) => {
    const m = String(text).trim().match(NUMBER);
    if (!m) return null;
    const decimals = (m[2].split('.')[1] || '').length;
    return { prefix: m[1], value: Number(m[2].replace(/,/g, '')), suffix: m[3], decimals };
  };

  function countTo(el, from, duration = 900) {
    const final = el.textContent;
    const target = parse(final);
    if (!target || off() || from === target.value) return;
    let start;
    let done = false;
    const finish = () => { done = true; el.textContent = final; };
    const step = (now) => {
      if (done || !el.isConnected) return;
      start = start || now;
      const t = Math.min(1, (now - start) / duration);
      if (t === 1) return finish();
      const value = from + (target.value - from) * (1 - Math.pow(1 - t, 3));
      el.textContent = target.prefix + value.toLocaleString('en-IN', { minimumFractionDigits: target.decimals, maximumFractionDigits: target.decimals }) + target.suffix;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(finish, duration + 150); // never leave a half-counted figure on screen
  }

  const figures = (scope) => Array.from(scope.querySelectorAll('.stat-value, .donut-center strong'));
  const figureKey = (el) => {
    const card = el.closest('.card');
    const label = card && card.querySelector('.stat-label, h2');
    return label ? label.textContent : '';
  };
  /** Values currently on screen, so a refresh can animate from old to new. */
  const snapshot = (scope) => new Map(figures(scope).map((el) => [figureKey(el), el.textContent]));

  /* ---------- Entrances ---------- */
  const GROUPS = '.stats > *, .cols > *, .quick-grid > *, .quick-list > *, .list > .list-row, .legend > li';
  let observer;

  function entrance(view) {
    view.classList.add('enter');
    // Drop the class afterwards so redraws inside the page don't replay the entrance.
    setTimeout(() => view.classList.remove('enter'), 1600);
    Array.from(view.children).forEach((el, i) => el.style.setProperty('--i', Math.min(i, 7)));
    view.querySelectorAll(GROUPS).forEach((el) => {
      el.style.setProperty('--i', Math.min(Array.prototype.indexOf.call(el.parentElement.children, el), 11));
    });
    // Cards further down the page rise in as they are scrolled to.
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      observer.unobserve(entry.target);
    }), { threshold: 0.08 });
    view.querySelectorAll('.cols > *, :scope > section.card').forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight) {
        el.classList.add('reveal');
        observer.observe(el);
      }
    });
  }

  /* ---------- Sliding tab highlight ---------- */
  const lastInk = {};
  function tabs(view) {
    view.querySelectorAll('.tabs').forEach((bar) => {
      const active = bar.querySelector('[aria-selected="true"]');
      if (!active || !active.offsetWidth) return;
      const key = Array.from(bar.children).map((b) => b.dataset.tab).join('|');
      const ink = document.createElement('span');
      ink.className = 'tab-ink';
      ink.setAttribute('aria-hidden', 'true');
      const place = (box) => { ink.style.width = `${box.width}px`; ink.style.transform = `translateX(${box.left}px)`; };
      const next = { left: active.offsetLeft, width: active.offsetWidth, scroll: bar.scrollLeft };
      const prev = lastInk[key];
      bar.classList.add('has-ink');
      bar.prepend(ink);
      if (prev) bar.scrollLeft = prev.scroll;
      place(prev || next);
      void ink.offsetWidth; // commit the start position before animating
      ink.classList.add('moving');
      place(next);
      if (next.left < bar.scrollLeft || next.left + next.width > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = next.left - 12;
      lastInk[key] = Object.assign(next, { scroll: bar.scrollLeft });
    });
  }

  /** Called by the router after a page has been rendered. */
  function page(view, previous) {
    if (observer) observer.disconnect();
    tabs(view);
    if (off()) return;
    if (!previous) {
      entrance(view);
      figures(view).forEach((el) => countTo(el, 0));
      return;
    }
    figures(view).forEach((el) => {
      const old = previous.get(figureKey(el));
      if (old == null || old === el.textContent) return;
      const parsed = parse(old);
      countTo(el, parsed ? parsed.value : 0, 700);
      const card = el.closest('.card');
      if (card) card.classList.add('flash');
    });
  }

  /* ---------- Sidebar highlight that glides between items ---------- */
  const nav = document.getElementById('nav');
  const ink = document.createElement('span');
  ink.className = 'nav-ink';
  ink.setAttribute('aria-hidden', 'true');
  function navInk(reveal) {
    if (!ink.isConnected) { nav.prepend(ink); nav.classList.add('has-ink'); }
    const active = nav.querySelector('.nav-link.active');
    // No highlight while the active page sits inside a closed category (icon-only mode shows every item).
    const iconOnly = root.classList.contains('sidebar-collapsed') && window.innerWidth >= 768;
    const visible = !!active && (iconOnly || !active.closest('.nav-section:not(.open)'));
    ink.style.opacity = visible ? '1' : '0';
    if (!visible) return;
    ink.style.height = `${active.offsetHeight}px`;
    ink.style.transform = `translateY(${active.offsetTop}px)`;
    if (reveal && (active.offsetTop < nav.scrollTop || active.offsetTop + active.offsetHeight > nav.scrollTop + nav.clientHeight)) {
      nav.scrollTo({ top: active.offsetTop - nav.clientHeight / 2, behavior: off() ? 'auto' : 'smooth' });
    }
  }
  /* Keeps the highlight attached while categories slide open or shut. */
  let following;
  function followNav() {
    clearTimeout(following);
    const until = performance.now() + 320;
    const step = () => { navInk(); if (performance.now() < until) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    navInk();
    following = setTimeout(() => navInk(true), 340);
  }
  if ('ResizeObserver' in window) {
    const watch = new ResizeObserver(() => navInk());
    watch.observe(nav);
    watch.observe(document.getElementById('sidebar'));
  }
  document.getElementById('sidebar').addEventListener('transitionend', () => navInk());

  /* ---------- Route progress bar ---------- */
  const bar = document.getElementById('routeProgress');
  function progress() {
    if (off()) return;
    bar.classList.remove('run');
    void bar.offsetWidth;
    bar.classList.add('run');
  }

  /* ---------- Press ripple ---------- */
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.btn, .quick, .nav-link, .tabbar > *');
    if (!el || el.disabled || off()) return;
    const box = el.getBoundingClientRect();
    const size = Math.max(box.width, box.height) * 2;
    const dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - box.left - size / 2}px;top:${e.clientY - box.top - size / 2}px`;
    el.appendChild(dot);
    setTimeout(() => dot.remove(), 600);
  });

  /* ---------- Top bar shadow and back-to-top ---------- */
  const toTop = document.getElementById('toTop');
  const onScroll = () => {
    root.classList.toggle('scrolled', window.scrollY > 8);
    toTop.classList.toggle('show', window.scrollY > 600);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  EC.actions.toTop = () => window.scrollTo({ top: 0, behavior: off() ? 'auto' : 'smooth' });
  onScroll();

  EC.motion = { off, setMode, page, snapshot, navInk, followNav, progress };
})(window.EC);
