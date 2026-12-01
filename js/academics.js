/* EduCore — classes, attendance, examinations, timetable */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, num, fmtDate } = U;
  const ui = EC.ui;
  const db = EC.db;

  const gradeIndex = (g) => EC.data.GRADES.indexOf(g);
  const sortedClasses = () => db.list('classes').slice().sort((a, b) => gradeIndex(a.grade) - gradeIndex(b.grade) || a.name.localeCompare(b.name));
  const classOptions = () => sortedClasses().map((c) => [c.id, `${c.grade} · ${c.name}`]);
  const studentsByClass = () => db.remember('byClass', () => U.groupBy(db.list('students'), (s) => s.classId));
  const teacherOptions = () => db.list('staff').filter((s) => s.type === 'Teacher' && s.status !== 'Inactive')
    .sort((a, b) => a.name.localeCompare(b.name)).map((s) => [s.id, `${s.name} · ${s.department}`]);
  const options = (list, current) => list.map((o) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(l)}</option>`;
  }).join('');

  /* =============== Classes & sections =============== */
  const classState = { grade: '', q: '' };

  function classForm(id) {
    const existing = id ? db.get('classes', id) : null;
    const defs = [
      { name: 'grade', label: 'Class level', type: 'select', required: true, placeholder: 'Select', options: EC.data.GRADES },
      { name: 'name', label: 'Class name', required: true, maxlength: 30, placeholder: 'e.g. Ganga', validate: (v, all) => (db.list('classes').some((c) => c.id !== id && c.grade === all.grade && c.name.toLowerCase() === v.toLowerCase()) ? 'This class already exists.' : '') },
      { name: 'teacherId', label: 'Class teacher', type: 'select', placeholder: 'Not assigned', options: teacherOptions() },
      { name: 'room', label: 'Room number', required: true, maxlength: 12, placeholder: 'e.g. B-204' },
      { name: 'year', label: 'Academic year', type: 'select', required: true, options: ['2026–27', '2027–28'] }
    ];
    if (!existing) defs.push({ name: 'sections', label: 'Sections', required: true, value: 'A', hint: 'Separate with commas, e.g. A, B', validate: (v) => (/^\s*[A-Za-z0-9]{1,8}(\s*,\s*[A-Za-z0-9]{1,8})*\s*$/.test(v) ? '' : 'Use short names separated by commas.') });
    ui.formModal({
      title: existing ? 'Edit Class' : 'Create Class', defs, values: existing || { year: '2026–27' }, submitLabel: existing ? 'Save changes' : 'Create class',
      onSubmit: (data) => {
        const record = Object.assign({}, existing, data, { id: existing ? existing.id : U.uid('CLS') });
        if (!existing) record.sections = [...new Set(data.sections.split(',').map((s) => s.trim().toUpperCase()))];
        db.upsert('classes', record);
        ui.toast(existing ? 'Class updated' : 'Class created', `${record.grade} · ${record.name}`);
        classState.grade = record.grade;
        classState.q = '';
        EC.refresh();
      }
    });
  }

  function sectionForm(id) {
    const c = db.get('classes', id);
    ui.formModal({
      title: 'Create Section', subtitle: `${c.grade} · ${c.name} — existing: ${c.sections.join(', ')}`, submitLabel: 'Add section',
      defs: [{ name: 'section', label: 'Section name', required: true, maxlength: 8, full: true, validate: (v) => (!/^[A-Za-z0-9]+$/.test(v) ? 'Use letters or numbers only.' : c.sections.includes(v.toUpperCase()) ? 'That section already exists.' : '') }],
      onSubmit: (data) => {
        const section = data.section.toUpperCase();
        db.upsert('classes', Object.assign({}, c, { sections: c.sections.concat(section) }));
        ui.toast('Section created', `Section ${section} added to ${c.grade} · ${c.name}.`);
        EC.refresh();
      }
    });
  }

  function assignTeacher(id) {
    const c = db.get('classes', id);
    ui.formModal({
      title: 'Assign Class Teacher', subtitle: `${c.grade} · ${c.name}`, submitLabel: 'Assign',
      defs: [{ name: 'teacherId', label: 'Teacher', type: 'select', required: true, full: true, placeholder: 'Select teacher', options: teacherOptions() }],
      values: c,
      onSubmit: (data) => {
        db.upsert('classes', Object.assign({}, c, data));
        ui.toast('Class teacher assigned', `${db.get('staff', data.teacherId).name} → ${c.grade} · ${c.name}`);
        EC.refresh();
      }
    });
  }

  const sectionList = (c) => c.sections.map((s) => `<span>${esc(s)}</span>`).join('');

  /** One calm card: name, room, teacher, strength. Secondary actions live in the menu. */
  function classCard(c, students, i) {
    const t = db.get('staff', c.teacherId);
    const label = `${c.grade} · ${c.name}`;
    const item = (action, iconName, text) => `<button type="button" role="menuitem" data-action="${action}" data-id="${c.id}">${ui.icon(iconName)}${text}</button>`;
    return `<article class="card class-card" style="--i:${Math.min(i, 11)}">
      <div class="class-top">
        <span class="class-mark" aria-hidden="true">${ui.icon('school')}</span>
        <div class="class-title">
          <h3><button type="button" class="class-link" data-action="classStudents" data-id="${c.id}" aria-label="View students of ${esc(label)}">${esc(c.name)}</button></h3>
          <p>Room ${esc(c.room)}</p>
        </div>
        <div class="dropdown">
          <button type="button" class="icon-btn sm" data-menu aria-haspopup="true" aria-expanded="false" aria-label="Options for ${esc(label)}">${ui.icon('more-horizontal')}</button>
          <div class="menu" role="menu">
            ${item('classStudents', 'users', 'View students')}${item('editClass', 'pencil', 'Edit class')}${item('addSection', 'plus', 'Add section')}${item('assignTeacher', 'user-check', t ? 'Change teacher' : 'Assign teacher')}
          </div>
        </div>
      </div>
      <div class="class-teacher">
        <div><small>Class teacher</small>${t ? `<strong>${esc(t.name)}</strong>` : `<button type="button" class="link class-assign" data-action="assignTeacher" data-id="${c.id}">Assign teacher</button>`}</div>
      </div>
      <div class="class-foot">
        <span><b>${num(students)}</b> students</span>
        <span class="section-pills" aria-label="Sections ${esc(c.sections.join(', '))}">${sectionList(c)}</span>
      </div>
    </article>`;
  }

  EC.pages.classes = {
    title: 'Classes & Sections',
    render(view, param, query) {
      if (query.q) { classState.q = query.q; history.replaceState(null, '', '#/classes'); }
      const classes = sortedClasses();
      const levels = EC.data.GRADES.filter((g) => classes.some((c) => c.grade === g));
      if (!levels.includes(classState.grade)) classState.grade = levels[0];
      const total = db.list('students').length;
      const sections = U.sum(classes, (c) => c.sections.length);
      const figure = (label, value, note) => `<div><dt>${label}</dt><dd>${num(value)}</dd><small>${note}</small></div>`;

      view.innerHTML = `
        ${ui.header('Classes & Sections', `Academic year ${EC.data.school().year} · choose a class level to see its classes.`, `
          <div class="class-search">${ui.icon('search')}<input type="search" class="input" id="classSearch" placeholder="Search class, teacher or room" aria-label="Search all classes" value="${esc(classState.q)}"></div>
          ${ui.button('Create Class', 'addClass', { variant: 'primary', iconName: 'plus' })}`)}
        <dl class="card summary">
          ${figure('Total classes', classes.length, `${levels.length} class levels`)}
          ${figure('Total sections', sections, 'Across all classes')}
          ${figure('Total students', total, 'Assigned to classes')}
          ${figure('Average class size', classes.length ? Math.round(total / classes.length) : 0, `${num(Math.round(total / Math.max(1, sections)))} per section`)}
        </dl>
        <div class="class-filters">
          ${ui.tabs(levels.map((g) => [g, g]), classState.grade, 'classLevel')}
        </div>
        <div id="classGrid" aria-live="polite"></div>`;

      const grid = view.querySelector('#classGrid');
      const draw = () => {
        const q = classState.q.trim().toLowerCase();
        const by = studentsByClass();
        // A search looks across every level; otherwise only the chosen level is shown.
        const found = classes.filter((c) => {
          if (!q) return c.grade === classState.grade;
          const t = db.get('staff', c.teacherId);
          return `${c.grade} ${c.name} ${c.grade} · ${c.name} ${c.room} ${t ? t.name : ''}`.toLowerCase().includes(q);
        });
        view.querySelector('.class-filters').classList.toggle('searching', !!q);
        const groups = U.groupBy(found, (c) => c.grade);
        grid.innerHTML = found.length ? levels.filter((g) => groups[g]).map((g) => {
          const list = groups[g];
          const strength = U.sum(list, (c) => (by[c.id] || []).length);
          const count = U.sum(list, (c) => c.sections.length);
          return `<section class="class-group">
            <div class="class-group-head"><h2>${esc(g)}</h2><p>${list.length} ${list.length === 1 ? 'class' : 'classes'} · ${count} ${count === 1 ? 'section' : 'sections'} · ${num(strength)} students</p></div>
            <div class="class-grid">${list.map((c, i) => classCard(c, (by[c.id] || []).length, i)).join('')}</div>
          </section>`;
        }).join('') : `<div class="card">${ui.empty('No classes found', 'Try another name, teacher or room number.', 'school')}</div>`;
        ui.icons();
      };
      view.querySelector('#classSearch').addEventListener('input', (e) => { classState.q = e.target.value; draw(); });
      draw();
    }
  };

  Object.assign(EC.actions, {
    classLevel: (d) => { classState.grade = d.tab; classState.q = ''; EC.refresh(); },
    addClass: () => classForm(),
    editClass: (d) => classForm(d.id),
    addSection: (d) => sectionForm(d.id),
    assignTeacher: (d) => assignTeacher(d.id),
    classStudents: (d) => EC.go(`#/students?class=${d.id}`)
  });

  /* =============== Attendance =============== */
  const att = { date: '', classId: '', section: '', q: '', draft: {} };
  const draftCount = () => Object.keys(att.draft).length;

  EC.pages.attendance = {
    title: 'Attendance',
    render(view) {
      const classes = sortedClasses();
      att.date = att.date || EC.sel.latestSchoolDay();
      if (!db.get('classes', att.classId)) att.classId = (classes.find((c) => c.grade === 'Class 6') || classes[0]).id;
      const cls = db.get('classes', att.classId);
      if (!cls.sections.includes(att.section)) att.section = cls.sections[0];
      const holiday = EC.sel.isHoliday(U.fromISO(att.date));
      const roster = () => (studentsByClass()[att.classId] || []).filter((s) => s.section === att.section && s.enrolled <= att.date).sort((a, b) => a.name.localeCompare(b.name));
      const current = (id) => att.draft[id] || EC.sel.statusOf(att.date, id);
      const school = holiday ? null : EC.sel.attendanceSummary(att.date);

      view.innerHTML = `
        ${ui.header('Attendance Management', school ? `School-wide on ${fmtDate(att.date)}: ${school.rate}% present (${num(school.attended)} of ${num(school.total)}).` : 'Sunday is the weekly holiday.', ui.button('Mark All Present', 'allPresent', { iconName: 'check-check' }))}
        <section class="card"><div class="toolbar">
          <input type="date" class="input filter" id="attDate" value="${att.date}" max="${EC.data.TODAY}" min="${EC.data.months[0]}-01" aria-label="Attendance date">
          <select class="input filter" id="attClass" aria-label="Class">${options(classOptions(), att.classId)}</select>
          <select class="input filter" id="attSection" aria-label="Section">${options(cls.sections.map((s) => [s, `Section ${s}`]), att.section)}</select>
          <div class="filter-search">${ui.icon('search')}<input type="search" class="input" id="attSearch" placeholder="Search name or ID…" aria-label="Search students" value="${esc(att.q)}"></div>
        </div></section>
        <div id="attStats"></div>
        <section class="card">
          <div id="attTable"></div>
          <div class="save-bar"><span id="attState" aria-live="polite"></span>${ui.button('Save Attendance', 'saveAttendance', { variant: 'primary', iconName: 'save' })}</div>
        </section>`;

      const drawStats = () => {
        const list = holiday ? [] : roster();
        const c = U.countBy(list, (s) => current(s.id));
        const rate = U.pct((c.Present || 0) + (c.Late || 0), list.length);
        view.querySelector('#attStats').innerHTML = ui.stats([
          { label: 'Present', value: num(c.Present || 0), iconName: 'check', tone: 'green', sub: 'On time' },
          { label: 'Absent', value: num(c.Absent || 0), iconName: 'x', tone: 'red', sub: `${num(c.Leave || 0)} on approved leave` },
          { label: 'Late', value: num(c.Late || 0), iconName: 'clock', tone: 'amber', sub: 'Counted as present' },
          { label: 'Attendance', value: `${rate}%`, iconName: 'percent', sub: `${num(list.length)} students in this section` }
        ]);
        view.querySelector('#attState').innerHTML = draftCount() ? `<b>${draftCount()}</b> unsaved change(s)` : (db.kv.get('attendanceSaved', {})[`${att.date}|${att.classId}|${att.section}`] ? 'Attendance saved for this section.' : 'No unsaved changes.');
        view.querySelector('[data-action="saveAttendance"]').disabled = holiday || !list.length;
        view.querySelector('[data-action="allPresent"]').disabled = holiday || !list.length;
        ui.icons();
      };
      const drawTable = () => {
        const host = view.querySelector('#attTable');
        const q = att.q.trim().toLowerCase();
        const list = holiday ? [] : roster().filter((s) => !q || `${s.name} ${s.id}`.toLowerCase().includes(q));
        host.innerHTML = list.length ? `<div class="table-wrap"><table class="data stack"><thead><tr><th>Student ID</th><th>Name</th><th>Class</th><th>Section</th><th>Attendance status</th></tr></thead><tbody>${list.map((s) => `<tr>
          <td data-label="Student ID" class="nowrap">${s.id}</td><td class="primary">${ui.person(s.name, '', 'openStudent', s.id)}</td><td data-label="Class">${esc(EC.sel.classLabel(s.classId))}</td><td data-label="Section">${esc(s.section)}</td>
          <td data-label="Status" class="wide"><div class="segmented" role="group" aria-label="Attendance for ${esc(s.name)}">${['Present', 'Absent', 'Late', 'Leave'].map((st) => `<button type="button" class="s-${st}" data-student="${s.id}" data-status="${st}" aria-pressed="${current(s.id) === st}">${st}</button>`).join('')}</div></td></tr>`).join('')}</tbody></table></div>`
          : holiday ? ui.empty('Weekly holiday', `${fmtDate(att.date, { weekday: 'long', day: 'numeric', month: 'long' })} is not a school day. Choose another date.`, 'calendar-off') : ui.empty('No students found', 'Choose another class or search term.', 'users');
        ui.icons();
      };

      view.querySelector('#attTable').addEventListener('click', (e) => {
        const b = e.target.closest('[data-status]');
        if (!b) return;
        const { student, status } = b.dataset;
        if (EC.sel.statusOf(att.date, student) === status) delete att.draft[student];
        else att.draft[student] = status;
        b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        drawStats();
      });

      // Changing the sheet with unsaved marks asks first.
      const change = (input, apply) => {
        const run = () => { att.draft = {}; apply(); EC.refresh(); };
        if (!draftCount()) return run();
        EC.refresh();
        ui.confirm({ title: 'Discard unsaved marks?', message: 'You have attendance changes that are not saved.', confirmLabel: 'Discard', onConfirm: run });
      };
      view.querySelector('#attDate').addEventListener('change', (e) => {
        const v = e.target.value;
        if (!v || v > EC.data.TODAY || v < `${EC.data.months[0]}-01`) { ui.toast('Date not available', 'Choose a date in this academic year, up to today.', 'warning'); e.target.value = att.date; return; }
        change(e.target, () => { att.date = v; });
      });
      view.querySelector('#attClass').addEventListener('change', (e) => { const v = e.target.value; change(e.target, () => { att.classId = v; }); });
      view.querySelector('#attSection').addEventListener('change', (e) => { const v = e.target.value; change(e.target, () => { att.section = v; }); });
      view.querySelector('#attSearch').addEventListener('input', (e) => { att.q = e.target.value; drawTable(); });

      this.sheet = { roster, current, drawStats, drawTable };
      drawStats();
      drawTable();
    }
  };

  Object.assign(EC.actions, {
    allPresent() {
      const sheet = EC.pages.attendance.sheet;
      sheet.roster().forEach((s) => {
        if (EC.sel.statusOf(att.date, s.id) === 'Present') delete att.draft[s.id];
        else att.draft[s.id] = 'Present';
      });
      sheet.drawTable();
      sheet.drawStats();
      ui.toast('All marked present', 'Press Save Attendance to keep this change.', 'info');
    },
    saveAttendance() {
      const sheet = EC.pages.attendance.sheet;
      const list = sheet.roster();
      const marks = {};
      list.forEach((s) => { marks[s.id] = sheet.current(s.id); });
      EC.sel.saveAttendance(att.date, marks);
      db.kv.set('attendanceSaved', Object.assign({}, db.kv.get('attendanceSaved', {}), { [`${att.date}|${att.classId}|${att.section}`]: true }));
      att.draft = {};
      const label = `${EC.sel.classLabel(att.classId)} · Section ${att.section}`;
      db.log('calendar-check', 'blue', `Attendance submitted for ${label}`);
      ui.toast('Attendance saved', `${list.length} students · ${label}`);
      EC.refresh();
    }
  });

  /* =============== Examinations & results =============== */
  const ex = { tab: 'list', examId: '', classId: '', filters: {} };
  const TIMES = '10:00 AM – 12:30 PM';

  const examDays = (exam) => {
    const days = [];
    let d = U.fromISO(exam.start);
    while (days.length < EC.data.SUBJECTS.length) {
      if (!EC.sel.isHoliday(d)) days.push(U.toISO(d));
      d = U.addDays(d, 1);
    }
    return days;
  };
  const completed = () => db.list('exams').filter((x) => x.end < EC.data.TODAY);

  function examForm() {
    ui.formModal({
      title: 'Add Examination', submitLabel: 'Schedule exam',
      defs: [
        { name: 'name', label: 'Examination name', required: true, full: true, maxlength: 60 },
        { name: 'start', label: 'Start date', type: 'date', required: true, min: EC.data.TODAY, validate: (v) => (v < EC.data.TODAY ? 'Choose today or a later date.' : '') },
        { name: 'end', label: 'End date', type: 'date', required: true, validate: (v, all) => (v < all.start ? 'Must be on or after the start date.' : '') },
        { name: 'grades', label: 'Classes', type: 'select', required: true, full: true, options: ['Nursery – Class 10', 'Class 1 – Class 10', 'Class 9 – Class 10'] }
      ],
      onSubmit: (data) => {
        db.upsert('exams', Object.assign({ id: U.uid('EXM'), status: 'Scheduled' }, data));
        ui.toast('Examination scheduled', data.name);
        EC.refresh();
      }
    });
  }

  function marksForm(studentId) {
    const exam = db.get('exams', ex.examId);
    const s = db.get('students', studentId);
    ui.formModal({
      title: 'Edit Marks', subtitle: `${s.name} · ${exam.name}`, submitLabel: 'Save marks',
      defs: EC.data.SUBJECTS.map((subject) => ({ name: subject, label: subject, type: 'number', required: true, min: 0, max: 100, integer: true, value: EC.sel.markOf(exam.id, studentId, subject) })),
      extra: '<div class="calc"><div><span>Total</span><b data-total></b></div><div><span>CGPA</span><b data-cgpa></b></div><div><span>Grade</span><b data-letter></b></div><div><span>Result</span><b data-result></b></div></div>',
      onMount: (form) => {
        const calc = () => {
          const marks = EC.data.SUBJECTS.map((sub) => Number(form.querySelector(`[name="${sub}"]`).value));
          const valid = marks.every((m) => m >= 0 && m <= 100);
          const r = U.overall(marks);
          const set = (k, v) => { form.querySelector(`[data-${k}]`).textContent = valid ? v : '—'; };
          set('total', `${r.total}/700`);
          set('cgpa', r.cgpa.toFixed(2));
          set('letter', r.letter);
          set('result', r.passed ? 'Pass' : 'Fail');
        };
        form.addEventListener('input', calc);
        calc();
      },
      onSubmit: (data) => {
        const all = db.kv.get('marks', {});
        all[exam.id] = all[exam.id] || {};
        all[exam.id][studentId] = data;
        db.kv.set('marks', all);
        ui.toast('Marks saved', `${s.name} · ${exam.name}`);
        EC.refresh();
      }
    });
  }

  EC.pages.exams = {
    title: 'Examinations & Results',
    render(view) {
      const exams = db.list('exams').slice().sort((a, b) => b.start.localeCompare(a.start));
      view.innerHTML = `
        ${ui.header('Examinations & Results', 'Schedules, subject marks, CGPA and result publication.', ui.button('Add Examination', 'addExam', { variant: 'primary', iconName: 'plus' }))}
        ${ui.stats([
          { label: 'Examinations', value: num(exams.length), iconName: 'file-text', sub: 'This academic year' },
          { label: 'Upcoming', value: num(exams.filter((x) => x.start > EC.data.TODAY).length), iconName: 'calendar-clock', tone: 'blue', sub: 'Scheduled ahead' },
          { label: 'Published Results', value: num(exams.filter((x) => x.status === 'Published').length), iconName: 'file-check-2', tone: 'green', sub: 'Visible on student profiles' },
          { label: 'Awaiting Publication', value: num(exams.filter((x) => x.status === 'Draft').length), iconName: 'file-clock', tone: 'amber', sub: 'Draft results' }
        ])}
        ${ui.tabs([['list', 'Examinations'], ['schedule', 'Exam Schedule'], ['results', 'Results']], ex.tab, 'examTab')}
        <div id="examPanel"></div>`;
      const panel = view.querySelector('#examPanel');

      if (ex.tab === 'list') {
        panel.innerHTML = '<section class="card"><div id="examList"></div></section>';
        ui.listView(panel.querySelector('#examList'), {
          state: ex.listState || (ex.listState = {}), noun: 'examinations', source: () => exams,
          columns: [
            { key: 'name', label: 'Examination', cls: 'primary', sort: (x) => x.name, render: (x) => `<b>${esc(x.name)}</b>` },
            { key: 'start', label: 'Starts', sort: (x) => x.start, render: (x) => `<span>${fmtDate(x.start)}</span>` },
            { key: 'end', label: 'Ends', sort: (x) => x.end, render: (x) => `<span>${fmtDate(x.end)}</span>` },
            { key: 'grades', label: 'Classes' },
            { key: 'status', label: 'Result status', sort: (x) => x.status, render: (x) => ui.badge(x.status) },
            { key: 'actions', label: 'Actions', render: (x) => `<div class="row-actions" style="gap:6px">${ui.button('Schedule', 'examSchedule', { small: true, data: { id: x.id } })}${x.end < EC.data.TODAY ? ui.button('Results', 'examResults', { small: true, variant: 'soft', data: { id: x.id } }) + ui.button(x.status === 'Published' ? 'Unpublish' : 'Publish', 'togglePublish', { small: true, variant: x.status === 'Published' ? 'secondary' : 'primary', data: { id: x.id } }) : ''}</div>` }
          ]
        });
      } else if (ex.tab === 'schedule') {
        if (!db.get('exams', ex.examId)) ex.examId = (exams.filter((x) => x.start >= EC.data.TODAY).pop() || exams[0]).id;
        const exam = db.get('exams', ex.examId);
        const days = examDays(exam);
        panel.innerHTML = `<section class="card"><div class="toolbar"><select class="input filter" id="exPick" aria-label="Examination" style="flex-basis:280px">${options(exams.map((x) => [x.id, x.name]), ex.examId)}</select></div>
          <div class="table-wrap"><table class="data stack"><thead><tr><th>Subject</th><th>Date</th><th>Day</th><th>Time</th><th>Full marks</th></tr></thead><tbody>${EC.data.SUBJECTS.map((s, i) => `<tr><td class="primary"><b>${s}</b></td><td data-label="Date">${fmtDate(days[i])}</td><td data-label="Day">${fmtDate(days[i], { weekday: 'long' })}</td><td data-label="Time">${TIMES}</td><td data-label="Full marks">100</td></tr>`).join('')}</tbody></table></div></section>`;
      } else {
        const done = completed();
        if (!done.some((x) => x.id === ex.examId)) ex.examId = done.length ? done.sort((a, b) => b.end.localeCompare(a.end))[0].id : '';
        if (!ex.examId) { panel.innerHTML = `<div class="card">${ui.empty('No completed examinations', 'Results appear after an examination ends.', 'file-clock')}</div>`; return; }
        const exam = db.get('exams', ex.examId);
        const classes = sortedClasses().filter((c) => gradeIndex(c.grade) >= (exam.grades.startsWith('Nursery') ? 0 : exam.grades.startsWith('Class 9') ? 11 : 3));
        if (!classes.some((c) => c.id === ex.classId)) ex.classId = (classes.find((c) => c.grade === 'Class 6') || classes[0]).id;
        const results = (studentsByClass()[ex.classId] || []).filter((s) => s.enrolled <= exam.end).map((s) => Object.assign({ id: s.id, name: s.name, section: s.section }, EC.sel.resultOf(exam.id, s.id)));
        const passed = results.filter((r) => r.passed).length;
        const letters = U.LETTERS;
        const spread = U.countBy(results, (r) => r.letter);
        panel.innerHTML = `<div class="page">
          <section class="card"><div class="toolbar">
            <select class="input filter" id="exPick" aria-label="Examination" style="flex-basis:240px">${options(done.map((x) => [x.id, x.name]), ex.examId)}</select>
            <select class="input filter" id="exClass" aria-label="Class" style="flex-basis:200px">${options(classes.map((c) => [c.id, `${c.grade} · ${c.name}`]), ex.classId)}</select>
            ${ui.badge(exam.status)}
            ${ui.button(exam.status === 'Published' ? 'Unpublish' : 'Publish results', 'togglePublish', { small: true, variant: exam.status === 'Published' ? 'secondary' : 'primary', data: { id: exam.id } })}
            ${ui.button('Export CSV', 'exportResults', { small: true, iconName: 'download' })}
          </div></section>
          <div class="cols">
            ${ui.card('Grade Distribution', ui.chartBox('cGradesDist', 'Number of students per letter grade', 'sm'), { span: 'span-8' })}
            ${ui.card('Class Summary', ui.details([['Students', num(results.length)], ['Pass rate', `${U.pct(passed, results.length)}%`], ['Average CGPA', results.length ? (U.sum(results, (r) => r.cgpa) / results.length).toFixed(2) : '0.00'], ['Highest total', `${Math.max(0, ...results.map((r) => r.total))}/700`]]), { span: 'span-4' })}
          </div>
          <section class="card"><div id="resultList"></div></section></div>`;
        ui.chart(panel.querySelector('#cGradesDist'), { type: 'bar', data: { labels: letters, datasets: [{ label: 'Students', data: letters.map((l) => spread[l] || 0), backgroundColor: letters.map((l) => (l === 'E' ? '#E11D48' : '#0F766E')), borderRadius: 7, maxBarThickness: 36 }] } });
        const markCol = (subject, i) => ({ key: subject, label: subject, cls: 'num', sort: (r) => r.marks[i].mark, render: (r) => `<span title="Grade ${U.grade(r.marks[i].mark).letter}" style="${r.marks[i].mark < 33 ? 'color:var(--danger);font-weight:700' : ''}">${r.marks[i].mark}</span>` });
        ex.resultList = ui.listView(panel.querySelector('#resultList'), {
          state: ex.filters, noun: 'results', source: () => results, search: (r) => `${r.name} ${r.id}`, searchPlaceholder: 'Search student…', sort: { key: 'total', dir: 'desc' },
          columns: [{ key: 'name', label: 'Student', cls: 'primary', sort: (r) => r.name, render: (r) => ui.person(r.name, `${r.id} · ${r.section}`, 'openStudent', r.id) }]
            .concat(EC.data.SUBJECTS.map(markCol))
            .concat([
              { key: 'total', label: 'Total', cls: 'num', sort: (r) => r.total, render: (r) => `<b>${r.total}</b>` },
              { key: 'cgpa', label: 'CGPA', cls: 'num', sort: (r) => r.cgpa, render: (r) => `<span>${r.cgpa.toFixed(2)}</span>` },
              { key: 'letter', label: 'Grade', render: (r) => ui.badge(r.letter, r.passed ? 'green' : 'red') },
              { key: 'actions', label: 'Actions', render: (r) => `<div class="row-actions">${ui.iconButton('Edit marks', 'pencil', 'editMarks', r.id)}</div>` }
            ])
        });
        ex.results = results;
      }
      const pick = panel.querySelector('#exPick');
      if (pick) pick.addEventListener('change', (e) => { ex.examId = e.target.value; ex.filters = {}; EC.refresh(); });
      const cls = panel.querySelector('#exClass');
      if (cls) cls.addEventListener('change', (e) => { ex.classId = e.target.value; ex.filters = {}; EC.refresh(); });
    }
  };

  Object.assign(EC.actions, {
    examTab: (d) => { ex.tab = d.tab; EC.refresh(); },
    addExam: examForm,
    editMarks: (d) => marksForm(d.id),
    examSchedule: (d) => { ex.tab = 'schedule'; ex.examId = d.id; EC.refresh(); },
    examResults: (d) => { ex.tab = 'results'; ex.examId = d.id; ex.filters = {}; EC.refresh(); },
    togglePublish(d) {
      const exam = db.get('exams', d.id);
      const publish = exam.status !== 'Published';
      ui.confirm({
        title: publish ? 'Publish results?' : 'Unpublish results?', danger: !publish, confirmLabel: publish ? 'Publish' : 'Unpublish',
        message: publish ? `${exam.name} results will appear on student profiles. This demo sends no messages.` : `${exam.name} results will be hidden from student profiles.`,
        onConfirm: () => {
          db.upsert('exams', Object.assign({}, exam, { status: publish ? 'Published' : 'Draft' }));
          if (publish) db.log('file-check-2', 'amber', `${exam.name} results published`);
          ui.toast(publish ? 'Results published' : 'Results unpublished', exam.name);
          EC.refresh();
        }
      });
    },
    exportResults() {
      const rows = ex.resultList.rows();
      U.csv('educore-results.csv', ['Student ID', 'Name', 'Section', ...EC.data.SUBJECTS, 'Total', 'CGPA', 'Grade'], rows.map((r) => [r.id, r.name, r.section, ...r.marks.map((m) => m.mark), r.total, r.cgpa, r.letter]));
      ui.toast('Export ready', `${rows.length} results downloaded as CSV.`);
    }
  });

  /* =============== Timetable =============== */
  const tt = { classId: '', section: '', day: 0 };
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const PERIODS = [['08:00', '08:45'], ['08:50', '09:35'], ['09:40', '10:25'], ['10:55', '11:40'], ['11:45', '12:30'], ['12:35', '13:20']];
  const TONE = { Hindi: 'teal', English: 'blue', Mathematics: 'amber', Science: 'green', 'Social Science': 'gray', 'Computer Science': 'blue', Sanskrit: 'red' };
  const clock = (t) => {
    const [h, m] = t.split(':').map(Number);
    return `${h % 12 || 12}:${U.pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
  };

  function slot(day, period) {
    const key = `${tt.classId}-${tt.section}`;
    const saved = (db.kv.get('timetable', {})[key] || {})[`${day}-${period}`];
    if (saved) return saved;
    const subject = EC.data.SUBJECTS[(U.hash(key) + day * 3 + period) % EC.data.SUBJECTS.length];
    const pool = db.list('staff').filter((s) => s.type === 'Teacher' && s.status === 'Active' && s.department === subject);
    const cls = db.get('classes', tt.classId);
    return { subject, teacherId: pool.length ? pool[U.hash(`${key}${subject}`) % pool.length].id : '', room: cls.room, start: PERIODS[period][0], end: PERIODS[period][1] };
  }
  const teacherName = (id) => (db.get('staff', id) || { name: 'To be assigned' }).name;

  function slotForm(day, period) {
    const s = slot(day, period);
    ui.formModal({
      title: 'Edit Period', subtitle: `${DAYS[day]} · Period ${period + 1} · ${EC.sel.classLabel(tt.classId)} (${tt.section})`,
      values: s, submitLabel: 'Save period',
      defs: [
        { name: 'subject', label: 'Subject', type: 'select', required: true, options: EC.data.SUBJECTS },
        { name: 'teacherId', label: 'Teacher', type: 'select', required: true, placeholder: 'Select teacher', options: teacherOptions() },
        { name: 'room', label: 'Room', required: true, maxlength: 12, full: true },
        { name: 'start', label: 'Start time', type: 'time', required: true },
        { name: 'end', label: 'End time', type: 'time', required: true, validate: (v, all) => (v <= all.start ? 'Must be after the start time.' : '') }
      ],
      onSubmit: (data) => {
        const all = db.kv.get('timetable', {});
        const key = `${tt.classId}-${tt.section}`;
        all[key] = Object.assign({}, all[key], { [`${day}-${period}`]: data });
        db.kv.set('timetable', all);
        ui.toast('Timetable updated', `${DAYS[day]} · ${data.subject}`);
        EC.refresh();
      }
    });
  }

  EC.pages.timetable = {
    title: 'Timetable',
    render(view) {
      const classes = sortedClasses();
      if (!db.get('classes', tt.classId)) {
        tt.classId = (classes.find((c) => c.grade === 'Class 6') || classes[0]).id;
        const today = new Date().getDay();
        tt.day = today >= 1 ? today - 1 : 0;
      }
      const cls = db.get('classes', tt.classId);
      if (!cls.sections.includes(tt.section)) tt.section = cls.sections[0];
      const cell = (d, p) => {
        const s = slot(d, p);
        return `<button type="button" class="slot tone-${TONE[s.subject] || 'gray'}" data-action="editSlot" data-day="${d}" data-period="${p}" aria-label="Edit ${DAYS[d]} period ${p + 1}, ${esc(s.subject)}"><b>${esc(s.subject)}</b><span>${esc(teacherName(s.teacherId))}</span><span>Room ${esc(s.room)}${s.start !== PERIODS[p][0] || s.end !== PERIODS[p][1] ? ` · ${clock(s.start)} – ${clock(s.end)}` : ''}</span></button>`;
      };
      view.innerHTML = `
        ${ui.header('Timetable', 'Weekly routine, Monday to Saturday. Select a period to edit it.', ui.button('Print', 'printTimetable', { iconName: 'printer' }))}
        <section class="card"><div class="toolbar">
          <select class="input filter" id="ttClass" aria-label="Class" style="flex-basis:220px">${options(classOptions(), tt.classId)}</select>
          <select class="input filter" id="ttSection" aria-label="Section">${options(cls.sections.map((s) => [s, `Section ${s}`]), tt.section)}</select>
        </div></section>
        <section class="card card-pad timetable-wrap"><div class="table-wrap"><table class="timetable">
          <thead><tr><th style="width:96px">Time</th>${DAYS.map((d) => `<th scope="col">${d}</th>`).join('')}</tr></thead>
          <tbody>${PERIODS.map(([a, b], p) => `${p === 3 ? '<tr class="break-row"><td colspan="7">Lunch break · 10:25 AM – 10:55 AM</td></tr>' : ''}<tr><th scope="row">Period ${p + 1}<small>${clock(a)}<br>${clock(b)}</small></th>${DAYS.map((_, d) => `<td>${cell(d, p)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div></section>
        <div class="day-list">
          ${ui.tabs(DAYS.map((d, i) => [String(i), d.slice(0, 3)]), String(tt.day), 'ttDay')}
          <section class="card card-pad" style="margin-top:12px"><div class="card-head"><h2>${DAYS[tt.day]}</h2></div><div class="list">${PERIODS.map((_, p) => `<div class="list-row"><div class="grow">${cell(tt.day, p)}</div></div>`).join('')}</div></section>
        </div>`;
      view.querySelector('#ttClass').addEventListener('change', (e) => { tt.classId = e.target.value; EC.refresh(); });
      view.querySelector('#ttSection').addEventListener('change', (e) => { tt.section = e.target.value; EC.refresh(); });
    }
  };

  Object.assign(EC.actions, {
    editSlot: (d) => slotForm(+d.day, +d.period),
    ttDay: (d) => { tt.day = +d.tab; EC.refresh(); },
    printTimetable: () => window.print()
  });
})(window.EC);
