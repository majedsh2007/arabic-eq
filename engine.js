/* محرك المعادلات: نص -> شجرة -> MathML (للمعاينة) و OMML (لـ Word) */
(function (root) {
  const CMD = {
    // أوامر عربية وإنجليزية متكافئة
    frac: 'frac', 'كسر': 'frac',
    sqrt: 'sqrt', 'جذر': 'sqrt',
    sum: 'sum', 'مجموع': 'sum',
    prod: 'prod', 'جداء': 'prod',
    int: 'int', 'تكامل': 'int',
    lim: 'lim', 'نهاية': 'lim',
    vec: 'vec', 'متجه': 'vec', bar: 'bar', 'شريط': 'bar', hat: 'hat', 'قبعة': 'hat',
    abs: 'abs', 'مطلق': 'abs', paren: 'paren', 'أقواس': 'paren',
    sin: 'fn', cos: 'fn', tan: 'fn', log: 'fn', ln: 'fn',
  };
  const FN_NAMES = { sin: 'جا', cos: 'جتا', tan: 'ظا', log: 'لو', ln: 'لوط' };
  const SYMBOLS = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ',
    pi: 'π', rho: 'ρ', sigma: 'σ', omega: 'ω', phi: 'φ', epsilon: 'ε', Delta: 'Δ', Omega: 'Ω',
    infty: '∞', times: '×', div: '÷', pm: '±', mp: '∓', cdot: '·', leq: '≤', geq: '≥', neq: '≠',
    approx: '≈', to: '→', rightarrow: '→', Rightarrow: '⇒', leftrightarrow: '↔', deg: '°',
    therefore: '∴', because: '∵', partial: '∂', nabla: '∇', in: '∈', forall: '∀', exists: '∃',
    'ألفا': 'α', 'بيتا': 'β', 'جاما': 'γ', 'دلتا': 'Δ', 'ثيتا': 'θ', 'لامدا': 'λ', 'ميو': 'μ',
    'باي': 'π', 'روه': 'ρ', 'سيجما': 'σ', 'أوميغا': 'ω', 'فاي': 'φ', 
    'ضرب': '×', 'قسمة': '÷', 'زائدناقص': '±', 'أصغرمساو': '≤', 'أكبرمساو': '≥', 'لايساوي': '≠',
    'تقريباً': '≈', 'يؤول': '→', 'إذن': '∴', 'لأن': '∵', 'درجة': '°', 'لانهاية': '∞',
  };
  const isLetter = (c) => /[\p{L}_]/u.test(c) && c !== '_';
  const isDigit = (c) => /[0-9٠-٩.٫]/.test(c);

  function tokenize(src) {
    const t = []; let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '\\') {
        let j = i + 1, name = '';
        while (j < src.length && /[\p{L}0-9]/u.test(src[j])) name += src[j++];
        if (!name && j < src.length) name = src[j++];
        t.push({ k: 'cmd', v: name }); i = j; continue;
      }
      if ('{}^_'.includes(c)) { t.push({ k: c }); i++; continue; }
      if (isDigit(c)) { let j = i; while (j < src.length && isDigit(src[j])) j++; t.push({ k: 'num', v: src.slice(i, j) }); i = j; continue; }
      if (isLetter(c)) { t.push({ k: 'id', v: c }); i++; continue; }
      t.push({ k: 'op', v: c }); i++;
    }
    return t;
  }

  function parse(src) {
    const t = tokenize(src); let p = 0;
    const peek = () => t[p];
    function group() { // يقرأ {…} أو ذرة واحدة
      if (peek() && peek().k === '{') { p++; const r = row('}'); if (peek() && peek().k === '}') p++; return r; }
      const a = atom(); return a || { t: 'row', c: [] };
    }
    function row(stop) {
      const c = [];
      while (p < t.length && !(stop && peek().k === stop)) {
        if (peek().k === '}') { p++; continue; }
        const n = scripted(); if (n) c.push(n);
      }
      return { t: 'row', c };
    }
    function scripted() {
      let base = atom(); if (!base) return null;
      let sub = null, sup = null;
      while (peek() && (peek().k === '^' || peek().k === '_')) {
        const k = t[p++].k; const g = group();
        if (k === '^') sup = g; else sub = g;
      }
      if (!sub && !sup) return base;
      if (base.t === 'nary') { base.sub = sub; base.sup = sup; return base; }
      if (base.t === 'lim') { base.sub = sub; return base; }
      if (sub && sup) return { t: 'subsup', b: base, sub, sup };
      if (sup) return { t: 'sup', b: base, sup };
      return { t: 'sub', b: base, sub };
    }
    function atom() {
      const k = peek(); if (!k) return null; p++;
      if (k.k === '{') { const r = row('}'); if (peek() && peek().k === '}') p++; return r; }
      if (k.k === 'num') return { t: 'n', v: k.v };
      if (k.k === 'id') return { t: 'i', v: k.v };
      if (k.k === 'op') return { t: 'o', v: k.v };
      if (k.k === '^' || k.k === '_') return { t: 'o', v: k.k };
      if (k.k === 'cmd') {
        const kind = CMD[k.v];
        if (kind === 'frac') return { t: 'frac', a: group(), b: group() };
        if (kind === 'sqrt') {
          let idx = null;
          if (peek() && peek().k === 'op' && peek().v === '[') { p++; const c = []; while (peek() && !(peek().k === 'op' && peek().v === ']')) { const n = atom(); if (n) c.push(n); } p++; idx = { t: 'row', c }; }
          return { t: 'sqrt', idx, a: group() };
        }
        if (kind === 'vec' || kind === 'bar' || kind === 'hat') return { t: 'acc', k: kind, e: group() };
        if (kind === 'abs') return { t: 'delim', k: 'abs', l: '|', r: '|', e: group() };
        if (kind === 'paren') return { t: 'delim', k: 'paren', l: '(', r: ')', e: group() };
        if (kind === 'sum') return { t: 'nary', ch: '∑', lim: 'und', sub: null, sup: null };
        if (kind === 'prod') return { t: 'nary', ch: '∏', lim: 'und', sub: null, sup: null };
        if (kind === 'int') return { t: 'nary', ch: '∫', lim: 'sub', sub: null, sup: null };
        if (kind === 'lim') return { t: 'lim', name: 'نهـــا', sub: null };
        if (kind === 'fn') return { t: 'fn', v: FN_NAMES[k.v] };
        if (SYMBOLS[k.v]) return { t: 'o', v: SYMBOLS[k.v], sym: true };
        return { t: 'i', v: k.v }; // أمر غير معروف: يُعرض كنص
      }
      return null;
    }
    return row(null);
  }

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* ---------- MathML ---------- */
  const FLIP = { '→': '←', '⇒': '⇐', '⟶': '⟵', '↦': '↤' };
  function mml(n, h) {
    const S = (x) => mml(x, h);
    switch (n.t) {
      case 'row': return h && h.row ? h.row(n, S) : '<mrow>' + n.c.map(S).join('') + '</mrow>';
      case 'n': return `<mn>${esc(n.v)}</mn>`;
      case 'i': return `<mi mathvariant="normal">${esc(n.v)}</mi>`;
      case 'o': { const v = h && h.rtl && FLIP[n.v] ? FLIP[n.v] : n.v; return n.sym && /[α-ωΔΩ]/.test(v) ? `<mi>${v}</mi>` : `<mo>${esc(v)}</mo>`; }
      case 'frac': return `<mfrac>${S(n.a)}${S(n.b)}</mfrac>`;
      case 'sqrt': return n.idx ? `<mroot>${S(n.a)}${S(n.idx)}</mroot>` : `<msqrt>${S(n.a)}</msqrt>`;
      case 'sup': return `<msup>${S(n.b)}${S(n.sup)}</msup>`;
      case 'sub': return `<msub>${S(n.b)}${S(n.sub)}</msub>`;
      case 'subsup': return `<msubsup>${S(n.b)}${S(n.sub)}${S(n.sup)}</msubsup>`;
      case 'acc': { const ch = { vec: h && h.rtl ? '←' : '→', hat: '^', bar: '¯' }[n.k]; return `<mover accent="true">${S(n.e)}<mo>${ch}</mo></mover>`; }
      case 'delim': return `<mrow><mo fence="true" stretchy="true">${n.l}</mo>${S(n.e)}<mo fence="true" stretchy="true">${n.r}</mo></mrow>`;
      case 'fn': return `<mi mathvariant="normal">${n.v}</mi>`;
      case 'lim': return n.sub ? `<munder><mi mathvariant="normal">${n.name}</mi>${S(n.sub)}</munder>` : `<mi mathvariant="normal">${n.name}</mi>`;
      case 'nary': {
        const op = `<mo largeop="true" stretchy="false">${n.ch}</mo>`;
        const tag = n.lim === 'und' ? ['munderover', 'munder', 'mover'] : ['msubsup', 'msub', 'msup'];
        if (n.sub && n.sup) return `<${tag[0]}>${op}${S(n.sub)}${S(n.sup)}</${tag[0]}>`;
        if (n.sub) return `<${tag[1]}>${op}${S(n.sub)}</${tag[1]}>`;
        if (n.sup) return `<${tag[2]}>${op}${S(n.sup)}</${tag[2]}>`;
        return op;
      }
    }
    return '';
  }

  /* ---------- OMML ---------- */
  const MNS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const run = (txt, plain) =>
    `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math" w:cs="Cambria Math"/></w:rPr><m:t xml:space="preserve">${esc(txt)}</m:t></m:r>`;
  const e = (n) => `<m:e>${omml(n)}</m:e>`;
  function omml(n) {
    switch (n.t) {
      case 'row': return n.c.map(omml).join('');
      case 'n': return run(n.v, true);
      case 'i': return run(n.v, /[\u0600-\u06FF]/.test(n.v));
      case 'o': return run(n.v, true);
      case 'frac': return `<m:f><m:num>${omml(n.a)}</m:num><m:den>${omml(n.b)}</m:den></m:f>`;
      case 'sqrt': return n.idx
        ? `<m:rad><m:radPr/><m:deg>${omml(n.idx)}</m:deg>${e(n.a)}</m:rad>`
        : `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${e(n.a)}</m:rad>`;
      case 'sup': return `<m:sSup><m:sSupPr/>${e(n.b)}<m:sup>${omml(n.sup)}</m:sup></m:sSup>`;
      case 'sub': return `<m:sSub><m:sSubPr/>${e(n.b)}<m:sub>${omml(n.sub)}</m:sub></m:sSub>`;
      case 'subsup': return `<m:sSubSup><m:sSubSupPr/>${e(n.b)}<m:sub>${omml(n.sub)}</m:sub><m:sup>${omml(n.sup)}</m:sup></m:sSubSup>`;
      case 'acc': return n.k === 'bar'
        ? `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr>${e(n.e)}</m:bar>`
        : `<m:acc><m:accPr><m:chr m:val="${n.k === 'vec' ? '\u20D7' : '\u0302'}"/></m:accPr>${e(n.e)}</m:acc>`;
      case 'delim': return `<m:d><m:dPr><m:begChr m:val="${n.l}"/><m:endChr m:val="${n.r}"/></m:dPr>${e(n.e)}</m:d>`;
      case 'fn': return run(n.v, true);
      case 'lim': return n.sub
        ? `<m:limLow><m:limLowPr/><m:e>${run(n.name, true)}</m:e><m:lim>${omml(n.sub)}</m:lim></m:limLow>`
        : run(n.name, true);
      case 'nary': {
        const pr = `<m:naryPr><m:chr m:val="${n.ch}"/><m:limLoc m:val="${n.lim === 'und' ? 'undOvr' : 'subSup'}"/>` +
          `${n.sub ? '' : '<m:subHide m:val="1"/>'}${n.sup ? '' : '<m:supHide m:val="1"/>'}</m:naryPr>`;
        return `<m:nary>${pr}<m:sub>${n.sub ? omml(n.sub) : ''}</m:sub><m:sup>${n.sup ? omml(n.sup) : ''}</m:sup><m:e/></m:nary>`;
      }
    }
    return '';
  }

  /* حزمة OOXML كاملة جاهزة لـ insertOoxml */
  function pack(ast, { display, rtl }) {
    const math = display
      ? `<m:oMathPara><m:oMath>${omml(ast)}</m:oMath></m:oMathPara>`
      : `<m:oMath>${omml(ast)}</m:oMath>`;
    const ppr = rtl ? '<w:pPr><w:bidi/>' + (display ? '<w:jc w:val="center"/>' : '') + '</w:pPr>' : '';
    return `<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
<pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml"><pkg:xmlData><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships></pkg:xmlData></pkg:part>
<pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"><pkg:xmlData><w:document ${MNS}><w:body><w:p>${ppr}${math}</w:p></w:body></w:document></pkg:xmlData></pkg:part>
</pkg:package>`;
  }

  /* ---------- أدوات الشجرة للمحرر المرئي ---------- */
  const SLOTS = { frac: ['a', 'b'], sqrt: ['idx', 'a'], sup: ['b', 'sup'], sub: ['b', 'sub'], subsup: ['b', 'sub', 'sup'], nary: ['sub', 'sup'], lim: ['sub'], acc: ['e'], delim: ['e'] };
  const mkRow = (c) => ({ t: 'row', c: c || [] });
  function norm(n) { // كل خانة تصبح row، والصفوف المتداخلة تُسطَّح
    if (n.t === 'row') {
      const c = [];
      n.c.forEach((k) => { const m = norm(k); if (m.t === 'row') c.push(...m.c); else c.push(m); });
      n.c = c; return n;
    }
    (SLOTS[n.t] || []).forEach((k) => {
      const v = n[k];
      if (v == null) { if (!(n.t === 'sqrt' && k === 'idx')) n[k] = mkRow(); }
      else { const m = norm(v); n[k] = m.t === 'row' ? m : mkRow([m]); }
    });
    return n;
  }
  const isEmptyRow = (r) => !r || r.c.length === 0;
  function clean(n) { // نسخة للتصدير: الخانات الاختيارية الفارغة تُحذف
    if (n.t === 'row') return mkRow(n.c.map(clean));
    const o = Object.assign({}, n);
    (SLOTS[n.t] || []).forEach((k) => { if (o[k]) o[k] = clean(o[k]); });
    if (o.t === 'nary') { if (isEmptyRow(o.sub)) o.sub = null; if (isEmptyRow(o.sup)) o.sup = null; }
    if (o.t === 'lim' && isEmptyRow(o.sub)) o.sub = null;
    if (o.t === 'sqrt' && o.idx && isEmptyRow(o.idx)) o.idx = null;
    return o;
  }
  const REV = {}; Object.keys(SYMBOLS).forEach((k) => { if (!(SYMBOLS[k] in REV) && /^[A-Za-z]+$/.test(k)) REV[SYMBOLS[k]] = k; });
  const FN_REV = {}; Object.keys(FN_NAMES).forEach((k) => { FN_REV[FN_NAMES[k]] = k; });
  function toSource(n) {
    const g = (r) => '{' + toSource(r) + '}';
    switch (n.t) {
      case 'row': return n.c.map(toSource).join('');
      case 'n': case 'i': return n.v;
      case 'o': return REV[n.v] ? '\\' + REV[n.v] + ' ' : ('{}^_\\'.includes(n.v) ? '\\' + n.v : n.v);
      case 'fn': return '\\' + FN_REV[n.v] + ' ';
      case 'frac': return '\\frac' + g(n.a) + g(n.b);
      case 'sqrt': return '\\sqrt' + (n.idx ? '[' + toSource(n.idx) + ']' : '') + g(n.a);
      case 'sup': return g(n.b) + '^' + g(n.sup);
      case 'sub': return g(n.b) + '_' + g(n.sub);
      case 'subsup': return g(n.b) + '_' + g(n.sub) + '^' + g(n.sup);
      case 'acc': case 'delim': return '\\' + n.k + g(n.e);
      case 'lim': return '\\lim' + (n.sub ? '_' + g(n.sub) : '') + ' ';
      case 'nary': return '\\' + ({ '∑': 'sum', '∏': 'prod', '∫': 'int' })[n.ch] + (n.sub ? '_' + g(n.sub) : '') + (n.sup ? '^' + g(n.sup) : '') + ' ';
    }
    return '';
  }

  const api = {
    parse,
    toMathML: (s, dir, ns) => `<math${ns ? ' xmlns="http://www.w3.org/1998/Math/MathML"' : ''} display="block" dir="${dir || 'ltr'}">${mml(parse(s), { rtl: dir === 'rtl' })}</math>`,
    nodeMathML: (a, dir, ns, h) => `<math${ns ? ' xmlns="http://www.w3.org/1998/Math/MathML"' : ''} display="block" dir="${dir || 'ltr'}">${mml(a, Object.assign({}, h, { rtl: dir === 'rtl' }))}</math>`,
    toPackage: (s, o) => pack(parse(s), o),
    nodePackage: pack,
    omml: (s) => omml(parse(s)),
    norm, clean, toSource, mkRow, SLOTS,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.ArabicEq = api;
})(typeof self !== 'undefined' ? self : this);
