/* مِيعاد — نظام حجوزات العيادات (نسخة تجريبية) */
(function () {
  'use strict';

  var CLINIC = { name: 'عيادة مَدَى للأسنان', area: 'حي الملقا، الرياض', wa: '966500000000', tz: 'Asia/Riyadh' };

  var TREATMENTS = [
    { id: 'consult', name: 'فحص واستشارة', mins: 20, price: 'من ٢٠٠' },
    { id: 'clean',   name: 'تنظيف وتلميع',  mins: 45, price: 'من ٣٤٠' },
    { id: 'filling', name: 'حشوة تجميلية',  mins: 30, price: 'من ٦٤٠' },
    { id: 'root',    name: 'علاج العصب',    mins: 60, price: 'من ٩٥٠' },
    { id: 'crown',   name: 'تاج زيركون',    mins: 45, price: 'من ٢٣٥٠' },
    { id: 'whiten',  name: 'تبييض بالليزر', mins: 40, price: 'من ١٤٥٠' },
    { id: 'implant', name: 'زراعة الأسنان', mins: 60, price: 'من ٤٨٠٠' },
    { id: 'ortho',   name: 'تقويم شفاف',    mins: 30, price: 'من ١١٩٠٠' },
    { id: 'kids',    name: 'أسنان الأطفال', mins: 30, price: 'من ٤٥٠' }
  ];

  /* أيام العمل: 0=الأحد … 6=السبت */
  var DOCTORS = [
    { id: 'aziz',   name: 'د. عبدالعزيز الشمري', spec: 'زراعة وجراحة الفم', init: 'ع',
      treats: ['implant', 'crown', 'root', 'filling', 'consult'], days: [0, 1, 2, 3], from: 600, to: 1200 },
    { id: 'faisal', name: 'د. فيصل العتيبي', spec: 'تقويم الأسنان', init: 'ف',
      treats: ['ortho', 'consult'], days: [0, 2, 4], from: 960, to: 1320 },
    { id: 'noura',  name: 'د. نورة القحطاني', spec: 'تجميل الأسنان وأسنان الأطفال', init: 'ن',
      treats: ['whiten', 'clean', 'filling', 'kids', 'consult'], days: [1, 3, 4, 6], from: 600, to: 1080 }
  ];

  var HOURS = { 0: [600, 1320], 1: [600, 1320], 2: [600, 1320], 3: [600, 1320], 4: [600, 1320], 5: null, 6: [960, 1320] };
  var STEP = 30;
  var WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function riyadhNow() { return new Date(new Date().toLocaleString('en-US', { timeZone: CLINIC.tz })); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function fmtTime(mins) {
    var h = Math.floor(mins / 60), m = mins % 60, sfx = h < 12 ? 'ص' : 'م', h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ':' + pad(m) + ' ' + sfx;
  }
  function fmtDate(d) { return WD[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]; }
  function treat(id) { for (var i = 0; i < TREATMENTS.length; i++) if (TREATMENTS[i].id === id) return TREATMENTS[i]; return null; }
  function doc(id) { for (var i = 0; i < DOCTORS.length; i++) if (DOCTORS[i].id === id) return DOCTORS[i]; return null; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  /* ---------- المخزن ---------- */
  var KEY = 'meead.bookings.v1';
  var SEED_KEY = 'meead.seeded.v1';
  var listeners = [];

  function readAll() {
    try { var raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : []; }
    catch (e) { return []; }
  }
  function writeAll(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
    listeners.forEach(function (fn) { try { fn(); } catch (e) {} });
  }
  function activeOn(doctorId, date) {
    return readAll().filter(function (b) { return b.doctorId === doctorId && b.date === date && b.status !== 'cancelled'; });
  }
  function takenTimes(doctorId, date) {
    return activeOn(doctorId, date).map(function (b) { return b.time; });
  }
  function slotsFor(doctorId, dateStr, includePast) {
    var d = parseYmd(dateStr), dw = d.getDay(), ch = HOURS[dw];
    if (!ch) return [];
    var dc = doc(doctorId);
    if (!dc || dc.days.indexOf(dw) === -1) return [];
    var start = Math.max(ch[0], dc.from), end = Math.min(ch[1], dc.to), out = [];
    var now = riyadhNow(), today = ymd(now), nowMin = now.getHours() * 60 + now.getMinutes();
    for (var m = start; m + STEP <= end; m += STEP) {
      if (!includePast && dateStr === today && m < nowMin + 30) continue;
      out.push(m);
    }
    return out;
  }
  /* أول يوم تفتح فيه العيادة من تاريخ معيّن */
  function nextOpenDate(from) {
    for (var i = 0; i < 30; i++) {
      var d = addDays(from, i), dw = d.getDay();
      if (!HOURS[dw]) continue;
      var any = DOCTORS.some(function (dc) { return dc.days.indexOf(dw) > -1; });
      if (any) return d;
    }
    return from;
  }
  function code() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    for (var i = 0; i < 5; i++) s += abc[Math.floor(Math.random() * abc.length)];
    return 'MD-' + s;
  }
  function onChange(fn) { listeners.push(fn); }

  function seed() {
    try {
      if (localStorage.getItem(SEED_KEY)) return;
      var list = readAll();
      if (!list.length) {
        var d0 = nextOpenDate(riyadhNow()), d1 = nextOpenDate(addDays(d0, 1));
        var people = [
          { name: 'سارة العتيبي', phone: '0551234567', status: 'arrived', notes: '' },
          { name: 'خالد الحربي', phone: '0533447788', status: 'booked', notes: 'متابعة الزراعة السابقة' },
          { name: 'منى الدوسري', phone: '0509876543', status: 'booked', notes: '' },
          { name: 'عبدالله القحطاني', phone: '0566778899', status: 'booked', notes: '' },
          { name: 'ريم السبيعي', phone: '0544332211', status: 'arrived', notes: 'أول زيارة' },
          { name: 'فهد العنزي', phone: '0598765432', status: 'booked', notes: '' },
          { name: 'لطيفة المطيري', phone: '0522114455', status: 'booked', notes: '' },
          { name: 'ماجد الزهراني', phone: '0555667788', status: 'cancelled', notes: '' }
        ];
        var n = 0;
        [d0, addDays(d0, 1), addDays(d0, 2)].forEach(function (day) {
          var dd = nextOpenDate(day), ds = ymd(dd);
          DOCTORS.forEach(function (dc) {
            if (n >= people.length) return;
            var raw = slotsFor(dc.id, ds, true);
            if (!raw.length) return;
            var spots = [2, 4], taken = [];
            spots.forEach(function (ix) {
              if (n >= people.length) return;
              var t = raw[Math.min(ix, raw.length - 1)];
              if (taken.indexOf(t) > -1) return;
              taken.push(t);
              var p = people[n];
              list.push({ id: 'seed' + (n + 1), code: code(), name: p.name, phone: p.phone,
                treatmentId: dc.treats[0], doctorId: dc.id, date: ds, time: t,
                status: p.status, notes: p.notes, createdAt: Date.now() - (9 - n) * 900000 });
              n++;
            });
          });
        });
        writeAll(list);
      }
      localStorage.setItem(SEED_KEY, '1');
    } catch (e) {}
  }

  window.Meead = { CLINIC: CLINIC, TREATMENTS: TREATMENTS, DOCTORS: DOCTORS, HOURS: HOURS, STEP: STEP,
    WD: WD, MON: MON, readAll: readAll, writeAll: writeAll, activeOn: activeOn, takenTimes: takenTimes,
    slotsFor: slotsFor, code: code, onChange: onChange, riyadhNow: riyadhNow, ymd: ymd, addDays: addDays,
    parseYmd: parseYmd, fmtTime: fmtTime, fmtDate: fmtDate, treat: treat, doc: doc, el: el, esc: esc, seed: seed, nextOpenDate: nextOpenDate };

  /* ================= صفحة الحجز ================= */
  function bookingPage() {
    var S = { treatment: null, doctor: null, date: null, time: null };
    var $ = function (id) { return document.getElementById(id); };
    var steps = Array.prototype.slice.call(document.querySelectorAll('.step'));
    var form = $('booking');

    function unlock(n) {
      steps.forEach(function (s) {
        var k = +s.getAttribute('data-step');
        if (k === n) { s.classList.remove('is-locked'); s.classList.add('is-active'); }
        if (k < n) { s.classList.add('is-done'); s.classList.remove('is-active'); }
      });
    }
    function scrollTo(n) {
      var s = document.querySelector('.step[data-step="' + n + '"]');
      if (!s) return;
      window.scrollTo({ top: s.getBoundingClientRect().top + window.pageYOffset - 84, behavior: 'smooth' });
    }

    function renderTreatments() {
      var box = $('treatments'); box.innerHTML = '';
      TREATMENTS.forEach(function (t) {
        var b = el('button', 'tr');
        b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
        b.innerHTML = '<span class="tr__n">' + esc(t.name) + '</span>' +
          '<span class="tr__m"><span>' + t.mins + ' دقيقة</span><b>' + t.price + ' ر.س</b></span>';
        b.addEventListener('click', function () {
          S.treatment = t.id;
          if (S.doctor && doc(S.doctor).treats.indexOf(t.id) === -1) { S.doctor = null; S.date = null; S.time = null; }
          renderTreatments(); renderDoctors(); renderDays(); renderSlots(); renderSummary();
          unlock(2); scrollTo(2);
        });
        if (S.treatment === t.id) { b.classList.add('is-on'); b.setAttribute('aria-checked', 'true'); }
        box.appendChild(b);
      });
    }

    function renderDoctors() {
      var box = $('doctors'); box.innerHTML = '';
      var list = DOCTORS.filter(function (d) { return !S.treatment || d.treats.indexOf(S.treatment) > -1; });
      $('doctors-hint').textContent = S.treatment
        ? 'الأطباء الذين يقدّمون ' + treat(S.treatment).name + ' — اختر طبيبك.'
        : 'تُعرض الأطباء الذين يقدّمون العلاج المختار.';
      list.forEach(function (d) {
        var b = el('button', 'dc');
        b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
        b.innerHTML = '<span class="dc__av">' + esc(d.init) + '</span><span class="dc__n">' + esc(d.name) +
          '</span><span class="dc__s">' + esc(d.spec) + '</span>';
        b.addEventListener('click', function () {
          S.doctor = d.id; S.time = null;
          if (S.date && slotsFor(d.id, S.date).length === 0) { S.date = null; }
          renderDoctors(); renderDays(); renderSlots(); renderSummary(); unlock(3); scrollTo(3);
        });
        if (S.doctor === d.id) { b.classList.add('is-on'); b.setAttribute('aria-checked', 'true'); }
        box.appendChild(b);
      });
    }

    function renderDays() {
      var box = $('days'); box.innerHTML = '';
      var today = riyadhNow();
      for (var i = 0; i < 14; i++) {
        var d = addDays(today, i), ds = ymd(d);
        var open = S.doctor ? slotsFor(S.doctor, ds).length > 0 : false;
        var b = el('button', 'day' + (open ? '' : ' is-off'));
        b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
        if (!open) { b.disabled = true; }
        b.innerHTML = '<span class="day__d">' + (i === 0 ? 'اليوم' : i === 1 ? 'غداً' : WD[d.getDay()]) + '</span>' +
          '<span class="day__n">' + d.getDate() + '</span><span class="day__m">' + MON[d.getMonth()] + '</span>';
        if (S.date === ds) { b.classList.add('is-on'); b.setAttribute('aria-checked', 'true'); }
        (function (ds) {
          b.addEventListener('click', function () {
            S.date = ds; S.time = null;
            renderDays(); renderSlots(); renderSummary();
          });
        })(ds);
        box.appendChild(b);
      }
    }

    function renderSlots() {
      var box = $('slots'); box.innerHTML = '';
      if (!S.date) { box.appendChild(el('p', 'slots__empty', 'اختر يوماً لعرض الأوقات المتاحة.')); return; }
      var all = slotsFor(S.doctor, S.date), taken = takenTimes(S.doctor, S.date);
      if (!all.length) { box.appendChild(el('p', 'slots__empty', 'لا توجد أوقات متاحة في هذا اليوم. اختر يوماً آخر.')); return; }
      all.forEach(function (m) {
        var isTaken = taken.indexOf(m) > -1;
        var b = el('button', 'slot' + (isTaken ? ' is-taken' : '') + (S.time === m ? ' is-on' : ''));
        b.type = 'button';
        b.innerHTML = fmtTime(m) + (isTaken ? '<small>محجوز</small>' : '');
        if (isTaken) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
        b.addEventListener('click', function () {
          S.time = m; renderSlots(); renderSummary(); unlock(4); scrollTo(4);
          var n = $('f-name'); if (n) n.focus({ preventScroll: true });
        });
        box.appendChild(b);
      });
    }

    function renderSummary() {
      var L = $('summary-list'); L.innerHTML = '';
      function row(k, v) {
        var d = el('div');
        d.appendChild(el('dt', null, k));
        d.appendChild(el('dd', v ? null : 'is-empty', v || 'لم يُحدَّد'));
        L.appendChild(d);
      }
      row('العلاج', S.treatment ? treat(S.treatment).name : '');
      row('الطبيب', S.doctor ? doc(S.doctor).name : '');
      row('اليوم', S.date ? fmtDate(parseYmd(S.date)) : '');
      row('الوقت', S.time != null ? fmtTime(S.time) : '');
      document.querySelectorAll('.step__val').forEach(function (v) {
        var k = v.getAttribute('data-val');
        if (k === 'treatment') v.textContent = S.treatment ? treat(S.treatment).name : '';
        if (k === 'doctor') v.textContent = S.doctor ? doc(S.doctor).name : '';
        if (k === 'slot') v.textContent = (S.date ? fmtDate(parseYmd(S.date)) : '') + (S.time != null ? ' · ' + fmtTime(S.time) : '');
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('form-err'); err.hidden = true;
      var name = $('f-name').value.trim().replace(/\s+/g, ' ');
      var phone = $('f-phone').value.replace(/[^\d+]/g, '');
      var notes = $('f-notes').value.trim();
      if (!S.treatment || !S.doctor || !S.date || S.time == null) {
        err.textContent = 'أكمل اختيار العلاج والطبيب والوقت أولاً.';
        err.hidden = false; return;
      }
      var ok = true;
      if (name.length < 3) { $('f-name').focus(); ok = false; }
      if (phone.replace(/\+/g, '').length < 8) { $('f-phone-err').hidden = false; $('f-phone').focus(); ok = false; }
      else { $('f-phone-err').hidden = true; }
      if (!ok) { err.textContent = 'تحقّق من الاسم ورقم الجوال.'; err.hidden = false; return; }
      if (takenTimes(S.doctor, S.date).indexOf(S.time) > -1) {
        err.textContent = 'سبق حجز هذا الوقت. اختر وقتاً آخر.';
        err.hidden = false; S.time = null; renderSlots(); renderSummary(); return;
      }
      var b = { id: 'b' + Date.now() + Math.floor(Math.random() * 999), code: code(), name: name,
        phone: phone, notes: notes, treatmentId: S.treatment, doctorId: S.doctor, date: S.date,
        time: S.time, status: 'booked', createdAt: Date.now() };
      var list = readAll(); list.push(b); writeAll(list);
      showDone(b);
    });

    function showDone(b) {
      var t = treat(b.treatmentId), d = doc(b.doctorId);
      $('done-code').textContent = b.code;
      var L = $('done-list'); L.innerHTML = '';
      function row(k, v) {
        var w = el('div'); w.appendChild(el('dt', null, k)); w.appendChild(el('dd', null, v)); L.appendChild(w);
      }
      row('الاسم', b.name);
      row('الجوال', b.phone);
      row('العلاج', t.name + ' · ' + t.mins + ' دقيقة');
      row('الطبيب', d.name);
      row('الموعد', fmtDate(parseYmd(b.date)) + ' · ' + fmtTime(b.time));
      row('العيادة', CLINIC.name + ' — ' + CLINIC.area);
      var txt = 'تأكيد موعد — مِيعاد\nرقم الحجز: ' + b.code + '\nالاسم: ' + b.name +
        '\nالعلاج: ' + t.name + '\nالطبيب: ' + d.name +
        '\nالموعد: ' + fmtDate(parseYmd(b.date)) + ' · ' + fmtTime(b.time) +
        '\n' + CLINIC.name + '، ' + CLINIC.area;
      $('done-wa').href = 'https://wa.me/' + CLINIC.wa + '?text=' + encodeURIComponent(txt);
      document.querySelector('.booker').hidden = true;
      $('done').hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    $('done-again').addEventListener('click', function () {
      S = { treatment: null, doctor: null, date: null, time: null };
      form.reset(); $('f-phone-err').hidden = true; $('form-err').hidden = true;
      steps.forEach(function (s) {
        s.classList.remove('is-done', 'is-active');
        if (+s.getAttribute('data-step') > 1) s.classList.add('is-locked');
      });
      document.querySelector('.booker').hidden = false;
      $('done').hidden = true;
      renderTreatments(); renderDoctors(); renderDays(); renderSlots(); renderSummary();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    window.addEventListener('storage', function (e) { if (e.key === KEY && !$('done').hidden) return; if (e.key === KEY) { renderSlots(); renderSummary(); } });
    window.Meead.bookingRefresh = function () { if ($('done').hidden) { renderSlots(); renderSummary(); } };

    renderTreatments(); renderDoctors(); renderDays(); renderSlots(); renderSummary();
  }

  /* ================= لوحة العيادة ================= */
  function dashboardPage() {
    var $ = function (id) { return document.getElementById(id); };
    function defaultDate() {
      var today = ymd(riyadhNow()), all = readAll();
      if (all.some(function (b) { return b.date === today; })) return today;
      var best = null, bestN = 0;
      for (var i = 0; i < 7; i++) {
        var ds = ymd(addDays(riyadhNow(), i));
        var c = all.filter(function (b) { return b.date === ds; }).length;
        if (c > bestN) { bestN = c; best = ds; }
      }
      return best || today;
    }
    var state = { date: defaultDate(), filter: 'all' };

    $('d-date').value = state.date;
    $('d-date').addEventListener('change', function () {
      state.date = this.value || ymd(riyadhNow());
      render();
    });
    document.querySelectorAll('#filters .tab').forEach(function (t) {
      t.addEventListener('click', function () {
        document.querySelectorAll('#filters .tab').forEach(function (x) { x.classList.remove('is-on'); });
        t.classList.add('is-on');
        state.filter = t.getAttribute('data-filter');
        renderRows();
      });
    });

    function dayBookings() {
      return readAll().filter(function (b) { return b.date === state.date; })
        .sort(function (a, b) { return a.time - b.time; });
    }

    function renderStats(list) {
      var active = list.filter(function (b) { return b.status !== 'cancelled'; });
      var arrived = list.filter(function (b) { return b.status === 'arrived'; }).length;
      var cancelled = list.filter(function (b) { return b.status === 'cancelled'; }).length;
      var free = 0;
      DOCTORS.forEach(function (d) {
        var total = slotsFor(d.id, state.date).length;
        var used = activeOn(d.id, state.date).length;
        free += Math.max(0, total - used);
      });
      var box = $('stats'); box.innerHTML = '';
      function card(k, v, cls) {
        var w = el('div', 'stat' + (cls ? ' ' + cls : ''));
        w.appendChild(el('span', 'stat__k', k));
        w.appendChild(el('span', 'stat__v', String(v)));
        box.appendChild(w);
      }
      card('حجوزات اليوم', active.length, 'stat--accent');
      card('وصلوا', arrived);
      card('أوقات متاحة', free);
      card('ملغاة', cancelled);
      var d = parseYmd(state.date);
      $('panel-title').textContent = 'حجوزات ' + (state.date === ymd(riyadhNow()) ? 'اليوم' : fmtDate(d));
    }

    function renderRows() {
      var box = $('rows'); box.innerHTML = '';
      var list = dayBookings();
      if (state.filter !== 'all') list = list.filter(function (b) { return b.status === state.filter; });

      var hd = el('div', 'row row--hd');
      ['الوقت', 'المريض', 'الجوال', 'العلاج', 'الطبيب', 'الحالة', ''].forEach(function (t) {
        hd.appendChild(el('span', null, t));
      });
      box.appendChild(hd);

      if (!list.length) {
        var e = el('div', 'empty');
        e.textContent = state.filter === 'all'
          ? 'لا توجد حجوزات في هذا اليوم. الحجوزات الجديدة من صفحة الحجز تظهر هنا فوراً.'
          : 'لا توجد حجوزات بهذه الحالة في هذا اليوم.';
        box.appendChild(e); return;
      }

      list.forEach(function (b) {
        var t = treat(b.treatmentId), d = doc(b.doctorId);
        var row = el('div', 'row');
        row.setAttribute('data-id', b.id);
        row.appendChild(el('span', 'row__t', fmtTime(b.time)));

        var n = el('span', 'row__n', b.name);
        n.appendChild(el('small', null, b.code + (b.notes ? ' · ' + b.notes : '')));
        row.appendChild(n);

        var p = el('a', 'row__p', b.phone);
        p.href = 'tel:' + b.phone.replace(/[^\d+]/g, '');
        row.appendChild(p);

        row.appendChild(el('span', 'row__m', t ? t.name : '—'));
        row.appendChild(el('span', 'row__tr', d ? d.name : '—'));

        var st = el('span', 'chip chip--' + b.status,
          b.status === 'arrived' ? 'وصل' : b.status === 'cancelled' ? 'ملغى' : 'لم يحضر');
        row.appendChild(st);

        var acts = el('div', 'row__acts');
        if (b.status === 'booked') {
          var a1 = el('button', 'mini', 'تسجيل وصول');
          a1.type = 'button';
          a1.addEventListener('click', function () { setStatus(b.id, 'arrived'); });
          var a2 = el('button', 'mini mini--danger', 'إلغاء');
          a2.type = 'button';
          a2.addEventListener('click', function () { setStatus(b.id, 'cancelled'); });
          acts.appendChild(a1); acts.appendChild(a2);
        } else if (b.status === 'cancelled') {
          var a3 = el('button', 'mini', 'استعادة الحجز');
          a3.type = 'button';
          a3.addEventListener('click', function () { setStatus(b.id, 'booked'); });
          acts.appendChild(a3);
        } else {
          acts.appendChild(el('span', 'mini', '—'));
        }
        row.appendChild(acts);
        box.appendChild(row);
      });
    }

    function setStatus(id, status) {
      var list = readAll(), found = null;
      list.forEach(function (b) { if (b.id === id) { b.status = status; found = b; } });
      if (!found) return;
      if (status === 'booked' && takenTimes(found.doctorId, found.date).indexOf(found.time) > -1) {
        alert('لا يمكن استعادة الحجز: الوقت حُجز لمرضى آخر.');
        return;
      }
      writeAll(list);
    }

    function render() { var list = dayBookings(); renderStats(list); renderRows(); }

    onChange(render);
    window.addEventListener('storage', function (e) { if (e.key === KEY) render(); });
    render();
  }

  var page = document.body.getAttribute('data-page');
  seed();
  if (page === 'booking') bookingPage();
  else if (page === 'dashboard') dashboardPage();
})();
