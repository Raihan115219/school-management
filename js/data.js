/* EduCore — centralized mock data + localStorage-backed store.
   Seed data is generated deterministically; only the user's changes are persisted. */
(function (EC) {
  'use strict';
  const U = EC.util;
  const { pad, toISO, addDays, addMonths, monthKey, rng, hash } = U;

  const NOW = new Date();
  const TODAY = toISO(NOW);

  /* ---------- Reference lists ---------- */
  const GRADES = ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  const GRADE_COUNTS = [420, 520, 600, 960, 940, 920, 900, 880, 860, 840, 780, 720, 665]; // 10,005
  const CLASSES_PER_GRADE = [5, 5, 5, 8, 8, 8, 7, 7, 7, 7, 7, 6, 6]; // 86
  const CLASS_NAMES = ['Ganga', 'Yamuna', 'Narmada', 'Godavari', 'Kaveri', 'Krishna', 'Saraswati', 'Tapti'];
  const FEE_TYPES = ['Tuition Fee', 'Admission Fee', 'Examination Fee', 'Transport Fee', 'Other Fees'];
  const METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque'];
  const REF_PREFIX = { Cash: 'CSH', UPI: 'UPI', 'Bank Transfer': 'NEFT', Cheque: 'CHQ' };
  const SUBJECTS = ['Hindi', 'English', 'Mathematics', 'Science', 'Social Science', 'Computer Science', 'Sanskrit'];
  const DEPARTMENTS = ['Hindi', 'English', 'Mathematics', 'Science', 'Computer Science', 'Social Science', 'Sanskrit', 'Physical Education', 'Art & Music'];
  const SUPPORT_ROLES = [
    ['Office Executive', 'Administration', 24000], ['Accountant', 'Accounts', 32000], ['Librarian', 'Library', 30000],
    ['Bus Driver', 'Transport', 19000], ['Security Guard', 'Security', 15000], ['Lab Assistant', 'Science', 21000]
  ];

  const MALE = ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Reyansh', 'Ishaan', 'Rohan', 'Kabir', 'Dhruv', 'Ayaan', 'Atharv', 'Karthik', 'Rahul', 'Siddharth', 'Nikhil', 'Pranav', 'Yash', 'Harsh', 'Manav', 'Aryan', 'Devansh', 'Om', 'Farhan', 'Gurpreet', 'Joseph', 'Sanjay', 'Varun'];
  const FEMALE = ['Aadhya', 'Ananya', 'Diya', 'Saanvi', 'Ira', 'Myra', 'Kiara', 'Meera', 'Priya', 'Riya', 'Kavya', 'Isha', 'Nandini', 'Sneha', 'Pooja', 'Zoya', 'Fatima', 'Simran', 'Harleen', 'Anjali', 'Lakshmi', 'Tanvi', 'Shreya', 'Neha', 'Aisha', 'Navya'];
  const SURNAMES = ['Sharma', 'Verma', 'Gupta', 'Patel', 'Iyer', 'Nair', 'Reddy', 'Khan', 'Mehta', 'Joshi', 'Mishra', 'Yadav', 'Chatterjee', 'Das', 'Kapoor', 'Malhotra', 'Rao', 'Pillai', 'Ansari', 'Fernandes', 'Bose', 'Chauhan'];
  const LAST_M = SURNAMES.concat('Singh');
  const LAST_F = SURNAMES.concat('Kaur');
  const AREAS = ['Dwarka', 'Rohini', 'Saket', 'Janakpuri', 'Vasant Kunj', 'Pitampura', 'Lajpat Nagar', 'Karol Bagh', 'Mayur Vihar', 'Paschim Vihar', 'Uttam Nagar', 'Hauz Khas'];

  const phone = (r) => `+91 ${r.pick(['6', '7', '8', '9'])}${pad(r.int(0, 9999), 4)} ${pad(r.int(0, 99999), 5)}`;
  const person = (r, male) => `${r.pick(male ? MALE : FEMALE)} ${r.pick(male ? LAST_M : LAST_F)}`;
  const address = (r) => `${r.int(2, 198)}, Sector ${r.int(1, 23)}, ${r.pick(AREAS)}, New Delhi`;
  const daysAgo = (n) => toISO(addDays(NOW, -n));
  const daysAhead = (n) => toISO(addDays(NOW, n));

  /* ---------- Seed builders ---------- */
  function buildStaff() {
    const r = rng(77);
    const list = [];
    const designations = [['PGT Teacher', 50000], ['TGT Teacher', 42000], ['PRT Teacher', 34000], ['Senior Teacher', 46000], ['Assistant Teacher', 28000]];
    for (let i = 0; i < 186; i++) {
      const isTeacher = i < 148;
      const male = r() < 0.48;
      const name = person(r, male);
      let designation, department, base;
      if (isTeacher) {
        [designation, base] = i < 9 ? ['Head of Department', 60000] : r.pick(designations);
        department = DEPARTMENTS[i % DEPARTMENTS.length];
      } else {
        [designation, department, base] = SUPPORT_ROLES[(i - 148) % SUPPORT_ROLES.length];
      }
      // 142 of 148 teachers are active.
      let status = 'Active';
      if (isTeacher && i % 25 === 12) status = i % 50 === 12 ? 'On Leave' : 'Inactive';
      if (!isTeacher && i % 17 === 5) status = 'On Leave';
      list.push({
        id: `EMP-${pad(i + 1, 4)}`, name, type: isTeacher ? 'Teacher' : 'Staff', designation, department,
        phone: phone(r), email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}${i + 1}@navjyoti.example`,
        joinDate: daysAgo(r.int(60, 3600)), salary: base + r.int(0, 12) * 500, status
      });
    }
    return list;
  }

  function buildClasses(teachers) {
    const list = [];
    let n = 0;
    GRADES.forEach((gradeName, g) => {
      for (let c = 0; c < CLASSES_PER_GRADE[g]; c++) {
        list.push({
          id: `CLS-${pad(n + 1, 3)}`, grade: gradeName, name: CLASS_NAMES[c],
          sections: n % 3 === 0 ? ['A', 'B', 'C'] : ['A', 'B'],
          teacherId: teachers[(n + 9) % 140].id,
          room: `${'ABC'[n % 3]}-${100 * (1 + (n % 4)) + 1 + (n % 12)}`,
          year: '2026–27'
        });
        n++;
      }
    });
    return list;
  }

  function buildStudents(classes) {
    const r = rng(2026);
    const slots = [];
    GRADES.forEach((gradeName, g) => {
      const own = classes.filter((c) => c.grade === gradeName);
      for (let i = 0; i < GRADE_COUNTS[g]; i++) {
        const cls = own[i % own.length];
        slots.push({ g, classId: cls.id, section: cls.sections[Math.floor(i / own.length) % cls.sections.length] });
      }
    });
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    return slots.map((slot, i) => {
      const male = r() < 0.494;
      const last = r.pick(male ? LAST_M : LAST_F);
      const age = slot.g + 4;
      const isNew = i % 22 === 3;
      return {
        id: `NPS-26-${pad(i + 1, 5)}`,
        name: `${r.pick(male ? MALE : FEMALE)} ${last}`,
        dob: toISO(new Date(NOW.getFullYear() - age, r.int(0, 11), r.int(1, 28))),
        gender: male ? 'Male' : 'Female',
        classId: slot.classId, section: slot.section,
        guardian: person(r, r() < 0.7),
        phone: phone(r), address: address(r),
        enrolled: isNew ? daysAgo(r.int(0, 340)) : daysAgo(r.int(370, 370 + Math.max(1, slot.g) * 330)),
        status: i % 97 === 41 ? 'Inactive' : 'Active'
      };
    });
  }

  function buildFeeStructures() {
    const due = `${monthKey(NOW)}-10`;
    const list = [];
    GRADES.forEach((gradeName, g) => {
      const amounts = [1800 + g * 250, 8000 + g * 450, 600 + g * 60, 1500, 500];
      FEE_TYPES.forEach((category, c) => list.push({ id: `FS-${g}-${c}`, category, grade: gradeName, amount: amounts[c], dueDate: due, year: '2026–27' }));
    });
    return list;
  }

  function buildFees(students, classes, structures) {
    const r = rng(9001);
    const gradeOf = Object.fromEntries(classes.map((c) => [c.id, c.grade]));
    const priceOf = Object.fromEntries(structures.map((s) => [`${s.grade}|${s.category}`, s.amount]));
    const months = [-5, -4, -3, -2, -1, 0].map((o) => monthKey(addMonths(NOW, o)));
    const collections = [2680000, 2840000, 2710000, 2990000, 2866000, 3210000];
    const targets = [2750000, 2800000, 2850000, 2900000, 3000000, 3100000];
    const invoices = [];
    const payments = [];
    const paidInMonth = [0, 0, 0, 0, 0, 0];

    const dayIn = (m) => (m === 5 ? r.int(1, NOW.getDate()) : r.int(1, 27));
    const addPayment = (inv, m, amount, lateFee) => {
      const n = payments.length + 1;
      const method = r.pick(METHODS);
      payments.push({
        id: `RCPT-${months[m].replace('-', '')}-${pad(n, 5)}`, invoiceId: inv.id, studentId: inv.studentId, feeType: inv.feeType,
        amount, lateFee, method, date: `${months[m]}-${pad(dayIn(m))}`,
        ref: `${REF_PREFIX[method]}-${pad((hash(inv.id + n) % 1e8), 8)}`, notes: ''
      });
      paidInMonth[m] += amount;
    };

    // Outstanding invoices: 124 students owing exactly ₹17,55,000.
    const DUE_TOTAL = 1755000;
    const weights = Array.from({ length: 124 }, () => 0.45 + r() * 1.4);
    const weightSum = U.sum(weights);
    let allocated = 0;
    weights.forEach((w, i) => {
      const due = i === 123 ? DUE_TOTAL - allocated : Math.round((DUE_TOTAL * w) / weightSum / 50) * 50;
      allocated += due;
      const student = students[(i * 9 + 2) % students.length];
      const partial = i % 3 === 0;
      const paid = partial ? r.int(10, 80) * 100 : 0;
      const pending = i % 10 >= 7;
      const m = pending ? 5 : r.int(2, 5);
      const inv = {
        id: `INV-D${pad(i + 1, 4)}`, studentId: student.id, feeType: i % 11 === 4 ? 'Admission Fee' : i % 13 === 6 ? 'Transport Fee' : 'Tuition Fee',
        month: months[m], total: due + paid, dueDate: pending ? daysAhead(r.int(3, 18)) : daysAgo(r.int(2, 75))
      };
      invoices.push(inv);
      if (paid) addPayment(inv, pending ? 5 : m, paid, 0);
    });

    // Fully paid invoices fill each month up to its exact collection figure.
    let cursor = 0;
    months.forEach((month, m) => {
      let last = null;
      let guard = 0;
      while (paidInMonth[m] < collections[m] && guard++ < 5000) {
        const student = students[m === 5 ? cursor++ % students.length : r.int(0, students.length - 1)];
        const roll = r();
        const feeType = roll < 0.75 ? FEE_TYPES[0] : roll < 0.8 ? FEE_TYPES[1] : roll < 0.88 ? FEE_TYPES[2] : roll < 0.97 ? FEE_TYPES[3] : FEE_TYPES[4];
        const lateFee = feeType === 'Tuition Fee' && r() < 0.045 ? r.pick([50, 100, 150, 200]) : 0;
        const total = priceOf[`${gradeOf[student.classId]}|${feeType}`] + lateFee;
        const remaining = collections[m] - paidInMonth[m];
        if (total > remaining && last) {
          last.inv.total += remaining;
          last.pay.amount += remaining;
          paidInMonth[m] += remaining;
          break;
        }
        const inv = { id: `INV-${month.replace('-', '')}-${pad(invoices.length + 1, 5)}`, studentId: student.id, feeType, month, total, dueDate: `${month}-10` };
        invoices.push(inv);
        addPayment(inv, m, total, lateFee);
        last = { inv, pay: payments[payments.length - 1] };
      }
    });

    payments.sort((a, b) => b.date.localeCompare(a.date));
    return { invoices, payments, months, targets };
  }

  function buildExpenses(months) {
    const r = rng(55);
    const items = [['Utilities', 'Electricity and water bill', 142000], ['Maintenance', 'Classroom repair and cleaning', 86000], ['Supplies', 'Stationery and lab materials', 64000], ['Transport', 'Fuel and vehicle servicing', 118000], ['IT & Software', 'Internet and computer upkeep', 38000], ['Events', 'School programmes', 45000]];
    const list = [];
    months.forEach((month, m) => items.forEach(([category, title, base], i) => {
      list.push({
        id: `EXP-${pad(list.length + 1, 4)}`, category, title, amount: Math.round((base * (0.85 + r() * 0.3)) / 100) * 100,
        date: `${month}-${pad(m === 5 ? Math.min(NOW.getDate(), i + 1) : 3 + i * 4)}`, method: i % 2 ? 'Cash' : 'Bank Transfer'
      });
    }));
    return list.reverse();
  }

  function buildAdmissions() {
    const r = rng(314);
    return Array.from({ length: 28 }, (_, i) => {
      const male = r() < 0.5;
      const status = i < 12 ? 'Pending' : i % 4 === 0 ? 'Rejected' : i % 3 === 0 ? 'Under Review' : 'Approved';
      const g = r.int(0, 11);
      return {
        id: `APP-27-${pad(128 - i, 4)}`, name: person(r, male), gender: male ? 'Male' : 'Female', grade: GRADES[g],
        dob: toISO(new Date(NOW.getFullYear() - g - 4, r.int(0, 11), r.int(1, 28))),
        guardian: person(r, true), phone: phone(r), address: address(r), previousSchool: g < 2 ? '' : `${r.pick(AREAS)} Model School`,
        applied: daysAgo(Math.floor(i * 1.3)), status, remarks: ''
      };
    });
  }

  function buildExams() {
    return [
      { id: 'EXM-04', name: 'Annual Examination', start: daysAhead(75), end: daysAhead(90), grades: 'Nursery – Class 10', status: 'Scheduled' },
      { id: 'EXM-03', name: 'Mid-Term Examination', start: daysAhead(16), end: daysAhead(27), grades: 'Class 1 – Class 10', status: 'Scheduled' },
      { id: 'EXM-02', name: 'Monthly Assessment', start: daysAgo(20), end: daysAgo(14), grades: 'Class 1 – Class 10', status: 'Draft' },
      { id: 'EXM-01', name: 'First Term Examination', start: daysAgo(82), end: daysAgo(70), grades: 'Nursery – Class 10', status: 'Published' }
    ];
  }

  function buildNotices() {
    const rows = [
      ['Annual Sports Day registration is open', 'Event', 'All', 1, 'Published', 'Students can register with their class teacher for track and field events. The last date for registration is five days before the event.'],
      ['Mid-Term examination routine published', 'Examination', 'Students', 2, 'Published', 'The midterm routine is now available from class teachers. Students must bring their ID card to every examination.'],
      ['Parent-Teacher Meeting this month', 'Meeting', 'Parents', 3, 'Published', 'Guardians are invited to meet class teachers between 10:00 AM and 1:00 PM to discuss academic progress.'],
      ['Monthly tuition fee reminder', 'Finance', 'Parents', 6, 'Published', 'Please clear tuition fees by the 10th of the month to avoid late charges.'],
      ['Staff training on digital attendance', 'Academic', 'Teachers', 9, 'Published', 'All teachers will attend a one-hour session on recording daily attendance.'],
      ['Revised transport pick-up times', 'General', 'Parents', 12, 'Draft', 'Draft schedule for Route 3 and Route 5 morning pick-up.'],
      ['Library books due before examinations', 'Academic', 'Students', 18, 'Archived', 'Return all borrowed books before the examination period begins.']
    ];
    return rows.map(([title, category, audience, ago, status, body], i) => ({ id: `NTC-${pad(rows.length - i, 3)}`, title, category, audience, date: daysAgo(ago), status, body }));
  }

  function buildVehicles() {
    const r = rng(808);
    const routes = ['Dwarka Sector 6 – Palam', 'Janakpuri – Uttam Nagar', 'Vikaspuri – Tilak Nagar', 'Rohini – Pitampura', 'Saket – Malviya Nagar', 'Vasant Kunj – Munirka', 'Paschim Vihar – Punjabi Bagh', 'Mayur Vihar – Patparganj', 'Najafgarh – Dwarka Mor', 'Lajpat Nagar – Defence Colony'];
    return routes.map((route, i) => {
      const capacity = i % 3 === 2 ? 28 : 42;
      return {
        id: `VEH-${pad(i + 1, 2)}`, number: `DL 1P ${r.pick(['A', 'B', 'C'])} ${r.int(1000, 9999)}`,
        driver: person(r, true), driverPhone: phone(r), route, capacity,
        assigned: i === 8 ? 0 : r.int(capacity - 14, capacity),
        status: i === 8 ? 'Maintenance' : 'On Route'
      };
    });
  }

  function buildBooks() {
    const rows = [
      ['Gitanjali', 'Rabindranath Tagore', 'Literature'], ['Godaan', 'Munshi Premchand', 'Literature'], ['Rashmirathi', 'Ramdhari Singh Dinkar', 'Literature'],
      ['Malgudi Days', 'R. K. Narayan', 'Fiction'], ['The Blue Umbrella', 'Ruskin Bond', 'Fiction'], ['The Discovery of India', 'Jawaharlal Nehru', 'History'],
      ['Nirmala', 'Munshi Premchand', 'Literature'], ['The Room on the Roof', 'Ruskin Bond', 'Fiction'], ['A Brief History of Time', 'Stephen Hawking', 'Science'],
      ['The Man Who Knew Infinity', 'Robert Kanigel', 'Mathematics'], ['Oxford School Atlas', 'Oxford Editors', 'Reference'], ['High School English Grammar', 'Wren & Martin', 'Language'],
      ['Panchatantra', 'Vishnu Sharma', 'Children'], ['Grandma’s Bag of Stories', 'Sudha Murty', 'Children'], ['Wings of Fire', 'A. P. J. Abdul Kalam', 'Biography'],
      ['Cosmos', 'Carl Sagan', 'Science'], ['Computer Fundamentals', 'P. K. Sinha', 'Computer Science'], ['Hindi Shabdkosh', 'Hardev Bahri', 'Reference']
    ];
    const r = rng(612);
    return rows.map(([title, author, category], i) => ({ id: `BK-${pad(i + 1, 4)}`, title, author, category, isbn: `978-81-${pad(r.int(0, 999), 3)}-${pad(r.int(0, 999), 3)}-${r.int(0, 9)}`, copies: r.int(3, 14) }));
  }

  function buildLoans(books, students) {
    const r = rng(99);
    return Array.from({ length: 26 }, (_, i) => {
      const out = r.int(1, 30);
      const returned = i % 4 === 3;
      return { id: `LN-${pad(26 - i, 4)}`, bookId: books[(i * 7) % books.length].id, studentId: students[i * 3].id, issued: daysAgo(out), due: toISO(addDays(NOW, 14 - out)), returned: returned ? daysAgo(Math.max(0, out - 6)) : '' };
    });
  }

  function buildEvents() {
    return [
      { id: 'EVT-1', name: 'Parent-Teacher Meeting', date: daysAhead(4), time: '10:00 AM – 1:00 PM', category: 'Meeting', status: 'Confirmed' },
      { id: 'EVT-2', name: 'Annual Sports Day', date: daysAhead(9), time: '8:30 AM – 4:00 PM', category: 'Sports', status: 'Confirmed' },
      { id: 'EVT-3', name: 'Mid-Term Examination', date: daysAhead(16), time: '10:00 AM – 12:30 PM', category: 'Academic', status: 'Scheduled' },
      { id: 'EVT-4', name: 'Science Fair', date: daysAhead(31), time: '9:00 AM – 3:00 PM', category: 'Exhibition', status: 'Planning' }
    ];
  }

  function buildActivities() {
    const ago = (mins) => Date.now() - mins * 60000;
    return [
      { id: 'ACT-1', icon: 'wallet', tone: 'green', text: 'Fee payment received at the Class 6 fee counter', at: ago(8) },
      { id: 'ACT-2', icon: 'user-plus', tone: 'teal', text: 'New student enrolled through online admission', at: ago(42) },
      { id: 'ACT-3', icon: 'calendar-check', tone: 'blue', text: 'Morning attendance submitted by class teachers', at: ago(96) },
      { id: 'ACT-4', icon: 'briefcase', tone: 'gray', text: 'New teacher added to the Science department', at: ago(60 * 26) },
      { id: 'ACT-5', icon: 'file-check-2', tone: 'amber', text: 'First Term Examination results published', at: ago(60 * 50) }
    ];
  }

  /* ---------- Assemble seed ---------- */
  const staff = buildStaff();
  const classes = buildClasses(staff);
  const students = buildStudents(classes);
  const feeStructures = buildFeeStructures();
  const fees = buildFees(students, classes, feeStructures);
  const books = buildBooks();

  const seed = {
    staff, classes, students, feeStructures,
    invoices: fees.invoices.slice().reverse(), payments: fees.payments,
    expenses: buildExpenses(fees.months), admissions: buildAdmissions(), exams: buildExams(), notices: buildNotices(),
    vehicles: buildVehicles(), books, loans: buildLoans(books, students), events: buildEvents(), activities: buildActivities()
  };

  /* ---------- Store ---------- */
  const KEY = 'educore:in:v1';
  const blank = () => ({ patches: {}, kv: {} });
  let saved = blank();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.patches && raw.kv) saved = raw;
  } catch (e) { /* storage unavailable or corrupt: start fresh */ }

  const cache = {};
  const memo = {};
  let version = 0;
  let storageWarned = false;

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch (e) {
      if (!storageWarned && EC.ui) EC.ui.toast('Changes not saved', 'Browser storage is unavailable, so changes last until you close this tab.', 'warning');
      storageWarned = true;
    }
  }
  function touch(name) {
    delete cache[name];
    Object.keys(memo).forEach((k) => delete memo[k]);
    version++;
  }
  function list(name) {
    if (cache[name]) return cache[name].list;
    const patch = saved.patches[name] || { up: {}, del: [] };
    const removed = new Set(patch.del);
    const seen = new Set();
    const base = [];
    seed[name].forEach((item) => {
      seen.add(item.id);
      if (!removed.has(item.id)) base.push(patch.up[item.id] || item);
    });
    const added = Object.values(patch.up).filter((item) => !seen.has(item.id) && !removed.has(item.id)).reverse();
    const merged = added.concat(base);
    cache[name] = { list: merged, map: null };
    return merged;
  }
  function get(name, id) {
    list(name);
    const entry = cache[name];
    if (!entry.map) entry.map = new Map(entry.list.map((item) => [item.id, item]));
    return entry.map.get(id);
  }
  function upsert(name, record) {
    const patch = saved.patches[name] || (saved.patches[name] = { up: {}, del: [] });
    patch.up[record.id] = record;
    patch.del = patch.del.filter((id) => id !== record.id);
    touch(name);
    persist();
    return record;
  }
  function remove(name, id) {
    const patch = saved.patches[name] || (saved.patches[name] = { up: {}, del: [] });
    delete patch.up[id];
    patch.del.push(id);
    touch(name);
    persist();
  }
  const kv = {
    get: (key, fallback) => (key in saved.kv ? saved.kv[key] : fallback),
    set: (key, value) => { saved.kv[key] = value; touch('__kv'); persist(); }
  };
  function reset() {
    saved = blank();
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    Object.keys(cache).forEach((k) => delete cache[k]);
    touch('__reset');
  }
  const remember = (key, build) => (key in memo ? memo[key] : (memo[key] = build()));

  function log(icon, tone, text) {
    upsert('activities', { id: U.uid('ACT'), icon, tone, text, at: Date.now() });
  }

  /* ---------- Derived data ---------- */
  const classLabel = (classId) => {
    const c = get('classes', classId);
    return c ? `${c.grade} · ${c.name}` : 'Unassigned';
  };
  const gradeOfStudent = (s) => {
    const c = s && get('classes', s.classId);
    return c ? c.grade : '—';
  };
  const studentName = (id) => {
    const s = get('students', id);
    return s ? s.name : 'Former student';
  };

  const paymentsByInvoice = () => remember('payByInv', () => U.groupBy(list('payments'), (p) => p.invoiceId));

  /** Fee ledger: every invoice with paid, due and status derived from real payments. */
  const ledger = () => remember('ledger', () => {
    const pays = paymentsByInvoice();
    return list('invoices').map((inv) => {
      const own = pays[inv.id] || [];
      const paid = U.sum(own, (p) => p.amount);
      const due = Math.max(0, inv.total - paid);
      const status = due === 0 ? 'Paid' : inv.dueDate < TODAY ? 'Overdue' : paid > 0 ? 'Partial' : 'Pending';
      const lastDate = own.reduce((d, p) => (p.date > d ? p.date : d), '');
      const student = get('students', inv.studentId);
      return Object.assign({}, inv, { paid, due, status, paidOn: lastDate, studentName: student ? student.name : 'Former student', classId: student ? student.classId : '' });
    });
  });

  const monthly = () => remember('monthly', () => {
    const byMonth = {};
    list('payments').forEach((p) => {
      const k = p.date.slice(0, 7);
      byMonth[k] = (byMonth[k] || 0) + p.amount;
    });
    return fees.months.map((month, i) => ({ month, collected: byMonth[month] || 0, target: fees.targets[i] }));
  });

  const finance = () => remember('finance', () => {
    const rows = ledger();
    const open = rows.filter((r) => r.due > 0);
    const series = monthly();
    const current = series[series.length - 1].collected;
    const previous = series[series.length - 2].collected;
    const total = U.sum(list('payments'), (p) => p.amount);
    const outstanding = U.sum(open, (r) => r.due);
    const late = list('payments').filter((p) => p.lateFee > 0);
    return {
      total, outstanding, current, previous,
      growth: U.pct(current - previous, previous),
      pendingStudents: new Set(open.map((r) => r.studentId)).size,
      overdue: U.sum(open.filter((r) => r.status === 'Overdue'), (r) => r.due),
      lateTotal: U.sum(late, (p) => p.lateFee), lateCount: late.length,
      rate: U.pct(total, total + outstanding)
    };
  });

  /* ---------- Attendance ---------- */
  const isHoliday = (d) => d.getDay() === 0; // Sunday is the weekly holiday
  const schoolDays = (count, end = NOW) => {
    const days = [];
    let d = end;
    while (days.length < count) {
      if (!isHoliday(d)) days.unshift(toISO(d));
      d = addDays(d, -1);
    }
    return days;
  };
  const latestSchoolDay = () => schoolDays(1)[0];

  const baseAttendance = (date) => remember(`att-base-${date}`, () => {
    const all = list('students').filter((s) => s.enrolled <= date);
    const r = rng(hash(date));
    const current = date === latestSchoolDay();
    const absent = Math.round(all.length * (current ? 0.0425 : 0.034 + r() * 0.028));
    const leave = Math.round(all.length * (current ? 0.0095 : 0.007 + r() * 0.006));
    const late = Math.round(all.length * (current ? 0.021 : 0.015 + r() * 0.014));
    const order = all.map((s) => [hash(s.id + date), s.id]).sort((a, b) => a[0] - b[0]);
    const map = new Map();
    order.forEach(([, id], i) => map.set(id, i < absent ? 'Absent' : i < absent + leave ? 'Leave' : i < absent + leave + late ? 'Late' : 'Present'));
    return map;
  });
  const statusOf = (date, id) => {
    const marks = kv.get('attendance', {})[date];
    return (marks && marks[id]) || baseAttendance(date).get(id) || 'Present';
  };
  const attendanceSummary = (date) => remember(`att-sum-${date}`, () => {
    const counts = { Present: 0, Absent: 0, Late: 0, Leave: 0 };
    const marks = kv.get('attendance', {})[date] || {};
    baseAttendance(date).forEach((status, id) => { counts[marks[id] || status]++; });
    const total = counts.Present + counts.Absent + counts.Late + counts.Leave;
    return Object.assign(counts, { total, attended: counts.Present + counts.Late, rate: U.pct(counts.Present + counts.Late, total) });
  });
  const saveAttendance = (date, marks) => {
    const all = kv.get('attendance', {});
    all[date] = Object.assign({}, all[date], marks);
    kv.set('attendance', all);
  };
  const studentAttendance = (id, days = 30) => {
    const s = get('students', id);
    return schoolDays(days).filter((d) => !s || s.enrolled <= d).map((date) => ({ date, status: statusOf(date, id) }));
  };

  /* ---------- Exams ---------- */
  const markOf = (examId, studentId, subject) => {
    const override = ((kv.get('marks', {})[examId] || {})[studentId] || {})[subject];
    if (override != null) return override;
    const ability = 52 + (hash(studentId) % 36);
    const swing = (hash(examId + studentId + subject) % 27) - 13;
    return Math.max(18, Math.min(99, ability + swing));
  };
  const resultOf = (examId, studentId) => {
    const marks = SUBJECTS.map((subject) => ({ subject, mark: markOf(examId, studentId, subject) }));
    return Object.assign({ marks }, U.overall(marks.map((m) => m.mark)));
  };

  /* ---------- Salary ---------- */
  const salaryRows = (month) => {
    const paid = kv.get('salaryPaid', {});
    const current = monthKey(NOW);
    return list('staff').filter((s) => s.joinDate.slice(0, 7) <= month).map((s) => {
      const allowances = Math.round((s.salary * 0.35) / 10) * 10;
      const deductions = Math.round((s.salary * (0.05 + (hash(s.id + month) % 4) / 100)) / 10) * 10;
      const settled = month < current || (paid[month] || []).includes(s.id);
      return { id: s.id, name: s.name, designation: s.designation, department: s.department, base: s.salary, allowances, deductions, net: s.salary + allowances - deductions, status: settled ? 'Paid' : 'Pending', month };
    });
  };

  EC.data = {
    TODAY, GRADES, FEE_TYPES, METHODS, SUBJECTS, DEPARTMENTS, CLASS_NAMES,
    months: fees.months,
    school: () => Object.assign({ name: 'Navjyoti Public School', address: 'Dwarka, New Delhi, India', phone: '+91 98100 00000', email: 'office@navjyoti.example', year: '2026–27', admin: 'Aarav Sharma' }, kv.get('school', {}))
  };
  EC.db = { list, get, upsert, remove, kv, reset, log, remember, get version() { return version; } };
  EC.sel = { classLabel, gradeOfStudent, studentName, ledger, monthly, finance, isHoliday, schoolDays, latestSchoolDay, statusOf, attendanceSummary, saveAttendance, studentAttendance, markOf, resultOf, salaryRows };
})(window.EC);
