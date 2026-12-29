/* MAZAN screens. Each view returns an HTML string; no state changes here. */
(function (g) {
  'use strict';
  const E = g.Engine, U = g.UI, App = g.App;
  const { esc, today, dateHe, monthHe, money, fmt, badge, bar, btn, card, emptyMsg, row, stat } = U;
  const V = App.views = {};
  const st = () => App.store.state;
  const catName = id => id === 'card-unitemized' ? 'אשראי ללא פירוט' : (st().categories.find(c => c.id === id) || {}).name || 'ללא קטגוריה';
  const accName = id => (E.acc(st(), id) || {}).name || '';
  const STATUS = () => Object.fromEntries(App.STATUS);
  const head = (title, actions) => '<div class="page-head"><h1>' + title + '</h1><div class="head-actions">' + (actions || '') + '</div></div>';
  const kv = list => '<dl class="kv">' + list.filter(Boolean).map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>';
  const threshold = () => st().settings.threshold;

  function txRow(t) {
    const transfer = t.type === 'transfer';
    const sign = t.type === 'expense' ? -t.amount : t.amount;
    const sub = [dateHe(t.date), transfer ? esc(accName(t.accountId) || 'השקעה') + ' ← ' + esc(accName(t.toAccountId) || 'השקעה') : esc(accName(t.accountId)), !transfer && t.categoryId ? esc(catName(t.categoryId)) : '', t.of ? 'תשלום ' + t.n + '/' + t.of : ''].filter(Boolean).join(' · ');
    const tags = (t.status !== 'done' ? badge(STATUS()[t.status], t.status === 'cancelled' ? '' : 'warn') : '') + (t.included ? badge('כבר ביתרה') : '') + (t.recurringId ? badge('חוזר') : '');
    return '<div class="tx">' + row({ act: 'editTx', arg: t.id, title: t.desc, sub: sub + ' ' + tags, end: money(transfer ? t.amount : sign, t.status === 'cancelled' ? 'struck' : !transfer && sign > 0 ? 'pos' : '') }) + (t.status === 'planned' || t.status === 'pending' ? btn('✓', 'markDone', t.id, 'small tick') : '') + '</div>';
  }
  const byDate = (a, b) => (b.date || '9').localeCompare(a.date || '9') || (b.createdAt || '').localeCompare(a.createdAt || '');

  function alerts() {
    const s = st(), out = [];
    const L = E.living(s, today());
    const exp = E.forecast(s, today(), { range: 'month', incomes: false });
    const lv = E.level(L.remaining, threshold());
    const push = (lvl, text, act) => out.push('<button type="button" class="alert ' + lvl + '" data-act="go" data-arg="' + act + '"><span aria-hidden="true">●</span><span>' + text + '</span></button>');
    if (lv === 'warn' || lv === 'danger') push(lv, '<b>תקציב מחיה:</b> ' + (lv === 'danger' ? 'חריגה — ' : 'נשארו ') + fmt(L.remaining) + (lv === 'warn' ? ' (מתחת ל־' + fmt(threshold()) + ')' : '') + '. זה תקציב, לא יתרה בבנק.', 'budget');
    if (s.accounts.some(a => a.type === 'checking')) {
      const low = Math.min(exp.opening, exp.min);
      const cl = E.level(low, threshold());
      if (cl !== 'ok') push(cl, '<b>עו״ש (בנק):</b> היתרה ' + (low === exp.opening ? '' : 'הצפויה בחודש הקרוב, ללא הכנסות, ') + 'יורדת ל־' + fmt(low) + '.', 'forecast');
    }
    if (E.unallocated(s) < 0) push('danger', '<b>חיסכון:</b> ההקצאות גדולות מהיתרה ב־' + fmt(-E.unallocated(s)) + '.', 'goals');
    const soon = exp.events.filter(e => e.delta < 0 && (!e.date || e.date <= E.addDays(today(), 7)));
    if (soon.length) push('info', '<b>חיובים מתקרבים:</b> ' + soon.length + ' בסך ' + fmt(-E.sum(soon, e => e.delta)) + (soon.some(e => !e.date) ? ' (כולל חיובים ללא תאריך)' : ''), 'forecast');
    return out.join('');
  }

  V.home = () => {
    const s = st(), t = today();
    const L = E.living(s, t), checking = E.typeBalance(s, 'checking'), after = E.afterCharges(s, t);
    const primary = s.settings.primary;
    const hero = primary === 'checking' ? ['יתרת עו״ש', checking, 'כסף בבנק כרגע'] : primary === 'after' ? ['יתרה צפויה אחרי חיובים', after, 'חודש קדימה, ללא הכנסות'] : ['נשאר לי למחיה', L.remaining, 'יתרת תקציב המחיה — לא יתרת הבנק'];
    const lvl = E.level(hero[1], threshold());
    const futureOut = -E.sum(E.forecast(s, t, { range: 'month', incomes: false }).events.filter(e => e.delta < 0), e => e.delta);
    const inv = E.investTotal(s);
    const loans = s.loans.filter(l => !l.closed).map(l => E.loanInfo(s, l));
    const month = App.planMonth(), plan = s.salary.find(p => p.month === month);
    const sm = plan ? E.salarySummary(plan) : null;
    const recent = s.tx.filter(x => x.status === 'done' && !x.included).sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date)).slice(0, 5);
    const fresh = !s.tx.length && !s.goals.length && s.accounts.every(a => !a.opening) && !Object.keys(s.budgets).length;
    return (fresh ? card('ברוכים הבאים ל־MAZAN', '<p>התחל בטעינת קובץ נתוני פתיחה או גיבוי, או הזן יתרות ידנית.</p><div class="actions">' + btn('טעינת קובץ', 'go', 'settings', 'primary') + btn('הזנת יתרות', 'go', 'accounts') + '</div>') : '') +
      '<button type="button" class="hero ' + lvl + '" data-act="go" data-arg="' + (primary === 'living' ? 'budget' : primary === 'checking' ? 'accounts' : 'forecast') + '"><small>' + hero[0] + '</small><strong>' + money(hero[1]) + '</strong><em>' + hero[2] + '</em>' +
      (primary === 'living' ? '<span class="hero-meta"><span>' + dateHe(L.start) + ' – ' + dateHe(L.end) + '</span><span>' + L.daysLeft + ' ימים למחזור הבא</span><span>יומי מומלץ: ' + fmt(L.daily) + '</span><span>ניצול: ' + (L.used === null ? 'לא ידוע' : Math.round(L.used * 100) + '%') + '</span></span>' + bar(L.used, lvl) : '') + '</button>' +
      '<div class="quick">' + btn('+ הוצאה', 'addExpense', undefined, 'primary') + btn('+ הכנסה', 'addIncome') + btn('⇄ העברה', 'addTransfer') + '</div>' +
      alerts() +
      '<div class="stats">' +
      stat('עו״ש', money(checking), 'בבנק', 'go', 'accounts', E.level(checking, threshold())) +
      stat('מזומן', money(E.typeBalance(s, 'cash')), '', 'go', 'accounts') +
      stat('חסכונות', money(E.typeBalance(s, 'savings')), 'לא מוקצה: ' + fmt(E.unallocated(s)), 'go', 'goals') +
      stat('השקעות', s.portfolios.length ? money(inv.total) : '—', inv.unknown ? 'כולל סכום לא מאומת' : '', 'go', 'invest') +
      stat('חיובים עתידיים', money(futureOut), 'חודש קדימה', 'go', 'forecast') +
      stat('יתרה צפויה אחרי חיובים', money(after), 'ללא הכנסות נוספות', 'go', 'forecast', E.level(after, threshold())) +
      stat('חייבים לי', money(E.debtsOpen(s, 'owed_to_me')), 'טרם התקבל', 'go', 'debts') +
      stat('יתרת הלוואות', loans.length ? (loans.some(l => l.balance === null) ? 'לא ידוע' : money(E.sum(loans, l => l.balance))) : '—', loans.some(l => !l.verified) ? 'משוערת' : '', 'go', 'loans') +
      stat('משכורת הבאה', sm ? money(sm.required) : '—', sm ? 'מינימום נדרש · ' + monthHe(month) + (plan.received ? ' · התקבלה' : '') : 'אין תוכנית', 'go', 'salary') +
      '</div>' +
      card('פעולות אחרונות', recent.length ? recent.map(txRow).join('') : emptyMsg('עדיין אין פעולות'), btn('הכול', 'go', 'tx', 'small'));
  };

  V.accounts = () => {
    const s = st();
    const list = s.accounts.filter(a => !a.archived && a.type !== 'card');
    const archived = s.accounts.filter(a => a.archived);
    return head('חשבונות', btn('+ חשבון', 'editAccount', '', 'primary') + btn('⇄ העברה', 'addTransfer')) +
      list.map(a => card(esc(a.name) + ' ' + badge(App.TYPES[a.type]), '<div class="big">' + money(E.balance(s, a.id)) + '</div><div class="actions">' + btn('עדכון יתרה', 'setBalance', a.id) + btn('תנועות', 'accountTx', a.id) + btn('עריכה', 'editAccount', a.id) + '</div>')).join('') +
      card('כרטיסים, השקעות והלוואות', row({ act: 'go', arg: 'cards', title: 'כרטיסי אשראי', end: '‹' }) + row({ act: 'go', arg: 'invest', title: 'השקעות', end: '‹' }) + row({ act: 'go', arg: 'loans', title: 'הלוואות', end: '‹' })) +
      (archived.length ? card('בארכיון', archived.map(a => row({ title: a.name, end: btn('שחזור', 'unarchive', a.id, 'small') })).join('')) : '') +
      '<p class="note">העברה בין חשבונות אינה הכנסה או הוצאה.</p>';
  };

  const sel = (name, value, opts) => '<select data-filter="' + name + '" aria-label="' + name + '">' + U.options(opts, value) + '</select>';
  function filteredTx() {
    const f = App.ui.txFilter;
    let rows = st().tx.filter(t =>
      (!f.q || (t.desc + ' ' + (t.notes || '') + ' ' + catName(t.categoryId) + ' ' + U.fmt(t.amount).replace(/,/g, '')).toLowerCase().includes(f.q.toLowerCase())) &&
      (!f.account || t.accountId === f.account || t.toAccountId === f.account) &&
      (!f.category || t.categoryId === f.category || (t.splits || []).some(p => p.categoryId === f.category)) &&
      (!f.status || t.status === f.status) && (!f.type || t.type === f.type) &&
      (!f.from || t.date >= f.from) && (!f.to || (t.date && t.date <= f.to)));
    const sorts = { new: byDate, old: (a, b) => -byDate(a, b), high: (a, b) => b.amount - a.amount, low: (a, b) => a.amount - b.amount };
    return rows.sort(sorts[f.sort || 'new']);
  }
  V.txList = () => { const rows = filteredTx(); return rows.length ? '<p class="note">' + rows.length + ' תנועות</p>' + rows.slice(0, App.ui.txLimit || 100).map(txRow).join('') + (rows.length > (App.ui.txLimit || 100) ? btn('עוד', 'moreTx') : '') : emptyMsg('אין תנועות מתאימות'); };
  V.filteredTx = filteredTx;
  V.tx = () => {
    const s = st(), f = App.ui.txFilter;
    return head('תנועות והוצאות', btn('+ הוצאה', 'addExpense', undefined, 'primary') + btn('+ הכנסה', 'addIncome') + btn('⇄ העברה', 'addTransfer')) +
      card('', '<input type="search" data-filter="q" placeholder="חיפוש" aria-label="חיפוש" value="' + esc(f.q) + '"><details' + (f.account || f.category || f.status || f.type || f.from || f.to || f.sort ? ' open' : '') + '><summary>סינון ומיון</summary><div class="filters">' +
        sel('type', f.type, [['', 'כל הסוגים'], ['expense', 'הוצאות'], ['income', 'הכנסות'], ['transfer', 'העברות'], ['adjust', 'תיקונים']]) +
        sel('account', f.account, [['', 'כל החשבונות']].concat(s.accounts.map(a => [a.id, a.name]))) +
        sel('category', f.category, [['', 'כל הקטגוריות']].concat(s.categories.map(c => [c.id, c.name]))) +
        sel('status', f.status, [['', 'כל הסטטוסים']].concat(App.STATUS)) +
        sel('sort', f.sort, [['new', 'חדש לישן'], ['old', 'ישן לחדש'], ['high', 'סכום גבוה'], ['low', 'סכום נמוך']]) +
        '<label>מתאריך <input type="date" data-filter="from" value="' + esc(f.from) + '"></label><label>עד <input type="date" data-filter="to" value="' + esc(f.to) + '"></label></div>' + btn('ניקוי סינון', 'clearFilter', undefined, 'small') + '</details>') +
      card('', '<div id="txlist">' + V.txList() + '</div>', '') +
      (s.recurring.length ? card('תנועות חוזרות', s.recurring.map(r => row({ act: 'editRecurring', arg: r.id, title: r.template.desc, sub: { weekly: 'שבועי', monthly: 'חודשי', yearly: 'שנתי' }[r.freq] + ' · הבא לאחר המתוכננים: ' + dateHe(r.next) + (r.paused ? ' · מושהה' : ''), end: money(r.template.amount) })).join('')) : '') +
      '<div class="actions">' + btn('ייצוא CSV', 'csvTx') + '</div>';
  };

  V.budget = () => {
    const s = st(), t = today(), L = E.living(s, t), lvl = E.level(L.remaining, threshold());
    const rows = s.tx.filter(x => x.living && x.status === 'done' && !x.included && E.cycle(x.doneDate || x.date, s.settings.cycleDay).start === L.start).sort(byDate);
    const cats = {};
    rows.forEach(x => (x.splits && x.splits.length ? x.splits : [x]).forEach(p => cats[p.categoryId || ''] = (cats[p.categoryId || ''] || 0) + (x.type === 'income' ? -p.amount : p.amount)));
    const keys = E.cycleKeys(s, t).filter(k => k !== L.start);
    return head('תקציב מחיה', btn('+ הוצאה', 'addExpense', undefined, 'primary') + btn('עריכת תקציב', 'editBudget', L.start)) +
      card(dateHe(L.start) + ' – ' + dateHe(L.end), '<div class="big ' + lvl + '">' + money(L.remaining) + '</div>' + bar(L.used, lvl) + kv([
        ['תקציב התחלתי', fmt(L.amount)], ['הוצאות שנרשמו באפליקציה', fmt(L.spent)], ['ימים שנותרו', L.daysLeft], ['תקציב יומי', fmt(L.daily)], ['חריגה', fmt(L.over)]]) +
        (L.amount === null && L.remaining === null ? '<p class="note">לא הוגדר תקציב למחזור. לחץ ״עריכת תקציב״.</p>' : '')) +
      card('לפי קטגוריות', Object.keys(cats).length ? Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([id, v]) => row({ title: catName(id), end: money(v) }) + bar(L.spent > 0 ? v / L.spent : 0)).join('') : emptyMsg('אין הוצאות מחיה במחזור זה')) +
      card('הוצאות המחזור', rows.length ? rows.map(txRow).join('') : emptyMsg('אין')) +
      card('היסטוריית מחזורים', keys.length ? keys.map(k => { const h = E.living(s, t, k); return row({ act: 'editBudget', arg: k, title: dateHe(h.start) + ' – ' + dateHe(h.end), sub: 'תקציב ' + fmt(h.amount) + ' · הוצא ' + fmt(h.spent), end: money(h.remaining) }); }).join('') : emptyMsg('אין מחזורים קודמים'));
  };

  V.cards = () => {
    const s = st(), cards = E.ofType(s, 'card');
    return head('כרטיסי אשראי', btn('+ כרטיס', 'newCard', undefined, 'primary')) + (cards.length ? cards.map(c => {
      const n = E.nextCharge(s, c.id);
      const pend = E.sum(E.cardTx(s, c.id).filter(t => t.status === 'pending' || t.status === 'planned'), E.signed);
      return '<button type="button" class="card credit" data-act="go" data-arg="cards/' + c.id + '"><header><h2>' + esc(c.name) + '</h2>' + (n ? badge(n.verified ? 'מאומת' : 'משוער', n.verified ? 'ok' : 'warn') : '') + '</header><div class="big">' + (n ? money(n.amount) : money(0)) + '</div>' + kv([['חיוב קרוב', n ? dateHe(n.date) + ' (' + monthHe(n.month) + ')' : 'אין'], ['עסקאות ממתינות', fmt(pend)]]) + '</button>';
    }).join('') : card('', emptyMsg('אין כרטיסים עדיין')));
  };

  V.cardDetail = id => {
    const s = st(), c = E.acc(s, id);
    if (!c || c.type !== 'card') return V.cards();
    const months = E.cardMonths(s, id), open = months.filter(m => m.status !== 'done'), done = months.filter(m => m.status === 'done').reverse();
    const txs = E.cardTx(s, id).sort(byDate);
    const groups = {};
    txs.filter(t => t.group).forEach(t => (groups[t.group] = groups[t.group] || []).push(t));
    const settled = t => done.some(m => m.month === t.bill);
    const block = m => '<div class="charge"><div class="row"><span class="grow"><b>' + monthHe(m.month) + '</b><small>' + dateHe(m.date) + ' · ' + m.txs.length + ' עסקאות מפורטות ' + badge(m.status === 'done' ? 'בוצע' : m.st ? (m.verified ? 'מאומת' : 'משוער') : 'משוער מעסקאות', m.verified || m.status === 'done' ? 'ok' : 'warn') + (m.st && m.st.included ? badge('כבר ביתרה') : '') + '</small></span><span class="end">' + money(m.amount) + '</span></div><div class="actions">' +
      (m.status === 'done' ? btn('ביטול סימון', 'reopenStatement', m.st.id, 'small') : btn('עריכת סכום', 'editStatement', id + '|' + m.month, 'small') + btn('סימון כבוצע', 'payStatement', id + '|' + m.month, 'small primary')) + '</div></div>';
    return head(esc(c.name), btn('+ עסקה', 'addCardTx', id, 'primary') + btn('+ חיוב חודשי', 'editStatement', id + '|') + btn('עריכה', 'editAccount', id)) +
      '<p class="note">' + (c.chargeDay ? 'יום חיוב: ' + c.chargeDay : 'יום החיוב לא ידוע') + ' · מחויב מ: ' + esc(accName(E.payAccount(s, { cardId: id }))) + '. עסקה שכלולה בחיוב החודשי לא מופחתת שוב.</p>' +
      card('חיובים עתידיים', open.length ? open.map(block).join('') : emptyMsg('אין חיובים פתוחים')) +
      card('עסקאות בתשלומים', Object.keys(groups).length ? Object.values(groups).map(l => { const left = l.filter(t => !settled(t)); return row({ title: l[0].desc, sub: 'נותרו ' + left.length + ' מתוך ' + l[0].of + ' תשלומים · נותר ' + fmt(E.sum(left, t => t.amount)), end: money(E.sum(l, t => t.amount)) }); }).join('') : emptyMsg('אין')) +
      card('כל העסקאות', txs.length ? txs.map(txRow).join('') : emptyMsg('אין עסקאות')) +
      card('היסטוריית חיובים', done.length ? done.map(block).join('') : emptyMsg('אין עדיין')) +
      '<div class="actions">' + btn('‹ לכל הכרטיסים', 'go', 'cards') + '</div>';
  };

  V.forecast = () => {
    const s = st(), t = today(), u = App.ui;
    const f = E.forecast(s, t, { range: u.range, custom: u.custom, incomes: u.incomes, whatIf: u.whatIf });
    const ranges = [['week', 'שבוע'], ['month', 'חודש'], ['salary', 'עד המשכורת'], ['quarter', '3 חודשים'], ['custom', 'מותאם']];
    const kind = e => e.status === 'whatif' ? 'מה אם' : e.income ? 'הכנסה שטרם התקבלה' : e.estimated ? 'משוער' : e.status === 'pending' ? 'ממתין' : 'מתוכנן';
    const lvl = E.level(f.min, threshold());
    return head('תחזית וחיובים עתידיים', btn('מה אם?', 'whatIf') + btn('+ תנועה מתוכננת', 'addPlanned', undefined, 'primary')) +
      '<div class="seg">' + ranges.map(([k, l]) => btn(l, 'range', k, u.range === k ? 'on' : '')).join('') + '</div>' +
      (u.range === 'custom' ? '<label class="field"><span>עד תאריך</span><input type="date" data-custom value="' + esc(u.custom) + '"></label>' : '') +
      '<label class="check"><input type="checkbox" data-act="toggleIncomes"' + (u.incomes ? ' checked' : '') + '><span>כולל הכנסות צפויות</span></label>' +
      (lvl !== 'ok' ? '<div class="alert ' + lvl + '"><span>●</span><span><b>עו״ש:</b> ' + (lvl === 'danger' ? 'צפויה כניסה למינוס' : 'צפויה יתרה מתחת ל־' + fmt(threshold())) + ' (שפל: ' + fmt(f.min) + ')</span></div>' : '') +
      (u.whatIf.length ? '<div class="alert info"><span>●</span><span>התחזית כוללת תרחיש מדומה. ' + btn('ניקוי', 'clearWhatIf', undefined, 'small') + '</span></div>' : '') +
      card('עד ' + dateHe(f.end), kv([['יתרת פתיחה (עו״ש)', money(f.opening)], ['יתרה בסוף הטווח', money(f.closing)], ['נקודת שפל', money(f.min)]]) +
        (f.events.length ? f.events.map(e => row({ act: e.kind === 'tx' ? 'editTx' : e.kind === 'card' ? 'go' : e.kind === 'recurring' ? 'editRecurring' : e.kind === 'loan' ? 'go' : '', arg: e.kind === 'card' ? 'cards/' + e.id : e.kind === 'loan' ? 'loans' : e.id, title: e.label, sub: dateHe(e.date) + (e.date && e.date < t ? ' (באיחור)' : '') + ' ' + badge(kind(e), e.estimated ? 'warn' : ''), end: money(e.delta, e.delta > 0 ? 'pos' : '') + '<small>אחרי: ' + money(e.after) + '</small>' })).join('') : emptyMsg('אין חיובים או הכנסות צפויים בטווח'))) +
      '<p class="note">חיובים ללא תאריך ידוע נכללים בכל טווח. חובות שחייבים לך אינם נכללים עד שיתקבלו.</p>';
  };

  V.goals = () => {
    const s = st(), t = today();
    const free = E.unallocated(s);
    const active = s.goals.filter(x => !x.archived), arch = s.goals.filter(x => x.archived);
    const ops = { add: 'הוספה', sub: 'הפחתה', move: 'העברה' };
    const gname = id => (s.goals.find(x => x.id === id) || {}).name || '';
    return head('חסכונות ומטרות', btn('+ מטרה', 'editGoal', '', 'primary')) +
      card('', kv([['יתרת חיסכון', money(E.typeBalance(s, 'savings'))], ['מוקצה למטרות', money(E.allocated(s))], ['לא מוקצה', money(free)]]) + (free < 0 ? '<div class="alert danger"><span>●</span><span>ההקצאות גדולות מהכסף שבחיסכון.</span></div>' : '')) +
      (active.length ? active.map(x => {
        const i = E.goalInfo(s, x, t);
        const hist = s.goalOps.filter(o => o.goalId === x.id || o.toGoalId === x.id).slice().reverse();
        return card(esc(x.name), '<div class="big">' + money(i.current) + (i.target !== null ? ' <small>מתוך ' + fmt(i.target) + '</small>' : '') + '</div>' + bar(i.progress) + kv([
          ['חסר', i.missing === null ? 'לא הוגדר יעד' : fmt(i.missing)], ['תאריך יעד', x.targetDate ? dateHe(x.targetDate) : 'לא הוגדר'], ['הפקדה חודשית מומלצת', i.monthly === null ? '—' : fmt(i.monthly) + ' × ' + i.months]]) +
          '<div class="actions">' + btn('הוספה', 'goalOp', x.id + '|add', 'primary') + btn('הפחתה', 'goalOp', x.id + '|sub') + btn('העברה', 'goalOp', x.id + '|move') + btn('משיכה', 'goalOp', x.id + '|withdraw') + btn('קביעה', 'goalOp', x.id + '|set') + btn('עריכה / יעד', 'editGoal', x.id) + btn('ארכוב', 'archiveGoal', x.id) + '</div>' +
          '<details><summary>היסטוריה (' + hist.length + ')</summary>' + hist.map(o => row({ title: ops[o.type] + (o.type === 'move' ? (o.goalId === x.id ? ' אל ' + gname(o.toGoalId) : ' מ־' + gname(o.goalId)) : ''), sub: dateHe(o.date) + (o.note ? ' · ' + esc(o.note) : ''), end: money(o.type === 'sub' || (o.type === 'move' && o.goalId === x.id) ? -o.amount : o.amount) })).join('') + '</details>');
      }).join('') : card('', emptyMsg('עדיין אין מטרות'))) +
      (arch.length ? card('בארכיון', arch.map(x => row({ title: x.name, end: btn('שחזור', 'archiveGoal', x.id, 'small') })).join('')) : '');
  };

  V.invest = () => {
    const s = st(), names = { deposit: 'הפקדה', withdraw: 'משיכת הון', profit: 'משיכת רווחים', value: 'עדכון שווי' };
    return head('השקעות', btn('+ תיק', 'editPortfolio', '', 'primary')) + (s.portfolios.length ? s.portfolios.map(p => {
      const i = E.portfolioInfo(p), rep = p.reported !== undefined && p.reported !== null;
      return card(esc(p.name), (rep ? '<div class="alert warn"><span>●</span><span>דווח סכום ' + fmt(p.reported) + ' — לא ידוע אם זה סך הפקדות או שווי. ' + btn('אימות', 'classifyReported', p.id, 'small') + (p.ops.length ? ' הסכום לא נכלל בחישובי התיק עד לאימות.' : '') + '</span></div>' : '') +
        kv([['הושקע נטו', fmt(i.invested)], ['שווי נוכחי', i.value === null ? 'לא ידוע' : fmt(i.value) + ' <small>(' + (i.stale ? 'משוער: עדכון מ־' + dateHe(i.valueDate) + ' בתוספת תנועות מאז' : dateHe(i.valueDate)) + ')</small>'],
          ['רווח / הפסד' + (i.stale ? ' (משוער)' : ''), i.gain === null ? 'יוצג כשיוזנו הפקדות וגם שווי' : money(i.gain, i.gain > 0 ? 'pos' : '')], i.profits ? ['מזה רווחים שנמשכו', fmt(i.profits)] : null]) +
        '<div class="actions">' + btn('הפקדה', 'portfolioOp', p.id + '|deposit', 'primary') + btn('משיכת הון', 'portfolioOp', p.id + '|withdraw') + btn('משיכת רווח', 'portfolioOp', p.id + '|profit') + btn('עדכון שווי', 'portfolioOp', p.id + '|value') + btn('שם', 'editPortfolio', p.id) + '</div>' +
        '<details><summary>היסטוריה (' + p.ops.length + ')</summary>' + p.ops.slice().reverse().map(o => row({ title: names[o.type], sub: dateHe(o.date) + (o.note ? ' · ' + esc(o.note) : ''), end: money(o.amount) + btn('×', 'delPortfolioOp', p.id + '|' + o.id, 'small') })).join('') + '</details>');
    }).join('') : card('', emptyMsg('אין תיקי השקעות'))) + '<p class="note">MAZAN לא מושך שערים ולא מחשב תשואות משוערות.</p>';
  };

  V.loans = () => {
    const s = st();
    return head('הלוואות', btn('+ הלוואה', 'editLoan', '', 'primary')) + (s.loans.length ? s.loans.map(l => {
      const i = E.loanInfo(s, l), goal = s.goals.find(x => x.id === l.safetyGoalId);
      const upcoming = E.forecast(s, today(), { range: 'quarter' }).events.filter(e => (e.kind === 'loan' && e.id === l.id) || (e.kind === 'tx' && (s.tx.find(t => t.id === e.id) || {}).loanId === l.id));
      return card(esc(l.name) + ' ' + (l.closed ? badge('נסגרה') : badge(i.verified ? 'יתרה מאומתת' : 'יתרה משוערת', i.verified ? 'ok' : 'warn')), '<div class="big">' + money(i.balance) + '</div>' + (l.principal ? bar(i.balance === null ? null : 1 - i.balance / l.principal) : '') +
        kv([['סכום מקורי', fmt(l.principal === undefined ? null : l.principal)], ['ריבית', l.rate === null || l.rate === undefined ? 'לא ידוע' : l.rate + '%'], ['תשלום חודשי', fmt(l.payment === undefined ? null : l.payment)], ['יום חיוב', l.chargeDay || 'לא ידוע'], ['תשלומים שנותרו', i.remaining === null ? 'לא ידוע' : i.remaining], ['תשלומים שבוצעו באפליקציה', i.payments.length], goal ? ['רשת ביטחון (חיסכון, לא תשלום)', fmt(E.goalBalance(s, goal.id))] : null]) +
        '<div class="actions">' + btn('רישום תשלום', 'payLoan', l.id, 'primary') + btn('עריכה', 'editLoan', l.id) + '</div>' +
        '<details><summary>תשלומים צפויים (3 חודשים)</summary>' + (upcoming.length ? upcoming.map(e => row({ title: e.label, sub: dateHe(e.date), end: money(e.delta) })).join('') : emptyMsg('הגדר יום חיוב כדי לראות')) + '</details>' +
        '<details><summary>תשלומים שבוצעו</summary>' + i.payments.map(txRow).join('') + '</details>');
    }).join('') : card('', emptyMsg('אין הלוואות')));
  };

  V.debts = () => {
    const s = st();
    const sym = c => !c || c === 'ILS' ? '₪' : c;
    const list = dir => {
      const all = s.debts.filter(d => d.dir === dir);
      return all.length ? all.map(d => {
        const i = E.debtInfo(s, d);
        return '<div class="charge"><div class="row"><span class="grow"><b>' + esc(d.person) + '</b><small>' + esc(d.desc || '') + ' · ' + dateHe(d.date) + ' · סכום מקורי ' + fmt(d.amount, sym(d.currency)) + (i.open <= 0 ? ' ' + badge('נסגר', 'ok') : '') + '</small></span><span class="end">' + fmt(i.open, sym(d.currency)) + '</span></div>' + bar(d.amount ? i.paid / d.amount : null) +
          '<div class="actions">' + (i.open > 0 ? btn(dir === 'owed_to_me' ? 'התקבל תשלום' : 'שילמתי', 'payDebt', d.id, 'small primary') : '') + btn('עריכה', 'editDebt', d.id, 'small') + '</div>' +
          (i.payments.length ? '<details><summary>היסטוריה (' + i.payments.length + ')</summary>' + i.payments.map(txRow).join('') + '</details>' : '') + '</div>';
      }).join('') : emptyMsg('אין');
    };
    return head('חובות והחזרים', btn('+ חוב', 'editDebt', '', 'primary')) + card('כסף שחייבים לי · ' + fmt(E.debtsOpen(s, 'owed_to_me')), list('owed_to_me')) + card('כסף שאני חייב · ' + fmt(E.debtsOpen(s, 'i_owe')), list('i_owe'));
  };

  V.salary = () => {
    const s = st(), month = App.planMonth(), p = App.plan();
    const actual = p.received ? p.actual : p.expected === undefined ? null : p.expected;
    const plan = Object.assign({}, p, { actual });
    const sm = E.salarySummary(plan), sg = E.suggestions(s, plan, today());
    return head('תכנון משכורת', btn('+ סעיף', 'editLine', '') + btn('התקבלה משכורת', 'receiveSalary', undefined, 'primary')) +
      '<div class="seg">' + btn('‹ קודם', 'planMonth', '-1') + '<b>' + monthHe(month) + '</b>' + btn('הבא ›', 'planMonth', '1') + '</div>' +
      card('', kv([['מינימום נדרש לתוכנית', money(sm.required)], ['מזה התחייבויות וחיוניות', money(sm.mandatory)], ['יעד משכורת', sm.target === null ? 'לא הוגדר' : money(sm.target)], [p.received ? 'משכורת בפועל' : 'משכורת לבדיקה', sm.actual === null ? 'טרם התקבלה' : money(sm.actual)],
        ['פער מול התוכנית', sm.gap === null ? '—' : sm.gap < 0 ? '<span class="danger">חסרים ' + fmt(-sm.gap) + '</span>' : 'נשארים ' + fmt(sm.gap)], sm.target !== null && sm.actual !== null ? ['מול היעד', fmt(sm.actual - sm.target)] : null]) + '<div class="actions">' + btn('יעד / בדיקת סכום', 'planAmounts') + '</div>') +
      (sg.short && !p.received ? card('הצעות לאיזון (חסרים ' + fmt(sg.short) + ')', '<p class="note">שום דבר לא משתנה בלי אישור שלך.</p>' + sg.list.map(x => '<div class="charge"><div class="row"><span class="grow"><b>' + esc(x.name) + ': להפחית ' + fmt(x.cut) + '</b><small>' + App.GROUP[x.group] + (x.covers ? ' · מכסה את כל הפער' : ' · מכסה חלק מהפער') + (x.impact ? '<br>' + esc(x.impact.goal) + ': ' + fmt(x.impact.after) + ' במקום ' + fmt(x.impact.planned) + (x.impact.target !== null ? ' (יעד ' + fmt(x.impact.target) + ')' : '') : '') + (x.warning ? '<br><span class="danger">⚠️ ' + x.warning + '</span>' : '') + '</small></span></div><div class="actions">' + btn('החלה', 'applySuggestion', x.lineId, 'small') + '</div></div>').join('')) : '') +
      E.GROUPS.map(k => { const lines = p.lines.filter(l => l.group === k); return card(App.GROUP[k] + ' · ' + fmt(sm.by[k]), lines.length ? lines.map(l => row({ act: 'editLine', arg: l.id, title: l.name, sub: l.original !== undefined && l.original !== l.amount ? 'במקור ' + fmt(l.original) : '', end: money(l.amount) })).join('') : emptyMsg('אין סעיפים')); }).join('');
  };

  V.trips = () => {
    const s = st();
    const item = x => { const i = E.tripInfo(s, x); return '<button type="button" class="card" data-act="go" data-arg="trips/' + x.id + '"><header><h2>' + esc(x.name) + '</h2>' + (x.closed ? badge('נסגר') : '') + '</header>' + kv([['יעד', esc(x.dest || '—')], ['שולם', fmt(i.paid)], ['צפוי', fmt(i.expected)], ['יתרת תקציב', i.budget === null ? 'לא הוגדר תקציב' : money(i.left)]]) + bar(i.budget > 0 ? (i.paid + i.expected) / i.budget : null, i.left < 0 ? 'danger' : '') + '</button>'; };
    const open = s.trips.filter(x => !x.closed), closed = s.trips.filter(x => x.closed);
    return head('טיולים', btn('+ טיול', 'editTrip', '', 'primary')) + (open.length ? open.map(item).join('') : card('', emptyMsg('אין טיולים פתוחים'))) + (closed.length ? '<h3>היסטוריה</h3>' + closed.map(item).join('') : '');
  };
  V.tripDetail = id => {
    const s = st(), x = s.trips.find(y => y.id === id);
    if (!x) return V.trips();
    const i = E.tripInfo(s, x), cats = {};
    i.rows.forEach(t => cats[t.categoryId || ''] = (cats[t.categoryId || ''] || 0) + E.signed(t));
    return head(esc(x.name), btn('+ הוצאה', 'tripExpense', id, 'primary') + btn('עריכה', 'editTrip', id) + btn(x.closed ? 'פתיחה מחדש' : 'סגירת טיול', 'closeTrip', id)) +
      card('', kv([['יעד', esc(x.dest || '—')], ['תאריכים', x.from ? dateHe(x.from) + ' – ' + dateHe(x.to) : 'לא הוגדרו'], ['תקציב כולל', fmt(i.budget)], ['שולם', fmt(i.paid)], ['צפוי', fmt(i.expected)], ['יתרת תקציב', i.left === null ? '—' : money(i.left)], ['מטבע', x.currency ? esc(x.currency) + (x.rate ? ' · שער ' + x.rate : '') : '₪'], x.rate && i.left !== null ? ['יתרה ב־' + esc(x.currency), fmt(Math.round(i.left / x.rate), esc(x.currency))] : null, ['חיסכון ייעודי', i.saved === null ? 'לא מקושר' : fmt(i.saved)]]) + (i.savingProgress !== null ? '<small>התקדמות חיסכון</small>' + bar(i.savingProgress) : '')) +
      card('לפי קטגוריות', Object.keys(cats).length ? Object.entries(cats).map(([c, v]) => row({ title: catName(c), end: money(v) })).join('') : emptyMsg('אין הוצאות')) +
      card('הוצאות', i.rows.length ? i.rows.sort(byDate).map(t => txRow(t) + (t.origCurrency && t.origCurrency !== 'ILS' ? '<p class="note">הוזן: ' + fmt(t.origAmount, esc(t.origCurrency)) + '</p>' : '')).join('') : emptyMsg('אין הוצאות')) + '<div class="actions">' + btn('‹ לכל הטיולים', 'go', 'trips') + '</div>';
  };

  function chart(labels, series) {
    const max = Math.max(1, ...series.flatMap(x => x.values.map(Math.abs)));
    return '<div class="chart" role="img" aria-label="' + esc(series.map(x => x.name).join(' מול ')) + '">' + labels.map((l, i) => '<div class="col"><div class="bars">' + series.map(x => '<i class="' + x.cls + (x.values[i] < 0 ? ' neg' : '') + '" style="height:' + Math.round(Math.abs(x.values[i]) / max * 100) + '%" title="' + esc(x.name + ' ' + fmt(x.values[i])) + '"></i>').join('') + '</div><small>' + l + '</small></div>').join('') + '</div><div class="legend">' + series.map(x => '<span><i class="' + x.cls + '"></i>' + x.name + '</span>').join('') + '</div>';
  }
  V.reports = () => {
    const s = st(), t = today(), f = App.ui.rep, r = E.report(s, f), nw = E.netWorth(s);
    const months = Object.keys(r.months).sort().slice(-12);
    const cycles = E.cycleKeys(s, t).slice(0, 6).reverse().map(k => E.living(s, t, k));
    const snaps = Object.entries(s.netHistory || {}).sort().slice(-12);
    const catRows = Object.entries(r.cats).sort((a, b) => b[1] - a[1]);
    return head('דוחות', btn('ייצוא CSV', 'csvReport', undefined, 'primary')) +
      card('', '<div class="filters" data-rep><label>מתאריך <input type="date" data-rf="from" value="' + esc(f.from) + '"></label><label>עד <input type="date" data-rf="to" value="' + esc(f.to) + '"></label><select data-rf="accountId" aria-label="חשבון">' + U.options([['', 'כל החשבונות']].concat(s.accounts.map(a => [a.id, a.name])), f.accountId) + '</select><select data-rf="categoryId" aria-label="קטגוריה">' + U.options([['', 'כל הקטגוריות']].concat(s.categories.map(c => [c.id, c.name])), f.categoryId) + '</select></div><p class="note">תנועות שכבר נכללו ביתרת הפתיחה מופיעות כאן כהיסטוריה. העברות והחזרי חובות אינם הכנסה או הוצאה.</p>') +
      card('הכנסות מול הוצאות', kv([['הכנסות', money(r.income)], ['הוצאות', money(r.expense)], ['נטו', money(r.income - r.expense)]])) +
      card('מגמות חודשיות', months.length ? chart(months.map(m => m.slice(5) + '/' + m.slice(2, 4)), [{ name: 'הכנסות', cls: 'c1', values: months.map(m => r.months[m].income) }, { name: 'הוצאות', cls: 'c2', values: months.map(m => r.months[m].expense) }]) : emptyMsg('אין נתונים בתקופה')) +
      card('הוצאות לפי קטגוריות', catRows.length ? catRows.map(([id, v]) => row({ title: catName(id), end: money(v) + (r.expense > 0 ? '<small>' + Math.round(v / r.expense * 100) + '%</small>' : '') }) + bar(r.expense > 0 ? v / r.expense : 0)).join('') : emptyMsg('אין הוצאות')) +
      card('תקציב מול ביצוע', chart(cycles.map(c => c.start.slice(8) + '/' + c.start.slice(5, 7)), [{ name: 'תקציב', cls: 'c1', values: cycles.map(c => c.amount || 0) }, { name: 'ביצוע', cls: 'c2', values: cycles.map(c => c.spent) }])) +
      card('התקדמות חסכונות', s.goals.filter(x => !x.archived).map(x => { const i = E.goalInfo(s, x, t); return row({ title: x.name, sub: i.target === null ? 'ללא יעד' : Math.round(i.progress * 100) + '% מ־' + fmt(i.target), end: money(i.current) }) + bar(i.progress); }).join('') || emptyMsg('אין מטרות')) +
      card('הלוואות', s.loans.map(l => { const i = E.loanInfo(s, l); return row({ title: l.name, sub: i.verified ? 'מאומת' : 'משוער', end: money(i.balance) }); }).join('') || emptyMsg('אין')) +
      card('השקעות', s.portfolios.map(p => { const i = E.portfolioInfo(p); return row({ title: p.name, sub: 'הושקע: ' + fmt(i.invested) + ' · שווי: ' + fmt(i.value), end: i.gain === null ? '—' : money(i.gain) }); }).join('') || emptyMsg('אין')) +
      card('הון אישי ' + (nw.partial ? badge('חלקי / משוער', 'warn') : ''), '<div class="big">' + money(nw.total) + '</div>' + kv([['נזיל', fmt(nw.liquid)], ['השקעות', fmt(nw.investments)], ['חיובי אשראי פתוחים', fmt(-nw.cards)], ['הלוואות', fmt(-nw.loans)]]) + (snaps.length > 1 ? chart(snaps.map(([m]) => m.slice(5) + '/' + m.slice(2, 4)), [{ name: 'הון', cls: 'c1', values: snaps.map(x => x[1]) }]) : '<p class="note">שינוי בהון יוצג לאחר שיצטברו נתונים משני חודשים.</p>'));
  };

  V.settings = () => {
    const s = st(), snaps = App.store.snapshots();
    return head('הגדרות וגיבויים', btn('עריכת הגדרות', 'settings', undefined, 'primary')) +
      card('גיבוי ושחזור', '<p class="note">הנתונים נשמרים רק במכשיר ובדפדפן הזה. גבה באופן קבוע.</p><p>גיבוי אחרון: ' + esc(App.lastBackup() || 'עדיין לא בוצע') + '</p><div class="actions">' + btn('ייצוא JSON', 'exportJson', undefined, 'primary') + btn('ייבוא / טעינת נתוני פתיחה', 'importJson') + btn('ייצוא CSV', 'csvTx') + '</div><input type="file" id="import-file" accept=".json,application/json" hidden>') +
      card('נקודות שחזור אוטומטיות', snaps.length ? snaps.map(x => row({ title: x.reason, sub: esc(new Date(x.at).toLocaleString('he-IL')), end: btn('שחזור', 'restoreSnap', x.key, 'small') })).join('') : emptyMsg('נוצרות לפני ייבוא או איפוס')) +
      card('קטגוריות', s.categories.map(c => row({ act: 'editCategory', arg: c.id, title: c.name, sub: c.kind === 'income' ? 'הכנסה' : 'הוצאה', end: '‹' })).join(''), btn('+', 'editCategory', '', 'small')) +
      card('אמצעי תשלום', s.methods.map(m => row({ act: 'editMethod', arg: m.id, title: m.name, end: '‹' })).join(''), btn('+', 'editMethod', '', 'small')) +
      card('פעולות ושמירה', (App.store.canUndo() ? btn('ביטול הפעולה האחרונה', 'undo') : '') + '<details><summary>היסטוריית שינויים</summary>' + s.history.slice(-50).reverse().map(h => row({ title: h.label, sub: esc(new Date(h.at).toLocaleString('he-IL')) })).join('') + '</details>') +
      card('אודות', '<p>MAZAN ' + App.VERSION + ' · מבנה נתונים ' + g.Store.SCHEMA + '</p><p class="note">אחסון מקומי אינו הגנה מפני העתקה או שיתוף של האפליקציה, ואינו מוצפן.</p><div class="actions">' + btn('איפוס כל הנתונים', 'reset', undefined, 'danger') + '</div>');
  };
})(this);
