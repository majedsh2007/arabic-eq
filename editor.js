/* نموذج المحرر المرئي: خانات (slots) ومؤشر، شبيه بـ MathType */
(function (root) {
  const E = typeof require !== 'undefined' ? require('./engine.js') : root.ArabicEq;
  let uid = 0;
  const R = (c) => ({ t: 'row', c: c || [], id: ++uid });

  // ترتيب الخانات منطقياً (ترتيب الكتابة) وعمودياً (للأسهم أعلى/أسفل)
  const LOGICAL = {
    frac: (n) => [n.a, n.b], sqrt: (n) => (n.idx ? [n.idx, n.a] : [n.a]),
    sup: (n) => [n.b, n.sup], sub: (n) => [n.b, n.sub], subsup: (n) => [n.b, n.sub, n.sup],
    nary: (n) => [n.sub, n.sup], lim: (n) => [n.sub], acc: (n) => [n.e], delim: (n) => [n.e],
  };
  const VERTICAL = {
    frac: (n) => [n.a, n.b], sqrt: (n) => [n.a], sup: (n) => [n.sup, n.b], sub: (n) => [n.b, n.sub],
    subsup: (n) => [n.sup, n.b, n.sub], nary: (n) => [n.sup, n.sub], lim: (n) => [n.sub], acc: (n) => [n.e], delim: (n) => [n.e],
  };
  const slotsOf = (n) => (LOGICAL[n.t] ? LOGICAL[n.t](n) : []);
  const GREEK = 'αβγδθλμπρσφωεΔΩ';
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const convDigits = (str, mode) => (mode === 'ar'
    ? str.replace(/[0-9]/g, (d) => AR[+d]).replace(/\./g, '٫')
    : str.replace(/[٠-٩]/g, (d) => String(AR.indexOf(d))).replace(/٫/g, '.'));

  function assignIds(r) {
    if (!r.id) r.id = ++uid;
    r.c.forEach((n) => slotsOf(n).forEach(assignIds));
  }

  function Model() { this.digits = 'ar'; this.setRoot(R()); }
  const P = Model.prototype;

  P.setRoot = function (row) { this.root = row; assignIds(row); this.cur = { row, idx: row.c.length }; this.reindex(); };
  P.reindex = function () {
    this.info = {}; this.order = [];
    const walk = (row, node, rowOf, i) => {
      this.info[row.id] = { row, node, rowOf, i }; this.order.push(row);
      row.c.forEach((ch, k) => slotsOf(ch).forEach((s) => walk(s, ch, row, k)));
    };
    walk(this.root, null, null, 0);
  };
  P.done = function () {
    assignIds(this.root); this.reindex();
    if (!this.info[this.cur.row.id]) this.cur = { row: this.root, idx: this.root.c.length };
    this.cur.idx = Math.max(0, Math.min(this.cur.idx, this.cur.row.c.length));
  };
  P.go = function (row, idx) { this.cur = { row, idx: idx == null ? row.c.length : idx }; };

  /* ---------- مصدر نصي ---------- */
  P.setSource = function (str) {
    const ast = E.norm(E.parse(str)); this.setRoot(ast);
  };
  P.exportAst = function () { return E.clean(JSON.parse(JSON.stringify(this.root))); };
  P.source = function () { return E.toSource(this.exportAst()); };
  P.isEmpty = function () { return this.exportAst().c.length === 0; };
  P.clear = function () { this.setRoot(R()); };
  P.setDigits = function (mode) {
    this.digits = mode;
    const conv = (r) => r.c.forEach((n) => { if (n.t === 'n') n.v = convDigits(n.v, mode); slotsOf(n).forEach(conv); });
    conv(this.root);
  };
  P.digitLabel = function (d) { return this.digits === 'ar' ? AR[d] : String(d); };

  /* ---------- الإدراج ---------- */
  P.insertAtom = function (node) {
    const { row, idx } = this.cur; row.c.splice(idx, 0, node); this.cur.idx = idx + 1; this.done();
  };
  P.typeChar = function (ch) {
    const { row, idx } = this.cur;
    if (ch === '^' || ch === '_') return this.script(ch);
    if (ch === '/') return this.fraction();
    if (/\s/.test(ch)) { if (this.info[row.id].node && idx === row.c.length) this.fwd(); return; }
    const isNum = /[0-9٠-٩]/.test(ch), prevN = row.c[idx - 1] && row.c[idx - 1].t === 'n';
    if (isNum || ((ch === '.' || ch === '٫') && prevN)) {
      ch = convDigits(ch, this.digits);
      if (prevN) { row.c[idx - 1].v += ch; this.done(); return; }
      return this.insertAtom({ t: 'n', v: ch });
    }
    if (GREEK.includes(ch)) return this.insertAtom({ t: 'o', v: ch, sym: true });
    if (/\p{L}/u.test(ch)) return this.insertAtom({ t: 'i', v: ch });
    if (ch === '*') ch = '×';
    return this.insertAtom({ t: 'o', v: ch });
  };
  P.insertComposite = function (n, first) {
    const { row, idx } = this.cur; row.c.splice(idx, 0, n); this.done(); this.go(first);
  };
  P.script = function (kind) {
    const { row, idx } = this.cur; const prev = row.c[idx - 1]; const up = kind === '^';
    if (prev) {
      if (prev.t === 'nary') return this.go(up ? prev.sup : prev.sub);
      if (prev.t === 'lim' && !up) return this.go(prev.sub);
      if (prev.t === 'sup') {
        if (up) return this.go(prev.sup);
        prev.t = 'subsup'; prev.sub = R(); this.done(); return this.go(prev.sub);
      }
      if (prev.t === 'sub') {
        if (!up) return this.go(prev.sub);
        prev.t = 'subsup'; prev.sup = R(); this.done(); return this.go(prev.sup);
      }
      if (prev.t === 'subsup') return this.go(up ? prev.sup : prev.sub);
      const n = up ? { t: 'sup', b: R([prev]), sup: R() } : { t: 'sub', b: R([prev]), sub: R() };
      row.c.splice(idx - 1, 1, n); this.done(); return this.go(up ? n.sup : n.sub);
    }
    const n = up ? { t: 'sup', b: R(), sup: R() } : { t: 'sub', b: R(), sub: R() };
    this.insertComposite(n, n.b);
  };
  P.fraction = function () {
    const { row, idx } = this.cur; const prev = row.c[idx - 1];
    if (prev && prev.t !== 'o') {
      const n = { t: 'frac', a: R([prev]), b: R() };
      row.c.splice(idx - 1, 1, n); this.done(); return this.go(n.b);
    }
    const n = { t: 'frac', a: R(), b: R() }; this.insertComposite(n, n.a);
  };
  P.insertTemplate = function (name) {
    switch (name) {
      case 'frac': { const n = { t: 'frac', a: R(), b: R() }; return this.insertComposite(n, n.a); }
      case 'sqrt': { const n = { t: 'sqrt', idx: null, a: R() }; return this.insertComposite(n, n.a); }
      case 'root': { const n = { t: 'sqrt', idx: R(), a: R() }; return this.insertComposite(n, n.idx); }
      case 'sup': return this.script('^');
      case 'sub': return this.script('_');
      case 'subsup': { const n = { t: 'subsup', b: R(), sub: R(), sup: R() }; return this.insertComposite(n, n.b); }
      case 'sum': case 'prod': case 'int': {
        const n = { t: 'nary', ch: { sum: '∑', prod: '∏', int: '∫' }[name], lim: name === 'int' ? 'sub' : 'und', sub: R(), sup: R() };
        return this.insertComposite(n, n.sub);
      }
      case 'vec': case 'bar': case 'hat': {
        const { row, idx } = this.cur, prev = row.c[idx - 1];
        const inf = this.info[row.id];
        if (inf && inf.node && inf.node.t === 'acc') { inf.node.k = name; return this.done(); } // تبديل نوع الزخرفة الحالية
        if (prev && (prev.t === 'i' || prev.t === 'n')) {
          row.c.splice(idx - 1, 1, { t: 'acc', k: name, e: R([prev]) }); return this.done();
        }
        const n = { t: 'acc', k: name, e: R() }; return this.insertComposite(n, n.e);
      }
      case 'abs': { const n = { t: 'delim', k: 'abs', l: '|', r: '|', e: R() }; return this.insertComposite(n, n.e); }
      case 'paren': { const n = { t: 'delim', k: 'paren', l: '(', r: ')', e: R() }; return this.insertComposite(n, n.e); }
      case 'lim': { const n = { t: 'lim', name: 'نهـــا', sub: R() }; return this.insertComposite(n, n.sub); }
    }
  };

  /* ---------- التنقل ---------- */
  P.fwd = function () {
    const { row, idx } = this.cur;
    if (idx < row.c.length) {
      const ss = slotsOf(row.c[idx]);
      if (ss.length) return this.go(ss[0], 0);
      this.cur.idx++; return;
    }
    const inf = this.info[row.id]; if (!inf.node) return;
    const ss = slotsOf(inf.node), k = ss.indexOf(row);
    if (k < ss.length - 1) this.go(ss[k + 1], 0); else this.go(inf.rowOf, inf.i + 1);
  };
  P.bwd = function () {
    const { row, idx } = this.cur;
    if (idx > 0) {
      const ss = slotsOf(row.c[idx - 1]);
      if (ss.length) return this.go(ss[ss.length - 1]);
      this.cur.idx--; return;
    }
    const inf = this.info[row.id]; if (!inf.node) return;
    const ss = slotsOf(inf.node), k = ss.indexOf(row);
    if (k > 0) this.go(ss[k - 1]); else this.go(inf.rowOf, inf.i);
  };
  P.vertical = function (dir) { // dir: -1 أعلى، +1 أسفل
    let row = this.cur.row;
    for (;;) {
      const inf = this.info[row.id]; if (!inf.node) return;
      const vs = VERTICAL[inf.node.t](inf.node), k = vs.indexOf(row);
      if (k >= 0 && vs[k + dir]) return this.go(vs[k + dir]);
      row = inf.rowOf;
    }
  };
  P.tab = function (back) {
    const o = this.order, k = o.indexOf(this.cur.row);
    this.go(o[(k + (back ? -1 : 1) + o.length) % o.length], 0);
  };
  P.home = function () { this.go(this.cur.row, 0); };
  P.end = function () { this.go(this.cur.row); };

  /* ---------- الحذف ---------- */
  P.backspace = function () {
    const { row, idx } = this.cur;
    if (idx > 0) {
      const p = row.c[idx - 1], ss = slotsOf(p);
      if (ss.length) {
        if (ss.every((s) => !s.c.length)) { row.c.splice(idx - 1, 1); this.cur.idx = idx - 1; this.done(); }
        else this.go(ss[ss.length - 1]);
        return;
      }
      if (p.t === 'n' && p.v.length > 1) p.v = p.v.slice(0, -1);
      else { row.c.splice(idx - 1, 1); this.cur.idx = idx - 1; }
      return this.done();
    }
    const inf = this.info[row.id]; if (!inf.node) return;
    const n = inf.node, ss = slotsOf(n);
    const base = (n.t === 'sup' || n.t === 'sub' || n.t === 'subsup') ? n.b : null;
    if (ss.filter((s) => s !== base).every((s) => !s.c.length)) {
      const rep = base ? base.c : [];
      inf.rowOf.c.splice(inf.i, 1, ...rep);
      this.cur = { row: inf.rowOf, idx: row === base ? inf.i : inf.i + rep.length };
      this.done();
    } else this.bwd();
  };
  P.del = function () {
    const { row, idx } = this.cur;
    if (idx >= row.c.length) return;
    const p = row.c[idx], ss = slotsOf(p);
    if (ss.length) {
      if (ss.every((s) => !s.c.length)) { row.c.splice(idx, 1); this.done(); } else this.go(ss[0], 0);
      return;
    }
    row.c.splice(idx, 1); this.done();
  };

  /* ---------- الرسم (MathML مع خانات قابلة للنقر) ---------- */
  const CARET = '<mspace class="caret" width="0.06em" height="0.9em" depth="0.3em"></mspace>';
  const PH = '<mspace class="ph" width="0.6em" height="0.75em" depth="0.05em"></mspace>';
  P.render = function (dir) {
    const self = this;
    const hook = {
      row(r, S) {
        const act = r === self.cur.row; let body = '';
        if (!r.c.length) body = PH;
        else {
          r.c.forEach((n, k) => {
            if (act && k === self.cur.idx) body += CARET;
            body += S(n).replace(/^<([a-z]+)/, `<$1 data-r="${r.id}" data-i="${k}"`);
          });
          if (act && self.cur.idx >= r.c.length) body += CARET;
        }
        return `<mrow data-slot="${r.id}" class="${act ? 'act' : ''}">${body}</mrow>`;
      },
    };
    return E.nodeMathML(this.root, dir, false, hook);
  };
  // موضع المؤشر عند النقر على ذرة أو عنصر مركب
  P.clickAt = function (rowId, i, after) {
    const inf = this.info[rowId]; if (!inf) return;
    this.go(inf.row, after ? i + 1 : i);
  };
  P.clickSlot = function (rowId) { const inf = this.info[rowId]; if (inf) this.go(inf.row); };

  const api = { Model };
  if (typeof module !== 'undefined') module.exports = api; else root.EqEditor = api;
})(typeof self !== 'undefined' ? self : this);
