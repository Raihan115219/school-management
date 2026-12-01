/* EduCore — application shell: navigation, router, search, global actions */
(function (EC) {
  'use strict';
  const { $, $$, icon, icons, toast } = EC.ui;
  const { esc } = EC.util;
  const root = document.documentElement;

  const HOME = ['dashboard', 'Dashboard', 'layout-dashboard'];
  const NAV = [
    ['Academic Management', [
      ['students', 'Students', 'graduation-cap'], ['staff', 'Teachers & Staff', 'users'],
      ['classes', 'Classes & Sections', 'school'], ['attendance', 'Attendance', 'calendar-check'], ['exams', 'Examinations & Results', 'file-check-2'], ['timetable', 'Timetable', 'calendar-days']
    ]],
    ['Finance', [['fees', 'Fee Management', 'wallet'], ['salary', 'Salary & Staff Records', 'banknote'], ['accounts', 'Accounts & Expenses', 'receipt']]],
    ['School Services', [['admissions', 'Online Admissions', 'user-plus'], ['transport', 'Transport Management', 'bus'], ['library', 'Library Management', 'library']]],
    ['Communication', [['notices', 'Notices & Announcements', 'megaphone'], ['reports', 'Reports & Analytics', 'bar-chart-3']]]
  ];

  const nav = $('#nav');
  const navLink = ([route, label, ic]) => `<a class="nav-link" href="#/${route}" data-route="${route}" title="${esc(label)}">${icon(ic)}<span>${esc(label)}</span></a>`;
  nav.innerHTML = navLink(HOME) + NAV.map(([group, items], i) => `
    <div class="nav-section" data-routes="${items.map((item) => item[0]).join(' ')}">
      <button type="button" class="nav-group" data-action="toggleSection" aria-expanded="false" aria-controls="navSection${i}"><span>${esc(group)}</span>${icon('chevron-down')}</button>
      <div class="nav-items" id="navSection${i}"><div>${items.map(navLink).join('')}</div></div>
    </div>`).join('');

  /* Opening a category closes the others, so the menu stays short.
     On first load the first category is open, plus the current page's if it lives elsewhere. */
  const sections = $$('.nav-section', nav);
  let firstLoad = true;
  const setSection = (section, open) => {
    section.classList.toggle('open', open);
    $('.nav-group', section).setAttribute('aria-expanded', String(open));
  };
  const openSection = (target) => sections.forEach((section) => setSection(section, section === target));
  function showRouteSection(name) {
    const owner = sections.find((s) => s.dataset.routes.split(' ').includes(name));
    sections.forEach((s) => s.classList.toggle('current', s === owner));
    if (firstLoad) {
      firstLoad = false;
      sections.forEach((s, i) => setSection(s, i === 0 || s === owner));
    } else if (owner && !owner.classList.contains('open')) openSection(owner);
  }

  /* ---------- Router ---------- */
  const main = $('#main');
  let currentKey = '';
  let loadTimer;

  function parse() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const [name, param] = path.split('/');
    return { name: name || 'dashboard', param: param ? decodeURIComponent(param) : '', query: Object.fromEntries(new URLSearchParams(qs || '')) };
  }

  function draw(route, previous) {
    const page = EC.pages[route.name];
    EC.ui.destroyCharts();
    const view = document.createElement('div');
    view.className = 'page';
    main.innerHTML = '';
    main.appendChild(view);
    if (!page) {
      view.innerHTML = `<div class="card">${EC.ui.empty('Page not found', 'The page you asked for does not exist.', 'map', '<a class="btn btn-primary" href="#/dashboard">Go to dashboard</a>')}</div>`;
    } else {
      try {
        page.render(view, route.param, route.query);
      } catch (error) {
        view.innerHTML = `<div class="card">${EC.ui.empty('This page could not be shown', 'Reload the page. If it keeps happening, reset the demo data from School Settings.', 'triangle-alert')}</div>`;
        setTimeout(() => { throw error; });
      }
    }
    icons();
    EC.motion.page(view, previous);
    return view;
  }

  function navigate() {
    if (location.hash && !location.hash.startsWith('#/')) return;
    const route = parse();
    const page = EC.pages[route.name];
    currentKey = location.hash;
    EC.ui.closeModals();
    closeMenus();
    root.classList.remove('drawer-open');
    document.title = `${page ? page.title : 'Not found'} · EduCore`;
    $$('[data-route]').forEach((a) => {
      const on = a.dataset.route === route.name;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    showRouteSection(route.name);
    EC.motion.followNav();
    EC.motion.progress();
    clearTimeout(loadTimer);
    window.scrollTo(0, 0);
    if (EC.ui.reducedMotion()) { draw(route); return; }
    EC.ui.destroyCharts();
    main.innerHTML = `<div class="page" aria-busy="true"><div class="skeleton" style="height:52px;max-width:360px"></div><div class="stats">${'<div class="skeleton" style="height:112px"></div>'.repeat(4)}</div><div class="skeleton" style="height:340px"></div></div>`;
    loadTimer = setTimeout(() => draw(route), 220);
  }

  /** Re-render the current page in place after data changes. */
  EC.refresh = () => {
    const y = window.scrollY;
    const height = main.offsetHeight;
    main.style.minHeight = `${height}px`;
    const previous = EC.motion.snapshot(main);
    draw(parse(), previous);
    window.scrollTo(0, y);
    main.style.minHeight = '';
    renderNotifications();
  };
  EC.go = (hash) => {
    if (location.hash === hash) navigate();
    else location.hash = hash;
  };
  window.addEventListener('hashchange', () => { if (location.hash !== currentKey) navigate(); });

  /* ---------- Dropdowns and delegated actions ---------- */
  function closeMenus(except) {
    $$('.dropdown.open').forEach((d) => {
      if (d === except) return;
      d.classList.remove('open');
      const t = $('[data-menu]', d);
      if (t) t.setAttribute('aria-expanded', 'false');
    });
  }

  document.addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-menu]');
    if (toggle) {
      const dd = toggle.closest('.dropdown');
      closeMenus(dd);
      const open = dd.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      return;
    }
    if (!e.target.closest('.menu') || e.target.closest('.menu button, .menu a')) closeMenus();
    if (!e.target.closest('#searchBox') && !e.target.closest('[data-action="toggleSearch"]')) hideSearch(true);

    const el = e.target.closest('[data-action]');
    if (el && !el.disabled) {
      const fn = EC.actions[el.dataset.action];
      if (fn) { e.preventDefault(); fn(el.dataset, el, e); }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeMenus();
      hideSearch(true);
      root.classList.remove('drawer-open');
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === '/' && !typing && !document.body.classList.contains('modal-open')) {
      e.preventDefault();
      $('#searchBox').classList.add('show');
      input.focus();
    }
  });

  /* ---------- Sidebar ---------- */
  // Tablet starts collapsed; the user's own choice wins afterwards.
  const preferred = EC.db.kv.get('sidebarCollapsed', null);
  root.classList.toggle('sidebar-collapsed', preferred == null ? window.innerWidth < 1100 : preferred);
  window.matchMedia('(max-width: 1099px)').addEventListener('change', (e) => {
    if (EC.db.kv.get('sidebarCollapsed', null) == null) root.classList.toggle('sidebar-collapsed', e.matches);
  });
  Object.assign(EC.actions, {
    toggleSidebar() { EC.db.kv.set('sidebarCollapsed', root.classList.toggle('sidebar-collapsed')); },
    toggleSection(d, button) {
      const section = button.closest('.nav-section');
      if (section.classList.contains('open')) setSection(section, false);
      else openSection(section);
      EC.motion.followNav();
    },
    openDrawer() { root.classList.add('drawer-open'); setTimeout(() => { const a = $('.nav-link.active'); if (a) a.focus(); }, 300); },
    closeDrawer() { root.classList.remove('drawer-open'); },
    skipToMain() { main.focus(); },
    toggleSearch() {
      const box = $('#searchBox');
      box.classList.toggle('show');
      if (box.classList.contains('show')) input.focus(); else hideSearch();
    }
  });
  $('#sidebar').addEventListener('click', (e) => { if (e.target.closest('a')) root.classList.remove('drawer-open'); });

  /* ---------- Global search ---------- */
  const input = $('#globalSearch');
  const results = $('#searchResults');
  let cursor = -1;
  let searchTimer;

  function hideSearch(closeBox) {
    results.hidden = true;
    cursor = -1;
    if (closeBox) $('#searchBox').classList.remove('show');
  }

  function runSearch() {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) return hideSearch();
    const match = (...parts) => parts.join(' ').toLowerCase().includes(q);
    const take = (list, test, n) => {
      const out = [];
      for (let i = 0; i < list.length && out.length < n; i++) if (test(list[i])) out.push(list[i]);
      return out;
    };
    const { list } = EC.db;
    const groups = [
      ['Students', take(list('students'), (s) => match(s.name, s.id, s.phone, s.guardian), 5).map((s) => [`#/students/${s.id}`, s.name, `${s.id} · ${EC.sel.classLabel(s.classId)}`, 'graduation-cap'])],
      ['Teachers & staff', take(list('staff'), (s) => match(s.name, s.id, s.designation, s.department), 4).map((s) => [`#/staff?view=${s.id}`, s.name, `${s.designation} · ${s.department}`, 'users'])],
      ['Classes', take(list('classes'), (c) => match(c.grade, c.name, `${c.grade} ${c.name}`, c.room), 4).map((c) => [`#/classes?q=${encodeURIComponent(`${c.grade} ${c.name}`)}`, `${c.grade} · ${c.name}`, `Room ${c.room}`, 'school'])],
      ['Fee receipts', take(list('payments'), (p) => match(p.id, p.ref), 4).map((p) => [`#/fees?receipt=${p.id}`, p.id, `${EC.sel.studentName(p.studentId)} · ${EC.util.money(p.amount)}`, 'receipt'])],
      ['Library books', take(list('books'), (b) => match(b.title, b.author, b.isbn), 3).map((b) => [`#/library?q=${encodeURIComponent(b.title)}`, b.title, b.author, 'book-open'])]
    ].filter(([, items]) => items.length);
    results.innerHTML = groups.length
      ? groups.map(([name, items]) => `<h4>${name}</h4>${items.map(([href, title, sub, ic]) => `<a class="search-item" href="${href}">${icon(ic)}<span><strong>${esc(title)}</strong><small>${esc(sub)}</small></span></a>`).join('')}`).join('')
      : EC.ui.empty('No results', `Nothing matches “${input.value.trim()}”.`, 'search-x');
    results.hidden = false;
    cursor = -1;
    icons();
  }
  input.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 150); });
  input.addEventListener('focus', runSearch);
  input.addEventListener('keydown', (e) => {
    const items = $$('.search-item', results);
    if (!items.length || results.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle('cursor', i === cursor));
      items[cursor].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[Math.max(cursor, 0)].click();
    }
  });
  results.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (!link) return;
    e.preventDefault();
    hideSearch(true);
    input.value = '';
    input.blur();
    EC.go(link.getAttribute('href'));
  });

  /* ---------- Notifications ---------- */
  function notifications() {
    const rows = EC.sel.ledger();
    const overdue = rows.filter((r) => r.status === 'Overdue').length;
    const pending = EC.db.list('admissions').filter((a) => a.status === 'Pending').length;
    const draft = EC.db.list('exams').filter((x) => x.status === 'Draft').length;
    const next = EC.db.list('events').slice().sort((a, b) => a.date.localeCompare(b.date)).find((e) => e.date >= EC.data.TODAY);
    return [
      overdue && { id: `overdue-${overdue}`, icon: 'alert-circle', tone: 'red', title: `${overdue} overdue fee invoices`, text: 'Review outstanding dues.', href: '#/fees?status=Overdue' },
      pending && { id: `admissions-${pending}`, icon: 'user-plus', tone: 'teal', title: `${pending} admission applications`, text: 'Waiting for review.', href: '#/admissions' },
      draft && { id: `results-${draft}`, icon: 'file-check-2', tone: 'amber', title: `${draft} result not published`, text: 'Check marks and publish.', href: '#/exams' },
      next && { id: `event-${next.id}`, icon: 'calendar-days', tone: 'blue', title: next.name, text: `${EC.util.fmtDate(next.date)} · ${next.time}`, href: '#/dashboard' }
    ].filter(Boolean);
  }
  function renderNotifications() {
    const items = notifications();
    const read = new Set(EC.db.kv.get('notifRead', []));
    const unread = items.filter((n) => !read.has(n.id)).length;
    $('#notifBadge').textContent = unread || '';
    $('#notifMenu').innerHTML = `<div class="menu-head"><span>Notifications</span>${unread ? '<button type="button" class="link" data-action="markAllRead">Mark all read</button>' : ''}</div>${items.map((n) =>
      `<a class="menu-item" href="${n.href}" data-action="openNotification" data-id="${n.id}" data-href="${n.href}"><span class="chip-icon tone-${n.tone}">${icon(n.icon)}</span><span><b>${esc(n.title)}</b><small>${esc(n.text)}</small></span>${read.has(n.id) ? '' : '<span class="unread" aria-label="Unread"></span>'}</a>`).join('') || EC.ui.empty('All caught up', 'No new notifications.', 'bell')}`;
    icons();
  }
  const markRead = (ids) => {
    EC.db.kv.set('notifRead', [...new Set([...EC.db.kv.get('notifRead', []), ...ids])]);
    renderNotifications();
  };

  /* ---------- Account actions ---------- */
  Object.assign(EC.actions, {
    markAllRead(d, el, e) { e.stopPropagation(); markRead(notifications().map((n) => n.id)); toast('Notifications cleared', 'Everything is marked as read.'); },
    openNotification(d) { markRead([d.id]); EC.go(d.href); },
    selectCampus(d) {
      if (d.campus === 'Main Campus') toast('Main Campus selected', 'You are viewing Navjyoti Public School, Dwarka.', 'info');
      else toast('Demo data not available', `This demo only includes records for Main Campus, so ${d.campus} cannot be opened.`, 'info');
    },
    goSettings() { EC.go('#/settings'); },
    markAttendance() { EC.go('#/attendance'); },
    signOut() {
      EC.ui.confirm({
        title: 'Sign out?', message: 'This ends the demo session on screen. Your saved demo changes stay in this browser.', confirmLabel: 'Sign out', danger: false,
        onConfirm: () => { $('#signedOut').hidden = false; $('#app').inert = true; $('#signedOut button').focus(); icons(); }
      });
    },
    signIn() { $('#signedOut').hidden = true; $('#app').inert = false; EC.go('#/dashboard'); toast('Welcome back', 'Demo session restored.'); }
  });

  EC.applyIdentity = () => {
    const school = EC.data.school();
    $('#brandSchool').textContent = school.name;
    $('#sideUserName').textContent = school.admin;
    $('#topUserName').textContent = school.admin;
    const initials = school.admin.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    $$('.avatar-teal').forEach((el) => { el.textContent = initials; });
  };

  EC.applyIdentity();
  renderNotifications();
  navigate();
})(window.EC);
