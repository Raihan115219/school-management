/* EduCore — student management */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, money, num, fmtDate } = U;
  const ui = EC.ui;
  const db = EC.db;

  const state = { filters: {}, sort: { key: 'id', dir: 'asc' } };
  let tab = 'personal';
  let tabFor = '';

  const classOptions = () => db.list('classes')
    .slice().sort((a, b) => EC.data.GRADES.indexOf(a.grade) - EC.data.GRADES.indexOf(b.grade) || a.name.localeCompare(b.name))
    .map((c) => [c.id, `${c.grade} · ${c.name}`]);

  const nextId = () => `NPS-26-${U.pad(db.list('students').reduce((max, s) => Math.max(max, Number(s.id.split('-')[2]) || 0), 0) + 1, 5)}`;

  /* ---------- Add / edit ---------- */
  function studentForm(id, preset = {}, onSaved) {
    const existing = id ? db.get('students', id) : null;
    const values = existing || Object.assign({ id: nextId(), enrolled: EC.data.TODAY, status: 'Active' }, preset);
    const sectionsOf = (classId) => (db.get('classes', classId) || { sections: [] }).sections;
    const defs = [
      { name: 'name', label: 'Student name', required: true, maxlength: 60, validate: (v) => (v.length < 3 ? 'Enter the full name.' : '') },
      { name: 'id', label: 'Student ID', required: true, readonly: !!existing, validate: (v) => (!/^[A-Za-z0-9-]{4,20}$/.test(v) ? 'Use 4–20 letters, numbers or hyphens.' : !existing && db.get('students', v) ? 'This ID is already in use.' : '') },
      { name: 'dob', label: 'Date of birth', type: 'date', required: true, max: EC.data.TODAY, validate: (v) => (v >= EC.data.TODAY ? 'Date of birth must be in the past.' : '') },
      { name: 'gender', label: 'Gender', type: 'select', required: true, placeholder: 'Select', options: ['Male', 'Female'] },
      { name: 'classId', label: 'Class', type: 'select', required: true, placeholder: 'Select class', options: classOptions() },
      { name: 'section', label: 'Section', type: 'select', required: true, placeholder: 'Select', options: sectionsOf(values.classId) },
      { name: 'guardian', label: 'Guardian name', required: true, maxlength: 60 },
      { name: 'phone', label: 'Guardian phone', type: 'tel', required: true, placeholder: '+91 98765 43210' },
      { name: 'address', label: 'Address', type: 'textarea', required: true, full: true, maxlength: 200 },
      { name: 'enrolled', label: 'Enrollment date', type: 'date', required: true, max: EC.data.TODAY, validate: (v, all) => (v > EC.data.TODAY ? 'Cannot be in the future.' : v < all.dob ? 'Cannot be before the date of birth.' : '') },
      { name: 'status', label: 'Student status', type: 'select', required: true, options: ['Active', 'Inactive'] }
    ];
    ui.formModal({
      title: existing ? 'Edit Student' : 'Add Student', subtitle: existing ? existing.id : 'New enrollment record', size: 'lg',
      defs, values, submitLabel: existing ? 'Save changes' : 'Add student',
      onMount: (form) => {
        const cls = form.querySelector('[name="classId"]');
        cls.addEventListener('change', () => {
          form.querySelector('[name="section"]').innerHTML = '<option value="">Select</option>' + sectionsOf(cls.value).map((s) => `<option>${esc(s)}</option>`).join('');
        });
      },
      onSubmit: (data) => {
        db.upsert('students', Object.assign({}, existing, data));
        if (!existing) db.log('user-plus', 'teal', `New student enrolled: ${data.name}`);
        ui.toast(existing ? 'Student updated' : 'Student added', `${data.name} · ${EC.sel.classLabel(data.classId)}`);
        if (onSaved) onSaved(data);
        if (!existing && !onSaved) { state.filters = { q: data.id }; state.page = 1; EC.go('#/students'); }
        EC.refresh();
      }
    });
  }
  EC.studentForm = studentForm;
  EC.nextStudentId = nextId;

  function deleteStudent(id) {
    const s = db.get('students', id);
    if (!s) return;
    const open = EC.sel.ledger().filter((r) => r.studentId === id && r.due > 0);
    const due = U.sum(open, (r) => r.due);
    ui.confirm({
      title: 'Delete student?', confirmLabel: 'Delete student',
      message: `${s.name} (${s.id}) will be removed. Payment receipts are kept.${due ? ` The unpaid balance of ${money(due)} will be written off.` : ''}`,
      onConfirm: () => {
        open.forEach((r) => {
          if (r.paid) db.upsert('invoices', Object.assign({}, db.get('invoices', r.id), { total: r.paid }));
          else db.remove('invoices', r.id);
        });
        db.remove('students', id);
        ui.toast('Student deleted', `${s.name} was removed from the directory.`);
        if (location.hash.includes(id)) EC.go('#/students');
        else EC.refresh();
      }
    });
  }

  /* ---------- Profile ---------- */
  function profile(view, s) {
    if (tabFor !== s.id) { tab = 'personal'; tabFor = s.id; }
    const cls = db.get('classes', s.classId) || {};
    const teacher = db.get('staff', cls.teacherId);
    const att = EC.sel.studentAttendance(s.id, 30);
    const counts = U.countBy(att, (a) => a.status);
    const attRate = U.pct((counts.Present || 0) + (counts.Late || 0), att.length);
    const invoices = EC.sel.ledger().filter((r) => r.studentId === s.id).sort((a, b) => b.month.localeCompare(a.month));
    const payments = db.list('payments').filter((p) => p.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const due = U.sum(invoices, (r) => r.due);
    const age = Math.floor((Date.now() - U.fromISO(s.dob)) / 31557600000);
    const exams = db.list('exams').filter((x) => x.status === 'Published' && x.end >= s.enrolled);

    const panels = {
      personal: () => ui.card('Personal Information', ui.details([['Full name', s.name], ['Student ID', s.id], ['Date of birth', fmtDate(s.dob)], ['Age', `${age} years`], ['Gender', s.gender], ['Address', s.address]])),
      academic: () => ui.card('Academic Information', ui.details([['Class', EC.sel.gradeOfStudent(s)], ['Class group', cls.name], ['Section', s.section], ['Class teacher', teacher ? teacher.name : 'Not assigned'], ['Room', cls.room], ['Academic year', cls.year], ['Enrollment date', fmtDate(s.enrolled)], ['Status', ui.badge(s.status), true]])),
      guardian: () => ui.card('Guardian Details', ui.details([['Guardian name', s.guardian], ['Phone', s.phone], ['Address', s.address]])),
      attendance: () => ui.card('Attendance Summary', att.length ? `
        ${ui.stats(['Present', 'Absent', 'Late', 'Leave'].map((k, i) => ({ label: k, value: String(counts[k] || 0), iconName: ['check', 'x', 'clock', 'calendar-off'][i], tone: ['green', 'red', 'amber', 'blue'][i], sub: 'days' })))}
        <div class="table-wrap" style="margin-top:14px"><table class="data"><thead><tr><th>Date</th><th>Status</th></tr></thead><tbody>${att.slice(-10).reverse().map((a) => `<tr><td>${fmtDate(a.date, { weekday: 'short', day: '2-digit', month: 'short' })}</td><td>${ui.badge(a.status)}</td></tr>`).join('')}</tbody></table></div>`
        : ui.empty('No attendance yet', 'Attendance starts from the enrollment date.', 'calendar'), { sub: `Last ${att.length} school days · ${attRate}% attendance` }),
      fees: () => ui.card('Fee Payment History', `
        ${invoices.length ? `<div class="table-wrap"><table class="data stack"><thead><tr><th>Fee</th><th>Month</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Due</th><th>Status</th><th></th></tr></thead><tbody>${invoices.map((r) => `<tr><td class="primary"><button class="name-btn" data-action="viewInvoice" data-id="${r.id}">${esc(r.feeType)}</button></td><td data-label="Month">${U.fmtMonth(r.month, true)}</td><td class="num" data-label="Total">${money(r.total)}</td><td class="num" data-label="Paid">${money(r.paid)}</td><td class="num" data-label="Due">${money(r.due)}</td><td data-label="Status">${ui.badge(r.status)}</td><td data-label="Action"><div class="row-actions">${r.due ? ui.iconButton('Collect fee', 'wallet', 'collectFor', r.id) : ui.iconButton('View details', 'eye', 'viewInvoice', r.id)}</div></td></tr>`).join('')}</tbody></table></div>
        ${payments.length ? `<div class="card-head" style="margin-top:18px"><h2>Receipts</h2></div><div class="list">${payments.map((p) => `<div class="list-row"><span class="chip-icon tone-green">${ui.icon('receipt')}</span><div class="grow"><strong>${money(p.amount)} · ${esc(p.method)}</strong><small>${fmtDate(p.date)} · ${esc(p.ref)}</small></div><button class="btn btn-secondary btn-sm" data-action="viewReceipt" data-id="${p.id}">View</button></div>`).join('')}</div>` : ''}`
        : ui.empty('No fee records', 'Collect a fee to start this history.', 'receipt')}`, { sub: due ? `Outstanding balance ${money(due)}` : 'No outstanding balance' }),
      results: () => ui.card('Examination Results', exams.length ? exams.map((x) => {
        const r = EC.sel.resultOf(x.id, s.id);
        return `<div class="card-head" style="margin-top:6px"><div><h2>${esc(x.name)}</h2><p>CGPA ${r.cgpa.toFixed(2)} · Grade ${r.letter} · Total ${r.total}/700</p></div>${ui.badge(r.passed ? 'Pass' : 'Fail')}</div>
          <div class="table-wrap" style="margin-bottom:16px"><table class="data"><thead><tr><th>Subject</th><th class="num">Marks</th><th class="num">Grade</th></tr></thead><tbody>${r.marks.map((m) => `<tr><td>${m.subject}</td><td class="num">${m.mark}</td><td class="num">${U.grade(m.mark).letter}</td></tr>`).join('')}</tbody></table></div>`;
      }).join('') : ui.empty('No published results', 'Results appear here after publication.', 'file-check-2'))
    };

    view.innerHTML = `
      <div><a class="link" href="#/students">${ui.icon('arrow-left')}All students</a></div>
      <section class="card card-pad">
        <div class="page-head" style="align-items:center">
          <div class="person" style="gap:16px">${ui.avatar(s.name, true)}<span><h1 style="font-size:22px">${esc(s.name)}</h1><small>${esc(s.id)} · ${esc(EC.sel.classLabel(s.classId))} · Section ${esc(s.section)}</small><span style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">${ui.badge(s.status)}${due ? ui.badge(`Due ${money(due)}`, 'red') : ui.badge('Fees clear', 'green')}</span></span></div>
          <div class="page-actions">
            ${ui.button('Collect Fee', 'collectForStudent', { variant: 'primary', iconName: 'wallet', data: { id: s.id } })}
            ${ui.button('Edit', 'editStudent', { iconName: 'pencil', data: { id: s.id } })}
            ${ui.button('Delete', 'deleteStudent', { iconName: 'trash-2', data: { id: s.id } })}
          </div>
        </div>
      </section>
      ${ui.tabs([['personal', 'Personal'], ['academic', 'Academic'], ['guardian', 'Guardian'], ['attendance', 'Attendance'], ['fees', 'Fees'], ['results', 'Results']], tab, 'studentTab')}
      <div role="tabpanel">${panels[tab]()}</div>`;
  }

  /* ---------- Page ---------- */
  EC.pages.students = {
    title: 'Students',
    render(view, param, query) {
      if (param) {
        const s = db.get('students', param);
        if (s) return profile(view, s);
        view.innerHTML = `<div class="card">${ui.empty('Student not found', 'This record may have been deleted.', 'user-x', '<a class="btn btn-primary" href="#/students">Back to students</a>')}</div>`;
        return;
      }
      if (query.class) {
        state.filters = { classId: query.class };
        state.page = 1;
        history.replaceState(null, '', '#/students');
      }
      const students = db.list('students');
      const boys = students.filter((s) => s.gender === 'Male').length;
      const active = students.filter((s) => s.status === 'Active').length;
      const monthStart = `${U.monthKey(new Date())}-01`;
      const yearAgo = U.toISO(U.addDays(new Date(), -365));
      const fresh = students.filter((s) => s.enrolled > yearAgo).length;

      view.innerHTML = `
        ${ui.header('Student Management', 'Admissions, profiles, guardians and academic records.', `${ui.button('Export', 'exportStudents', { iconName: 'download' })}${ui.button('Add Student', 'addStudent', { variant: 'primary', iconName: 'user-plus' })}`)}
        ${ui.stats([
          { label: 'Total Students', value: num(students.length), iconName: 'graduation-cap', sub: `${num(active)} active` },
          { label: 'Boys', value: num(boys), iconName: 'user', tone: 'blue', sub: `${U.pct(boys, students.length)}% of students` },
          { label: 'Girls', value: num(students.length - boys), iconName: 'user', tone: 'red', sub: `${U.pct(students.length - boys, students.length)}% of students` },
          { label: 'New Enrollments', value: num(fresh), iconName: 'user-plus', tone: 'green', sub: `Last 12 months · ${num(students.filter((s) => s.enrolled >= monthStart).length)} this month` }
        ])}
        <section class="card"><div id="studentTable"></div></section>`;

      this.list = ui.listView(view.querySelector('#studentTable'), {
        state, noun: 'students',
        source: () => db.list('students'),
        search: (s) => `${s.name} ${s.id} ${s.guardian} ${s.phone}`,
        searchPlaceholder: 'Search name, ID, guardian or phone…',
        filters: [
          { key: 'grade', label: 'Class', options: EC.data.GRADES, match: (s, v) => EC.sel.gradeOfStudent(s) === v },
          { key: 'classId', label: 'Group', options: classOptions() },
          { key: 'section', label: 'Section', options: ['A', 'B', 'C'] },
          { key: 'gender', label: 'Gender', options: ['Male', 'Female'] },
          { key: 'status', label: 'Status', options: ['Active', 'Inactive'] }
        ],
        columns: [
          { key: 'id', label: 'Student ID', cls: 'nowrap', sort: (s) => s.id },
          { key: 'name', label: 'Student', cls: 'primary', sort: (s) => s.name, render: (s) => ui.person(s.name, s.gender, 'openStudent', s.id) },
          { key: 'class', label: 'Class', sort: (s) => EC.data.GRADES.indexOf(EC.sel.gradeOfStudent(s)), render: (s) => `<span>${esc(EC.sel.classLabel(s.classId))}</span>` },
          { key: 'section', label: 'Section', sort: (s) => s.section },
          { key: 'guardian', label: 'Guardian', sort: (s) => s.guardian },
          { key: 'phone', label: 'Phone', cls: 'nowrap' },
          { key: 'enrolled', label: 'Enrolled', cls: 'nowrap', sort: (s) => s.enrolled, render: (s) => `<span>${fmtDate(s.enrolled)}</span>` },
          { key: 'status', label: 'Status', sort: (s) => s.status, render: (s) => ui.badge(s.status) },
          { key: 'actions', label: 'Actions', render: (s) => `<div class="row-actions">${ui.iconButton('View profile', 'eye', 'openStudent', s.id)}${ui.iconButton('Edit student', 'pencil', 'editStudent', s.id)}${ui.iconButton('Delete student', 'trash-2', 'deleteStudent', s.id, 'danger')}</div>` }
        ]
      });
    }
  };

  Object.assign(EC.actions, {
    addStudent: () => studentForm(),
    editStudent: (d) => studentForm(d.id),
    deleteStudent: (d) => deleteStudent(d.id),
    openStudent: (d) => EC.go(`#/students/${d.id}`),
    studentTab: (d) => { tab = d.tab; EC.refresh(); },
    collectForStudent: (d) => {
      const open = EC.sel.ledger().find((r) => r.studentId === d.id && r.due > 0);
      EC.collectFee({ studentId: d.id, invoiceId: open && open.id });
    },
    exportStudents() {
      const rows = EC.pages.students.list.rows();
      U.csv('educore-students.csv', ['Student ID', 'Name', 'Gender', 'Date of Birth', 'Class', 'Section', 'Guardian', 'Phone', 'Address', 'Enrolled', 'Status'],
        rows.map((s) => [s.id, s.name, s.gender, s.dob, EC.sel.classLabel(s.classId), s.section, s.guardian, s.phone, s.address, s.enrolled, s.status]));
      ui.toast('Export ready', `${num(rows.length)} students downloaded as CSV.`);
    }
  });
})(window.EC);
