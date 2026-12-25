/* هوشا مالی — اپ اصلی (بدون وابستگی بیرونی) */
(function () {
  'use strict';
  var C = window.HFCore;
  var LS_KEY = 'hoosha_finance_v1';

  /* ================= state ================= */
  function freshState() { return { v: 1, tx: [], rules: {}, customCats: [], createdAt: Date.now() }; }
  function fixState(o) {
    if (!o || typeof o !== 'object') return freshState();
    o.tx = Array.isArray(o.tx) ? o.tx.filter(function (t) { return t && typeof t.amount === 'number' && t.ts; }) : [];
    o.rules = (o.rules && typeof o.rules === 'object') ? o.rules : {};
    o.customCats = Array.isArray(o.customCats) ? o.customCats : [];
    o.v = 1;
    return o;
  }
  function loadState() {
    try { var raw = localStorage.getItem(LS_KEY); return raw ? fixState(JSON.parse(raw)) : freshState(); }
    catch (e) { return freshState(); }
  }
  var S = loadState();
  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { toast('ذخیره نشد؛ حافظه مرورگر پر است'); } }

  var ui = {
    tab: 'home', month: C.monthKeyOf(Date.now()), addTab: 'sms', shareText: '',
    txSel: 'all', txSearch: '', mType: 'expense', mCat: null, edit: null
  };

  /* ================= helpers ================= */
  function cats() { return C.CATS.concat(S.customCats); }
  function catById(id) { var a = cats(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function catOf(t) { return catById(t.cat) || { id: 'misc', name: 'متفرقه', emoji: '❓', type: 'expense', color: '#94a3b8' }; }
  function txById(id) { for (var i = 0; i < S.tx.length; i++) if (S.tx[i].id === id) return S.tx[i]; return null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, r) { return (r || document).querySelector(sel); }
  function $$(sel, r) { return Array.prototype.slice.call((r || document).querySelectorAll(sel)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function soft(c) { return c + '22'; }
  function faDigits(s) { return String(s).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; }); }
  function typeName(t) { return t === 'income' ? 'درآمد' : t === 'transfer' ? 'انتقال' : 'هزینه'; }
  function softHex(c) { return c + '22'; }

  var _hmFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: C.TZ });
  function hm(ts) { return _hmFmt.format(new Date(ts)); }
  function hmFa(ts) { return faDigits(hm(ts)); }
  var _isoFmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: C.TZ });
  function tsToDateInput(ts) { return _isoFmt.format(new Date(ts)); }
  function dateInputToTs(v) {
    var p = String(v || '').split('-');
    if (p.length !== 3) return Date.now();
    var jp = C.jparts(Date.UTC(+p[0], +p[1] - 1, +p[2], 9));
    return C.jalaliToTs(jp.jy, jp.jm, jp.jd, 12, 0);
  }
  function monthTitle(p) { return C.faMonthName(p.jm) + ' ' + C.nf(p.jy); }
  function monthKeyStr(p) { return p.jy + '-' + p.jm; }

  function sumBy(list) { var o = { expense: 0, income: 0, transfer: 0 }; list.forEach(function (t) { o[t.type] = (o[t.type] || 0) + t.amount; }); return o; }
  function monthList(p) { var r = C.monthRange(p.jy, p.jm); return S.tx.filter(function (t) { return t.ts >= r.start && t.ts < r.end; }); }
  function catTotals(list, type) {
    var m = {};
    list.forEach(function (t) { if (t.type !== type) return; m[t.cat] = (m[t.cat] || 0) + t.amount; });
    var rows = Object.keys(m).map(function (id) { return { id: id, c: catById(id) || catOf({ cat: id }), total: m[id] }; });
    rows.sort(function (a, b) { return b.total - a.total; });
    return rows;
  }

  /* ================= toast / sheets ================= */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }
  var sheetState = null;
  function showSheet(inner) { $('#sheetBody').innerHTML = inner; $('#sheet').hidden = false; document.body.style.overflow = 'hidden'; document.body.classList.add('sheet-open'); }
  function closeSheet() { $('#sheet').hidden = true; $('#sheetBody').innerHTML = ''; document.body.style.overflow = ''; document.body.classList.remove('sheet-open'); sheetState = null; }
  function ask(title, text, okLabel, cb) {
    sheetState = { type: 'ask', cb: cb };
    showSheet('<div class="sheet-head"><div class="sheet-title">' + esc(title) + '</div></div>'
      + '<div class="ask-body">' + esc(text) + '</div>'
      + '<div class="sheet-foot"><div class="row2"><button class="btn btn-danger" data-a="ask-ok">' + esc(okLabel || 'بله') + '</button><button class="btn btn-ghost" data-a="close-sheet">انصراف</button></div></div>');
  }

  /* ================= رندر اصلی ================= */
  function render(scrollTop) {
    $$('.screen').forEach(function (s) { s.hidden = true; });
    var el = $('#scr-' + ui.tab); el.hidden = false;
    if (ui.tab === 'home') el.innerHTML = homeHtml();
    else if (ui.tab === 'add') el.innerHTML = addHtml();
    else if (ui.tab === 'tx') el.innerHTML = txHtml();
    else if (ui.tab === 'report') el.innerHTML = reportHtml();
    else if (ui.tab === 'settings') el.innerHTML = settingsHtml();
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === ui.tab); });
    if (scrollTop !== false) window.scrollTo(0, 0);
  }

  function monthBar(p) {
    var cur = C.jparts(Date.now());
    var isCur = p.jy === cur.jy && p.jm === cur.jm;
    return '<div class="monthbar">'
      + '<button class="mbtn" data-a="m-prev" aria-label="ماه قبل"><svg class="ic"><use href="#i-chev-r"/></svg></button>'
      + '<div class="mtitle">' + monthTitle(p) + (isCur ? '<span class="tag">ماه جاری</span>' : '') + '</div>'
      + '<button class="mbtn" data-a="m-next" aria-label="ماه بعد"><svg class="ic"><use href="#i-chev-l"/></svg></button>'
      + '</div>';
  }

  function amtHtml(t) {
    var sign = t.type === 'income' ? '+' : '';
    return '<span class="tx-amt ' + t.type + '"><bdi dir="ltr">' + sign + C.nf(t.amount) + '</bdi><span class="cur">تومان</span></span>';
  }
  function txSub(t) {
    var c = catOf(t);
    var parts = [c.emoji + ' ' + c.name];
    if (t.card) parts.push('کارت ' + faDigits(t.card));
    if (!t.ok) parts.push('<b class="un-txt">دسته‌بندی شود</b>');
    return parts.join(' · ');
  }
  function txRowHtml(t) {
    var c = catOf(t);
    return '<div class="tx' + (t.ok ? '' : ' un') + '" data-a="open-tx" data-id="' + t.id + '" role="button" tabindex="0">'
      + '<span class="cat-ic" style="background:' + softHex(c.color) + '">' + c.emoji + '</span>'
      + '<div class="tx-main"><div class="tx-desc">' + esc(t.desc || 'تراکنش') + '</div><div class="tx-sub">' + txSub(t) + '</div></div>'
      + amtHtml(t) + '</div>';
  }

  /* ================= خانه ================= */
  function homeHtml() {
    if (!S.tx.length) return welcomeHtml();
    var p = ui.month, now = Date.now();
    var list = monthList(p);
    var tot = sumBy(list);
    var prevP = C.shiftMonth(p, -1), ptot = sumBy(monthList(prevP));
    var net = tot.income - tot.expense;
    var curP = C.jparts(now);
    var isCur = p.jy === curP.jy && p.jm === curP.jm;
    var todayKey = C.dateKey(now);
    var today = S.tx.filter(function (t) { return C.dateKey(t.ts) === todayKey; });
    var todayTot = sumBy(today);
    var pendToday = today.filter(function (t) { return !t.ok; }).length;
    var pendAll = S.tx.filter(function (t) { return !t.ok; }).length;

    var html = monthBar(p);
    html += '<div class="hero">'
      + '<div class="hero-top"><span class="hero-label">خرج این ماه</span><span class="hero-chip">' + (isCur ? 'تا امروز' : '') + '</span></div>'
      + '<div class="hero-amount">' + C.nf(tot.expense) + '<small>تومان</small></div>'
      + '<div class="hero-grid">'
      + '<div class="hg-item"><span class="hg-k"><i class="dot in"></i>ورودی</span><b class="hg-v">' + C.compactNum(tot.income) + '</b></div>'
      + '<div class="hg-item"><span class="hg-k"><i class="dot bal"></i>تراز</span><b class="hg-v">' + (net < 0 ? '<span class="ltr">−' + C.compactNum(-net) + '</span>' : C.compactNum(net)) + '</b></div>'
      + '</div>'
      + (ptot.expense ? '<div class="hero-foot">' + deltaText(tot.expense, ptot.expense, 'خرج') + '</div>' : '')
      + '</div>';

    html += '<div class="daycard' + (pendToday ? ' pending' : '') + '">'
      + '<div><div class="dc-title">دفتر امروز</div>'
      + (today.length
        ? '<div class="dc-vals"><span class="out">' + C.compactNum(todayTot.expense) + ' خرج</span>' + (todayTot.income ? '<span class="in">+ ' + C.compactNum(todayTot.income) + ' ورودی</span>' : '') + '</div>'
        : '<div class="dc-vals dc-empty">هنوز تراکنشی ثبت نشده</div>')
      + '</div>'
      + (today.length
        ? '<button class="btn btn-sm ' + (pendToday ? 'btn-pri' : 'btn-soft') + '" data-a="go-review">' + (pendToday ? 'مرور ' + C.nf(pendToday) + ' مورد' : 'مرور امروز') + '</button>'
        : '<button class="btn btn-sm btn-soft" data-a="tab" data-tab="add">ثبت پیامک</button>')
      + '</div>';
    if (pendAll > pendToday) html += '<button class="pending-line" data-a="go-pending">' + C.nf(pendAll - pendToday) + ' تراکنش از روزهای قبل هنوز دسته‌بندی نشده — مرور</button>';

    /* نمودار ۷ روز اخیر */
    var dn0 = C.jalaliDayNum(curP.jy, curP.jm, curP.jd);
    var dayStart = C.jalaliToTs(curP.jy, curP.jm, curP.jd, 0, 0);
    var WL = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'];
    var days = [], max = 0, weekSum = 0;
    for (var i = 6; i >= 0; i--) {
      var s0 = dayStart - i * 86400000, e0 = s0 + 86400000, sum = 0;
      S.tx.forEach(function (t) { if (t.type === 'expense' && t.ts >= s0 && t.ts < e0) sum += t.amount; });
      days.push({ sum: sum, l: WL[(((dn0 - i + 4) % 7) + 7) % 7], today: i === 0 });
      if (sum > max) max = sum; weekSum += sum;
    }
    html += '<div class="card"><div class="card-head"><span class="card-title">خرج ۷ روز اخیر</span><span class="card-sub">' + C.compactNum(weekSum) + ' تومان</span></div><div class="bars">'
      + days.map(function (d) {
        var h = max && d.sum ? Math.max(6, Math.round(d.sum / max * 100)) : 4;
        return '<div class="bcol' + (d.today ? ' today' : '') + '" title="' + C.money(d.sum) + '"><div class="btrack"><div class="bbar" style="height:' + h + '%' + (d.sum ? '' : ';opacity:.18') + '"></div></div><span class="bl">' + d.l + '</span></div>';
      }).join('') + '</div></div>';

    /* دسته‌ها */
    var ct = catTotals(list, 'expense');
    html += '<div class="sec-head"><span class="sec-title">هزینه بر اساس دسته</span><button class="sec-link" data-a="tab" data-tab="report">گزارش کامل</button></div>';
    if (!ct.length) html += '<div class="card empty-mini">این ماه هنوز هزینه‌ای ثبت نشده.</div>';
    else {
      html += '<div class="card">' + ct.slice(0, 5).map(function (r) {
        var pct = tot.expense ? Math.round(r.total / tot.expense * 100) : 0;
        return '<div class="cat-row"><span class="cat-ic" style="background:' + softHex(r.c.color) + '">' + r.c.emoji + '</span>'
          + '<div class="cat-main"><div class="cat-name"><span>' + esc(r.c.name) + '</span><span class="amt">' + C.nf(r.total) + '</span></div>'
          + '<div class="cat-bar"><i style="width:' + Math.max(3, pct) + '%;background:' + r.c.color + '"></i></div>'
          + '<div class="cat-meta">' + C.nf(pct) + '٪ از خرج ماه</div></div></div>';
      }).join('') + (ct.length > 5 ? '<div class="cat-more">و ' + C.nf(ct.length - 5) + ' دسته‌ی دیگر</div>' : '') + '</div>';
    }

    var recent = S.tx.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 5);
    html += '<div class="sec-head"><span class="sec-title">آخرین تراکنش‌ها</span><button class="sec-link" data-a="tab" data-tab="tx">همه</button></div>';
    html += '<div class="card">' + recent.map(txRowHtml).join('') + '</div>';
    html += '<div class="foot-note">همه‌ی داده‌ها فقط روی همین گوشی ذخیره می‌شود 🔒</div>';
    return html;
  }

  function deltaText(curV, prevV, word) {
    if (!prevV) return '';
    var d = (curV - prevV) / prevV * 100;
    if (Math.abs(d) < 1) return 'مثل ماه قبل';
    var up = d > 0;
    return (up ? '▲ ' : '▼ ') + C.nf(Math.abs(Math.round(d))) + '٪ ' + (up ? 'بیشتر' : 'کمتر') + ' از ماه قبل';
  }

  function welcomeHtml() {
    return '<div class="welcome">'
      + '<div class="w-emoji">👋</div>'
      + '<h2>سلام! این دفتر خرج شخصی شماست</h2>'
      + '<p>پیامک بانکی را بچسبان یا از منوی «اشتراک‌گذاری» گوشی به همین برنامه بفرست؛ خودش مبلغ، کارت، بانک و دسته را درمی‌آورد. هر روز هم یک مرور کوتاه داریم تا خرج‌ها را خودت تأیید کنی.</p>'
      + '<button class="btn btn-pri" data-a="tab" data-tab="add">ثبت اولین پیامک</button>'
      + '<button class="btn btn-ghost" data-a="demo">دیدن با داده نمونه</button>'
      + '</div>'
      + '<div class="card"><div class="card-title" style="margin-bottom:8px">چطور کار می‌کند؟</div>'
      + '<div class="set-row"><span class="cat-ic" style="background:#e6f7f0">💬</span><div class="grow"><div class="t">۱. پیامک را بده</div><div class="s">متن پیامک بانکی را بچسبان یا به برنامه Share کن</div></div></div>'
      + '<div class="set-row"><span class="cat-ic" style="background:#fef3c7">🧠</span><div class="grow"><div class="t">۲. برنامه می‌خواند</div><div class="s">مبلغ، ورودی/خروجی، مانده، کارت و دسته‌ی پیشنهادی</div></div></div>'
      + '<div class="set-row"><span class="cat-ic" style="background:#e0e7ff">✅</span><div class="grow"><div class="t">۳. تو تأیید می‌کنی</div><div class="s">هر روز چند لمس؛ گزارش ماهانه خودش ساخته می‌شود</div></div></div>'
      + '</div>'
      + '<div class="foot-note">هیچ داده‌ای به سرور فرستاده نمی‌شود؛ همه‌چیز در همین مرورگر است 🔒</div>';
  }

  /* ================= ثبت ================= */
  function addHtml() {
    var seg = '<div class="seg" style="margin-bottom:14px">'
      + '<button data-a="add-tab" data-t="sms" class="' + (ui.addTab === 'sms' ? 'on' : '') + '">از پیامک</button>'
      + '<button data-a="add-tab" data-t="manual" class="' + (ui.addTab === 'manual' ? 'on' : '') + '">دستی</button></div>';
    if (ui.addTab === 'sms') {
      return seg
        + '<div class="card">'
        + '<div class="field"><label for="smsInput">متن پیامک بانکی</label>'
        + '<textarea id="smsInput" class="input" rows="6" placeholder="اینجا بچسبان… مثلاً:&#10;بانک ملت&#10;برداشت: ۲,۴۵۰,۰۰۰ ریال&#10;کارت: ۶۱۰۴****۱۲۳۴&#10;مانده: ۲۸,۷۰۰,۰۰۰ ریال">' + esc(ui.shareText || '') + '</textarea></div>'
        + '<div class="hint">چند پیامک را با یک خط خالی پشت سر هم بچسبان. پیامک‌های «رمز پویا» نادیده گرفته می‌شوند.</div>'
        + '<button class="btn btn-pri btn-block" data-a="parse-sms" style="margin-top:12px"><svg class="ic"><use href="#i-sms"/></svg> خواندن و افزودن</button>'
        + '</div>'
        + '<div class="card"><details class="guide"><summary>چطور پیامک را سریع‌تر بفرستم؟</summary><div class="gd"><ul>'
        + '<li>در برنامه‌ی پیامک گوشی، پیام بانک را نگه دار → «اشتراک‌گذاری» → «هوشا مالی». (بعد از نصب روی صفحه‌ی اصلی فعال می‌شود.)</li>'
        + '<li>یا متن پیام را کپی کن و همین بالا بچسبان.</li>'
        + '<li>پیامک‌های حاوی عدد را می‌توانی یکی‌یکی هم بفرستی؛ برنامه تکراری‌ها را تشخیص نمی‌دهد پس هر پیامک را یک‌بار بفرست.</li>'
        + '</ul></div></details></div>';
    }
    var chips = cats().map(function (c) {
      var hide = c.type !== ui.mType && !(c.type === 'transfer' && ui.mType !== 'transfer');
      return '<button class="chip' + (ui.mCat === c.id ? ' sel' : '') + '" data-a="m-cat" data-cat="' + c.id + '"' + (hide ? ' hidden' : '') + '>' + c.emoji + ' ' + esc(c.name) + '</button>';
    }).join('');
    return seg
      + '<div class="card">'
      + '<div class="field"><label for="mAmount">مبلغ (تومان)</label><input id="mAmount" class="input" inputmode="numeric" placeholder="مثلاً ۲۵۰۰۰۰"></div>'
      + '<div class="field"><label>نوع</label><div class="seg" id="mTypeSeg">'
      + ['expense:هزینه', 'income:درآمد', 'transfer:انتقال'].map(function (x) { var k = x.split(':')[0]; return '<button data-a="m-type" data-type="' + k + '" class="' + (ui.mType === k ? 'on' : '') + '">' + x.split(':')[1] + '</button>'; }).join('')
      + '</div></div>'
      + '<div class="field"><label>دسته</label><div class="chips wrap" id="mCats">' + chips + '</div></div>'
      + '<div class="field"><label for="mDesc">شرح (اختیاری)</label><input id="mDesc" class="input" placeholder="مثلاً ناهار، تاکسی، حقوق"></div>'
      + '<div class="field"><label for="mDate">تاریخ</label><input id="mDate" class="input" type="date" value="' + tsToDateInput(Date.now()) + '"></div>'
      + '<button class="btn btn-pri btn-block" data-a="manual-add">ثبت تراکنش</button>'
      + '</div>';
  }

  function buildTxFromSMS(t) {
    var s = C.suggestCategory(t, cats(), S.rules);
    return {
      id: uid(), amount: t.amount, type: t.type, desc: t.desc, bank: t.bank || '', card: t.card || '',
      balance: t.balance != null ? t.balance : null, ts: t.ts, raw: t.raw || '',
      cat: s.cat, sug: s.why, ok: false, src: 'sms', createdAt: Date.now()
    };
  }

  function handleParse() {
    var el = $('#smsInput');
    var txt = (el ? el.value : '') || ui.shareText || '';
    ui.shareText = '';
    var blocks = C.splitMessages(txt);
    if (!blocks.length) { toast('متنی برای خواندن نیست'); return; }
    var added = [], skipped = [];
    blocks.forEach(function (b) {
      var res = C.parseSMS(b, Date.now());
      if (!res.ok) { skipped.push(res.reason); return; }
      var tx = buildTxFromSMS(res.tx);
      S.tx.push(tx); added.push(tx.id);
    });
    if (!added.length) {
      if (skipped.indexOf('otp') !== -1) toast('این پیامک رمز پویا / کد تایید است، تراکنش نیست');
      else toast('مبلغ یا تراکنشی در متن پیدا نشد');
      return;
    }
    save();
    if (el) el.value = '';
    toast(C.nf(added.length) + ' تراکنش اضافه شد؛ حالا دسته‌ها را تأیید کن');
    openReview({ ids: added, title: added.length === 1 ? 'تراکنش تازه' : 'تراکنش‌های تازه' });
  }

  function handleManualAdd() {
    var amount = C.toNumber($('#mAmount') ? $('#mAmount').value : '');
    if (!(amount > 0)) { toast('مبلغ را درست وارد کن'); return; }
    var desc = (($('#mDesc') || {}).value || '').trim();
    var type = ui.mType;
    if (!desc) desc = type === 'income' ? 'درآمد دستی' : type === 'transfer' ? 'انتقال دستی' : 'خرید دستی';
    var ts = dateInputToTs(($('#mDate') || {}).value);
    var catId = ui.mCat;
    if (catId && catById(catId)) {
      var cc = catById(catId);
      if (cc.type !== type && !(cc.type === 'transfer' && type !== 'transfer')) catId = null;
    }
    var s = catId ? { cat: catId, why: 'manual' } : C.suggestCategory({ type: type, desc: desc, raw: desc, bank: '' }, cats(), S.rules);
    var tx = {
      id: uid(), amount: amount, type: type, desc: desc, bank: '', card: '', balance: null, ts: ts, raw: '',
      cat: s.cat, sug: s.why, ok: true, src: 'manual', createdAt: Date.now()
    };
    S.tx.push(tx); learn(tx); save();
    ui.mCat = null;
    toast('ثبت شد ✓');
    ui.tab = 'tx'; render();
  }

  function learn(t) {
    if (!t || !t.cat || C.isGenericDesc(t.desc)) return;
    var k = C.descKey(t.desc);
    if (k) S.rules[k] = t.cat;
  }

  /* ================= مرور و دسته‌بندی ================= */
  function openReview(opts) {
    var now = Date.now(), ids = null, title = 'مرور تراکنش‌ها';
    if (opts && opts.ids) { ids = opts.ids.slice(); title = opts.title || 'تراکنش‌های تازه'; }
    else if (opts && opts.mode === 'pending') {
      ids = S.tx.filter(function (t) { return !t.ok; }).sort(function (a, b) { return a.ts - b.ts; }).map(function (t) { return t.id; });
      title = 'دسته‌بندی‌های مانده';
    } else {
      var tk = C.dateKey(now);
      var today = S.tx.filter(function (t) { return C.dateKey(t.ts) === tk; });
      if (today.length) { ids = today.map(function (t) { return t.id; }); title = 'مرور امروز'; }
      else {
        var pend = S.tx.filter(function (t) { return !t.ok; }).sort(function (a, b) { return a.ts - b.ts; });
        if (pend.length) {
          var k = C.dateKey(pend[0].ts);
          ids = S.tx.filter(function (t) { return C.dateKey(t.ts) === k; }).map(function (t) { return t.id; });
          title = 'مرور ' + C.dayLabel(pend[0].ts, now, true);
        }
      }
    }
    if (!ids || !ids.length) { toast('چیزی برای مرور نیست'); return; }
    sheetState = { type: 'review', ids: ids, title: title };
    renderReviewSheet();
  }

  function chipsFor(t) {
    var allowed = t.type === 'transfer'
      ? cats().filter(function (x) { return x.type === 'transfer' || x.type === 'expense'; })
      : cats().filter(function (x) { return x.type === t.type || x.type === 'transfer'; });
    allowed.sort(function (a, b) { return (b.id === t.cat ? 1 : 0) - (a.id === t.cat ? 1 : 0); });
    return allowed;
  }

  function reviewCardHtml(t) {
    var c = catOf(t);
    var chips = chipsFor(t).map(function (x) {
      var cls = 'chip' + (t.cat === x.id ? (t.ok ? ' sel' : ' sug') : '');
      return '<button class="' + cls + '" data-a="pick-cat" data-id="' + t.id + '" data-cat="' + x.id + '">' + x.emoji + ' ' + esc(x.name) + '</button>';
    }).join('');
    var meta = (t.type === 'income' ? 'ورودی' : t.type === 'transfer' ? 'انتقال' : 'هزینه') + ' · ' + C.dayLabel(t.ts, null, true) + ' ' + hmFa(t.ts);
    if (t.card) meta += ' · کارت ' + faDigits(t.card);
    if (t.bank) meta += ' · ' + esc(t.bank);
    return '<div class="rv-card' + (t.ok ? ' done' : '') + '">'
      + '<div class="rv-top"><span class="cat-ic" style="background:' + softHex(c.color) + '">' + c.emoji + '</span>'
      + '<div class="rv-mid"><div class="rv-desc">' + esc(t.desc || 'تراکنش') + '</div><div class="rv-meta">' + meta + '</div></div>'
      + '<div class="rv-amt ' + t.type + '">' + (t.type === 'income' ? '+' : '') + C.nf(t.amount) + '</div></div>'
      + '<div class="chips">' + chips + '</div>'
      + (t.ok ? '' : '<div class="rv-hint">' + (t.sug === 'default' ? 'دسته را انتخاب کن' : 'پیشنهاد: ' + c.emoji + ' ' + esc(c.name) + ' — رویش بزن تا تأیید شود') + '</div>')
      + '</div>';
  }

  function renderReviewSheet() {
    var st = sheetState; if (!st || st.type !== 'review') return;
    var list = st.ids.map(txById).filter(Boolean);
    if (!list.length) { closeSheet(); return; }
    var tot = sumBy(list);
    var sub = C.nf(list.length) + ' تراکنش';
    var parts = [];
    if (tot.expense) parts.push(C.compactNum(tot.expense) + ' هزینه');
    if (tot.income) parts.push(C.compactNum(tot.income) + ' ورودی');
    if (parts.length) sub += ' · ' + parts.join(' · ');
    var nSug = list.filter(function (t) { return !t.ok && t.sug !== 'default'; }).length;
    var allDone = list.every(function (t) { return t.ok; });
    var html = '<div class="sheet-head"><div><div class="sheet-title">' + esc(st.title) + '</div><div class="sheet-sub">' + sub + '</div></div>'
      + '<button class="icon-btn" data-a="close-sheet" aria-label="بستن"><svg class="ic"><use href="#i-x"/></svg></button></div>'
      + '<div class="sheet-body">' + list.map(reviewCardHtml).join('') + '</div>'
      + '<div class="sheet-foot">' + (nSug
        ? '<button class="btn btn-pri btn-block" data-a="confirm-sug"><svg class="ic"><use href="#i-check"/></svg> تأیید ' + C.nf(nSug) + ' پیشنهاد مطمئن</button>'
        : '<div class="foot-hint">' + (allDone ? 'همه‌ی این تراکنش‌ها دسته‌بندی شدند ✓' : 'برای هر تراکنش یک دسته را بزن') + '</div>')
      + '</div>';
    showSheet(html);
  }

  function pickCat(id, catId) {
    var t = txById(id), c = catById(catId); if (!t || !c) return;
    t.cat = c.id; t.type = c.type; t.ok = true; t.sug = 'user';
    learn(t); save(); renderReviewSheet();
  }

  function confirmSuggestions() {
    var st = sheetState; if (!st || st.type !== 'review') return;
    var n = 0;
    st.ids.forEach(function (id) { var t = txById(id); if (t && !t.ok && t.sug !== 'default') { t.ok = true; learn(t); n++; } });
    save(); renderReviewSheet();
    if (n) toast(C.nf(n) + ' مورد تأیید شد ✓');
  }

  /* ================= ویرایش ================= */
  function editChipsHtml() {
    var e = ui.edit;
    var allowed = e.type === 'transfer'
      ? cats().filter(function (x) { return x.type === 'transfer' || x.type === 'expense'; })
      : cats().filter(function (x) { return x.type === e.type || x.type === 'transfer'; });
    return allowed.map(function (c) {
      return '<button class="chip' + (e.cat === c.id ? ' sel' : '') + '" data-a="e-cat" data-cat="' + c.id + '">' + c.emoji + ' ' + esc(c.name) + '</button>';
    }).join('');
  }

  function openEdit(id) {
    var t = txById(id); if (!t) return;
    ui.edit = { id: id, type: t.type, cat: t.cat };
    sheetState = { type: 'edit', id: id };
    renderEditSheet();
  }

  function renderEditSheet() {
    var t = txById(ui.edit.id); if (!t) { closeSheet(); return; }
    var e = ui.edit;
    var html = '<div class="sheet-head"><div><div class="sheet-title">ویرایش تراکنش</div><div class="sheet-sub">' + C.dayLabel(t.ts, null, true) + ' · ' + hmFa(t.ts) + '</div></div>'
      + '<button class="icon-btn" data-a="close-sheet" aria-label="بستن"><svg class="ic"><use href="#i-x"/></svg></button></div>'
      + '<div class="sheet-body"><div class="card">'
      + '<div class="field"><label for="eAmount">مبلغ (تومان)</label><input id="eAmount" class="input" inputmode="numeric" value="' + t.amount + '"></div>'
      + '<div class="field"><label>نوع</label><div class="seg" id="eTypeSeg">'
      + ['expense:هزینه', 'income:درآمد', 'transfer:انتقال'].map(function (x) { var k = x.split(':')[0]; return '<button data-a="e-type" data-type="' + k + '" class="' + (e.type === k ? 'on' : '') + '">' + x.split(':')[1] + '</button>'; }).join('')
      + '</div></div>'
      + '<div class="field"><label>دسته</label><div class="chips wrap" id="eCats">' + editChipsHtml() + '</div></div>'
      + '<div class="field"><label for="eDesc">شرح</label><input id="eDesc" class="input" value="' + esc(t.desc || '') + '"></div>'
      + '<div class="field"><label for="eDate">تاریخ</label><input id="eDate" class="input" type="date" value="' + tsToDateInput(t.ts) + '"></div>'
      + '</div></div>'
      + '<div class="sheet-foot"><div class="row2"><button class="btn btn-pri" data-a="save-tx">ذخیره تغییرات</button><button class="btn btn-danger" data-a="del-tx">حذف</button></div></div>';
    showSheet(html);
  }

  function saveEdit() {
    var e = ui.edit; if (!e) return;
    var t = txById(e.id); if (!t) return;
    var amount = C.toNumber($('#eAmount').value);
    if (!(amount > 0)) { toast('مبلغ را درست وارد کن'); return; }
    t.amount = amount;
    t.desc = ($('#eDesc').value || '').trim() || t.desc || 'تراکنش';
    t.ts = dateInputToTs($('#eDate').value);
    if (e.cat && catById(e.cat)) { t.cat = e.cat; t.type = catById(e.cat).type; }
    t.ok = true; t.sug = 'user';
    learn(t); save(); closeSheet(); render(); toast('ذخیره شد ✓');
  }

  function deleteTx(id) {
    var i = -1;
    for (var k = 0; k < S.tx.length; k++) if (S.tx[k].id === id) { i = k; break; }
    if (i === -1) return;
    S.tx.splice(i, 1); save(); closeSheet(); render(); toast('حذف شد');
  }

  /* ================= تراکنش‌ها ================= */
  function monthOptions() {
    var set = {}, cur = C.jparts(Date.now());
    set[monthKeyStr(cur)] = cur;
    S.tx.forEach(function (t) { var p = C.jparts(t.ts); set[monthKeyStr(p)] = p; });
    return Object.keys(set).map(function (k) { return set[k]; }).sort(function (a, b) { return (b.jy * 12 + b.jm) - (a.jy * 12 + a.jm); });
  }

  function txFiltered() {
    var list = S.tx.slice();
    if (ui.txSel !== 'all') {
      var pp = ui.txSel.split('-');
      list = list.filter(function (t) { var p = C.jparts(t.ts); return p.jy === +pp[0] && p.jm === +pp[1]; });
    }
    var q = C.normalizeText(ui.txSearch).trim().toLowerCase();
    if (q) {
      list = list.filter(function (t) {
        var hay = C.normalizeText((t.desc || '') + ' ' + (t.raw || '') + ' ' + (t.bank || '') + ' ' + t.amount + ' ' + (t.card || '')).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
    }
    list.sort(function (a, b) { return b.ts - a.ts; });
    return list;
  }

  function txListHtml() {
    var list = txFiltered();
    if (!list.length) return '<div class="card empty-mini">تراکنشی پیدا نشد.</div>';
    var groups = [], curKey = null, g = null;
    list.forEach(function (t) {
      var k = C.dateKey(t.ts);
      if (k !== curKey) { g = { key: k, ts: t.ts, items: [] }; groups.push(g); curKey = k; }
      g.items.push(t);
    });
    return groups.map(function (grp) {
      var tot = sumBy(grp.items);
      var sumParts = [];
      if (tot.expense) sumParts.push('خرج ' + C.compactNum(tot.expense));
      if (tot.income) sumParts.push('ورودی ' + C.compactNum(tot.income));
      return '<div class="day-head"><b>' + C.dayLabel(grp.ts, null, true) + '</b><span class="dh-sum">' + sumParts.join(' · ') + '</span></div>'
        + '<div class="card">' + grp.items.map(txRowHtml).join('') + '</div>';
    }).join('');
  }

  function txSummaryHtml() {
    var list = txFiltered(); var tot = sumBy(list);
    var parts = [C.nf(list.length) + ' تراکنش'];
    if (tot.expense) parts.push('خرج ' + C.compactNum(tot.expense));
    if (tot.income) parts.push('ورودی ' + C.compactNum(tot.income));
    return parts.join(' · ');
  }

  function txHtml() {
    var opts = monthOptions().map(function (p) { return '<option value="' + p.jy + '-' + p.jm + '"' + (ui.txSel === p.jy + '-' + p.jm ? ' selected' : '') + '>' + monthTitle(p) + '</option>'; }).join('');
    return '<div class="card" style="padding:12px 14px">'
      + '<div class="field" style="margin-bottom:10px"><input id="txSearch" class="input" placeholder="جست‌وجو در شرح، مبلغ، بانک…" value="' + esc(ui.txSearch) + '"></div>'
      + '<select id="txMonth" class="input"><option value="all"' + (ui.txSel === 'all' ? ' selected' : '') + '>همه‌ی ماه‌ها</option>' + opts + '</select>'
      + '<div class="hint" id="txSummary">' + txSummaryHtml() + '</div>'
      + '</div>'
      + '<div id="txList">' + txListHtml() + '</div>'
      + '<div class="foot-note">برای ویرایش یا حذف، روی تراکنش بزن.</div>';
  }

  /* ================= گزارش ================= */
  function donutHtml(rows, total) {
    if (!total || !rows.length) return '<div class="donut empty"><div class="donut-hole"><b>۰</b><small>تومان</small></div></div>';
    var acc = 0, stops = [];
    rows.forEach(function (r, i) {
      var start = acc / total * 100; acc += r.total;
      var end = i === rows.length - 1 ? 100 : acc / total * 100;
      stops.push(r.c.color + ' ' + start.toFixed(2) + '% ' + end.toFixed(2) + '%');
    });
    var cn = C.compactNum(total).split(' ');
    return '<div class="donut" style="background:conic-gradient(' + stops.join(',') + ')"><div class="donut-hole"><b>' + cn[0] + '</b><small>' + (cn[1] || 'تومان') + '</small></div></div>';
  }

  function reportHtml() {
    var p = ui.month, list = monthList(p), tot = sumBy(list);
    var prevP = C.shiftMonth(p, -1), prevList = monthList(prevP), ptot = sumBy(prevList);
    var curP = C.jparts(Date.now());
    var isCur = p.jy === curP.jy && p.jm === curP.jm;
    var days = C.daysInJMonth(p.jy, p.jm);
    var elapsed = isCur ? Math.min(days, curP.jd) : days;
    var avg = tot.expense / Math.max(1, elapsed);
    var ct = catTotals(list, 'expense');
    var prevMap = {}; catTotals(prevList, 'expense').forEach(function (r) { prevMap[r.id] = r.total; });

    var html = monthBar(p);
    html += '<div class="card">'
      + '<div class="sum-grid">'
      + '<div class="sum-box"><span class="sk">هزینه</span><span class="sv">' + C.compactNum(tot.expense) + '</span></div>'
      + '<div class="sum-box"><span class="sk">ورودی</span><span class="sv income">' + C.compactNum(tot.income) + '</span></div>'
      + '<div class="sum-box"><span class="sk">تراز</span><span class="sv">' + (tot.income - tot.expense < 0 ? '−' : '') + C.compactNum(Math.abs(tot.income - tot.expense)) + '</span></div>'
      + '</div>'
      + '<div style="margin-top:10px">'
      + (ptot.expense ? '<div class="stat-line"><span>مقایسه‌ی هزینه با ماه قبل</span><b>' + deltaText(tot.expense, ptot.expense) + '</b></div>' : '')
      + '<div class="stat-line"><span>میانگین خرج روزانه</span><b>' + C.money(Math.round(avg)) + '</b></div>'
      + '<div class="stat-line"><span>روزهای سپری‌شده</span><b>' + C.nf(elapsed) + ' روز</b></div>'
      + (tot.transfer ? '<div class="stat-line"><span>انتقال بین حساب‌ها (جدا از جمع)</span><b>' + C.money(tot.transfer) + '</b></div>' : '')
      + '</div></div>';

    html += '<div class="sec-head"><span class="sec-title">سهم دسته‌ها از هزینه</span></div>';
    if (!ct.length) html += '<div class="card empty-mini">در این ماه هزینه‌ای ثبت نشده.</div>';
    else {
      html += '<div class="card"><div class="donut-wrap">' + donutHtml(ct, tot.expense) + '<div class="legend">'
        + ct.slice(0, 6).map(function (r) {
          var pct = tot.expense ? Math.round(r.total / tot.expense * 100) : 0;
          return '<div class="lg-row"><span class="lg-dot" style="background:' + r.c.color + '"></span><span class="lg-name">' + r.c.emoji + ' ' + esc(r.c.name) + '</span><span class="lg-val">' + C.nf(pct) + '٪</span></div>';
        }).join('')
        + (ct.length > 6 ? '<div class="lg-row"><span class="lg-name" style="color:var(--muted)">و ' + C.nf(ct.length - 6) + ' دسته‌ی دیگر…</span></div>' : '')
        + '</div></div></div>';
    }

    if (ct.length) {
      html += '<div class="sec-head"><span class="sec-title">جزئیات دسته‌ها</span><span class="card-sub">مقایسه با ' + C.faMonthName(prevP.jm) + '</span></div>';
      html += '<div class="card">' + ct.map(function (r) {
        var pv = prevMap[r.id] || 0;
        var dcls = 'flat', dtxt = 'جدید';
        if (pv) {
          var d = Math.round((r.total - pv) / pv * 100);
          if (Math.abs(d) < 1) { dtxt = 'مثل ماه قبل'; }
          else if (d > 0) { dcls = 'up'; dtxt = '▲ ' + C.nf(d) + '٪'; }
          else { dcls = 'down'; dtxt = '▼ ' + C.nf(-d) + '٪'; }
        }
        var pct = tot.expense ? Math.round(r.total / tot.expense * 100) : 0;
        return '<div class="cat-row"><span class="cat-ic" style="background:' + softHex(r.c.color) + '">' + r.c.emoji + '</span>'
          + '<div class="cat-main"><div class="cat-name"><span>' + esc(r.c.name) + '</span><span class="amt">' + C.nf(r.total) + '</span></div>'
          + '<div class="cat-bar"><i style="width:' + Math.max(3, pct) + '%;background:' + r.c.color + '"></i></div>'
          + '<div class="cat-meta">' + C.nf(pct) + '٪ · ماه قبل: ' + (pv ? C.nf(pv) : '—') + '</div></div>'
          + '<div class="cmp"><span class="delta ' + dcls + '">' + dtxt + '</span></div></div>';
      }).join('') + '</div>';
    }

    var mm = {};
    list.forEach(function (t) {
      if (t.type !== 'expense' || C.isGenericDesc(t.desc)) return;
      var k = t.desc;
      if (!mm[k]) mm[k] = { name: k, total: 0, n: 0 };
      mm[k].total += t.amount; mm[k].n++;
    });
    var merch = Object.keys(mm).map(function (k) { return mm[k]; }).sort(function (a, b) { return b.total - a.total; }).slice(0, 6);
    if (merch.length) {
      html += '<div class="sec-head"><span class="sec-title">بیشترین فروشنده‌ها</span></div><div class="card">'
        + merch.map(function (m, i) {
          return '<div class="set-row"><span class="cat-ic" style="background:var(--surface2)">' + C.nf(i + 1) + '</span><div class="grow"><div class="t">' + esc(m.name) + '</div><div class="s">' + C.nf(m.n) + ' تراکنش</div></div><b style="font-size:12.5px">' + C.nf(m.total) + '</b></div>';
        }).join('') + '</div>';
    }

    html += '<div class="btn-col" style="margin-bottom:16px"><button class="btn btn-ghost btn-block" data-a="export-csv"><svg class="ic"><use href="#i-download"/></svg> خروجی CSV برای اکسل</button></div>';
    return html;
  }

  /* ================= تنظیمات ================= */
  function settingsHtml() {
    var h = '<div class="sec-head" style="margin-top:4px"><span class="sec-title">دسته‌بندی‌ها</span><span class="card-sub">' + C.nf(cats().length) + ' دسته</span></div>';
    h += '<div class="card">';
    cats().forEach(function (c) {
      var isCustom = S.customCats.some(function (x) { return x.id === c.id; });
      h += '<div class="set-row"><span class="cat-ic" style="background:' + softHex(c.color) + '">' + c.emoji + '</span>'
        + '<div class="grow"><div class="t">' + esc(c.name) + '</div><div class="s">' + typeName(c.type) + '</div></div>'
        + (isCustom ? '<button class="mini-x" data-a="del-cat" data-id="' + c.id + '" aria-label="حذف دسته"><svg class="ic"><use href="#i-trash"/></svg></button>' : '')
        + '</div>';
    });
    h += '<div class="add-cat">'
      + '<input id="catName" class="input name" placeholder="نام دسته‌ی جدید (مثلاً حیوان خانگی)">'
      + '<input id="catEmoji" class="input emoji-in" maxlength="4" placeholder="🐾">'
      + '<select id="catType" class="input"><option value="expense">هزینه</option><option value="income">درآمد</option></select>'
      + '<button class="btn btn-soft" data-a="add-cat">افزودن</button>'
      + '</div></div>';

    var rk = Object.keys(S.rules);
    h += '<div class="sec-head"><span class="sec-title">قواعد یادگرفته‌شده</span><span class="card-sub">' + C.nf(rk.length) + '</span></div>';
    if (!rk.length) h += '<div class="card empty-mini">هنوز چیزی یاد نگرفته‌ام. وقتی تراکنش‌ها را دسته‌بندی کنی، نام فروشنده را به همان دسته وصل می‌کنم تا دفعه‌ی بعد خودکار باشد.</div>';
    else {
      h += '<div class="card">' + rk.map(function (k) {
        var c = catById(S.rules[k]);
        return '<div class="set-row"><div class="grow"><div class="t">' + esc(k) + '</div><div class="s">← ' + (c ? c.emoji + ' ' + esc(c.name) : '—') + '</div></div>'
          + '<button class="mini-x" data-a="del-rule" data-key="' + esc(k) + '" aria-label="حذف قاعده"><svg class="ic"><use href="#i-x"/></svg></button></div>';
      }).join('') + '</div>';
    }

    h += '<div class="sec-head"><span class="sec-title">پشتیبان‌گیری</span></div>'
      + '<div class="card"><div class="hint" style="margin-top:0">داده‌ها فقط روی همین گوشی است. اگر حافظه‌ی مرورگر پاک شود از بین می‌رود؛ پس هر چند وقت یک‌بار پشتیبان بگیر.</div>'
      + '<div class="btn-col">'
      + '<button class="btn btn-soft" data-a="export-json"><svg class="ic"><use href="#i-download"/></svg> دانلود فایل پشتیبان</button>'
      + '<button class="btn btn-ghost" data-a="share-backup"><svg class="ic"><use href="#i-share"/></svg> اشتراک‌گذاری پشتیبان</button>'
      + '<button class="btn btn-ghost" data-a="import-json"><svg class="ic"><use href="#i-upload"/></svg> بازیابی از فایل پشتیبان</button>'
      + '</div></div>';

    if (S.tx.some(function (t) { return t.demo; })) {
      h += '<div class="card"><div class="set-row" style="padding-top:0"><div class="grow"><div class="t">داده‌های نمونه</div><div class="s">برای تست اضافه شده‌اند</div></div><button class="btn btn-soft btn-sm" data-a="del-demo">حذف نمونه‌ها</button></div></div>';
    } else {
      h += '<div class="card"><div class="set-row" style="padding-top:0"><div class="grow"><div class="t">داده‌ی نمونه</div><div class="s">برای دیدن ظاهر برنامه با چند تراکنش آزمایشی</div></div><button class="btn btn-soft btn-sm" data-a="demo">افزودن</button></div></div>';
    }

    h += '<div class="sec-head"><span class="sec-title">راهنما</span></div><div class="card">'
      + '<details class="guide"><summary>نصب روی صفحه‌ی اصلی گوشی</summary><div class="gd">در کروم سامسونگ یا Chrome، منوی سه‌خط (⋮) → «Install app» یا «افزودن به صفحه‌ی اصلی». بعد از نصب، برنامه تمام‌صفحه و آفلاین کار می‌کند و در منوی «اشتراک‌گذاری» پیامک‌ها هم می‌آید.</div></details>'
      + '<hr style="border:0;border-top:1px solid var(--line);margin:10px 0">'
      + '<details class="guide"><summary>فرستادن پیامک بانکی به برنامه</summary><div class="gd"><ul><li>در برنامه‌ی پیامک، پیام بانک را لمس و نگه دار → «اشتراک‌گذاری» → «هوشا مالی».</li><li>اگر گزینه‌ی اشتراک‌گذاری نبود، متن پیام را کپی کن و در تب «ثبت» بچسبان.</li><li>پیامک‌های رمز پویا و کد تایید خودکار نادیده گرفته می‌شوند.</li></ul></div></details>'
      + '<hr style="border:0;border-top:1px solid var(--line);margin:10px 0">'
      + '<details class="guide"><summary>حریم خصوصی</summary><div class="gd">هیچ اطلاعاتی به اینترنت فرستاده نمی‌شود و حساب کاربری هم لازم نیست. پیامک‌ها فقط در همین مرورگر و روی همین گوشی پردازش و ذخیره می‌شوند. متن پیامک‌ها ذخیره می‌شود تا بعداً بتوانی جست‌وجو کنی؛ با «پاک کردن همه‌ی داده‌ها» همه چیز حذف می‌شود.</div></details>'
      + '</div>';

    h += '<button class="btn btn-danger btn-block" data-a="clear-all"><svg class="ic"><use href="#i-trash"/></svg> پاک کردن همه‌ی داده‌ها</button>'
      + '<div class="foot-note">هوشا مالی · نسخه‌ی ۱٫۰ · مخصوص استفاده‌ی شخصی</div>';
    return h;
  }

  /* ================= پشتیبان، خروجی، نمونه ================= */
  function download(name, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 800);
  }
  function backupObj() { return { app: 'hoosha-finance', v: 1, exportedAt: new Date().toISOString(), state: S }; }
  function exportJson() {
    download('hoosha-finance-backup-' + C.dateKey(Date.now()) + '.json', JSON.stringify(backupObj(), null, 1), 'application/json');
    toast('فایل پشتیبان دانلود شد');
  }
  function shareBackup() {
    var json = JSON.stringify(backupObj(), null, 1);
    try {
      var file = new File([json], 'hoosha-finance-backup.json', { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'پشتیبان هوشا مالی' }).catch(function () {});
        return;
      }
    } catch (e) {}
    download('hoosha-finance-backup.json', json, 'application/json');
    toast('فایل پشتیبان دانلود شد');
  }
  function importFromFile(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var o = JSON.parse(fr.result);
        var st = fixState(o.state || o);
        if (!Array.isArray(st.tx)) throw new Error('bad');
        ask('بازیابی پشتیبان', 'داده‌های فعلی با این پشتیبان جایگزین شود؟ (' + C.nf(st.tx.length) + ' تراکنش)', 'بازیابی کن', function () {
          S = st; save(); ui.tab = 'home'; ui.month = C.monthKeyOf(Date.now()); render(); toast('پشتیبان بازیابی شد ✓');
        });
      } catch (e) { toast('فایل پشتیبان معتبر نیست'); }
    };
    fr.readAsText(file);
  }
  function exportCsv() {
    var rows = [['تاریخ شمسی', 'ساعت', 'نوع', 'دسته', 'مبلغ (تومان)', 'شرح', 'کارت', 'بانک', 'تأییدشده']];
    S.tx.slice().sort(function (a, b) { return a.ts - b.ts; }).forEach(function (t) {
      var p = C.jparts(t.ts), c = catOf(t);
      rows.push([p.jy + '/' + p.jm + '/' + p.jd, hm(t.ts), typeName(t.type), c.name, String(t.amount), t.desc || '', t.card || '', t.bank || '', t.ok ? 'بله' : 'خیر']);
    });
    var csv = '\uFEFF' + rows.map(function (r) { return r.map(function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    download('hoosha-finance-' + C.dateKey(Date.now()) + '.csv', csv, 'text/csv;charset=utf-8');
    toast('خروجی CSV آماده شد');
  }

  var DEMO = [
    [0, 8, 30, 'expense', 'transport', 68000, 'اسنپ'],
    [0, 9, 10, 'expense', 'food', 145000, 'سوپرمارکت افق کوروش'],
    [0, 12, 45, 'expense', 'cafe', 210000, 'کافه نرگس'],
    [1, 8, 20, 'expense', 'transport', 52000, 'تپسی'],
    [1, 11, 0, 'expense', 'food', 320000, 'فروشگاه رفاه'],
    [1, 19, 15, 'expense', 'bills', 120000, 'قبض برق'],
    [2, 9, 0, 'income', 'salary', 25000000, 'واریز حقوق'],
    [2, 13, 30, 'expense', 'shopping', 890000, 'دیجی‌کالا'],
    [2, 21, 0, 'expense', 'cafe', 185000, 'اسنپ فود'],
    [3, 10, 0, 'expense', 'health', 96000, 'داروخانه'],
    [4, 8, 0, 'expense', 'transport', 95000, 'اسنپ'],
    [4, 18, 0, 'expense', 'food', 210000, 'سوپرمارکت شهروند'],
    [5, 14, 0, 'expense', 'fun', 150000, 'سینما'],
    [6, 9, 30, 'expense', 'bills', 200000, 'بسته اینترنت ایرانسل'],
    [7, 12, 0, 'expense', 'cafe', 240000, 'رستوران سنتی'],
    [8, 17, 0, 'expense', 'shopping', 430000, 'پوشاک'],
    [9, 10, 0, 'transfer', 'transfer', 5000000, 'انتقال بین حساب‌های خودم'],
    [10, 9, 0, 'expense', 'installment', 1850000, 'قسط وام'],
    [11, 10, 0, 'expense', 'home', 850000, 'شارژ ساختمان'],
    [12, 9, 0, 'expense', 'education', 1200000, 'شهریه'],
    [13, 11, 0, 'expense', 'savings', 3000000, 'خرید طلا'],
    [15, 16, 0, 'expense', 'cash', 500000, 'برداشت نقدی'],
    [16, 10, 0, 'income', 'gift', 500000, 'هدیه'],
    [18, 12, 0, 'expense', 'food', 410000, 'فروشگاه رفاه'],
    [20, 13, 0, 'income', 'refund', 35000, 'برگشت وجه'],
    [22, 10, 0, 'expense', 'health', 250000, 'دندان‌پزشک'],
    [25, 17, 0, 'expense', 'fun', 600000, 'استخر و باشگاه'],
    [28, 9, 0, 'income', 'business', 4000000, 'تسویه درگاه'],
    [30, 10, 0, 'expense', 'bills', 95000, 'خرید شارژ همراه اول']
  ];
  function addDemo() {
    if (S.tx.some(function (t) { return t.demo; })) { toast('داده نمونه از قبل هست'); return; }
    var now = Date.now(), p = C.jparts(now), start = C.jalaliToTs(p.jy, p.jm, p.jd, 0, 0);
    DEMO.forEach(function (d) {
      var ts = start - d[0] * 86400000 + (d[1] * 60 + d[2]) * 60000;
      S.tx.push({
        id: uid(), amount: d[5], type: d[3], desc: d[6], bank: '', card: '1234', balance: null, ts: ts, raw: '',
        cat: d[4], sug: 'keyword', ok: d[0] > 0, src: 'demo', demo: true, createdAt: now
      });
    });
    save(); ui.tab = 'home'; ui.month = C.monthKeyOf(now); render(); toast('داده نمونه اضافه شد — امروز را مرور کن');
  }
  function delDemo() { S.tx = S.tx.filter(function (t) { return !t.demo; }); save(); render(); toast('داده‌های نمونه حذف شد'); }

  function addCustomCat() {
    var name = (($('#catName') || {}).value || '').trim();
    var emoji = (($('#catEmoji') || {}).value || '').trim() || '🏷️';
    var type = (($('#catType') || {}).value || 'expense');
    if (name.length < 2) { toast('اسم دسته را بنویس'); return; }
    if (cats().some(function (c) { return c.name === name; })) { toast('این دسته از قبل هست'); return; }
    var palette = ['#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6', '#14b8a6', '#f97316', '#ec4899', '#6366f1', '#a855f7', '#0ea5e9', '#84cc16', '#10b981', '#eab308'];
    S.customCats.push({ id: 'c_' + uid().slice(-6), name: name, emoji: emoji, type: type, color: palette[S.customCats.length % palette.length], kw: [], custom: true });
    save(); render(); toast('دسته اضافه شد ✓');
  }
  function delCustomCat(id) {
    S.customCats = S.customCats.filter(function (c) { return c.id !== id; });
    S.tx.forEach(function (t) { if (t.cat === id) t.cat = t.type === 'income' ? 'income_other' : 'misc'; });
    Object.keys(S.rules).forEach(function (k) { if (S.rules[k] === id) delete S.rules[k]; });
    save(); render(); toast('دسته حذف شد');
  }
  function clearAll() { S = freshState(); save(); closeSheet(); ui.tab = 'home'; ui.month = C.monthKeyOf(Date.now()); render(); toast('همه‌ی داده‌ها پاک شد'); }

  /* ================= رویدادها ================= */
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-a]') : null;
    if (!el) return;
    var a = el.dataset.a;
    if (a === 'tab') { ui.tab = el.dataset.tab; render(); return; }
    if (a === 'm-prev') { ui.month = C.shiftMonth(ui.month, -1); render(); return; }
    if (a === 'm-next') { ui.month = C.shiftMonth(ui.month, 1); render(); return; }
    if (a === 'go-review') { openReview(null); return; }
    if (a === 'go-pending') { openReview({ mode: 'pending' }); return; }
    if (a === 'close-sheet') { var wasOpen = sheetState && sheetState.type !== 'ask'; closeSheet(); if (wasOpen) render(false); return; }
    if (a === 'ask-ok') { var cb = sheetState && sheetState.cb; closeSheet(); if (cb) cb(); return; }
    if (a === 'parse-sms') { handleParse(); return; }
    if (a === 'add-tab') { ui.addTab = el.dataset.t; render(); return; }
    if (a === 'm-type') {
      ui.mType = el.dataset.type;
      $$('#mTypeSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.type === ui.mType); });
      var cur = ui.mCat ? catById(ui.mCat) : null;
      if (cur && cur.type !== ui.mType && !(cur.type === 'transfer' && ui.mType !== 'transfer')) ui.mCat = null;
      $$('#mCats .chip').forEach(function (ch) {
        var c = catById(ch.dataset.cat);
        var hide = c.type !== ui.mType && !(c.type === 'transfer' && ui.mType !== 'transfer');
        ch.hidden = hide;
        ch.classList.toggle('sel', ch.dataset.cat === ui.mCat);
      });
      return;
    }
    if (a === 'm-cat') {
      ui.mCat = (ui.mCat === el.dataset.cat) ? null : el.dataset.cat;
      $$('#mCats .chip').forEach(function (ch) { ch.classList.toggle('sel', ch.dataset.cat === ui.mCat); });
      return;
    }
    if (a === 'manual-add') { handleManualAdd(); return; }
    if (a === 'pick-cat') { pickCat(el.dataset.id, el.dataset.cat); return; }
    if (a === 'confirm-sug') { confirmSuggestions(); return; }
    if (a === 'open-tx') { openEdit(el.dataset.id); return; }
    if (a === 'e-type') {
      var ed = ui.edit; if (!ed) return;
      ed.type = el.dataset.type;
      var curc = ed.cat ? catById(ed.cat) : null;
      if (curc && curc.type !== ed.type && !(curc.type === 'transfer' && ed.type !== 'transfer')) ed.cat = null;
      $$('#eTypeSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.type === ed.type); });
      var box = $('#eCats'); if (box) box.innerHTML = editChipsHtml();
      return;
    }
    if (a === 'e-cat') {
      if (!ui.edit) return;
      ui.edit.cat = el.dataset.cat;
      $$('#eCats .chip').forEach(function (ch) { ch.classList.toggle('sel', ch.dataset.cat === ui.edit.cat); });
      return;
    }
    if (a === 'save-tx') { saveEdit(); return; }
    if (a === 'del-tx') {
      var delId = ui.edit && ui.edit.id;
      ask('حذف تراکنش', 'این تراکنش برای همیشه حذف شود؟', 'حذف', function () { deleteTx(delId); });
      return;
    }
    if (a === 'demo') { addDemo(); return; }
    if (a === 'del-demo') { delDemo(); return; }
    if (a === 'add-cat') { addCustomCat(); return; }
    if (a === 'del-cat') {
      var cid = el.dataset.id;
      ask('حذف دسته', 'این دسته حذف شود؟ تراکنش‌های آن به «متفرقه» می‌روند.', 'حذف', function () { delCustomCat(cid); });
      return;
    }
    if (a === 'del-rule') { delete S.rules[el.dataset.key]; save(); render(); toast('قاعده حذف شد'); return; }
    if (a === 'export-json') { exportJson(); return; }
    if (a === 'share-backup') { shareBackup(); return; }
    if (a === 'import-json') { $('#importFile').click(); return; }
    if (a === 'clear-all') { ask('پاک کردن همه‌ی داده‌ها', 'همه‌ی تراکنش‌ها، قواعد و دسته‌های سفارشی حذف می‌شوند و برگشتن ممکن نیست. مطمئنی؟', 'بله، پاک کن', clearAll); return; }
    if (a === 'export-csv') { exportCsv(); return; }
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'txSearch') {
      ui.txSearch = e.target.value;
      var l = $('#txList'); if (l) l.innerHTML = txListHtml();
      var s = $('#txSummary'); if (s) s.textContent = txSummaryHtml();
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'txMonth') { ui.txSel = e.target.value; render(false); }
    if (e.target && e.target.id === 'importFile') { importFromFile(e.target.files[0]); e.target.value = ''; }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('#sheet').hidden) {
      var wasOpen = sheetState && sheetState.type !== 'ask';
      closeSheet(); if (wasOpen) render(false);
    }
  });

  /* ================= شروع ================= */
  function init() {
    try {
      var q = new URLSearchParams(location.search);
      var txt = q.get('text') || q.get('title') || '';
      if (!txt && q.get('url')) txt = q.get('url');
      if (txt && txt.trim()) { ui.shareText = txt.trim(); ui.tab = 'add'; ui.addTab = 'sms'; history.replaceState(null, '', location.pathname); }
    } catch (e) {}
    render();
    if (ui.shareText) setTimeout(function () { if ($('#smsInput')) handleParse(); }, 80);
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
    }
    function netPill() { var p = $('#offlinePill'); if (p) p.hidden = navigator.onLine; }
    window.addEventListener('online', netPill); window.addEventListener('offline', netPill); netPill();
  }
  init();
})();
