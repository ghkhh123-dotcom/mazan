/* MAZAN bootstrap: routing, navigation, events, backup, service worker. */
(function (g) {
  'use strict';
  const E = g.Engine, S = g.Store, U = g.UI, App = g.App;
  const { $, esc, today, toast, confirmBox } = U;
  App.VERSION = '1.0.0';
  const P = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  const NAV = [
    ['כללי', [['home', 'בית', 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10']]],
    ['כסף יומיומי', [['accounts', 'חשבונות', 'M3 9h18M5 9v9m5-9v9m4-9v9m5-9v9M3 20h18M12 3l9 4H3z'], ['tx', 'תנועות והוצאות', 'M7 7h12l-3-3M17 17H5l3 3'], ['budget', 'תקציב מחיה', 'M12 3v9l7 5M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9'], ['cards', 'כרטיסי אשראי', 'M3 6h18v12H3zM3 10h18M7 15h4']]],
    ['תכנון', [['forecast', 'תחזית וחיובים עתידיים', 'M3 17l6-6 4 4 8-8M15 7h6v6'], ['salary', 'תכנון משכורת', 'M3 7h18v12H3zM3 7l3-3h12l3 3M12 10v6m-2-5h3a1 1 0 0 1 0 2h-2a1 1 0 0 0 0 2h3'], ['goals', 'חסכונות ומטרות', 'M12 21a9 9 0 1 0-9-9 9 9 0 0 0 9 9zm0-4a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0-4a1 1 0 1 0-1-1 1 1 0 0 0 1 1z'], ['trips', 'טיולים', 'M2 16l20-7-2-3-6 2-6-5-2 1 4 7-4 2-3-2-1 1zM4 21h16']]],
    ['נכסים והתחייבויות', [['invest', 'השקעות', 'M4 20V10m6 10V4m6 16v-7m4 7H2'], ['loans', 'הלוואות', 'M12 3v18M17 7H9.500a2.500 2.500 0 0 0 0 5h5a2.500 2.500 0 0 1 0 5H6'], ['debts', 'חובות והחזרים', 'M8 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm9 1a2.500 2.500 0 1 0-2.500-2.500A2.500 2.500 0 0 0 17 12zM2 20c0-4 3-6 6-6s6 2 6 6m1-5c4 0 7 1 7 5']]],
    ['ניהול', [['reports', 'דוחות', 'M6 3h9l4 4v14H6zM9 17v-4m3 4V9m3 8v-2'], ['settings', 'הגדרות וגיבויים', 'M4 6h10m4 0h2M4 12h2m4 0h10M4 18h12m4 0h0M16 4v4M8 10v4M18 16v4']]]
  ];
  const BACKUP_KEY = 'mazan:lastBackup';
  App.lastBackup = () => { const v = localStorage.getItem(BACKUP_KEY); return v ? new Date(v).toLocaleString('he-IL') : ''; };

  /* IndexedDB mirror: second local copy in case localStorage is cleared */
  function idb(mode, fn) {
    return new Promise((res, rej) => {
      if (!g.indexedDB) return rej(new Error('no idb'));
      const o = indexedDB.open('mazan-db', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('kv');
      o.onerror = () => rej(o.error);
      o.onsuccess = () => { const tx = o.result.transaction('kv', mode), r = fn(tx.objectStore('kv')); tx.oncomplete = () => { o.result.close(); res(r.result); }; tx.onerror = () => rej(tx.error); };
    });
  }
  const mirror = raw => { idb('readwrite', s => s.put(raw, 'data')).catch(() => {}); };

  const route = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  App.go = path => { if (location.hash === '#/' + path) App.render(); else location.hash = '#/' + path; document.body.classList.remove('nav-open'); };

  function renderNav() {
    const cur = route()[0];
    $('#nav-list').innerHTML = NAV.map(([group, items]) => '<div class="nav-group"><span class="nav-title">' + group + '</span>' + items.map(([id, name, icon]) => '<a href="#/' + id + '"' + (cur === id ? ' aria-current="page"' : '') + ' title="' + name + '" aria-label="' + name + '">' + P(icon) + '<span>' + name + '</span></a>').join('') + '</div>').join('');
  }
  function applyTheme() {
    const t = App.store.state.settings.theme;
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('meta[name="theme-color"]').content = dark ? '#111a19' : '#F6F5F1';
  }
  App.render = () => {
    const [name, id] = route();
    const V = App.views;
    applyTheme();
    document.body.classList.toggle('collapsed', !!App.store.state.settings.navCollapsed);
    renderNav();
    const view = name === 'cards' && id ? () => V.cardDetail(id) : name === 'trips' && id ? () => V.tripDetail(id) : Object.prototype.hasOwnProperty.call(V, name) && !['txList', 'filteredTx'].includes(name) ? V[name] : V.home;
    const open = [...document.querySelectorAll('#view details')].map(d => d.open);
    try { $('#view').innerHTML = view(); }
    catch (e) { console.error(e); $('#view').innerHTML = '<section class="card"><h2>אירעה שגיאה בהצגת המסך</h2><p>הנתונים לא נפגעו. ' + esc(e.message) + '</p><a href="#/settings">להגדרות וגיבוי</a></section>'; }
    if (App.lastRoute === location.hash) document.querySelectorAll('#view details').forEach((d, i) => { if (open[i]) d.open = true; });
    else scrollTo(0, 0);
    App.lastRoute = location.hash;
  };

  /* ---------- actions that belong to the shell ---------- */
  const A = App.actions;
  A.none = () => {};
  A.go = p => App.go(p);
  A.accountTx = id => { App.ui.txFilter = { account: id }; App.go('tx'); };
  A.unarchive = id => App.commit('שוחזר', s => { E.acc(s, id).archived = false; });
  A.clearFilter = () => { App.ui.txFilter = {}; App.render(); };
  A.moreTx = () => { App.ui.txLimit = (App.ui.txLimit || 100) + 100; App.render(); };
  A.addPlanned = () => App.txForm({ type: 'expense', status: 'planned' });
  A.toggleNav = () => {
    if (matchMedia('(max-width: 700px)').matches) document.body.classList.toggle('nav-open');
    else App.commit('תפריט עודכן', s => { s.settings.navCollapsed = !s.settings.navCollapsed; }, true);
  };
  A.closeNav = () => document.body.classList.remove('nav-open');

  const money = a => a === null || a === undefined ? '' : g.Money.plain(a);
  A.csvTx = () => {
    const s = App.store.state, name = id => (E.acc(s, id) || {}).name || '', cat = id => (s.categories.find(c => c.id === id) || {}).name || '';
    const rows = [['תאריך', 'תאריך ביצוע', 'סוג', 'תיאור', 'סכום', 'קטגוריה', 'חשבון', 'לחשבון', 'סטטוס', 'כבר ביתרה', 'הערות']];
    const types = { expense: 'הוצאה', income: 'הכנסה', transfer: 'העברה', adjust: 'תיקון' };
    s.tx.forEach(t => rows.push([t.date, t.doneDate, types[t.type], t.desc, money(t.amount), t.splits && t.splits.length ? t.splits.map(p => cat(p.categoryId) + ' ' + money(p.amount)).join('; ') : cat(t.categoryId), name(t.accountId), name(t.toAccountId), Object.fromEntries(App.STATUS)[t.status], t.included ? 'כן' : '', t.notes]));
    U.download('mazan-transactions-' + today() + '.csv', S.csv(rows), 'text/csv');
  };
  A.csvReport = () => {
    const s = App.store.state, cat = id => id === 'card-unitemized' ? 'אשראי ללא פירוט' : (s.categories.find(c => c.id === id) || {}).name || '';
    const rows = [['תאריך', 'סוג', 'תיאור', 'קטגוריה', 'חשבון', 'סכום']].concat(E.report(s, App.ui.rep).rows.map(r => [r.date, r.kind === 'income' ? 'הכנסה' : 'הוצאה', r.desc, cat(r.categoryId), (E.acc(s, r.accountId) || {}).name, money(r.amount)]));
    U.download('mazan-report-' + today() + '.csv', S.csv(rows), 'text/csv');
  };
  A.exportJson = async () => {
    await U.download('mazan-backup-' + today() + '.json', S.exportText(App.store.state), 'application/json');
    localStorage.setItem(BACKUP_KEY, new Date().toISOString());
    App.render(); toast('קובץ הגיבוי נוצר — ודא שנשמר');
  };
  A.importJson = () => { const i = $('#import-file'); if (i) i.click(); };

  function summary(d) {
    const open = E.debtsOpen(d, 'owed_to_me');
    return d.accounts.length + ' חשבונות · ' + d.tx.length + ' תנועות · ' + d.goals.length + ' מטרות\nעו״ש: ' + U.fmt(E.typeBalance(d, 'checking')) + '\nמזומן: ' + U.fmt(E.typeBalance(d, 'cash')) + '\nחיסכון: ' + U.fmt(E.typeBalance(d, 'savings')) + '\nחייבים לי: ' + U.fmt(open) + '\nצפוי בעו״ש אחרי חיובים: ' + U.fmt(E.afterCharges(d, today()));
  }
  App.previewImport = text => {
    const r = S.parseBackup(text);
    if (r.errors.length) return toast('הקובץ נדחה: ' + r.errors[0]);
    let prev;
    try { prev = summary(r.data); } catch (e) { return toast('הקובץ נדחה: מבנה הנתונים פגום'); }
    const m = S.merge(App.store.state, r.data);
    U.form({ title: 'תצוגה מקדימה לפני ייבוא', fields: [
      { type: 'info', label: 'בקובץ: ' + prev.replace(/\n/g, ' · ') },
      { name: 'mode', label: 'אופן הייבוא', type: 'select', value: 'replace', options: [['replace', 'החלפת כל הנתונים (שחזור מלא)'], ['merge', 'מיזוג: להוסיף רק ' + m.added + ' רשומות חדשות']] },
      { type: 'info', label: 'לפני הייבוא נשמרת נקודת שחזור אוטומטית.' }
    ], submit: 'ייבוא', onSubmit: v => {
      if (v.mode === 'replace') App.store.replace(r.data, 'ייבוא'); else { App.store.snapshot('לפני מיזוג'); App.store.commit('מיזוג קובץ', s => Object.assign(s, m.data, { history: s.history })); }
      E.materialize(App.store.state, today());
      App.ui.planMonth = ''; App.render(); toast('הייבוא הושלם ✓', A.undo);
    } });
  };
  A.restoreSnap = async key => {
    const x = App.store.snapshots().find(s => s.key === key);
    if (!x || S.validate(x.data).length) return toast('נקודת השחזור אינה תקינה');
    if (!await confirmBox('שחזור', 'לשחזר את המצב "' + x.reason + '"?\nהמצב הנוכחי יישמר כנקודת שחזור.', 'שחזור')) return;
    App.store.replace(S.migrate(x.data), 'שחזור'); App.render(); toast('שוחזר ✓', A.undo);
  };
  A.reset = async () => {
    if (!await confirmBox('איפוס כל הנתונים', 'לפני האיפוס מומלץ לשמור קובץ גיבוי. להמשיך?', 'ייצוא גיבוי והמשך', true)) return;
    await A.exportJson();
    if (!await confirmBox('אישור סופי', 'וידאת שקובץ הגיבוי נשמר? כל הנתונים באפליקציה יימחקו.', 'מחיקת הכול', true)) return;
    App.store.replace(S.empty(), 'איפוס'); App.ui.planMonth = ''; App.go('home'); toast('האפליקציה אופסה', A.undo);
  };

  /* monthly net-worth point, written silently when it changes */
  function snapshotNet() {
    const s = App.store.state;
    if (!s.tx.length && !s.goals.length) return;
    const m = today().slice(0, 7), v = E.netWorth(s).total;
    if ((s.netHistory || {})[m] === v) return;
    s.netHistory = s.netHistory || {}; s.netHistory[m] = v;
    try { localStorage.setItem(S.KEY, JSON.stringify(s)); mirror(JSON.stringify(s)); } catch (e) { /* reported on next commit */ }
  }
  function daily() {
    const s = App.store.state;
    const copy = JSON.parse(JSON.stringify(s));
    if (E.materialize(copy, today())) { try { App.store.commit('נוצרו תנועות מתוכננות', x => { E.materialize(x, today()); }); } catch (e) { toast('לא ניתן לשמור'); } }
    snapshotNet();
  }

  function bind() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el || el.closest('dialog')) return;
      const fn = A[el.dataset.act];
      if (fn) Promise.resolve(fn(el.dataset.arg)).catch(err => { console.error(err); toast('הפעולה נכשלה: ' + err.message); });
    });
    const onFilter = e => {
      const t = e.target;
      if (t.dataset.filter) { App.ui.txFilter[t.dataset.filter] = t.value; $('#txlist').innerHTML = App.views.txList(); }
    };
    document.addEventListener('input', onFilter);
    document.addEventListener('change', e => {
      const t = e.target;
      onFilter(e);
      if (t.dataset.rf) { App.ui.rep[t.dataset.rf] = t.value; App.render(); }
      if (t.hasAttribute('data-custom')) { App.ui.custom = t.value; App.render(); }
      if (t.id === 'import-file' && t.files[0]) {
        const f = t.files[0];
        if (f.size > 8e6) return toast('הקובץ גדול מדי');
        f.text().then(App.previewImport).catch(() => toast('לא ניתן לקרוא את הקובץ'));
        t.value = '';
      }
    });
    addEventListener('hashchange', () => { document.querySelectorAll('dialog').forEach(d => d.close()); document.body.classList.remove('nav-open'); App.render(); });
    addEventListener('storage', e => { if (e.key === S.KEY) { App.store.load(); if (App.store.state) App.render(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && App.store.state && !$('dialog[open]')) { daily(); App.render(); } });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => App.store.state && applyTheme());
    addEventListener('keydown', e => { if (e.key === 'Escape') A.closeNav(); });
    /* keep dialogs above the iOS keyboard */
    if (g.visualViewport) {
      const fit = () => document.documentElement.style.setProperty('--vvh', visualViewport.height + 'px');
      visualViewport.addEventListener('resize', fit); fit();
    }
  }

  function recovery() {
    $('#view').innerHTML = '<section class="card"><h2>לא ניתן לקרוא את הנתונים השמורים</h2><p>' + esc(App.store.error) + '</p><p>שום דבר לא נמחק. שמור את הקובץ הגולמי לפני כל פעולה.</p><div class="actions"><button class="btn primary" id="dl-raw">שמירת הנתונים הגולמיים</button><button class="btn danger" id="start-new">התחלה מחדש</button></div></section>';
    $('#dl-raw').onclick = () => U.download('mazan-raw-' + today() + '.json', App.store.raw || '', 'application/json');
    $('#start-new').onclick = async () => { if (await confirmBox('התחלה מחדש', 'עותק של הנתונים הפגומים נשמר בדפדפן. להתחיל ריק?', 'התחלה', true)) { App.store.recover(S.empty()); location.reload(); } };
  }

  function serviceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    let reloading = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').then(reg => {
      const offer = w => { const b = $('#update'); b.hidden = false; b.onclick = () => w.postMessage('skip'); };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    }).catch(e => console.warn('sw', e));
  }

  async function start() {
    try {
      if (!localStorage.getItem(S.KEY)) {
        const backup = await Promise.race([idb('readonly', s => s.get('data')), new Promise(r => setTimeout(r, 800))]).catch(() => null);
        if (backup && !localStorage.getItem(S.KEY)) localStorage.setItem(S.KEY, backup);
      }
      App.store = S.create(localStorage, mirror);
      App.store.load();
    } catch (e) {
      $('#view').innerHTML = '<section class="card"><h2>האחסון המקומי אינו זמין</h2><p>צא ממצב גלישה פרטית ונסה שוב.</p></section>';
      return;
    }
    if (!App.store.state) return recovery();
    daily();
    bind();
    App.render();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    serviceWorker();
  }
  start();
})(this);
