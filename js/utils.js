/* EduCore — shared namespace and pure helpers */
window.EC = { pages: {}, actions: {} };

(function (EC) {
  'use strict';

  const pad = (n, size = 2) => String(n).padStart(size, '0');

  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromISO = (s) => {
    const [y, m, d] = String(s).split('-').map(Number);
    return new Date(y, m - 1, d || 1);
  };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  const today = () => toISO(new Date());
  const monthKey = (d) => toISO(d).slice(0, 7);

  const fmtDate = (s, opts) => (s ? fromISO(s).toLocaleDateString('en-GB', opts || { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const fmtMonth = (key, long) => fromISO(key + '-01').toLocaleDateString('en-GB', long ? { month: 'long', year: 'numeric' } : { month: 'short' });

  const relTime = (ts) => {
    const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    const days = Math.round(hrs / 24);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  };

  const num = (n) => Number(n || 0).toLocaleString('en-IN');

  /** Single currency formatter used across the whole app (Indian Rupee, lakh grouping). */
  const money = (n, opts = {}) => {
    const value = Number(n || 0);
    const sign = value < 0 ? '-' : '';
    const abs = Math.abs(value);
    if (opts.compact) {
      // Indian short scale: thousand, lakh, crore.
      if (abs >= 1e7) return `${sign}₹${+(abs / 1e7).toFixed(2)}Cr`;
      if (abs >= 1e5) return `${sign}₹${+(abs / 1e5).toFixed(2)}L`;
      if (abs >= 1e3) return `${sign}₹${+(abs / 1e3).toFixed(1)}K`;
      return `${sign}₹${abs}`;
    }
    const digits = opts.decimals ? 2 : 0;
    return `${sign}₹${abs.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: opts.decimals ? 2 : 0 })}`;
  };

  const pct = (part, whole, digits = 1) => (whole ? +((part / whole) * 100).toFixed(digits) : 0);
  const sum = (arr, fn) => arr.reduce((total, item) => total + (fn ? fn(item) : item), 0);
  const groupBy = (arr, fn) => arr.reduce((map, item) => {
    const key = fn(item);
    (map[key] || (map[key] = [])).push(item);
    return map;
  }, {});
  const countBy = (arr, fn) => arr.reduce((map, item) => {
    const key = fn(item);
    map[key] = (map[key] || 0) + 1;
    return map;
  }, {});

  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Deterministic random generator so the mock data is identical on every load. */
  const rng = (seed) => {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.int = (min, max) => min + Math.floor(next() * (max - min + 1));
    next.pick = (arr) => arr[Math.floor(next() * arr.length)];
    return next;
  };

  const hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 15;
    h = Math.imul(h, 2246822519);
    h ^= h >>> 13;
    return h >>> 0;
  };

  const uid = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;

  const csv = (filename, headers, rows) => {
    const cell = (v) => {
      let s = String(v == null ? '' : v);
      // Prevent spreadsheet formula injection from user-entered text.
      if (typeof v === 'string' && /^[=+\-@]/.test(s) && !/^[+-]?[\d\s-]+$/.test(s)) s = "'" + s;
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const text = [headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  /** CBSE-style nine-point scale on a 10-point CGPA. */
  const SCALE = [[91, 'A1', 10], [81, 'A2', 9], [71, 'B1', 8], [61, 'B2', 7], [51, 'C1', 6], [41, 'C2', 5], [33, 'D', 4], [0, 'E', 0]];
  const grade = (mark) => {
    const [, letter, point] = SCALE.find(([min]) => mark >= min) || SCALE[SCALE.length - 1];
    return { letter, point };
  };
  const LETTERS = SCALE.map((s) => s[1]);

  /** Total, CGPA and overall grade for a list of subject marks. */
  const overall = (marks) => {
    const total = marks.reduce((t, m) => t + m, 0);
    const passed = marks.every((m) => m >= 33);
    const cgpa = passed ? +(marks.reduce((t, m) => t + grade(m).point, 0) / marks.length).toFixed(2) : 0;
    const average = +(total / marks.length).toFixed(1);
    return { total, average, cgpa, passed, letter: passed ? grade(Math.round(average)).letter : 'E' };
  };

  const shortClass = (g) => g.replace('Class ', '').replace('Nursery', 'Nur');

  EC.util = { pad, toISO, fromISO, addDays, addMonths, today, monthKey, fmtDate, fmtMonth, relTime, num, money, pct, sum, groupBy, countBy, esc, rng, hash, uid, csv, grade, overall, LETTERS, shortClass };
})(window.EC);
