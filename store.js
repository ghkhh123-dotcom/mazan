/* MAZAN storage: versioned schema, safe writes, backup / restore, undo. Keys are prefixed "mazan:" only. */
(function (g) {
  'use strict';
  const SCHEMA = 1, KEY = 'mazan:data', PREV = 'mazan:prev', SNAP = 'mazan:snapshot:', BROKEN = 'mazan:corrupt';
  const LISTS = ['accounts', 'categories', 'methods', 'tx', 'recurring', 'statements', 'goals', 'goalOps', 'portfolios', 'debts', 'loans', 'trips', 'salary'];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function empty() {
    const cats = [['food', 'אוכל וקניות', 'expense'], ['dining', 'מסעדות ובילויים', 'expense'], ['transport', 'תחבורה ורכב', 'expense'], ['home', 'דיור וחשבונות', 'expense'], ['health', 'בריאות', 'expense'], ['shopping', 'קניות', 'expense'], ['travel', 'טיולים', 'expense'], ['other', 'אחר', 'expense'], ['salary', 'משכורת', 'income'], ['other-in', 'הכנסה אחרת', 'income']];
    const s = { schema: SCHEMA, settings: { theme: 'auto', threshold: 50000, primary: 'living', cycleDay: 10, defaultBudget: null, navCollapsed: false }, budgets: {}, history: [], seeds: [] };
    LISTS.forEach(k => s[k] = []);
    s.categories = cats.map(([id, name, kind]) => ({ id, name, kind }));
    s.methods = [{ id: 'm-bank', name: 'העברה בנקאית' }, { id: 'm-cash', name: 'מזומן' }, { id: 'm-bit', name: 'ביט / פייבוקס' }];
    s.accounts = [{ id: 'checking', name: 'עו״ש', type: 'checking', opening: 0 }, { id: 'cash', name: 'מזומן', type: 'cash', opening: 0 }, { id: 'savings', name: 'חיסכון', type: 'savings', opening: 0 }];
    return s;
  }
  /* Add a step here for every future schema change: MIGRATIONS[n] upgrades n -> n+1. */
  const MIGRATIONS = {
    0: s => { s.schema = 1; return s; }
  };
  function migrate(s) {
    let v = s.schema || 0;
    if (v > SCHEMA) throw new Error('הנתונים נשמרו בגרסה חדשה יותר של MAZAN. עדכן את האפליקציה.');
    while (v < SCHEMA) { s = MIGRATIONS[v](s); v = s.schema; }
    const base = empty();
    LISTS.forEach(k => { if (!Array.isArray(s[k])) s[k] = []; });
    s.settings = Object.assign(base.settings, s.settings || {});
    s.budgets = s.budgets || {}; s.history = s.history || []; s.seeds = s.seeds || [];
    return s;
  }

  const ID = /^[\w\-:.]{1,120}$/;
  const AMOUNT_KEYS = ['amount', 'opening', 'target', 'budget', 'balance', 'payment', 'principal', 'reported', 'base', 'actual', 'defaultBudget', 'threshold', 'paidBefore', 'debtAmount', 'origAmount'];
  const DATE_KEYS = ['date', 'doneDate', 'targetDate', 'from', 'to', 'next', 'end', 'balanceDate', 'openingDate'];
  function validate(s) {
    const errors = [];
    if (!s || typeof s !== 'object' || Array.isArray(s)) return ['הקובץ אינו מכיל נתוני MAZAN'];
    if (!Number.isInteger(s.schema) || s.schema < 0) errors.push('חסרה גרסת מבנה');
    if (s.schema > SCHEMA) errors.push('הקובץ נוצר בגרסה חדשה יותר');
    ['accounts', 'tx'].forEach(k => { if (!Array.isArray(s[k])) errors.push('חסרה רשימה: ' + k); });
    LISTS.forEach(k => {
      if (s[k] === undefined) return;
      if (!Array.isArray(s[k])) { errors.push('שדה לא תקין: ' + k); return; }
      const seen = new Set();
      s[k].forEach(x => {
        if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !ID.test(x.id)) errors.push('מזהה לא תקין ב־' + k);
        else if (seen.has(x.id)) errors.push('מזהה כפול ב־' + k + ': ' + x.id);
        else seen.add(x.id);
      });
    });
    (function walk(o, depth) {
      if (depth > 8 || errors.length > 20 || !o || typeof o !== 'object') return;
      for (const [k, v] of Object.entries(o)) {
        if (AMOUNT_KEYS.includes(k) && v !== null && typeof v !== 'object' && !Number.isSafeInteger(v)) errors.push('סכום לא תקין בשדה ' + k);
        if (DATE_KEYS.includes(k) && typeof v === 'string' && v !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) errors.push('תאריך לא תקין בשדה ' + k);
        if ((k === 'id' || k.endsWith('Id') || k === 'month' || k === 'bill') && typeof v === 'string' && v !== '' && !ID.test(v)) errors.push('מזהה לא תקין בשדה ' + k);
        if (typeof v === 'object') walk(v, depth + 1);
      }
    })(s, 0);
    Object.keys(s.budgets || {}).forEach(k => { if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) errors.push('מחזור תקציב לא תקין'); });
    return [...new Set(errors)];
  }

  function parseBackup(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { errors: ['הקובץ אינו JSON תקין'] }; }
    if (!obj || obj.app !== 'mazan') return { errors: ['זה אינו קובץ גיבוי של MAZAN'] };
    const errors = validate(obj.data);
    if (errors.length) return { errors };
    return { errors: [], data: migrate(obj.data), exportedAt: obj.exportedAt || '' };
  }
  const exportText = (s, when) => JSON.stringify({ app: 'mazan', schema: SCHEMA, exportedAt: when || new Date().toISOString(), data: s }, null, 1);

  /* merge adds only records whose id does not exist yet, so importing twice never duplicates */
  function merge(cur, inc) {
    const s = JSON.parse(JSON.stringify(cur));
    let added = 0;
    LISTS.forEach(k => {
      const have = new Set(s[k].map(x => x.id));
      inc[k].forEach(x => { if (!have.has(x.id)) { s[k].push(x); added++; } });
    });
    Object.entries(inc.budgets).forEach(([k, v]) => { if (!s.budgets[k]) { s.budgets[k] = v; added++; } });
    return { data: s, added };
  }

  function create(storage, mirror) {
    const undoStack = [];
    let state = null, error = '';
    const get = k => storage.getItem(k);
    function load() {
      const raw = get(KEY);
      if (!raw) { state = empty(); return state; }
      try {
        const obj = JSON.parse(raw);
        const bad = validate(obj);
        if (bad.length) throw new Error(bad[0]);
        state = migrate(obj);
      } catch (e) {
        /* never overwrite data we cannot read */
        error = e.message;
        try { storage.setItem(BROKEN, raw); } catch (x) { /* quota */ }
        state = null;
      }
      return state;
    }
    function write(next) {
      const raw = JSON.stringify(next);
      const old = get(KEY);
      try { if (old) storage.setItem(PREV, old); } catch (e) { try { storage.removeItem(PREV); } catch (x) { /* ignore */ } }
      storage.setItem(KEY, raw); /* throws on quota: caller reports it, previous value stays */
      if (mirror) mirror(raw);
    }
    /* every change goes through commit: mutate a copy, persist, then adopt */
    function commit(label, fn) {
      const before = JSON.stringify(state);
      const next = JSON.parse(before);
      fn(next);
      next.history.push({ at: new Date().toISOString(), label });
      if (next.history.length > 300) next.history.splice(0, next.history.length - 300);
      write(next);
      state = next;
      undoStack.push({ label, before });
      if (undoStack.length > 25) undoStack.shift();
    }
    function undo() {
      const u = undoStack.pop();
      if (!u) return null;
      const s = JSON.parse(u.before);
      write(s); state = s;
      return u.label;
    }
    function snapshot(reason) {
      const keys = [];
      for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k.startsWith(SNAP)) keys.push(k); }
      keys.sort();
      while (keys.length > 2) storage.removeItem(keys.shift());
      try { storage.setItem(SNAP + Date.now(), JSON.stringify({ reason, at: new Date().toISOString(), data: state })); return true; } catch (e) { return false; }
    }
    function snapshots() {
      const out = [];
      for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k.startsWith(SNAP)) { try { out.push(Object.assign({ key: k }, JSON.parse(get(k)))); } catch (e) { /* skip */ } } }
      return out.sort((a, b) => b.key.localeCompare(a.key));
    }
    function replace(data, label) { snapshot('לפני ' + label); commit(label, s => { Object.keys(s).forEach(k => delete s[k]); Object.assign(s, JSON.parse(JSON.stringify(data))); }); }
    function recover(data) { write(data); state = data; error = ''; }
    return { load, commit, undo, replace, recover, snapshot, snapshots, get state() { return state; }, get error() { return error; }, get raw() { return get(KEY); }, canUndo: () => undoStack.length > 0 };
  }

  const csvCell = v => { let s = v === null || v === undefined ? '' : String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = rows => '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');

  const S = { SCHEMA, KEY, LISTS, uid, empty, migrate, validate, parseBackup, exportText, merge, create, csv };
  if (typeof module !== 'undefined') module.exports = S; else g.Store = S;
})(this);
