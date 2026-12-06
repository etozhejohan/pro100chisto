/* =====================================================================
   ПРО100 ЧИСТО: секция «Что можно почистить» (cases). Агент: cases.
   Сцена сравнения «до/после» с перетаскиваемой ручкой, вкладки-примеры
   с перетекающей подложкой, информационная панель, автопоказ при первом
   появлении на экране. Движение только через transform/opacity.
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App) return;
  var doc = document;

  /* id примера -> имя иконки; для них же есть парные рисунки assets/img/cases/<id>-before|after.svg */
  var KNOWN = { sofa: 'sofa', carpet: 'carpet', mattress: 'mattress', car: 'car', chairs: 'chair' };
  var ART = 'assets/img/cases/';

  /* искорки на чистой стороне: [x %, y %, размер px] */
  var SPARKS = {
    sofa: [[63, 43, 26], [79, 60, 18], [50, 66, 15], [86, 33, 14], [31, 45, 20], [19, 62, 14], [70, 84, 12]],
    carpet: [[60, 44, 26], [80, 30, 16], [72, 66, 18], [42, 62, 14], [28, 40, 18], [88, 52, 13], [50, 26, 12]],
    mattress: [[52, 56, 24], [68, 50, 16], [84, 58, 18], [38, 62, 14], [24, 70, 16], [60, 74, 12], [76, 24, 13]],
    car: [[66, 50, 24], [72, 76, 16], [84, 24, 14], [33, 52, 20], [30, 76, 14], [50, 72, 13], [16, 30, 13]],
    chairs: [[74, 34, 24], [78, 68, 16], [52, 78, 16], [27, 36, 20], [26, 66, 14], [88, 46, 13], [44, 22, 12]],
    any: [[64, 40, 24], [80, 62, 17], [50, 68, 15], [86, 28, 13], [30, 44, 19], [18, 64, 14], [70, 82, 12]]
  };
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 0c.9 7.400 4.600 11.100 12 12-7.400.9-11.100 4.600-12 12-.9-7.400-4.600-11.100-12-12 7.400-.9 11.100-4.600 12-12z"/><path class="cases__spark-core" d="M12 6.500c.4 3.400 2.100 5.100 5.500 5.500-3.400.4-5.100 2.100-5.500 5.500-.4-3.400-2.100-5.100-5.500-5.500 3.400-.4 5.100-2.100 5.500-5.500z"/></svg>';
  /* пена на границе: [y %, сдвиг x px, размер px, задержка мс] */
  var FOAM = [[6, -5, 12, 0], [15, 6, 18, 60], [25, -7, 10, 20], [34, 4, 14, 90], [63, -6, 16, 40], [72, 7, 11, 110], [81, -4, 20, 10], [90, 5, 12, 70], [96, -6, 9, 130]];

  var state = null;          // состояние текущего render
  var lastKey = null;        // активная вкладка переживает повторный render (предпросмотр из админки)
  var shown = false;         // появление при прокрутке только при первом render, без мигания в предпросмотре

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function keyOf(item, i) { return i + ':' + String(item.id || ''); }
  function iconOf(item) { var id = String(item.id || ''); return has(KNOWN, id) ? KNOWN[id] : 'sparkles'; }

  /* источники картинок: фото владельца, свои рисунки или заглушки */
  function sources(item) {
    var id = String(item.id || '');
    if (item.beforeImage && item.afterImage) return { before: App.url(item.beforeImage), after: App.url(item.afterImage) };
    if (has(KNOWN, id)) return { before: App.url(ART + id + '-before.svg'), after: App.url(ART + id + '-after.svg') };
    return null;
  }
  function phHtml(side) {
    return App.media('', { label: side === 'before' ? 'Изображение «до» недоступно' : 'Изображение «после» недоступно', cls: 'cases__ph cases__ph--' + side });
  }
  function picHtml(item, side) {
    var src = sources(item);
    if (!src) return phHtml(side);
    var name = item.name || 'Пример';
    return '<img class="cases__img" src="' + App.esc(src[side]) + '" alt="' + App.esc(name + (side === 'before' ? ': до чистки' : ': после чистки')) +
      '" draggable="false" decoding="async" data-cases-side="' + side + '">';
  }
  function sparksHtml(item) {
    var id = String(item.id || '');
    var set = has(SPARKS, id) && has(KNOWN, id) && !(item.beforeImage && item.afterImage) ? SPARKS[id] : SPARKS.any;
    return set.map(function (p, i) {
      return '<span class="cases__spark" style="--x:' + p[0] + '%;--y:' + p[1] + '%;--s:' + p[2] + 'px;--dl:' + (-(i * 0.47 % 2.6)).toFixed(2) + 's;--t:' + (2.2 + (i % 3) * 0.5) + 's">' + STAR + '</span>';
    }).join('');
  }
  function infoHtml(item) {
    return '<h3 class="cases__name">' + App.esc(item.name || 'Пример') + '</h3>' +
      (item.text ? '<p class="cases__text">' + App.nl2br(item.text) + '</p>' : '');
  }
  function timeHtml(item) {
    return item.time ? '<span class="chip">' + App.icon('clock') + '<span class="visually-hidden">Время чистки: </span>' + App.esc(item.time) + '</span>' : '';
  }

  /* ---------- разметка ---------- */
  function render(el, content) {
    var c = (content && content.cases) || {};
    var items = (Array.isArray(c.items) ? c.items : []).filter(function (it) { return it && typeof it === 'object'; });
    el.classList.add('cases');
    if (!items.length) { el.innerHTML = ''; el.hidden = true; el.__casesHidden = true; return; }
    if (el.__casesHidden) { el.hidden = false; el.__casesHidden = false; }

    var uid = 'cases-' + App.uid();
    var active = 0;
    items.forEach(function (it, i) { if (keyOf(it, i) === lastKey) active = i; });
    var lb = c.labelBefore || 'До', la = c.labelAfter || 'После';
    var rv = function (delay) { return shown ? '' : ' data-reveal="up"' + (delay ? ' data-reveal-delay="' + delay + '"' : ''); };

    var tabs = items.map(function (it, i) {
      var on = i === active;
      return '<button type="button" class="cases__tab" role="tab" id="' + uid + '-tab-' + i + '" aria-controls="' + uid + '-panel" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-cases-tab="' + i + '">' +
        '<span class="cases__tab-ico">' + App.icon(iconOf(it)) + '</span>' +
        '<span class="cases__tab-name">' + App.esc(it.name || 'Пример') + '</span>' +
        '<span class="cases__tab-go" aria-hidden="true">' + App.icon('arrow-right') + '</span></button>';
    }).join('');
    var foam = FOAM.map(function (f) { return '<i style="--y:' + f[0] + '%;--x:' + f[1] + 'px;--s:' + f[2] + 'px;--d:' + f[3] + 'ms"></i>'; }).join('');

    el.classList.toggle('cases--many', items.length > 6);
    el.classList.toggle('cases--still', !!App.reducedMotion);
    el.innerHTML =
      '<div class="container cases__inner">' +
        '<div class="sec-head"' + rv(0) + '>' +
          '<h2 class="sec-title">' + App.esc(c.title || '') + '</h2>' +
          (c.subtitle ? '<p class="sec-sub">' + App.esc(c.subtitle) + '</p>' : '') +
        '</div>' +
        '<div class="cases__grid">' +
          '<div class="cases__stage-wrap"' + rv(80) + '>' +
            '<span class="cases__bub cases__bub--a" aria-hidden="true"></span><span class="cases__bub cases__bub--b" aria-hidden="true"></span><span class="cases__bub cases__bub--c" aria-hidden="true"></span>' +
            '<div class="cases__stage">' +
              '<div class="cases__view" data-cases-view>' +
                '<div class="cases__layer" data-cases-after></div>' +
                '<div class="cases__sparks" data-cases-sparks aria-hidden="true"></div>' +
                '<div class="cases__clip" data-cases-clip><div class="cases__clip-in" data-cases-before></div></div>' +
                '<span class="cases__label cases__label--before" data-cases-lb>' + App.esc(lb) + '</span>' +
                '<span class="cases__label cases__label--after" data-cases-la>' + App.icon('sparkles') + App.esc(la) + '</span>' +
                '<div class="cases__divider" data-cases-divider>' +
                  '<span class="cases__wet" data-cases-wet></span>' +
                  '<span class="cases__line"><span class="cases__glint"></span></span>' +
                  '<span class="cases__foam" aria-hidden="true">' + foam + '</span>' +
                '</div>' +
                '<div class="cases__control" data-cases-control>' +
                  '<input class="cases__slider" data-cases-slider type="range" min="0" max="100" value="50">' +
                  '<div class="cases__knob" aria-hidden="true">' + App.icon('chevron-left') + App.icon('chevron-right') + '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="cases__side"' + rv(180) + '>' +
            '<div class="cases__tabs" role="tablist" aria-label="' + App.esc(c.title || 'Примеры') + '" data-cases-tabs>' +
              '<span class="cases__pill is-instant" data-cases-pill aria-hidden="true"><span class="cases__pill-in"><i class="cases__pill-l"></i><i class="cases__pill-m"></i><i class="cases__pill-r"></i></span></span>' +
              tabs +
            '</div>' +
            '<div class="cases__info" role="tabpanel" id="' + uid + '-panel" aria-labelledby="' + uid + '-tab-' + active + '" data-cases-panel>' +
              '<div class="cases__info-body" data-cases-info>' + infoHtml(items[active]) + '</div>' +
              '<div class="cases__foot"><button type="button" class="btn btn--primary cases__cta" data-book data-book-source="cases" data-magnetic data-ripple>Попробовать бронирование</button>' +
                '<span class="cases__time" data-cases-time>' + timeHtml(items[active]) + '</span></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    shown = true;
    state = {
      el: el, items: items, active: active, uid: uid, lb: lb, la: la, pos: 50, raf: 0, timers: [], off: [],
      io: null, ro: null, drag: null, moveTimer: 0, dead: false
    };
  }

  /* ---------- поведение ---------- */
  function init(el) {
    var s = state;
    if (!s || s.el !== el || el.hidden) return;
    var q = function (sel) { return el.querySelector(sel); };
    var view = q('[data-cases-view]'), clip = q('[data-cases-clip]'), clipIn = q('[data-cases-before]'), after = q('[data-cases-after]'),
      divider = q('[data-cases-divider]'), wet = q('[data-cases-wet]'), slider = q('[data-cases-slider]'), sparks = q('[data-cases-sparks]'),
      lbEl = q('[data-cases-lb]'), laEl = q('[data-cases-la]'), tabsEl = q('[data-cases-tabs]'), pill = q('[data-cases-pill]'),
      info = q('[data-cases-info]'), panel = q('[data-cases-panel]'), timeEl = q('[data-cases-time]');
    function fillInfo() { var it = s.items[s.active]; info.innerHTML = infoHtml(it); timeEl.innerHTML = timeHtml(it); }
    var tabEls = App.qsa('[data-cases-tab]', tabsEl);
    function labelSlider() { slider.setAttribute('aria-label', 'Сравнение «' + s.lb + '» и «' + s.la + '». ' + (s.items[s.active].name || 'Пример')); }
    var pillIn = pill.firstChild, pillM = pill.querySelector('.cases__pill-m'), pillR = pill.querySelector('.cases__pill-r');
    var reduced = !!App.reducedMotion;

    function later(fn, ms) { var t = setTimeout(function () { if (!s.dead) fn(); }, ms); s.timers.push(t); return t; }
    function listen(target, evt, fn, opts) { target.addEventListener(evt, fn, opts); s.off.push(function () { target.removeEventListener(evt, fn, opts); }); }

    /* --- ручка --- */
    function setPos(p, silent) {
      p = clamp(p, 0, 100);
      var delta = p - s.pos; s.pos = p;
      clip.style.transform = 'translate3d(' + (p - 100) + '%,0,0)';
      clipIn.style.transform = 'translate3d(' + (100 - p) + '%,0,0)';
      divider.style.transform = 'translate3d(' + p + '%,0,0)';
      var r = Math.round(p);
      view.style.setProperty('--cases-position', p + '%');
      slider.value = r;
      slider.setAttribute('aria-valuetext', '«' + s.lb + '»: ' + r + '%, «' + s.la + '»: ' + (100 - r) + '%');
      lbEl.classList.toggle('is-off', p < 14);
      laEl.classList.toggle('is-off', p > 86);
      if (!reduced && !silent && Math.abs(delta) > 0.02) {
        wet.style.transform = 'scaleX(' + (delta > 0 ? 1 : -1) + ')';
        divider.classList.add('is-moving');
        clearTimeout(s.moveTimer);
        s.moveTimer = setTimeout(function () { divider.classList.remove('is-moving'); }, 170);
      }
    }
    function stopTween() { if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; } }
    function tweenTo(target, dur, ease, done) {
      stopTween();
      target = clamp(target, 0, 100);
      if (reduced || dur <= 0) { setPos(target); if (done) done(); return; }
      var from = s.pos, t0 = 0;
      function step(now) {
        if (s.dead) return;
        if (!t0) t0 = now;
        var t = clamp((now - t0) / dur, 0, 1);
        setPos(from + (target - from) * ease(t));
        if (t < 1) s.raf = requestAnimationFrame(step); else { s.raf = 0; if (done) done(); }
      }
      s.raf = requestAnimationFrame(step);
    }
    function pct(e, rect) { return (e.clientX - rect.left) / (rect.width || 1) * 100; }
    listen(view, 'pointerdown', function (e) {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      stopTween();
      var rect = view.getBoundingClientRect();
      var onKnob = !!e.target.closest('[data-cases-control]');
      s.drag = { id: e.pointerId, rect: rect, x0: e.clientX, moved: false, onKnob: onKnob, shift: onKnob ? s.pos - pct(e, rect) : 0 };
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      view.classList.add('is-drag');
      if (onKnob) {
        e.preventDefault();
        if (e.pointerType === 'mouse') slider.focus({ preventScroll: true });
      }
    });
    listen(view, 'pointermove', function (e) {
      var d = s.drag;
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved && Math.abs(e.clientX - d.x0) < 3) return;
      d.moved = true;
      setPos(pct(e, d.rect) + d.shift);
    });
    function endDrag(e) {
      var d = s.drag;
      if (!d || e.pointerId !== d.id) return;
      s.drag = null; view.classList.remove('is-drag');
      if (e.type === 'pointerup' && !d.moved && !d.onKnob) tweenTo(pct(e, d.rect), 260, easeOut);
    }
    listen(view, 'pointerup', endDrag);
    listen(view, 'pointercancel', endDrag);
    listen(view, 'lostpointercapture', endDrag);
    listen(view, 'dragstart', function (e) { e.preventDefault(); });
    listen(slider, 'focus', stopTween);
    listen(slider, 'input', function () { stopTween(); setPos(Number(slider.value)); });

    /* --- картинки --- */
    function mount(host, item, side, instant, dir) {
      var w = doc.createElement('div');
      w.className = 'cases__pic';
      w.innerHTML = picHtml(item, side);
      var old = Array.prototype.slice.call(host.children);
      var img = w.querySelector('img');
      old.forEach(function (o) { o.setAttribute('aria-hidden', 'true'); });
      if (img) img.addEventListener('error', function () { w.innerHTML = phHtml(side); });
      var drop = function () { old.forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); }); };
      if (instant) { host.appendChild(w); drop(); return; }
      w.style.setProperty('--cases-dx', (dir < 0 ? -28 : 28) + 'px');
      w.classList.add('is-enter');
      host.appendChild(w);
      var started = false;
      var go = function () {
        if (started || s.dead) return; started = true;
        requestAnimationFrame(function () { requestAnimationFrame(function () { w.classList.remove('is-enter'); }); });
        later(drop, 760);
      };
      if (!img || img.complete) go(); else { img.addEventListener('load', go); img.addEventListener('error', go); later(go, 1400); }
    }
    function showPics(i, instant, dir) {
      var it = s.items[i];
      mount(after, it, 'after', instant, dir);
      mount(clipIn, it, 'before', instant, dir);
      sparks.innerHTML = sparksHtml(it);
    }

    /* --- подложка активной вкладки: три части, только transform --- */
    function placePill(instant) {
      var t = tabEls[s.active]; if (!t) return;
      var w = t.offsetWidth, h = t.offsetHeight;
      if (!w || !h) return;
      pill.classList.toggle('is-instant', !!instant);
      pill.style.setProperty('--cases-pill-h', h + 'px');
      pill.style.transform = 'translate3d(' + t.offsetLeft + 'px,' + t.offsetTop + 'px,0)';
      pillM.style.transform = 'scaleX(' + Math.max(0, (w - h + 2) / 100) + ')';
      pillR.style.transform = 'translate3d(' + (w - h / 2) + 'px,0,0)';
      if (!instant && !reduced) {
        pillIn.classList.remove('is-flow'); void pillIn.offsetWidth; pillIn.classList.add('is-flow');
      }
    }
    function revealTab(instant) {
      var t = tabEls[s.active];
      if (!t || tabsEl.scrollWidth <= tabsEl.clientWidth + 1) return;
      var left = clamp(t.offsetLeft - (tabsEl.clientWidth - t.offsetWidth) / 2, 0, tabsEl.scrollWidth - tabsEl.clientWidth);
      try { tabsEl.scrollTo({ left: left, behavior: instant || reduced ? 'auto' : 'smooth' }); } catch (err) { tabsEl.scrollLeft = left; }
    }

    /* --- смена примера --- */
    function select(i, focus) {
      i = (i + s.items.length) % s.items.length;
      if (focus && tabEls[i]) { try { tabEls[i].focus({ preventScroll: true }); } catch (err) { tabEls[i].focus(); } }
      if (i === s.active) return;
      var dir = i > s.active ? 1 : -1;
      s.active = i; lastKey = keyOf(s.items[i], i);
      labelSlider();
      tabEls.forEach(function (t, k) { t.setAttribute('aria-selected', k === i ? 'true' : 'false'); t.tabIndex = k === i ? 0 : -1; });
      panel.setAttribute('aria-labelledby', s.uid + '-tab-' + i);
      placePill(false); revealTab(false);
      showPics(i, reduced, dir);
      tweenTo(50, 620, easeInOut);
      if (reduced) { fillInfo(); return; }
      info.classList.add('is-out'); timeEl.classList.add('is-out');
      clearTimeout(s.infoTimer);
      s.infoTimer = later(function () { fillInfo(); info.classList.remove('is-out'); timeEl.classList.remove('is-out'); }, 190);
    }
    listen(tabsEl, 'click', function (e) {
      var t = e.target.closest && e.target.closest('[data-cases-tab]');
      if (t) select(Number(t.getAttribute('data-cases-tab')));
    });
    listen(tabsEl, 'keydown', function (e) {
      var k = e.key, to = null;
      var vertical = tabsEl.getAttribute('aria-orientation') === 'vertical';
      if (k === 'ArrowRight' || (vertical && k === 'ArrowDown')) to = s.active + 1;
      else if (k === 'ArrowLeft' || (vertical && k === 'ArrowUp')) to = s.active - 1;
      else if (k === 'Home') to = 0;
      else if (k === 'End') to = s.items.length - 1;
      if (to === null) return;
      e.preventDefault(); select(to, true);
    });

    /* --- старт --- */
    lastKey = keyOf(s.items[s.active], s.active);
    showPics(s.active, true, 1);
    labelSlider();
    setPos(50, true);
    placePill(true); revealTab(true);
    requestAnimationFrame(function () { if (!s.dead) { placePill(true); requestAnimationFrame(function () { pill.classList.remove('is-instant'); }); } });
    if (doc.fonts && doc.fonts.ready && doc.fonts.ready.then) doc.fonts.ready.then(function () { if (!s.dead) placePill(true); });

    function updateTabsLayout() {
      var vertical = window.matchMedia('(min-width:1160px)').matches && s.items.length <= 6;
      tabsEl.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
      placePill(true);
    }
    updateTabsLayout();
    if (window.ResizeObserver) {
      s.ro = new ResizeObserver(function () { if (!s.dead) updateTabsLayout(); });
      s.ro.observe(tabsEl);
    } else listen(window, 'resize', updateTabsLayout, { passive: true });

    /* Декоративная анимация запускается при появлении сцены. */
    if (window.IntersectionObserver) {
      s.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          el.classList.toggle('is-live', en.isIntersecting);
        });
      }, { threshold: [0, 0.5, 0.75] });
      s.io.observe(view);
    } else el.classList.add('is-live');

    /* заранее подгружаем остальные пары, чтобы смена вкладки была плавной */
    later(function () {
      s.items.forEach(function (it, i) {
        if (i === s.active) return;
        var src = sources(it); if (!src) return;
        new Image().src = src.before; new Image().src = src.after;
      });
    }, 1200);
  }

  function destroy(el) {
    var s = state;
    if (!s || s.el !== el) return;
    s.dead = true;
    if (s.raf) cancelAnimationFrame(s.raf);
    clearTimeout(s.moveTimer);
    s.timers.forEach(clearTimeout);
    s.off.forEach(function (fn) { try { fn(); } catch (e) {} });
    if (s.io) s.io.disconnect();
    if (s.ro) s.ro.disconnect();
    el.classList.remove('is-live');
    state = null;
  }

  App.registerSection('cases', { render: render, init: init, destroy: destroy });
})();
