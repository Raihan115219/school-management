/* EduCore — dashboard */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, money, num } = U;
  const ui = EC.ui;

  const LEVELS = [['Pre-Primary', 0, 3], ['Class 1–2', 3, 5], ['Class 3–4', 5, 7], ['Class 5–6', 7, 9], ['Class 7–8', 9, 11], ['Class 9–10', 11, 13]];

  const gradeCounts = () => EC.db.remember('gradeCounts', () => {
    const counts = U.countBy(EC.db.list('students'), (s) => EC.sel.gradeOfStudent(s));
    return EC.data.GRADES.map((g) => counts[g] || 0);
  });
  EC.sel.gradeCounts = gradeCounts;

  EC.sel.growth = () => {
    const students = EC.db.list('students');
    const cutoff = U.toISO(U.addDays(new Date(), -365));
    const fresh = students.filter((s) => s.enrolled > cutoff).length;
    return U.pct(fresh, students.length - fresh);
  };

  const greeting = () => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
  };

  EC.pages.dashboard = {
    title: 'Dashboard',
    render(view) {
      const school = EC.data.school();
      const students = EC.db.list('students');
      const staff = EC.db.list('staff');
      const classes = EC.db.list('classes');
      const teachers = staff.filter((s) => s.type === 'Teacher');
      const day = EC.sel.latestSchoolDay();
      const att = EC.sel.attendanceSummary(day);
      const fin = EC.sel.finance();
      const series = EC.sel.monthly();
      const counts = gradeCounts();
      const levels = LEVELS.map(([, a, b]) => U.sum(counts.slice(a, b)));
      const week = EC.sel.schoolDays(7).map((d) => Object.assign({ date: d }, EC.sel.attendanceSummary(d)));
      const events = EC.db.list('events').filter((e) => e.date >= EC.data.TODAY).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
      const activities = EC.db.list('activities').slice().sort((a, b) => b.at - a.at).slice(0, 6);
      const todayLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const attLabel = day === EC.data.TODAY ? 'Attendance Today' : 'Latest Attendance';

      view.innerHTML = `
        <div class="page-head">
          <div>
            <h1>${greeting()}, Admin</h1>
            <p>Here's what's happening at your school today.</p>
            <div class="meta-row"><span>${ui.icon('calendar')}${esc(todayLabel)}</span><span>${ui.icon('school')}${esc(school.name)}</span></div>
          </div>
          <div class="page-actions">
            <select class="input select-inline" id="yearSelect" aria-label="Academic year"><option>2026–27</option><option>2025–2026</option></select>
            ${ui.button('Add Student', 'addStudent', { variant: 'primary', iconName: 'user-plus' })}
          </div>
        </div>

        ${ui.stats([
          { label: 'Total Students', value: num(students.length), iconName: 'graduation-cap', href: '#/students', sub: `${ui.trend(EC.sel.growth())} in 12 months` },
          { label: 'Total Teachers', value: num(teachers.length), iconName: 'users', tone: 'blue', href: '#/staff', sub: `${num(teachers.filter((t) => t.status === 'Active').length)} active teachers` },
          { label: 'Total Classes', value: num(classes.length), iconName: 'school', tone: 'amber', href: '#/classes', sub: `Across ${EC.data.GRADES.length} class levels` },
          { label: attLabel, value: `${att.rate}%`, iconName: 'calendar-check', tone: 'green', href: '#/attendance', sub: `${num(att.attended)} students present` },
          { label: 'Outstanding Fees', value: money(fin.outstanding), iconName: 'alert-circle', tone: 'red', href: '#/fees?status=Outstanding', sub: `${num(fin.pendingStudents)} students pending` },
          { label: 'Monthly Collection', value: money(fin.current), iconName: 'wallet', href: '#/fees', sub: `${ui.trend(fin.growth)} vs last month` }
        ], 'six')}

        <section class="card card-pad">
          <div class="card-head"><div><h2>Quick Actions</h2></div></div>
          <div class="quick-grid">
            ${[['Add Student', 'addStudent', 'user-plus', 'teal'], ['Collect Fee', 'collectFee', 'wallet', 'green'], ['Mark Attendance', 'markAttendance', 'calendar-check', 'blue'], ['Add Teacher', 'addStaff', 'briefcase', 'amber'], ['Create Notice', 'createNotice', 'megaphone', 'gray']]
              .map(([label, action, ic, tone]) => `<button type="button" class="quick" data-action="${action}"><span class="chip-icon tone-${tone}">${ui.icon(ic)}</span>${label}</button>`).join('')}
          </div>
        </section>

        <div class="cols">
          ${ui.card('Student Distribution', ui.donut('cLevels', 'Students by grade level', num(students.length), 'Total students') + ui.legend(LEVELS.map((l) => l[0]), levels.map(num)), { span: 'span-4' })}
          ${ui.card('Attendance Overview', ui.chartBox('cAttendance', 'Present and absent students over the last seven school days', 'lg'), { span: 'span-8', sub: 'Last 7 school days · Sunday is a holiday', action: '<a class="link" href="#/attendance">Mark attendance</a>' })}
          ${ui.card('Fee Collection Overview', ui.chartBox('cFees', 'Monthly fee collection against target', 'lg'), { span: 'span-8', sub: `${money(fin.current)} this month · ${fin.growth >= 0 ? 'up' : 'down'} ${Math.abs(fin.growth)}% from ${money(fin.previous)}`, action: '<a class="link" href="#/fees">View finance</a>' })}
          ${ui.card('Upcoming Events', `<div class="list">${events.map((e) => {
            const d = U.fromISO(e.date);
            return `<div class="list-row"><div class="date-tile"><b>${U.pad(d.getDate())}</b><span>${d.toLocaleDateString('en-GB', { month: 'short' })}</span></div><div class="grow"><button class="name-btn" data-action="viewEvent" data-id="${e.id}">${esc(e.name)}</button><small>${esc(e.time)} · ${esc(e.category)}</small></div>${ui.badge(e.status)}</div>`;
          }).join('') || ui.empty('No upcoming events', 'New events will appear here.', 'calendar')}</div>`, { span: 'span-4' })}
          ${ui.card('Class-wise Student Distribution', `<div class="chart-scroll">${ui.chartBox('cGrades', 'Number of students in each class')}</div>`, { span: 'span-8', action: '<a class="link" href="#/classes">View all</a>' })}
          ${ui.card('Recent Activities', `<div class="list">${activities.map((a) => `<div class="list-row"><span class="chip-icon tone-${a.tone}">${ui.icon(a.icon)}</span><div class="grow"><strong>${esc(a.text)}</strong><small>${U.relTime(a.at)}</small></div></div>`).join('')}</div>`, { span: 'span-4' })}
        </div>`;

      view.querySelector('#yearSelect').addEventListener('change', (e) => {
        if (e.target.value !== '2026–27') {
          ui.toast('Demo data not available', 'Records are included for the 2026–27 academic year only.', 'info');
          e.target.value = '2026–27';
        }
      });

      ui.chart(view.querySelector('#cLevels'), ui.donutConfig(LEVELS.map((l) => l[0]), levels, { callbacks: { label: (c) => ` ${num(c.raw)} students` } }));

      const line = (label, data, color, fill) => ({ label, data, borderColor: color, backgroundColor: fill, fill: true, tension: .35, borderWidth: 2.5, pointRadius: 3, pointHoverRadius: 5, pointBackgroundColor: color });
      ui.chart(view.querySelector('#cAttendance'), {
        type: 'line',
        data: {
          labels: week.map((w) => U.fmtDate(w.date, { weekday: 'short', day: 'numeric' })),
          datasets: [line('Present (incl. late)', week.map((w) => w.attended), '#0F766E', 'rgba(15,118,110,.08)'), line('Absent', week.map((w) => w.Absent), '#E11D48', 'rgba(225,29,72,.08)')]
        },
        options: { plugins: { legend: { display: true } } }
      });

      ui.chart(view.querySelector('#cFees'), {
        type: 'bar',
        data: {
          labels: series.map((s) => U.fmtMonth(s.month)),
          datasets: [
            { type: 'line', label: 'Collection target', data: series.map((s) => s.target), borderColor: '#D97706', borderDash: [6, 5], borderWidth: 2, pointRadius: 0, pointStyle: 'line' },
            { label: 'Collected', data: series.map((s) => s.collected), backgroundColor: series.map((s, i) => (i === series.length - 1 ? '#0F766E' : '#8CCBC2')), borderRadius: 8, maxBarThickness: 42 }
          ]
        },
        options: { scales: { y: ui.moneyAxis }, plugins: { legend: { display: true }, tooltip: ui.moneyTip } }
      });

      ui.chart(view.querySelector('#cGrades'), {
        type: 'bar',
        data: { labels: EC.data.GRADES.map(U.shortClass), datasets: [{ label: 'Students', data: counts, backgroundColor: '#0F766E', borderRadius: 7, maxBarThickness: 30 }] },
        options: { plugins: { tooltip: { callbacks: { title: (t) => EC.data.GRADES[t[0].dataIndex] } } } }
      });
    }
  };

  EC.actions.viewEvent = (d) => {
    const e = EC.db.get('events', d.id);
    ui.modal({ title: e.name, subtitle: e.category, size: 'sm', body: ui.details([['Date', U.fmtDate(e.date)], ['Time', e.time], ['Category', e.category], ['Status', ui.badge(e.status), true]]), actions: [{ label: 'Close' }] });
  };
})(window.EC);
