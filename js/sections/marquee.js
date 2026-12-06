/* =====================================================================
   Секция «Бегущая строка» (marquee): две скрещённые ленты под первым экраном.
   Слова из content.marquee.items. Движение ведёт CSS-анимация (поток
   компоновки), скрипт только меняет её скорость и скос слов при прокрутке.
   ===================================================================== */
(function () {
  'use strict';
  if (!window.App) return;
  var App = window.App;

  var SPARK = '<svg class="marquee__sep" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 1.5c.9 5.7 3.5 8.7 10.5 10.5-7 1.8-9.6 4.8-10.5 10.5-.9-5.7-3.5-8.7-10.5-10.5 7-1.8 9.6-4.8 10.5-10.5Z"/></svg>';
  var DROP = '<svg class="marquee__sep marquee__sep--drop" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.2c3.7 4.5 6.6 8.2 6.6 11.9a6.6 6.6 0 0 1-13.2 0c0-3.7 2.9-7.4 6.6-11.9Z"/></svg>';
  var SPEED = 62;        // пикселей в секунду у передней ленты
  var SPEED_BACK = 44;   // у задней

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function setHtml(items, sep) {
    var h = '<div class="marquee__set">';
    for (var i = 0; i < items.length; i++) h += '<span class="marquee__item">' + App.esc(items[i]) + '</span>' + sep;
    return h + '</div>';
  }
  function bandHtml(mod, set) {
    return '<div class="marquee__band marquee__band--' + mod + '"><div class="marquee__skew"><div class="marquee__track">' + set + set + '</div></div></div>';
  }
  function isEnabled(content) {
    var l = content.layout;
    if (Array.isArray(l)) for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === 'marquee') return l[i].enabled !== false;
    return true;
  }

  App.registerSection('marquee', {
    render: function (el, content) {
      var raw = (content.marquee && content.marquee.items) || [];
      var items = (Array.isArray(raw) ? raw : []).map(function (s) { return String(s === null || s === undefined ? '' : s).trim(); }).filter(Boolean);
      el.classList.add('marquee');
      el.__marqueeItems = items;
      el.hidden = !items.length || !isEnabled(content);
      if (!items.length) { el.innerHTML = ''; el.removeAttribute('aria-label'); return; }
      el.setAttribute('aria-label', 'Поверхности для уборки');
      var back = items.slice(Math.ceil(items.length / 2)).concat(items.slice(0, Math.ceil(items.length / 2)));   // задняя лента начинается с середины списка
      el.__marqueeSets = [setHtml(back, DROP), setHtml(items, SPARK)];
      el.innerHTML =
        '<ul class="visually-hidden">' + items.map(function (s) { return '<li>' + App.esc(s) + '</li>'; }).join('') + '</ul>' +
        '<div class="marquee__stage" aria-hidden="true">' +
        bandHtml('back', el.__marqueeSets[0]) + bandHtml('front', el.__marqueeSets[1]) +
        '</div>' +
        (App.reducedMotion ? '' : '<button type="button" class="marquee__pause" aria-pressed="false">Пауза анимации</button>');
    },

    init: function (el) {
      var st = el.__marquee = { off: [], raf: 0, timer: 0, last: 0 };
      if (!el.__marqueeItems || !el.__marqueeItems.length) return;
      var stage = App.qs('.marquee__stage', el);
      var bands = App.qsa('.marquee__band', el);
      var tracks = App.qsa('.marquee__track', el);
      var skews = App.qsa('.marquee__skew', el);
      var speeds = [SPEED_BACK, SPEED];
      var motion = !App.reducedMotion;
      var pauseButton = App.qs('.marquee__pause', el);
      var userPaused = false;
      var visible = true;
      function syncPause() { el.classList.toggle('marquee--paused', userPaused || !visible); }
      if (pauseButton) pauseButton.addEventListener('click', function () {
        userPaused = !userPaused;
        pauseButton.setAttribute('aria-pressed', String(userPaused));
        syncPause();
      });
      el.classList.toggle('marquee--static', !motion);

      /* ---- дублируем набор слов, пока лента не заполнит ширину без швов ---- */
      function layout() {
        tracks.forEach(function (track, i) {
          var set = track.firstElementChild;
          if (!set) return;
          var w = set.offsetWidth, bw = bands[i].offsetWidth;
          if (!w || !bw) return;
          var n = Math.max(2, Math.ceil(bw / w) + 1);
          if (track.children.length !== n) {
            var h = '';
            for (var k = 0; k < n; k++) h += el.__marqueeSets[i];
            track.innerHTML = h;
          }
          track.style.setProperty('--marquee-n', n);
          track.style.setProperty('--marquee-dur', (w / speeds[i]).toFixed(2) + 's');
        });
      }
      layout();
      var lastW = el.offsetWidth;
      function relayout() { lastW = el.offsetWidth; layout(); }
      if ('ResizeObserver' in window) {
        var ro = new ResizeObserver(function () { if (Math.abs(el.offsetWidth - lastW) > 1) relayout(); });
        ro.observe(el);
        st.off.push(function () { ro.disconnect(); });
      } else {
        window.addEventListener('resize', relayout);
        st.off.push(function () { window.removeEventListener('resize', relayout); });
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (el.__marquee === st) layout(); });

      /* ---- фон под лентами: нижняя часть секции повторяет цвет секции ниже ---- */
      function bgOf(node, dir) {
        while (node) {
          if (node.nodeType === 1 && !node.hidden && node.offsetHeight > 0) {
            var c = getComputedStyle(node).backgroundColor;
            if (c && c !== 'transparent' && !/^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\)$/.test(c)) return c;
            return '';
          }
          node = dir < 0 ? node.previousElementSibling : node.nextElementSibling;
        }
        return '';
      }
      function syncBg() {
        if (el.__marquee !== st) return;
        var bottom = bgOf(el.nextElementSibling, 1);
        if (bottom) el.style.setProperty('--marquee-bottom', bottom); else el.style.removeProperty('--marquee-bottom');
      }
      function syncBgSoon() { clearTimeout(st.timer); st.timer = setTimeout(syncBg, 60); }
      syncBgSoon();
      ['content:rendered', 'section:rendered', 'app:ready'].forEach(function (evt) {
        App.on(evt, syncBgSoon);
        st.off.push(function () { App.off(evt, syncBgSoon); });
      });

      /* ---- появление (ленты расходятся крест-накрест) и пауза вне экрана ---- */
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            visible = en.isIntersecting;
            syncPause();
            if (visible) el.classList.add('is-in');
          });
        }, { rootMargin: '40px 0px 40px 0px' });
        io.observe(el);
        st.off.push(function () { io.disconnect(); });
      } else el.classList.add('is-in');

      if (!motion) { el.classList.add('is-in'); return; }

      /* ---- отклик на прокрутку: лента разгоняется, слова скашиваются, затем успокаиваются ---- */
      var canRate = typeof tracks[0].getAnimations === 'function';
      if (canRate) el.classList.add('marquee--js');
      var anims = [], rate = 1, applied = 1, skew = 0, vel = 0, hover = false;
      var lastY = window.pageYOffset, lastT = performance.now();
      function getAnims() {
        if (anims.length === tracks.length && anims.every(function (a) { return a && a.playState !== 'idle'; })) return anims;
        anims = tracks.map(function (t) { return t.getAnimations()[0] || null; });
        return anims;
      }
      function apply(force) {
        if (canRate && (force || Math.abs(rate - applied) > 0.03)) {
          applied = rate;
          getAnims().forEach(function (a) {
            if (!a) return;
            try { if (a.updatePlaybackRate) a.updatePlaybackRate(rate); else a.playbackRate = rate; } catch (e) {}
          });
        }
        var sk = Math.abs(skew) < 0.05 ? 0 : skew;
        skews[0].style.transform = sk ? 'skewX(' + (-sk).toFixed(2) + 'deg)' : '';
        skews[1].style.transform = sk ? 'skewX(' + sk.toFixed(2) + 'deg)' : '';
      }
      function tick(t) {
        st.raf = 0;
        var k = st.last ? clamp((t - st.last) / 16.667, 0.25, 3) : 1;   // шаг относительно 60 кадров
        st.last = t;
        vel *= Math.pow(0.9, k);
        if (Math.abs(vel) < 0.003) vel = 0;
        var target = hover ? 0 : 1 + Math.min(4, Math.abs(vel) * 2.4);
        rate += (target - rate) * (1 - Math.pow(1 - (target > rate ? 0.22 : 0.09), k));
        skew += (clamp(-vel * 9, -13, 13) - skew) * (1 - Math.pow(0.82, k));
        if (!vel && Math.abs(rate - target) < 0.02 && Math.abs(skew) < 0.05) {
          rate = target; skew = 0; st.last = 0; apply(true);
          return;
        }
        apply(false);
        st.raf = requestAnimationFrame(tick);
      }
      function wake() { if (!st.raf && visible && !document.hidden) st.raf = requestAnimationFrame(tick); }
      function onScroll() {
        var t = performance.now(), y = window.pageYOffset;
        var dt = Math.max(8, t - lastT);
        if (dt < 400) vel = vel * 0.55 + ((y - lastY) / dt) * 0.45;
        lastY = y; lastT = t;
        wake();
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      st.off.push(function () { window.removeEventListener('scroll', onScroll); });

      /* ---- пауза по наведению (мышь) ---- */
      function enter(e) { if (e.pointerType === 'touch') return; hover = true; wake(); }
      function leave() { if (!hover) return; hover = false; wake(); }
      stage.addEventListener('pointerenter', enter);
      stage.addEventListener('pointerleave', leave);
    },

    destroy: function (el) {
      var st = el.__marquee;
      if (!st) return;
      el.__marquee = null;
      if (st.raf) cancelAnimationFrame(st.raf);
      clearTimeout(st.timer);
      st.off.forEach(function (fn) { try { fn(); } catch (e) {} });
    }
  });
})();
