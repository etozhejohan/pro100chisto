/* =====================================================================
   ПРО100 ЧИСТО: секция «Калькулятор» (calculator)
   Слева: выбор техники, срока, доставки и дополнений.
   Справа: «кассовый чек», который печатается и пересчитывается на лету.
   Формула: аренда = сумма цен за сутки × сутки; скидка = наибольший
   процент среди ступеней, где fromDays ≤ сутки (только на аренду);
   итог = аренда − скидка + доставка + дополнения. Всё округляется до рубля.
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App || !App.registerSection) return;

  var MINUS = '−';          // настоящий минус
  var TIMES = '×';          // знак умножения
  var MAX_DAYS_LIMIT = 365;
  var HINT_GAP = 2;              // подсказка о скидке, если до ступени не больше 2 суток

  /* состояние переживает повторный render (предпросмотр из админ-панели) */
  var mem = { sel: null, days: null, delivery: false, extras: [], printed: false };
  var inst = null;

  var SVG_CHECK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg>';
  var SVG_PLUS = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>';
  var SVG_MINUS = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14"/></svg>';
  var SVG_DROP = '<svg class="calc-range__drop" viewBox="0 0 40 48" aria-hidden="true" focusable="false">' +
    '<path class="calc-range__drop-body" d="M20 3C20 3 5 19.5 5 30a15 15 0 0 0 30 0C35 19.5 20 3 20 3z"/>' +
    '<path class="calc-range__drop-shine" d="M12.5 30.5a7.5 7.5 0 0 0 5 6.6"/></svg>';

  /* ------------------------------------------------------------------
     Модель: приводим содержимое к безопасному виду
     ------------------------------------------------------------------ */
  function num(v) {
    if (typeof v === 'string') v = v.replace(/\s+/g, '').replace(',', '.');
    v = Number(v);
    return isFinite(v) && v > 0 ? v : 0;
  }
  function str(v, fallback) {
    v = v === null || v === undefined ? '' : String(v).trim();
    return v || fallback || '';
  }
  function isOn(v) { return v === true || v === 1 || v === '1' || v === 'true'; }
  function pctText(p) { return String(Math.round(p * 100) / 100).replace('.', ','); }
  function daysWord(n) { return App.plural(n, 'сутки', 'суток', 'суток'); }
  function daysText(n) { return n + ' ' + daysWord(n); }
  /* «10 л», «1 л»: число не отрывается от короткой единицы измерения при переносе */
  function nb(s) { return String(s || '').replace(/(\d)\s+(?=[A-Za-zА-Яа-яЁё]{1,3}(?![A-Za-zА-Яа-яЁё]))/g, '$1\u00A0'); }
  function lowerFirst(s) { s = String(s || ''); return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; }

  function buildModel(content) {
    content = content || {};
    var calc = content.calculator || {};
    var cat = content.catalog && Array.isArray(content.catalog.items) ? content.catalog.items : [];
    var seen = {};
    var items = [];
    cat.forEach(function (it, i) {
      if (!it || it.available === false) return;
      var id = str(it.id, 'item-' + i);
      if (seen[id]) id = id + '-' + i;
      seen[id] = true;
      items.push({ id: id, name: str(it.name, 'Техника'), price: Math.round(num(it.priceDay)), image: str(it.image) });
    });

    var maxDays = Math.floor(Number(calc.maxDays));
    if (!(maxDays >= 1)) maxDays = 1;
    if (maxDays > MAX_DAYS_LIMIT) maxDays = MAX_DAYS_LIMIT;

    /* ступени скидок: сортируем и оставляем только те, что реально повышают процент
       (итог совпадает с правилом «наибольший процент среди fromDays ≤ сутки») */
    var raw = Array.isArray(calc.discounts) ? calc.discounts : [];
    var list = [];
    raw.forEach(function (d) {
      if (!d) return;
      var from = Math.floor(Number(d.fromDays)), pct = Number(d.percent);
      if (!(from >= 1) || !(pct > 0)) return;
      list.push({ from: from, pct: Math.min(100, pct) });
    });
    list.sort(function (a, b) { return a.from - b.from || b.pct - a.pct; });
    var tiers = [], best = 0;
    list.forEach(function (d) { if (d.pct > best) { best = d.pct; tiers.push(d); } });

    var dl = calc.delivery || {};
    var delivery = { enabled: isOn(dl.enabled), label: str(dl.label, 'Доставка'), price: Math.round(num(dl.price)), note: str(dl.note) };

    var extras = [], seenX = {};
    (Array.isArray(calc.extras) ? calc.extras : []).forEach(function (x, i) {
      if (!x || !str(x.name)) return;
      var id = str(x.id, 'extra-' + i);
      if (seenX[id]) id = id + '-' + i;
      seenX[id] = true;
      extras.push({ id: id, name: str(x.name), price: Math.round(num(x.price)) });
    });

    return {
      title: str(calc.title), subtitle: str(calc.subtitle), note: str(calc.note),
      button: str(calc.button, 'Пример брони'),
      brand: str(content.brand && content.brand.name),
      items: items, maxDays: maxDays, tiers: tiers,
      shownTiers: tiers.filter(function (t) { return t.from <= maxDays; }),
      delivery: delivery, extras: extras
    };
  }

  /* состояние по умолчанию + проверка сохранённого под новое содержимое */
  function buildState(m) {
    var ids = m.items.map(function (it) { return it.id; });
    var sel = Array.isArray(mem.sel) ? ids.filter(function (id) { return mem.sel.indexOf(id) > -1; }) : [];
    if (!sel.length && ids.length) sel = [ids[0]];
    var days = Math.round(Number(mem.days));
    if (!(days >= 1)) days = 1;
    if (days > m.maxDays) days = m.maxDays;
    var xIds = m.extras.map(function (x) { return x.id; });
    return {
      sel: sel, days: days,
      delivery: m.delivery.enabled && !!mem.delivery,
      extras: xIds.filter(function (id) { return (mem.extras || []).indexOf(id) > -1; })
    };
  }

  /* ------------------------------------------------------------------
     Расчёт
     ------------------------------------------------------------------ */
  function compute(m, s) {
    var days = s.days, rent = 0, lines = [], names = [], ids = [];
    m.items.forEach(function (it) {
      if (s.sel.indexOf(it.id) === -1) return;
      var sum = Math.round(it.price * days);
      rent += sum; names.push(it.name); ids.push(it.id);
      lines.push({ key: 'item:' + it.id, name: it.name, sub: App.fmtPrice(it.price) + ' ' + TIMES + ' ' + daysText(days), amount: App.fmtPrice(sum) });
    });
    var pct = 0, next = null;
    m.tiers.forEach(function (t) {
      if (t.from <= days) { if (t.pct > pct) pct = t.pct; }
      else if (!next && t.from <= m.maxDays) next = t;
    });
    var discount = Math.round(rent * pct / 100);
    if (pct > 0) {
      lines.push({ key: 'discount', kind: 'discount', name: 'Скидка за срок', chip: MINUS + pctText(pct) + '%', sub: 'от ' + tierFrom(m, days) + ' суток', amount: MINUS + App.fmtPrice(discount) });
    }
    var deliveryOn = m.delivery.enabled && s.delivery;
    var deliveryCost = deliveryOn ? Math.round(m.delivery.price) : 0;
    if (deliveryOn) lines.push({ key: 'delivery', name: m.delivery.label, sub: m.delivery.note, amount: App.fmtPrice(deliveryCost) });
    var extrasCost = 0, extraNames = [], extraIds = [];
    m.extras.forEach(function (x) {
      if (s.extras.indexOf(x.id) === -1) return;
      var p = Math.round(x.price);
      extrasCost += p; extraNames.push(x.name); extraIds.push(x.id);
      lines.push({ key: 'extra:' + x.id, name: x.name, sub: '', amount: App.fmtPrice(p) });
    });
    var total = rent - discount + deliveryCost + extrasCost;

    var parts = [names.join(' + ') + ' ' + TIMES + ' ' + daysText(days)];
    if (pct > 0) parts.push('скидка ' + pctText(pct) + '%');
    if (deliveryOn) parts.push(lowerFirst(m.delivery.label));
    extraNames.forEach(function (n) { parts.push(lowerFirst(n)); });
    var summary = parts.join('; ').replace(/[.\s]+$/, '') + '. Итого ' + App.fmtPrice(total);

    return {
      days: days, rent: rent, pct: pct, discount: discount, delivery: deliveryOn, deliveryCost: deliveryCost,
      extrasCost: extrasCost, total: total, lines: lines, next: next,
      ids: ids, names: names, extraNames: extraNames, extraIds: extraIds, summary: summary
    };
  }
  function tierFrom(m, days) {
    var from = 1, pct = 0;
    m.tiers.forEach(function (t) { if (t.from <= days && t.pct > pct) { pct = t.pct; from = t.from; } });
    return from;
  }

  /* ------------------------------------------------------------------
     Разметка
     ------------------------------------------------------------------ */
  function groupHtml(o) {
    return '<div class="calc-group' + (o.cls ? ' ' + o.cls : '') + '" role="group" aria-labelledby="' + o.id + '" data-calc-group="' + o.name + '"' +
      ' data-reveal="up" data-reveal-delay="' + (o.delay || 0) + '">' +
      '<span class="calc-group__ico" aria-hidden="true">' + App.icon(o.icon) + '</span>' +
      '<div class="calc-group__head">' +
        '<h3 class="calc-group__title" id="' + o.id + '">' + App.esc(o.title) + '</h3>' +
        (o.side || '') +
      '</div>' +
      '<div class="calc-group__body">' + o.body + '</div>' +
    '</div>';
  }

  function itemsHtml(m, s) {
    return '<div class="calc-items">' + m.items.map(function (it) {
      var on = s.sel.indexOf(it.id) > -1;
      return '<label class="calc-item">' +
        '<input class="calc-item__input" type="checkbox" name="calc-item" value="' + App.esc(it.id) + '"' + (on ? ' checked' : '') + '>' +
        '<span class="calc-item__box">' +
          '<span class="calc-item__img" aria-hidden="true">' + App.media(it.image, { alt: '', label: it.name, cls: 'calc-item__media' }) + '</span>' +
          '<span class="calc-item__text">' +
            '<span class="calc-item__name">' + App.esc(nb(it.name)) + '</span>' +
            '<span class="calc-item__price"><b>' + App.esc(App.fmtPrice(it.price)) + '</b> за сутки</span>' +
          '</span>' +
          '<span class="calc-item__check" aria-hidden="true">' + SVG_CHECK + '</span>' +
        '</span>' +
      '</label>';
    }).join('') + '</div>';
  }

  function daysHtml(m, s) {
    var max = m.maxDays, span = Math.max(1, max - 1);
    var tierDays = {};
    m.shownTiers.forEach(function (t) { tierDays[t.from] = t; });
    var ticks = '';
    var every = max <= 31;
    for (var d = 1; d <= max; d++) {
      var isTier = !!tierDays[d], labeled = d === 1 || d === max || isTier;
      if (!every && !labeled) continue;
      ticks += '<i class="calc-range__tick' + (isTier ? ' calc-range__tick--tier' : '') + (labeled ? ' calc-range__tick--num' : '') + '"' +
        ' data-day="' + d + '" style="--t:' + ((d - 1) / span).toFixed(5) + '">' + (labeled ? '<span>' + d + '</span>' : '') + '</i>';
    }
    var tiers = m.shownTiers.length ? '<div class="calc-tiers" role="group" aria-label="Скидки за срок аренды">' + m.shownTiers.map(function (t) {
      return '<button class="calc-tier" type="button" data-calc-tier="' + t.from + '" data-pct="' + t.pct + '">' +
        '<span class="calc-tier__from">от ' + t.from + ' суток</span>' +
        '<b class="calc-tier__pct">' + MINUS + pctText(t.pct) + '%</b></button>';
    }).join('') + '</div>' : '';

    if (max <= 1) {
      return '<p class="calc-single"><b>1 сутки</b><span>Аренда оформляется на одни сутки.</span></p>';
    }
    return '<div class="calc-range" data-calc-range style="--p:' + ((s.days - 1) / span).toFixed(5) + '">' +
        '<div class="calc-range__rail">' +
          '<div class="calc-range__track" aria-hidden="true"><span class="calc-range__fillmover"><i class="calc-range__fill"></i></span></div>' +
          '<input class="calc-range__input" type="range" min="1" max="' + max + '" step="1" value="' + s.days + '"' +
            ' aria-label="Срок аренды в сутках" aria-valuetext="' + App.esc(daysText(s.days)) + '" data-calc-days>' +
          '<div class="calc-range__mover" aria-hidden="true">' +
            '<span class="calc-range__thumb">' + SVG_DROP + '</span>' +
            '<span class="calc-range__bubble"><span class="calc-range__bubble-in" data-calc-bubble><b>' + s.days + '</b> ' + daysWord(s.days) + '</span></span>' +
          '</div>' +
        '</div>' +
        '<div class="calc-range__ticks" aria-hidden="true">' + ticks + '</div>' +
      '</div>' + tiers;
  }

  function stepperHtml(m) {
    if (m.maxDays <= 1) return '';
    return '<div class="calc-stepper">' +
      '<button class="calc-stepper__btn" type="button" data-calc-step="-1" aria-label="Уменьшить срок на сутки">' + SVG_MINUS + '</button>' +
      '<button class="calc-stepper__btn" type="button" data-calc-step="1" aria-label="Увеличить срок на сутки">' + SVG_PLUS + '</button>' +
    '</div>';
  }

  function optHtml(o) {
    return '<label class="calc-opt' + (o.sw ? ' calc-opt--switch' : '') + '">' +
      '<input class="calc-opt__input" type="checkbox"' + (o.sw ? ' role="switch"' : '') + ' ' + o.attr + (o.on ? ' checked' : '') + '>' +
      '<span class="calc-opt__box">' +
        (o.sw ? '' : '<span class="calc-opt__mark" aria-hidden="true">' + SVG_CHECK + '</span>') +
        '<span class="calc-opt__text"><span class="calc-opt__name">' + App.esc(nb(o.name)) + '</span>' +
          (o.note ? '<span class="calc-opt__note">' + App.esc(o.note) + '</span>' : '') + '</span>' +
        '<span class="calc-opt__price">' + App.esc(o.price > 0 ? '+' + App.fmtPrice(o.price) : 'Бесплатно') + '</span>' +
        (o.sw ? '<span class="calc-switch" aria-hidden="true"><i></i></span>' : '') +
      '</span>' +
    '</label>';
  }

  function receiptHtml(m) {
    var mark = typeof window.P100_LOGO_MARK === 'string' ? window.P100_LOGO_MARK : '';
    return '<div class="calc-receipt" data-calc-receipt>' +
      '<div class="calc-receipt__slot" aria-hidden="true"><i class="calc-receipt__led"></i></div>' +
      '<div class="calc-receipt__feed">' +
        '<div class="calc-receipt__paper">' +
          '<div class="calc-receipt__swing" data-calc-swing>' +
            '<div class="calc-receipt__sheet" aria-hidden="true" data-calc-sheet><i></i></div>' +
            '<div class="calc-receipt__content" data-calc-content>' +
              '<div class="calc-receipt__head" data-calc-flip>' +
                '<span class="calc-receipt__brand">' + (mark ? '<span class="calc-receipt__mark" aria-hidden="true">' + mark + '</span>' : '') +
                  '<span>' + App.esc(m.brand) + '</span></span>' +
                '<span class="calc-receipt__cap">Предварительный расчёт</span>' +
              '</div>' +
              '<ul class="calc-receipt__lines" data-calc-lines></ul>' +
              '<div class="calc-receipt__rule" aria-hidden="true" data-calc-flip></div>' +
              '<div class="calc-receipt__total" data-calc-flip>' +
                '<span class="calc-receipt__total-label">Итого<small data-calc-total-sub></small></span>' +
                '<span class="calc-odo" aria-hidden="true" data-calc-odo><span class="calc-odo__digits" data-calc-odo-digits></span><span class="calc-odo__cur">₽</span></span>' +
                '<span class="visually-hidden" aria-live="polite" data-calc-live></span>' +
              '</div>' +
              '<div class="calc-receipt__perks" data-calc-flip>' +
                '<span class="chip calc-save" data-calc-save hidden>' +
                  '<span class="calc-save__ico calc-save__ico--day">' + App.icon('percent') + '</span>' +
                  '<span class="calc-save__ico calc-save__ico--ny">' + App.icon('gift') + '</span>' +
                  '<span data-calc-save-text></span></span>' +
                '<button class="calc-hint" type="button" data-calc-hint hidden>' +
                  '<span class="calc-hint__ico" aria-hidden="true">' + SVG_PLUS + '</span><span data-calc-hint-text></span></button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="calc-receipt__foot" data-calc-flip data-calc-foot>' +
        (m.note ? '<p class="calc-receipt__note">' + App.nl2br(m.note) + '</p>' : '') +
        '<button class="btn btn--primary btn--lg btn--block calc-receipt__btn" type="button" data-calc-book data-magnetic data-ripple>' + App.esc(m.button) + '</button>' +
      '</div>' +
    '</div>';
  }

  function render(el, content) {
    var m = buildModel(content);
    var lay = null;
    ((content && content.layout) || []).forEach(function (x) { if (x && x.id === 'calculator') lay = x; });
    var enabled = !lay || lay.enabled !== false;

    if (!m.items.length) {            // пустой каталог: считать нечего
      el.innerHTML = '';
      el.hidden = true;
      inst = null;
      return;
    }
    el.hidden = !enabled;

    var s = buildState(m);
    inst = { el: el, m: m, s: s, timers: [], observers: [], raf: 0, last: null, cols: [] };

    var groups = groupHtml({
      name: 'items', id: 'calc-t-items', icon: 'vacuum', title: 'Техника', delay: 0,
      side: m.items.length > 1 ? '<span class="calc-group__hint" data-calc-items-hint>Можно выбрать несколько</span>' : '',
      body: itemsHtml(m, s)
    });
    groups += groupHtml({
      name: 'days', cls: 'calc-group--days', id: 'calc-t-days', icon: 'calendar', title: 'Срок аренды', delay: 80,
      side: stepperHtml(m), body: daysHtml(m, s)
    });
    if (m.delivery.enabled) {
      groups += groupHtml({
        name: 'delivery', id: 'calc-t-delivery', icon: 'truck', title: 'Доставка', delay: 160,
        body: optHtml({ sw: true, attr: 'data-calc-delivery', on: s.delivery, name: m.delivery.label, note: m.delivery.note, price: m.delivery.price })
      });
    }
    if (m.extras.length) {
      groups += groupHtml({
        name: 'extras', id: 'calc-t-extras', icon: 'droplet', title: 'Дополнительно', delay: 240,
        body: '<div class="calc-opts">' + m.extras.map(function (x) {
          return optHtml({ attr: 'data-calc-extra value="' + App.esc(x.id) + '"', on: s.extras.indexOf(x.id) > -1, name: x.name, price: x.price });
        }).join('') + '</div>'
      });
    }

    el.innerHTML = '<div class="container calc">' +
      '<div class="sec-head" data-reveal="up">' +
        '<h2 class="sec-title">' + App.esc(m.title) + '</h2>' +
        (m.subtitle ? '<p class="sec-sub">' + App.esc(m.subtitle) + '</p>' : '') +
      '</div>' +
      '<div class="calc__grid">' +
        '<form class="calc__controls" novalidate data-calc-form>' + groups + '</form>' +
        '<div class="calc-bar" data-calc-bar aria-hidden="true">' +
          '<div class="calc-bar__in">' +
            '<span class="calc-bar__sum"><span class="calc-bar__label"><span class="calc-bar__word">Итого </span><span data-calc-bar-label></span><span class="calc-bar__pct" data-calc-bar-pct></span></span><b class="calc-bar__total" data-calc-bar-total></b></span>' +
            '<button class="btn btn--primary btn--sm calc-bar__btn" type="button" tabindex="-1" data-calc-book data-ripple>Пример брони</button>' +
          '</div>' +
        '</div>' +
        '<aside class="calc__aside" aria-label="Расчёт стоимости аренды">' + receiptHtml(m) + '</aside>' +
      '</div>' +
    '</div>';
  }

  /* ------------------------------------------------------------------
     Мелкие анимационные помощники (только transform и opacity)
     ------------------------------------------------------------------ */
  function canAnimate() { return !App.reducedMotion && typeof Element !== 'undefined' && !!Element.prototype.animate; }
  function anim(node, frames, opts) {
    if (!node || !canAnimate()) return null;
    try { return node.animate(frames, opts); } catch (e) { return null; }
  }
  function later(fn, ms) {
    if (!inst) return 0;
    var I = inst, id = setTimeout(function () {
      var k = I.timers.indexOf(id);
      if (k > -1) I.timers.splice(k, 1);
      if (inst === I) fn();
    }, ms);
    I.timers.push(id);
    return id;
  }
  /* положение элемента по вертикали внутри root без учёта transform */
  function topIn(node, root) {
    var y = 0;
    while (node && node !== root) { y += node.offsetTop; node = node.offsetParent; }
    return y;
  }

  function inView(node) {
    if (!node || !node.getBoundingClientRect) return false;
    var b = node.getBoundingClientRect();
    return b.width > 0 && b.bottom > 0 && b.top < (window.innerHeight || document.documentElement.clientHeight);
  }

  /* искры на чипе скидки */
  function burst(target) {
    if (!target || !canAnimate()) return;
    var n = 14;
    for (var i = 0; i < n; i++) {
      var sp = document.createElement('i');
      sp.className = 'calc-spark calc-spark--' + (i % 3);
      target.appendChild(sp);
      var ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
      var dist = 26 + Math.random() * 34;
      var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 6;
      var a = anim(sp, [
        { transform: 'translate(-50%,-50%) translate(0,0) scale(.2) rotate(0deg)', opacity: 1 },
        { transform: 'translate(-50%,-50%) translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(1) rotate(90deg)', opacity: 1, offset: 0.55 },
        { transform: 'translate(-50%,-50%) translate(' + (dx * 1.25).toFixed(1) + 'px,' + (dy * 1.25 + 10).toFixed(1) + 'px) scale(0) rotate(160deg)', opacity: 0 }
      ], { duration: 620 + Math.random() * 320, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      (function (node, a) {
        var kill = function () { if (node.parentNode) node.parentNode.removeChild(node); };
        if (a) { a.onfinish = kill; a.oncancel = kill; } else kill();
      })(sp, a);
    }
  }

  /* одометр: колонка на каждый разряд, лента 0–9 сдвигается через transform */
  function odoSet(I, value, instant) {
    var box = I.odoDigits;
    if (!box) return;
    var sVal = String(Math.max(0, Math.round(value)));
    var len = sVal.length, cols = I.cols, i;
    I.odo.classList.toggle('is-instant', !!instant);
    I.odo.classList.toggle('calc-odo--long', len >= 6);
    while (cols.length < len) {                       // новый старший разряд
      var col = document.createElement('span');
      col.className = 'calc-odo__col';
      var strip = '';
      for (i = 0; i < 10; i++) strip += '<span>' + i + '</span>';
      col.innerHTML = '<span class="calc-odo__strip" style="transform:translateY(0%)">' + strip + '</span>';
      box.insertBefore(col, box.firstChild);
      cols.push(col);
      if (!instant) anim(col, [{ opacity: 0, transform: 'translateY(40%)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    while (cols.length > len) { var dead = cols.pop(); if (dead.parentNode) dead.parentNode.removeChild(dead); }
    void box.offsetWidth;                              // чтобы новые колонки стартовали с нуля
    for (i = 0; i < len; i++) {
      var digit = Number(sVal.charAt(len - 1 - i));
      var st = cols[i].firstChild;
      st.style.transitionDelay = instant ? '0ms' : (i * 45) + 'ms';
      st.style.transform = 'translateY(' + (-digit * 10) + '%)';
      cols[i].classList.toggle('calc-odo__col--gap', i > 0 && i % 3 === 0);
    }
    if (instant) { void box.offsetWidth; I.odo.classList.remove('is-instant'); }
  }

  /* плавный пересчёт числа в мобильной строке итога */
  function tweenBar(I, to) {
    var node = I.barTotal;
    if (!node) return;
    var from = I.barValue;
    I.barValue = to;
    if (I.raf) { cancelAnimationFrame(I.raf); I.raf = 0; }
    if (from === undefined || from === to || App.reducedMotion || !window.requestAnimationFrame) { node.textContent = App.fmtPrice(to); return; }
    var t0 = 0, dur = 420;
    var step = function (t) {
      if (inst !== I) return;
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      node.textContent = App.fmtPrice(from + (to - from) * e);
      I.raf = k < 1 ? requestAnimationFrame(step) : 0;
    };
    I.raf = requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------------
     Обновление интерфейса
     ------------------------------------------------------------------ */
  function lineNode(l) {
    var li = document.createElement('li');
    li.className = 'calc-line' + (l.kind ? ' calc-line--' + l.kind : '');
    li.setAttribute('data-key', l.key);
    li.innerHTML = '<span class="calc-line__main"><span class="calc-line__name"></span><span class="calc-line__sub"></span></span>' +
      '<span class="calc-line__amount"></span>';
    return li;
  }
  function fillLine(li, l, animate) {
    var name = li.querySelector('.calc-line__name'), sub = li.querySelector('.calc-line__sub'), amount = li.querySelector('.calc-line__amount');
    var nameHtml = App.esc(nb(l.name)) + (l.chip ? ' <span class="chip chip--sun calc-line__chip" data-calc-chip>' + App.esc(l.chip) + '</span>' : '');
    if (li.__name !== nameHtml) { name.innerHTML = nameHtml; li.__name = nameHtml; }
    if (sub.textContent !== (l.sub || '')) sub.textContent = l.sub || '';
    sub.hidden = !l.sub;
    if (amount.textContent !== l.amount) {
      amount.textContent = l.amount;
      if (animate && li.__ready) anim(amount, [{ opacity: 0.25, transform: 'translateY(-5px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    li.__ready = true;
  }

  function update(reason, quiet) {
    var I = inst;
    if (!I) return;
    var m = I.m, s = I.s, r = compute(m, s), prev = I.last;
    var animate = !!prev && !quiet && canAnimate();

    mem.sel = s.sel.slice(); mem.days = s.days; mem.delivery = s.delivery; mem.extras = s.extras.slice();

    /* --- левая часть --- */
    if (I.range) {
      var span = Math.max(1, m.maxDays - 1);
      I.rangeBox.style.setProperty('--p', ((s.days - 1) / span).toFixed(5));
      if (Number(I.range.value) !== s.days) I.range.value = String(s.days);
      I.range.setAttribute('aria-valuetext', daysText(s.days));
      var bubbleHtml = '<b>' + s.days + '</b> ' + daysWord(s.days);
      if (I.bubble.__html !== bubbleHtml) {
        I.bubble.innerHTML = bubbleHtml; I.bubble.__html = bubbleHtml;
        if (animate) anim(I.bubble, [{ transform: 'scale(.82)' }, { transform: 'scale(1.08)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
      }
      I.ticks.forEach(function (t) { t.classList.toggle('is-on', Number(t.getAttribute('data-day')) <= s.days); });
      I.steps.forEach(function (b) {
        var dir = Number(b.getAttribute('data-calc-step'));
        b.disabled = dir < 0 ? s.days <= 1 : s.days >= m.maxDays;
      });
    }
    I.tiers.forEach(function (b) {
      var from = Number(b.getAttribute('data-calc-tier')), pct = Number(b.getAttribute('data-pct'));
      var reached = from <= s.days, current = reached && pct === r.pct;
      var was = b.classList.contains('is-current');
      b.classList.toggle('is-reached', reached);
      b.classList.toggle('is-current', current);
      b.setAttribute('aria-pressed', current ? 'true' : 'false');
      if (current && !was && animate) anim(b, [{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: 0.45 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    });
    I.groups.forEach(function (g) {
      var n = g.getAttribute('data-calc-group');
      g.classList.toggle('is-active', n === 'items' || n === 'days' || (n === 'delivery' && s.delivery) || (n === 'extras' && s.extras.length > 0));
    });

    /* --- чек: запоминаем положения до изменений (для плавного сдвига) --- */
    var root = I.receipt, flipNodes = [], before = [], oldH = 0;
    if (animate) {
      flipNodes = Array.prototype.slice.call(I.lines.children).filter(function (li) { return !li.__leaving; }).concat(I.flips);
      before = flipNodes.map(function (n) { return topIn(n, root); });
      oldH = I.content.offsetHeight;
    }

    var have = {};
    Array.prototype.slice.call(I.lines.children).forEach(function (li) { if (!li.__leaving) have[li.getAttribute('data-key')] = li; });
    var want = {}, fresh = [];
    r.lines.forEach(function (l) { want[l.key] = true; });

    Object.keys(have).forEach(function (key) {        // строка больше не нужна
      if (want[key]) return;
      var li = have[key];
      if (!animate) { I.lines.removeChild(li); return; }
      li.__leaving = true;
      li.style.top = li.offsetTop + 'px';
      li.classList.add('is-leaving');
      var a = anim(li, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(18px)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      var kill = function () { if (li.parentNode) li.parentNode.removeChild(li); };
      if (a) { a.onfinish = kill; a.oncancel = kill; } else kill();
    });

    var cursor = null;                                 // последний «живой» узел в нужном порядке
    r.lines.forEach(function (l) {
      var li = have[l.key];
      if (!li) { li = lineNode(l); fresh.push(li); }
      fillLine(li, l, animate);
      var ref = cursor ? cursor.nextSibling : I.lines.firstChild;
      while (ref && ref.__leaving) ref = ref.nextSibling;
      if (ref !== li) I.lines.insertBefore(li, ref);
      cursor = li;
    });

    /* --- итог, чипы, подсказка --- */
    I.totalSub.textContent = 'за ' + daysText(s.days);
    odoSet(I, r.total, !animate);
    I.save.hidden = !(r.discount > 0);
    if (r.discount > 0) I.saveText.textContent = 'Вы экономите ' + App.fmtPrice(r.discount);
    var hint = null;
    if (r.next && r.next.from - s.days <= HINT_GAP) {
      var gap = r.next.from - s.days;
      hint = 'Добавьте ещё ' + (gap === 1 ? 'сутки' : daysText(gap)) + ' и получите скидку ' + pctText(r.next.pct) + '%';
      I.hint.setAttribute('data-days', String(r.next.from));
    }
    I.hint.hidden = !hint;
    if (hint) I.hintText.textContent = hint;

    I.barLabel.textContent = 'за ' + daysText(s.days);
    I.barPct.textContent = r.pct > 0 ? ', ' + MINUS + pctText(r.pct) + '%' : '';
    tweenBar(I, r.total);

    clearTimeout(I.liveTimer);
    I.liveTimer = later(function () { I.live.textContent = r.summary; }, 700);

    I.last = r;
    if (!animate) return;

    /* --- анимации чека --- */
    var ease = 'cubic-bezier(.22,1,.36,1)';
    flipNodes.forEach(function (n, i) {
      if (!n.parentNode || n.__leaving) return;
      var d = before[i] - topIn(n, root);
      if (Math.abs(d) > 0.5) anim(n, [{ transform: 'translateY(' + d + 'px)' }, { transform: 'translateY(0)' }], { duration: 460, easing: ease, composite: 'add' });
    });
    var dh = oldH - I.content.offsetHeight;            // лист бумаги «выезжает» или «втягивается»
    if (Math.abs(dh) > 0.5) anim(I.sheet, [{ transform: 'translateY(' + dh + 'px)' }, { transform: 'translateY(0)' }], { duration: 460, easing: ease, composite: 'add' });
    fresh.forEach(function (li, i) {                    // новые строки печатаются по одной
      anim(li, [{ opacity: 0, transform: 'translateY(-16px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 90, easing: ease, fill: 'backwards' });
    });

    if (prev && prev.total !== r.total) {
      var now = Date.now();
      if (!I.swingAt || now - I.swingAt > 380) {        // чек покачивается
        I.swingAt = now;
        anim(I.swing, [
          { transform: 'rotate(0deg)' }, { transform: 'rotate(.9deg)', offset: 0.22 }, { transform: 'rotate(-.6deg)', offset: 0.5 },
          { transform: 'rotate(.25deg)', offset: 0.76 }, { transform: 'rotate(0deg)' }
        ], { duration: 640, easing: 'ease-out' });
        anim(I.led, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0.35, transform: 'scale(1.9)', offset: 0.4 }, { opacity: 1, transform: 'scale(1)' }], { duration: 520, easing: 'ease-out' });
      }
    }
    if (prev && r.pct > prev.pct && r.discount > 0) {   // новая ступень скидки: искры на чипе
      later(function () {
        var chip = I.lines.querySelector('[data-calc-chip]');
        var tier = I.el.querySelector('.calc-tier.is-current .calc-tier__pct');
        if (chip) {
          anim(chip, [{ transform: 'scale(1)' }, { transform: 'scale(1.28) rotate(-4deg)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.34,1.56,.64,1)' });
          burst(chip);
        }
        if (tier) burst(tier);
        /* общий пузырьковый всплеск из effects.js: там, где человек сейчас смотрит */
        var spot = inView(chip) ? chip : (inView(tier) ? tier : null);
        if (spot && window.Fx && typeof window.Fx.burst === 'function') {
          var b = spot.getBoundingClientRect();
          try { window.Fx.burst(b.left + b.width / 2, b.top + b.height / 2, { count: 7, spread: 62, size: [6, 16] }); } catch (e) {}
        }
      }, prev.pct > 0 ? 40 : 200);
    }
  }

  /* ------------------------------------------------------------------
     Поведение
     ------------------------------------------------------------------ */
  function setDays(n, quiet) {
    var I = inst; if (!I) return;
    n = Math.round(Number(n));
    if (!(n >= 1)) n = 1;
    if (n > I.m.maxDays) n = I.m.maxDays;
    if (n === I.s.days) { if (I.range && Number(I.range.value) !== n) I.range.value = String(n); return; }
    I.s.days = n;
    update('days', quiet);
  }

  function flashItemsHint(I, box) {
    anim(box, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 360, easing: 'ease-out' });
    var h = I.itemsHint;
    if (!h) { App.toast('Нужна хотя бы одна позиция', 'info'); return; }
    if (!h.__text) h.__text = h.textContent;
    h.textContent = 'Нужна хотя бы одна позиция';
    h.classList.add('is-warn');
    h.setAttribute('role', 'status');
    clearTimeout(I.hintTimer);
    I.hintTimer = later(function () { h.textContent = h.__text; h.classList.remove('is-warn'); h.removeAttribute('role'); }, 2600);
  }

  function doBook() {
    var I = inst; if (!I || !I.last) return;
    var r = I.last;
    App.book({
      item: r.ids[0], items: r.ids.slice(), itemName: r.names.join(', '),
      days: r.days, delivery: !!r.delivery, extras: r.extraNames.slice(), extraIds: r.extraIds.slice(),
      total: r.total, summary: r.summary, source: 'calculator'
    });
  }

  function init(el) {
    var I = inst;
    if (!I || I.el !== el) return;
    var q = function (sel) { return el.querySelector(sel); };
    var qa = function (sel) { return Array.prototype.slice.call(el.querySelectorAll(sel)); };

    I.form = q('[data-calc-form]');
    I.rangeBox = q('[data-calc-range]');
    I.range = q('[data-calc-days]');
    I.bubble = q('[data-calc-bubble]');
    I.ticks = qa('.calc-range__tick');
    I.steps = qa('[data-calc-step]');
    I.tiers = qa('[data-calc-tier]');
    I.groups = qa('[data-calc-group]');
    I.itemsHint = q('[data-calc-items-hint]');
    I.receipt = q('[data-calc-receipt]');
    I.swing = q('[data-calc-swing]');
    I.sheet = q('[data-calc-sheet]');
    I.content = q('[data-calc-content]');
    I.lines = q('[data-calc-lines]');
    I.flips = qa('[data-calc-flip]');
    I.led = q('.calc-receipt__led');
    I.odo = q('[data-calc-odo]');
    I.odoDigits = q('[data-calc-odo-digits]');
    I.totalSub = q('[data-calc-total-sub]');
    I.live = q('[data-calc-live]');
    I.save = q('[data-calc-save]');
    I.saveText = q('[data-calc-save-text]');
    I.hint = q('[data-calc-hint]');
    I.hintText = q('[data-calc-hint-text]');
    I.bar = q('[data-calc-bar]');
    I.barLabel = q('[data-calc-bar-label]');
    I.barPct = q('[data-calc-bar-pct]');
    I.barTotal = q('[data-calc-bar-total]');
    I.barBtn = q('.calc-bar__btn');
    if (I.bubble) I.bubble.__html = I.bubble.innerHTML;

    I.form.addEventListener('submit', function (e) { e.preventDefault(); });

    /* техника, доставка, дополнения */
    I.form.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.type !== 'checkbox') return;
      if (t.name === 'calc-item') {
        var ids = qa('input[name="calc-item"]').filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
        if (!ids.length) {                               // минимум одна позиция
          t.checked = true;
          flashItemsHint(I, t.parentNode.querySelector('.calc-item__box'));
          return;
        }
        I.s.sel = I.m.items.map(function (it) { return it.id; }).filter(function (id) { return ids.indexOf(id) > -1; });
        update('items');
      } else if (t.hasAttribute('data-calc-delivery')) {
        I.s.delivery = t.checked;
        update('delivery');
      } else if (t.hasAttribute('data-calc-extra')) {
        I.s.extras = qa('[data-calc-extra]').filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
        update('extras');
      }
    });

    /* срок */
    if (I.range) {
      I.range.addEventListener('input', function () { setDays(I.range.value); });
      I.range.addEventListener('change', function () { setDays(I.range.value); });
      var drag = function (on) { return function () { I.rangeBox.classList.toggle('is-dragging', on); }; };
      I.range.addEventListener('pointerdown', drag(true));
      I.range.addEventListener('pointerup', drag(false));
      I.range.addEventListener('pointercancel', drag(false));
      I.range.addEventListener('blur', drag(false));
    }
    el.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-calc-step],[data-calc-tier],[data-calc-hint],[data-calc-book]') : null;
      if (!t || !el.contains(t)) return;
      if (t.hasAttribute('data-calc-step')) setDays(I.s.days + Number(t.getAttribute('data-calc-step')));
      else if (t.hasAttribute('data-calc-tier')) setDays(t.getAttribute('data-calc-tier'));
      else if (t.hasAttribute('data-calc-hint')) setDays(t.getAttribute('data-days'));
      else if (t.hasAttribute('data-calc-book')) doBook();
    });

    /* если файл картинки не загрузился, показываем фирменную заглушку вместо «битой» иконки */
    I.form.addEventListener('error', function (e) {
      var t = e.target;
      if (!t || t.tagName !== 'IMG' || !t.parentNode || !t.parentNode.classList.contains('calc-item__img')) return;
      t.parentNode.innerHTML = App.media('', { alt: '', label: '', cls: 'calc-item__media' });
    }, true);

    update('init', true);

    /* чек «печатается» при первом появлении на экране */
    var hasIO = typeof IntersectionObserver !== 'undefined';
    if (!mem.printed && hasIO && canAnimate()) {
      I.receipt.classList.add('calc-receipt--wait');
      var ioPrint = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          mem.printed = true;
          I.receipt.classList.remove('calc-receipt--wait');
          I.receipt.classList.add('is-printing');
          later(function () { I.receipt.classList.remove('is-printing'); }, 1500);
          ioPrint.disconnect();
        });
      }, { threshold: 0.12 });
      ioPrint.observe(I.receipt);
      I.observers.push(ioPrint);
    } else {
      mem.printed = true;
    }

    /* мобильная строка итога: видна, пока человек выбирает, и прячется, когда виден сам чек */
    if (hasIO && I.bar) {
      var seen = { form: false, receipt: false };
      var sync = function () {
        var show = seen.form && !seen.receipt;
        I.bar.classList.toggle('is-shown', show);
        I.bar.setAttribute('aria-hidden', show ? 'false' : 'true');
        if (I.barBtn) I.barBtn.tabIndex = show ? 0 : -1;
      };
      var ioForm = new IntersectionObserver(function (en) { seen.form = en[en.length - 1].isIntersecting; sync(); }, { rootMargin: '-25% 0px -30% 0px' });
      var ioReceipt = new IntersectionObserver(function (en) { seen.receipt = en[en.length - 1].isIntersecting; sync(); }, { rootMargin: '0px 0px -120px 0px' });
      ioForm.observe(I.form);
      ioReceipt.observe(I.content);
      I.observers.push(ioForm, ioReceipt);
    }
  }

  function destroy() {
    var I = inst;
    if (!I) return;
    I.timers.forEach(function (id) { clearTimeout(id); });
    I.observers.forEach(function (o) { try { o.disconnect(); } catch (e) {} });
    if (I.raf) cancelAnimationFrame(I.raf);
    inst = null;
  }

  App.registerSection('calculator', { render: render, init: init, destroy: destroy });
})();
