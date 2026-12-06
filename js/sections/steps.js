/* =====================================================================
   ПРО100 ЧИСТО: секция «Как арендовать» (steps).
   Шаги соединены «шлангом» моющего пылесоса: SVG-путь строится программно
   по реальным координатам номеров, наполняется водой по мере прокрутки,
   по нему бежит капля и «включает» шаги. В конце насадка, искры и итог.
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App) return;

  var MAX_STEPS = 6;
  var ICONS = ['send', 'truck', 'sparkles'];   // дальше 'check'
  var TURN = 44;                               // полоса сбоку для разворота шланга между рядами, px
  var NOZZLE = 41;                             // длина насадки, px
  var MAX_COL = 600;                           // наибольшая ширина колонки шага, px

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function r1(n) { return Math.round(n * 10) / 10; }

  /* ---------- разметка ---------- */
  function stepHtml(it, i, esc) {
    var ico = ICONS[i] || 'check';
    return '<li class="steps__step" data-reveal="up" data-reveal-delay="' + (i * 90) + '">' +
      '<span class="steps__num" aria-hidden="true">' +
        '<span class="steps__num-fill"></span>' +
        '<span class="steps__num-digit">' + (i + 1) + '</span>' +
        '<span class="steps__num-ring"></span><span class="steps__num-ring steps__num-ring--late"></span>' +
      '</span>' +
      '<div class="steps__card">' +
        '<span class="steps__shine" aria-hidden="true"></span>' +
        '<span class="steps__ico" aria-hidden="true">' + App.icon(ico) + '</span>' +
        '<h3 class="steps__title"><span class="visually-hidden">Шаг ' + (i + 1) + '. </span>' + esc(it.title || '') + '</h3>' +
        (it.text ? '<p class="steps__text">' + App.nl2br(it.text) + '</p>' : '') +
      '</div>' +
    '</li>';
  }

  function hoseHtml(esc, label) {
    var star = '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 1.5C12.7 8 16 11.3 22.5 12 16 12.7 12.7 16 12 22.5 11.3 16 8 12.7 1.5 12 8 11.3 11.3 8 12 1.5Z"/></svg>';
    return '<div class="steps__hose" aria-hidden="true">' +
      '<svg class="steps__svg" focusable="false">' +
        '<path class="steps__hose-path steps__hose-path--edge"/>' +
        '<path class="steps__hose-path steps__hose-path--body"/>' +
        '<path class="steps__hose-path steps__hose-path--fill"/>' +
        '<path class="steps__hose-path steps__hose-path--ribs"/>' +
        '<path class="steps__hose-path steps__hose-path--shine"/>' +
        '<g class="steps__plug"><rect x="-14" y="-10" width="22" height="20" rx="5"/><path d="M-8 -6V6M-3 -6V6"/></g>' +
        '<g class="steps__nozzle">' +
          '<rect class="steps__nozzle-neck" x="-6" y="-8" width="20" height="16" rx="4"/>' +
          '<path class="steps__nozzle-head" d="M10 -9L29 -19Q36 -22 36 -15V15Q36 22 29 19L10 9Z"/>' +
          '<rect class="steps__nozzle-lip" x="34" y="-23" width="7" height="46" rx="3.5"/>' +
        '</g>' +
      '</svg>' +
      '<span class="steps__drop"><svg class="steps__drop-svg" width="34" height="24" viewBox="-22 -12 34 24" focusable="false">' +
        '<path d="M10 0A10 10 0 0 1 0 10C-8 9-14 4-21 0C-14-4-8-9 0-10A10 10 0 0 1 10 0Z"/><circle cx="3" cy="-3.6" r="2.6"/></svg></span>' +
      '<span class="steps__finish">' +
        '<span class="steps__spark steps__spark--a">' + star + '</span>' +
        '<span class="steps__spark steps__spark--b">' + star + '</span>' +
        '<span class="steps__spark steps__spark--c">' + star + '</span>' +
        '<span class="steps__flake">' + App.icon('snowflake') + '</span>' +
        '<span class="steps__result">' + esc(label) + '</span>' +
      '</span>' +
    '</div>';
  }

  function render(el, content, App) {
    var s = (content && content.steps) || {};
    var esc = App.esc;
    var items = (Array.isArray(s.items) ? s.items : [])
      .filter(function (it) { return it && (it.title || it.text); })
      .slice(0, MAX_STEPS);
    var label = s.resultLabel || 'Чисто!';
    var outro = s.outroText || 'Начните с выбора техники.';
    var button = s.button || 'Пример бронирования';

    var html = '<div class="container steps">' +
      '<div class="sec-head" data-reveal="up">' +
        '<h2 class="sec-title">' + esc(s.title || 'Как арендовать') + '</h2>' +
        (s.subtitle ? '<p class="sec-sub">' + esc(s.subtitle) + '</p>' : '') +
      '</div>';

    if (items.length) {
      html += '<div class="steps__stage" data-mode="col" data-steps="' + items.length + '">' +
        hoseHtml(esc, label) +
        '<ol class="steps__list">' + items.map(function (it, i) { return stepHtml(it, i, esc); }).join('') + '</ol>' +
      '</div>';
    }

    html += '<div class="steps__outro" data-reveal="up">' +
        '<span class="steps__outro-mark" aria-hidden="true">' + App.icon('sparkles') + '</span>' +
        '<p class="steps__outro-text">' + esc(outro) + '</p>' +
        '<button type="button" class="btn btn--primary btn--lg steps__outro-btn" data-book data-book-source="steps" data-magnetic data-ripple>' +
          esc(button) + '</button>' +
      '</div>' +
    '</div>';

    el.innerHTML = html;
  }

  /* ---------- геометрия ---------- */
  /* положение элемента внутри сцены по раскладке (трансформации появления и подъёма не влияют) */
  function boxIn(node, stage) {
    var x = 0, y = 0, n = node;
    while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    if (n !== stage) {
      var a = node.getBoundingClientRect(), b = stage.getBoundingClientRect();
      x = a.left - b.left; y = a.top - b.top;
    }
    return { x: x, y: y, w: node.offsetWidth, h: node.offsetHeight };
  }

  /* сколько колонок помещается в ширину */
  function fitCols(W, n, gap) {
    for (var c = Math.min(n, 4); c > 1; c--) {
      var min = c === 3 ? 205 : 250;
      if (c * min + (c - 1) * gap <= W) return c;
    }
    return 1;
  }

  /* раскладка: ряд (змейкой, если рядов несколько) или колонка на узких экранах */
  function layout(st) {
    var stage = st.stage, n = st.steps.length;
    var W = stage.clientWidth;
    var gap = W < 760 ? 16 : (W < 1040 ? 24 : 32);
    var mode = W >= 600 ? 'row' : 'col';
    var cols = 1, rows = n, turn = '';

    if (mode === 'row') {
      var pad = 0;
      for (var k = 0; k < 3; k++) {
        cols = fitCols(W - pad, n, gap);
        rows = Math.ceil(n / cols);
        var need = rows > 2 ? TURN * 2 : (rows > 1 ? TURN : 0);
        if (need === pad) break;
        pad = need;
      }
      cols = Math.ceil(n / rows);
      turn = rows > 2 ? 'both' : (rows > 1 ? 'r' : '');
      if (cols < 2 && n > 1) { mode = 'col'; turn = ''; }
    }

    /* ширина карточки: в узких включаем компактный вид */
    var cardW = mode === 'row'
      ? Math.min(MAX_COL, (W - (turn === 'both' ? TURN * 2 : (turn ? TURN : 0)) - gap * (cols - 1)) / cols)
      : W - 74;
    stage.toggleAttribute('data-tight', cardW < (mode === 'row' ? 262 : 236));

    st.mode = mode;
    st.meta = [];
    stage.setAttribute('data-mode', mode);
    stage.setAttribute('data-turn', turn);
    stage.style.setProperty('--steps-cols', String(cols));
    stage.style.setProperty('--steps-gap', gap + 'px');
    stage.style.setProperty('--steps-turn', TURN + 'px');
    stage.style.setProperty('--steps-colmax', MAX_COL + 'px');

    st.steps.forEach(function (li, i) {
      var row = 0, dir = 1, low = false;
      if (mode === 'row') {
        row = Math.floor(i / cols);
        var pos = i % cols;
        dir = row % 2 ? -1 : 1;
        low = pos % 2 === 1;
        li.style.gridRow = String(row + 1);
        li.style.gridColumn = String(dir < 0 ? cols - pos : pos + 1);
      } else {
        li.style.gridRow = '';
        li.style.gridColumn = '';
      }
      li.classList.toggle('steps__step--rev', dir < 0);
      li.classList.toggle('steps__step--low', low);
      st.meta.push({ row: row, dir: dir });
    });
  }

  /* путь шланга по реальным координатам номеров */
  function build(st) {
    var stage = st.stage, n = st.steps.length;
    if (!n) return;
    var P = st.steps.map(function (li, i) {
      var c = boxIn(st.nums[i], stage);
      return { x: c.x + c.w / 2, y: c.y + c.h / 2, r: c.w / 2, box: boxIn(li, stage), row: st.meta[i].row, dir: st.meta[i].dir };
    });
    var list = boxIn(st.list, stage);
    var probe = st.paths[0];
    var d = '', marks = [];
    function mark() { probe.setAttribute('d', d); marks.push(probe.getTotalLength()); }
    function C(x1, y1, x2, y2, x, y) { d += 'C' + r1(x1) + ' ' + r1(y1) + ' ' + r1(x2) + ' ' + r1(y2) + ' ' + r1(x) + ' ' + r1(y); }
    function L(x, y) { d += 'L' + r1(x) + ' ' + r1(y); }
    function A(r, sweep, x, y) { d += 'A' + r1(r) + ' ' + r1(r) + ' 0 0 ' + sweep + ' ' + r1(x) + ' ' + r1(y); }

    var first = P[0], last = P[n - 1], R = first.r, i, a, b, ex, ey, len, dirAttr;

    if (st.mode === 'row') {
      /* заход слева: из-за края экрана либо от «штуцера» на полях */
      var room = first.x + stage.getBoundingClientRect().left;
      var lead = room > 170 ? 136 : room + 30;
      var sx = first.x - lead, sy = first.y + 30;
      d = 'M' + r1(sx) + ' ' + r1(sy);
      C(sx + lead * 0.5, sy, first.x - lead * 0.5, first.y, first.x, first.y);
      mark();

      for (i = 1; i < n; i++) {
        a = P[i - 1]; b = P[i];
        if (a.row === b.row) {
          /* вниз шланг уходит позже, чтобы не задеть угол карточки под верхним номером */
          var dx = Math.abs(b.x - a.x), down = b.y > a.y + 4;
          C(a.x + a.dir * dx * (down ? 0.62 : 0.5), a.y, b.x - a.dir * dx * (down ? 0.38 : 0.5), b.y, b.x, b.y);
        } else {
          /* разворот змейки: вдоль дорожки до края, вниз по боковой полосе и обратно */
          var xt = a.dir > 0 ? list.x + list.w + TURN / 2 : list.x - TURN / 2;
          var rad = Math.min(24, Math.abs(b.y - a.y) / 2);
          var px = xt - a.dir * rad;
          var run = Math.abs(px - a.x);
          var sw = a.dir > 0 ? 1 : 0;
          C(a.x + a.dir * run * 0.4, a.y + 20, px - a.dir * run * 0.4, a.y, px, a.y);
          A(rad, sw, xt, a.y + rad);
          L(xt, b.y - rad);
          A(rad, sw, px, b.y);
          L(b.x, b.y);
        }
        mark();
      }

      /* хвост к насадке вдоль дорожки над последней карточкой */
      var edge = last.dir > 0 ? last.box.x + last.box.w : last.box.x;
      ex = edge - last.dir * (NOZZLE + 22); ey = last.y;
      len = Math.abs(ex - last.x);
      if ((ex - last.x) * last.dir < R + 26) { ex = last.x + last.dir * (R + 26); len = R + 26; }
      C(last.x + last.dir * len * 0.42, last.y + 26, ex - last.dir * len * 0.42, ey, ex, ey);
      dirAttr = last.dir > 0 ? 'r' : 'l';
    } else {
      /* телефон: вертикальный шланг слева, слегка извивается между номерами */
      var x0 = first.x;
      d = 'M' + r1(x0) + ' ' + r1(first.y - R - 22);
      L(x0, first.y);
      mark();
      var amp = Math.min(40, R * 1.35);
      for (i = 1; i < n; i++) {
        a = P[i - 1]; b = P[i];
        var dy = b.y - a.y, sgn = i % 2 ? 1 : -1;
        C(a.x + sgn * amp, a.y + dy * 0.34, b.x - sgn * amp, b.y - dy * 0.34, b.x, b.y);
        mark();
      }
      ex = last.x; ey = last.box.y + last.box.h + 34;
      var tail = ey - last.y, s2 = n % 2 ? 1 : -1;
      C(last.x + s2 * amp, last.y + tail * 0.36, ex, ey - tail * 0.45, ex, ey);   // к насадке приходит строго сверху
      dirAttr = 'd';
    }

    st.paths.forEach(function (p) { p.setAttribute('d', d); });
    var total = probe.getTotalLength();
    st.L = total;
    st.marks = marks;
    st.R = R;
    st.endY = ey;

    /* штуцер в начале и насадка в конце по касательной к пути */
    var p0 = probe.getPointAtLength(0), p1 = probe.getPointAtLength(Math.min(3, total));
    var pe = probe.getPointAtLength(total), pb = probe.getPointAtLength(Math.max(0, total - 3));
    var a0 = Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180 / Math.PI;
    var a1 = Math.atan2(pe.y - pb.y, pe.x - pb.x) * 180 / Math.PI;
    st.plug.setAttribute('transform', 'translate(' + r1(p0.x) + ' ' + r1(p0.y) + ') rotate(' + r1(a0) + ')');
    st.nozzle.setAttribute('transform', 'translate(' + r1(pe.x) + ' ' + r1(pe.y) + ') rotate(' + r1(a1) + ')');
    st.finish.style.transform = 'translate(' + r1(pe.x) + 'px,' + r1(pe.y) + 'px)';
    st.finish.setAttribute('data-dir', dirAttr);

    var dash = r1(total) + ' ' + r1(total + 20);
    st.fill.style.strokeDasharray = dash;
    st.shine.style.strokeDasharray = dash;
    st.drawn = -1;                       // заставить перерисовать
  }

  /* ---------- прогресс прокрутки ---------- */
  function targetProgress(st) {
    var rect = st.stage.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var startTop = vh * 0.86;                                   // верх сцены здесь: линия пуста
    var endTop = Math.min(vh * 0.62 - st.endY, vh * 0.5 - rect.height / 2);   // здесь: дошла до насадки
    if (startTop - endTop < 180) endTop = startTop - 180;
    var span = startTop - endTop;
    var p = (startTop - rect.top) / span;
    /* если страница короткая и докрутить до конца нельзя, растягиваем прогресс на доступную прокрутку */
    var sy = window.pageYOffset || 0;
    var maxSy = Math.max(0, document.documentElement.scrollHeight - vh);
    var pMax = (startTop - (rect.top + sy - maxSy)) / span;
    if (pMax < 1) p = pMax > 0.02 ? p / pMax : 1;
    return clamp(p, 0, 1);
  }

  function draw(st) {
    var p = st.cur, total = st.L;
    if (!total) return;
    var len = total * p;
    if (Math.abs(len - st.drawn) < 0.05) return;
    st.drawn = len;

    var off = r1(total - len);
    st.fill.style.strokeDashoffset = off;
    st.shine.style.strokeDashoffset = off;
    var wet = p > 0.002;
    if (wet !== st.wet) { st.wet = wet; st.stage.classList.toggle('is-wet', wet); }

    /* шаги «включаются», когда вода доходит до края номера */
    for (var i = 0; i < st.steps.length; i++) {
      var on = st.reduced || len >= st.marks[i] - st.R * 0.55;
      if (on !== st.on[i]) { st.on[i] = on; st.steps[i].classList.toggle('is-on', on); }
    }

    var done = st.reduced || p >= 0.992;
    if (done !== st.done) { st.done = done; st.stage.classList.toggle('is-done', done); }

    /* капля на переднем крае воды */
    var live = !st.reduced && wet && !done;
    if (live) {
      var a = st.fill.getPointAtLength(len);
      var b = st.fill.getPointAtLength(Math.max(0, len - 4));
      var ang = Math.atan2(a.y - b.y, a.x - b.x) * 180 / Math.PI;
      st.drop.style.transform = 'translate3d(' + r1(a.x) + 'px,' + r1(a.y) + 'px,0) rotate(' + r1(ang) + 'deg)';
    }
    if (live !== st.live) { st.live = live; st.drop.classList.toggle('is-live', live); }
  }

  function frame(st, now) {
    st.raf = 0;
    if (st.dead) return;
    st.target = targetProgress(st);
    var dt = st.last ? Math.min(64, now - st.last) : 16;
    st.last = now;
    var diff = st.target - st.cur;
    if (Math.abs(diff) < 0.0006) {
      st.cur = st.target; st.last = 0;
      draw(st);
      return;
    }
    var step = diff * (1 - Math.exp(-dt / 150));
    var cap = dt / 1000 * 1.5;                 // капля не «телепортируется»: не больше 1,5 пути в секунду
    if (Math.abs(step) > cap) step = diff > 0 ? cap : -cap;
    st.cur += step;
    draw(st);
    st.raf = requestAnimationFrame(function (t) { frame(st, t); });
  }

  function kick(st) {
    if (st.dead || st.reduced || st.raf || !st.visible || document.hidden) return;
    st.raf = requestAnimationFrame(function (t) { frame(st, t); });
  }

  function rebuild(st) {
    if (st.dead) return;
    layout(st);
    build(st);
    if (st.reduced) { st.cur = 1; draw(st); }
    else { draw(st); kick(st); }
  }

  /* ---------- жизненный цикл ---------- */
  function init(el, content, App) {
    var stage = App.qs('.steps__stage', el);
    if (!stage) return;
    var paths = App.qsa('.steps__hose-path', stage);
    var st = {
      el: el, stage: stage,
      list: App.qs('.steps__list', stage),
      steps: App.qsa('.steps__step', stage),
      nums: App.qsa('.steps__num', stage),
      paths: paths,
      fill: App.qs('.steps__hose-path--fill', stage),
      shine: App.qs('.steps__hose-path--shine', stage),
      plug: App.qs('.steps__plug', stage),
      nozzle: App.qs('.steps__nozzle', stage),
      drop: App.qs('.steps__drop', stage),
      finish: App.qs('.steps__finish', stage),
      reduced: !!App.reducedMotion,
      mode: 'col', meta: [], marks: [], on: [], L: 0, R: 0, endY: 0,
      cur: 0, target: 0, drawn: -1, raf: 0, roRaf: 0, last: 0,
      visible: true, dead: false, wet: null, done: null, live: null
    };
    el.__steps = st;

    /* при повторной отрисовке (предпросмотр из админки) продолжаем с того же места */
    if (typeof el.__stepsProgress === 'number') st.cur = clamp(el.__stepsProgress, 0, 1);
    if (st.reduced) { st.cur = 1; stage.classList.add('is-static'); }

    layout(st);
    build(st);
    draw(st);

    st.onScroll = function () { kick(st); };
    st.onVis = function () { if (!document.hidden) kick(st); };
    if (!st.reduced) {
      window.addEventListener('scroll', st.onScroll, { passive: true });
      window.addEventListener('resize', st.onScroll, { passive: true });
      document.addEventListener('visibilitychange', st.onVis);
      if ('IntersectionObserver' in window) {
        st.io = new IntersectionObserver(function (entries) {
          st.visible = entries[entries.length - 1].isIntersecting;
          stage.classList.toggle('is-inview', st.visible);
          if (st.visible) kick(st);
        }, { rootMargin: '25% 0px 25% 0px' });
        st.io.observe(stage);
      } else {
        stage.classList.add('is-inview');
      }
      st.offRendered = App.on('content:rendered', function () { kick(st); });
      kick(st);
    }

    /* пересчёт пути при изменении размеров (ширина окна, шрифты, высота карточек) */
    var schedule = function () {
      if (st.roRaf || st.dead) return;
      st.roRaf = requestAnimationFrame(function () { st.roRaf = 0; rebuild(st); });
    };
    if ('ResizeObserver' in window) {
      st.ro = new ResizeObserver(schedule);
      st.ro.observe(stage);
      st.ro.observe(st.list);
      /* соседние секции меняют высоту без события прокрутки (раскрытие, подгрузка): сверяем прогресс */
      if (!st.reduced && document.body) {
        st.roPage = new ResizeObserver(function () { kick(st); });
        st.roPage.observe(document.body);
      }
    } else {
      st.onResize = schedule;
      window.addEventListener('resize', st.onResize, { passive: true });
    }
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(schedule);
    }
  }

  function destroy(el) {
    var st = el.__steps;
    if (!st) return;
    st.dead = true;
    el.__stepsProgress = st.cur;
    if (st.raf) cancelAnimationFrame(st.raf);
    if (st.roRaf) cancelAnimationFrame(st.roRaf);
    window.removeEventListener('scroll', st.onScroll);
    window.removeEventListener('resize', st.onScroll);
    document.removeEventListener('visibilitychange', st.onVis);
    if (st.onResize) window.removeEventListener('resize', st.onResize);
    if (st.io) st.io.disconnect();
    if (st.ro) st.ro.disconnect();
    if (st.roPage) st.roPage.disconnect();
    if (st.offRendered) st.offRendered();
    el.__steps = null;
  }

  App.registerSection('steps', { render: render, init: init, destroy: destroy });
})();
