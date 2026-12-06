/* =====================================================================
   ПРО100 ЧИСТО — общая библиотека эффектов (window.Fx).
   Декларативный API (раздел 5 контракта):
     data-reveal, data-reveal-delay, data-magnetic, data-tilt, data-count
     (+ -suffix, -prefix, -decimals), data-parallax, data-ripple, data-split.
   Глобально: прелоадер-капля, пузырьковый всплеск Fx.burst(x, y),
   аква-свечение за курсором в тёмных секциях.
   Без этого файла сайт остаётся рабочим: всё содержимое просто видно.
   ===================================================================== */
(function () {
  'use strict';
  if (window.Fx) return;

  var win = window, doc = document, root = doc.documentElement;
  var App = win.App || null;

  function mm(q) { return !!(win.matchMedia && win.matchMedia(q).matches); }
  var reduced = App ? !!App.reducedMotion : mm('(prefers-reduced-motion: reduce)');
  var canHover = !(App ? App.isTouch : mm('(hover: none)'));
  var hasIO = 'IntersectionObserver' in win;
  var hasWAAPI = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
  var hasTranslate = !!(win.CSS && CSS.supports && CSS.supports('translate', '1px 1px'));
  var NBSP = ' ';
  var SPOT_SEL = '.section--dark,[data-spot]';
  var FX_SEL = '[data-reveal],[data-magnetic],[data-tilt],[data-count],[data-parallax],[data-split]';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function now() { return win.performance && performance.now ? performance.now() : Date.now(); }
  function isMouse(e) { return !e.pointerType || e.pointerType === 'mouse' || e.pointerType === 'pen'; }
  function scrollTop() { return win.pageYOffset || root.scrollTop || 0; }

  /* =================================================================
     Единый цикл: один requestAnimationFrame и один слушатель прокрутки.
     Цикл спит, пока нет активных задач.
     ================================================================= */
  var rafId = 0, lastT = 0, scrollDirty = false, tasks = [];
  function kick() { if (!rafId) rafId = requestAnimationFrame(frame); }
  function addTask(fn) { if (tasks.indexOf(fn) === -1) tasks.push(fn); kick(); }
  function frame(t) {
    rafId = 0;
    var k = lastT ? clamp((t - lastT) / 16.667, 0.25, 3) : 1;   // множитель шага относительно 60 кадров
    lastT = t;
    if (scrollDirty) { scrollDirty = false; onScrollFrame(); }
    for (var i = tasks.length - 1; i >= 0; i--) {
      var keep = false;
      try { keep = tasks[i](t, k); } catch (e) { console.error('[fx]', e); }
      if (!keep) tasks.splice(i, 1);
    }
    if (tasks.length || scrollDirty) kick(); else lastT = 0;
  }
  function onScrollFrame() {
    rectsDirty = true;
    updateParallax();
    checkBottom();
    if (spot.sec) addTask(spotTask);
  }
  win.addEventListener('scroll', function () { scrollDirty = true; kick(); }, { passive: true });

  /* =================================================================
     Появление в поле зрения: общий IntersectionObserver для reveal,
     счётчиков и заголовков по словам.
     ================================================================= */
  var introActive = false, introQueue = [];
  var pending = new Set();
  var seenFns = new WeakMap();
  var io = hasIO ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var r = en.boundingClientRect;
      if (en.isIntersecting) trigger(en.target, false);
      else if ((r.width || r.height) && r.bottom <= 0) trigger(en.target, true);   // уже пролистали выше
    });
  }, { rootMargin: '0px 0px -7% 0px', threshold: 0 }) : null;

  function whenSeen(el, fn) {
    if (reduced || !io) { fn(el, true); return; }
    var list = seenFns.get(el);
    if (list) { list.push(fn); return; }
    seenFns.set(el, [fn]);
    pending.add(el);
    io.observe(el);
  }
  function trigger(el, instant) {
    if (introActive) { introQueue.push([el, instant]); return; }
    var list = seenFns.get(el);
    if (!list) return;
    seenFns.delete(el);
    pending.delete(el);
    if (io) io.unobserve(el);
    list.forEach(function (fn) { try { fn(el, instant); } catch (e) { console.error('[fx]', e); } });
  }
  /* У самого низа страницы нижний отступ наблюдателя не должен оставлять элементы невидимыми. */
  function checkBottom() {
    if (!pending.size) return;
    var vh = win.innerHeight, se = doc.scrollingElement || root;
    if (se.scrollHeight - (scrollTop() + vh) > 4) return;
    pending.forEach(function (el) {
      if (!el.isConnected) { pending.delete(el); return; }
      var r = el.getBoundingClientRect();
      if ((r.width || r.height) && r.top < vh && r.bottom > 0) trigger(el, false);
    });
  }

  /* ---------- data-reveal ---------- */
  var revealSeen = new WeakSet();
  function revealDelay(el) {
    var d = parseFloat(el.getAttribute('data-reveal-delay'));
    if (!(d > 0)) return 0;
    if (win.innerWidth <= 720) d = Math.min(d, 240);   // в одну колонку длинные ступеньки выглядят как задержка
    return d;
  }
  function initReveal(el) {
    if (revealSeen.has(el)) return;
    revealSeen.add(el);
    var d = revealDelay(el);
    if (d) el.style.setProperty('--reveal-delay', d + 'ms');
    if (el.classList.contains('is-in')) return;
    whenSeen(el, revealNow);
  }
  function revealNow(el, instant) {
    el.classList.add('is-in');
    if (reduced) return;
    setTimeout(function () { finishReveal(el); }, instant ? 60 : revealDelay(el) + 950);
  }
  /* После появления снимаем атрибут: базовое правило .is-in{transform:none} больше не
     перебивает собственные transform/transition элемента (наведение, наклон и т. п.). */
  function finishReveal(el) {
    var kind = el.getAttribute('data-reveal');
    if (kind === null) return;
    el.setAttribute('data-fx-revealed', kind || 'up');
    el.removeAttribute('data-reveal');
    el.style.removeProperty('--reveal-delay');
  }

  /* ---------- data-count ---------- */
  var counts = new WeakMap();
  function parseNum(s) {
    if (s === null || s === undefined) return NaN;
    return parseFloat(String(s).replace(/[\s  ]/g, '').replace(',', '.'));
  }
  function countDecimals(el) {
    var a = el.getAttribute('data-count-decimals');
    if (a !== null && a !== '') return clamp(parseInt(a, 10) || 0, 0, 6);
    var m = /[.,](\d+)\s*$/.exec(el.getAttribute('data-count') || '');
    return m ? Math.min(m[1].length, 6) : 0;
  }
  function fmtCount(n, dec) {
    var neg = n < 0, parts = Math.abs(n).toFixed(dec).split('.');
    if (neg && !(parseFloat(parts.join('.')) > 0)) neg = false;
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return (neg ? '−' : '') + parts[0] + (parts[1] ? ',' + parts[1] : '');
  }
  function setCount(el, st, n) {
    st.cur = n;
    var txt = (el.getAttribute('data-count-prefix') || '') + fmtCount(n, st.dec) + (el.getAttribute('data-count-suffix') || '');
    if (el.textContent !== txt) el.textContent = txt;
  }
  function runCount(el, st, delay) {
    var from = st.cur, to = st.to, run = ++st.run, t0 = 0;
    var dur = parseFloat(el.getAttribute('data-count-duration')) ||
      900 + Math.min(900, Math.log(Math.abs(to - from) + 1) / Math.LN10 * 220);
    if (from === to) { setCount(el, st, to); return; }
    addTask(function (t) {
      if (st.run !== run || !el.isConnected) return false;
      if (!t0) t0 = t + (delay || 0);
      var p = clamp((t - t0) / dur, 0, 1);
      var e = 1 - Math.pow(1 - p, 4);
      setCount(el, st, p >= 1 ? to : from + (to - from) * e);
      return p < 1;
    });
  }
  function initCount(el) {
    var to = parseNum(el.getAttribute('data-count'));
    if (isNaN(to)) return;
    var st = counts.get(el);
    if (!st) {
      st = { cur: 0, to: to, dec: countDecimals(el), run: 0, started: false };
      counts.set(el, st);
      if (reduced) { st.started = true; setCount(el, st, to); return; }
      setCount(el, st, 0);
      whenSeen(el, function (node, instant) {
        st.started = true;
        if (instant) { setCount(el, st, st.to); return; }
        var host = el.closest('[data-reveal]');
        runCount(el, st, host ? revealDelay(host) : 0);
      });
      return;
    }
    st.dec = countDecimals(el);
    if (st.to === to) { if (st.started && st.cur === to) setCount(el, st, to); return; }
    st.to = to;                                           // значение поменяли на лету (например, калькулятор)
    if (!st.started) return;
    if (reduced) setCount(el, st, to); else runCount(el, st, 0);
  }

  /* ---------- data-split ---------- */
  var splitSeen = new WeakSet();
  function initSplit(el) {
    if (reduced) return;
    if (splitSeen.has(el) && el.querySelector('.fx-word')) return;
    var label = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!label) return;
    splitSeen.add(el);
    var named = /^H[1-6]$/.test(el.tagName) || el.getAttribute('role') === 'heading' || el.tagName === 'A' || el.tagName === 'BUTTON';
    var n = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
        if (ch.nodeType === 3) {
          var txt = ch.nodeValue;
          if (!/[^ \t\n\r\f]/.test(txt)) return;
          var frag = doc.createDocumentFragment();
          txt.split(/([ \t\n\r\f]+)/).forEach(function (part) {
            if (!part) return;
            if (!/[^ \t\n\r\f]/.test(part)) { frag.appendChild(doc.createTextNode(' ')); return; }
            var w = doc.createElement('span'), inner = doc.createElement('span');
            w.className = 'fx-word';
            if (named) w.setAttribute('aria-hidden', 'true');
            inner.className = 'fx-word__in';
            inner.style.setProperty('--fx-i', n++);
            inner.textContent = part;
            w.appendChild(inner);
            frag.appendChild(w);
          });
          node.replaceChild(frag, ch);
        } else if (ch.nodeType === 1 && !/^(br|svg|img|picture|video|script|style)$/i.test(ch.tagName) && !ch.classList.contains('fx-word')) {
          walk(ch);
        }
      });
    })(el);
    if (!n) return;
    if (named) el.setAttribute('aria-label', label);
    var step = Math.min(60, Math.round(640 / n));
    el.style.setProperty('--fx-step', step + 'ms');
    el.classList.remove('fx-split-in', 'fx-split-done');
    el.classList.add('fx-split');
    whenSeen(el, function (node, instant) {
      if (instant) { el.classList.add('fx-split-in', 'fx-split-done'); return; }
      var host = el.closest('[data-reveal]'), d = host ? revealDelay(host) : 0;
      if (d) el.style.setProperty('--fx-split-delay', d + 'ms');
      el.classList.add('fx-split-in');
      setTimeout(function () { el.classList.add('fx-split-done'); }, d + n * step + 1100);
    });
  }

  /* ---------- data-parallax ---------- */
  var plx = [], plxMap = new WeakMap();
  var plxIO = hasIO ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var p = plxMap.get(en.target);
      if (!p) return;
      p.near = en.isIntersecting;
      if (p.near) { scrollDirty = true; kick(); }
    });
  }, { rootMargin: '30% 0px 30% 0px' }) : null;
  function docTop(el) {
    if (typeof el.offsetTop !== 'number') return null;
    var y = 0, n = el;
    while (n) { y += n.offsetTop || 0; n = n.offsetParent; }
    return y;
  }
  function measurePlx(p) {
    var t = docTop(p.el);
    if (t === null) { var r = p.el.getBoundingClientRect(); t = r.top + scrollTop() - p.y; p.h = r.height; }
    else p.h = p.el.offsetHeight;
    p.top = t;
  }
  function initParallax(el) {
    if (reduced || !hasTranslate || !plxIO || plxMap.has(el)) return;
    var s = parseFloat(el.getAttribute('data-parallax'));
    if (isNaN(s)) s = 0.15;
    if (!s) return;
    var p = { el: el, speed: clamp(s, -1, 1), y: 0, top: 0, h: 0, near: false };
    plxMap.set(el, p);
    plx.push(p);
    measurePlx(p);
    plxIO.observe(el);
  }
  /* Сдвиг равен нулю в «естественной» точке: для первого экрана при прокрутке 0,
     для остальных элементов, когда они по центру окна. Положительное значение = дальний план. */
  function updateParallax() {
    if (!plx.length) return;
    var vh = win.innerHeight, sy = scrollTop();
    for (var i = plx.length - 1; i >= 0; i--) {
      var p = plx[i];
      if (!p.el.isConnected) { plx.splice(i, 1); continue; }
      if (!p.near) continue;
      var c = p.top + p.h / 2;
      var rel = c - (sy + vh / 2);
      if (p.top < vh) rel -= c - vh / 2;
      var y = clamp(-rel * p.speed, -240, 240);
      if (Math.abs(y - p.y) > 0.1) { p.y = y; p.el.style.translate = '0 ' + y.toFixed(1) + 'px'; }
    }
  }

  /* ---------- data-magnetic ---------- */
  var magSeen = new WeakSet();
  function initMagnetic(el) {
    if (reduced || !canHover || !hasTranslate || magSeen.has(el)) return;
    magSeen.add(el);
    var max = parseFloat(el.getAttribute('data-magnetic')) || 10;
    var s = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, over: false };
    function task(t, k) {
      if (!el.isConnected) return false;
      s.vx = (s.vx + (s.tx - s.x) * 0.16 * k) * Math.pow(0.74, k);
      s.vy = (s.vy + (s.ty - s.y) * 0.16 * k) * Math.pow(0.74, k);
      s.x += s.vx * k; s.y += s.vy * k;
      var rest = !s.over && Math.abs(s.x) < 0.05 && Math.abs(s.y) < 0.05 && Math.abs(s.vx) < 0.05 && Math.abs(s.vy) < 0.05;
      if (rest) { s.x = s.y = s.vx = s.vy = 0; el.style.translate = ''; return false; }
      el.style.translate = s.x.toFixed(2) + 'px ' + s.y.toFixed(2) + 'px';
      return s.over || Math.abs(s.tx - s.x) > 0.02 || Math.abs(s.ty - s.y) > 0.02 || Math.abs(s.vx) > 0.02 || Math.abs(s.vy) > 0.02;
    }
    function move(e) {
      if (!isMouse(e)) return;
      var r = el.getBoundingClientRect();
      var cx = r.left - s.x + r.width / 2, cy = r.top - s.y + r.height / 2;
      s.over = true;
      s.tx = clamp((e.clientX - cx) / (r.width / 2 || 1), -1, 1) * max;
      s.ty = clamp((e.clientY - cy) / (r.height / 2 || 1), -1, 1) * max;
      addTask(task);
    }
    el.addEventListener('pointerenter', move);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', function () { s.over = false; s.tx = s.ty = 0; addTask(task); });
  }

  /* ---------- data-tilt ---------- */
  var tiltSeen = new WeakSet(), rectsDirty = false;
  function ensureGlare(el) {
    if (/^(img|video|canvas|input|textarea|select|iframe)$/i.test(el.tagName)) return;
    for (var c = el.lastElementChild; c; c = c.previousElementSibling) if (c.classList.contains('fx-glare')) return;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    var g = doc.createElement('span');
    g.className = 'fx-glare';
    g.setAttribute('aria-hidden', 'true');
    el.appendChild(g);
  }
  function initTilt(el) {
    if (reduced || !canHover) return;
    if (tiltSeen.has(el)) { ensureGlare(el); return; }
    tiltSeen.add(el);
    ensureGlare(el);
    var max = clamp(parseFloat(el.getAttribute('data-tilt')) || 8, 1, 20);
    var s = { rx: 0, ry: 0, trx: 0, tr_y: 0, sc: 1, tsc: 1, gx: 50, gy: 50, tgx: 50, tgy: 50, over: false, rect: null, on: false };
    function task(t, k) {
      if (!el.isConnected) return false;
      var f = 1 - Math.pow(1 - (s.over ? 0.16 : 0.1), k);
      s.rx += (s.trx - s.rx) * f; s.ry += (s.tr_y - s.ry) * f; s.sc += (s.tsc - s.sc) * f;
      s.gx += (s.tgx - s.gx) * f; s.gy += (s.tgy - s.gy) * f;
      var rest = !s.over && Math.abs(s.rx) < 0.03 && Math.abs(s.ry) < 0.03 && Math.abs(s.sc - 1) < 0.0006;
      if (rest) {
        s.rx = s.ry = 0; s.sc = 1; s.on = false;
        el.classList.remove('fx-tilt-on');
        ['--tilt-x', '--tilt-y', '--tilt-scale', '--glare-x', '--glare-y', '--fx-gx', '--fx-gy'].forEach(function (p) { el.style.removeProperty(p); });
        return false;
      }
      var st = el.style, w = s.rect ? s.rect.width : 0, h = s.rect ? s.rect.height : 0;
      st.setProperty('--tilt-x', s.rx.toFixed(2) + 'deg');
      st.setProperty('--tilt-y', s.ry.toFixed(2) + 'deg');
      st.setProperty('--tilt-scale', s.sc.toFixed(4));
      st.setProperty('--glare-x', s.gx.toFixed(1) + '%');
      st.setProperty('--glare-y', s.gy.toFixed(1) + '%');
      st.setProperty('--fx-gx', (s.gx / 100 * w).toFixed(1) + 'px');
      st.setProperty('--fx-gy', (s.gy / 100 * h).toFixed(1) + 'px');
      return true;
    }
    function move(e) {
      if (!isMouse(e)) return;
      if (!s.on) {
        if (el.hasAttribute('data-reveal') && !el.classList.contains('is-in')) return;   // не мешаем появлению
        s.on = true; s.rect = el.getBoundingClientRect(); rectsDirty = false;
        el.classList.add('fx-tilt-on');
      } else if (rectsDirty || !s.over) {
        if (Math.abs(s.rx) < 0.5 && Math.abs(s.ry) < 0.5) s.rect = el.getBoundingClientRect();
        rectsDirty = false;
      }
      var r = s.rect;
      var px = clamp((e.clientX - r.left) / (r.width || 1), 0, 1), py = clamp((e.clientY - r.top) / (r.height || 1), 0, 1);
      s.over = true;
      s.tr_y = (px - 0.5) * 2 * max;
      s.trx = -(py - 0.5) * 2 * max;
      s.tsc = 1.02;
      s.tgx = px * 100; s.tgy = py * 100;
      addTask(task);
    }
    el.addEventListener('pointerenter', move);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', function () { s.over = false; s.trx = s.tr_y = 0; s.tsc = 1; if (s.on) addTask(task); });
  }

  /* =================================================================
     Аква-свечение за курсором в тёмных секциях
     ================================================================= */
  var spot = { sec: null, x: 0, y: 0, cx: 0, cy: 0, fresh: true };
  var spotOn = canHover && !reduced;
  function ensureSpot(sec) {
    if (!spotOn) return null;
    var first = sec.firstElementChild;
    if (first && first.classList.contains('fx-spot')) return first;
    for (var c = sec.firstElementChild; c;) { var nx = c.nextElementSibling; if (c.classList.contains('fx-spot')) sec.removeChild(c); c = nx; }
    var d = doc.createElement('div');
    d.className = 'fx-spot';
    d.setAttribute('aria-hidden', 'true');
    sec.insertBefore(d, sec.firstChild);
    return d;
  }
  function setSpotSection(sec) {
    if (spot.sec === sec) return;
    if (spot.sec) { var old = spot.sec.firstElementChild; if (old && old.classList.contains('fx-spot')) old.classList.remove('is-on'); }
    spot.sec = sec;
    spot.fresh = true;
  }
  function spotTask(t, k) {
    var sec = spot.sec;
    if (!sec || !sec.isConnected) { spot.sec = null; return false; }
    var el = ensureSpot(sec), r = sec.getBoundingClientRect();
    var tx = spot.cx - r.left, ty = spot.cy - r.top;
    if (spot.fresh) { spot.x = tx; spot.y = ty; spot.fresh = false; }
    var f = 1 - Math.pow(1 - 0.14, k);
    spot.x += (tx - spot.x) * f; spot.y += (ty - spot.y) * f;
    sec.style.setProperty('--mx', spot.x.toFixed(1) + 'px');
    sec.style.setProperty('--my', spot.y.toFixed(1) + 'px');
    if (el && !el.classList.contains('is-on')) el.classList.add('is-on');
    return Math.abs(tx - spot.x) > 0.4 || Math.abs(ty - spot.y) > 0.4;
  }
  if (spotOn) {
    doc.addEventListener('pointermove', function (e) {
      if (!isMouse(e)) return;
      spot.cx = e.clientX; spot.cy = e.clientY;
      var t = e.target, sec = t && t.closest ? t.closest(SPOT_SEL) : null;
      if (sec !== spot.sec) setSpotSection(sec);
      if (sec) addTask(spotTask);
    }, { passive: true });
    root.addEventListener('pointerleave', function () { setSpotSection(null); });
    win.addEventListener('blur', function () { setSpotSection(null); });
  }

  /* =================================================================
     Водяная рябь на кнопках: data-ripple (делегирование, без привязки к элементам)
     ================================================================= */
  var lastRippleAt = 0;
  function ripple(host, x, y) {
    if (reduced || host.disabled || /^(img|input|textarea|select|video)$/i.test(host.tagName)) return;
    var r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var lx = x - r.left, ly = y - r.top;
    var rad = Math.sqrt(Math.pow(Math.max(lx, r.width - lx), 2) + Math.pow(Math.max(ly, r.height - ly), 2));
    var box = doc.createElement('span'), wave = doc.createElement('span');
    box.className = 'fx-ripple';
    box.setAttribute('aria-hidden', 'true');
    wave.className = 'fx-ripple__wave';
    wave.style.cssText = 'left:' + (lx - rad).toFixed(1) + 'px;top:' + (ly - rad).toFixed(1) + 'px;width:' + (rad * 2).toFixed(1) + 'px;height:' + (rad * 2).toFixed(1) + 'px';
    box.appendChild(wave);
    host.appendChild(box);
    var gone = false;
    function kill() { if (gone) return; gone = true; if (box.parentNode) box.parentNode.removeChild(box); }
    wave.addEventListener('animationend', kill);
    setTimeout(kill, 1100);
  }
  doc.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    var h = e.target && e.target.closest ? e.target.closest('[data-ripple]') : null;
    if (!h) return;
    lastRippleAt = now();
    ripple(h, e.clientX, e.clientY);
  }, { passive: true });

  /* =================================================================
     Пузырьковый всплеск: Fx.burst(x, y, opts)   (координаты окна)
     opts: { count, spread, size:[мин, макс], top:true (поверх модальных окон) }
     ================================================================= */
  var liveBursts = [];
  function burst(x, y, opts) {
    if (reduced || !hasWAAPI || doc.hidden || !doc.body) return;
    opts = opts || {};
    var n = clamp(opts.count || 12, 1, 40), spread = opts.spread || 96;
    var smin = (opts.size && opts.size[0]) || 8, smax = (opts.size && opts.size[1]) || 28;
    var layer = doc.createElement('div');
    layer.className = 'fx-burst' + (opts.top ? ' fx-burst--top' : '');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = x + 'px';
    layer.style.top = y + 'px';
    var longest = 0, a0 = Math.random() * 6.283, i, el, ang, dist, dx, dy, dur, delay, size;
    for (i = 0; i < n; i++) {
      ang = a0 + (i / n) * 6.283 + (Math.random() - 0.5) * 0.7;
      dist = spread * (0.42 + Math.random() * 0.8);
      dx = Math.cos(ang) * dist;
      dy = Math.sin(ang) * dist - spread * 0.38;                 // пузырьки всплывают
      size = smin + Math.pow(Math.random(), 1.6) * (smax - smin);
      dur = 640 + Math.random() * 520;
      delay = Math.random() * 90;
      el = doc.createElement('span');
      el.className = 'fx-bubble';
      el.style.cssText = 'width:' + size.toFixed(1) + 'px;height:' + size.toFixed(1) + 'px;margin:' + (-size / 2).toFixed(1) + 'px 0 0 ' + (-size / 2).toFixed(1) + 'px';
      layer.appendChild(el);
      el.animate([
        { transform: 'translate3d(0,0,0) scale(.15)', opacity: 0, easing: 'cubic-bezier(.16,1,.3,1)' },
        { opacity: 1, offset: 0.14 },
        { transform: 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) scale(1)', opacity: 1, offset: 0.84, easing: 'cubic-bezier(.3,0,.7,1)' },
        { transform: 'translate3d(' + dx.toFixed(1) + 'px,' + (dy - 6).toFixed(1) + 'px,0) scale(1.5)', opacity: 0 }
      ], { duration: dur, delay: delay, fill: 'both' });
      longest = Math.max(longest, dur + delay);
    }
    var drops = Math.round(n * 0.7);
    for (i = 0; i < drops; i++) {                                 // мелкие брызги
      ang = Math.random() * 6.283;
      dist = spread * (0.7 + Math.random() * 0.7);
      dx = Math.cos(ang) * dist; dy = Math.sin(ang) * dist;
      dur = 420 + Math.random() * 320;
      el = doc.createElement('span');
      el.className = 'fx-drop';
      layer.appendChild(el);
      el.animate([
        { transform: 'translate3d(0,0,0) scale(1)', opacity: 0.9, easing: 'cubic-bezier(.16,1,.3,1)' },
        { transform: 'translate3d(' + dx.toFixed(1) + 'px,' + (dy + 14).toFixed(1) + 'px,0) scale(.2)', opacity: 0 }
      ], { duration: dur, fill: 'both' });
    }
    doc.body.appendChild(layer);
    liveBursts.push(layer);
    while (liveBursts.length > 6) { var old = liveBursts.shift(); if (old.parentNode) old.parentNode.removeChild(old); }
    setTimeout(function () {
      var ix = liveBursts.indexOf(layer);
      if (ix > -1) liveBursts.splice(ix, 1);
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, longest + 120);
  }
  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var keyboard = !e.detail && !e.clientX && !e.clientY, r;
    var rp = t.closest('[data-ripple]');
    if (rp && keyboard && now() - lastRippleAt > 400) { r = rp.getBoundingClientRect(); ripple(rp, r.left + r.width / 2, r.top + r.height / 2); }
    var b = t.closest('.btn--primary,[data-burst]');
    if (!b || b.disabled) return;
    var x = e.clientX, y = e.clientY;
    if (keyboard) { r = b.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    burst(x, y, { top: !!b.closest('.modal') });
  });

  /* =================================================================
     Сканирование разметки
     ================================================================= */
  function initEl(el) {
    if (el.hasAttribute('data-reveal')) initReveal(el);
    if (el.hasAttribute('data-count')) initCount(el);
    if (el.hasAttribute('data-split')) initSplit(el);
    if (el.hasAttribute('data-parallax')) initParallax(el);
    if (el.hasAttribute('data-magnetic')) initMagnetic(el);
    if (el.hasAttribute('data-tilt')) initTilt(el);
  }
  function scan(rootEl) {
    rootEl = rootEl || doc;
    try {
      if (rootEl.nodeType === 1) {
        if (!rootEl.isConnected) return;
        if (rootEl.matches(FX_SEL)) initEl(rootEl);
        if (spotOn && rootEl.matches(SPOT_SEL)) ensureSpot(rootEl);
      }
      var list = rootEl.querySelectorAll(FX_SEL), i;
      for (i = 0; i < list.length; i++) initEl(list[i]);
      if (spotOn) { list = rootEl.querySelectorAll(SPOT_SEL); for (i = 0; i < list.length; i++) ensureSpot(list[i]); }
    } catch (e) { console.error('[fx] scan', e); }
    scheduleRefresh();
  }
  /* Показать всё сразу: появления, счётчики, заголовки (для печати и снимков всей страницы). */
  function revealAll() {
    introActive = false;
    scan(doc);
    pending.forEach(function (el) { trigger(el, true); });
  }
  var refreshQueued = false;
  function scheduleRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(function () { refreshQueued = false; refresh(); });
  }
  function refresh() {
    rectsDirty = true;
    for (var i = 0; i < plx.length; i++) if (plx[i].el.isConnected) measurePlx(plx[i]);
    scrollDirty = true;
    kick();
  }

  /* Страховка: разметка, добавленная без события section:rendered (модальные окна, фильтры,
     баннеры), тоже получает эффекты, иначе [data-reveal] остался бы невидимым. */
  var moNodes = [], moQueued = false;
  function flushMO() {
    moQueued = false;
    var nodes = moNodes; moNodes = [];
    nodes.forEach(function (n) { if (n.isConnected) scan(n); });
  }
  function queueNode(n) {
    moNodes.push(n);
    if (!moQueued) { moQueued = true; requestAnimationFrame(flushMO); }
  }
  if ('MutationObserver' in win) {
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var rec = records[i];
        if (rec.type === 'attributes') { if (rec.target.isConnected && rec.target.hasAttribute('data-count')) initCount(rec.target); continue; }
        var added = rec.addedNodes, removed = rec.removedNodes, j, n;
        for (j = 0; j < added.length; j++) {
          n = added[j];
          if (n.nodeType !== 1) continue;
          if (typeof n.className === 'string' && n.className.lastIndexOf('fx-', 0) === 0) continue;   // наши собственные узлы
          queueNode(n);
        }
        if (spotOn && removed.length && rec.target.nodeType === 1 && rec.target.matches(SPOT_SEL)) queueNode(rec.target);
      }
    }).observe(doc.body || root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-count'] });
  }
  if ('ResizeObserver' in win && doc.body) {
    var lastBodyH = 0;
    new ResizeObserver(function () {
      var h = doc.body.offsetHeight;
      if (Math.abs(h - lastBodyH) < 2) return;
      lastBodyH = h;
      scheduleRefresh();
    }).observe(doc.body);
  }
  win.addEventListener('resize', scheduleRefresh, { passive: true });
  win.addEventListener('load', scheduleRefresh);

  /* =================================================================
     Прелоадер: капля наполняется водой и лопается, открывая страницу.
     Только на главной, без ?only=, не в предпросмотре админки, не при reduced motion.
     Под автоматизацией (скриншоты tools/check.js) выключен; принудительно: ?intro=1.
     ================================================================= */
  var DROP = 'M50 7C50 7 15 47 15 76a35 35 0 0 0 70 0C85 47 50 7 50 7Z';
  var WAVE = 'M-200 0q25-9 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V140H-200Z';
  function intro() {
    var q = win.location.search || '';
    var forced = /[?&]intro=1/.test(q);
    if (reduced || !doc.body) return;
    if (!forced) {
      if (root.getAttribute('data-page') !== 'home') return;
      if (/[?&]only=/.test(q) || /[?&]intro=0/.test(q)) return;
      if (win.parent !== win) return;
      if (win.navigator && navigator.webdriver) return;
    }
    var t0 = now(), MIN = 780, MAX = 2300;
    var el = doc.createElement('div');
    el.className = 'fx-preloader';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="fx-preloader__veil"></div>' +
      '<div class="fx-preloader__drop"><svg viewBox="0 0 100 120" width="104" height="125" focusable="false">' +
      '<defs><clipPath id="fx-drop-clip"><path d="' + DROP + '"/></clipPath></defs>' +
      '<path class="fx-preloader__glass" d="' + DROP + '"/>' +
      '<g clip-path="url(#fx-drop-clip)"><g class="fx-preloader__water">' +
      '<path class="fx-preloader__wave fx-preloader__wave--back" d="' + WAVE + '"/>' +
      '<path class="fx-preloader__wave" d="' + WAVE + '"/>' +
      '<circle class="fx-preloader__fizz" cx="40" cy="60" r="3"/><circle class="fx-preloader__fizz fx-preloader__fizz--2" cx="60" cy="78" r="2.2"/>' +
      '</g></g>' +
      '<path class="fx-preloader__rim" d="' + DROP + '"/>' +
      '<path class="fx-preloader__shine" d="M30 80c-3-13 3-25 11-36"/>' +
      '</svg></div>';
    doc.body.appendChild(el);
    var ok = false;
    try { ok = getComputedStyle(el).position === 'fixed'; } catch (e) {}
    if (!ok) { if (el.parentNode) el.parentNode.removeChild(el); return; }   // стили не загрузились: не мешаем
    root.classList.add('fx-intro');
    introActive = true;
    var ready = false, opened = false;
    function open() {
      if (opened) return;
      opened = true;
      root.classList.remove('fx-intro');
      el.classList.add('is-open');
      introActive = false;
      var q2 = introQueue; introQueue = [];
      q2.forEach(function (it) { trigger(it[0], it[1]); });
      burst(win.innerWidth / 2, win.innerHeight / 2, { count: 16, spread: 170, size: [10, 34], top: true });
      if (App) App.emit('fx:intro:done', {});
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 900);
    }
    function tryOpen() { if (ready && now() - t0 >= MIN) open(); }
    function markReady() { ready = true; var left = MIN - (now() - t0); if (left > 0) setTimeout(tryOpen, left + 10); else tryOpen(); }
    if (App) {
      if (root.classList.contains('app-ready')) markReady();
      else App.on('app:ready', markReady);
    } else if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', markReady);
    else markReady();
    setTimeout(open, MAX);                                         // страховка: убрать в любом случае
    win.addEventListener('pageshow', function (e) { if (e.persisted) open(); });
  }

  /* =================================================================
     Запуск
     ================================================================= */
  win.Fx = { scan: scan, burst: burst, refresh: refresh, revealAll: revealAll };
  win.addEventListener('beforeprint', revealAll);
  try {
    root.classList.add('fx-ready');
    intro();
    if (App) {
      App.on('section:rendered', function (d) { if (d && d.el) scan(d.el); });
      App.on('content:rendered', function () { scan(doc); });
      App.on('modal:open', function (d) { if (d && d.el) scan(d.el); });
      if (root.classList.contains('app-ready')) scan(doc);
    }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { scan(doc); });
    else scan(doc);
  } catch (e) {
    root.classList.remove('fx-ready', 'fx-intro');                 // при сбое содержимое остаётся видимым
    console.error('[fx] init', e);
  }
})();
