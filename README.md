# EduCore — School Management System (frontend demo)

**Everything Your School Needs, In One Place.**

A responsive single-page dashboard for the fictional **Navjyoti Public School**, New Delhi (academic year 2026–27).
Built with HTML, CSS, vanilla JavaScript, Tailwind CSS, Chart.js and Lucide icons. No framework, backend or build step.

> Demonstration only. All people and figures are fictional. There is no real authentication, encryption or payment processing.

## Run locally

An internet connection is needed because Tailwind, Chart.js and Lucide load from CDNs.

```powershell
python -m http.server 5520 --directory school-management-demo
```

Run that from the parent folder, then open <http://localhost:5520>.
The scripts are plain (not ES modules), so opening `index.html` directly should also work.

## Structure

```
school-management-demo/
├── index.html            App shell: sidebar, top bar, containers
├── assets/icons/logo.svg
├── css/
│   ├── styles.css        Design system and responsive rules
│   └── motion.css        Animations, bottom tab bar, motion preferences
├── js/
│   ├── utils.js          Currency, dates, seeded random, CSV
│   ├── data.js           Mock data, localStorage store, derived figures
│   ├── ui.js             Modals, toasts, forms, tables, charts
│   ├── motion.js         Entrances, count-ups, sliding highlights, ripples
│   ├── dashboard.js
│   ├── fees.js
│   ├── students.js
│   ├── staff.js
│   ├── academics.js      Classes, attendance, exams, timetable
│   ├── modules.js        Admissions, notices, transport, library
│   ├── finance.js        Salary, accounts and expenses
│   ├── reports.js        Reports, settings, profile
│   └── app.js            Navigation, search, notifications (loads last)
└── README.md
```

## What works

| Area | Interactions |
|---|---|
| Shell | Hash routing with back/forward, collapsible sidebar, mobile drawer, global search (`/`), notifications, profile menu, sign out / return |
| Dashboard | Six live statistics, four charts, events, activity feed, five quick actions |
| Fees | Collect fee with automatic balance, receipt preview and print, fee structure editor, outstanding view, receipt finder, edit record, month filter, search / filter / sort / paginate, CSV |
| Students | Add, edit, delete (with confirmation), filters, tabbed profile, CSV |
| Teachers & Staff | Add, edit, view, delete, filters, CSV |
| Classes | Create and edit classes, add sections, assign class teacher, view students |
| Attendance | Mark per student, mark all present, save, unsaved-change warning |
| Exams | Add exam, schedule, edit marks, GPA, publish / unpublish, CSV |
| Timetable | Class and section selector, edit any period, print, day view on small screens |
| Admissions | Apply, review, approve / reject, enroll approved applicant |
| Notices | Create, view, edit, delete |
| Transport | Add, edit, delete vehicles, capacity check, CSV |
| Library | Add, issue and return books, borrowing records |
| Salary / Accounts | Statements, mark paid (simulated), expenses add / edit / delete, CSV |
| Reports | Six reports with charts, tables and CSV |

## India-specific conventions

- Indian Rupee with lakh grouping (₹17,55,000); short form uses K, L and Cr.
- Classes Nursery, LKG, UKG and Class 1–10; Monday–Saturday week with Sunday off.
- CBSE-style grades A1–E on a 10-point CGPA.
- Payments by Cash, UPI, Bank Transfer or Cheque; +91 mobile number validation.

## Motion and usability

- Staggered page entrances, figures that count to their value, charts that draw when scrolled into view.
- Gliding sidebar and tab highlights, button ripples, animated dialogs, toasts and payment success mark.
- Mobile bottom tab bar, back-to-top button, highlighted active filters, quick amount buttons when collecting fees.
- A half-filled form is not lost by Escape or a click outside it.
- Settings → Appearance turns animation down; the device's reduce-motion setting is respected.

## Data

`js/data.js` generates 10,005 students, 186 employees (148 teachers), 86 classes and about 5,300 fee invoices
from fixed seeds. Totals shown in the interface are calculated from these records, so a payment, new student or
saved attendance sheet updates every related figure. Only your changes are stored, under the `educore:in:v1`
localStorage key. **School Settings → Reset demo data** restores the originals.

Dates are relative to the current date, so the six fee months always end with the current month.

## Limitations

- One campus and one academic year contain data; other choices show a demo message.
- Data lives in one browser. There are no accounts, roles or sync.
- Notices, salary payments and fee payments are records only; nothing is sent or transferred.
- Staff attendance, transport seat assignments and exam schedules are generated, with limited editing.
- Transport stores a seat count per vehicle, not a list of assigned students.
- Tailwind runs from its Play CDN (it logs a "not for production" console warning) and mainly supplies the base reset;
  component styling is in `css/styles.css`. For production, compile Tailwind and host the libraries yourself.
