/* EduCore — reports & analytics, school settings, profile */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, money, num, pct, fmtDate, fmtMonth } = U;
  const ui = EC.ui;
  const db = EC.db;

  const state = { tab: 'enrollment', table: {} };
  const bar = (labels, datasets, extra = {}) => ({ type: 'bar', data: { labels, datasets: datasets.map((d) => Object.assign({ borderRadius: 7, maxBarThickness: 32 }, d)) }, options: Object.assign({ plugins: { legend: { display: datasets.length > 1 } } }, extra) });
  const col = (key, label, opts = {}) => Object.assign({ key, label, cls: opts.num ? 'num' : opts.primary ? 'primary' : '', sort: (r) => r[key], render: (r) => `<span>${esc(opts.format ? opts.format(r[key]) : r[key])}</span>` }, opts.extra);

  const REPORTS = {
    enrollment: {
      label: 'Enrollment', title: 'Student Enrollment Report',
      build() {
        const students = db.list('students');
        const groups = U.groupBy(students, (s) => EC.sel.gradeOfStudent(s));
        const rows = EC.data.GRADES.map((grade, i) => {
          const list = groups[grade] || [];
          const boys = list.filter((s) => s.gender === 'Male').length;
          return { id: i, grade, boys, girls: list.length - boys, total: list.length, share: pct(list.length, students.length) };
        });
        return {
          rows,
          columns: [col('grade', 'Class', { primary: true, extra: { sort: (r) => r.id } }), col('boys', 'Boys', { num: true, format: num }), col('girls', 'Girls', { num: true, format: num }), col('total', 'Total', { num: true, format: num }), col('share', 'Share', { num: true, format: (v) => `${v}%` })],
          chart: bar(rows.map((r) => U.shortClass(r.grade)), [{ label: 'Boys', data: rows.map((r) => r.boys), backgroundColor: '#0F766E' }, { label: 'Girls', data: rows.map((r) => r.girls), backgroundColor: '#93C5FD' }])
        };
      }
    },
    attendance: {
      label: 'Attendance', title: 'Attendance Report',
      build() {
        const rows = EC.sel.schoolDays(14).map((date) => Object.assign({ id: date, date }, EC.sel.attendanceSummary(date)));
        return {
          rows, sort: { key: 'date', dir: 'desc' },
          columns: [col('date', 'Date', { primary: true, format: (v) => fmtDate(v) }), col('Present', 'Present', { num: true, format: num }), col('Late', 'Late', { num: true, format: num }), col('Absent', 'Absent', { num: true, format: num }), col('Leave', 'Leave', { num: true, format: num }), col('rate', 'Attendance', { num: true, format: (v) => `${v}%` })],
          chart: { type: 'line', data: { labels: rows.map((r) => fmtDate(r.date, { day: 'numeric', month: 'short' })), datasets: [{ label: 'Attendance %', data: rows.map((r) => r.rate), borderColor: '#0F766E', backgroundColor: 'rgba(15,118,110,.1)', fill: true, tension: .35, borderWidth: 2.5 }] }, options: { scales: { y: { beginAtZero: false, suggestedMin: 88, suggestedMax: 100, ticks: { callback: (v) => `${v}%` } } } } }
        };
      }
    },
    fees: {
      label: 'Fee Collection', title: 'Fee Collection Report',
      build() {
        const rows = EC.sel.monthly().map((m) => ({ id: m.month, month: m.month, collected: m.collected, target: m.target, difference: m.collected - m.target, achieved: pct(m.collected, m.target) }));
        return {
          rows,
          columns: [col('month', 'Month', { primary: true, format: (v) => fmtMonth(v, true) }), col('collected', 'Collected', { num: true, format: money }), col('target', 'Target', { num: true, format: money }), col('difference', 'Difference', { num: true, format: money }), col('achieved', 'Achieved', { num: true, format: (v) => `${v}%` })],
          chart: bar(rows.map((r) => fmtMonth(r.month)), [{ label: 'Collected', data: rows.map((r) => r.collected), backgroundColor: '#0F766E' }, { label: 'Target', data: rows.map((r) => r.target), backgroundColor: '#E5E9EE' }], { scales: { y: ui.moneyAxis }, plugins: { legend: { display: true }, tooltip: ui.moneyTip } })
        };
      }
    },
    dues: {
      label: 'Outstanding Dues', title: 'Outstanding Dues Report',
      build() {
        const open = EC.sel.ledger().filter((r) => r.due > 0).map((r) => ({ id: r.id, studentId: r.studentId, student: r.studentName, grade: EC.sel.gradeOfStudent({ classId: r.classId }), feeType: r.feeType, due: r.due, dueDate: r.dueDate, status: r.status }));
        const byGrade = EC.data.GRADES.map((g) => U.sum(open.filter((r) => r.grade === g), (r) => r.due));
        return {
          rows: open, sort: { key: 'due', dir: 'desc' },
          note: `Total outstanding ${money(U.sum(open, (r) => r.due))} across ${num(new Set(open.map((r) => r.studentId)).size)} students.`,
          columns: [col('student', 'Student', { primary: true }), col('studentId', 'Student ID'), col('grade', 'Class'), col('feeType', 'Fee type'), col('dueDate', 'Due date', { format: (v) => fmtDate(v) }), col('due', 'Due amount', { num: true, format: money }), col('status', 'Status', { extra: { render: (r) => ui.badge(r.status) } })],
          chart: bar(EC.data.GRADES.map(U.shortClass), [{ label: 'Outstanding', data: byGrade, backgroundColor: '#E11D48' }], { scales: { y: ui.moneyAxis }, plugins: { tooltip: ui.moneyTip } })
        };
      }
    },
    staff: {
      label: 'Staff', title: 'Staff Report',
      build() {
        const groups = U.groupBy(db.list('staff'), (s) => s.department);
        const rows = Object.keys(groups).sort().map((department) => {
          const list = groups[department];
          return { id: department, department, total: list.length, teachers: list.filter((s) => s.type === 'Teacher').length, active: list.filter((s) => s.status === 'Active').length, salary: U.sum(list, (s) => s.salary) };
        });
        return {
          rows,
          columns: [col('department', 'Department', { primary: true }), col('total', 'Employees', { num: true }), col('teachers', 'Teachers', { num: true }), col('active', 'Active', { num: true }), col('salary', 'Base payroll', { num: true, format: money })],
          chart: bar(rows.map((r) => r.department), [{ label: 'Employees', data: rows.map((r) => r.total), backgroundColor: '#0F766E' }], { indexAxis: 'y' }), chartClass: 'lg'
        };
      }
    },
    exams: {
      label: 'Exam Performance', title: 'Examination Performance Report',
      build() {
        const exam = db.list('exams').filter((x) => x.status === 'Published').sort((a, b) => b.end.localeCompare(a.end))[0];
        if (!exam) return null;
        const rows = db.remember(`report-${exam.id}`, () => {
          const groups = U.groupBy(db.list('students').filter((s) => s.enrolled <= exam.end), (s) => EC.sel.gradeOfStudent(s));
          return EC.data.GRADES.map((grade, i) => {
            const results = (groups[grade] || []).map((s) => EC.sel.resultOf(exam.id, s.id));
            return { id: i, grade, students: results.length, passRate: pct(results.filter((r) => r.passed).length, results.length), cgpa: results.length ? +(U.sum(results, (r) => r.cgpa) / results.length).toFixed(2) : 0, top: results.filter((r) => r.letter === 'A1').length };
          });
        });
        return {
          rows, note: `Based on ${exam.name}, the latest published examination.`,
          columns: [col('grade', 'Class', { primary: true, extra: { sort: (r) => r.id } }), col('students', 'Students', { num: true, format: num }), col('passRate', 'Pass rate', { num: true, format: (v) => `${v}%` }), col('cgpa', 'Average CGPA', { num: true, format: (v) => v.toFixed(2) }), col('top', 'A1 students', { num: true, format: num })],
          chart: bar(rows.map((r) => U.shortClass(r.grade)), [{ label: 'Average CGPA', data: rows.map((r) => r.cgpa), backgroundColor: '#0F766E' }], { scales: { y: { max: 10 } } })
        };
      }
    }
  };

  EC.pages.reports = {
    title: 'Reports & Analytics',
    render(view) {
      const report = REPORTS[state.tab];
      const data = report.build();
      view.innerHTML = `
        ${ui.header('Reports & Analytics', 'Live summaries built from the demo records.', ui.button('Export CSV', 'exportReport', { variant: 'primary', iconName: 'download' }))}
        ${ui.tabs(Object.entries(REPORTS).map(([k, r]) => [k, r.label]), state.tab, 'reportTab')}
        ${data ? `${ui.card(report.title, `<div class="chart-scroll">${ui.chartBox('cReport', report.title, data.chartClass || 'lg')}</div>`, { sub: data.note || '' })}
        <section class="card"><div id="reportTable"></div></section>` : `<div class="card">${ui.empty('No published results', 'Publish an examination to see this report.', 'file-check-2')}</div>`}`;
      if (!data) { this.current = null; return; }
      ui.chart(view.querySelector('#cReport'), data.chart);
      const table = state.table[state.tab] || (state.table[state.tab] = {});
      const list = ui.listView(view.querySelector('#reportTable'), { state: table, columns: data.columns, source: () => data.rows, sort: data.sort, pageSize: 14, noun: 'rows' });
      this.current = { data, list, title: report.title };
    }
  };

  Object.assign(EC.actions, {
    reportTab: (d) => { state.tab = d.tab; EC.refresh(); },
    exportReport() {
      const current = EC.pages.reports.current;
      if (!current) return ui.toast('Nothing to export', 'This report has no data yet.', 'warning');
      const { columns } = current.data;
      U.csv(`educore-${state.tab}-report.csv`, columns.map((c) => c.label), current.list.rows().map((r) => columns.map((c) => r[c.key])));
      ui.toast('Export ready', `${current.title} downloaded as CSV.`);
    }
  });

  /* =============== Settings & profile =============== */
  const SCHOOL_FIELDS = [
    { name: 'name', label: 'School name', required: true, maxlength: 60 },
    { name: 'address', label: 'Address', required: true, maxlength: 100 },
    { name: 'phone', label: 'Office phone', type: 'tel', required: true },
    { name: 'email', label: 'Office email', type: 'email', required: true }
  ];

  EC.pages.settings = {
    title: 'School Settings',
    render(view) {
      const school = EC.data.school();
      view.innerHTML = `
        ${ui.header('School Settings', 'School profile and demo data.')}
        <div class="cols">
          ${ui.card('School Profile', `<form id="schoolForm" novalidate><div class="form-grid">${ui.fields(SCHOOL_FIELDS, school)}</div><div style="margin-top:14px"><button type="submit" class="btn btn-primary">${ui.icon('save')}<span>Save settings</span></button></div></form>`, { span: 'span-8' })}
          <div class="span-4 page" style="animation:none">
            ${ui.card('Academic Year', ui.details([['Current year', school.year], ['Working days', 'Monday – Saturday'], ['Currency', 'Indian Rupee (₹)'], ['Grading', 'CBSE scale, 10-point CGPA']]))}
            ${ui.card('Appearance', `<p style="color:var(--muted);margin:0 0 10px">Animations across the app. Your device's reduce-motion setting is always respected.</p>${ui.tabs([['full', 'Full animation'], ['reduced', 'Reduced']], db.kv.get('motion', 'full'), 'setMotion')}`)}
            ${ui.card('Demo Data', `<p style="color:var(--muted);margin:0 0 12px">Your changes are saved only in this browser. Resetting restores the original fictional records.</p>${ui.button('Reset demo data', 'resetDemo', { variant: 'danger', iconName: 'rotate-ccw' })}`)}
            <div class="demo-note">${ui.icon('info')}<span>This is a frontend demonstration. It has no real authentication, encryption, server or payment processing.</span></div>
          </div>
        </div>`;
      const form = view.querySelector('#schoolForm');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = ui.readForm(form, SCHOOL_FIELDS);
        if (!data) return;
        db.kv.set('school', Object.assign({}, db.kv.get('school', {}), data));
        EC.applyIdentity();
        ui.toast('Settings saved', data.name);
        EC.refresh();
      });
      form.addEventListener('input', (e) => ui.setError(form, e.target.name, ''));
    }
  };

  Object.assign(EC.actions, {
    setMotion(d) {
      EC.motion.setMode(d.tab);
      ui.toast(d.tab === 'full' ? 'Animations on' : 'Animations reduced', 'Saved for this browser.', 'info');
      EC.refresh();
    },
    resetDemo() {
      ui.confirm({
        title: 'Reset demo data?', message: 'All students, payments, attendance and other changes you made will be permanently removed from this browser.', confirmLabel: 'Reset data',
        onConfirm: () => {
          db.reset();
          ui.toast('Demo data reset', 'Reloading original records…', 'info');
          setTimeout(() => location.reload(), 900);
        }
      });
    },
    myProfile() {
      document.documentElement.classList.remove('drawer-open');
      const school = EC.data.school();
      ui.formModal({
        title: 'My Profile', subtitle: 'School Administrator', submitLabel: 'Save profile', values: school,
        defs: [
          { name: 'admin', label: 'Display name', required: true, maxlength: 40, full: true },
          { name: 'email', label: 'Email', type: 'email', required: true, full: true }
        ],
        onSubmit: (data) => {
          db.kv.set('school', Object.assign({}, db.kv.get('school', {}), data));
          EC.applyIdentity();
          ui.toast('Profile saved', data.admin);
          EC.refresh();
        }
      });
    }
  });
})(window.EC);
