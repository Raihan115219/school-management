/* EduCore — reusable UI building blocks */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc } = U;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reducedMotion = () => (EC.motion ? EC.motion.off() : window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const icon = (name) => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };

  /* ---------- Small components ---------- */
  const TONES = {
    Active: 'green', Paid: 'green', Present: 'green', Approved: 'green', Published: 'green', Confirmed: 'green', 'On Route': 'green', Available: 'green', Returned: 'green', Pass: 'green',
    Partial: 'blue', Leave: 'blue', 'Under Review': 'blue', Scheduled: 'blue', Issued: 'blue',
    Pending: 'amber', Late: 'amber', Draft: 'amber', 'On Leave': 'amber', Planning: 'amber', Maintenance: 'amber',
    Overdue: 'red', Absent: 'red', Rejected: 'red', Fail: 'red', 'Out of stock': 'red',
    Inactive: 'gray', Archived: 'gray'
  };
  const badge = (label, tone) => `<span class="badge tone-${tone || TONES[label] || 'gray'}">${esc(label)}</span>`;

  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const avatar = (name, large) => `<span class="avatar avatar-${U.hash(String(name)) % 5}${large ? ' lg' : ''}" aria-hidden="true">${esc(initials(name))}</span>`;
  const person = (name, sub, action, id) => `<span class="person">${avatar(name)}<span>${action ? `<button class="name-btn" data-action="${action}" data-id="${esc(id)}">${esc(name)}</button>` : `<strong>${esc(name)}</strong>`}${sub ? `<small>${esc(sub)}</small>` : ''}</span></span>`;

  const header = (title, subtitle, actions = '', crumbs = '') => `
    <div class="page-head">
      <div>${crumbs ? `<div class="crumbs">${esc(crumbs)}</div>` : ''}<h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
      <div class="page-actions">${actions}</div>
    </div>`;

  const button = (label, action, { variant = 'secondary', iconName, data = {}, small } = {}) => {
    const attrs = Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
    return `<button type="button" class="btn btn-${variant}${small ? ' btn-sm' : ''}" data-action="${action}" ${attrs}>${iconName ? icon(iconName) : ''}<span>${esc(label)}</span></button>`;
  };
  const iconButton = (label, iconName, action, id, extra = '') => `<button type="button" class="icon-btn sm ${extra}" data-action="${action}" data-id="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}">${icon(iconName)}</button>`;

  const trend = (value, suffix = '%') => `<span class="trend ${value >= 0 ? 'up' : 'down'}">${icon(value >= 0 ? 'arrow-up-right' : 'arrow-down-right')}${Math.abs(value)}${suffix}</span>`;

  const stat = ({ label, value, sub = '', iconName, tone = 'teal', href }) => {
    const tag = href ? 'a' : 'div';
    return `<${tag} class="card stat"${href ? ` href="${href}"` : ''}>
      <div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="chip-icon tone-${tone}">${icon(iconName)}</span></div>
      <div class="stat-value">${esc(value)}</div>
      <div class="stat-sub">${sub}</div>
    </${tag}>`;
  };
  const stats = (items, extra = '') => `<div class="stats ${extra}">${items.map(stat).join('')}</div>`;

  const card = (title, body, { span = '', action = '', sub = '' } = {}) => `
    <section class="card card-pad ${span}">
      <div class="card-head"><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${action}</div>
      ${body}
    </section>`;

  const empty = (title, text, iconName = 'inbox', cta = '') => `<div class="empty">${icon(iconName)}<strong>${esc(title)}</strong><span>${esc(text)}</span>${cta ? `<div>${cta}</div>` : ''}</div>`;

  const details = (pairs) => `<dl class="dl">${pairs.map(([k, v, raw]) => `<div><dt>${esc(k)}</dt><dd>${raw ? v : esc(v || '—')}</dd></div>`).join('')}</dl>`;

  /* ---------- Toasts ---------- */
  function toast(title, message = '', type = 'success') {
    const map = { success: ['check', 'green'], error: ['x-circle', 'red'], warning: ['triangle-alert', 'amber'], info: ['info', 'blue'] };
    const [ic, tone] = map[type] || map.info;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="chip-icon tone-${tone}">${icon(ic)}</span><div><strong>${esc(title)}</strong><p>${esc(message)}</p></div><button class="icon-btn sm" aria-label="Dismiss notification">${icon('x')}</button>`;
    const host = $('#toasts');
    host.appendChild(el);
    while (host.children.length > 3) host.firstChild.remove();
    icons();
    const close = () => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    };
    el.querySelector('button').addEventListener('click', close);
    let left = 4200;
    let since = Date.now();
    let timer = setTimeout(close, left);
    el.addEventListener('mouseenter', () => { clearTimeout(timer); left -= Date.now() - since; });
    el.addEventListener('mouseleave', () => { since = Date.now(); timer = setTimeout(close, Math.max(800, left)); });
  }

  /* ---------- Modals ---------- */
  const stack = [];
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function modal({ title, subtitle = '', body = '', actions = [], size = '', onMount, guard }) {
    const opener = document.activeElement;
    const layer = document.createElement('div');
    const titleId = `modal-title-${stack.length}-${Date.now()}`;
    layer.className = 'modal-layer';
    layer.innerHTML = `
      <div class="modal ${size}" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1">
        <div class="modal-head"><div><h2 id="${titleId}">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
          <button type="button" class="icon-btn sm" data-close aria-label="Close dialog">${icon('x')}</button></div>
        <div class="modal-body">${body}</div>
        ${actions.length ? `<div class="modal-foot">${actions.map((a, i) => `<button type="button" class="btn btn-${a.variant || 'secondary'}" data-modal-action="${i}">${a.icon ? icon(a.icon) : ''}<span>${esc(a.label)}</span></button>`).join('')}</div>` : ''}
      </div>`;
    let closed = false;
    const entry = { layer, close, dismiss };
    /* Escape and backdrop clicks must not throw away a half-filled form. */
    function dismiss() {
      if (!guard || !guard()) return close();
      const box = layer.querySelector('.modal');
      box.classList.remove('shake');
      void box.offsetWidth;
      box.classList.add('shake');
      toast('You have unsaved details', 'Save them, or press Cancel to discard.', 'warning');
      return undefined;
    }
    function close() {
      if (closed) return;
      closed = true;
      stack.splice(stack.indexOf(entry), 1);
      layer.classList.add('closing');
      setTimeout(() => layer.remove(), reducedMotion() ? 0 : 190);
      if (!stack.length) document.body.classList.remove('modal-open');
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    }
    layer.addEventListener('mousedown', (e) => { if (e.target === layer) dismiss(); });
    layer.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return close();
      const btn = e.target.closest('[data-modal-action]');
      if (btn) {
        const action = actions[+btn.dataset.modalAction];
        if (action.onClick) {
          if (action.onClick(layer, close) !== false) close();
        } else close();
      }
    });
    $('#modalRoot').appendChild(layer);
    stack.push(entry);
    document.body.classList.add('modal-open');
    icons();
    if (onMount) onMount(layer, close);
    const first = layer.querySelector('.modal-body input:not([readonly]), .modal-body select, .modal-body textarea') || layer.querySelector('.modal');
    if (first) first.focus({ preventScroll: true });
    return { el: layer, close };
  }

  document.addEventListener('keydown', (e) => {
    const top = stack[stack.length - 1];
    if (!top) return;
    if (e.key === 'Escape') { e.preventDefault(); top.dismiss(); }
    if (e.key === 'Tab') {
      const items = $$(FOCUSABLE, top.layer).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!top.layer.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  const closeModals = () => stack.slice().forEach((m) => m.close());

  const confirm = ({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm }) => modal({
    title, size: 'sm', body: `<p>${esc(message)}</p>`,
    actions: [{ label: 'Cancel' }, { label: confirmLabel, variant: danger ? 'danger' : 'primary', onClick: () => { onConfirm(); } }]
  });

  /* ---------- Forms ---------- */
  function fieldHTML(f, value) {
    const id = `f-${f.name}`;
    const v = value == null ? (f.value == null ? '' : f.value) : value;
    const common = `id="${id}" name="${f.name}" class="input" ${f.required ? 'aria-required="true"' : ''} ${f.readonly ? 'readonly tabindex="-1"' : ''}`;
    let control;
    if (f.type === 'select') {
      control = `<select ${common}>${f.placeholder ? `<option value="">${esc(f.placeholder)}</option>` : ''}${(f.options || []).map((o) => {
        const [val, label] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
      }).join('')}</select>`;
    } else if (f.type === 'textarea') {
      control = `<textarea ${common} rows="${f.rows || 3}" maxlength="${f.maxlength || 600}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    } else {
      control = `<input ${common} type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} maxlength="${f.maxlength || 120}" autocomplete="off">`;
    }
    return `<div class="field${f.full ? ' full' : ''}" data-field="${f.name}"><label for="${id}">${esc(f.label)}${f.required ? ' <em aria-hidden="true">*</em>' : ''}</label>${control}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}<span class="error" id="${id}-error" hidden></span></div>`;
  }
  const fields = (defs, values = {}) => defs.map((f) => fieldHTML(f, values[f.name])).join('');

  function setError(form, name, message) {
    const wrap = form.querySelector(`[data-field="${name}"]`);
    if (!wrap) return;
    wrap.classList.toggle('invalid', !!message);
    const err = wrap.querySelector('.error');
    err.textContent = message || '';
    err.hidden = !message;
    const control = wrap.querySelector('.input');
    if (control) {
      control.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (message) control.setAttribute('aria-describedby', err.id);
    }
  }

  /** Validates a form against its field definitions; returns values or null. */
  function readForm(form, defs) {
    const values = {};
    defs.forEach((f) => {
      const el = form.querySelector(`[name="${f.name}"]`);
      values[f.name] = el ? el.value.trim() : '';
    });
    let firstBad = null;
    defs.forEach((f) => {
      const v = values[f.name];
      let message = '';
      if (f.required && !v) message = `${f.label} is required.`;
      else if (v && f.type === 'number') {
        const n = Number(v);
        if (!Number.isFinite(n)) message = 'Enter a valid number.';
        else if (f.min != null && n < f.min) message = `Must be at least ${f.min}.`;
        else if (f.max != null && n > f.max) message = `Cannot be more than ${f.max}.`;
        else if (f.integer && !Number.isInteger(n)) message = 'Enter a whole number.';
      } else if (v && f.type === 'tel' && !/^(\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}$/.test(v)) message = 'Use an Indian mobile number, e.g. +91 98765 43210.';
      else if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) message = 'Enter a valid email address.';
      if (!message && f.validate) message = f.validate(v, values) || '';
      setError(form, f.name, message);
      if (message && !firstBad) firstBad = f.name;
      if (!message && f.type === 'number' && v !== '') values[f.name] = Number(v);
    });
    if (firstBad) {
      const el = form.querySelector(`[name="${firstBad}"]`);
      if (el) el.focus();
      toast('Please check the form', 'Some fields need your attention.', 'error');
      return null;
    }
    return values;
  }

  function formModal({ title, subtitle, defs, values = {}, submitLabel = 'Save', size = '', onSubmit, onMount, extra = '' }) {
    let submit;
    let dirty = false;
    return modal({
      title, subtitle, size,
      guard: () => dirty,
      body: `<form novalidate><div class="form-grid">${fields(defs, values)}${extra}</div><button type="submit" hidden></button></form>`,
      actions: [{ label: 'Cancel' }, { label: submitLabel, variant: 'primary', icon: 'check', onClick: (layer, close) => { submit(layer, close); return false; } }],
      onMount: (layer, close) => {
        const form = layer.querySelector('form');
        submit = () => {
          const data = readForm(form, defs);
          if (data && onSubmit(data, form) !== false) close();
        };
        form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
        form.addEventListener('input', (e) => { if (e.target.name) { dirty = true; setError(form, e.target.name, ''); } });
        if (onMount) onMount(form, close);
      }
    });
  }

  /* ---------- List view: filters + sortable, paginated table ---------- */
  function listView(host, config) {
    const { columns, source, filters = [], pageSize = 10, noun = 'records', emptyTitle = 'Nothing matches', emptyText = 'Try a different search or clear the filters.' } = config;
    const state = config.state;
    state.filters = state.filters || {};
    state.page = state.page || 1;
    if (!state.sort && config.sort) state.sort = Object.assign({}, config.sort);
    const searchable = config.search;

    const sortable = columns.filter((c) => c.sort);
    const sortOptions = sortable.flatMap((c) => [[`${c.key}:asc`, `${c.label} ↑`], [`${c.key}:desc`, `${c.label} ↓`]]);

    host.innerHTML = `
      <div class="toolbar">
        ${searchable ? `<div class="filter-search">${icon('search')}<input type="search" class="input" data-filter="q" placeholder="${esc(config.searchPlaceholder || 'Search…')}" aria-label="Search ${esc(noun)}" value="${esc(state.filters.q || '')}"></div>` : ''}
        ${filters.map((f) => f.type === 'date'
          ? `<input type="date" class="input filter" data-filter="${f.key}" aria-label="${esc(f.label)}" title="${esc(f.label)}" value="${esc(state.filters[f.key] || '')}">`
          : `<select class="input filter" data-filter="${f.key}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: All</option>${f.options.map((o) => {
            const [val, label] = Array.isArray(o) ? o : [o, o];
            return `<option value="${esc(val)}"${state.filters[f.key] === String(val) ? ' selected' : ''}>${esc(label)}</option>`;
          }).join('')}</select>`).join('')}
        ${sortOptions.length ? `<select class="input filter mobile-sort" data-sort-select aria-label="Sort by"><option value="">Sort by…</option>${sortOptions.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>` : ''}
        ${(filters.length || searchable) ? `<button type="button" class="btn btn-ghost btn-sm" data-clear>${icon('rotate-ccw')}<span>Clear</span></button>` : ''}
      </div>
      <div data-table></div>`;

    const tableHost = host.querySelector('[data-table]');

    function rows() {
      const q = (state.filters.q || '').toLowerCase().trim();
      let out = source().filter((row) => {
        if (q && !searchable(row).toLowerCase().includes(q)) return false;
        return filters.every((f) => {
          const v = state.filters[f.key];
          return !v || (f.match ? f.match(row, v) : String(row[f.key]) === v);
        });
      });
      if (state.sort) {
        const col = columns.find((c) => c.key === state.sort.key);
        if (col && col.sort) {
          const dir = state.sort.dir === 'desc' ? -1 : 1;
          out = out.map((row) => [col.sort(row), row]).sort((a, b) => (typeof a[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]))) * dir).map((p) => p[1]);
        }
      }
      return out;
    }

    function markFilters() {
      let active = false;
      $$('[data-filter]', host).forEach((el) => {
        const on = !!state.filters[el.dataset.filter];
        active = active || on;
        el.classList.toggle('is-set', on && el.dataset.filter !== 'q');
      });
      const clear = host.querySelector('[data-clear]');
      if (clear) clear.hidden = !active;
    }

    function draw() {
      markFilters();
      const all = rows();
      const pages = Math.max(1, Math.ceil(all.length / pageSize));
      state.page = Math.min(state.page, pages);
      const start = (state.page - 1) * pageSize;
      const slice = all.slice(start, start + pageSize);
      if (!all.length) {
        tableHost.innerHTML = empty(emptyTitle, emptyText, 'search-x');
      } else {
        const nums = [...new Set([1, state.page - 1, state.page, state.page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
        tableHost.innerHTML = `
          <div class="table-wrap"><table class="data stack">
            <thead><tr>${columns.map((c) => {
              const active = state.sort && state.sort.key === c.key;
              const aria = c.sort ? ` aria-sort="${active ? (state.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"` : '';
              return `<th scope="col" class="${c.cls || ''}"${aria}>${c.sort ? `<button type="button" data-sort="${c.key}">${esc(c.label)}${icon(active ? (state.sort.dir === 'asc' ? 'chevron-up' : 'chevron-down') : 'chevrons-up-down')}</button>` : esc(c.label)}</th>`;
            }).join('')}</tr></thead>
            <tbody>${slice.map((row) => `<tr>${columns.map((c) => `<td class="${c.cls || ''}" data-label="${esc(c.label)}">${c.render ? c.render(row) : `<span>${esc(row[c.key])}</span>`}</td>`).join('')}</tr>`).join('')}</tbody>
          </table></div>
          <div class="pager">
            <span>Showing <b>${U.num(start + 1)}–${U.num(start + slice.length)}</b> of <b>${U.num(all.length)}</b> ${esc(noun)}</span>
            <nav class="pager-btns" aria-label="Pagination">
              <button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''} aria-label="Previous page">${icon('chevron-left')}</button>
              ${nums.map((p, i) => `${i && p - nums[i - 1] > 1 ? '<span>…</span>' : ''}<button type="button" data-page="${p}" ${p === state.page ? 'aria-current="page"' : ''}>${U.num(p)}</button>`).join('')}
              <button type="button" data-page="${state.page + 1}" ${state.page === pages ? 'disabled' : ''} aria-label="Next page">${icon('chevron-right')}</button>
            </nav>
          </div>`;
      }
      const wrap = tableHost.querySelector('.table-wrap');
      if (wrap && wrap.scrollWidth > wrap.clientWidth + 2) wrap.insertAdjacentHTML('beforebegin', `<div class="scroll-hint">Scroll sideways to see all columns ${icon('move-horizontal')}</div>`);
      icons();
    }

    let timer;
    const onFilter = (e) => {
      const key = e.target.dataset.filter;
      if (key) {
        if ((state.filters[key] || '') === e.target.value) return;
        state.filters[key] = e.target.value;
        state.page = 1;
        clearTimeout(timer);
        if (key === 'q') timer = setTimeout(draw, 140);
        else draw();
      } else if (e.target.matches('[data-sort-select]') && e.target.value) {
        const [k, dir] = e.target.value.split(':');
        state.sort = { key: k, dir };
        state.page = 1;
        draw();
      }
    };
    host.oninput = onFilter;
    host.onchange = onFilter;
    host.onclick = (e) => {
      const sortBtn = e.target.closest('[data-sort]');
      const pageBtn = e.target.closest('[data-page]');
      if (sortBtn) {
        const key = sortBtn.dataset.sort;
        state.sort = { key, dir: state.sort && state.sort.key === key && state.sort.dir === 'asc' ? 'desc' : 'asc' };
        draw();
        const again = tableHost.querySelector(`[data-sort="${key}"]`);
        if (again) again.focus();
      } else if (pageBtn && !pageBtn.disabled) {
        state.page = +pageBtn.dataset.page;
        draw();
      } else if (e.target.closest('[data-clear]')) {
        state.filters = {};
        state.page = 1;
        $$('[data-filter]', host).forEach((el) => { el.value = ''; });
        draw();
      }
    };
    draw();
    return { draw, rows };
  }

  /* ---------- Tabs ---------- */
  const tabs = (items, active, action) => `<div class="tabs" role="tablist">${items.map(([key, label]) => `<button type="button" role="tab" aria-selected="${key === active}" data-action="${action}" data-tab="${key}">${esc(label)}</button>`).join('')}</div>`;

  /* ---------- Charts ---------- */
  let charts = [];
  let watchers = [];
  const PALETTE = ['#0F766E', '#2563EB', '#D97706', '#7C6BD6', '#0EA5A4', '#9CA3AF'];

  function chart(canvas, config) {
    if (!canvas) return null;
    if (!window.Chart) {
      canvas.parentElement.innerHTML = empty('Chart unavailable', 'The chart library could not be loaded. Check your internet connection.', 'wifi-off');
      icons();
      return null;
    }
    const Chart = window.Chart;
    Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    Chart.defaults.font.size = 11.5;
    Chart.defaults.color = '#6B7280';
    const isRound = config.type === 'doughnut';
    const motion = {
      duration: 950, easing: 'easeOutQuart',
      delay: (c) => (c.type === 'data' && c.mode === 'default' ? c.dataIndex * 55 + c.datasetIndex * 90 : 0)
    };
    const options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: reducedMotion() ? false : motion }, config.options);
    options.plugins = Object.assign({}, options.plugins);
    options.plugins.tooltip = Object.assign({ backgroundColor: '#111827', padding: 10, cornerRadius: 10, boxPadding: 4, usePointStyle: true }, options.plugins.tooltip);
    options.plugins.legend = Object.assign({ display: false, position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 14 } }, options.plugins.legend);
    if (!isRound) {
      options.interaction = options.interaction || { mode: 'index', intersect: false };
      const horizontal = options.indexAxis === 'y';
      const category = { grid: { display: false }, border: { display: false }, ticks: { maxRotation: 0, autoSkip: true } };
      const value = { beginAtZero: true, grid: { color: '#EEF1F4' }, border: { display: false } };
      const scales = options.scales || {};
      const x = Object.assign({}, horizontal ? value : category, scales.x);
      const y = Object.assign({}, horizontal ? category : value, scales.y);
      options.scales = { x, y };
    }
    const create = () => charts.push(new Chart(canvas, Object.assign({}, config, { options })));
    if (!reducedMotion() && 'IntersectionObserver' in window && canvas.getBoundingClientRect().top > window.innerHeight - 60) {
      const watcher = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        watcher.disconnect();
        create();
      }, { threshold: 0.2 });
      watcher.observe(canvas);
      watchers.push(watcher);
    } else create();
    return null;
  }
  const destroyCharts = () => {
    watchers.forEach((w) => w.disconnect());
    watchers = [];
    charts.forEach((c) => c.destroy());
    charts = [];
  };
  const moneyAxis = { ticks: { callback: (v) => U.money(v, { compact: true }) } };
  const moneyTip = { callbacks: { label: (c) => ` ${c.dataset.label || c.label}: ${U.money(c.raw)}` } };
  const chartBox = (id, label, cls = '') => `<div class="chart-box ${cls}"><canvas id="${id}" role="img" aria-label="${esc(label)}"></canvas></div>`;
  const donut = (id, label, value, caption) => `<div class="chart-box sm"><canvas id="${id}" role="img" aria-label="${esc(label)}"></canvas><div class="donut-center"><strong>${esc(value)}</strong><span>${esc(caption)}</span></div></div>`;
  const legend = (labels, values) => `<ul class="legend">${labels.map((l, i) => `<li><i style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(l)}<b>${esc(values[i])}</b></li>`).join('')}</ul>`;
  const donutConfig = (labels, data, tooltip) => ({
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: PALETTE, borderWidth: 3, borderColor: '#fff', borderRadius: 4, hoverOffset: 4 }] },
    options: { cutout: '74%', layout: { padding: 4 }, plugins: { tooltip: tooltip || {} } }
  });

  EC.ui = { $, $$, icon, icons, badge, avatar, person, header, button, iconButton, trend, stat, stats, card, empty, details, toast, modal, closeModals, confirm, fields, setError, readForm, formModal, listView, tabs, chart, destroyCharts, chartBox, donut, donutConfig, legend, moneyAxis, moneyTip, PALETTE, reducedMotion };
})(window.EC);
