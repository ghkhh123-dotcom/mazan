/* MAZAN UI helpers: rendering primitives, forms, dialogs. */
(function (g) {
  'use strict';
  const { parseMoney, fmt, plain } = g.Money;
  const esc = v => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (q, el) => (el || document).querySelector(q);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dateHe = s => s ? s.slice(8) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : 'תאריך לא ידוע';
  const monthHe = m => m ? m.slice(5) + '/' + m.slice(0, 4) : '';
  const money = (a, cls) => '<span class="money' + (a < 0 ? ' neg' : '') + (cls ? ' ' + cls : '') + '">' + fmt(a) + '</span>';
  const badge = (text, kind) => '<span class="badge ' + (kind || '') + '">' + esc(text) + '</span>';
  const bar = (p, kind) => p === null || p === undefined ? '' : '<div class="bar ' + (kind || '') + '" role="progressbar" aria-valuenow="' + Math.round(p * 100) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + Math.max(0, Math.min(100, p * 100)) + '%"></i></div>';
  const btn = (label, act, arg, cls) => '<button type="button" class="btn ' + (cls || '') + '" data-act="' + act + '"' + (arg !== undefined ? ' data-arg="' + esc(arg) + '"' : '') + '>' + label + '</button>';
  const card = (title, body, extra) => '<section class="card">' + (title ? '<header><h2>' + title + '</h2>' + (extra || '') + '</header>' : '') + body + '</section>';
  const emptyMsg = t => '<p class="empty">' + esc(t) + '</p>';
  const row = o => '<' + (o.act ? 'button type="button" data-act="' + o.act + '" data-arg="' + esc(o.arg) + '"' : 'div') + ' class="row"><span class="grow"><b>' + esc(o.title) + '</b>' + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</span><span class="end">' + (o.end || '') + '</span></' + (o.act ? 'button' : 'div') + '>';
  const stat = (label, value, hint, act, arg, cls) => '<button type="button" class="stat ' + (cls || '') + '" data-act="' + (act || 'none') + '" data-arg="' + esc(arg || '') + '"><small>' + esc(label) + '</small><strong>' + value + '</strong>' + (hint ? '<em>' + hint + '</em>' : '') + '</button>';

  /* ---------- dialogs ---------- */
  function dialog(html, onMount) {
    const d = document.createElement('dialog');
    d.className = 'sheet';
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('close', () => { const t = d.querySelector('.toast'); if (t) document.body.appendChild(t); d.remove(); });
    d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); });
    d.showModal();
    if (onMount) onMount(d);
    return d;
  }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise(res => {
      let ok = false;
      const d = dialog('<div class="sheet-body"><h2>' + esc(title) + '</h2><p class="pre">' + esc(text) + '</p><div class="actions"><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-ok>' + esc(okLabel || 'אישור') + '</button><button class="btn" data-close>ביטול</button></div></div>');
      d.querySelector('[data-ok]').onclick = () => { ok = true; d.close(); };
      d.addEventListener('close', () => res(ok));
    });
  }
  function toast(msg, undoFn) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = '<span>' + esc(msg) + '</span>';
    if (undoFn) { const b = document.createElement('button'); b.textContent = 'ביטול'; b.onclick = () => { t.remove(); undoFn(); }; t.appendChild(b); }
    (document.querySelector('dialog[open]') || document.body).appendChild(t);
    setTimeout(() => t.remove(), 6000);
  }

  /* ---------- forms ---------- */
  const options = (list, value) => list.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(v) === String(value === null || value === undefined ? '' : value) ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
  function moneyInput(name, value) {
    return '<span class="money-in"><input name="' + name + '" type="text" inputmode="decimal" autocomplete="off" dir="ltr" value="' + (value === null || value === undefined ? '' : plain(value)) + '"><button type="button" class="sign" data-sign aria-label="החלפת סימן פלוס מינוס">+/−</button></span>';
  }
  function fieldHtml(f) {
    const v = f.value;
    const cls = 'field' + (f.showIf ? ' cond' : '');
    const wrap = inner => '<label class="' + cls + '" data-field="' + f.name + '"><span>' + esc(f.label) + '</span>' + inner + (f.hint ? '<small>' + esc(f.hint) + '</small>' : '') + '</label>';
    if (f.type === 'info') return '<p class="note">' + esc(f.label) + '</p>';
    if (f.type === 'money') return wrap(moneyInput(f.name, v));
    if (f.type === 'select') return wrap('<select name="' + f.name + '">' + options(f.options, v) + '</select>');
    if (f.type === 'check') return '<label class="' + cls + ' check" data-field="' + f.name + '"><input type="checkbox" name="' + f.name + '"' + (v ? ' checked' : '') + '><span>' + esc(f.label) + '</span></label>';
    if (f.type === 'textarea') return wrap('<textarea name="' + f.name + '" rows="2">' + esc(v) + '</textarea>');
    if (f.type === 'splits') return '<div class="field" data-field="splits"><span>' + esc(f.label) + '</span><div data-splits></div><button type="button" class="btn small" data-addsplit>+ שורת פיצול</button></div>';
    return wrap('<input name="' + f.name + '" type="' + (f.type || 'text') + '"' + (f.type === 'number' ? ' inputmode="numeric" step="' + (f.step || 1) + '"' : '') + ' value="' + esc(v) + '">');
  }
  /* form({title, fields, submit, onSubmit(values) -> error string | false | undefined, extra}) */
  function form(cfg) {
    const fields = cfg.fields.filter(Boolean);
    const splitField = fields.find(f => f.type === 'splits');
    const html = '<form novalidate class="sheet-body"><div class="sheet-head"><h2>' + esc(cfg.title) + '</h2><button type="button" class="x" data-close aria-label="סגירה">×</button></div>' + fields.map(fieldHtml).join('') + '<p class="err" role="alert" hidden></p><div class="actions"><button class="btn primary" type="submit">' + esc(cfg.submit || 'שמירה') + '</button>' + (cfg.extra || []).map((x, i) => '<button type="button" class="btn ' + (x.cls || '') + '" data-extra="' + i + '">' + esc(x.label) + '</button>').join('') + '<button type="button" class="btn" data-close>ביטול</button></div></form>';
    return dialog(html, d => {
      const f = d.querySelector('form');
      const raw = () => { const o = {}; fields.forEach(x => { const el = f.elements[x.name]; if (el) o[x.name] = x.type === 'check' ? el.checked : el.value; }); return o; };
      const sync = () => { const o = raw(); fields.filter(x => x.showIf).forEach(x => { const el = f.querySelector('[data-field="' + x.name + '"]'); el.hidden = !x.showIf(o); }); };
      f.addEventListener('input', sync); f.addEventListener('change', sync); sync();
      const addSplit = sp => {
        const div = document.createElement('div');
        div.className = 'split';
        div.innerHTML = '<select class="sp-cat">' + options(splitField.options, sp && sp.categoryId) + '</select>' + moneyInput('sp' + Math.random().toString(36).slice(2), sp ? sp.amount : null) + '<button type="button" class="x" data-rm aria-label="הסרת שורה">×</button>';
        f.querySelector('[data-splits]').appendChild(div);
      };
      if (splitField) (splitField.value || []).forEach(addSplit);
      f.addEventListener('click', e => {
        const s = e.target.closest('[data-sign]');
        if (s) { e.preventDefault(); const i = s.previousElementSibling, v = i.value.trim(); i.value = /^[-−]/.test(v) ? v.slice(1) : '-' + v.replace(/^\+/, ''); i.focus(); i.dispatchEvent(new Event('input', { bubbles: true })); }
        if (e.target.closest('[data-addsplit]')) addSplit();
        if (e.target.closest('[data-rm]')) e.target.closest('.split').remove();
        const x = e.target.closest('[data-extra]');
        if (x) { d.close(); cfg.extra[Number(x.dataset.extra)].fn(); }
      });
      let busy = false;
      const fail = msg => { const p = f.querySelector('.err'); p.textContent = msg; p.hidden = false; p.scrollIntoView({ block: 'nearest' }); };
      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (busy) return;
        const o = raw(), values = {};
        for (const x of fields) {
          if (x.type === 'info' || x.type === 'splits') continue;
          if (x.showIf && !x.showIf(o)) { values[x.name] = undefined; continue; }
          let v = o[x.name];
          if (x.type === 'money') {
            if (String(v).trim() === '') { if (x.required) return fail('חסר סכום: ' + x.label); v = null; }
            else { v = parseMoney(v); if (v === null) return fail('סכום לא תקין: ' + x.label); }
          } else if (x.type === 'number') {
            if (String(v).trim() === '') v = null; else { v = Number(String(v).replace(',', '.')); if (!isFinite(v)) return fail('מספר לא תקין: ' + x.label); }
          } else if (x.type !== 'check') v = String(v).trim();
          if (x.required && (v === '' || v === null)) return fail('שדה חובה: ' + x.label);
          values[x.name] = v;
        }
        if (splitField) {
          values.splits = [];
          for (const div of f.querySelectorAll('.split')) {
            const amount = parseMoney(div.querySelector('input').value);
            if (amount === null) return fail('סכום פיצול לא תקין');
            values.splits.push({ categoryId: div.querySelector('select').value, amount });
          }
        }
        busy = true;
        try {
          const r = await cfg.onSubmit(values);
          if (typeof r === 'string') return fail(r);
          if (r !== false) d.close();
        } catch (err) { console.error(err); fail('השמירה נכשלה: ' + err.message); }
        finally { busy = false; }
      });
    });
  }
  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime });
    const file = typeof File === 'function' ? new File([blob], name, { type: mime }) : null;
    /* iOS home-screen apps cannot download reliably: use the share sheet there */
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  g.UI = { esc, $, today, dateHe, monthHe, money, fmt, badge, bar, btn, card, emptyMsg, row, stat, dialog, confirmBox, toast, form, options, moneyInput, download };
})(this);
