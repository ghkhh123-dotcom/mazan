/* MAZAN engine: pure financial calculations, no DOM, no storage. */
(function (g) {
  'use strict';
  const sum = (arr, f) => arr.reduce((t, x) => t + (f ? f(x) : x), 0);
  const pad = n => String(n).padStart(2, '0');
  /* ---------- dates (ISO strings, UTC arithmetic) ---------- */
  const D = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const iso = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const t = y * 12 + m - 1 + n; return Math.floor(t / 12) + '-' + pad(t % 12 + 1); };
  const dayIn = (ym, day) => { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad(Math.min(day, dim(y, m))); };
  const addMonths = (s, n, day) => dayIn(ymAdd(s.slice(0, 7), n), day || Number(s.slice(8)));
  const diffDays = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  function cycle(date, startDay) {
    let ym = date.slice(0, 7);
    if (date < dayIn(ym, startDay)) ym = ymAdd(ym, -1);
    const start = dayIn(ym, startDay), next = dayIn(ymAdd(ym, 1), startDay);
    return { start, end: addDays(next, -1), next };
  }

  /* ---------- accounts ---------- */
  const acc = (s, id) => s.accounts.find(a => a.id === id);
  const isAsset = a => a && a.type !== 'card';
  const doneDate = t => t.doneDate || t.date;
  /* effect of one transaction on an asset account, ignoring status */
  function effect(s, t, accId) {
    if (!isAsset(acc(s, accId))) return 0;
    if (t.type === 'expense') return t.accountId === accId ? -t.amount : 0;
    if (t.type === 'income' || t.type === 'adjust') return t.accountId === accId ? t.amount : 0;
    if (t.type === 'transfer') return (t.toAccountId === accId ? t.amount : 0) - (t.accountId === accId ? t.amount : 0);
    return 0;
  }
  const counts = t => t.status === 'done' && !t.included;
  function balance(s, accId) {
    const a = acc(s, accId);
    if (!isAsset(a)) return 0;
    let b = a.opening || 0;
    for (const t of s.tx) if (counts(t)) b += effect(s, t, accId);
    for (const st of s.statements) if (st.status === 'done' && !st.included && payAccount(s, st) === accId) b -= statementTotal(s, st);
    return b;
  }
  const ofType = (s, type) => s.accounts.filter(a => a.type === type && !a.archived);
  const typeBalance = (s, type) => sum(s.accounts.filter(a => a.type === type), a => balance(s, a.id));

  /* ---------- cards ---------- */
  const signed = t => t.type === 'income' ? -t.amount : t.amount;
  const cardTx = (s, cardId) => s.tx.filter(t => t.accountId === cardId && t.status !== 'cancelled' && (t.type === 'expense' || t.type === 'income'));
  function payAccount(s, st) {
    if (st.accountId) return st.accountId;
    const c = acc(s, st.cardId);
    if (c && c.payFrom) return c.payFrom;
    const ch = ofType(s, 'checking')[0];
    return ch ? ch.id : '';
  }
  /* A recorded monthly charge already contains its purchases. Only rows flagged stmtEffect='add' change it. */
  function statementTotal(s, st) {
    return st.amount + sum(cardTx(s, st.cardId).filter(t => t.bill === st.month && t.stmtEffect === 'add'), signed);
  }
  function cardMonth(s, cardId, month) {
    const card = acc(s, cardId);
    const txs = cardTx(s, cardId).filter(t => t.bill === month);
    const st = s.statements.find(x => x.cardId === cardId && x.month === month);
    const date = (st && st.date) || (card && card.chargeDay ? dayIn(month, card.chargeDay) : '');
    if (st) return { cardId, month, date, st, txs, amount: statementTotal(s, st), status: st.status, verified: !!st.verified };
    return { cardId, month, date, st: null, txs, amount: sum(txs.filter(t => !t.included), signed), status: 'pending', verified: false };
  }
  function cardMonths(s, cardId) {
    const set = new Set();
    s.statements.filter(x => x.cardId === cardId).forEach(x => set.add(x.month));
    cardTx(s, cardId).forEach(t => t.bill && set.add(t.bill));
    return [...set].sort().map(m => cardMonth(s, cardId, m));
  }
  function nextCharge(s, cardId) {
    return cardMonths(s, cardId).find(m => m.status !== 'done' && (m.st || m.amount !== 0)) || null;
  }
  function billMonth(s, cardId, date) {
    const card = acc(s, cardId);
    const day = card && card.chargeDay;
    let m = date.slice(0, 7);
    if (!day || date >= dayIn(m, day)) m = ymAdd(m, 1);
    while (s.statements.some(x => x.cardId === cardId && x.month === m && x.status === 'done')) m = ymAdd(m, 1);
    return m;
  }
  function splitInstallments(total, n) {
    const base = Math.trunc(total / n), rest = total - base * n;
    return Array.from({ length: n }, (_, i) => base + (i === 0 ? rest : 0));
  }

  /* ---------- savings goals ---------- */
  function goalBalance(s, goalId) {
    let b = 0;
    for (const o of s.goalOps) {
      if (o.type === 'add' && o.goalId === goalId) b += o.amount;
      if (o.type === 'sub' && o.goalId === goalId) b -= o.amount;
      if (o.type === 'move') { if (o.goalId === goalId) b -= o.amount; if (o.toGoalId === goalId) b += o.amount; }
    }
    return b;
  }
  const allocated = s => sum(s.goals, x => goalBalance(s, x.id));
  const unallocated = s => typeBalance(s, 'savings') - allocated(s);
  function goalInfo(s, goal, today) {
    const current = goalBalance(s, goal.id);
    const target = goal.target === null || goal.target === undefined ? null : goal.target;
    const missing = target === null ? null : Math.max(0, target - current);
    const progress = target > 0 ? Math.max(0, Math.min(1, current / target)) : null;
    let monthly = null, months = null;
    if (missing !== null && goal.targetDate && goal.targetDate >= today) {
      const [y1, m1] = today.split('-').map(Number), [y2, m2] = goal.targetDate.split('-').map(Number);
      months = Math.max(1, (y2 - y1) * 12 + (m2 - m1));
      monthly = Math.ceil(missing / months);
    }
    return { current, target, missing, progress, monthly, months };
  }

  /* ---------- living budget ---------- */
  function cycleSpent(s, start) {
    const day = s.settings.cycleDay;
    return sum(s.tx.filter(t => t.living && counts(t) && (t.type === 'expense' || t.type === 'income') && cycle(doneDate(t), day).start === start), signed);
  }
  function living(s, today, at) {
    const c = cycle(at || today, s.settings.cycleDay);
    const rec = s.budgets[c.start] || {};
    const amount = rec.amount !== undefined && rec.amount !== null ? rec.amount : (rec.base !== undefined && rec.base !== null ? null : s.settings.defaultBudget);
    const spent = cycleSpent(s, c.start);
    const remaining = rec.base !== undefined && rec.base !== null ? rec.base - spent : (amount === null ? null : amount - spent);
    const daysLeft = Math.max(0, diffDays(today > c.start ? today : c.start, c.next));
    return {
      start: c.start, end: c.end, next: c.next, amount, spent, remaining, daysLeft,
      used: amount > 0 && remaining !== null ? (amount - remaining) / amount : null,
      daily: remaining === null ? null : (remaining > 0 && daysLeft > 0 ? Math.floor(remaining / daysLeft) : 0),
      over: remaining !== null && remaining < 0 ? -remaining : 0
    };
  }
  function cycleKeys(s, today) {
    const day = s.settings.cycleDay, set = new Set([cycle(today, day).start]);
    Object.keys(s.budgets).forEach(k => set.add(cycle(k, day).start));
    s.tx.filter(t => t.living && counts(t)).forEach(t => set.add(cycle(doneDate(t), day).start));
    return [...set].sort().reverse();
  }

  /* ---------- recurring ---------- */
  function nextDate(r, date) {
    if (r.freq === 'weekly') return addDays(date, 7);
    if (r.freq === 'yearly') return addMonths(date, 12, r.day);
    return addMonths(date, 1, r.day);
  }
  /* creates *planned* rows only; deterministic ids prevent duplicates */
  function materialize(s, today) {
    const limit = addDays(today, 45);
    let added = 0;
    for (const r of s.recurring) {
      if (r.paused) continue;
      let guard = 0;
      while (r.next && r.next <= limit && (!r.end || r.next <= r.end) && guard++ < 120) {
        const id = 'r-' + r.id + '-' + r.next;
        if (!s.tx.some(t => t.id === id) && !(r.skipped || []).includes(r.next)) {
          const t = Object.assign({}, r.template, { id, date: r.next, doneDate: '', status: 'planned', recurringId: r.id, included: false });
          if (acc(s, t.accountId) && acc(s, t.accountId).type === 'card') { t.bill = billMonth(s, t.accountId, t.date); t.stmtEffect = s.statements.some(x => x.cardId === t.accountId && x.month === t.bill && x.status !== 'done') ? 'add' : ''; }
          s.tx.push(t); added++;
        }
        r.next = nextDate(r, r.next);
      }
    }
    return added;
  }

  /* ---------- forecast ---------- */
  function rangeEnd(s, today, range, custom) {
    if (range === 'week') return addDays(today, 7);
    if (range === 'salary') return cycle(today, s.settings.cycleDay).next;
    if (range === 'quarter') return addMonths(today, 3);
    if (range === 'custom' && custom) return custom;
    return addMonths(today, 1);
  }
  function events(s, today, end) {
    const out = [];
    const checking = s.accounts.filter(a => a.type === 'checking').map(a => a.id);
    const onChecking = t => sum(checking, id => effect(s, t, id));
    for (const t of s.tx) {
      if (t.included || (t.status !== 'planned' && t.status !== 'pending')) continue;
      const delta = onChecking(t);
      if (delta && (!t.date || t.date <= end)) out.push({ date: t.date, delta, label: t.desc, status: t.status, estimated: !!t.estimated, income: t.type === 'income', kind: 'tx', id: t.id });
    }
    for (const c of s.accounts.filter(a => a.type === 'card')) {
      for (const m of cardMonths(s, c.id)) {
        if (m.status === 'done' || !m.amount) continue;
        let date = m.date;
        if (!date && m.month > ymAdd(today.slice(0, 7), 1)) date = m.month + '-01';
        if (date && date > end) continue;
        if (!checking.includes(payAccount(s, m.st || { cardId: c.id }))) continue;
        out.push({ date, delta: -m.amount, label: 'חיוב ' + c.name, status: 'pending', estimated: !m.verified, income: false, kind: 'card', id: c.id });
      }
    }
    for (const r of s.recurring) {
      if (r.paused) continue;
      let date = r.next, guard = 0;
      const a = acc(s, r.template.accountId);
      while (date && date <= end && (!r.end || date <= r.end) && guard++ < 400) {
        const t = r.template;
        const delta = a && a.type === 'card' ? (checking.length ? -signed(t) : 0) : onChecking(t);
        if (delta) out.push({ date, delta, label: t.desc, status: 'planned', estimated: true, income: delta > 0, kind: 'recurring', id: r.id });
        date = nextDate(r, date);
      }
    }
    for (const l of s.loans) {
      if (!l.chargeDay || !l.payment || l.closed) continue;
      let ym = today.slice(0, 7), left = l.remaining === null || l.remaining === undefined ? 999 : l.remaining;
      while (ym <= end.slice(0, 7) && left > 0) {
        const date = dayIn(ym, l.chargeDay);
        const has = s.tx.some(t => t.loanId === l.id && t.status !== 'cancelled' && (t.date || '').slice(0, 7) === ym);
        if (date >= today && date <= end && !has) { out.push({ date, delta: -l.payment, label: 'תשלום ' + l.name, status: 'planned', estimated: true, income: false, kind: 'loan', id: l.id }); left--; }
        ym = ymAdd(ym, 1);
      }
    }
    return out;
  }
  function forecast(s, today, opts) {
    opts = opts || {};
    const end = rangeEnd(s, today, opts.range, opts.custom);
    const opening = typeBalance(s, 'checking');
    let list = events(s, today, end);
    if (opts.incomes === false) list = list.filter(e => !e.income);
    (opts.whatIf || []).forEach(w => { if (!w.date || w.date <= end) list.push({ date: w.date, delta: w.amount, label: w.label, status: 'whatif', estimated: true, income: w.amount > 0, kind: 'whatif' }); });
    const key = e => !e.date || e.date < today ? today : e.date;
    list.sort((a, b) => key(a).localeCompare(key(b)) || a.delta - b.delta);
    let bal = opening, min = opening;
    list.forEach(e => { bal += e.delta; e.after = bal; min = Math.min(min, bal); });
    return { end, opening, events: list, closing: bal, min };
  }
  const afterCharges = (s, today) => forecast(s, today, { range: 'month', incomes: false }).closing;

  function level(value, threshold) {
    if (value === null || value === undefined) return 'unknown';
    if (value < 0) return 'danger';
    return value < threshold ? 'warn' : 'ok';
  }

  /* ---------- debts, loans, investments, trips ---------- */
  function debtInfo(s, d) {
    const pays = s.tx.filter(t => t.debtId === d.id && t.status === 'done');
    const paid = sum(pays, t => t.debtAmount !== undefined ? t.debtAmount : t.amount) + (d.paidBefore || 0);
    return { paid, open: d.amount - paid, payments: pays };
  }
  const debtsOpen = (s, dir) => sum(s.debts.filter(d => d.dir === dir && (d.currency || 'ILS') === 'ILS'), d => debtInfo(s, d).open);
  function loanInfo(s, l) {
    const pays = s.tx.filter(t => t.loanId === l.id && counts(t));
    const after = pays.filter(t => !l.balanceDate || doneDate(t) > l.balanceDate || t.createdAt > (l.balanceSetAt || ''));
    const paidSum = sum(after, t => t.amount);
    const balance = l.balance === null || l.balance === undefined ? null : l.balance - paidSum;
    return { balance, verified: !!l.verified && after.length === 0, payments: pays, remaining: l.remaining === null || l.remaining === undefined ? null : Math.max(0, l.remaining - after.length) };
  }
  function portfolioInfo(p) {
    const of = t => p.ops.filter(o => o.type === t);
    const deposits = sum(of('deposit'), o => o.amount), withdrawals = sum(of('withdraw'), o => o.amount), profits = sum(of('profit'), o => o.amount);
    const values = of('value').slice().sort((a, b) => a.date.localeCompare(b.date));
    const hasDeposits = of('deposit').length > 0 || of('withdraw').length > 0;
    const invested = hasDeposits ? deposits - withdrawals : null;
    let value = null, valueDate = '';
    if (values.length) {
      const last = values[values.length - 1];
      const idx = p.ops.indexOf(last);
      value = last.amount; valueDate = last.date;
      let moved = false;
      p.ops.forEach((o, i) => {
        if (o.type === 'value') return;
        if (o.date > last.date || (o.date === last.date && i > idx)) { moved = true; value += o.type === 'deposit' ? o.amount : -o.amount; }
      });
      if (moved) return { invested, deposits, withdrawals, profits, value, valueDate, stale: true, gain: invested === null ? null : value + profits - invested };
    }
    const gain = value === null || invested === null ? null : value + profits - invested;
    return { invested, deposits, withdrawals, profits, value, valueDate, stale: false, gain };
  }
  function investTotal(s) {
    let total = 0, unknown = 0;
    for (const p of s.portfolios) {
      const i = portfolioInfo(p);
      const v = i.value !== null ? i.value : (i.invested !== null ? i.invested : (p.reported !== undefined && p.reported !== null ? p.reported : null));
      if (v === null) { unknown++; continue; }
      total += v; if (i.value === null) unknown++;
    }
    return { total, unknown };
  }
  function tripInfo(s, trip) {
    const rows = s.tx.filter(t => t.tripId === trip.id && t.status !== 'cancelled' && (t.type === 'expense' || t.type === 'income') && !t.debtId);
    const paid = sum(rows.filter(t => t.status === 'done'), signed);
    const expected = sum(rows.filter(t => t.status !== 'done'), signed);
    const saved = trip.goalId ? goalBalance(s, trip.goalId) : null;
    const budget = trip.budget === null || trip.budget === undefined ? null : trip.budget;
    return { rows, paid, expected, saved, budget, left: budget === null ? null : budget - paid - expected, savingProgress: saved !== null && budget > 0 ? Math.max(0, Math.min(1, saved / budget)) : null };
  }
  function netWorth(s) {
    const inv = investTotal(s);
    const liquid = typeBalance(s, 'checking') + typeBalance(s, 'cash') + typeBalance(s, 'savings') + typeBalance(s, 'other');
    const cards = sum(s.accounts.filter(a => a.type === 'card'), c => sum(cardMonths(s, c.id).filter(m => m.status !== 'done'), m => m.amount));
    const infos = s.loans.filter(l => !l.closed).map(l => loanInfo(s, l));
    const loans = sum(infos, i => i.balance || 0);
    const total = liquid + inv.total + debtsOpen(s, 'owed_to_me') - debtsOpen(s, 'i_owe') - cards - loans;
    return { total, liquid, investments: inv.total, cards, loans, partial: inv.unknown > 0 || infos.some(i => i.balance === null || !i.verified) };
  }

  /* ---------- salary planning ---------- */
  const GROUPS = ['fixed', 'essential', 'savings', 'optional'];
  function salarySummary(plan) {
    const by = {};
    GROUPS.forEach(k => by[k] = sum(plan.lines.filter(l => l.group === k), l => l.amount));
    const required = sum(GROUPS, k => by[k]);
    const mandatory = by.fixed + by.essential;
    const actual = plan.actual === undefined ? null : plan.actual;
    const gap = actual === null ? null : actual - required;
    return { by, required, mandatory, target: plan.target === undefined ? null : plan.target, actual, gap };
  }
  /* suggestions only, never applied here. Order: optional, flexible savings, essential, fixed (warned). */
  function suggestions(s, plan, today) {
    const sm = salarySummary(plan);
    if (sm.gap === null || sm.gap >= 0) return { short: 0, list: [] };
    const short = -sm.gap, list = [];
    const order = ['optional', 'savings', 'essential', 'fixed'];
    for (const group of order) {
      for (const l of plan.lines.filter(x => x.group === group && x.amount > 0)) {
        const cut = Math.min(short, l.amount);
        let impact = '';
        const goal = l.goalId && s.goals.find(x => x.id === l.goalId);
        if (goal) {
          const i = goalInfo(s, goal, today);
          impact = { goal: goal.name, after: i.current + l.amount - cut, planned: i.current + l.amount, target: i.target };
        }
        list.push({ lineId: l.id, name: l.name, group, cut, newAmount: l.amount - cut, covers: cut >= short, warning: group === 'fixed' ? 'התחייבות חובה — הפחתה עלולה לגרום לאי־תשלום' : group === 'essential' ? 'הוצאה חיונית — ודא שאפשר להסתדר עם פחות' : '', impact });
      }
    }
    return { short, list };
  }

  /* ---------- reports ---------- */
  /* Spending is counted once: at purchase. A card charge only adds the part that was never itemized. */
  function spendRows(s) {
    const rows = [];
    for (const t of s.tx) {
      if (t.status !== 'done' || t.debtId) continue;
      if (t.type !== 'expense' && t.type !== 'income') continue;
      const card = acc(s, t.accountId) && acc(s, t.accountId).type === 'card';
      const kind = t.type === 'income' && card ? 'expense' : t.type;
      const sg = t.type === 'income' && card ? -1 : 1;
      const parts = t.splits && t.splits.length ? t.splits : [{ categoryId: t.categoryId, amount: t.amount }];
      parts.forEach(p => rows.push({ date: doneDate(t), kind, amount: sg * p.amount, categoryId: p.categoryId, accountId: t.accountId, desc: t.desc }));
    }
    for (const st of s.statements) {
      if (st.status !== 'done' || st.included) continue;
      const items = sum(cardTx(s, st.cardId).filter(t => t.bill === st.month), signed);
      const rest = statementTotal(s, st) - items;
      if (rest > 0) rows.push({ date: st.doneDate || st.date, kind: 'expense', amount: rest, categoryId: 'card-unitemized', accountId: st.cardId, desc: 'חיוב אשראי ללא פירוט' });
    }
    return rows;
  }
  function report(s, f) {
    const rows = spendRows(s).filter(r => r.date && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) && (!f.accountId || r.accountId === f.accountId) && (!f.categoryId || r.categoryId === f.categoryId));
    const months = {}, cats = {};
    let income = 0, expense = 0;
    rows.forEach(r => {
      const m = r.date.slice(0, 7);
      months[m] = months[m] || { income: 0, expense: 0 };
      months[m][r.kind] += r.amount;
      if (r.kind === 'income') income += r.amount;
      else { expense += r.amount; cats[r.categoryId || ''] = (cats[r.categoryId || ''] || 0) + r.amount; }
    });
    return { rows, income, expense, months, cats };
  }

  const E = { sum, addDays, addMonths, ymAdd, dayIn, diffDays, cycle, acc, balance, typeBalance, ofType, effect, signed, payAccount, statementTotal, cardTx, cardMonth, cardMonths, nextCharge, billMonth, splitInstallments, goalBalance, allocated, unallocated, goalInfo, living, cycleKeys, cycleSpent, nextDate, materialize, rangeEnd, forecast, afterCharges, level, debtInfo, debtsOpen, loanInfo, portfolioInfo, investTotal, tripInfo, netWorth, GROUPS, salarySummary, suggestions, spendRows, report };
  if (typeof module !== 'undefined') module.exports = E; else g.Engine = E;
})(this);
