/* =====================================================================
   ПРО100 ЧИСТО: новогодний режим (агент newyear).
   Состояние хранит ядро (App.ny, html[data-ny], событие ny:change).
   Здесь только визуал: кнопка, «морозная волна», снег, гирлянда, сугробы,
   колпак на знаке, праздничный баннер с обратным отсчётом, мелочи.
   Всё, что создаётся в DOM, помечено data-ny-el и снимается при выключении.
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App || !App.ny) return;

  var doc = document, root = doc.documentElement, win = window;
  var state = { on: false };          // что сейчас реально смонтировано
  var tok = 0;                        // номер последней смены режима (устаревшие обратные вызовы молчат)
  var activeVT = null, safetyTimer = 0, lastOrigin = null;
  var themeMeta = null, themeColorOrig = null;
  var mo = null, decorTimer = 0, resizeTimer = 0, rejected = new WeakSet();
  var promoTimer = 0, promoSig = '';

  var MODE_LABEL = 'Новогодний режим';
  var TIP_ON = 'Включить новогодний режим', TIP_OFF = 'Выключить новогодний режим';
  var BULB_COLORS = ['#FF4D5E', '#FFCF4D', '#6FD6FF', '#3DDC97', '#FFF1CC'];

  /* ---------- утилиты ---------- */
  function cfg() { var t = App.content && App.content.theme; return (t && t.newYear) || {}; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function rm(n) { if (n && n.parentNode) n.parentNode.removeChild(n); }
  function mk(tag, cls, html) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    n.setAttribute('data-ny-el', '');
    n.setAttribute('aria-hidden', 'true');
    if (html) n.innerHTML = html;
    return n;
  }
  function ownChild(parent, cls) {
    for (var c = parent.firstElementChild; c; c = c.nextElementSibling) if (c.classList.contains(cls)) return c;
    return null;
  }
  function motionOk() { return !App.reducedMotion && !doc.hidden; }

  /* =====================================================================
     1. Кнопка-переключатель
     ===================================================================== */
  function isMenuSlot(slot, i, total) {
    var v = (slot.getAttribute('data-ny-slot') || '').toLowerCase();
    if (v) return /menu|mobile|label|full/.test(v);
    if (slot.closest('[class*="mobile"],[class*="drawer"],[class*="offcanvas"],[role="dialog"],[aria-modal="true"]')) return true;
    return total > 1 && i > 0;
  }
  function paintToggle(b) {
    var on = App.ny.isOn();
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (!b.classList.contains('ny-toggle--menu')) b.setAttribute('data-tip', on ? TIP_OFF : TIP_ON);
  }
  function paintToggles() { App.qsa('[data-ny-toggle]').forEach(paintToggle); }
  /* подсказка «Включить / Выключить новогодний режим» */
  var tipEl = null, tipTimer = 0;
  function hideTip() { clearTimeout(tipTimer); tipTimer = 0; if (tipEl) { rm(tipEl); tipEl = null; } }
  function showTip(b, delay) {
    hideTip();
    var text = b.getAttribute('data-tip'), label = b.querySelector('.ny-toggle__label');
    if (!text || (label && label.getClientRects().length)) return;
    tipTimer = setTimeout(function () {
      tipTimer = 0;
      if (!b.isConnected) return;
      tipEl = doc.createElement('div');
      tipEl.className = 'ny-tip';
      tipEl.setAttribute('aria-hidden', 'true');
      tipEl.textContent = text;
      doc.body.appendChild(tipEl);
      var r = b.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
      var x = Math.max(8, Math.min(win.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
      var y = r.bottom + 12 + th < win.innerHeight ? r.bottom + 12 : r.top - th - 12;
      tipEl.style.left = Math.round(x) + 'px'; tipEl.style.top = Math.round(y) + 'px';
      void tipEl.offsetWidth; tipEl.classList.add('is-in');
    }, delay);
  }
  function onToggleEnter(e) { if (e.pointerType === 'mouse') showTip(e.currentTarget, 320); }
  function onToggleFocus(e) { var b = e.currentTarget; try { if (b.matches(':focus-visible')) showTip(b, 0); } catch (err) {} }
  function onToggleClick(e) {
    hideTip();
    var r = e.currentTarget.getBoundingClientRect();
    lastOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: Date.now() };
    App.ny.toggle();
  }
  function makeToggle(kind) {
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'ny-toggle ny-toggle--' + kind;
    b.setAttribute('data-ny-toggle', '');
    b.setAttribute('aria-label', MODE_LABEL);
    b.innerHTML = '<span class="ny-toggle__ico" aria-hidden="true">' + App.icon('snowflake') + '<i class="ny-toggle__spark"></i></span>' +
      (kind !== 'float' ? '<span class="ny-toggle__label">' + MODE_LABEL + '</span>' : '') +
      (kind === 'menu' ? '<span class="ny-toggle__switch" aria-hidden="true"><i></i></span>' : '');
    b.addEventListener('click', onToggleClick);
    if (kind !== 'menu') {
      b.addEventListener('pointerenter', onToggleEnter);
      b.addEventListener('pointerleave', hideTip);
      b.addEventListener('focus', onToggleFocus);
      b.addEventListener('blur', hideTip);
    }
    paintToggle(b);
    return b;
  }
  function mountToggles() {
    var show = !!cfg().showButton;
    var slots = App.qsa('[data-ny-slot]');
    App.qsa('[data-ny-toggle]').forEach(function (b) {
      var p = b.parentNode;
      var inSlot = p && p.nodeType === 1 && p.hasAttribute('data-ny-slot');
      if (!show || (!inSlot && slots.length)) rm(b);
    });
    if (!show) return;
    if (slots.length) {
      slots.forEach(function (s, i) {
        if (s.querySelector('[data-ny-toggle]')) return;
        var menu = isMenuSlot(s, i, slots.length);
        s.appendChild(makeToggle(menu ? 'menu' : 'compact'));
        /* кнопке с подписью нужна своя строка: если место стоит в ряду с соседями, переносим его на новую строку */
        var par = s.parentElement;
        if (menu && par && par.children.length > 1) {
          var pcs = getComputedStyle(par);
          if (pcs.display.indexOf('flex') > -1 && pcs.flexDirection.indexOf('row') === 0) { par.classList.add('ny-wrap'); s.classList.add('ny-slot-wide'); }
        }
      });
    } else if (!App.qs('.ny-toggle--float')) {
      doc.body.appendChild(makeToggle('float'));
    }
  }
  function waveOrigin() {
    if (lastOrigin && Date.now() - lastOrigin.t < 400) return lastOrigin;
    var list = App.qsa('[data-ny-toggle]');
    for (var i = 0; i < list.length; i++) {
      var r = list[i].getBoundingClientRect();
      if (r.width && r.height && r.bottom > 0 && r.top < win.innerHeight && r.right > 0 && r.left < win.innerWidth) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { x: win.innerWidth - 60, y: 40 };
  }

  /* =====================================================================
     2. Снег (canvas): три слоя глубины, ветер, мышь, прокрутка, вспышки
     ===================================================================== */
  var Snow = (function () {
    var cv = null, ctx = null, W = 0, H = 0, dpr = 1;
    var flakes = [], extras = [], sprites = null;
    var raf = 0, last = 0, t = 0, active = false, still = false;
    var gust = { v: 0, target: 0, next: 5 };
    var mouse = { x: -1e4, y: -1e4, on: false, lx: 0, ly: 0, acc: 0, seen: false };
    var scrollLast = 0, scrollAcc = 0;

    function sprite(size, draw) {
      var c = doc.createElement('canvas'); c.width = c.height = size;
      draw(c.getContext('2d'), size); return c;
    }
    function radial(stops) {
      return sprite(48, function (g, n) {
        var r = n / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
        stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
        g.fillStyle = gr; g.fillRect(0, 0, n, n);
      });
    }
    function hexSprite(variant) {
      return sprite(96, function (g, n) {
        var R = n * .43;
        g.translate(n / 2, n / 2); g.lineCap = 'round'; g.lineJoin = 'round';
        [['rgba(96,160,226,.5)', n * .12], ['#ffffff', n * .07]].forEach(function (pass) {
          g.strokeStyle = pass[0]; g.lineWidth = pass[1];
          for (var i = 0; i < 6; i++) {
            g.save(); g.rotate(i * Math.PI / 3); g.beginPath();
            g.moveTo(0, 0); g.lineTo(0, -R);
            if (variant === 0) {
              g.moveTo(0, -R * .56); g.lineTo(-R * .26, -R * .8); g.moveTo(0, -R * .56); g.lineTo(R * .26, -R * .8);
              g.moveTo(0, -R * .28); g.lineTo(-R * .16, -R * .42); g.moveTo(0, -R * .28); g.lineTo(R * .16, -R * .42);
            } else if (variant === 1) {
              g.moveTo(0, -R * .66); g.lineTo(-R * .22, -R * .9); g.moveTo(0, -R * .66); g.lineTo(R * .22, -R * .9);
              g.moveTo(-R * .2, -R * .346); g.lineTo(0, -R * .46); g.lineTo(R * .2, -R * .346);
            } else {
              g.moveTo(0, -R * .5); g.lineTo(-R * .3, -R * .7); g.moveTo(0, -R * .5); g.lineTo(R * .3, -R * .7);
            }
            g.stroke(); g.restore();
          }
        });
      });
    }
    function buildSprites() {
      return {
        soft: radial([[0, 'rgba(255,255,255,1)'], [.28, 'rgba(255,255,255,.95)'], [.6, 'rgba(190,220,250,.5)'], [1, 'rgba(140,190,240,0)']]),
        crisp: radial([[0, 'rgba(255,255,255,1)'], [.52, 'rgba(255,255,255,1)'], [.78, 'rgba(176,212,248,.8)'], [1, 'rgba(130,185,240,0)']]),
        bokeh: radial([[0, 'rgba(255,255,255,.85)'], [.45, 'rgba(226,240,255,.6)'], [.8, 'rgba(180,215,250,.28)'], [1, 'rgba(150,200,245,0)']]),
        hex: [hexSprite(0), hexSprite(1), hexSprite(2)]
      };
    }

    function newFlake(anywhere) {
      var u = Math.random(), layer = u < .5 ? 0 : u < .84 ? 1 : 2;
      var f = { layer: layer, x: Math.random() * W, y: anywhere ? Math.random() * H : -30, px: 0, py: 0, ph: Math.random() * 6.283, fq: rand(.5, 1.4), rot: 0, vr: 0, hex: -1, spr: 'soft' };
      if (layer === 0) { f.r = rand(1.1, 2.1); f.d = f.r * 3.4; f.vy = rand(16, 30); f.a = rand(.5, .85); f.amp = rand(4, 10); f.k = .35; }
      else if (layer === 1) { f.r = rand(1.7, 2.9); f.d = f.r * 2.7; f.vy = rand(32, 56); f.a = rand(.75, 1); f.amp = rand(8, 16); f.k = .65; f.spr = 'crisp'; }
      else {
        var kind = Math.random();
        f.vy = rand(58, 96); f.amp = rand(12, 24); f.k = 1;
        if (kind < .42) { f.hex = (Math.random() * 3) | 0; f.r = rand(8, 14); f.d = f.r * 2; f.a = rand(.8, 1); f.rot = rand(0, 6.283); f.vr = rand(-.7, .7); }
        else if (kind < .7) { f.spr = 'bokeh'; f.r = rand(7, 13); f.d = f.r * 2; f.a = rand(.25, .45); f.vy *= 1.1; }
        else { f.spr = 'crisp'; f.r = rand(3, 4.6); f.d = f.r * 2.7; f.a = 1; }
      }
      return f;
    }
    function targetCount() {
      var area = W * H;
      var n = W < 640 ? Math.min(60, area / 5200) : Math.min(180, area / 6800);
      n = Math.max(24, Math.round(n));
      return still ? Math.round(n * .55) : n;
    }
    function fit() {
      if (!cv) return;
      W = win.innerWidth; H = win.innerHeight;
      dpr = Math.min(win.devicePixelRatio || 1, W < 640 ? 2 : 1.75);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      var n = targetCount();
      while (flakes.length < n) flakes.push(newFlake(true));
      if (flakes.length > n) flakes.length = n;
      if (still) draw();
    }

    function drawOne(f, alpha) {
      if (f.hex > -1) {
        var c = Math.cos(f.rot) * dpr, s = Math.sin(f.rot) * dpr;
        ctx.setTransform(c, s, -s, c, f.x * dpr, f.y * dpr);
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites.hex[f.hex], -f.d / 2, -f.d / 2, f.d, f.d);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else {
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites[f.spr], f.x - f.d / 2, f.y - f.d / 2, f.d, f.d);
      }
    }
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var i;
      for (i = 0; i < flakes.length; i++) drawOne(flakes[i], still ? flakes[i].a * .8 : flakes[i].a);
      for (i = 0; i < extras.length; i++) {
        var e = extras[i], k = (e.life - e.age) / (e.life * .55);
        drawOne(e, e.a * (k > 1 ? 1 : k < 0 ? 0 : k));
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      raf = 0;
      if (!active) return;
      var dt = (now - last) / 1000; last = now;
      if (!(dt > 0)) dt = .016; if (dt > .05) dt = .05;
      t += dt;

      /* ветер: медленное дыхание плюс редкие порывы */
      gust.next -= dt;
      if (gust.next <= 0) {
        if (gust.target) { gust.target = 0; gust.next = rand(6, 13); }
        else { gust.target = (Math.random() < .5 ? -1 : 1) * rand(45, 120); gust.next = rand(1.4, 2.8); }
      }
      gust.v += (gust.target - gust.v) * Math.min(1, dt * 1.6);
      var wind = Math.sin(t * .21) * 9 + Math.sin(t * .07 + 1.3) * 6 + gust.v;
      var gAbs = Math.abs(gust.v) * .12;

      var sc = scrollAcc; scrollAcc = 0;
      if (sc > H) sc = H; else if (sc < -H) sc = -H;

      var damp = Math.exp(-dt * 2.4), MR = 120, MR2 = MR * MR;
      var i, f, dx, dy, d2, d, q, m;
      for (i = 0; i < flakes.length; i++) {
        f = flakes[i];
        if (mouse.on) {
          dx = f.x - mouse.x; dy = f.y - mouse.y; d2 = dx * dx + dy * dy;
          if (d2 < MR2 && d2 > .01) { d = Math.sqrt(d2); q = 1 - d / MR; q = q * q * 900 * f.k * dt; f.px += dx / d * q; f.py += dy / d * q * .7; }
        }
        f.x += (wind * f.k + Math.sin(f.ph + t * f.fq) * f.amp + f.px) * dt;
        f.y += (f.vy + gAbs * f.k + f.py) * dt - sc * (.1 + .16 * f.layer);
        f.px *= damp; f.py *= damp;
        f.rot += f.vr * dt;
        m = f.d;
        if (f.y > H + m) { f.y = -m; f.x = Math.random() * W; f.px = f.py = 0; }
        else if (f.y < -m - 40) { f.y = H + m; f.x = Math.random() * W; }
        if (f.x > W + m) f.x = -m; else if (f.x < -m) f.x = W + m;
      }
      for (i = extras.length - 1; i >= 0; i--) {
        f = extras[i];
        f.age += dt;
        if (f.age >= f.life) { extras.splice(i, 1); continue; }
        q = Math.exp(-dt * f.drag);
        f.vx *= q; f.vy = f.vy * q + f.g * dt;
        f.x += (f.vx + wind * .3) * dt; f.y += f.vy * dt - sc * .3;
        f.rot += f.vr * dt;
      }
      draw();
      raf = requestAnimationFrame(frame);
    }
    function play() { if (active && !still && !raf && !doc.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    function extra(x, y, vx, vy, o) {
      if (extras.length > 150) extras.shift();
      var hex = Math.random() < (o.hex || 0);
      extras.push({ x: x, y: y, vx: vx, vy: vy, g: o.g || 0, drag: o.drag || 1, age: 0, life: o.life * rand(.7, 1.25), a: o.a || 1,
        hex: hex ? (Math.random() * 3) | 0 : -1, spr: 'crisp', r: 0, d: hex ? rand(o.r * 3, o.r * 5.2) : rand(o.r * 1.8, o.r * 3.2), rot: rand(0, 6.283), vr: rand(-3, 3), layer: 2, k: 1 });
    }
    /* вспышка снежинок из точки (момент включения, клик по главной кнопке) */
    function burst(x, y, n, power, o) {
      if (!active || still) return;
      o = o || {};
      for (var i = 0; i < n; i++) {
        var ang = o.up ? rand(-Math.PI * .95, -Math.PI * .05) : rand(0, 6.283), sp = power * rand(.2, 1);
        extra(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, { g: o.g === undefined ? 160 : o.g, drag: o.drag || 1.9, life: o.life || 1.5, r: o.r || 2.2, hex: o.hex === undefined ? .45 : o.hex });
      }
      play();
    }

    function onMove(e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var x = e.clientX, y = e.clientY;
      if (mouse.seen) {
        var dx = x - mouse.lx, dy = y - mouse.ly;
        mouse.acc += Math.sqrt(dx * dx + dy * dy);
        if (mouse.acc > 30) {             /* след из крошечных снежинок за курсором */
          mouse.acc = 0;
          extra(x + rand(-5, 5), y + rand(-3, 6), rand(-14, 14) - dx * .4, rand(10, 34), { g: 40, drag: 1.2, life: .8, r: 1.15, hex: .3, a: .9 });
        }
      }
      mouse.seen = true; mouse.on = true; mouse.x = mouse.lx = x; mouse.y = mouse.ly = y;
    }
    function onLeave(e) { if (!e.relatedTarget) { mouse.on = false; mouse.seen = false; } }
    function onScroll() { var y = win.pageYOffset; scrollAcc += y - scrollLast; scrollLast = y; }
    function onVis() { if (doc.hidden) pause(); else play(); }
    function onClick(e) {            /* салют из снежинок по клику на главную кнопку */
      var b = e.target && e.target.closest && e.target.closest('.btn--primary');
      if (!b) return;
      var x = e.clientX, y = e.clientY;
      if (!x && !y) { var r = b.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      burst(x, y, 22, 330, { g: 420, drag: 1.4, life: 1.15, r: 2.1, hex: .6, up: true });
    }

    function start() {
      if (active) return;
      App.qsa('canvas.ny-snow').forEach(rm);
      cv = mk('canvas', 'ny-snow');
      ctx = cv.getContext('2d');
      if (!ctx) { cv = null; return; }
      doc.body.appendChild(cv);
      sprites = sprites || buildSprites();
      active = true; still = !!App.reducedMotion;
      flakes = []; extras = []; t = 0; gust.v = gust.target = 0; gust.next = rand(3, 7);
      mouse.on = mouse.seen = false; scrollLast = win.pageYOffset; scrollAcc = 0;
      fit();
      if (!still) {
        win.addEventListener('pointermove', onMove, { passive: true });
        doc.addEventListener('mouseout', onLeave);
        win.addEventListener('scroll', onScroll, { passive: true });
        doc.addEventListener('visibilitychange', onVis);
        doc.addEventListener('click', onClick, true);
        play();
      }
    }
    function stop() {
      if (!active) return;
      active = false; pause();
      win.removeEventListener('pointermove', onMove, { passive: true });
      doc.removeEventListener('mouseout', onLeave);
      win.removeEventListener('scroll', onScroll, { passive: true });
      doc.removeEventListener('visibilitychange', onVis);
      doc.removeEventListener('click', onClick, true);
      rm(cv); cv = ctx = null; flakes = []; extras = [];
    }
    return { start: start, stop: stop, fit: fit, burst: burst, isActive: function () { return active; } };
  })();

  /* =====================================================================
     3. Декорации
     ===================================================================== */
  var SVG_DRIFT = '<svg viewBox="0 0 1440 66" preserveAspectRatio="none" focusable="false">' +
    '<path class="ny-drift__back" fill="#C4DEF8" d="M0 66V30c90-20 190-22 300-6 130 19 210 22 330 2 120-20 230-24 350-4 110 18 190 18 280-2 70-15 130-16 180-8V66Z"/>' +
    '<path class="ny-drift__front" fill="#fff" d="M0 66V46c110-22 210-10 330 2 140 14 230-22 370-22 130 0 200 30 330 30 120 0 190-28 290-26 50 1 90 8 120 14V66Z"/></svg>';

  var SVG_HAT = '<svg viewBox="0 0 64 54" focusable="false">' +
    '<path fill="#D62B39" d="M9 39C10 21 22 6 39 6c13 0 22 9 22 22-4-6-10-8-15-6 4 5 6 11 6 17Z"/>' +
    '<path fill="#B71F2D" d="M39 6c13 0 22 9 22 22-4-6-10-8-15-6-1-6-3-11-7-16Z"/>' +
    '<rect x="4" y="35" width="53" height="14" rx="7" fill="#fff" stroke="#D3E3F6" stroke-width="1"/>' +
    '<circle cx="60" cy="30" r="6" fill="#fff" stroke="#D3E3F6" stroke-width="1"/></svg>';

  var SVG_SNOWMAN = '<svg viewBox="0 0 120 134" focusable="false">' +
    '<defs><radialGradient id="ny-sm-g" cx=".36" cy=".3" r=".85"><stop offset=".3" stop-color="#fff"/><stop offset="1" stop-color="#CFE2F7"/></radialGradient></defs>' +
    '<g class="ny-snowman__arm"><path d="M84 86l24-22M100 71l11-1M101 70l1-11" stroke="#7B4A2B" stroke-width="3.6" stroke-linecap="round" fill="none"/></g>' +
    '<path d="M36 88L14 76M22 80l-9 3" stroke="#7B4A2B" stroke-width="3.6" stroke-linecap="round" fill="none"/>' +
    '<circle cx="60" cy="102" r="34" fill="url(#ny-sm-g)" stroke="#B4CCE8" stroke-width="1.5"/>' +
    '<circle cx="60" cy="54" r="24" fill="url(#ny-sm-g)" stroke="#B4CCE8" stroke-width="1.5"/>' +
    '<path fill="#D62B39" d="M38 68c14 8 30 8 44 0l3 9c-16 10-34 10-50 0Z"/><path fill="#D62B39" d="M69 79l8 22-11 3-6-23Z"/>' +
    '<path d="M70 91l8 -2M72 98l8-2" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>' +
    '<rect x="42" y="14" width="36" height="19" rx="3" fill="#12295A"/><rect x="33" y="29" width="54" height="8" rx="4" fill="#12295A"/><rect x="42" y="23" width="36" height="6" fill="#D62B39"/>' +
    '<circle cx="51" cy="50" r="2.8" fill="#0C1F45"/><circle cx="69" cy="50" r="2.8" fill="#0C1F45"/>' +
    '<path fill="#FF8A3D" d="M60 55l21 5-21 4Z"/>' +
    '<path d="M50 63c3 4 7 5 10 5s7-1 10-5" stroke="#0C1F45" stroke-width="2" stroke-linecap="round" stroke-dasharray=".1 4.6" fill="none"/>' +
    '<circle cx="58" cy="98" r="3" fill="#0C1F45"/><circle cx="58" cy="112" r="3" fill="#0C1F45"/></svg>';

  function treeSvg() {
    var lights = [[120, 62, '#FF4D5E'], [104, 84, '#FFCF4D'], [137, 88, '#6FD6FF'], [92, 122, '#6FD6FF'], [121, 118, '#FFF1CC'], [150, 128, '#FF4D5E'],
      [78, 170, '#FFCF4D'], [104, 160, '#FF4D5E'], [134, 166, '#FFF1CC'], [162, 176, '#FFCF4D'], [118, 190, '#6FD6FF']];
    var s = '<svg viewBox="0 0 240 252" focusable="false">' +
      '<ellipse cx="120" cy="236" rx="112" ry="13" fill="#D2E4F8"/>' +
      '<rect x="110" y="198" width="20" height="36" rx="4" fill="#7B4A2B"/>' +
      '<g stroke-linejoin="round" stroke-width="10">' +
      '<path d="M120 100l72 104q-72 18-144 0Z" fill="#0B6A4E" stroke="#0B6A4E"/>' +
      '<path d="M120 62l54 86q-54 16-108 0Z" fill="#0E8160" stroke="#0E8160"/>' +
      '<path d="M120 30l36 66q-36 12-72 0Z" fill="#12986F" stroke="#12986F"/></g>' +
      '<g fill="none" stroke="#fff" stroke-linecap="round" stroke-width="8">' +
      '<path d="M50 206q70 17 140 0" stroke-dasharray="34 26 52 22 30 400"/>' +
      '<path d="M68 150q52 15 104 0" stroke-dasharray="26 22 38 400"/>' +
      '<path d="M88 98q32 10 64 0" stroke-dasharray="22 18 400"/></g>' +
      '<g fill="none" stroke="#FFCF4D" stroke-width="1.6" stroke-linecap="round" opacity=".8">' +
      '<path d="M98 76q22 16 44 12"/><path d="M82 126q36 6 72-2"/><path d="M66 178q54 2 102-6"/></g>' +
      '<defs><radialGradient id="ny-star-g"><stop offset="0" stop-color="#FFE9A6" stop-opacity=".95"/><stop offset="1" stop-color="#FFCF4D" stop-opacity="0"/></radialGradient></defs><circle class="ny-tree__glow" cx="120" cy="20" r="30" fill="url(#ny-star-g)"/>' +
      '<path class="ny-tree__star" fill="#FFCF4D" stroke="#F0B429" stroke-width="1" stroke-linejoin="round" d="M120 2l5.6 11.4 12.6 1.8-9.1 8.9 2.1 12.5L120 30.7l-11.2 5.9 2.1-12.5-9.1-8.9 12.6-1.8Z"/>';
    lights.forEach(function (l, i) {
      s += '<circle class="ny-tree__l" cx="' + l[0] + '" cy="' + l[1] + '" r="5" fill="' + l[2] + '" stroke="rgba(255,255,255,.55)" stroke-width="1.2" style="--d:' + (-(i * .37) % 2.4).toFixed(2) + 's"/>';
    });
    /* подарки */
    s += '<g><rect x="156" y="196" width="56" height="40" rx="5" fill="#D62B39"/><rect x="152" y="188" width="64" height="14" rx="4" fill="#E9505C"/>' +
      '<rect x="180" y="188" width="9" height="48" fill="#fff"/>' +
      '<path d="M184 188c-10-14-22-10-18-2 3 5 12 4 18 2Zm1 0c10-14 22-10 18-2-3 5-12 4-18 2Z" fill="#fff" stroke="#D3E3F6" stroke-width="1"/></g>' +
      '<g><rect x="26" y="208" width="42" height="28" rx="4" fill="#6FD6FF"/><rect x="23" y="202" width="48" height="11" rx="3.5" fill="#9BE2FF"/>' +
      '<rect x="43" y="202" width="8" height="34" fill="#D62B39"/><path d="M47 202c-8-10-17-7-14-1 2 4 9 3 14 1Zm0 0c8-10 17-7 14-1-2 4-9 3-14 1Z" fill="#D62B39"/></g>' +
      '<g><rect x="74" y="216" width="26" height="20" rx="3.5" fill="#FFCF4D"/><rect x="85" y="216" width="5" height="20" fill="#fff"/><rect x="72" y="212" width="30" height="8" rx="3" fill="#FFDD7A"/><rect x="85" y="212" width="5" height="8" fill="#fff"/></g>';
    return s + '</svg>';
  }

  /* --- гирлянда под шапкой --- */
  function buildGarland(g, w) {
    var seg = w < 520 ? 124 : w < 1000 ? 150 : 172;
    var n = Math.max(2, Math.round(w / seg)), sw = w / n, sag = w < 520 ? 15 : 20, y0 = 3;
    var d = 'M0 ' + y0, html = '', idx = 0, i, j;
    for (i = 0; i < n; i++) d += 'Q' + ((i + .5) * sw).toFixed(1) + ' ' + (y0 + sag * 2) + ' ' + ((i + 1) * sw).toFixed(1) + ' ' + y0;
    for (i = 0; i < n; i++) {
      var k = Math.max(2, Math.round(sw / 44));
      for (j = 0; j < k; j++) {
        var tt = (j + .5) / k, x = (i + tt) * sw, y = y0 + 4 * sag * tt * (1 - tt);
        html += '<i class="ny-bulb" data-c="' + (idx % BULB_COLORS.length) + '" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;--i:' + idx + ';--c:' + BULB_COLORS[idx % BULB_COLORS.length] + '"><b></b></i>';
        idx++;
      }
    }
    g.innerHTML = '<svg class="ny-garland__wire" focusable="false"><path d="' + d + '"/><path d="' + d + '" transform="translate(0 -.8)"/></svg>' + html;
    g.__w = w;
  }
  function ringBulb(b) {
    if (!b || b.classList.contains('is-ring')) return;
    var c = (Number(b.getAttribute('data-c')) + 1 + ((Math.random() * (BULB_COLORS.length - 1)) | 0)) % BULB_COLORS.length;
    b.setAttribute('data-c', c);
    b.style.setProperty('--c', BULB_COLORS[c]);
    if (App.reducedMotion) return;
    b.classList.add('is-ring');
    setTimeout(function () { b.classList.remove('is-ring'); }, 1050);
  }
  function onGarlandOver(e) { if (e.pointerType === 'mouse') ringBulb(e.target.closest && e.target.closest('.ny-bulb')); }
  function onGarlandClick(e) { ringBulb(e.target.closest && e.target.closest('.ny-bulb')); }
  function mountGarland() {
    var header = App.qs('#site-header');
    if (!header || header.offsetHeight < 8) return;
    var g = ownChild(header, 'ny-garland');
    var w = header.clientWidth;
    if (!g) {
      if (getComputedStyle(header).position === 'static') header.classList.add('ny-rel');
      g = mk('div', 'ny-garland');
      g.addEventListener('pointerover', onGarlandOver);
      g.addEventListener('click', onGarlandClick);
      header.appendChild(g);
    }
    if (g.__w !== w) buildGarland(g, w);
  }

  /* --- колпаки на фирменном знаке --- */
  function mountHats() {
    /* в подвале знак пока без метки data-logo-mark: берём его по классу, если это фирменная капля, а не загруженная картинка */
    App.qsa('[data-logo-mark],#site-footer .footer__logo').forEach(function (m) {
      if (ownChild(m, 'ny-hat') || m.querySelector('img') || !m.querySelector('svg')) return;
      m.appendChild(mk('span', 'ny-hat', SVG_HAT));
    });
  }

  /* --- северное сияние, сугробы и снеговик --- */
  function mountScenery() {
    var hero = App.qs('#hero');
    var background = hero && App.qs('.hero__bg', hero);
    if (background && !ownChild(background, 'ny-aurora')) background.insertBefore(mk('div', 'ny-aurora'), background.firstChild);
    if (hero && hero.firstElementChild && !ownChild(hero, 'ny-drift')) hero.appendChild(mk('div', 'ny-drift ny-drift--hero', SVG_DRIFT));
    /* Снеговик стоит за волной подвала. */
    var footer = App.qs('#site-footer');
    if (footer && footer.firstElementChild && footer.offsetHeight > 40 && !ownChild(footer, 'ny-snowman')) {
      var sm = mk(App.reducedMotion ? 'div' : 'button', 'ny-snowman', SVG_SNOWMAN);
      if (!App.reducedMotion) {
        sm.type = 'button';
        sm.removeAttribute('aria-hidden');
        sm.setAttribute('aria-label', 'Запустить снежный салют');
        sm.firstElementChild.setAttribute('aria-hidden', 'true');
        sm.addEventListener('click', function () {
          var r = sm.getBoundingClientRect();
          Snow.burst(r.left + r.width / 2, r.top + r.height * .3, 26, 300, { g: 380, drag: 1.5, life: 1.2, up: true });
          sm.classList.remove('is-hop'); void sm.offsetWidth; sm.classList.add('is-hop');
        });
      }
      footer.insertBefore(sm, footer.firstChild);
    }
  }

  /* --- снежные шапки на главных кнопках и карточках --- */
  function freePseudo(el, which) {
    var c = getComputedStyle(el, which).content;
    return !c || c === 'none' || c === 'normal';
  }
  function clips(cs) {
    return cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || (cs.clipPath && cs.clipPath !== 'none') || /paint|strict|content/.test(cs.contain || '');
  }
  function clippedAbove(el) {
    var top = el.getBoundingClientRect().top, p = el.parentElement, i = 0;
    while (p && p !== doc.body && i++ < 6) {
      if (clips(getComputedStyle(p)) && top - p.getBoundingClientRect().top < 14) return true;
      p = p.parentElement;
    }
    return false;
  }
  function mountCaps() {
    App.qsa('.btn--primary,.card').forEach(function (el) {
      if (rejected.has(el) || el.classList.contains('ny-cap') || el.classList.contains('ny-capa')) return;
      var w = el.offsetWidth;
      if (!w) return;                                   // скрыт: проверим позже
      var isBtn = el.classList.contains('btn--primary');
      if (isBtn ? (w < 132 || el.classList.contains('btn--sm') || el.classList.contains('btn--icon')) : (w < 220 || el.closest('[data-ny-el]'))) { rejected.add(el); return; }
      var cs = getComputedStyle(el), inner = clips(cs);
      if ((inner && !isBtn) || (!inner && clippedAbove(el))) { rejected.add(el); return; }
      var cls = freePseudo(el, '::before') ? 'ny-cap' : freePseudo(el, '::after') ? 'ny-capa' : '';
      if (!cls) { rejected.add(el); return; }
      if (cs.position === 'static') el.classList.add('ny-rel');
      el.classList.add(cls);
      if (inner) el.classList.add('ny-cap--in');
      if (!isBtn) {
        var i = el.parentNode ? Array.prototype.indexOf.call(el.parentNode.children, el) : 0;
        el.classList.add('ny-cap--card', 'ny-cap--v' + (i % 3));
      }
    });
  }
  function unmountCaps() {
    App.qsa('.ny-cap,.ny-capa,.ny-rel').forEach(function (el) {
      el.classList.remove('ny-cap', 'ny-capa', 'ny-rel', 'ny-cap--in', 'ny-cap--card', 'ny-cap--v0', 'ny-cap--v1', 'ny-cap--v2');
    });
    rejected = new WeakSet();
  }

  /* =====================================================================
     4. Праздничный баннер с обратным отсчётом
     ===================================================================== */
  var UNITS = [
    { key: 'd', forms: ['день', 'дня', 'дней'] },
    { key: 'h', forms: ['час', 'часа', 'часов'] },
    { key: 'm', forms: ['минута', 'минуты', 'минут'] },
    { key: 's', forms: ['секунда', 'секунды', 'секунд'] }
  ];
  function nyTarget(now) {                     // null с 1 по 14 января: уже праздник
    if (now.getMonth() === 0 && now.getDate() <= 14) return null;
    return new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function flipHTML() {
    return '<div class="ny-flip"><div class="ny-flip__h ny-flip__h--t"><span> </span></div><div class="ny-flip__h ny-flip__h--b"><span> </span></div>' +
      '<div class="ny-flip__h ny-flip__h--t ny-flip__h--ft"><span> </span></div><div class="ny-flip__h ny-flip__h--b ny-flip__h--fb"><span> </span></div></div>';
  }
  function setFlip(unit, str, animate) {
    var f = unit.__flip, old = unit.__val;
    if (old === str) return;
    unit.__val = str;
    var sp = f.__sp;                           // [верх, низ, створка верх, створка низ]
    clearTimeout(f.__t);
    if (!animate || old === undefined) {
      f.classList.remove('is-flip');
      sp[0].firstChild.nodeValue = str; sp[1].firstChild.nodeValue = str;
      return;
    }
    sp[2].firstChild.nodeValue = old; sp[1].firstChild.nodeValue = old;
    sp[0].firstChild.nodeValue = str; sp[3].firstChild.nodeValue = str;
    f.classList.remove('is-flip'); void f.offsetWidth; f.classList.add('is-flip');
    f.__t = setTimeout(function () { sp[1].firstChild.nodeValue = str; f.classList.remove('is-flip'); }, 600);
  }
  function tickPromo(promo, first) {
    var now = new Date(), target = promo.__target;
    var diff = target - now;
    if (diff <= 0) { promoSig = ''; mountPromo(); return; }       // наступил Новый год: перерисовать
    var s = Math.floor(diff / 1000);
    var vals = { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
    var anim = !first && motionOk();
    promo.__units.forEach(function (u, i) {
      var v = vals[UNITS[i].key];
      setFlip(u, i === 0 ? String(v) : pad(v), anim);
      var lbl = App.plural(v, UNITS[i].forms[0], UNITS[i].forms[1], UNITS[i].forms[2]);
      if (u.__lbl.firstChild.nodeValue !== lbl) u.__lbl.firstChild.nodeValue = lbl;
    });
    var minuteKey = vals.d + ':' + vals.h + ':' + vals.m;
    if (promo.__minute !== minuteKey) {
      promo.__minute = minuteKey;
      promo.__sr.firstChild.nodeValue = 'До Нового года: ' + vals.d + ' ' + App.plural(vals.d, 'день', 'дня', 'дней') + ', ' +
        vals.h + ' ' + App.plural(vals.h, 'час', 'часа', 'часов') + ', ' + vals.m + ' ' + App.plural(vals.m, 'минута', 'минуты', 'минут') + '.';
    }
  }
  function schedulePromo() {
    clearTimeout(promoTimer); promoTimer = 0;
    var promo = App.qs('.ny-promo');
    if (!promo || !promo.__target || doc.hidden) return;
    promoTimer = setTimeout(function () {
      promoTimer = 0;
      var p = App.qs('.ny-promo');
      if (!p || !p.__target) return;
      tickPromo(p, false);
      schedulePromo();
    }, 1000 - (Date.now() % 1000) + 15);
  }
  function unmountPromo() {
    clearTimeout(promoTimer); promoTimer = 0; promoSig = '';
    App.qsa('.ny-promo').forEach(rm);
  }
  function mountPromo() {
    var c = cfg(), hero = App.qs('#hero');
    var title = c.promoTitle || '', text = c.promoText || '', btn = c.promoButton || '';
    if (!c.promoEnabled || !hero || !hero.parentNode || !(title || text || btn)) { unmountPromo(); return; }
    var target = nyTarget(new Date());
    var sig = JSON.stringify([title, text, btn, target ? target.getFullYear() : 0]);
    var promo = App.qs('.ny-promo');
    if (promo && sig === promoSig) {
      if (hero.nextElementSibling !== promo) hero.parentNode.insertBefore(promo, hero.nextSibling);
      return;
    }
    unmountPromo();
    promoSig = sig;
    promo = doc.createElement('aside');
    promo.className = 'ny-promo';
    promo.setAttribute('data-ny-el', '');
    promo.setAttribute('aria-label', 'Новогоднее предложение');
    var count;
    if (target) {
      count = '<div class="ny-count" role="timer"><p class="ny-count__cap">До Нового года осталось</p><div class="ny-count__row" aria-hidden="true">' +
        UNITS.map(function () { return '<div class="ny-count__unit">' + flipHTML() + '<span class="ny-count__lbl"> </span></div>'; }).join('') +
        '</div><span class="visually-hidden" data-ny-sr> </span></div>';
    } else {
      count = '<p class="ny-promo__happy">С Новым годом!</p>';
    }
    promo.innerHTML = '<div class="container ny-promo__inner">' +
      '<div class="ny-promo__art" aria-hidden="true">' + treeSvg() + '</div>' +
      '<div class="ny-promo__body">' + (title ? '<h2 class="ny-promo__title">' + App.esc(title) + '</h2>' : '') + (text ? '<p class="ny-promo__text">' + App.nl2br(text) + '</p>' : '') + '</div>' +
      '<div class="ny-promo__side">' + count +
      (btn ? '<button class="btn btn--primary btn--lg ny-promo__btn" type="button" data-book data-book-source="newyear" data-magnetic data-ripple>' + App.icon('gift') + '<span>' + App.esc(btn) + '</span></button>' : '') +
      '</div></div>';
    hero.parentNode.insertBefore(promo, hero.nextSibling);
    if (target) {
      promo.__target = target;
      promo.__units = App.qsa('.ny-count__unit', promo);
      promo.__units.forEach(function (u) {
        u.__flip = u.querySelector('.ny-flip');
        u.__flip.__sp = App.qsa('.ny-flip__h span', u.__flip);
        u.__lbl = u.querySelector('.ny-count__lbl');
      });
      promo.__sr = promo.querySelector('[data-ny-sr]');
      tickPromo(promo, true);
      schedulePromo();
    }
  }

  /* =====================================================================
     5. Включение, выключение, согласование страницы с состоянием
     ===================================================================== */
  function decorate() {
    mountGarland();
    mountHats();
    mountScenery();
    mountPromo();
    mountCaps();
  }
  function scheduleDecor() {
    if (decorTimer) return;
    decorTimer = setTimeout(function () { decorTimer = 0; if (state.on) decorate(); }, 180);
  }
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (!state.on) return; Snow.fit(); mountGarland(); }, 160);
  }
  function onVisPromo() { if (!doc.hidden && state.on) { var p = App.qs('.ny-promo'); if (p && p.__target) { tickPromo(p, true); schedulePromo(); } } }

  function enable() {
    state.on = true;
    themeMeta = App.qs('meta[name="theme-color"]');
    if (themeMeta) { themeColorOrig = themeMeta.getAttribute('content'); themeMeta.setAttribute('content', '#0B1B3A'); }
    Snow.start();
    win.addEventListener('resize', onResize);
    doc.addEventListener('visibilitychange', onVisPromo);
    if (win.MutationObserver) {
      mo = new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var tg = list[i].target;
          if (tg.nodeType === 1 && tg.closest('[data-ny-el]')) continue;
          scheduleDecor(); return;
        }
      });
      mo.observe(doc.body, { childList: true, subtree: true });
    }
  }
  function disable() {
    state.on = false;
    if (mo) { mo.disconnect(); mo = null; }
    clearTimeout(decorTimer); decorTimer = 0;
    clearTimeout(resizeTimer); resizeTimer = 0;
    win.removeEventListener('resize', onResize);
    doc.removeEventListener('visibilitychange', onVisPromo);
    Snow.stop();
    unmountPromo();
    unmountCaps();
    App.qsa('[data-ny-el]').forEach(rm);
    if (themeMeta && themeColorOrig !== null) themeMeta.setAttribute('content', themeColorOrig);
    themeMeta = null; themeColorOrig = null;
  }
  /* привести страницу в соответствие с App.ny.isOn(); можно вызывать сколько угодно раз */
  function sync() {
    mountToggles();
    paintToggles();
    var on = App.ny.isOn();
    if (on && !state.on) enable();
    else if (!on && state.on) disable();
    if (state.on) decorate();
  }

  /* --- переходы --- */
  function clearTransitionStyles() {
    root.classList.remove('ny-hold', 'ny-keep', 'ny-vt-on', 'ny-vt-off');
    root.style.removeProperty('--ny-vt-origin');
    root.style.removeProperty('--ny-vt-radius');
  }
  function clearTransition() {
    clearTimeout(safetyTimer); safetyTimer = 0;
    clearTransitionStyles();
    if (activeVT) { var vt = activeVT; activeVT = null; try { vt.skipTransition(); } catch (e) {} }
    App.qsa('.ny-wave,.ny-thaw').forEach(rm);
  }
  function finishTransition(token) {
    if (token !== tok) return;
    clearTimeout(safetyTimer); safetyTimer = 0;
    clearTransitionStyles();
    activeVT = null;
    App.qsa('.ny-wave,.ny-thaw').forEach(rm);
    sync();
  }
  function playWave(token) {
    var o = waveOrigin(), W = win.innerWidth, H = win.innerHeight;
    var R = Math.sqrt(Math.pow(Math.max(o.x, W - o.x), 2) + Math.pow(Math.max(o.y, H - o.y), 2)) + 24;
    var D = 950, EASE = 'cubic-bezier(.33,.06,.3,1)';
    var wave = mk('div', 'ny-wave', '<i class="ny-wave__flash"></i><i class="ny-wave__ring"></i><i class="ny-wave__frost"></i>');
    wave.style.setProperty('--ny-x', o.x.toFixed(1) + 'px');
    wave.style.setProperty('--ny-y', o.y.toFixed(1) + 'px');
    wave.style.setProperty('--ny-r', R.toFixed(1) + 'px');
    function apply() {
      root.classList.remove('ny-hold');
      sync();
      doc.body.appendChild(wave);
      Snow.burst(o.x, o.y, W < 640 ? 30 : 52, W < 640 ? 460 : 720, { g: 90, drag: 1.7, life: 1.9, r: 2.3 });
    }
    function ring() {
      if (!wave.parentNode || !wave.animate) { rm(wave); return; }
      var kf = [{ transform: 'scale(0)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 1, offset: .8 }, { transform: 'scale(2)', opacity: 0 }];
      var opt = { duration: D, easing: EASE, fill: 'forwards' };
      wave.children[1].animate(kf, opt);
      wave.children[2].animate(kf, opt);
      wave.children[0].animate([{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 0 }], { duration: D * .75, easing: 'ease-out', fill: 'forwards' });
      setTimeout(function () { rm(wave); }, D + 60);
    }
    var vt = null;
    if (doc.startViewTransition) {
      root.style.setProperty('--ny-vt-origin', o.x + 'px ' + o.y + 'px');
      root.style.setProperty('--ny-vt-radius', R + 'px');
      root.classList.add('ny-hold', 'ny-vt-on');
      try { vt = doc.startViewTransition(function () { if (token === tok) apply(); }); } catch (e) { vt = null; }
    }
    if (!vt) {
      clearTransitionStyles();
      apply(); ring();
      return;
    }
    activeVT = vt;
    safetyTimer = setTimeout(function () { finishTransition(token); }, 5000);
    vt.ready.then(ring, ring);
    vt.finished.then(function () { finishTransition(token); }, function () { finishTransition(token); });
  }
  function playThaw(token) {
    var vt = null;
    safetyTimer = setTimeout(function () { finishTransition(token); }, 5000);
    if (doc.startViewTransition) {
      root.classList.add('ny-keep', 'ny-vt-off');
      try { vt = doc.startViewTransition(function () { if (token !== tok) return; root.classList.remove('ny-keep'); sync(); }); } catch (e) { vt = null; }
    }
    if (!vt) {
      root.classList.remove('ny-keep', 'ny-vt-off');
      sync();
      var th = mk('div', 'ny-thaw');
      doc.body.appendChild(th);
      setTimeout(function () { rm(th); }, 560);
      return;
    }
    activeVT = vt;
    vt.ready.catch(function () {});
    vt.finished.then(function () { finishTransition(token); }, function () { finishTransition(token); });
  }
  function onChange() {
    var token = ++tok;
    clearTransition();
    paintToggles();
    var on = App.ny.isOn();
    if (on === state.on || !motionOk()) { sync(); return; }
    if (on) playWave(token); else playThaw(token);
  }

  /* =====================================================================
     6. Запуск
     ===================================================================== */
  App.ready(function () {
    sync();
    App.on('ny:change', onChange);
    /* пока идёт смена режима (страница «придержана» для снимка), только обновляем кнопки */
    function resync() {
      if (root.classList.contains('ny-hold') || root.classList.contains('ny-keep')) { mountToggles(); paintToggles(); } else sync();
    }
    App.on('section:rendered', resync);
    App.on('content:rendered', function () { promoSig = ''; resync(); });
  });
})();
