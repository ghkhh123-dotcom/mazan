/* MAZAN money: all amounts are integer agorot. */
(function (g) {
  'use strict';
  const MAX = 1e13;
  function parseMoney(input) {
    if (input === null || input === undefined) return null;
    let s = String(input)
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\s₪']/g, '')
      .replace(/[\u2212\u2012\u2013\u2014\ufe63\uff0d]/g, '-');
    let sign = 1;
    const m = s.match(/^([+-])?(.*?)([+-])?$/);
    if (m[1] && m[3]) return null;
    const sg = m[1] || m[3];
    if (sg === '-') sign = -1;
    s = m[2];
    if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
    const hasC = s.includes(','), hasD = s.includes('.');
    if (hasC && hasD) {
      const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
      const th = dec === ',' ? '.' : ',';
      const parts = s.split(dec);
      if (parts.length !== 2) return null;
      const re = new RegExp('^\\d{1,3}(\\' + th + '\\d{3})+$');
      if (!re.test(parts[0])) return null;
      s = parts[0].split(th).join('') + '.' + parts[1];
    } else if (hasC) {
      if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.split(',').join('');
      else s = s.replace(',', '.');
    } else if (hasD && /^\d{1,3}(\.\d{3}){2,}$/.test(s)) {
      s = s.split('.').join('');
    }
    if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
    const [i, f = ''] = s.split('.');
    const v = Number(i || 0) * 100 + Number((f + '00').slice(0, 2));
    if (!Number.isSafeInteger(v) || v > MAX) return null;
    return v === 0 ? 0 : sign * v;
  }
  function plain(a) {
    const n = Math.abs(a), f = n % 100;
    return (a < 0 ? '-' : '') + Math.floor(n / 100) + (f ? '.' + String(f).padStart(2, '0') : '');
  }
  function fmt(a, cur) {
    if (a === null || a === undefined) return 'לא ידוע';
    const n = Math.abs(a), f = n % 100;
    const s = Math.floor(n / 100).toLocaleString('en-US') + (f ? '.' + String(f).padStart(2, '0') : '');
    return '\u2066' + (a < 0 ? '−' : '') + s + ' ' + (cur || '₪') + '\u2069';
  }
  const M = { parseMoney, fmt, plain };
  if (typeof module !== 'undefined') module.exports = M; else g.Money = M;
})(this);
