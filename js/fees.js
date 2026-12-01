/* EduCore — fee management */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { esc, money, num, fmtDate, fmtMonth } = U;
  const ui = EC.ui;
  const db = EC.db;

  const state = { month: '', filters: {}, sort: { key: 'paidOn', dir: 'desc' } };

  const categoriesFor = (gradeName) => db.list('feeStructures').filter((s) => s.grade === gradeName);
  const allCategories = () => [...new Set(EC.data.FEE_TYPES.concat(db.list('feeStructures').map((s) => s.category)))];

  /* ---------- Receipt ---------- */
  function showReceipt(paymentId, fresh) {
    const p = db.get('payments', paymentId);
    if (!p) return ui.toast('Receipt not found', 'That payment record no longer exists.', 'error');
    const inv = EC.sel.ledger().find((r) => r.id === p.invoiceId);
    const student = db.get('students', p.studentId);
    const school = EC.data.school();
    const line = (label, value) => `<div class="receipt-line"><span>${label}</span><b>${esc(value)}</b></div>`;
    ui.modal({
      title: 'Payment Receipt', subtitle: p.id,
      body: `${fresh ? '<svg class="success-mark" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26"/><path d="M18 31l8 8 16-17"/></svg>' : ''}<div class="receipt">
        <div class="receipt-head"><div><b>${esc(school.name)}</b><br><small>${esc(school.address)}</small></div>${inv ? ui.badge(inv.status) : ''}</div>
        ${line('Student', EC.sel.studentName(p.studentId))}${line('Student ID', p.studentId)}${line('Class', student ? `${EC.sel.classLabel(student.classId)} · Section ${student.section}` : '—')}
        ${line('Fee category', p.feeType)}${line('Payment date', fmtDate(p.date))}${line('Payment method', p.method)}${line('Transaction reference', p.ref)}
        ${inv ? line('Invoice total', money(inv.total, { decimals: true })) + line('Balance remaining', money(inv.due, { decimals: true })) : ''}
        ${p.lateFee ? line('Includes late fee', money(p.lateFee, { decimals: true })) : ''}
        ${p.notes ? line('Notes', p.notes) : ''}
        <div class="receipt-line receipt-total"><span>Amount paid</span><b>${money(p.amount, { decimals: true })}</b></div>
        <div class="stamp">Simulated demo transaction · no money was moved</div>
      </div>`,
      actions: [{ label: 'Close' }, {
        label: 'Print receipt', variant: 'primary', icon: 'printer', onClick: () => {
          document.body.classList.add('printing');
          window.addEventListener('afterprint', () => document.body.classList.remove('printing'), { once: true });
          window.print();
          setTimeout(() => document.body.classList.remove('printing'), 1000);
          return false;
        }
      }]
    });
  }

  /* ---------- Collect fee ---------- */
  function collectFee(preset = {}) {
    let student = null;
    let selected = null; // { invoiceId?, feeType, total, paid, due, dueDate }
    const today = EC.data.TODAY;
    const defs = [
      { name: 'student', label: 'Student', required: true, full: true, placeholder: 'Type a name or student ID', hint: 'Students with outstanding dues are suggested first.' },
      { name: 'studentId', label: 'Student ID', readonly: true },
      { name: 'className', label: 'Class', readonly: true },
      { name: 'category', label: 'Fee category', type: 'select', required: true, full: true, options: [], placeholder: 'Select a student first' },
      { name: 'total', label: 'Total fee (₹)', readonly: true },
      { name: 'previous', label: 'Previous payment (₹)', readonly: true },
      { name: 'balance', label: 'Outstanding balance (₹)', readonly: true },
      { name: 'amount', label: 'Payment amount (₹)', type: 'number', required: true, min: 1, integer: true, validate: (v) => (selected && Number(v) > selected.due ? `Cannot exceed the outstanding balance of ${money(selected.due)}.` : '') },
      { name: 'method', label: 'Payment method', type: 'select', required: true, options: EC.data.METHODS, value: 'Cash' },
      { name: 'date', label: 'Payment date', type: 'date', required: true, value: today, max: today, min: `${EC.data.months[0]}-01`, validate: (v) => (v > today ? 'Payment date cannot be in the future.' : v < `${EC.data.months[0]}-01` ? 'Date is before this academic year.' : '') },
      { name: 'ref', label: 'Transaction reference', placeholder: 'Auto-generated for cash', validate: (v, all) => (!v && all.method !== 'Cash' ? 'Enter the UPI, bank or cheque reference.' : v && db.list('payments').some((p) => p.ref.toLowerCase() === v.toLowerCase()) ? 'This reference is already recorded.' : '') },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true, maxlength: 240 }
    ];

    ui.formModal({
      title: 'Collect Fee', subtitle: 'Simulated demo transaction — no payment gateway is connected.', size: 'lg', submitLabel: 'Record payment', defs,
      extra: `<div class="calc" aria-live="polite"><div><span>Total fee</span><b data-calc="total">—</b></div><div><span>Previously paid</span><b data-calc="paid">—</b></div><div><span>Outstanding</span><b data-calc="due">—</b></div><div><span>Remaining after payment</span><b data-calc="remaining">—</b></div></div>`,
      onMount: (form) => {
        const f = (name) => form.querySelector(`[name="${name}"]`);
        const search = f('student');
        search.setAttribute('role', 'combobox');
        search.setAttribute('aria-expanded', 'false');
        const box = document.createElement('div');
        box.className = 'combo-list';
        box.hidden = true;
        search.parentElement.appendChild(box);

        const chips = document.createElement('div');
        chips.className = 'amount-chips';
        chips.hidden = true;
        f('amount').after(chips);
        chips.addEventListener('click', (e) => {
          const chip = e.target.closest('[data-amount]');
          if (!chip) return;
          f('amount').value = chip.dataset.amount;
          f('amount').dispatchEvent(new Event('input', { bubbles: true }));
        });
        const drawChips = () => {
          chips.hidden = !selected;
          if (!selected) return;
          const half = Math.round(selected.due / 2);
          chips.innerHTML = `<button type="button" data-amount="${selected.due}">Full ${money(selected.due)}</button>${half > 0 && half < selected.due ? `<button type="button" data-amount="${half}">Half ${money(half)}</button>` : ''}`;
        };

        const calc = () => {
          const set = (k, v) => { form.querySelector(`[data-calc="${k}"]`).textContent = v; };
          set('total', selected ? money(selected.total) : '—');
          set('paid', selected ? money(selected.paid) : '—');
          set('due', selected ? money(selected.due) : '—');
          const amt = Number(f('amount').value || 0);
          set('remaining', selected ? (amt > selected.due ? 'Too high' : money(selected.due - Math.max(0, amt))) : '—');
        };

        let options = [];
        const pickCategory = () => {
          selected = options.find((o) => o.key === f('category').value) || null;
          f('total').value = selected ? selected.total : '';
          f('previous').value = selected ? selected.paid : '';
          f('balance').value = selected ? selected.due : '';
          f('amount').value = selected ? selected.due : '';
          if (selected) f('amount').max = selected.due;
          drawChips();
          calc();
        };

        const pickStudent = (id, invoiceId) => {
          student = db.get('students', id);
          if (!student) return;
          search.value = student.name;
          box.hidden = true;
          search.setAttribute('aria-expanded', 'false');
          ui.setError(form, 'student', '');
          f('studentId').value = student.id;
          f('className').value = `${EC.sel.classLabel(student.classId)} · ${student.section}`;
          const open = EC.sel.ledger().filter((r) => r.studentId === id && r.due > 0);
          options = open.map((r) => ({ key: `inv:${r.id}`, label: `${r.feeType} · ${fmtMonth(r.month, true)} — due ${money(r.due)}`, invoiceId: r.id, feeType: r.feeType, total: r.total, paid: r.paid, due: r.due }))
            .concat(categoriesFor(EC.sel.gradeOfStudent(student)).map((s) => ({ key: `new:${s.id}`, label: `New charge: ${s.category} — ${money(s.amount)}`, feeType: s.category, total: s.amount, paid: 0, due: s.amount, dueDate: s.dueDate })));
          const sel = f('category');
          sel.innerHTML = options.map((o) => `<option value="${esc(o.key)}">${esc(o.label)}</option>`).join('') || '<option value="">No fee structure for this class</option>';
          const want = invoiceId && `inv:${invoiceId}`;
          if (want && options.some((o) => o.key === want)) sel.value = want;
          pickCategory();
        };

        const suggest = () => {
          const q = search.value.trim().toLowerCase();
          const dueIds = [...new Set(EC.sel.ledger().filter((r) => r.due > 0).map((r) => r.studentId))];
          let found = [];
          if (!q) found = dueIds.slice(0, 6).map((id) => db.get('students', id)).filter(Boolean);
          else {
            const all = db.list('students');
            for (let i = 0; i < all.length && found.length < 8; i++) if (`${all[i].name} ${all[i].id}`.toLowerCase().includes(q)) found.push(all[i]);
          }
          box.innerHTML = found.map((s) => `<button type="button" class="search-item" data-pick="${s.id}">${ui.avatar(s.name)}<span><strong>${esc(s.name)}</strong><small>${s.id} · ${esc(EC.sel.classLabel(s.classId))}</small></span></button>`).join('') || '<div class="search-item"><small>No student found.</small></div>';
          box.hidden = false;
          search.setAttribute('aria-expanded', 'true');
        };

        const clearStudent = () => {
          student = null; selected = null; options = [];
          ['studentId', 'className', 'total', 'previous', 'balance', 'amount'].forEach((n) => { f(n).value = ''; });
          f('category').innerHTML = '<option value="">Select a student first</option>';
          drawChips();
          calc();
        };

        search.addEventListener('input', () => { if (student) clearStudent(); suggest(); });
        search.addEventListener('focus', () => { if (!student) suggest(); });
        search.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !box.hidden) {
            e.preventDefault();
            const first = box.querySelector('[data-pick]');
            if (first) pickStudent(first.dataset.pick);
          } else if (e.key === 'Escape' && !box.hidden) {
            e.stopPropagation();
            box.hidden = true;
          }
        });
        form.addEventListener('focusin', (e) => { if (e.target !== search && !box.contains(e.target)) box.hidden = true; });
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-pick]');
          if (b) { pickStudent(b.dataset.pick); f('amount').focus(); }
        });
        f('category').addEventListener('change', pickCategory);
        f('amount').addEventListener('input', calc);
        calc();
        if (preset.studentId) setTimeout(() => { pickStudent(preset.studentId, preset.invoiceId); f('amount').focus(); }, 0);
      },
      onSubmit: (data, form) => {
        if (!student || !selected) {
          ui.setError(form, 'student', 'Choose a student from the suggestions.');
          ui.toast('Please check the form', 'Choose a student from the suggestions.', 'error');
          return false;
        }
        let invoiceId = selected.invoiceId;
        if (!invoiceId) {
          invoiceId = U.uid('INV');
          db.upsert('invoices', { id: invoiceId, studentId: student.id, feeType: selected.feeType, month: data.date.slice(0, 7), total: selected.total, dueDate: selected.dueDate > today ? selected.dueDate : today });
        }
        const id = U.uid(`RCPT-${data.date.slice(0, 7).replace('-', '')}`);
        db.upsert('payments', { id, invoiceId, studentId: student.id, feeType: selected.feeType, amount: data.amount, lateFee: 0, method: data.method, date: data.date, ref: data.ref || `CSH-${String(Date.now()).slice(-8)}`, notes: data.notes });
        db.log('wallet', 'green', `Fee payment of ${money(data.amount)} received from ${student.name}`);
        ui.toast('Payment recorded', `${money(data.amount)} from ${student.name} (demo).`);
        EC.refresh();
        setTimeout(() => showReceipt(id, true), 230);
        return true;
      }
    });
  }

  /* ---------- Fee structure ---------- */
  function feeStructure() {
    let grade = EC.data.GRADES[0];
    let editing = null;
    const defs = [
      { name: 'category', label: 'Fee category', required: true, maxlength: 40, placeholder: 'e.g. Lab Fee' },
      { name: 'grade', label: 'Class', type: 'select', required: true, options: EC.data.GRADES },
      { name: 'amount', label: 'Amount (₹)', type: 'number', required: true, min: 1, max: 500000, integer: true },
      { name: 'dueDate', label: 'Due date', type: 'date', required: true, value: `${EC.data.months[5]}-10` },
      { name: 'year', label: 'Academic year', type: 'select', required: true, options: ['2026–27', '2027–28'] }
    ];
    ui.modal({
      title: 'Fee Structure', subtitle: 'Define fee categories and amounts for each class.', size: 'lg',
      body: `<form novalidate><div class="form-grid">${ui.fields(defs)}<datalist id="feeCats">${allCategories().map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist></div>
        <div class="page-actions" style="margin-top:12px;justify-content:flex-end">
          <button type="button" class="btn btn-ghost" data-reset hidden>Cancel edit</button>
          <button type="submit" class="btn btn-primary">${ui.icon('save')}<span data-save-label>Save fee</span></button>
        </div></form><div data-table style="margin-top:14px"></div>`,
      actions: [{ label: 'Done' }],
      onMount: (layer) => {
        const form = layer.querySelector('form');
        const f = (n) => form.querySelector(`[name="${n}"]`);
        const table = layer.querySelector('[data-table]');
        f('category').setAttribute('list', 'feeCats');
        const draw = () => {
          table.innerHTML = `<div class="card-head"><h2>${esc(grade)} fees</h2></div><div class="table-wrap"><table class="data stack"><thead><tr><th>Category</th><th class="num">Amount</th><th>Due date</th><th>Year</th><th></th></tr></thead><tbody>${categoriesFor(grade).map((s) => `<tr><td class="primary"><b>${esc(s.category)}</b></td><td class="num" data-label="Amount">${money(s.amount)}</td><td data-label="Due date" class="nowrap">${fmtDate(s.dueDate)}</td><td data-label="Year">${esc(s.year)}</td><td data-label="Edit"><div class="row-actions"><button type="button" class="icon-btn sm" data-edit="${s.id}" aria-label="Edit ${esc(s.category)}">${ui.icon('pencil')}</button></div></td></tr>`).join('')}</tbody></table></div>`;
          ui.icons();
        };
        const reset = () => {
          editing = null;
          f('category').value = ''; f('amount').value = '';
          form.querySelector('[data-reset]').hidden = true;
          form.querySelector('[data-save-label]').textContent = 'Save fee';
        };
        f('grade').addEventListener('change', () => { grade = f('grade').value; if (editing) reset(); draw(); });
        form.addEventListener('input', (e) => { if (e.target.name) ui.setError(form, e.target.name, ''); });
        form.querySelector('[data-reset]').addEventListener('click', reset);
        table.addEventListener('click', (e) => {
          const b = e.target.closest('[data-edit]');
          if (!b) return;
          editing = db.get('feeStructures', b.dataset.edit);
          ['category', 'grade', 'amount', 'dueDate', 'year'].forEach((n) => { f(n).value = editing[n]; });
          form.querySelector('[data-reset]').hidden = false;
          form.querySelector('[data-save-label]').textContent = 'Update fee';
          f('amount').focus();
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const data = ui.readForm(form, defs);
          if (!data) return;
          const same = db.list('feeStructures').find((s) => s.grade === data.grade && s.year === data.year && s.category.toLowerCase() === data.category.toLowerCase());
          if (editing && same && same.id !== editing.id) return ui.setError(form, 'category', 'This class already has that fee category.');
          const id = editing ? editing.id : same ? same.id : U.uid('FS');
          db.upsert('feeStructures', Object.assign({ id }, data));
          grade = data.grade;
          ui.toast('Fee structure saved', `${data.category} for ${data.grade}: ${money(data.amount)}`);
          reset();
          draw();
        });
        draw();
      }
    });
  }

  /* ---------- Invoice details / edit ---------- */
  function viewInvoice(id) {
    const r = EC.sel.ledger().find((x) => x.id === id);
    if (!r) return;
    const pays = db.list('payments').filter((p) => p.invoiceId === id);
    ui.modal({
      title: `${r.feeType} · ${r.studentName}`, subtitle: r.id, size: 'lg',
      body: `${ui.details([['Student ID', r.studentId], ['Class', EC.sel.classLabel(r.classId)], ['Billing month', fmtMonth(r.month, true)], ['Due date', fmtDate(r.dueDate)], ['Total amount', money(r.total)], ['Paid amount', money(r.paid)], ['Due amount', money(r.due)], ['Status', ui.badge(r.status), true]])}
        <div class="card-head" style="margin-top:20px"><h2>Payments</h2></div>
        ${pays.length ? `<div class="list">${pays.map((p) => `<div class="list-row"><span class="chip-icon tone-green">${ui.icon('check')}</span><div class="grow"><strong>${money(p.amount)} · ${esc(p.method)}</strong><small>${fmtDate(p.date)} · Ref ${esc(p.ref)}</small></div><button type="button" class="btn btn-secondary btn-sm" data-action="viewReceipt" data-id="${p.id}">Receipt</button></div>`).join('')}</div>` : ui.empty('No payments yet', 'Collect a fee to create the first receipt.', 'receipt')}`,
      actions: r.due > 0 ? [{ label: 'Close' }, { label: 'Collect fee', variant: 'primary', icon: 'wallet', onClick: () => { setTimeout(() => collectFee({ studentId: r.studentId, invoiceId: r.id }), 200); } }] : [{ label: 'Close' }]
    });
  }

  function editInvoice(id) {
    const r = EC.sel.ledger().find((x) => x.id === id);
    if (!r) return;
    ui.formModal({
      title: 'Edit fee record', subtitle: `${r.studentName} · ${r.id}`,
      defs: [
        { name: 'feeType', label: 'Fee type', type: 'select', required: true, options: [...new Set([r.feeType].concat(allCategories()))] },
        { name: 'total', label: 'Total amount (₹)', type: 'number', required: true, min: 1, integer: true, validate: (v) => (Number(v) < r.paid ? `Cannot be less than the ${money(r.paid)} already paid.` : '') },
        { name: 'dueDate', label: 'Due date', type: 'date', required: true }
      ],
      values: r,
      onSubmit: (data) => {
        db.upsert('invoices', Object.assign({}, db.get('invoices', id), data));
        ui.toast('Fee record updated', `${r.studentName} · ${money(data.total)}`);
        EC.refresh();
      }
    });
  }

  function receiptPicker() {
    ui.modal({
      title: 'Generate Receipt', subtitle: 'Search a payment by student, ID, receipt number or reference.', size: 'lg',
      body: `<input type="search" class="input" placeholder="Search payments…" aria-label="Search payments"><div class="list" data-out style="margin-top:10px"></div>`,
      actions: [{ label: 'Close' }],
      onMount: (layer) => {
        const input = layer.querySelector('input');
        const out = layer.querySelector('[data-out]');
        const draw = () => {
          const q = input.value.trim().toLowerCase();
          const found = [];
          const all = db.list('payments').slice().sort((a, b) => b.date.localeCompare(a.date));
          for (let i = 0; i < all.length && found.length < 7; i++) {
            const p = all[i];
            if (!q || `${p.id} ${p.ref} ${p.studentId} ${EC.sel.studentName(p.studentId)}`.toLowerCase().includes(q)) found.push(p);
          }
          out.innerHTML = found.map((p) => `<div class="list-row">${ui.avatar(EC.sel.studentName(p.studentId))}<div class="grow"><strong>${esc(EC.sel.studentName(p.studentId))} · ${money(p.amount)}</strong><small>${esc(p.feeType)} · ${fmtDate(p.date)} · ${esc(p.ref)}</small></div><button type="button" class="btn btn-soft btn-sm" data-action="viewReceipt" data-id="${p.id}">Receipt</button></div>`).join('') || ui.empty('No payments found', 'Try another search.', 'search-x');
          ui.icons();
        };
        input.addEventListener('input', draw);
        draw();
      }
    });
  }

  /* ---------- Page ---------- */
  EC.pages.fees = {
    title: 'Fee Management',
    render(view, param, query) {
      if (query.status) { state.filters = { status: query.status }; state.month = ''; state.page = 1; }
      const fin = EC.sel.finance();
      const series = EC.sel.monthly();
      const month = state.month || EC.data.months[5];
      const monthIndex = series.findIndex((s) => s.month === month);
      const monthValue = series[monthIndex].collected;
      const prev = monthIndex > 0 ? series[monthIndex - 1].collected : 0;
      const target = U.sum(series, (s) => s.target);

      const scoped = state.month ? db.list('payments').filter((p) => p.date.startsWith(state.month)) : db.list('payments');
      const names = EC.data.FEE_TYPES;
      const byType = names.map((t, i) => U.sum(scoped.filter((p) => (i === names.length - 1 ? !names.slice(0, -1).includes(p.feeType) : p.feeType === t)), (p) => p.amount));
      const scopedRows = state.month ? EC.sel.ledger().filter((r) => r.month === state.month) : EC.sel.ledger();
      const billed = U.sum(scopedRows, (r) => r.total);
      const rate = state.month ? U.pct(U.sum(scopedRows, (r) => r.paid), billed) : fin.rate;

      view.innerHTML = `
        ${ui.header('Fee Management', 'Manage school fee collection, payments, outstanding dues, and financial records.', `
          <select class="input select-inline" id="feeYear" aria-label="Academic year"><option>2026–27</option><option>2025–2026</option></select>
          <select class="input select-inline" id="feeMonth" aria-label="Month"><option value="">All months</option>${EC.data.months.slice().reverse().map((m) => `<option value="${m}"${m === state.month ? ' selected' : ''}>${fmtMonth(m, true)}</option>`).join('')}</select>
          ${ui.button('Export', 'exportFees', { iconName: 'download' })}
          ${ui.button('Collect Fee', 'collectFee', { variant: 'primary', iconName: 'plus' })}`, 'Finance / Fee Management')}

        ${ui.stats([
          { label: 'Total Collection', value: money(fin.total), iconName: 'trending-up', tone: 'green', sub: `${U.pct(fin.total, target)}% of ${money(target, { compact: true })} six-month target` },
          { label: 'Outstanding Dues', value: money(fin.outstanding), iconName: 'calendar-clock', tone: 'red', sub: `<b style="color:var(--danger)">${num(fin.pendingStudents)} students pending</b> · ${money(fin.overdue, { compact: true })} overdue` },
          { label: state.month && state.month !== EC.data.months[5] ? `Collection (${fmtMonth(month, true)})` : 'Collection This Month', value: money(monthValue), iconName: 'wallet', tone: 'blue', sub: prev ? `${ui.trend(U.pct(monthValue - prev, prev))} from previous month` : 'First month of the academic year' },
          { label: 'Late Fee Collected', value: money(fin.lateTotal), iconName: 'clock', tone: 'amber', sub: fin.lateCount ? `Average ${money(Math.round(fin.lateTotal / fin.lateCount))} per late payment` : 'No late payments' }
        ])}

        <div class="cols">
          ${ui.card('Collection Trends', ui.chartBox('cTrend', 'Six month collection compared with target', 'lg'), { span: 'span-6', sub: 'Last 6 months' })}
          ${ui.card('Fee Category', ui.donut('cCategory', 'Collection by fee category', `${rate}%`, 'Collected') + ui.legend(names, byType.map((v) => money(v, { compact: true }))), { span: 'span-3', sub: state.month ? fmtMonth(state.month, true) : 'All months' })}
          <section class="card quick-panel span-3">
            <header>${ui.icon('zap')}Quick Actions</header>
            <div class="quick-list">
              ${[['Collect Fee', 'collectFee', 'plus'], ['Define Fee Structure', 'feeStructure', 'sliders-horizontal'], ['View Outstanding Dues', 'viewOutstanding', 'alert-circle'], ['Generate Receipt', 'receiptPicker', 'receipt']]
                .map(([l, a, ic]) => `<button type="button" class="quick" data-action="${a}"><span class="chip-icon tone-teal">${ui.icon(ic)}</span>${l}</button>`).join('')}
            </div>
          </section>
        </div>

        <section class="card" id="feeRecords">
          <div class="card-head card-pad" style="margin:0;padding-bottom:0"><div><h2>Fee Records</h2><p>Every invoice with its payment status${state.month ? ` · billed in ${fmtMonth(state.month, true)}` : ''}</p></div></div>
          <div id="feeTable"></div>
        </section>`;

      ui.chart(view.querySelector('#cTrend'), {
        type: 'bar',
        data: {
          labels: series.map((s) => U.fmtMonth(s.month)),
          datasets: [
            { label: 'Monthly collection', data: series.map((s) => s.collected), backgroundColor: series.map((s) => (s.month === month ? '#0F766E' : '#8CCBC2')), borderRadius: 8, maxBarThickness: 36 },
            { label: 'Collection target', data: series.map((s) => s.target), backgroundColor: '#E5E9EE', borderRadius: 8, maxBarThickness: 36 }
          ]
        },
        options: { scales: { y: ui.moneyAxis }, plugins: { legend: { display: true }, tooltip: ui.moneyTip } }
      });
      ui.chart(view.querySelector('#cCategory'), ui.donutConfig(names, byType, ui.moneyTip));

      this.list = ui.listView(view.querySelector('#feeTable'), {
        state, noun: 'fee records',
        source: () => (state.month ? EC.sel.ledger().filter((r) => r.month === state.month) : EC.sel.ledger()),
        search: (r) => `${r.studentName} ${r.studentId} ${r.feeType} ${r.id}`,
        searchPlaceholder: 'Search student, ID or invoice…',
        filters: [
          { key: 'grade', label: 'Class', options: EC.data.GRADES, match: (r, v) => EC.sel.gradeOfStudent({ classId: r.classId }) === v },
          { key: 'status', label: 'Status', options: [['Outstanding', 'All outstanding'], 'Paid', 'Partial', 'Pending', 'Overdue'], match: (r, v) => (v === 'Outstanding' ? r.due > 0 : r.status === v) },
          { key: 'paidOn', type: 'date', label: 'Payment date' }
        ],
        columns: [
          { key: 'studentId', label: 'Student ID', cls: 'nowrap', sort: (r) => r.studentId },
          { key: 'studentName', label: 'Student Name', cls: 'primary', sort: (r) => r.studentName, render: (r) => ui.person(r.studentName, '', 'viewInvoice', r.id) },
          { key: 'class', label: 'Class', sort: (r) => EC.data.GRADES.indexOf(EC.sel.gradeOfStudent({ classId: r.classId })), render: (r) => `<span>${esc(EC.sel.gradeOfStudent({ classId: r.classId }))}</span>` },
          { key: 'feeType', label: 'Fee Type', sort: (r) => r.feeType },
          { key: 'total', label: 'Total', cls: 'num', sort: (r) => r.total, render: (r) => `<span>${money(r.total)}</span>` },
          { key: 'paid', label: 'Paid', cls: 'num', sort: (r) => r.paid, render: (r) => `<span>${money(r.paid)}</span>` },
          { key: 'due', label: 'Due', cls: 'num', sort: (r) => r.due, render: (r) => `<span style="${r.due ? 'color:var(--danger);font-weight:650' : ''}">${money(r.due)}</span>` },
          { key: 'status', label: 'Status', sort: (r) => r.status, render: (r) => ui.badge(r.status) },
          { key: 'paidOn', label: 'Payment Date', cls: 'nowrap', sort: (r) => r.paidOn, render: (r) => `<span>${fmtDate(r.paidOn)}</span>` },
          { key: 'actions', label: 'Actions', render: (r) => `<div class="row-actions">${ui.iconButton('View details', 'eye', 'viewInvoice', r.id)}${ui.iconButton('Edit record', 'pencil', 'editInvoice', r.id)}${r.due ? ui.iconButton('Collect fee', 'wallet', 'collectFor', r.id) : ''}</div>` }
        ]
      });

      view.querySelector('#feeMonth').addEventListener('change', (e) => { state.month = e.target.value; state.page = 1; EC.refresh(); });
      view.querySelector('#feeYear').addEventListener('change', (e) => {
        if (e.target.value !== '2026–27') {
          ui.toast('Demo data not available', 'Records are included for the 2026–27 academic year only.', 'info');
          e.target.value = '2026–27';
        }
      });
      if (query.receipt || query.status) {
        history.replaceState(null, '', '#/fees');
        if (query.receipt) setTimeout(() => showReceipt(query.receipt), 50);
      }
    }
  };

  EC.collectFee = collectFee;

  Object.assign(EC.actions, {
    collectFee: () => collectFee(),
    collectFor: (d) => {
      const inv = db.get('invoices', d.id);
      collectFee({ studentId: inv.studentId, invoiceId: inv.id });
    },
    feeStructure,
    receiptPicker,
    viewReceipt: (d) => showReceipt(d.id),
    viewInvoice: (d) => viewInvoice(d.id),
    editInvoice: (d) => editInvoice(d.id),
    viewOutstanding() {
      state.filters = { status: 'Outstanding' };
      state.sort = { key: 'due', dir: 'desc' };
      state.month = '';
      state.page = 1;
      EC.refresh();
      document.querySelector('#feeRecords').scrollIntoView({ behavior: ui.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      ui.toast('Showing outstanding dues', `${num(EC.sel.finance().pendingStudents)} students have a balance.`, 'info');
    },
    exportFees() {
      const rows = EC.pages.fees.list.rows();
      U.csv('educore-fee-records.csv', ['Invoice', 'Student ID', 'Student Name', 'Class', 'Fee Type', 'Total (INR)', 'Paid (INR)', 'Due (INR)', 'Status', 'Payment Date'],
        rows.map((r) => [r.id, r.studentId, r.studentName, EC.sel.classLabel(r.classId), r.feeType, r.total, r.paid, r.due, r.status, r.paidOn]));
      ui.toast('Export ready', `${num(rows.length)} fee records downloaded as CSV.`);
    }
  });
})(window.EC);
