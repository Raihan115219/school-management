/* EduCore — admissions, notices, transport, library */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, num, fmtDate } = U;
  const ui = EC.ui;
  const db = EC.db;

  /* =============== Online admissions =============== */
  const adm = { filters: {}, sort: { key: 'applied', dir: 'desc' } };

  function admissionForm() {
    ui.formModal({
      title: 'Admission Form', subtitle: 'New application for the next intake', size: 'lg', submitLabel: 'Submit application',
      defs: [
        { name: 'name', label: 'Applicant name', required: true, maxlength: 60, validate: (v) => (v.length < 3 ? 'Enter the full name.' : '') },
        { name: 'dob', label: 'Date of birth', type: 'date', required: true, max: EC.data.TODAY, validate: (v) => (v >= EC.data.TODAY ? 'Must be in the past.' : '') },
        { name: 'gender', label: 'Gender', type: 'select', required: true, placeholder: 'Select', options: ['Male', 'Female'] },
        { name: 'grade', label: 'Applying for class', type: 'select', required: true, placeholder: 'Select', options: EC.data.GRADES },
        { name: 'guardian', label: 'Guardian name', required: true, maxlength: 60 },
        { name: 'phone', label: 'Guardian phone', type: 'tel', required: true, placeholder: '+91 98765 43210' },
        { name: 'previousSchool', label: 'Previous school', full: true, maxlength: 80 },
        { name: 'address', label: 'Address', type: 'textarea', required: true, full: true, maxlength: 200 }
      ],
      onSubmit: (data) => {
        const next = db.list('admissions').reduce((m, a) => Math.max(m, Number(a.id.split('-')[2]) || 0), 0) + 1;
        const record = Object.assign({ id: `APP-27-${U.pad(next, 4)}`, applied: EC.data.TODAY, status: 'Pending', remarks: '' }, data);
        db.upsert('admissions', record);
        db.log('user-plus', 'teal', `Admission application received from ${data.name}`);
        ui.toast('Application submitted', `${record.id} is pending review.`);
        adm.filters = {}; adm.page = 1;
        EC.refresh();
      }
    });
  }

  function decide(id, status, remarks) {
    const a = db.get('admissions', id);
    db.upsert('admissions', Object.assign({}, a, { status, remarks }));
    ui.toast(`Application ${status.toLowerCase()}`, `${a.name} · ${a.id}`, status === 'Rejected' ? 'info' : 'success');
    EC.refresh();
  }

  function enrol(id) {
    const a = db.get('admissions', id);
    const classes = db.list('classes').filter((c) => c.grade === a.grade);
    const cls = classes[U.hash(id) % Math.max(1, classes.length)] || {};
    EC.studentForm(null, { name: a.name, dob: a.dob, gender: a.gender, guardian: a.guardian, phone: a.phone, address: a.address, classId: cls.id, section: cls.sections && cls.sections[0] }, (student) => {
      db.upsert('admissions', Object.assign({}, db.get('admissions', id), { studentId: student.id }));
      db.log('user-plus', 'teal', `New student enrolled through admission: ${student.name}`);
    });
  }

  function review(id) {
    const a = db.get('admissions', id);
    const open = a.status === 'Pending' || a.status === 'Under Review';
    const act = (status) => (layer) => {
      const remarks = layer.querySelector('textarea').value.trim();
      if (status === 'Rejected' && !remarks) {
        ui.toast('Add a remark', 'Please note why the application is rejected.', 'error');
        layer.querySelector('textarea').focus();
        return false;
      }
      decide(id, status, remarks);
      return true;
    };
    let actions = [{ label: 'Close' }];
    if (open) actions = [{ label: 'Keep under review', onClick: act('Under Review') }, { label: 'Reject', variant: 'danger', icon: 'x', onClick: act('Rejected') }, { label: 'Approve', variant: 'primary', icon: 'check', onClick: act('Approved') }];
    else if (a.status === 'Approved' && !(a.studentId && db.get('students', a.studentId))) actions = [{ label: 'Close' }, { label: 'Enroll as student', variant: 'primary', icon: 'user-plus', onClick: () => { setTimeout(() => enrol(id), 220); } }];
    ui.modal({
      title: 'Review Application', subtitle: a.id, size: 'lg',
      body: `${ui.details([['Applicant', a.name], ['Status', ui.badge(a.status), true], ['Applying for', a.grade], ['Applied on', fmtDate(a.applied)], ['Date of birth', fmtDate(a.dob)], ['Gender', a.gender], ['Guardian', a.guardian], ['Phone', a.phone], ['Previous school', a.previousSchool], ['Address', a.address], ...(a.studentId ? [['Student ID', a.studentId]] : [])])}
        <div class="field" style="margin-top:16px"><label for="remarks">Review remarks</label><textarea id="remarks" class="input" maxlength="240" ${open ? '' : 'readonly'} placeholder="Required when rejecting">${esc(a.remarks)}</textarea></div>`,
      actions
    });
  }

  EC.pages.admissions = {
    title: 'Online Admissions',
    render(view) {
      const all = db.list('admissions');
      const c = U.countBy(all, (a) => a.status);
      view.innerHTML = `
        ${ui.header('Online Admissions', 'Applications, review decisions and enrollment.', ui.button('New Application', 'addAdmission', { variant: 'primary', iconName: 'plus' }))}
        ${ui.stats([
          { label: 'Applications', value: num(all.length), iconName: 'inbox', sub: 'Current intake' },
          { label: 'Pending Review', value: num((c.Pending || 0) + (c['Under Review'] || 0)), iconName: 'clock', tone: 'amber', sub: `${num(c['Under Review'] || 0)} under review` },
          { label: 'Approved', value: num(c.Approved || 0), iconName: 'check-circle', tone: 'green', sub: `${U.pct(c.Approved || 0, all.length)}% of applications` },
          { label: 'Rejected', value: num(c.Rejected || 0), iconName: 'x-circle', tone: 'red', sub: 'With remarks on file' }
        ])}
        <section class="card"><div id="admTable"></div></section>`;
      ui.listView(view.querySelector('#admTable'), {
        state: adm, noun: 'applications', source: () => db.list('admissions'),
        search: (a) => `${a.name} ${a.id} ${a.guardian} ${a.phone}`, searchPlaceholder: 'Search applicant or application ID…',
        filters: [{ key: 'status', label: 'Status', options: ['Pending', 'Under Review', 'Approved', 'Rejected'] }, { key: 'grade', label: 'Class', options: EC.data.GRADES }],
        columns: [
          { key: 'id', label: 'Application', cls: 'nowrap', sort: (a) => a.id },
          { key: 'name', label: 'Applicant', cls: 'primary', sort: (a) => a.name, render: (a) => ui.person(a.name, a.gender, 'reviewAdmission', a.id) },
          { key: 'grade', label: 'Class', sort: (a) => EC.data.GRADES.indexOf(a.grade) },
          { key: 'guardian', label: 'Guardian' },
          { key: 'applied', label: 'Applied', cls: 'nowrap', sort: (a) => a.applied, render: (a) => `<span>${fmtDate(a.applied)}</span>` },
          { key: 'status', label: 'Status', sort: (a) => a.status, render: (a) => ui.badge(a.status) },
          { key: 'actions', label: 'Actions', render: (a) => `<div class="row-actions" style="gap:6px">${ui.button('Review', 'reviewAdmission', { small: true, variant: 'soft', data: { id: a.id } })}${a.status === 'Pending' || a.status === 'Under Review' ? `${ui.iconButton('Approve', 'check', 'approveAdmission', a.id)}${ui.iconButton('Reject', 'x', 'reviewAdmission', a.id, 'danger')}` : ''}</div>` }
        ]
      });
    }
  };

  Object.assign(EC.actions, {
    addAdmission: admissionForm,
    reviewAdmission: (d) => review(d.id),
    approveAdmission(d) {
      const a = db.get('admissions', d.id);
      ui.confirm({ title: 'Approve application?', message: `${a.name} will be approved for ${a.grade}.`, confirmLabel: 'Approve', danger: false, onConfirm: () => decide(d.id, 'Approved', a.remarks) });
    }
  });

  /* =============== Notices =============== */
  const ntc = { filters: {}, sort: { key: 'date', dir: 'desc' } };
  const CATEGORIES = ['Academic', 'Examination', 'Event', 'Meeting', 'Finance', 'General'];
  const AUDIENCE = ['All', 'Students', 'Parents', 'Teachers'];

  function noticeForm(id) {
    const existing = id ? db.get('notices', id) : null;
    ui.formModal({
      title: existing ? 'Edit Notice' : 'Create Notice', size: 'lg', submitLabel: existing ? 'Save changes' : 'Save notice',
      values: existing || { date: EC.data.TODAY, status: 'Published', audience: 'All' },
      defs: [
        { name: 'title', label: 'Title', required: true, full: true, maxlength: 100 },
        { name: 'category', label: 'Category', type: 'select', required: true, placeholder: 'Select', options: CATEGORIES },
        { name: 'audience', label: 'Target audience', type: 'select', required: true, options: AUDIENCE },
        { name: 'date', label: 'Publication date', type: 'date', required: true },
        { name: 'status', label: 'Status', type: 'select', required: true, options: ['Published', 'Draft', 'Archived'] },
        { name: 'body', label: 'Message', type: 'textarea', required: true, full: true, rows: 5, maxlength: 800 }
      ],
      onSubmit: (data) => {
        db.upsert('notices', Object.assign({}, existing, data, { id: existing ? existing.id : U.uid('NTC') }));
        if (!existing) db.log('megaphone', 'gray', `Notice saved: ${data.title}`);
        ui.toast(existing ? 'Notice updated' : 'Notice created', 'Saved in this demo. No SMS or email is sent.');
        if (!existing) { ntc.filters = {}; ntc.page = 1; EC.go('#/notices'); }
        EC.refresh();
      }
    });
  }

  EC.pages.notices = {
    title: 'Notices & Announcements',
    render(view) {
      const all = db.list('notices');
      const c = U.countBy(all, (n) => n.status);
      view.innerHTML = `
        ${ui.header('Notices & Announcements', 'Share updates with students, parents and teachers.', ui.button('Create Notice', 'createNotice', { variant: 'primary', iconName: 'plus' }))}
        ${ui.stats([
          { label: 'All Notices', value: num(all.length), iconName: 'megaphone', sub: 'In this demo' },
          { label: 'Published', value: num(c.Published || 0), iconName: 'send', tone: 'green', sub: 'Visible to audience' },
          { label: 'Drafts', value: num(c.Draft || 0), iconName: 'file-pen', tone: 'amber', sub: 'Not yet published' },
          { label: 'Archived', value: num(c.Archived || 0), iconName: 'archive', tone: 'gray', sub: 'Kept for record' }
        ])}
        <section class="card"><div id="ntcTable"></div></section>`;
      ui.listView(view.querySelector('#ntcTable'), {
        state: ntc, noun: 'notices', source: () => db.list('notices'),
        search: (n) => `${n.title} ${n.body}`, searchPlaceholder: 'Search notices…',
        filters: [{ key: 'category', label: 'Category', options: CATEGORIES }, { key: 'audience', label: 'Audience', options: AUDIENCE }, { key: 'status', label: 'Status', options: ['Published', 'Draft', 'Archived'] }],
        columns: [
          { key: 'title', label: 'Notice', cls: 'primary', sort: (n) => n.title, render: (n) => `<button class="name-btn" data-action="viewNotice" data-id="${n.id}">${esc(n.title)}</button>` },
          { key: 'category', label: 'Category', sort: (n) => n.category },
          { key: 'audience', label: 'Audience', sort: (n) => n.audience },
          { key: 'date', label: 'Publication date', cls: 'nowrap', sort: (n) => n.date, render: (n) => `<span>${fmtDate(n.date)}</span>` },
          { key: 'status', label: 'Status', sort: (n) => n.status, render: (n) => ui.badge(n.status) },
          { key: 'actions', label: 'Actions', render: (n) => `<div class="row-actions">${ui.iconButton('View', 'eye', 'viewNotice', n.id)}${ui.iconButton('Edit', 'pencil', 'editNotice', n.id)}${ui.iconButton('Delete', 'trash-2', 'deleteNotice', n.id, 'danger')}</div>` }
        ]
      });
    }
  };

  Object.assign(EC.actions, {
    createNotice: () => noticeForm(),
    editNotice: (d) => noticeForm(d.id),
    viewNotice(d) {
      const n = db.get('notices', d.id);
      ui.modal({ title: n.title, subtitle: `${n.category} · ${fmtDate(n.date)}`, body: `<p style="white-space:pre-wrap;margin:0 0 18px">${esc(n.body)}</p>${ui.details([['Audience', n.audience], ['Status', ui.badge(n.status), true]])}`, actions: [{ label: 'Close' }] });
    },
    deleteNotice(d) {
      const n = db.get('notices', d.id);
      ui.confirm({ title: 'Delete notice?', message: `“${n.title}” will be removed.`, confirmLabel: 'Delete', onConfirm: () => { db.remove('notices', d.id); ui.toast('Notice deleted', n.title); EC.refresh(); } });
    }
  });

  /* =============== Transport =============== */
  const veh = { filters: {} };

  function vehicleForm(id) {
    const existing = id ? db.get('vehicles', id) : null;
    ui.formModal({
      title: existing ? 'Edit Vehicle' : 'Add Vehicle', size: 'lg', submitLabel: existing ? 'Save changes' : 'Add vehicle',
      values: existing || { capacity: 40, assigned: 0, status: 'On Route' },
      defs: [
        { name: 'number', label: 'Vehicle number', required: true, maxlength: 40, placeholder: 'DL 1P C 4821', validate: (v) => (db.list('vehicles').some((x) => x.id !== id && x.number.toLowerCase() === v.toLowerCase()) ? 'This vehicle is already listed.' : '') },
        { name: 'route', label: 'Route name', required: true, maxlength: 60 },
        { name: 'driver', label: 'Driver name', required: true, maxlength: 60 },
        { name: 'driverPhone', label: 'Driver phone', type: 'tel', required: true },
        { name: 'capacity', label: 'Student capacity', type: 'number', required: true, min: 1, max: 80, integer: true },
        { name: 'assigned', label: 'Assigned students', type: 'number', required: true, min: 0, integer: true, validate: (v, all) => (Number(v) > Number(all.capacity) ? 'Cannot exceed capacity.' : '') },
        { name: 'status', label: 'Vehicle status', type: 'select', required: true, full: true, options: ['On Route', 'Available', 'Maintenance'] }
      ],
      onSubmit: (data) => {
        db.upsert('vehicles', Object.assign({}, existing, data, { id: existing ? existing.id : U.uid('VEH') }));
        ui.toast(existing ? 'Vehicle updated' : 'Vehicle added', data.number);
        EC.refresh();
      }
    });
  }

  EC.pages.transport = {
    title: 'Transport Management',
    render(view) {
      const all = db.list('vehicles');
      const seats = U.sum(all, (v) => v.capacity);
      const used = U.sum(all, (v) => v.assigned);
      view.innerHTML = `
        ${ui.header('Transport Management', 'Vehicles, drivers, routes and seat usage.', `${ui.button('Export', 'exportTransport', { iconName: 'download' })}${ui.button('Add Vehicle', 'addVehicle', { variant: 'primary', iconName: 'plus' })}`)}
        ${ui.stats([
          { label: 'Vehicles', value: num(all.length), iconName: 'bus', sub: `${num(all.filter((v) => v.status === 'On Route').length)} on route` },
          { label: 'Total Capacity', value: num(seats), iconName: 'armchair', tone: 'blue', sub: 'Student seats' },
          { label: 'Assigned Students', value: num(used), iconName: 'users', tone: 'green', sub: `${U.pct(used, seats)}% seats used` },
          { label: 'In Maintenance', value: num(all.filter((v) => v.status === 'Maintenance').length), iconName: 'wrench', tone: 'amber', sub: 'Temporarily off route' }
        ])}
        <section class="card"><div id="vehTable"></div></section>`;
      this.list = ui.listView(view.querySelector('#vehTable'), {
        state: veh, noun: 'vehicles', source: () => db.list('vehicles'),
        search: (v) => `${v.number} ${v.driver} ${v.route}`, searchPlaceholder: 'Search vehicle, driver or route…',
        filters: [{ key: 'status', label: 'Status', options: ['On Route', 'Available', 'Maintenance'] }],
        columns: [
          { key: 'number', label: 'Vehicle number', cls: 'primary', sort: (v) => v.number, render: (v) => `<b>${esc(v.number)}</b>` },
          { key: 'driver', label: 'Driver', sort: (v) => v.driver, render: (v) => `<span>${esc(v.driver)}<br><small style="color:var(--muted)">${esc(v.driverPhone)}</small></span>` },
          { key: 'route', label: 'Route', sort: (v) => v.route },
          { key: 'capacity', label: 'Capacity', cls: 'num', sort: (v) => v.capacity },
          { key: 'assigned', label: 'Assigned', sort: (v) => v.assigned, render: (v) => `<span style="display:block;min-width:110px">${v.assigned} students<span class="progress" style="display:block;margin-top:4px"><i style="width:${U.pct(v.assigned, v.capacity)}%"></i></span></span>` },
          { key: 'status', label: 'Status', sort: (v) => v.status, render: (v) => ui.badge(v.status, v.status === 'Available' ? 'blue' : '') },
          { key: 'actions', label: 'Actions', render: (v) => `<div class="row-actions">${ui.iconButton('Edit vehicle', 'pencil', 'editVehicle', v.id)}${ui.iconButton('Delete vehicle', 'trash-2', 'deleteVehicle', v.id, 'danger')}</div>` }
        ]
      });
    }
  };

  Object.assign(EC.actions, {
    addVehicle: () => vehicleForm(),
    editVehicle: (d) => vehicleForm(d.id),
    deleteVehicle(d) {
      const v = db.get('vehicles', d.id);
      ui.confirm({ title: 'Delete vehicle?', message: `${v.number} (${v.route}) will be removed.${v.assigned ? ` ${v.assigned} students will need another vehicle.` : ''}`, confirmLabel: 'Delete', onConfirm: () => { db.remove('vehicles', d.id); ui.toast('Vehicle deleted', v.number); EC.refresh(); } });
    },
    exportTransport() {
      const rows = EC.pages.transport.list.rows();
      U.csv('educore-transport.csv', ['Vehicle', 'Driver', 'Phone', 'Route', 'Capacity', 'Assigned', 'Status'], rows.map((v) => [v.number, v.driver, v.driverPhone, v.route, v.capacity, v.assigned, v.status]));
      ui.toast('Export ready', `${rows.length} vehicles downloaded as CSV.`);
    }
  });

  /* =============== Library =============== */
  const lib = { tab: 'books', books: { filters: {} }, loans: { filters: {} } };
  const issuedCount = () => U.countBy(db.list('loans').filter((l) => !l.returned), (l) => l.bookId);
  const loanStatus = (l) => (l.returned ? 'Returned' : l.due < EC.data.TODAY ? 'Overdue' : 'Issued');

  function bookForm() {
    ui.formModal({
      title: 'Add Book', submitLabel: 'Add book', size: 'lg',
      defs: [
        { name: 'title', label: 'Book title', required: true, maxlength: 100 },
        { name: 'author', label: 'Author', required: true, maxlength: 60 },
        { name: 'isbn', label: 'ISBN', required: true, maxlength: 20, validate: (v) => (!/^[\d-]{10,20}$/.test(v) ? 'Use 10–20 digits and hyphens.' : db.list('books').some((b) => b.isbn === v) ? 'This ISBN already exists.' : '') },
        { name: 'category', label: 'Category', required: true, maxlength: 30 },
        { name: 'copies', label: 'Total copies', type: 'number', required: true, min: 1, max: 500, integer: true }
      ],
      onSubmit: (data) => {
        db.upsert('books', Object.assign({ id: U.uid('BK') }, data));
        ui.toast('Book added', data.title);
        lib.tab = 'books'; lib.books = { filters: {} };
        EC.refresh();
      }
    });
  }

  function issueBook(bookId) {
    const issued = issuedCount();
    const available = db.list('books').filter((b) => b.copies - (issued[b.id] || 0) > 0);
    ui.formModal({
      title: 'Issue Book', submitLabel: 'Issue book',
      values: { bookId },
      defs: [
        { name: 'bookId', label: 'Book', type: 'select', required: true, full: true, placeholder: 'Select book', options: available.map((b) => [b.id, `${b.title} (${b.copies - (issued[b.id] || 0)} available)`]) },
        { name: 'studentId', label: 'Student ID', required: true, placeholder: 'NPS-26-00001', hint: 'Find the ID with the search bar or the Students page.', validate: (v) => (!db.get('students', v.toUpperCase()) ? 'No student has this ID.' : '') },
        { name: 'due', label: 'Return due date', type: 'date', required: true, value: U.toISO(U.addDays(new Date(), 14)), min: EC.data.TODAY, validate: (v) => (v < EC.data.TODAY ? 'Cannot be in the past.' : '') }
      ],
      onSubmit: (data) => {
        const studentId = data.studentId.toUpperCase();
        db.upsert('loans', { id: U.uid('LN'), bookId: data.bookId, studentId, issued: EC.data.TODAY, due: data.due, returned: '' });
        ui.toast('Book issued', `${db.get('books', data.bookId).title} → ${EC.sel.studentName(studentId)}`);
        EC.refresh();
      }
    });
  }

  EC.pages.library = {
    title: 'Library Management',
    render(view, param, query) {
      if (query.q) { lib.tab = 'books'; lib.books = { filters: { q: query.q } }; history.replaceState(null, '', '#/library'); }
      const books = db.list('books');
      const loans = db.list('loans');
      const issued = issuedCount();
      const copies = U.sum(books, (b) => b.copies);
      const out = U.sum(Object.values(issued));
      view.innerHTML = `
        ${ui.header('Library Management', 'Book directory, issues and returns.', `${ui.button('Add Book', 'addBook', { iconName: 'plus' })}${ui.button('Issue Book', 'issueBook', { variant: 'primary', iconName: 'book-open' })}`)}
        ${ui.stats([
          { label: 'Book Titles', value: num(books.length), iconName: 'library', sub: `${num(copies)} total copies` },
          { label: 'Available Copies', value: num(copies - out), iconName: 'book-check', tone: 'green', sub: 'Ready to issue' },
          { label: 'Issued Copies', value: num(out), iconName: 'book-open', tone: 'blue', sub: 'With students' },
          { label: 'Overdue Returns', value: num(loans.filter((l) => loanStatus(l) === 'Overdue').length), iconName: 'alert-circle', tone: 'red', sub: 'Past due date' }
        ])}
        ${ui.tabs([['books', 'Book Directory'], ['loans', 'Borrowing Records']], lib.tab, 'libTab')}
        <section class="card"><div id="libTable"></div></section>`;
      const host = view.querySelector('#libTable');
      if (lib.tab === 'books') {
        ui.listView(host, {
          state: lib.books, noun: 'books', source: () => db.list('books').map((b) => Object.assign({ issued: issued[b.id] || 0, available: b.copies - (issued[b.id] || 0) }, b)),
          search: (b) => `${b.title} ${b.author} ${b.isbn}`, searchPlaceholder: 'Search title, author or ISBN…',
          filters: [{ key: 'category', label: 'Category', options: [...new Set(books.map((b) => b.category))].sort() }],
          columns: [
            { key: 'title', label: 'Book title', cls: 'primary', sort: (b) => b.title, render: (b) => `<b>${esc(b.title)}</b>` },
            { key: 'author', label: 'Author', sort: (b) => b.author },
            { key: 'isbn', label: 'ISBN', cls: 'nowrap' },
            { key: 'category', label: 'Category', sort: (b) => b.category },
            { key: 'available', label: 'Available', cls: 'num', sort: (b) => b.available, render: (b) => (b.available > 0 ? `<span>${b.available}</span>` : ui.badge('Out of stock')) },
            { key: 'issued', label: 'Issued', cls: 'num', sort: (b) => b.issued },
            { key: 'actions', label: 'Actions', render: (b) => `<div class="row-actions"><button type="button" class="btn btn-soft btn-sm" data-action="issueBook" data-id="${b.id}" ${b.available > 0 ? '' : 'disabled'}>Issue</button></div>` }
          ]
        });
      } else {
        ui.listView(host, {
          state: lib.loans, noun: 'borrowing records', sort: { key: 'issued', dir: 'desc' },
          source: () => db.list('loans').map((l) => Object.assign({ status: loanStatus(l), title: (db.get('books', l.bookId) || { title: 'Removed book' }).title, student: EC.sel.studentName(l.studentId) }, l)),
          search: (l) => `${l.title} ${l.student} ${l.studentId}`, searchPlaceholder: 'Search book or student…',
          filters: [{ key: 'status', label: 'Status', options: ['Issued', 'Overdue', 'Returned'] }],
          columns: [
            { key: 'title', label: 'Book', cls: 'primary', sort: (l) => l.title, render: (l) => `<b>${esc(l.title)}</b>` },
            { key: 'student', label: 'Borrower', sort: (l) => l.student, render: (l) => `<span>${esc(l.student)}<br><small style="color:var(--muted)">${esc(l.studentId)}</small></span>` },
            { key: 'issued', label: 'Issued', cls: 'nowrap', sort: (l) => l.issued, render: (l) => `<span>${fmtDate(l.issued)}</span>` },
            { key: 'due', label: 'Due', cls: 'nowrap', sort: (l) => l.due, render: (l) => `<span>${fmtDate(l.due)}</span>` },
            { key: 'returned', label: 'Returned', cls: 'nowrap', sort: (l) => l.returned, render: (l) => `<span>${fmtDate(l.returned)}</span>` },
            { key: 'status', label: 'Status', sort: (l) => l.status, render: (l) => ui.badge(l.status) },
            { key: 'actions', label: 'Actions', render: (l) => `<div class="row-actions">${l.returned ? '<span style="color:var(--muted)">Completed</span>' : ui.button('Return book', 'returnBook', { small: true, variant: 'soft', data: { id: l.id } })}</div>` }
          ]
        });
      }
    }
  };

  Object.assign(EC.actions, {
    libTab: (d) => { lib.tab = d.tab; EC.refresh(); },
    addBook: bookForm,
    issueBook: (d) => issueBook(d.id),
    returnBook(d) {
      const loan = db.get('loans', d.id);
      const book = db.get('books', loan.bookId) || { title: 'Book' };
      ui.confirm({
        title: 'Return book?', message: `Mark “${book.title}” as returned by ${EC.sel.studentName(loan.studentId)}.`, confirmLabel: 'Mark returned', danger: false,
        onConfirm: () => { db.upsert('loans', Object.assign({}, loan, { returned: EC.data.TODAY })); ui.toast('Book returned', book.title); EC.refresh(); }
      });
    }
  });
})(window.EC);
