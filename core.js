/*!
 * HFCore — منطق اصلی «هوشا مالی»
 * پارس پیامک بانکی، دسته‌بندی، تاریخ شمسی و قالب‌بندی اعداد
 * بدون هیچ وابستگی بیرونی؛ هم در مرورگر و هم در Node قابل استفاده است.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HFCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------ پایه‌ها ------------------------------ */
  var TZ = 'Asia/Tehran';
  var FA_D = '۰۱۲۳۴۵۶۷۸۹';
  var AR_D = '٠١٢٣٤٥٦٧٨٩';
  var MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

  function normDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[۰-۹]/g, function (d) { return String(FA_D.indexOf(d)); })
      .replace(/[٠-٩]/g, function (d) { return String(AR_D.indexOf(d)); });
  }

  /** یکسان‌سازی متن پیامک: رقم لاتین، حروف فارسی، حذف نیم‌فاصله و جداکننده‌های هزارگان */
  function normalizeText(input) {
    var t = normDigits(input);
    t = t.replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
    t = t.replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    t = t.replace(/[\u2013\u2014\u2212]/g, '-');
    var prev;
    do {
      prev = t;
      t = t.replace(/(\d)[,٬،](?=\d{3}(?!\d))/g, '$1');
    } while (t !== prev);
    t = t.replace(/[ \t]+/g, ' ');
    return t;
  }

  /** نسخه‌ی فشرده (بدون فاصله) برای تطبیق کلیدواژه‌ها */
  function compact(s) {
    return normalizeText(s).replace(/\s+/g, '');
  }

  /** تبدیل ورودی کاربر به عدد (پذیرش رقم فارسی) */
  function toNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var t = normDigits(v).replace(/[,٬،\s]/g, '').replace(/[^0-9.\-]/g, '');
    var n = parseFloat(t);
    return isFinite(n) ? n : 0;
  }

  /* --------------------------- دسته‌بندی‌ها --------------------------- */
  /* type: expense = هزینه | income = درآمد | transfer = انتقال بین حساب‌های خودم (در جمع‌ها نمی‌آید) */
  var CATS = [
    { id: 'food', name: 'خورد و خوراک', emoji: '🛒', type: 'expense', color: '#f59e0b',
      kw: ['سوپرمارکت', 'سوپر', 'افق کوروش', 'افق', 'کوروش', 'رفاه', 'شهروند', 'هایپر', 'جانبو', 'مینی والت', 'خواربار', 'میوه', 'سبزی', 'نان', 'نانوایی', 'قصابی', 'پروتئین', 'لبنیات', 'ماست', 'پنیر', 'تخم مرغ', 'گوشت', 'مرغ', 'برنج', 'روغن'] },
    { id: 'cafe', name: 'رستوران و کافه', emoji: '☕', type: 'expense', color: '#ef4444',
      kw: ['رستوران', 'کافه', 'فست فود', 'فست', 'پیتزا', 'ساندویچ', 'برگر', 'کباب', 'اسنپ فود', 'فودی', 'بوفه', 'قهوه', 'بستنی', 'آبمیوه', 'طباخی'] },
    { id: 'transport', name: 'حمل‌ونقل', emoji: '🚕', type: 'expense', color: '#3b82f6',
      kw: ['اسنپ', 'تپسی', 'ماکسیم', 'بیسیم', 'تاکسی', 'مترو', 'اتوبوس', 'بنزین', 'پمپ بنزین', 'جایگاه', 'سوخت', 'راه‌آهن', 'قطار', 'هواپیمایی', 'پرواز', 'فرودگاه', 'اسکوتر', 'بلیط اتوبوس'] },
    { id: 'shopping', name: 'خرید', emoji: '🛍️', type: 'expense', color: '#8b5cf6',
      kw: ['دیجی کالا', 'دیجیکالا', 'باسلام', 'ترب', 'ایمالز', 'پوشاک', 'مانتو', 'کفش', 'لباس', 'لوازم', 'مبلمان', 'مبل', 'اسباب بازی', 'آرایشی', 'عطر', 'زیور', 'لوازم خانگی'] },
    { id: 'bills', name: 'قبض و شارژ', emoji: '🧾', type: 'expense', color: '#14b8a6',
      kw: ['قبض', 'برق', 'گاز', 'تلفن', 'همراه اول', 'ایرانسل', 'رایتل', 'شارژ', 'بسته اینترنت', 'اینترنت', 'مخابرات', 'عوارض', 'شهرداری', 'مالیات', 'جریمه', 'خلافی', 'بیمه'] },
    { id: 'home', name: 'خانه', emoji: '🏠', type: 'expense', color: '#f97316',
      kw: ['اجاره', 'شارژ ساختمان', 'ساختمان', 'ودیعه', 'رهن', 'تعمیر', 'لوله کشی', 'برقکار', 'نظافت'] },
    { id: 'health', name: 'سلامت', emoji: '💊', type: 'expense', color: '#ec4899',
      kw: ['دارو', 'داروخانه', 'دکتر', 'پزشک', 'درمان', 'بیمارستان', 'آزمایشگاه', 'دندانپزشک', 'دندان', 'ویزیت', 'فیزیوتراپی', 'عینک', 'کلینیک', 'سلامت'] },
    { id: 'education', name: 'آموزش', emoji: '📚', type: 'expense', color: '#6366f1',
      kw: ['مدرسه', 'دانشگاه', 'شهریه', 'آموزش', 'کتاب', 'دوره', 'کلاس', 'جزوه', 'کنکور', 'زبان', 'موسسه', 'آموزشگاه'] },
    { id: 'fun', name: 'تفریح و سرگرمی', emoji: '🎮', type: 'expense', color: '#a855f7',
      kw: ['سینما', 'گیم', 'کنسرت', 'تفریح', 'استخر', 'باشگاه', 'ورزش', 'شهربازی', 'اسکی', 'پینت بال', 'بازی', 'سفر', 'هتل', 'اقامتگاه'] },
    { id: 'installment', name: 'قسط و وام', emoji: '🏦', type: 'expense', color: '#64748b',
      kw: ['قسط', 'وام', 'تسهیلات', 'اقساط'] },
    { id: 'savings', name: 'سرمایه‌گذاری', emoji: '📈', type: 'expense', color: '#0ea5e9',
      kw: ['سرمایه گذاری', 'بورس', 'صندوق', 'سکه', 'طلا', 'تتر', 'بیت کوین', 'رمزارز', 'رمزینکس', 'نوبیتکس', 'والکس', 'سهم', 'عرضه'] },
    { id: 'cash', name: 'برداشت نقدی', emoji: '💵', type: 'expense', color: '#84cc16',
      kw: ['برداشت نقدی', 'خودپرداز', 'عابر', 'وجه نقد'] },
    { id: 'misc', name: 'متفرقه', emoji: '❓', type: 'expense', color: '#94a3b8', kw: [] },

    { id: 'salary', name: 'حقوق و دستمزد', emoji: '💼', type: 'income', color: '#10b981',
      kw: ['حقوق', 'دستمزد', 'کارکرد', 'پاداش', 'اضافه کاری', 'سنوات'] },
    { id: 'business', name: 'درآمد کسب‌وکار', emoji: '🧑‍💻', type: 'income', color: '#22c55e',
      kw: ['فروش', 'تسویه', 'درگاه', 'حق الوکاله', 'پروژه', 'مشاوره'] },
    { id: 'gift', name: 'هدیه و کمک', emoji: '🎁', type: 'income', color: '#f43f5e',
      kw: ['هدیه', 'کادو', 'عیدی', 'کمک', 'یارانه', 'مستمری'] },
    { id: 'refund', name: 'بازگشت وجه', emoji: '↩️', type: 'income', color: '#06b6d4',
      kw: ['برگشت', 'بازگشت', 'استرداد', 'عودت', 'لغو خرید', 'باطل'] },
    { id: 'interest', name: 'سود بانکی', emoji: '🏛️', type: 'income', color: '#eab308',
      kw: ['سود سپرده', 'سود', 'جایزه'] },
    { id: 'income_other', name: 'درآمد دیگر', emoji: '✨', type: 'income', color: '#34d399', kw: [] },
    { id: 'transfer', name: 'انتقال بین حساب‌های خودم', emoji: '🔁', type: 'transfer', color: '#0f766e', kw: [] }
  ];

  var GENERIC_DESCS = ['خرید', 'پرداخت', 'واریز به حساب', 'واریز', 'برداشت از حساب', 'تراکنش بانکی',
    'انتقال وجه', 'پرداخت قبض', 'برداشت نقدی', 'کارت به کارت', 'انتقال کارت به کارت'];

  /* نام بانک‌ها: [عنوان نمایشی، کلیدهای فشرده برای جست‌وجو] */
  var BANKS = [
    ['بانک ملی', ['بانکملی']], ['بانک ملت', ['بانکملت']],
    ['بانک صادرات', ['بانکسادرات', 'صادراتایران']], ['بانک تجارت', ['بانکتجارت']],
    ['بانک سپه', ['بانکسپه']], ['بانک سامان', ['بانکسامان']],
    ['بانک پاسارگاد', ['بانکپاسارگاد']], ['بانک پارسیان', ['بانکپارسیان']],
    ['بانک رفاه', ['بانکرفاه']], ['بانک کشاورزی', ['بانککشاورزی']],
    ['بانک مسکن', ['بانکمسکن']], ['بانک شهر', ['بانکشهر']],
    ['بانک آینده', ['بانکاینده']], ['بانک خاورمیانه', ['بانکخاورمیانه']],
    ['بانک کارآفرین', ['بانککارافرین']], ['بانک سینا', ['بانکسینا']],
    ['بانک گردشگری', ['بانکگردشگری']], ['بانک دی', ['بانکدی']],
    ['بانک ایران‌زمین', ['بانکایرانزمین']], ['بانک رسالت', ['بانکرسالت']],
    ['بانک مهر ایران', ['بانکمهرایران', 'قرضالحسنهمهرایران']], ['پست بانک', ['پستبانک']],
    ['بلوبانک', ['بلوبانک', 'بلوبانک']], ['بانک اقتصاد نوین', ['بانکاقتصادنوین']],
    ['بانک صنعت و معدن', ['بانکصنعتومعدن']], ['بانک توسعه صادرات', ['بانکتوسعهصادرات']],
    ['بانک ملل', ['بانکملل']]
  ];

  function detectBank(text) {
    var c = compact(text);
    for (var i = 0; i < BANKS.length; i++) {
      var keys = BANKS[i][1];
      for (var j = 0; j < keys.length; j++) {
        if (c.indexOf(keys[j]) !== -1) return BANKS[i][0];
      }
    }
    if (/^بلو|بلوبانک/.test(c)) return 'بلوبانک';
    return '';
  }

  /* --------------------------- دسته‌بندی خودکار --------------------------- */
  function descKey(desc) {
    var d = normalizeText(desc || '').toLowerCase();
    d = d.replace(/[0-9]+/g, ' ').replace(/[^\u0600-\u06FFa-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
    return d.split(' ').slice(0, 4).join(' ');
  }
  function isGenericDesc(desc) {
    return GENERIC_DESCS.indexOf(String(desc || '').trim()) !== -1 || !descKey(desc);
  }

  /**
   * پیشنهاد دسته برای یک تراکنش
   * @param tx  {type, desc, raw, bank}
   * @param cats لیست دسته‌ها (پیش‌فرض CATS)
   * @param rules قواعد یادگرفته‌شده‌ی کاربر {descKey: catId}
   */
  function suggestCategory(tx, cats, rules) {
    cats = cats || CATS;
    var key = descKey(tx.desc);
    if (rules && key && rules[key]) {
      var exists = cats.some(function (c) { return c.id === rules[key]; });
      if (exists) return { cat: rules[key], why: 'rule' };
    }
    var hay = compact((tx.desc || '') + ' ' + (tx.raw || ''));
    if (tx.bank) hay = hay.split(compact(tx.bank)).join('');
    var best = null;
    for (var i = 0; i < cats.length; i++) {
      var c = cats[i];
      if (c.type !== tx.type || !c.kw || !c.kw.length) continue;
      for (var j = 0; j < c.kw.length; j++) {
        var kk = compact(c.kw[j]);
        if (kk && hay.indexOf(kk) !== -1 && (!best || kk.length > best.len)) {
          best = { cat: c.id, len: kk.length };
        }
      }
    }
    if (best) return { cat: best.cat, why: 'keyword' };
    if (tx.type === 'income') return { cat: 'income_other', why: 'default' };
    if (tx.type === 'transfer') return { cat: 'transfer', why: 'default' };
    return { cat: 'misc', why: 'default' };
  }

  /* ------------------------------ تاریخ شمسی ------------------------------ */
  var _calFmt = null;
  function calFmt() {
    if (!_calFmt) {
      _calFmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', {
        year: 'numeric', month: 'numeric', day: 'numeric', timeZone: TZ
      });
    }
    return _calFmt;
  }
  /** اجزای تاریخ شمسی یک timestamp (به وقت تهران) */
  function jparts(ts) {
    var parts = calFmt().formatToParts(new Date(ts == null ? Date.now() : ts));
    var o = {};
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type !== 'literal') o[parts[i].type] = parseInt(parts[i].value, 10);
    }
    return { jy: o.year, jm: o.month, jd: o.day };
  }
  function _dayNum(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
  function _noonUtc(dayN) { return dayN * 86400000 + 12 * 3600000; }
  function jalaliDayNum(jy, jm, jd) {
    var lo = _dayNum(jy + 620, 1, 1);
    var hi = _dayNum(jy + 623, 1, 1);
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      var p = jparts(_noonUtc(mid));
      if (p.jy < jy || (p.jy === jy && (p.jm < jm || (p.jm === jm && p.jd < jd)))) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  /** timestamp از تاریخ و ساعت شمسی به وقت تهران */
  function jalaliToTs(jy, jm, jd, h, mi) {
    var dn = jalaliDayNum(jy, jm, jd);
    return dn * 86400000 + ((h || 0) * 60 + (mi || 0)) * 60000 - 3.5 * 3600000;
  }
  function faMonthName(jm) { return MONTHS[(jm - 1 + 12) % 12]; }
  function dateKey(ts) {
    var p = jparts(ts);
    return p.jy + '-' + (p.jm < 10 ? '0' : '') + p.jm + '-' + (p.jd < 10 ? '0' : '') + p.jd;
  }
  function monthKeyOf(ts) { var p = jparts(ts); return { jy: p.jy, jm: p.jm }; }
  function shiftMonth(m, delta) {
    var idx = (m.jy * 12 + (m.jm - 1)) + delta;
    return { jy: Math.floor(idx / 12), jm: (idx % 12) + 1 };
  }
  function daysInJMonth(jy, jm) {
    var a = jalaliDayNum(jy, jm, 1);
    var n = jm === 12 ? { jy: jy + 1, jm: 1 } : { jy: jy, jm: jm + 1 };
    return jalaliDayNum(n.jy, n.jm, 1) - a;
  }
  function monthRange(jy, jm) {
    var n = jm === 12 ? { jy: jy + 1, jm: 1 } : { jy: jy, jm: jm + 1 };
    return { start: jalaliToTs(jy, jm, 1, 0, 0), end: jalaliToTs(n.jy, n.jm, 1, 0, 0) };
  }
  function faWeekday(ts) {
    try {
      return new Intl.DateTimeFormat('fa-IR', { weekday: 'long', timeZone: TZ }).format(new Date(ts));
    } catch (e) { return ''; }
  }
  /** برچسب روز: امروز / دیروز / «۴ دی» یا با سال */
  function dayLabel(ts, nowTs, withYear) {
    var a = jparts(ts), b = jparts(nowTs == null ? Date.now() : nowTs);
    var diff = jalaliDayNum(b.jy, b.jm, b.jd) - jalaliDayNum(a.jy, a.jm, a.jd);
    if (diff === 0) return 'امروز';
    if (diff === 1) return 'دیروز';
    var s = a.jd + ' ' + faMonthName(a.jm);
    if (withYear || a.jy !== b.jy) s += ' ' + nf(a.jy);
    return s;
  }

  /* ------------------------------ قالب‌بندی ------------------------------ */
  function nf(n) {
    var v = Number(n);
    if (!isFinite(v)) v = 0;
    try { return v.toLocaleString('fa-IR', { maximumFractionDigits: 1 }); }
    catch (e) { return String(v); }
  }
  function money(n) { return nf(n) + ' تومان'; }
  /** عدد فشرده: ۲٫۵ میلیون / ۱٫۲ میلیارد */
  function compactNum(n) {
    var v = Math.abs(Number(n) || 0);
    if (v >= 1e9) return nf(Math.round(v / 1e7) / 100) + ' میلیارد';
    if (v >= 1e6) return nf(Math.round(v / 1e4) / 100) + ' میلیون';
    if (v >= 1e5) return nf(Math.round(v / 1e3)) + ' هزار';
    return nf(v);
  }
  /* ------------------------------ پارس پیامک ------------------------------ */
  function extractCard(text) {
    var m = text.match(/(\d{4})[\s\-]*[\*xX]{2,}(?:[\s\-]*[\*xX]{2,})?[\s\-]*(\d{4})/);
    if (m) return { last4: m[2], span: [m.index, m.index + m[0].length] };
    m = text.match(/(?<!\d)(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})[\s\-]?(\d{4})(?!\d)/);
    if (m) return { last4: m[4], span: [m.index, m.index + m[0].length] };
    m = text.match(/(?:کارت|حساب)[^\d]{0,12}(\d{4})(?!\d)/);
    if (m) {
      var end = m.index + m[0].length;
      return { last4: m[1], span: [end - 4, end] };
    }
    return { last4: '', span: null };
  }

  function curOf(b, a) {
    var au = a.slice(0, 10), bu = b.slice(-14);
    if (au.indexOf('تومان') !== -1) return 'toman';
    if (au.indexOf('ریال') !== -1) return 'rial';
    if (bu.indexOf('تومان') !== -1) return 'toman';
    if (bu.indexOf('ریال') !== -1) return 'rial';
    return '';
  }

  /**
   * پارس یک پیامک بانکی
   * @returns {{ok:false, reason:string}} یا {{ok:true, tx:object}}
   *   tx = { amount (تومان), cur ('rial'|'toman'), type ('expense'|'income'),
   *          desc, bank, card (۴ رقم آخر), balance (تومان یا null), ts, raw }
   */
  function parseSMS(input, nowMs) {
    var now = nowMs || Date.now();
    var text = normalizeText(input);
    var flat = text.replace(/\s+/g, ' ').trim();
    if (flat.length < 4) return { ok: false, reason: 'empty' };
    var c = compact(text);

    /* پیامک‌های رمز پویا / کد تایید تراکنش نیستند */
    var isOtp = /(رمزپویا|رمزیکبار|رمزدوم|کدتایید|کدامنیتی|رمزورود|کدورود|کدثبتنام|رمزعبور)/.test(c);
    var hasBalWord = /(مانده|موجودی|باقیمانده)/.test(c);
    var successWord = /(انجامشد|موفق|پرداختشد|ثبتشد)/.test(c);
    if (isOtp && !hasBalWord && !successWord) return { ok: false, reason: 'otp' };

    var card = extractCard(text);
    var work = text;
    if (card.span) work = text.slice(0, card.span[0]) + ' ' + text.slice(card.span[1]);

    var nums = [], mm, re = /\d+/g;
    while ((mm = re.exec(work))) {
      var st = mm.index, en = st + mm[0].length;
      var bRaw = work.slice(Math.max(0, st - 36), st).replace(/\s+$/, '');
      var aRaw = work.slice(en, en + 28).replace(/^\s+/, '');
      nums.push({
        v: mm[0], n: parseInt(mm[0], 10), st: st, en: en,
        br: bRaw, ar: aRaw, b: compact(bRaw), a: compact(aRaw)
      });
    }
    if (!nums.length) return { ok: false, reason: 'no-amount' };

    var balance = null, cands = [];
    var balRe = /(مانده|موجودی|باقیمانده)[^\d]{0,18}$/;
    var idRe = /(کدپیگیری|کدمرجع|شمارهپیگیری|شمارهمرجع|پیگیری|مرجع|رسید|سریال|شمارهتراکنش|شمارهکارت|شمارهحساب|حساب|سپرده|شبا|IR|تلفن|موبایل|شناسه|پایانه|پذیرنده|کدملی|کدپستی|رمز|کد)[^\d]{0,2}$/;
    var amtRe = /(مبلغ|برداشت|واریز|خرید|پرداخت|انتقال|کسر|حواله|قسط|نقدی|شتاب|بستانکار|بدهکار|افزایش|دریافت|کارتبهکارت|وجه)[^\d]{0,14}$/;

    for (var i = 0; i < nums.length; i++) {
      var x = nums[i];
      if (/(?<=\d)[\/\-]$/.test(x.br) || /^[\/\-]\d/.test(x.ar) ||
          /(?<=\d):$/.test(x.br) || /^:\d{2}/.test(x.ar)) continue;   /* تاریخ / ساعت */
      if (/[\*xX]$/.test(x.br) || /^[\*xX]/.test(x.ar)) continue;      /* کارت ماسک‌شده */
      var hasCur = /^[^\d]{0,8}(ریال|تومان)/.test(x.a) || /(ریال|تومان)[^\d]{0,4}$/.test(x.b);
      var cur = curOf(x.b, x.a);
      if (balRe.test(x.b)) {
        if (!balance || x.n > balance.n) balance = { n: x.n, cur: cur };
        continue;
      }
      /* شماره حساب / کد پیگیری / شبا ... (مگر اینکه واحد پول بلافاصله بعدش آمده باشد) */
      if (idRe.test(x.b) && !hasCur) continue;
      if (amtRe.test(x.b) || hasCur) cands.push({ n: x.n, cur: cur, score: (hasCur ? 2 : 0) + (amtRe.test(x.b) ? 2 : 0) });
      else if (x.v.length >= 4 && x.v.length <= 12) cands.push({ n: x.n, cur: cur, score: 0, weak: true });
    }

    var strong = cands.filter(function (q) { return !q.weak; });
    var pool = strong.length ? strong : cands;
    if (!pool.length) return { ok: false, reason: 'no-amount' };
    pool.sort(function (p, q) { return (q.score - p.score) || (q.n - p.n); });
    var pick = pool[0];

    var amountT = pick.cur === 'toman' ? pick.n : pick.n / 10;
    amountT = Math.round(amountT * 10) / 10;
    var balanceT = null;
    if (balance) {
      balanceT = balance.cur === 'toman' ? balance.n : balance.n / 10;
      balanceT = Math.round(balanceT * 10) / 10;
    }

    /* جهت تراکنش */
    var type = null;
    var hasVariz = c.indexOf('واریز') !== -1, hasBard = c.indexOf('برداشت') !== -1;
    if (hasVariz && !hasBard) type = 'income';
    else if (hasBard && !hasVariz) type = 'expense';
    if (!type) {
      if (/(بهحسابشما|بهکارتشما|افزایشموجودی|بستانکار|دریافتداشت|دریافتوجه)/.test(c)) type = 'income';
      else if (/(کسرشد|کسرشده|بدهکار|خریدموفق|پرداختشد|برداشتشد)/.test(c)) type = 'expense';
      else if (c.indexOf('خرید') !== -1 || c.indexOf('پرداخت') !== -1) type = 'expense';
      else if (c.indexOf('انتقال') !== -1 || c.indexOf('حواله') !== -1 || c.indexOf('کارتبهکارت') !== -1)
        type = /(بهکارتشما|بهحسابشما)/.test(c) ? 'income' : 'expense';
      else if (c.indexOf('دریافت') !== -1) type = 'income';
      else if (c.indexOf('واریز') !== -1) type = 'income';
      else if (c.indexOf('برداشت') !== -1) type = 'expense';
      else type = 'expense';
    }

    /* تاریخ و ساعت */
    var ts = null;
    var dm = flat.match(/(\d{4})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?:[^\d]{0,6}?(\d{1,2}):(\d{2}))?/);
    if (dm) {
      var Y = +dm[1], M = +dm[2], D = +dm[3], H = dm[4] ? +dm[4] : 0, MI = dm[5] ? +dm[5] : 0;
      if (Y >= 1300 && Y <= 1499 && M >= 1 && M <= 12 && D >= 1 && D <= 31) ts = jalaliToTs(Y, M, D, H, MI);
      else if (Y >= 2000 && Y <= 2100 && M >= 1 && M <= 12 && D >= 1 && D <= 31) ts = Date.UTC(Y, M - 1, D, H, MI) - 3.5 * 3600000;
    }
    if (ts == null) {
      var tm = flat.match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?!\d)/);
      if (tm && +tm[1] <= 23 && +tm[2] <= 59) {
        var tp = jparts(now);
        ts = jalaliToTs(tp.jy, tp.jm, tp.jd, +tm[1], +tm[2]);
      }
    }
    if (ts == null) ts = now;

    /* بانک و شرح */
    var bank = detectBank(text);
    var s = text.replace(/\n+/g, ' | ').replace(/\s*\|\s*/g, ' | ');

    function cleanDesc(v) {
      if (!v) return '';
      v = v.split(/(مانده|موجودی|باقیمانده|کد|شماره|تاریخ|زمان|ساعت|بانک|ریال|تومان|کارت|حساب)/)[0];
      v = v.replace(/^[\s:،.,\-]+/, '').replace(/[\s:،.,\-]+$/, '').replace(/\s+/g, ' ').trim();
      v = v.replace(/\s+(به|از|با|در|برای|و|تا|از طرف)$/, '').trim();
      if (v.length < 2 || !/[\u0600-\u06FFa-zA-Z]/.test(v)) return '';
      return v.slice(0, 48);
    }
    var desc = '';
    var dpats = [
      /(?:فروشنده|پذیرنده|پذیرش|شرح|توضیحات|بابت)\s*:?\s*([^|\d]{2,60})/,
      /((?:خرید|پرداخت)\s*(?:شارژ|بسته)[^|\d]{0,25})/,
      /(?:خرید|پرداخت)\s*از\s*:?\s*([^|\d]{2,60})/,
      /(?:خرید|پرداخت)\s*به\s*:?\s*([^|\d]{2,60})/,
      /((?:فروشگاه|هایپر ?مارکت|هایپر|سوپر ?مارکت|سوپر|کافه|رستوران|داروخانه|بیمارستان|کلینیک|نانوایی|قصابی)[^|\d]{1,30})/,
      /(?:از|به)\s+((?:فروشگاه|هایپر|سوپر|کافه|رستوران|شرکت|سازمان|اداره|شهرداری|دانشگاه|مدرسه|بیمارستان|داروخانه|اسنپ|تپسی|دیجی ?کالا|بیمه)[^|\d]{0,40})/,
      /((?:واریز|پرداخت)\s+(?:حقوق|سود|یارانه|مستمری|کمک|هدیه|وام|بیمه|عیدی)[^|\d]{0,20})/
    ];
    for (var di = 0; di < dpats.length; di++) {
      var dmm = s.match(dpats[di]);
      if (dmm) {
        var candD = cleanDesc(dmm[1] || dmm[0]);
        if (candD && !/^(کارت|حساب|شبا|سپرده)/.test(candD)) { desc = candD; break; }
      }
    }
    if (!desc) {
      if (/(برداشت ?نقدی|خودپرداز|عابر)/.test(c)) desc = 'برداشت نقدی';
      else if (c.indexOf('کارتبهکارت') !== -1) desc = type === 'income' ? 'کارت به کارت' : 'انتقال کارت به کارت';
      else if (c.indexOf('انتقال') !== -1) desc = 'انتقال وجه';
      else if (c.indexOf('قبض') !== -1) desc = 'پرداخت قبض';
      else if (c.indexOf('خرید') !== -1) desc = 'خرید';
      else if (c.indexOf('پرداخت') !== -1) desc = 'پرداخت';
      else if (c.indexOf('واریز') !== -1) desc = 'واریز به حساب';
      else if (c.indexOf('برداشت') !== -1) desc = 'برداشت از حساب';
      else desc = type === 'income' ? 'واریز' : 'تراکنش بانکی';
    }

    return {
      ok: true,
      tx: {
        amount: amountT, cur: pick.cur || 'rial', type: type, desc: desc, bank: bank,
        card: card.last4 || '', balance: balanceT, ts: ts, raw: flat.slice(0, 320)
      }
    };
  }

  /** جدا کردن چند پیامک چسبیده (با خط خالی یا خطی که با «بانک …» شروع می‌شود) */
  function splitMessages(input) {
    var raw = String(input == null ? '' : input).replace(/\r/g, '');
    var parts = raw.split(/\n\s*\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (parts.length === 1 && parts[0].indexOf('\n') !== -1) {
      var lines = parts[0].split('\n'), blocks = [], cur = [];
      for (var i = 0; i < lines.length; i++) {
        if (cur.length && /^\s*(بانک|بلوبانک|بلو |پست بانک)/.test(lines[i])) {
          blocks.push(cur.join('\n')); cur = [];
        }
        cur.push(lines[i]);
      }
      if (cur.length) blocks.push(cur.join('\n'));
      if (blocks.length > 1) parts = blocks.map(function (s) { return s.trim(); }).filter(Boolean);
    }
    return parts;
  }

  return {
    TZ: TZ, MONTHS: MONTHS, CATS: CATS, BANKS: BANKS, GENERIC_DESCS: GENERIC_DESCS,
    normDigits: normDigits, normalizeText: normalizeText, compact: compact, toNumber: toNumber,
    detectBank: detectBank, parseSMS: parseSMS, extractCard: extractCard, splitMessages: splitMessages, descKey: descKey, isGenericDesc: isGenericDesc, suggestCategory: suggestCategory,
    jparts: jparts, jalaliToTs: jalaliToTs, jalaliDayNum: jalaliDayNum, faMonthName: faMonthName,
    dateKey: dateKey, monthKeyOf: monthKeyOf, shiftMonth: shiftMonth, daysInJMonth: daysInJMonth,
    monthRange: monthRange, faWeekday: faWeekday, dayLabel: dayLabel,
    nf: nf, money: money, compactNum: compactNum
  };
});
