/* EduCore — teachers & staff */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, money, num, fmtDate } = U;
  const ui = EC.ui;
  const db = EC.db;

  const state = { filters: {}, sort: { key: 'id', dir: 'asc' } };
  const departments = () => [...new Set(db.list('staff').map((s) => s.department))].sort();

  /** Deterministic staff attendance for the latest school day. */
  EC.sel.staffAttendance = () => {
    const day = EC.sel.latestSchoolDay();
    const all = db.list('staff').filter((s) => s.status !== 'Inactive');
    const present = all.filter((s) => s.status === 'Active' && U.hash(s.id + day) % 100 >= 4).length;
    return { present, total: all.length, rate: U.pct(present, all.length) };
  };

  function staffForm(id) {
    const existing = id ? db.get('staff', id) : null;
    const next = db.list('staff').reduce((max, s) => Math.max(max, Number(s.id.split('-')[1]) || 0), 0) + 1;
    const values = existing || { id: `EMP-${U.pad(next, 4)}`, type: 'Teacher', joinDate: EC.data.TODAY, status: 'Active' };
    const defs = [
      { name: 'name', label: 'Full name', required: true, maxlength: 60 },
      { name: 'id', label: 'Staff ID', readonly: true, required: true },
      { name: 'type', label: 'Staff type', type: 'select', required: true, options: ['Teacher', 'Staff'] },
      { name: 'designation', label: 'Designation', required: true, maxlength: 60, placeholder: 'e.g. Assistant Teacher' },
      { name: 'department', label: 'Department', type: 'select', required: true, placeholder: 'Select', options: [...new Set(EC.data.DEPARTMENTS.concat(departments()))] },
      { name: 'phone', label: 'Phone', type: 'tel', required: true, placeholder: '+91 98765 43210' },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'joinDate', label: 'Joining date', type: 'date', required: true, max: EC.data.TODAY, validate: (v) => (v > EC.data.TODAY ? 'Cannot be in the future.' : '') },
      { name: 'salary', label: 'Base salary (₹ per month)', type: 'number', required: true, min: 5000, max: 500000, integer: true },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Active', 'On Leave', 'Inactive'] }
    ];
    ui.formModal({
      title: existing ? 'Edit Staff Member' : 'Add Teacher / Staff', subtitle: existing ? existing.id : 'New employee record', size: 'lg',
      defs, values, submitLabel: existing ? 'Save changes' : 'Add member',
      onSubmit: (data) => {
        db.upsert('staff', Object.assign({}, existing, data));
        if (!existing) db.log('briefcase', 'gray', `${data.type === 'Teacher' ? 'Teacher' : 'Staff member'} added: ${data.name}`);
        ui.toast(existing ? 'Record updated' : 'Staff member added', `${data.name} · ${data.designation}`);
        if (!existing) { state.filters = { q: data.id }; state.page = 1; EC.go('#/staff'); }
        EC.refresh();
      }
    });
  }

  function viewStaff(id) {
    const s = db.get('staff', id);
    if (!s) return ui.toast('Record not found', 'This staff member may have been deleted.', 'error');
    const classes = db.list('classes').filter((c) => c.teacherId === id);
    ui.modal({
      title: s.name, subtitle: `${s.designation} · ${s.department}`, size: 'lg',
      body: `<div class="person" style="margin-bottom:16px">${ui.avatar(s.name, true)}<span>${ui.badge(s.status)}<small>${esc(s.id)}</small></span></div>
        ${ui.details([['Staff type', s.type], ['Phone', s.phone], ['Email', s.email], ['Joining date', fmtDate(s.joinDate)], ['Base salary', `${money(s.salary)} / month`], ['Class teacher of', classes.map((c) => `${c.grade} · ${c.name}`).join(', ') || 'Not assigned']])}`,
      actions: [{ label: 'Close' }, { label: 'Edit', variant: 'primary', icon: 'pencil', onClick: () => { setTimeout(() => staffForm(id), 200); } }]
    });
  }

  EC.pages.staff = {
    title: 'Teachers & Staff',
    render(view, param, query) {
      const staff = db.list('staff');
      const teachers = staff.filter((s) => s.type === 'Teacher');
      const att = EC.sel.staffAttendance();

      view.innerHTML = `
        ${ui.header('Teachers & Staff', 'Directory, designations and employment records.', `${ui.button('Export', 'exportStaff', { iconName: 'download' })}${ui.button('Add Staff', 'addStaff', { variant: 'primary', iconName: 'user-plus' })}`)}
        ${ui.stats([
          { label: 'Total Teachers', value: num(teachers.length), iconName: 'users', sub: `${num(teachers.filter((s) => s.status === 'Active').length)} active teachers` },
          { label: 'Active Staff', value: num(staff.filter((s) => s.status === 'Active').length), iconName: 'user-check', tone: 'green', sub: `of ${num(staff.length)} employees` },
          { label: 'Departments', value: num(departments().length), iconName: 'building-2', tone: 'amber', sub: 'Academic and support' },
          { label: 'Staff Attendance', value: `${att.rate}%`, iconName: 'calendar-check', tone: 'blue', sub: `${num(att.present)} of ${num(att.total)} present` }
        ])}
        <section class="card"><div id="staffTable"></div></section>`;

      this.list = ui.listView(view.querySelector('#staffTable'), {
        state, noun: 'staff members',
        source: () => db.list('staff'),
        search: (s) => `${s.name} ${s.id} ${s.designation} ${s.department} ${s.phone} ${s.email}`,
        searchPlaceholder: 'Search name, ID, designation or phone…',
        filters: [
          { key: 'type', label: 'Type', options: ['Teacher', 'Staff'] },
          { key: 'department', label: 'Department', options: departments() },
          { key: 'status', label: 'Status', options: ['Active', 'On Leave', 'Inactive'] }
        ],
        columns: [
          { key: 'id', label: 'Staff ID', cls: 'nowrap', sort: (s) => s.id },
          { key: 'name', label: 'Name', cls: 'primary', sort: (s) => s.name, render: (s) => ui.person(s.name, s.email, 'viewStaff', s.id) },
          { key: 'designation', label: 'Designation', sort: (s) => s.designation },
          { key: 'department', label: 'Department', sort: (s) => s.department },
          { key: 'phone', label: 'Phone', cls: 'nowrap' },
          { key: 'joinDate', label: 'Joined', cls: 'nowrap', sort: (s) => s.joinDate, render: (s) => `<span>${fmtDate(s.joinDate)}</span>` },
          { key: 'salary', label: 'Salary', cls: 'num', sort: (s) => s.salary, render: (s) => `<span>${money(s.salary)}</span>` },
          { key: 'status', label: 'Status', sort: (s) => s.status, render: (s) => ui.badge(s.status) },
          { key: 'actions', label: 'Actions', render: (s) => `<div class="row-actions">${ui.iconButton('View details', 'eye', 'viewStaff', s.id)}${ui.iconButton('Edit', 'pencil', 'editStaff', s.id)}${ui.iconButton('Delete', 'trash-2', 'deleteStaff', s.id, 'danger')}</div>` }
        ]
      });
      if (query.view) {
        history.replaceState(null, '', '#/staff');
        setTimeout(() => viewStaff(query.view), 50);
      }
    }
  };

  Object.assign(EC.actions, {
    addStaff: () => staffForm(),
    editStaff: (d) => staffForm(d.id),
    viewStaff: (d) => viewStaff(d.id),
    deleteStaff(d) {
      const s = db.get('staff', d.id);
      const owned = db.list('classes').filter((c) => c.teacherId === d.id);
      ui.confirm({
        title: 'Delete staff member?', confirmLabel: 'Delete',
        message: `${s.name} (${s.id}) will be removed.${owned.length ? ` ${owned.length} class(es) will need a new class teacher.` : ''}`,
        onConfirm: () => {
          owned.forEach((c) => db.upsert('classes', Object.assign({}, c, { teacherId: '' })));
          db.remove('staff', d.id);
          ui.toast('Staff member deleted', `${s.name} was removed.`);
          EC.refresh();
        }
      });
    },
    exportStaff() {
      const rows = EC.pages.staff.list.rows();
      U.csv('educore-staff.csv', ['Staff ID', 'Name', 'Type', 'Designation', 'Department', 'Phone', 'Email', 'Joining Date', 'Base Salary (INR)', 'Status'],
        rows.map((s) => [s.id, s.name, s.type, s.designation, s.department, s.phone, s.email, s.joinDate, s.salary, s.status]));
      ui.toast('Export ready', `${num(rows.length)} staff records downloaded as CSV.`);
    }
  });
})(window.EC);
