/* =====================================================================
   ПРО100 ЧИСТО: секция «Преимущества» (benefits).
   Бенто-сетка карточек, «прожектор» за курсором, прорисовка иконок,
   всплывающие пузыри и акцентная карточка с водой. Агент: benefits.
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App) return;

  var MAX_DELAY_STEPS = 8;

  /* Пузыри на фоне секции: [слева %, размер px, длительность с, сдвиг старта с, качание px].
     Набор постоянный, чтобы повторный render не «перетряхивал» фон. */
  var BUBBLES = [
    [3, 22, 27, -3, 14], [10, 46, 36, -19, 22], [18, 14, 23, -9, 10], [26, 30, 31, -25, 18],
    [35, 18, 25, -2, 12], [43, 64, 42, -31, 26], [52, 12, 21, -12, 8], [60, 26, 29, -6, 16],
    [68, 40, 37, -22, 20], [76, 16, 24, -15, 10], [85, 54, 40, -8, 24], [93, 20, 26, -17, 12]
  ];

  /* Волны акцентной карточки. Каждая кривая периодична на половине ширины,
     поэтому сдвиг на 50% даёт бесшовное движение. */
  var WAVES = [
    ['benefits-card__wave--back', 'M0 34 Q300 -2 600 34 T1200 34 T1800 34 T2400 34 V120 H0Z'],
    ['benefits-card__wave--mid', 'M0 56 Q150 36 300 56 T600 56 T900 56 T1200 56 T1500 56 T1800 56 T2100 56 T2400 56 V120 H0Z'],
    ['benefits-card__wave--front', 'M0 66 Q300 40 600 66 T1200 66 T1800 66 T2400 66 V120 H0Z']
  ];

  function bgHtml() {
    var bubbles = BUBBLES.map(function (b) {
      return '<span class="benefits__lane" style="--x:' + b[0] + '%;--s:' + b[1] + 'px;--t:' + b[2] + 's;--dl:' + b[3] + 's;--sway:' + b[4] + 'px">' +
        '<span class="benefits__bubble"></span></span>';
    }).join('');
    return '<div class="benefits__bg" aria-hidden="true">' +
      '<span class="benefits__blob benefits__blob--a"></span>' +
      '<span class="benefits__blob benefits__blob--b"></span>' +
      '<span class="benefits__blob benefits__blob--c"></span>' +
      '<span class="benefits__mark" data-parallax="0.12">' +
        '<svg class="benefits__mark-svg" viewBox="0 0 200 240" focusable="false">' +
          '<path class="benefits__mark-drop" d="M100 8C100 8 22 104 22 152a78 78 0 0 0 156 0C178 104 100 8 100 8Z"/>' +
          '<path class="benefits__mark-shine" d="M52 156a48 48 0 0 0 34 44"/>' +
          '<circle class="benefits__mark-dot" cx="132" cy="120" r="9"/>' +
          '<circle class="benefits__mark-dot" cx="150" cy="150" r="4.5"/>' +
        '</svg>' +
      '</span>' +
      '<div class="benefits__bubbles">' + bubbles + '</div>' +
    '</div>';
  }

  function waterHtml() {
    return '<span class="benefits-card__water" aria-hidden="true"><span class="benefits-card__water-bob">' +
      WAVES.map(function (w) {
        return '<svg class="benefits-card__wave ' + w[0] + '" viewBox="0 0 2400 120" preserveAspectRatio="none" focusable="false"><path d="' + w[1] + '"/></svg>';
      }).join('') +
      '</span></span>';
  }

  function sudsHtml() {
    return '<span class="benefits-card__suds" aria-hidden="true">' +
      '<span class="benefits-card__sud benefits-card__sud--1"></span>' +
      '<span class="benefits-card__sud benefits-card__sud--2"></span>' +
      '<span class="benefits-card__sud benefits-card__sud--3"></span>' +
      '<span class="benefits-card__sud benefits-card__sud--4"></span>' +
      '</span>';
  }

  function cardHtml(item, i) {
    var hero = i === 0;
    var title = item.title ? '<h3 class="benefits-card__title">' + App.esc(item.title) + '</h3>' : '';
    var text = item.text ? '<p class="benefits-card__text">' + App.nl2br(item.text) + '</p>' : '';
    return '<li class="benefits__cell' + (hero ? ' benefits__cell--hero' : '') + '" style="--i:' + i + '"' +
        ' data-reveal="up" data-reveal-delay="' + (Math.min(i, MAX_DELAY_STEPS) * 80) + '">' +
      '<div class="benefits-card' + (hero ? ' benefits-card--hero' : '') + '">' +
        (hero ? sudsHtml() + waterHtml() : '<span class="benefits-card__ghost" aria-hidden="true">' + App.icon(item.icon || 'sparkles') + '</span>') +
        '<div class="benefits-card__body">' +
          '<span class="benefits-card__bubble" aria-hidden="true">' +
            '<span class="benefits-card__bubble-bg"></span>' +
            App.icon(item.icon || 'sparkles') +
          '</span>' +
          title + text +
        '</div>' +
      '</div>' +
    '</li>';
  }

  function render(el, content) {
    var c = (content && content.benefits) || {};
    var items = (Array.isArray(c.items) ? c.items : []).filter(function (it) {
      return it && (String(it.title || '').trim() || String(it.text || '').trim());
    });
    var n = items.length;
    var title = String(c.title || '').trim();
    var sub = String(c.subtitle || '').trim();

    var head = '';
    if (title || sub) {
      head = '<div class="sec-head" data-reveal="up">' +
        (title ? '<h2 class="sec-title" id="benefits-title">' + App.esc(title) + '</h2>' : '') +
        (sub ? '<p class="sec-sub">' + App.nl2br(sub) + '</p>' : '') +
        '</div>';
    }
    var grid = n
      ? '<ul class="benefits__grid benefits__grid--n' + Math.min(n, 10) + '" role="list">' + items.map(cardHtml).join('') + '</ul>'
      : '';

    el.classList.add('benefits');
    if (title) el.setAttribute('aria-labelledby', 'benefits-title'); else el.removeAttribute('aria-labelledby');
    el.innerHTML = bgHtml() + '<div class="container benefits__inner">' + head + grid + '</div>';
  }

  function init(el) {
    var st = el.__benefits = { io: null, seenIo: null, ro: null, raf: 0, off: [] };
    var grid = App.qs('.benefits__grid', el);
    var cells = App.qsa('.benefits__cell', el);

    /* --- прорисовка иконок: нормализуем длину контуров, дальше работает CSS --- */
    if (!App.reducedMotion) {
      App.qsa('.benefits-card__bubble .ico', el).forEach(function (svg) {
        App.qsa('path,circle,line,polyline,polygon,rect,ellipse', svg).forEach(function (shape, k) {
          shape.setAttribute('pathLength', '1');
          shape.style.setProperty('--k', String(Math.min(k, 6)));
        });
      });
      el.classList.add('benefits--draw');
    } else {
      el.classList.remove('benefits--draw');
    }

    /* --- фоновые анимации идут только пока секция на экране --- */
    if ('IntersectionObserver' in window) {
      st.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { el.classList.toggle('is-live', en.isIntersecting); });
      }, { rootMargin: '120px 0px' });
      st.io.observe(el);

      st.seenIo = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add('is-seen');
          st.seenIo.unobserve(en.target);
        });
      }, { threshold: 0.25 });
      cells.forEach(function (cell) { st.seenIo.observe(cell); });
    } else {
      el.classList.add('is-live');
      cells.forEach(function (cell) { cell.classList.add('is-seen'); });
    }

    if (!grid) return;

    /* --- «прожектор»: один обработчик на сетку, координаты в --px/--py сетки,
           у каждой ячейки свой сдвиг --ox/--oy (обновляется при изменении раскладки) --- */
    var px = 0, py = 0;

    function measure() {
      cells.forEach(function (cell) {
        cell.style.setProperty('--ox', cell.offsetLeft + 'px');
        cell.style.setProperty('--oy', cell.offsetTop + 'px');
      });
    }
    function apply() {
      st.raf = 0;
      var r = grid.getBoundingClientRect();
      grid.style.setProperty('--px', (px - r.left).toFixed(1) + 'px');
      grid.style.setProperty('--py', (py - r.top).toFixed(1) + 'px');
      grid.classList.add('is-lit');
    }
    function onMove(e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      px = e.clientX; py = e.clientY;
      if (!st.raf) st.raf = requestAnimationFrame(apply);
    }
    function onLeave() {
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
      grid.classList.remove('is-lit');
    }

    measure();
    if ('ResizeObserver' in window) {
      st.ro = new ResizeObserver(measure);
      st.ro.observe(grid);
    } else {
      window.addEventListener('resize', measure, { passive: true });
      st.off.push(function () { window.removeEventListener('resize', measure); });
    }

    grid.addEventListener('pointermove', onMove, { passive: true });
    grid.addEventListener('pointerleave', onLeave, { passive: true });
    st.off.push(function () {
      grid.removeEventListener('pointermove', onMove);
      grid.removeEventListener('pointerleave', onLeave);
    });
  }

  function destroy(el) {
    var st = el.__benefits;
    if (!st) return;
    if (st.io) st.io.disconnect();
    if (st.seenIo) st.seenIo.disconnect();
    if (st.ro) st.ro.disconnect();
    if (st.raf) cancelAnimationFrame(st.raf);
    st.off.forEach(function (fn) { try { fn(); } catch (e) {} });
    el.__benefits = null;
  }

  App.registerSection('benefits', { render: render, init: init, destroy: destroy });
})();
