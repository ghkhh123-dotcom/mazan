/* MAZAN actions: every form and state change. */
(function (g) {
  'use strict';
  const E = g.Engine, S = g.Store, U = g.UI;
  const { fmt, today, form, confirmBox, toast, dateHe, monthHe } = U;
  const App = g.App = { ui: { range: 'month', custom: '', incomes: true, whatIf: [], txFilter: {}, rep: {} } };
  const st = () => App.store.state;
  const uid = S.uid;
  const A = App.actions = {};
  const now = () => new Date().toISOString();

  function commit(label, fn, silent) {
    try { App.store.commit(label, fn); }
    catch (e) { console.error(e); toast('השמירה נכשלה — ייתכן שאין מקום פנוי. ייצא גיבוי.'); throw e; }
    App.render();
    if (!silent) toast(label + ' ✓', A.undo);
  }
  App.commit = commit;
  A.undo = () => { const l = App.store.undo(); App.render(); toast(l ? 'בוטל: ' + l : 'אין פעולה לביטול'); };

  const STATUS = [['done', 'בוצע'], ['pending', 'ממתין'], ['planned', 'מתוכנן'], ['cancelled', 'בוטל']];
  const TYPES = { checking: 'עו״ש', cash: 'מזומן', savings: 'חיסכון', investment: 'השקעות', card: 'כרטיס אשראי', other: 'אחר' };
  const GROUP = { fixed: 'התחייבויות קשיחות', essential: 'הוצאות חיוניות', savings: 'חיסכון גמיש', optional: 'הוצאות רשות' };
  App.STATUS = STATUS; App.TYPES = TYPES; App.GROUP = GROUP;
  const accOpts = (filter, none) => (none ? [['', none]] : []).concat(st().accounts.filter(a => !a.archived && (!filter || filter(a))).map(a => [a.id, a.name]));
  const catOpts = (kind, none) => (none ? [['', none]] : []).concat(st().categories.filter(c => !kind || c.kind === kind).map(c => [c.id, c.name]));
  const methodOpts = () => [['', 'ללא']].concat(st().methods.map(m => [m.id, m.name]));
  const goalOpts = none => (none ? [['', none]] : []).concat(st().goals.filter(x => !x.archived).map(x => [x.id, x.name]));
  const tripOpts = () => [['', 'ללא']].concat(st().trips.filter(x => !x.closed).map(x => [x.id, x.name]));
  const findTx = id => st().tx.find(t => t.id === id);
  const isCard = id => (E.acc(st(), id) || {}).type === 'card';
  const put = (list, obj) => { const i = list.findIndex(x => x.id === obj.id); if (i < 0) list.push(obj); else list[i] = obj; };
  const drop = (list, fn) => { for (let i = list.length - 1; i >= 0; i--) if (fn(list[i])) list.splice(i, 1); };

  /* ---------- transactions ---------- */
  function txForm(init, opts) {
    opts = opts || {};
    const old = init.id ? findTx(init.id) : null;
    const t = Object.assign({ type: 'expense', status: 'done', date: today(), accountId: (E.ofType(st(), 'checking')[0] || st().accounts[0] || {}).id, living: false }, old || {}, init);
    const transfer = t.type === 'transfer';
    const adjust = t.type === 'adjust';
    if (adjust) return form({ title: 'תיקון יתרה', fields: [{ name: 'amount', label: 'שינוי ביתרה (אפשר מינוס)', type: 'money', value: t.amount, required: true }, { name: 'date', label: 'תאריך', type: 'date', value: t.date, required: true }, { name: 'notes', label: 'הערות', type: 'textarea', value: t.notes }], onSubmit: v => commit('תיקון היתרה עודכן', s => Object.assign(s.tx.find(x => x.id === t.id), v, { doneDate: v.date })), extra: [{ label: 'מחיקה', cls: 'danger', fn: () => A.delTx(t.id) }] });
    const isC = o => !transfer && isCard(o.accountId);
    form({
      title: opts.title || (old ? 'עריכת תנועה' : transfer ? 'העברה בין חשבונות' : t.type === 'income' ? 'הוספת הכנסה' : 'הוספת הוצאה'),
      fields: [
        !transfer && !old && { name: 'type', label: 'סוג', type: 'select', value: t.type, options: [['expense', 'הוצאה'], ['income', 'הכנסה / זיכוי']] },
        { name: 'amount', label: 'סכום', type: 'money', value: t.amount, required: true, hint: transfer ? '' : 'מינוס = תיקון או החזר' },
        { name: 'desc', label: 'תיאור', value: t.desc, required: true },
        { name: 'accountId', label: transfer ? 'מחשבון' : 'חשבון / כרטיס', type: 'select', value: t.accountId, options: accOpts(transfer ? a => a.type !== 'card' : null) },
        transfer && { name: 'toAccountId', label: 'לחשבון', type: 'select', value: t.toAccountId, options: accOpts(a => a.type !== 'card') },
        { name: 'date', label: 'תאריך', type: 'date', value: t.date, hint: 'אפשר להשאיר ריק אם לא ידוע' },
        { name: 'status', label: 'סטטוס', type: 'select', value: t.status, options: STATUS },
        { name: 'doneDate', label: 'תאריך ביצוע בפועל', type: 'date', value: t.doneDate, showIf: o => o.status === 'done' },
        !transfer && { name: 'categoryId', label: 'קטגוריה', type: 'select', value: t.categoryId, options: catOpts(null, 'ללא') },
        !transfer && { name: 'methodId', label: 'אמצעי תשלום', type: 'select', value: t.methodId, options: methodOpts() },
        !transfer && { name: 'living', label: 'נספר בתקציב המחיה', type: 'check', value: t.living },
        !transfer && { name: 'tripId', label: 'טיול', type: 'select', value: t.tripId, options: tripOpts() },
        !transfer && !old && { name: 'installments', label: 'מספר תשלומים', type: 'number', value: 1, showIf: isC },
        !transfer && { name: 'bill', label: 'חודש חיוב (YYYY-MM)', type: 'month', value: t.bill, showIf: isC, hint: 'ריק = חישוב אוטומטי' },
        !transfer && { name: 'inStmt', label: 'כבר הוזן סכום חיוב לאותו חודש. העסקה כלולה בו?', type: 'select', value: old ? (old.stmtEffect === 'add' ? 'no' : 'yes') : '', options: [['', 'בחר…'], ['yes', 'כן, כבר כלולה בסכום'], ['no', 'לא, להוסיף לסכום החיוב']], showIf: o => isC(o) && st().statements.some(x => x.cardId === o.accountId && x.status !== 'done' && x.month === (o.bill || E.billMonth(st(), o.accountId, o.date || today()))) },
        !old && !opts.noRepeat && { name: 'repeat', label: 'חזרה', type: 'select', value: '', options: [['', 'חד־פעמי'], ['weekly', 'שבועי'], ['monthly', 'חודשי'], ['yearly', 'שנתי']] },
        !transfer && { name: 'splits', label: 'פיצול בין קטגוריות', type: 'splits', value: t.splits, options: catOpts(null, 'ללא') },
        { name: 'notes', label: 'הערות', type: 'textarea', value: t.notes }
      ],
      extra: old ? [{ label: 'שכפול', fn: () => A.dupTx(old.id) }, { label: 'מחיקה', cls: 'danger', fn: () => A.delTx(old.id) }] : [],
      onSubmit: v => {
        if (transfer && v.accountId === v.toAccountId) return 'יש לבחור שני חשבונות שונים';
        if (v.splits && v.splits.length && E.sum(v.splits, x => x.amount) !== v.amount) return 'סכום הפיצול (' + fmt(E.sum(v.splits, x => x.amount)) + ') שונה מסכום התנועה';
        if (v.repeat && !v.date) return 'לתנועה חוזרת נדרש תאריך';
        const n = v.installments || 1;
        if (!Number.isInteger(n) || n < 1 || n > 120) return 'מספר תשלומים לא תקין';
        if (n > 1 && v.repeat) return 'אי אפשר לשלב תשלומים עם חזרה';
        const base = Object.assign({}, t, v, { type: v.type || t.type });
        if (v.inStmt === '') return 'בחר אם העסקה כבר כלולה בסכום החיוב';
        ['installments', 'repeat', 'inStmt'].forEach(k => delete base[k]);
        const card = !transfer && isCard(base.accountId);
        if (base.status === 'done') { base.doneDate = v.doneDate || (old && old.status !== 'done' ? today() : base.date || today()); } else base.doneDate = '';
        if (card) {
          base.bill = v.bill || (old && old.accountId === base.accountId && old.date === base.date && old.bill) || E.billMonth(st(), base.accountId, base.date || today());
          base.stmtEffect = v.inStmt === 'no' ? 'add' : '';
        } else { delete base.bill; delete base.stmtEffect; }
        base.createdAt = base.createdAt || now();
        commit(old ? 'התנועה עודכנה' : transfer ? 'ההעברה נשמרה' : 'התנועה נוספה', s => {
          if (old) { put(s.tx, base); const op = s.goalOps.find(o => o.txId === base.id); if (op) { if (base.status === 'cancelled') drop(s.goalOps, o => o === op); else { op.amount = base.amount; op.date = base.date || op.date; } } return; }
          const id = uid();
          if (n > 1) {
            E.splitInstallments(base.amount, n).forEach((amount, i) => s.tx.push(Object.assign({}, base, { id: id + '-' + i, group: id, n: i + 1, of: n, amount, splits: [], bill: E.ymAdd(base.bill, i), date: E.addMonths(base.date || today(), i), doneDate: i ? E.addMonths(base.date || today(), i) : base.doneDate, stmtEffect: s.statements.some(x => x.cardId === base.accountId && x.status !== 'done' && x.month === E.ymAdd(base.bill, i)) ? base.stmtEffect : '' })));
          } else if (v.repeat) {
            const rid = uid();
            const template = Object.assign({}, base);
            ['id', 'date', 'doneDate', 'status', 'bill', 'createdAt', 'stmtEffect'].forEach(k => delete template[k]);
            const rec = { id: rid, template, freq: v.repeat, day: Number(base.date.slice(8)), next: '' };
            rec.next = E.nextDate(rec, base.date);
            s.recurring.push(rec);
            s.tx.push(Object.assign({}, base, { id: 'r-' + rid + '-' + base.date, recurringId: rid }));
            E.materialize(s, today());
          } else s.tx.push(Object.assign({}, base, { id }));
          if (opts.after) opts.after(s, id);
        });
      }
    });
  }
  App.txForm = txForm;
  A.addExpense = () => txForm({ type: 'expense', living: true });
  A.addIncome = () => txForm({ type: 'income' });
  A.addTransfer = () => txForm({ type: 'transfer', desc: 'העברה', toAccountId: (E.ofType(st(), 'savings')[0] || {}).id });
  A.editTx = id => {
    const t = findTx(id);
    if (!t) return;
    const linked = st().portfolios.some(p => p.ops.some(o => o.txId === id));
    if (linked) return form({ title: 'תנועת השקעה', fields: [{ type: 'info', label: t.desc + ' · ' + fmt(t.amount) + '. לתיקון: מחק את הפעולה במסך ההשקעות ורשום מחדש.' }], submit: 'סגירה', onSubmit: () => {} });
    if (t.debtId) return form({ title: 'תשלום חוב', fields: [{ type: 'info', label: t.desc + ' · ' + fmt(t.amount) + ' · ' + dateHe(t.date) + '. כדי לתקן: מחק את התשלום ורשום אותו מחדש.' }], submit: 'סגירה', onSubmit: () => {}, extra: [{ label: 'מחיקת התשלום', cls: 'danger', fn: () => A.delTx(id) }] });
    txForm({ id });
  };
  A.dupTx = id => { const t = Object.assign({}, findTx(id)); ['id', 'recurringId', 'group', 'n', 'of', 'included', 'bill', 'stmtEffect', 'loanId', 'debtId', 'createdAt'].forEach(k => delete t[k]); txForm(Object.assign(t, { date: today(), doneDate: '' }), { title: 'שכפול תנועה' }); };
  A.delTx = async id => {
    const t = findTx(id);
    if (!t) return;
    const group = t.group ? st().tx.filter(x => x.group === t.group).length : 1;
    if (!await confirmBox('מחיקת תנועה', 'למחוק את "' + t.desc + '" (' + fmt(t.amount) + ')?' + (group > 1 ? '\nכל ' + group + ' התשלומים יימחקו.' : '') + (t.debtId ? '\nיתרת החוב תתעדכן בהתאם.' : ''), 'מחיקה', true)) return;
    commit('התנועה נמחקה', s => {
      if (t.recurringId) { const r = s.recurring.find(x => x.id === t.recurringId); if (r) (r.skipped = r.skipped || []).push(t.date); }
      drop(s.tx, x => x.id === id || (t.group && x.group === t.group));
      drop(s.goalOps, o => o.txId === id);
      s.salary.forEach(p => { if (p.txId === id) { p.received = false; p.actual = null; p.txId = ''; } });
    });
  };
  A.markDone = id => {
    const t = findTx(id);
    form({ title: 'סימון כבוצע', fields: [{ type: 'info', label: t.desc }, { name: 'amount', label: 'סכום בפועל', type: 'money', value: t.amount, required: true }, { name: 'doneDate', label: 'תאריך ביצוע', type: 'date', value: today(), required: true }, t.type === 'expense' && { name: 'living', label: 'נספר בתקציב המחיה', type: 'check', value: t.living }], submit: 'בוצע', onSubmit: v => commit('סומן כבוצע', s => { const x = s.tx.find(y => y.id === id); if (x.amount !== v.amount) x.splits = []; Object.assign(x, v, { status: 'done' }); }) });
  };
  A.delRecurring = async id => { if (await confirmBox('הפסקת חזרה', 'להפסיק את החיוב החוזר? תנועות מתוכננות שלו יימחקו; תנועות שבוצעו יישארו.', 'הפסקה', true)) commit('החזרה הופסקה', s => { drop(s.recurring, r => r.id === id); drop(s.tx, t => t.recurringId === id && t.status === 'planned'); }); };
  A.editRecurring = id => {
    const r = st().recurring.find(x => x.id === id);
    form({ title: 'עריכת תנועה חוזרת', fields: [{ name: 'desc', label: 'תיאור', value: r.template.desc, required: true }, { name: 'amount', label: 'סכום', type: 'money', value: r.template.amount, required: true }, { name: 'next', label: 'המועד הבא שטרם נוצר', type: 'date', value: r.next, required: true }, { name: 'end', label: 'תאריך סיום (לא חובה)', type: 'date', value: r.end }, { name: 'paused', label: 'מושהה', type: 'check', value: r.paused }, { type: 'info', label: 'שינוי סכום יעדכן גם תנועות מתוכננות שטרם בוצעו.' }],
      onSubmit: v => commit('התנועה החוזרת עודכנה', s => { const x = s.recurring.find(y => y.id === id); Object.assign(x.template, { desc: v.desc, amount: v.amount, splits: [] }); Object.assign(x, { next: v.next, end: v.end, paused: v.paused, day: Number(v.next.slice(8)) }); s.tx.filter(t => t.recurringId === id && t.status === 'planned').forEach(t => Object.assign(t, { desc: v.desc, amount: v.amount, splits: [] })); E.materialize(s, today()); }),
      extra: [{ label: 'הפסקה', cls: 'danger', fn: () => A.delRecurring(id) }] });
  };

  /* ---------- accounts, categories, methods ---------- */
  A.editAccount = (id, type) => {
    const a = id ? E.acc(st(), id) : null;
    const kind = a ? a.type : type || 'checking';
    const isC = kind === 'card';
    const used = a && (st().tx.some(t => t.accountId === id || t.toAccountId === id) || st().statements.some(x => x.cardId === id || x.accountId === id));
    form({ title: a ? 'עריכת ' + (isC ? 'כרטיס' : 'חשבון') : isC ? 'כרטיס חדש' : 'חשבון חדש', fields: [
      { name: 'name', label: 'שם', value: a && a.name, required: true },
      !a && !isC && { name: 'type', label: 'סוג', type: 'select', value: kind, options: Object.entries(TYPES).filter(([k]) => k !== 'card' && k !== 'investment') },
      !a && !isC && { name: 'opening', label: 'יתרת פתיחה', type: 'money', value: 0, required: true },
      isC && { name: 'chargeDay', label: 'יום חיוב בחודש (1–31)', type: 'number', value: a && a.chargeDay, hint: 'ריק אם לא ידוע' },
      isC && { name: 'payFrom', label: 'מחויב מחשבון', type: 'select', value: a && a.payFrom, options: accOpts(x => x.type !== 'card') }
    ], extra: a ? [{ label: used ? 'ארכוב' : 'מחיקה', cls: 'danger', fn: async () => {
      if (!used) { if (await confirmBox('מחיקה', 'למחוק את ' + a.name + '?', 'מחיקה', true)) { App.go(isC ? 'cards' : 'accounts'); commit('נמחק', s => drop(s.accounts, x => x.id === id)); } return; }
      const open = isC ? E.cardMonths(st(), id).some(m => m.status !== 'done' && m.amount) : E.balance(st(), id) !== 0;
      if (open) return toast(isC ? 'יש חיובים פתוחים בכרטיס' : 'אפשר לארכב רק חשבון ביתרה אפס. העבר קודם את היתרה.');
      App.go(isC ? 'cards' : 'accounts'); commit('הועבר לארכיון', s => { E.acc(s, id).archived = true; });
    } }] : [],
    onSubmit: v => {
      if (v.chargeDay !== null && v.chargeDay !== undefined && !(Number.isInteger(v.chargeDay) && v.chargeDay >= 1 && v.chargeDay <= 31)) return 'יום חיוב חייב להיות בין 1 ל־31';
      commit(a ? 'החשבון עודכן' : 'החשבון נוסף', s => { if (a) Object.assign(E.acc(s, id), v); else s.accounts.push(Object.assign({ id: uid(), type: kind, opening: 0, openingDate: today() }, v)); });
    } });
  };
  A.newCard = () => A.editAccount('', 'card');
  A.setBalance = id => {
    const b = E.balance(st(), id);
    form({ title: 'עדכון יתרה', fields: [{ type: 'info', label: 'יתרה נוכחית באפליקציה: ' + fmt(b) }, { name: 'mode', label: 'סוג העדכון', type: 'select', value: 'set', options: [['set', 'קביעת סכום מוחלט'], ['add', 'הוספת סכום'], ['sub', 'הפחתת סכום']] }, { name: 'amount', label: 'סכום', type: 'money', required: true }, { name: 'notes', label: 'הערה', type: 'textarea' }],
      onSubmit: v => {
        const delta = v.mode === 'set' ? v.amount - b : v.mode === 'add' ? v.amount : -v.amount;
        if (!delta) return 'אין שינוי ביתרה';
        commit('היתרה עודכנה', s => s.tx.push({ id: uid(), type: 'adjust', accountId: id, amount: delta, date: today(), doneDate: today(), status: 'done', desc: 'תיקון יתרה', notes: v.notes, createdAt: now() }));
      } });
  };
  A.editCategory = id => {
    const c = st().categories.find(x => x.id === id);
    form({ title: c ? 'עריכת קטגוריה' : 'קטגוריה חדשה', fields: [{ name: 'name', label: 'שם', value: c && c.name, required: true }, { name: 'kind', label: 'סוג', type: 'select', value: c ? c.kind : 'expense', options: [['expense', 'הוצאה'], ['income', 'הכנסה']] }],
      onSubmit: v => commit('הקטגוריה נשמרה', s => put(s.categories, Object.assign({ id: c ? c.id : uid() }, v))),
      extra: c ? [{ label: 'מחיקה', cls: 'danger', fn: () => commit('הקטגוריה נמחקה', s => { drop(s.categories, x => x.id === id); s.tx.forEach(t => { if (t.categoryId === id) t.categoryId = ''; (t.splits || []).forEach(p => { if (p.categoryId === id) p.categoryId = ''; }); }); }) }] : [] });
  };
  A.editMethod = id => {
    const m = st().methods.find(x => x.id === id);
    form({ title: m ? 'עריכת אמצעי תשלום' : 'אמצעי תשלום חדש', fields: [{ name: 'name', label: 'שם', value: m && m.name, required: true }],
      onSubmit: v => commit('אמצעי התשלום נשמר', s => put(s.methods, { id: m ? m.id : uid(), name: v.name })),
      extra: m ? [{ label: 'מחיקה', cls: 'danger', fn: () => commit('אמצעי התשלום נמחק', s => drop(s.methods, x => x.id === id)) }] : [] });
  };

  /* ---------- cards ---------- */
  A.editStatement = arg => {
    const [cardId, month] = arg.split('|');
    const m = month ? E.cardMonth(st(), cardId, month) : null;
    const x = m && m.st;
    form({ title: x ? 'עריכת חיוב חודשי' : 'חיוב חודשי', fields: [
      { name: 'month', label: 'חודש חיוב', type: 'month', value: month || E.ymAdd(today().slice(0, 7), 1), required: true },
      { name: 'amount', label: 'סכום החיוב הכולל', type: 'money', value: m ? m.amount : null, required: true, hint: 'כולל את כל העסקאות של אותו חודש' },
      { name: 'date', label: 'תאריך חיוב', type: 'date', value: x ? x.date : m && m.date },
      { name: 'verified', label: 'הסכום מאומת מול חברת האשראי', type: 'check', value: x && x.verified }
    ], onSubmit: v => {
      if (!/^\d{4}-\d{2}$/.test(v.month)) return 'חודש לא תקין (YYYY-MM)';
      if (st().statements.some(y => y.cardId === cardId && y.month === v.month && (!x || y.id !== x.id))) return 'כבר קיים חיוב לחודש זה';
      if (x && v.month !== x.month && E.cardTx(st(), cardId).some(t => t.bill === x.month)) return 'יש עסקאות משויכות לחודש זה, לא ניתן להזיז את החיוב';
      commit('החיוב נשמר', s => {
        const obj = Object.assign({ id: uid(), cardId, status: 'pending' }, x || {}, v);
        put(s.statements, obj);
        s.tx.forEach(t => { if (t.accountId === cardId && t.bill === v.month) t.stmtEffect = ''; });
      });
    }, extra: x ? [{ label: 'מחיקת החיוב', cls: 'danger', fn: async () => { if (await confirmBox('מחיקת חיוב', 'למחוק את סכום החיוב? העסקאות עצמן יישארו.', 'מחיקה', true)) commit('החיוב נמחק', s => drop(s.statements, y => y.id === x.id)); } }] : [] });
  };
  A.payStatement = arg => {
    const [cardId, month] = arg.split('|');
    const m = E.cardMonth(st(), cardId, month);
    form({ title: 'סימון חיוב שבוצע', fields: [
      { type: 'info', label: E.acc(st(), cardId).name + ' · ' + monthHe(month) },
      { name: 'amount', label: 'הסכום שחויב בפועל', type: 'money', value: m.amount, required: true },
      { name: 'doneDate', label: 'תאריך החיוב', type: 'date', value: today(), required: true },
      { name: 'accountId', label: 'ירד מחשבון', type: 'select', value: E.payAccount(st(), m.st || { cardId }), options: accOpts(a => a.type !== 'card') },
      { name: 'included', label: 'כבר ירד ונכלל ביתרה שהוזנה (לא להפחית שוב)', type: 'check' }
    ], submit: 'החיוב בוצע', onSubmit: v => commit('החיוב סומן כבוצע', s => {
      const obj = Object.assign({ id: uid(), cardId, month, date: m.date }, m.st || {}, v, { status: 'done', verified: true });
      put(s.statements, obj);
      s.tx.forEach(t => { if (t.accountId === cardId && t.bill === month) { t.stmtEffect = ''; if (t.status !== 'done' && t.status !== 'cancelled') { t.status = 'done'; t.doneDate = v.doneDate; } } });
    }) });
  };
  A.reopenStatement = async id => { if (await confirmBox('ביטול סימון', 'להחזיר את החיוב למצב ממתין? יתרת החשבון תתעדכן.', 'החזרה')) commit('החיוב הוחזר לממתין', s => { const x = s.statements.find(y => y.id === id); x.status = 'pending'; x.doneDate = ''; x.included = false; }); };
  A.addCardTx = id => txForm({ type: 'expense', accountId: id, living: true });

  /* ---------- goals ---------- */
  async function allocationOk(extra) {
    const free = E.unallocated(st());
    if (extra > 0 && extra > free) return confirmBox('חריגה מיתרת החיסכון', 'ההקצאה גדולה מהכסף הפנוי בחיסכון (' + fmt(free) + ').\nסך ההקצאות יעלה על יתרת החיסכון ב־' + fmt(extra - free) + '.\nלהמשיך בכל זאת?', 'להקצות בכל זאת', true);
    return true;
  }
  A.editGoal = id => {
    const x = st().goals.find(y => y.id === id);
    form({ title: x ? 'עריכת מטרה' : 'מטרה חדשה', fields: [
      { name: 'name', label: 'שם', value: x && x.name, required: true },
      { name: 'target', label: 'יעד סופי', type: 'money', value: x && x.target },
      { name: 'targetDate', label: 'תאריך יעד', type: 'date', value: x && x.targetDate },
      !x && { name: 'initial', label: 'סכום להקצות עכשיו מהחיסכון', type: 'money' }
    ], onSubmit: async v => {
      const initial = v.initial; delete v.initial;
      if (initial && !await allocationOk(initial)) return false;
      commit('המטרה נשמרה', s => { const gid = x ? x.id : uid(); put(s.goals, Object.assign({}, x || { id: gid }, v)); if (initial) s.goalOps.push({ id: uid(), type: 'add', goalId: gid, amount: initial, date: today(), note: 'הקצאה ראשונית' }); });
    } });
  };
  A.goalOp = arg => {
    const [id, mode] = arg.split('|');
    const x = st().goals.find(y => y.id === id);
    const cur = E.goalBalance(st(), id);
    const titles = { add: 'הוספת כסף', sub: 'הפחתת כסף', move: 'העברה בין מטרות', withdraw: 'משיכה לחשבון אחר', set: 'קביעת סכום מוחלט' };
    const others = goalOpts().filter(o => o[0] !== id);
    form({ title: titles[mode] + ' · ' + x.name, fields: [
      { type: 'info', label: 'במטרה: ' + fmt(cur) + ' · לא מוקצה בחיסכון: ' + fmt(E.unallocated(st())) },
      { name: 'amount', label: mode === 'set' ? 'הסכום החדש במטרה' : 'סכום', type: 'money', required: true, hint: mode === 'sub' ? 'בהפחתה, ‎−500 ו־500 פירושם להוריד 500' : '' },
      mode === 'move' && { name: 'toGoalId', label: 'למטרה', type: 'select', options: others },
      mode === 'sub' && { name: 'toGoalId', label: 'לאן עובר הכסף', type: 'select', options: [['', 'לא מוקצה']].concat(others) },
      mode === 'add' && { name: 'fromAccount', label: 'מקור הכסף', type: 'select', options: [['', 'מהכסף הלא־מוקצה בחיסכון']].concat(accOpts(a => a.type !== 'card' && a.type !== 'savings')) },
      mode === 'withdraw' && { name: 'toAccount', label: 'לחשבון', type: 'select', options: accOpts(a => a.type !== 'card' && a.type !== 'savings') },
      { name: 'note', label: 'הערה' }
    ], onSubmit: async v => {
      let amount = v.amount, type = mode;
      if (mode === 'sub') amount = Math.abs(amount);
      if (mode === 'set') { amount = v.amount - cur; type = 'add'; }
      if (!amount) return 'אין שינוי';
      if ((mode === 'move' || mode === 'withdraw') && amount < 0) return 'בהעברה ובמשיכה יש להזין סכום חיובי';
      if (mode === 'move' && !v.toGoalId) return 'אין מטרת יעד';
      if (mode === 'withdraw' && !v.toAccount) return 'אין חשבון יעד';
      const savings = E.ofType(st(), 'savings')[0];
      if ((mode === 'withdraw' || v.fromAccount) && !savings) return 'אין חשבון חיסכון';
      if (type === 'add' && !v.fromAccount && !await allocationOk(amount)) return false;
      const after = mode === 'sub' || mode === 'move' || mode === 'withdraw' ? cur - amount : cur + amount;
      if (after < 0 && !await confirmBox('יתרה שלילית במטרה', 'יתרת המטרה תהיה ' + fmt(after) + '. להמשיך?', 'להמשיך', true)) return false;
      commit('המטרה עודכנה', s => {
        const op = { id: uid(), type, goalId: id, amount, date: today(), note: v.note };
        if (mode === 'sub' && v.toGoalId) { op.type = 'move'; op.toGoalId = v.toGoalId; }
        if (mode === 'move') op.toGoalId = v.toGoalId;
        if (mode === 'withdraw') op.type = 'sub';
        const transfer = mode === 'withdraw' ? [savings.id, v.toAccount] : v.fromAccount ? [v.fromAccount, savings.id] : null;
        if (transfer) { op.txId = uid(); s.tx.push({ id: op.txId, type: 'transfer', accountId: transfer[0], toAccountId: transfer[1], amount, date: today(), doneDate: today(), status: 'done', desc: (mode === 'withdraw' ? 'משיכה מ־' : 'הפקדה ל־') + x.name, createdAt: now() }); }
        s.goalOps.push(op);
      });
    } });
  };
  A.archiveGoal = async id => {
    const x = st().goals.find(y => y.id === id), cur = E.goalBalance(st(), id);
    if (!x.archived && cur !== 0 && !await confirmBox('ארכוב מטרה', 'יש במטרה ' + fmt(cur) + '. הסכום יחזור לכסף הלא־מוקצה. להמשיך?', 'ארכוב')) return;
    commit(x.archived ? 'המטרה שוחזרה' : 'המטרה בארכיון', s => { const y = s.goals.find(z => z.id === id); if (!y.archived && cur) s.goalOps.push({ id: uid(), type: 'sub', goalId: id, amount: cur, date: today(), note: 'ארכוב' }); y.archived = !y.archived; });
  };

  /* ---------- investments ---------- */
  A.editPortfolio = id => {
    const p = st().portfolios.find(y => y.id === id);
    form({ title: p ? 'עריכת תיק' : 'תיק השקעות חדש', fields: [{ name: 'name', label: 'שם התיק', value: p && p.name, required: true }],
      onSubmit: v => commit('התיק נשמר', s => put(s.portfolios, Object.assign({ id: uid(), ops: [] }, p || {}, v))),
      extra: p ? [{ label: 'מחיקת תיק', cls: 'danger', fn: async () => { if (await confirmBox('מחיקת תיק', 'למחוק את התיק וההיסטוריה שלו? תנועות בנק שנרשמו יישארו.', 'מחיקה', true)) commit('התיק נמחק', s => drop(s.portfolios, y => y.id === id)); } }] : [] });
  };
  A.portfolioOp = arg => {
    const [id, type] = arg.split('|');
    const titles = { deposit: 'הפקדה', withdraw: 'משיכת הון', profit: 'משיכת רווחים', value: 'עדכון שווי נוכחי' };
    const money = type !== 'value';
    form({ title: titles[type], fields: [
      { name: 'amount', label: type === 'value' ? 'שווי התיק כפי שמופיע אצלך' : 'סכום', type: 'money', required: true },
      { name: 'date', label: 'תאריך', type: 'date', value: today(), required: true },
      money && { name: 'account', label: type === 'deposit' ? 'מאיזה חשבון (לא חובה)' : 'לאיזה חשבון (לא חובה)', type: 'select', options: [['', 'ללא תנועת בנק — רישום בתיק בלבד']].concat(accOpts(a => a.type !== 'card')) },
      { name: 'note', label: 'הערה' }
    ], onSubmit: v => commit(titles[type] + ' נשמר', s => {
      const p = s.portfolios.find(y => y.id === id);
      const op = { id: uid(), type, amount: v.amount, date: v.date, note: v.note };
      if (v.account) {
        op.txId = uid();
        const dep = type === 'deposit';
        /* a transfer out of the bank; the portfolio itself is tracked by its operations */
        s.tx.push({ id: op.txId, type: 'transfer', accountId: dep ? v.account : '', toAccountId: dep ? '' : v.account, amount: v.amount, date: v.date, doneDate: v.date, status: 'done', desc: titles[type] + ' — ' + p.name, createdAt: now() });
      }
      p.ops.push(op);
    }) });
  };
  A.delPortfolioOp = async arg => { const [pid, oid] = arg.split('|'); if (await confirmBox('מחיקה', 'למחוק את הפעולה (ואת תנועת הבנק המקושרת, אם יש)?', 'מחיקה', true)) commit('הפעולה נמחקה', s => { const p = s.portfolios.find(y => y.id === pid); const o = p.ops.find(y => y.id === oid); if (o && o.txId) drop(s.tx, t => t.id === o.txId); drop(p.ops, y => y.id === oid); }); };
  A.classifyReported = id => {
    const p = st().portfolios.find(y => y.id === id);
    form({ title: 'אימות הסכום שדווח', fields: [{ type: 'info', label: 'דווח: ' + fmt(p.reported) + '. מה הסכום מייצג?' }, { name: 'kind', label: 'משמעות', type: 'select', options: [['deposit', 'סך ההפקדות נטו'], ['value', 'שווי התיק הנוכחי']] }, { name: 'date', label: 'נכון לתאריך', type: 'date', value: today(), required: true }],
      onSubmit: v => commit('הסכום סווג', s => { const x = s.portfolios.find(y => y.id === id); x.ops.push({ id: uid(), type: v.kind, amount: x.reported, date: v.date, note: 'מסכום שדווח' }); x.reported = null; }) });
  };

  /* ---------- loans ---------- */
  A.editLoan = id => {
    const l = st().loans.find(y => y.id === id);
    const info = l ? E.loanInfo(st(), l) : null;
    form({ title: l ? 'עריכת הלוואה' : 'הלוואה חדשה', fields: [
      { name: 'name', label: 'שם', value: l && l.name, required: true },
      { name: 'principal', label: 'סכום ההלוואה המקורי', type: 'money', value: l && l.principal },
      { name: 'balance', label: 'יתרה נוכחית', type: 'money', value: info && info.balance },
      { name: 'verified', label: 'היתרה מאומתת מול המלווה', type: 'check', value: info && info.verified },
      { name: 'rate', label: 'ריבית שנתית %', type: 'number', step: '0.01', value: l && l.rate },
      { name: 'payment', label: 'תשלום חודשי', type: 'money', value: l && l.payment },
      { name: 'chargeDay', label: 'יום חיוב בחודש', type: 'number', value: l && l.chargeDay, hint: 'כשמוגדר, התשלום מופיע בתחזית' },
      { name: 'remaining', label: 'תשלומים שנותרו', type: 'number', value: info && info.remaining },
      { name: 'safetyGoalId', label: 'חיסכון לרשת ביטחון', type: 'select', value: l && l.safetyGoalId, options: goalOpts('ללא') },
      { name: 'closed', label: 'ההלוואה נסגרה', type: 'check', value: l && l.closed }
    ], onSubmit: v => {
      if (v.chargeDay !== null && !(v.chargeDay >= 1 && v.chargeDay <= 31)) return 'יום חיוב לא תקין';
      commit('ההלוואה נשמרה', s => put(s.loans, Object.assign({ id: uid() }, l || {}, v, { balanceDate: today(), balanceSetAt: now() })));
    }, extra: l ? [{ label: 'מחיקה', cls: 'danger', fn: async () => { if (await confirmBox('מחיקת הלוואה', 'למחוק? תשלומים שנרשמו יישארו בתנועות.', 'מחיקה', true)) commit('ההלוואה נמחקה', s => drop(s.loans, y => y.id === id)); } }] : [] });
  };
  A.payLoan = id => {
    const l = st().loans.find(y => y.id === id);
    form({ title: 'תשלום הלוואה', fields: [{ name: 'amount', label: 'סכום', type: 'money', value: l.payment, required: true }, { name: 'date', label: 'תאריך', type: 'date', value: today(), required: true }, { name: 'accountId', label: 'מחשבון', type: 'select', options: accOpts(a => a.type !== 'card') }, { name: 'status', label: 'סטטוס', type: 'select', value: 'done', options: STATUS.slice(0, 3) }, { type: 'info', label: 'יתרת ההלוואה תופחת בסכום התשלום ותסומן כמשוערת (ריבית לא מחושבת). עדכן יתרה מאומתת כשתהיה.' }],
      onSubmit: v => commit('תשלום ההלוואה נשמר', s => s.tx.push(Object.assign({ id: uid(), type: 'expense', loanId: id, desc: 'תשלום ' + l.name, doneDate: v.status === 'done' ? v.date : '', createdAt: now() }, v))) });
  };

  /* ---------- debts ---------- */
  A.editDebt = id => {
    const d = st().debts.find(y => y.id === id);
    form({ title: d ? 'עריכת חוב' : 'חוב חדש', fields: [
      { name: 'dir', label: 'כיוון', type: 'select', value: d ? d.dir : 'owed_to_me', options: [['owed_to_me', 'חייבים לי'], ['i_owe', 'אני חייב']] },
      { name: 'person', label: 'שם האדם', value: d && d.person, required: true },
      { name: 'amount', label: 'סכום', type: 'money', value: d && d.amount, required: true },
      { name: 'currency', label: 'מטבע', type: 'select', value: d ? d.currency : 'ILS', options: [['ILS', '₪ שקל'], ['USD', '$ דולר'], ['EUR', '€ אירו'], ['THB', '฿ באט'], ['GBP', '£ פאונד']] },
      { name: 'desc', label: 'תיאור', value: d && d.desc },
      { name: 'date', label: 'תאריך', type: 'date', value: d ? d.date : today() }
    ], onSubmit: v => commit('החוב נשמר', s => put(s.debts, Object.assign({ id: uid() }, d || {}, v))),
    extra: d ? [{ label: 'מחיקה', cls: 'danger', fn: async () => { if (await confirmBox('מחיקת חוב', 'למחוק את החוב? תשלומים שכבר נרשמו יישארו בתנועות.', 'מחיקה', true)) commit('החוב נמחק', s => drop(s.debts, y => y.id === id)); } }] : [] });
  };
  A.payDebt = id => {
    const d = st().debts.find(y => y.id === id);
    const info = E.debtInfo(st(), d);
    const mine = d.dir === 'owed_to_me';
    const foreign = d.currency && d.currency !== 'ILS';
    const dest = accOpts(a => a.type !== 'card').concat(st().accounts.filter(a => a.type === 'card' && !a.archived).map(a => [a.id, (mine ? 'זיכוי בכרטיס ' : 'בכרטיס ') + a.name]));
    const pick = o => isCard(o.accountId);
    form({ title: mine ? 'התקבל תשלום מ' + d.person : 'שילמתי ל' + d.person, fields: [
      { type: 'info', label: 'יתרה פתוחה: ' + fmt(info.open).replace('₪', foreign ? d.currency : '₪') },
      { name: 'debtAmount', label: foreign ? 'סכום במטבע החוב (' + d.currency + ')' : 'סכום', type: 'money', value: info.open, required: true },
      foreign && { name: 'ils', label: 'הסכום בשקלים שנכנס/יצא בפועל', type: 'money', required: true },
      { name: 'date', label: 'תאריך', type: 'date', value: today(), required: true },
      { name: 'accountId', label: mine ? 'לאן התקבל הכסף' : 'ממה שולם', type: 'select', value: (E.ofType(st(), 'checking')[0] || {}).id, options: dest },
      { name: 'methodId', label: 'אמצעי', type: 'select', options: methodOpts() },
      { name: 'bill', label: 'חודש החיוב בכרטיס', type: 'month', value: E.ymAdd(today().slice(0, 7), 1), showIf: pick }
    ], submit: mine ? 'התקבל' : 'שולם', onSubmit: async v => {
      if (v.debtAmount === 0) return 'הסכום הוא אפס';
      if (v.debtAmount > info.open && !await confirmBox('תשלום גדול מהיתרה', 'הסכום גדול מהיתרה הפתוחה. היתרה תהיה שלילית. להמשיך?', 'להמשיך')) return false;
      const card = isCard(v.accountId);
      if (card) { const m = v.bill || E.billMonth(st(), v.accountId, v.date); const x = st().statements.find(y => y.cardId === v.accountId && y.month === m); if (x && x.status === 'done') return 'חיוב החודש הזה כבר בוצע — בחר חודש אחר'; v.bill = m; }
      commit('התשלום נרשם', s => {
        const t = { id: uid(), type: mine ? 'income' : 'expense', accountId: v.accountId, amount: foreign ? v.ils : v.debtAmount, debtAmount: v.debtAmount, debtId: id, date: v.date, doneDate: v.date, status: 'done', methodId: v.methodId, desc: (mine ? 'החזר מ' : 'תשלום ל') + d.person, createdAt: now() };
        if (card) { t.bill = v.bill; t.stmtEffect = 'add'; }
        s.tx.push(t);
      });
    } });
  };

  /* ---------- budget ---------- */
  A.editBudget = start => {
    const L = E.living(st(), today(), start);
    form({ title: 'תקציב המחזור ' + dateHe(L.start), fields: [
      { name: 'amount', label: 'תקציב כולל למחזור', type: 'money', value: L.amount },
      { name: 'remaining', label: 'יתרה נוכחית (לתיקון ידני)', type: 'money', value: L.remaining, hint: 'שנה רק אם היתרה בפועל שונה מהחישוב' }
    ], onSubmit: v => commit('התקציב עודכן', s => {
      const rec = s.budgets[L.start] || {};
      const edited = v.remaining !== null && v.remaining !== L.remaining;
      if (edited) rec.base = v.remaining + L.spent;
      else if (rec.base !== undefined && rec.base !== null && L.amount !== null && v.amount !== null) rec.base += v.amount - L.amount;
      rec.amount = v.amount;
      if (v.amount === null && !edited && (rec.base === undefined || rec.base === null)) delete s.budgets[L.start]; else s.budgets[L.start] = rec;
    }) });
  };

  /* ---------- forecast what-if (never saved) ---------- */
  A.whatIf = () => form({ title: 'תרחיש ״מה אם״', fields: [{ type: 'info', label: 'לא נשמר ולא משנה נתונים.' }, { name: 'label', label: 'תיאור', value: 'תרחיש', required: true }, { name: 'amount', label: 'שינוי בעו״ש (מינוס = הוצאה)', type: 'money', required: true }, { name: 'date', label: 'תאריך', type: 'date', value: today() }], submit: 'הוספה לתחזית', onSubmit: v => { App.ui.whatIf.push(v); App.render(); } });
  A.clearWhatIf = () => { App.ui.whatIf = []; App.render(); };
  A.range = r => { App.ui.range = r; App.render(); };
  A.toggleIncomes = () => { App.ui.incomes = !App.ui.incomes; App.render(); };

  /* ---------- salary ---------- */
  function planFor(s, month) {
    let p = s.salary.find(x => x.month === month);
    if (!p) {
      const last = s.salary.slice().sort((a, b) => a.month.localeCompare(b.month)).pop();
      p = { id: 'plan-' + month, month, target: last ? last.target : null, lines: last ? JSON.parse(JSON.stringify(last.lines)) : [], actual: null };
      s.salary.push(p);
    }
    return p;
  }
  App.planMonth = () => {
    if (App.ui.planMonth) return App.ui.planMonth;
    const open = st().salary.filter(p => p.actual === null || p.actual === undefined).sort((a, b) => a.month.localeCompare(b.month))[0];
    return open ? open.month : E.cycle(today(), st().settings.cycleDay).next.slice(0, 7);
  };
  App.plan = () => { const s = JSON.parse(JSON.stringify(st())); return planFor(s, App.planMonth()); };
  A.planMonth = n => { App.ui.planMonth = E.ymAdd(App.planMonth(), Number(n)); App.render(); };
  A.editLine = id => {
    const month = App.planMonth();
    const l = App.plan().lines.find(x => x.id === id);
    form({ title: l ? 'עריכת סעיף' : 'סעיף חדש', fields: [
      { name: 'name', label: 'שם', value: l && l.name, required: true },
      { name: 'amount', label: 'סכום', type: 'money', value: l && l.amount, required: true },
      { name: 'group', label: 'קבוצה', type: 'select', value: l ? l.group : 'fixed', options: Object.entries(GROUP) },
      { name: 'goalId', label: 'מטרת חיסכון מקושרת', type: 'select', value: l && l.goalId, options: goalOpts('ללא') },
      { name: 'loanId', label: 'הלוואה מקושרת', type: 'select', value: l && l.loanId, options: [['', 'ללא']].concat(st().loans.map(x => [x.id, x.name])) },
      { name: 'living', label: 'זהו תקציב המחיה של המחזור', type: 'check', value: l && l.living }
    ], onSubmit: v => commit('התוכנית עודכנה', s => put(planFor(s, month).lines, Object.assign({ id: uid() }, l || {}, v))),
    extra: l ? [{ label: 'מחיקה', cls: 'danger', fn: () => commit('הסעיף נמחק', s => drop(planFor(s, month).lines, x => x.id === id)) }] : [] });
  };
  A.planAmounts = () => {
    const month = App.planMonth(), p = App.plan();
    form({ title: 'יעד ומשכורת', fields: [{ name: 'target', label: 'יעד משכורת', type: 'money', value: p.target }, { name: 'actual', label: 'משכורת לבדיקה (לתכנון בלבד)', type: 'money', value: p.received ? p.actual : p.expected, hint: 'לא משנה חשבונות. לקבלה אמיתית לחץ ״התקבלה משכורת״.' }],
      onSubmit: v => commit('נשמר', s => { const x = planFor(s, month); x.target = v.target; if (!x.received) x.expected = v.actual; }) });
  };
  A.applySuggestion = async lineId => {
    const month = App.planMonth(), p = App.plan();
    const sug = E.suggestions(st(), Object.assign({}, p, { actual: p.received ? p.actual : p.expected }), today()).list.find(x => x.lineId === lineId);
    if (!sug) return;
    if (!await confirmBox('החלת הצעה', (sug.warning ? '⚠️ ' + sug.warning + '\n\n' : '') + 'להפחית את "' + sug.name + '" ב־' + fmt(sug.cut) + ' (יהיה ' + fmt(sug.newAmount) + ')?\nהשינוי בתוכנית בלבד; לא זז כסף.', 'להחיל', !!sug.warning)) return;
    commit('ההצעה יושמה בתוכנית', s => { const l = planFor(s, month).lines.find(x => x.id === lineId); l.original = l.original === undefined ? l.amount : l.original; l.amount = sug.newAmount; });
  };
  A.receiveSalary = () => {
    const month = App.planMonth(), p = App.plan();
    if (p.received) return toast('המשכורת לחודש זה כבר נרשמה');
    const savings = E.ofType(st(), 'savings')[0];
    const lines = p.lines.filter(l => l.living || l.goalId || l.loanId);
    const fields = [
      { name: 'actual', label: 'הסכום שהתקבל בפועל', type: 'money', value: p.expected, required: true },
      { name: 'date', label: 'תאריך', type: 'date', value: today(), required: true },
      { name: 'accountId', label: 'לחשבון', type: 'select', options: accOpts(a => a.type === 'checking') },
      { type: 'info', label: 'סמן רק את מה שלבצע עכשיו. סעיף שלא סומן לא משנה דבר.' }
    ];
    lines.forEach((l, i) => {
      fields.push({ name: 'do' + i, type: 'check', label: l.living ? 'לקבוע תקציב מחיה למחזור שמתחיל ב־' + dateHe(E.dayIn(month, st().settings.cycleDay)) + ': ' + l.name : l.goalId ? 'להעביר לחיסכון ולהקצות: ' + l.name : 'שילמתי עכשיו: ' + l.name });
      fields.push({ name: 'amt' + i, label: 'סכום — ' + l.name, type: 'money', value: l.amount, showIf: o => o['do' + i] });
    });
    form({ title: 'התקבלה משכורת', fields, submit: 'אישור וביצוע', onSubmit: async v => {
      const chosen = lines.map((l, i) => ({ l, on: v['do' + i], amount: v['amt' + i] })).filter(x => x.on);
      if (chosen.some(x => x.amount === null || x.amount === undefined)) return 'חסר סכום בסעיף שסומן';
      if (chosen.some(x => x.l.goalId) && !savings) return 'אין חשבון חיסכון';
      const moved = E.sum(chosen.filter(x => !x.l.living), x => x.amount);
      if (moved > v.actual && !await confirmBox('החלוקה גדולה מהמשכורת', 'אתה מעביר ' + fmt(moved) + ' מתוך ' + fmt(v.actual) + '. להמשיך?', 'להמשיך', true)) return false;
      commit('המשכורת נרשמה', s => {
        const x = planFor(s, month);
        const tx = o => { const id = uid(); s.tx.push(Object.assign({ id, date: v.date, doneDate: v.date, status: 'done', createdAt: now() }, o)); return id; };
        x.txId = tx({ type: 'income', accountId: v.accountId, amount: v.actual, categoryId: 'salary', desc: 'משכורת' });
        x.actual = v.actual; x.received = true;
        chosen.forEach(({ l, amount }) => {
          if (l.living) { /* the salary of month M funds the cycle that starts in M, even if it arrives early */ const key = E.dayIn(x.month, s.settings.cycleDay); s.budgets[key] = Object.assign({}, s.budgets[key], { amount, base: null }); }
          else if (l.goalId) { const id = tx({ type: 'transfer', accountId: v.accountId, toAccountId: savings.id, amount, desc: 'הפקדה ל' + l.name }); s.goalOps.push({ id: uid(), type: 'add', goalId: l.goalId, amount, date: v.date, note: 'ממשכורת', txId: id }); }
          else tx({ type: 'expense', accountId: v.accountId, amount, loanId: l.loanId, desc: l.name });
        });
      });
    } });
  };

  /* ---------- trips ---------- */
  A.editTrip = id => {
    const x = st().trips.find(y => y.id === id);
    form({ title: x ? 'עריכת טיול' : 'טיול חדש', fields: [
      { name: 'name', label: 'שם', value: x && x.name, required: true }, { name: 'dest', label: 'יעד', value: x && x.dest },
      { name: 'from', label: 'מתאריך', type: 'date', value: x && x.from }, { name: 'to', label: 'עד תאריך', type: 'date', value: x && x.to },
      { name: 'budget', label: 'תקציב כולל (₪)', type: 'money', value: x && x.budget },
      { name: 'goalId', label: 'חיסכון ייעודי', type: 'select', value: x && x.goalId, options: goalOpts('ללא') },
      { name: 'currency', label: 'מטבע היעד', value: x ? x.currency : '', hint: 'למשל THB, JPY, EUR' },
      { name: 'rate', label: 'שער: כמה ₪ שווה יחידה אחת', type: 'number', step: '0.0001', value: x && x.rate, hint: 'אתה מזין; אין שער אוטומטי' }
    ], onSubmit: v => { if (v.from && v.to && v.to < v.from) return 'תאריך הסיום לפני תאריך ההתחלה'; if (v.rate !== null && v.rate <= 0) return 'שער לא תקין'; commit('הטיול נשמר', s => put(s.trips, Object.assign({ id: uid() }, x || {}, v))); },
    extra: x ? [{ label: 'מחיקה', cls: 'danger', fn: async () => { if (await confirmBox('מחיקת טיול', 'למחוק את הטיול? ההוצאות יישארו בתנועות.', 'מחיקה', true)) { App.go('trips'); commit('הטיול נמחק', s => { drop(s.trips, y => y.id === id); s.tx.forEach(t => { if (t.tripId === id) t.tripId = ''; }); }); } } }] : [] });
  };
  A.closeTrip = id => commit('מצב הטיול עודכן', s => { const x = s.trips.find(y => y.id === id); x.closed = !x.closed; });
  A.tripExpense = id => {
    const x = st().trips.find(y => y.id === id);
    if (!x.rate || !x.currency) return txForm({ tripId: id, categoryId: 'travel' });
    form({ title: 'הוצאה לטיול', fields: [{ name: 'cur', label: 'מטבע ההזנה', type: 'select', value: 'f', options: [['f', x.currency], ['ils', '₪']] }, { name: 'amount', label: 'סכום', type: 'money', required: true }], submit: 'המשך לפרטים', onSubmit: v => { const ils = v.cur === 'f' ? Math.round(v.amount * x.rate) : v.amount; setTimeout(() => txForm({ tripId: id, categoryId: 'travel', amount: ils, origAmount: v.cur === 'f' ? v.amount : ils, origCurrency: v.cur === 'f' ? x.currency : 'ILS' }), 30); } });
  };

  /* ---------- settings ---------- */
  A.settings = () => {
    const c = st().settings;
    form({ title: 'הגדרות', fields: [
      { name: 'theme', label: 'מצב תצוגה', type: 'select', value: c.theme, options: [['auto', 'לפי המכשיר'], ['light', 'בהיר'], ['dark', 'כהה']] },
      { name: 'primary', label: 'המדד הראשי בבית', type: 'select', value: c.primary, options: [['living', 'נשאר לי למחיה'], ['checking', 'יתרת עו״ש'], ['after', 'יתרה צפויה אחרי חיובים']] },
      { name: 'threshold', label: 'סף אזהרה', type: 'money', value: c.threshold, required: true },
      { name: 'cycleDay', label: 'יום תחילת מחזור התקציב', type: 'number', value: c.cycleDay, required: true },
      { name: 'defaultBudget', label: 'תקציב מחיה קבוע למחזור חדש', type: 'money', value: c.defaultBudget }
    ], onSubmit: v => { if (!(Number.isInteger(v.cycleDay) && v.cycleDay >= 1 && v.cycleDay <= 31)) return 'יום מחזור חייב להיות 1–31'; commit('ההגדרות נשמרו', s => Object.assign(s.settings, v)); } });
  };
})(this);
