/* EduCore — salary records, accounts & expenses */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, money, num, fmtDate, fmtMonth } = U;
  const ui = EC.ui;
  const db = EC.db;

  /* =============== Salary =============== */
  const sal = { month: '', filters: {}, sort: { key: 'id', dir: 'asc' } };

  function markPaid(ids, month) {
    const all = db.kv.get('salaryPaid', {});
    all[month] = [...new Set((all[month] || []).concat(ids))];
    db.kv.set('salaryPaid', all);
  }

  function statement(id) {
    const r = EC.sel.salaryRows(sal.month).find((x) => x.id === id);
    if (!r) return;
    const school = EC.data.school();
    const line = (label, value, cls = '') => `<div class="receipt-line ${cls}"><span>${label}</span><b>${esc(value)}</b></div>`;
    ui.modal({
      title: 'Salary Statement', subtitle: `${r.name} · ${fmtMonth(r.month, true)}`,
      body: `<div class="receipt"><div class="receipt-head"><div><b>${esc(school.name)}</b><br><small>${esc(school.address)}</small></div>${ui.badge(r.status)}</div>
        ${line('Staff member', r.name)}${line('Staff ID', r.id)}${line('Designation', r.designation)}${line('Department', r.department)}${line('Salary month', fmtMonth(r.month, true))}
        ${line('Base salary', money(r.base, { decimals: true }))}${line('Allowances', `+ ${money(r.allowances, { decimals: true })}`)}${line('Deductions', `− ${money(r.deductions, { decimals: true })}`)}
        ${line('Net salary', money(r.net, { decimals: true }), 'receipt-total')}<div class="stamp">Demo statement · not an official payslip</div></div>`,
      actions: [{ label: 'Close' }, {
        label: 'Print statement', variant: 'primary', icon: 'printer', onClick: () => {
          document.body.classList.add('printing');
          window.print();
          setTimeout(() => document.body.classList.remove('printing'), 500);
          return false;
        }
      }]
    });
  }

  EC.pages.salary = {
    title: 'Salary & Staff Records',
    render(view) {
      sal.month = sal.month || EC.data.months[5];
      const rows = EC.sel.salaryRows(sal.month);
      const total = U.sum(rows, (r) => r.net);
      const paid = U.sum(rows.filter((r) => r.status === 'Paid'), (r) => r.net);
      const pending = rows.filter((r) => r.status === 'Pending').length;
      view.innerHTML = `
        ${ui.header('Salary & Staff Records', `Monthly payroll for ${fmtMonth(sal.month, true)}. Payments are simulated.`, `
          <select class="input select-inline" id="salMonth" aria-label="Salary month">${EC.data.months.slice().reverse().map((m) => `<option value="${m}"${m === sal.month ? ' selected' : ''}>${fmtMonth(m, true)}</option>`).join('')}</select>
          ${ui.button('Export', 'exportSalary', { iconName: 'download' })}
          <button type="button" class="btn btn-primary" data-action="payAll" ${pending ? '' : 'disabled'}>${ui.icon('check-check')}<span>Mark all paid</span></button>`, 'Finance / Salary')}
        ${ui.stats([
          { label: 'Monthly Payroll', value: money(total), iconName: 'banknote', sub: `${num(rows.length)} staff members` },
          { label: 'Paid', value: money(paid), iconName: 'check-circle', tone: 'green', sub: `${num(rows.length - pending)} records` },
          { label: 'Pending', value: money(total - paid), iconName: 'clock', tone: 'amber', sub: `${num(pending)} records` },
          { label: 'Total Deductions', value: money(U.sum(rows, (r) => r.deductions)), iconName: 'minus-circle', tone: 'red', sub: `Allowances ${money(U.sum(rows, (r) => r.allowances), { compact: true })}` }
        ])}
        <section class="card"><div id="salTable"></div></section>`;
      this.list = ui.listView(view.querySelector('#salTable'), {
        state: sal, noun: 'salary records', source: () => rows,
        search: (r) => `${r.name} ${r.id} ${r.designation}`, searchPlaceholder: 'Search staff member…',
        filters: [{ key: 'department', label: 'Department', options: [...new Set(rows.map((r) => r.department))].sort() }, { key: 'status', label: 'Status', options: ['Paid', 'Pending'] }],
        columns: [
          { key: 'name', label: 'Staff member', cls: 'primary', sort: (r) => r.name, render: (r) => ui.person(r.name, `${r.id} · ${r.designation}`, 'viewStaff', r.id) },
          { key: 'id', label: 'Staff ID', cls: 'nowrap', sort: (r) => r.id },
          { key: 'base', label: 'Base salary', cls: 'num', sort: (r) => r.base, render: (r) => `<span>${money(r.base)}</span>` },
          { key: 'allowances', label: 'Allowances', cls: 'num', sort: (r) => r.allowances, render: (r) => `<span>${money(r.allowances)}</span>` },
          { key: 'deductions', label: 'Deductions', cls: 'num', sort: (r) => r.deductions, render: (r) => `<span>${money(r.deductions)}</span>` },
          { key: 'net', label: 'Net salary', cls: 'num', sort: (r) => r.net, render: (r) => `<b>${money(r.net)}</b>` },
          { key: 'status', label: 'Payment', sort: (r) => r.status, render: (r) => ui.badge(r.status) },
          { key: 'actions', label: 'Actions', render: (r) => `<div class="row-actions">${ui.iconButton('Generate salary statement', 'file-text', 'salaryStatement', r.id)}${r.status === 'Pending' ? ui.iconButton('Mark as paid', 'check', 'paySalary', r.id) : ''}</div>` }
        ]
      });
      view.querySelector('#salMonth').addEventListener('change', (e) => { sal.month = e.target.value; sal.page = 1; EC.refresh(); });
    }
  };

  Object.assign(EC.actions, {
    salaryStatement: (d) => statement(d.id),
    paySalary(d) {
      const r = EC.sel.salaryRows(sal.month).find((x) => x.id === d.id);
      ui.confirm({
        title: 'Mark salary as paid?', message: `${r.name} · ${money(r.net)} for ${fmtMonth(sal.month, true)}. This is a demo record; no money is transferred.`, confirmLabel: 'Mark paid', danger: false,
        onConfirm: () => { markPaid([d.id], sal.month); ui.toast('Marked as paid', `${r.name} · ${money(r.net)} (demo)`); EC.refresh(); }
      });
    },
    payAll() {
      const pending = EC.sel.salaryRows(sal.month).filter((r) => r.status === 'Pending');
      const total = U.sum(pending, (r) => r.net);
      ui.confirm({
        title: 'Mark all salaries as paid?', message: `${pending.length} records totalling ${money(total)}. This is a demo record; no money is transferred.`, confirmLabel: 'Mark all paid', danger: false,
        onConfirm: () => { markPaid(pending.map((r) => r.id), sal.month); db.log('banknote', 'green', `Payroll for ${fmtMonth(sal.month, true)} marked as paid`); ui.toast('Payroll updated', `${pending.length} records marked paid (demo).`); EC.refresh(); }
      });
    },
    exportSalary() {
      const rows = EC.pages.salary.list.rows();
      U.csv(`educore-salary-${sal.month}.csv`, ['Staff ID', 'Name', 'Designation', 'Department', 'Base', 'Allowances', 'Deductions', 'Net', 'Status'], rows.map((r) => [r.id, r.name, r.designation, r.department, r.base, r.allowances, r.deductions, r.net, r.status]));
      ui.toast('Export ready', `${rows.length} salary records downloaded as CSV.`);
    }
  });

  /* =============== Accounts & expenses =============== */
  const acc = { filters: {}, sort: { key: 'date', dir: 'desc' } };
  const EXPENSE_CATEGORIES = ['Utilities', 'Maintenance', 'Supplies', 'Transport', 'IT & Software', 'Events', 'Other'];

  /** Income and spending per month, derived from fee payments, payroll and expenses. */
  const books = () => EC.sel.monthly().map(({ month, collected }) => {
    const payroll = EC.sel.salaryRows(month);
    const salaries = U.sum(payroll.filter((r) => r.status === 'Paid'), (r) => r.net);
    // Government grant-in-aid covers 90% of teaching payroll; booked when salaries are paid.
    const teachers = new Set(db.list('staff').filter((s) => s.type === 'Teacher').map((s) => s.id));
    const grant = Math.round(U.sum(payroll.filter((r) => r.status === 'Paid' && teachers.has(r.id)), (r) => r.net) * 0.9);
    const other = U.sum(db.list('expenses').filter((e) => e.date.startsWith(month)), (e) => e.amount);
    return { month, fees: collected, grant, salaries, other, income: collected + grant, spend: salaries + other };
  });
  EC.sel.books = books;

  function expenseForm(id) {
    const existing = id ? db.get('expenses', id) : null;
    ui.formModal({
      title: existing ? 'Edit Expense' : 'Add Expense', submitLabel: existing ? 'Save changes' : 'Add expense',
      values: existing || { date: EC.data.TODAY, method: 'Cash' },
      defs: [
        { name: 'title', label: 'Description', required: true, full: true, maxlength: 100 },
        { name: 'category', label: 'Category', type: 'select', required: true, placeholder: 'Select', options: EXPENSE_CATEGORIES },
        { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1, max: 10000000, integer: true },
        { name: 'date', label: 'Date', type: 'date', required: true, max: EC.data.TODAY, validate: (v) => (v > EC.data.TODAY ? 'Cannot be in the future.' : '') },
        { name: 'method', label: 'Payment method', type: 'select', required: true, options: EC.data.METHODS }
      ],
      onSubmit: (data) => {
        db.upsert('expenses', Object.assign({}, existing, data, { id: existing ? existing.id : U.uid('EXP') }));
        ui.toast(existing ? 'Expense updated' : 'Expense added', `${data.title} · ${money(data.amount)}`);
        EC.refresh();
      }
    });
  }

  EC.pages.accounts = {
    title: 'Accounts & Expenses',
    render(view) {
      const data = books();
      const income = U.sum(data, (m) => m.income);
      const spend = U.sum(data, (m) => m.spend);
      const current = data[data.length - 1];
      view.innerHTML = `
        ${ui.header('Accounts & Expenses', 'Income, payroll and operating expenses for the last six months.', `${ui.button('Export', 'exportExpenses', { iconName: 'download' })}${ui.button('Add Expense', 'addExpense', { variant: 'primary', iconName: 'plus' })}`, 'Finance / Accounts')}
        ${ui.stats([
          { label: 'Total Income', value: money(income), iconName: 'trending-up', tone: 'green', sub: `Fees ${money(U.sum(data, (m) => m.fees), { compact: true })} · Grant ${money(U.sum(data, (m) => m.grant), { compact: true })}` },
          { label: 'Total Spending', value: money(spend), iconName: 'trending-down', tone: 'red', sub: 'Paid salaries and expenses' },
          { label: 'Net Balance', value: money(income - spend), iconName: 'scale', sub: 'Six months' },
          { label: 'Expenses This Month', value: money(current.other), iconName: 'receipt', tone: 'amber', sub: 'Excluding salaries' }
        ])}
        ${ui.card('Income and Spending', ui.chartBox('cBooks', 'Monthly income compared with spending', 'lg'), { sub: 'Income = fee collection + government grant-in-aid (demo)' })}
        <section class="card"><div class="card-head card-pad" style="margin:0;padding-bottom:0"><h2>Expense Records</h2></div><div id="expTable"></div></section>`;
      ui.chart(view.querySelector('#cBooks'), {
        type: 'bar',
        data: { labels: data.map((m) => fmtMonth(m.month)), datasets: [{ label: 'Income', data: data.map((m) => m.income), backgroundColor: '#0F766E', borderRadius: 7, maxBarThickness: 32 }, { label: 'Spending', data: data.map((m) => m.spend), backgroundColor: '#F2A7B5', borderRadius: 7, maxBarThickness: 32 }] },
        options: { scales: { y: ui.moneyAxis }, plugins: { legend: { display: true }, tooltip: ui.moneyTip } }
      });
      this.list = ui.listView(view.querySelector('#expTable'), {
        state: acc, noun: 'expenses', source: () => db.list('expenses'),
        search: (e) => `${e.title} ${e.id} ${e.category}`, searchPlaceholder: 'Search expenses…',
        filters: [{ key: 'category', label: 'Category', options: EXPENSE_CATEGORIES }, { key: 'month', label: 'Month', options: EC.data.months.slice().reverse().map((m) => [m, fmtMonth(m, true)]), match: (e, v) => e.date.startsWith(v) }],
        columns: [
          { key: 'title', label: 'Description', cls: 'primary', sort: (e) => e.title, render: (e) => `<b>${esc(e.title)}</b>` },
          { key: 'category', label: 'Category', sort: (e) => e.category },
          { key: 'date', label: 'Date', cls: 'nowrap', sort: (e) => e.date, render: (e) => `<span>${fmtDate(e.date)}</span>` },
          { key: 'method', label: 'Method' },
          { key: 'amount', label: 'Amount', cls: 'num', sort: (e) => e.amount, render: (e) => `<b>${money(e.amount)}</b>` },
          { key: 'actions', label: 'Actions', render: (e) => `<div class="row-actions">${ui.iconButton('Edit expense', 'pencil', 'editExpense', e.id)}${ui.iconButton('Delete expense', 'trash-2', 'deleteExpense', e.id, 'danger')}</div>` }
        ]
      });
    }
  };

  Object.assign(EC.actions, {
    addExpense: () => expenseForm(),
    editExpense: (d) => expenseForm(d.id),
    deleteExpense(d) {
      const e = db.get('expenses', d.id);
      ui.confirm({ title: 'Delete expense?', message: `${e.title} · ${money(e.amount)} will be removed.`, confirmLabel: 'Delete', onConfirm: () => { db.remove('expenses', d.id); ui.toast('Expense deleted', e.title); EC.refresh(); } });
    },
    exportExpenses() {
      const rows = EC.pages.accounts.list.rows();
      U.csv('educore-expenses.csv', ['ID', 'Description', 'Category', 'Date', 'Method', 'Amount (INR)'], rows.map((e) => [e.id, e.title, e.category, e.date, e.method, e.amount]));
      ui.toast('Export ready', `${rows.length} expenses downloaded as CSV.`);
    }
  });
})(window.EC);
