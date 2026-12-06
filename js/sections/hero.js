/* =====================================================================
   ПРО100 ЧИСТО: первый экран (секция hero).
   Слева текст и кнопки, справа «сцена чистки»: диван под слоем грязи
   (canvas), которую посетитель стирает насадкой моющего пылесоса.
   Фон: поднимающиеся мыльные пузыри. Всё снимается в destroy().
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App || !App.registerSection) return;

  var VW = 600, VH = 520;            // «проектные» координаты иллюстрации и грязи
  var GW = 40, GH = 35, GS = 4;      // сетка для подсчёта прогресса (и её детализация при замере)
  var MW = 300, MH = 260;            // маска стёртого (нужна, чтобы пережить изменение размера)
  var DONE_AT = 0.85;                // доля отмытого, после которой сцена «чистая»
  var PAD = 48;                      // поля canvas с брызгами вокруг сцены
  var TAU = Math.PI * 2;

  var inst = null;                   // текущий экземпляр (один на страницу)
  var demoPlayed = false;            // автопроход показываем один раз за загрузку страницы
  var renders = 0;

  /* ---------- мелкие помощники ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function rng(seed) {               // mulberry32: повторяемая «случайность» для рисунка грязи
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function parseRGB(str) {
    var m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(str || '');
    return m ? [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])] : null;
  }

  /* ---------- геометрия дивана (общая для SVG и для обрезки грязи) ---------- */
  var SOFA = {
    back: [92, 168, 416, 180, 40],
    backs: [[104, 178, 132, 124, 26], [234, 178, 132, 124, 26], [364, 178, 132, 124, 26]],
    arms: [[56, 230, 78, 154, 32], [466, 230, 78, 154, 32]],
    base: [114, 330, 372, 54, 16],
    seats: [[130, 282, 171, 66, 22], [299, 282, 171, 66, 22]]
  };

  function R(a, extra) {
    return '<rect x="' + a[0] + '" y="' + a[1] + '" width="' + a[2] + '" height="' + a[3] + '" rx="' + a[4] + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function cushion(a, grad) {
    return R(a, 'fill="url(#' + (grad || 'hero-g-fab') + ')"') + R(a, 'fill="url(#hero-g-shade)"') +
      '<path d="M' + (a[0] + a[4]) + ' ' + (a[1] + 3.5) + 'h' + (a[2] - a[4] * 2) + '" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".95"/>';
  }

  /* иллюстрация: светлая комната и мягкий диван */
  function sofaSVG() {
    var s = '<svg class="hero__art" viewBox="0 0 ' + VW + ' ' + VH + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs>' +
      '<linearGradient id="hero-g-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7FDFC"/><stop offset="1" stop-color="#D6F1EC"/></linearGradient>' +
      '<linearGradient id="hero-g-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ADDDD6"/><stop offset="1" stop-color="#8CCAC2"/></linearGradient>' +
      '<linearGradient id="hero-g-fab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFEFB"/><stop offset="1" stop-color="#F4EFE5"/></linearGradient>' +
      '<linearGradient id="hero-g-fab-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1EBE0"/><stop offset="1" stop-color="#DDD5C6"/></linearGradient>' +
      '<linearGradient id="hero-g-shade" x1="0" y1="0" x2="0" y2="1"><stop offset=".4" stop-color="#6B5D44" stop-opacity="0"/><stop offset="1" stop-color="#6B5D44" stop-opacity=".2"/></linearGradient>' +
      '<linearGradient id="hero-g-side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6B5D44" stop-opacity=".16"/><stop offset=".5" stop-color="#6B5D44" stop-opacity="0"/><stop offset="1" stop-color="#6B5D44" stop-opacity=".14"/></linearGradient>' +
      '<linearGradient id="hero-g-sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B9E9FA"/><stop offset="1" stop-color="#F0FCFF"/></linearGradient>' +
      '<linearGradient id="hero-g-beam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="hero-g-lamp"><stop offset="0" stop-color="#FFD23F" stop-opacity=".5"/><stop offset="1" stop-color="#FFD23F" stop-opacity="0"/></radialGradient>' +
      '<filter id="hero-f-soft" x="-20%" y="-150%" width="140%" height="400%"><feGaussianBlur stdDeviation="7"/></filter>' +
      '<filter id="hero-f-ao" x="-10%" y="-300%" width="120%" height="700%"><feGaussianBlur stdDeviation="3"/></filter>' +
      '</defs>';

    /* стена, окно, свет */
    s += '<rect width="600" height="384" fill="url(#hero-g-wall)"/>' +
      '<rect x="46" y="38" width="170" height="204" rx="20" fill="#fff"/>' +
      '<rect x="56" y="48" width="150" height="184" rx="11" fill="url(#hero-g-sky)"/>' +
      '<circle cx="92" cy="94" r="15" fill="#fff" opacity=".9"/><circle cx="110" cy="100" r="11" fill="#fff" opacity=".9"/><circle cx="76" cy="101" r="9" fill="#fff" opacity=".9"/>' +
      '<circle cx="168" cy="74" r="9" fill="#fff" opacity=".8"/><circle cx="180" cy="78" r="7" fill="#fff" opacity=".8"/>' +
      '<path d="M131 48v184M56 138h150" stroke="#fff" stroke-width="7"/>' +
      '<rect x="36" y="236" width="190" height="11" rx="5.5" fill="#fff"/>' +
      '<path d="M216 44L600 300V384H330L216 232Z" fill="url(#hero-g-beam)" opacity=".5"/>';

    /* картина с пузырями и подвесная лампа */
    s += '<rect x="282" y="62" width="76" height="92" rx="10" fill="#fff"/>' +
      '<rect x="289" y="69" width="62" height="78" rx="6" class="hero-a-aqua" opacity=".2"/>' +
      '<circle cx="311" cy="118" r="15" fill="none" class="hero-s-aqua" stroke-width="3"/><circle cx="333" cy="93" r="9" fill="none" class="hero-s-aqua" stroke-width="3"/><circle cx="305" cy="87" r="4.5" class="hero-a-sun"/>' +
      '<circle cx="456" cy="126" r="78" fill="url(#hero-g-lamp)"/>' +
      '<path d="M456 0v64" class="hero-s-ink" stroke-width="2.5"/>' +
      '<path d="M416 108Q416 62 456 62Q496 62 496 108Z" class="hero-a-sun"/>' +
      '<ellipse cx="456" cy="108" rx="40" ry="7.5" class="hero-a-sun-d"/>' +
      '<circle cx="456" cy="111" r="8" fill="#fff"/>';

    /* плинтус, пол, ковёр */
    s += '<rect y="384" width="600" height="136" fill="url(#hero-g-floor)"/>' +
      '<rect y="376" width="600" height="9" fill="#fff"/>' +
      '<path d="M0 432h600M0 484h600" stroke="#fff" stroke-width="1.5" opacity=".28"/>' +
      '<ellipse cx="300" cy="452" rx="270" ry="50" fill="#F6FBFA"/>' +
      '<ellipse cx="300" cy="452" rx="248" ry="41" fill="none" class="hero-s-aqua" stroke-width="3" stroke-dasharray="1 10" stroke-linecap="round"/>';

    /* растение справа */
    s += '<path d="M566 356C544 322 540 284 554 250C574 282 578 322 566 356Z" class="hero-a-aqua-d"/>' +
      '<path d="M567 356C562 306 574 262 594 236C602 272 592 320 567 356Z" class="hero-a-aqua"/>' +
      '<path d="M568 358C580 326 600 306 622 302C616 332 596 352 568 358Z" class="hero-a-deep"/>' +
      '<path d="M565 358C550 338 528 330 508 332C516 350 540 362 565 358Z" class="hero-a-deep"/>' +
      '<path d="M540 354h54l-7 54h-40z" class="hero-a-coral"/><rect x="536" y="350" width="62" height="10" rx="5" class="hero-a-coral"/>' +
      '<path d="M540 360h54l-1 8h-52z" fill="#000" opacity=".12"/>';

    /* диван */
    s += '<ellipse cx="300" cy="398" rx="250" ry="15" class="hero-a-ink" opacity=".3" filter="url(#hero-f-soft)"/>' +
      '<path d="M98 380h20l-4 24h-12zM482 380h20l-4 24h-12z" class="hero-a-ink"/>' +
      R(SOFA.back, 'fill="url(#hero-g-fab-d)"') +
      cushion(SOFA.backs[0]) + cushion(SOFA.backs[1]) + cushion(SOFA.backs[2]) +
      '<path d="M235 192v100M365 192v100" stroke="#6B5D44" stroke-opacity=".22" stroke-width="2.5" stroke-linecap="round"/>' +
      R(SOFA.base, 'fill="url(#hero-g-fab-d)"') +
      '<path d="M134 290h332" stroke="#5E5340" stroke-opacity=".5" stroke-width="9" stroke-linecap="round" filter="url(#hero-f-ao)"/>' +
      cushion(SOFA.seats[0]) + cushion(SOFA.seats[1]) +
      '<path d="M300 292v50" stroke="#6B5D44" stroke-opacity=".25" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M140 354h320" stroke="#5E5340" stroke-opacity=".3" stroke-width="7" stroke-linecap="round" filter="url(#hero-f-ao)"/>';

    /* подушки */
    s += '<g transform="rotate(-11 176 262)"><rect x="138" y="226" width="78" height="72" rx="19" class="hero-a-sun"/><rect x="138" y="226" width="78" height="72" rx="19" fill="url(#hero-g-shade)"/>' +
      '<path d="M154 240q22 9 46 0M154 284q22-9 46 0" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".6"/></g>' +
      '<g transform="rotate(10 428 264)"><rect x="390" y="230" width="76" height="68" rx="19" class="hero-a-aqua"/><rect x="390" y="230" width="76" height="68" rx="19" fill="url(#hero-g-shade)"/>' +
      '<circle cx="428" cy="264" r="13" fill="none" stroke="#fff" stroke-width="2.5" opacity=".65"/><circle cx="428" cy="264" r="3.5" fill="#fff" opacity=".8"/></g>';

    /* подлокотники */
    SOFA.arms.forEach(function (a) {
      s += R(a, 'fill="url(#hero-g-fab)"') + R(a, 'fill="url(#hero-g-shade)"') + R(a, 'fill="url(#hero-g-side)"') +
        R([a[0] + 9, a[1] + 12, a[2] - 18, a[3] - 34, 25], 'fill="#fff" opacity=".42"') +
        '<path d="M' + (a[0] + 24) + ' ' + (a[1] + 4) + 'h' + (a[2] - 48) + '" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>';
    });
    return s + '</svg>';
  }

  /* насадка моющего пылесоса (точка касания: середина верхней кромки, 60;11) */
  function nozzleSVG() {
    return '<svg viewBox="0 0 120 200" aria-hidden="true" focusable="false"><defs>' +
      '<linearGradient id="hero-nz-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".96"/><stop offset="1" stop-color="#C4F3EE" stop-opacity=".86"/></linearGradient>' +
      '<linearGradient id="hero-nz-tube" gradientUnits="userSpaceOnUse" x1="60" y1="90" x2="110" y2="198"><stop offset="0" stop-color="#0E5560"/><stop offset=".62" stop-color="#0A3F48"/><stop offset="1" stop-color="#0A3F48" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="hero-nz-hl" gradientUnits="userSpaceOnUse" x1="56" y1="96" x2="100" y2="190"><stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '</defs>' +
      '<path d="M60 88C60 128 76 152 110 198" fill="none" stroke="url(#hero-nz-tube)" stroke-width="23" stroke-linecap="round"/>' +
      '<path d="M53 96C53 130 68 154 96 190" fill="none" stroke="url(#hero-nz-hl)" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M11 14h98v13q0 8-7 14L79 71q-4 6-11 6H52q-7 0-11-6L18 41q-7-6-7-14z" fill="url(#hero-nz-glass)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path class="hero__nozzle-flow hero-s-aqua" d="M30 30L52 66M60 30v38M90 30L68 66" fill="none" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M22 34q10 14 24 30" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>' +
      '<rect x="42" y="72" width="36" height="22" rx="8" class="hero-a-sun"/><rect x="42" y="85" width="36" height="9" rx="4.5" class="hero-a-sun-d"/>' +
      '<rect x="4" y="2" width="112" height="19" rx="9.5" class="hero-a-deep"/>' +
      '<rect x="12" y="6" width="96" height="4.5" rx="2.25" class="hero-a-aqua"/>' +
      '<rect x="51" y="19" width="18" height="9" rx="3.5" class="hero-a-sun"/>' +
      '</svg>';
  }

  function waveSVG(cls, period, amp, base) {
    var d = 'M0 ' + base, x, half = period / 2;
    for (x = 0; x < 2880; x += period) d += 'Q' + (x + half / 2) + ' ' + (base - amp) + ' ' + (x + half) + ' ' + base + 'T' + (x + period) + ' ' + base;
    return '<svg class="hero__wave hero__wave--' + cls + '" viewBox="0 0 2880 60" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="' + d + 'V60H0Z"/></svg>';
  }

  /* ---------- процедурная грязь (в проектных координатах 600×520) ---------- */
  function rrPath(c, a) {
    var x = a[0], y = a[1], w = a[2], h = a[3], r = Math.min(a[4], w / 2, h / 2);
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function sofaPath(c) {
    c.beginPath();
    rrPath(c, SOFA.back); rrPath(c, SOFA.arms[0]); rrPath(c, SOFA.arms[1]); rrPath(c, SOFA.base);
    rrPath(c, SOFA.seats[0]); rrPath(c, SOFA.seats[1]);
  }
  function soft(c, x, y, r, col, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function blobPts(r, rnd, n, irr) {
    var pts = [], i, a, rr;
    for (i = 0; i < n; i++) {
      a = (i + rnd() * 0.5) / n * TAU; rr = r * (1 - irr + rnd() * irr * 2);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    return pts;
  }
  function tracePts(c, pts, x, y, k) {
    var n = pts.length, i, p, q;
    c.beginPath();
    c.moveTo(x + (pts[n - 1][0] + pts[0][0]) / 2 * k, y + (pts[n - 1][1] + pts[0][1]) / 2 * k);
    for (i = 0; i < n; i++) {
      p = pts[i]; q = pts[(i + 1) % n];
      c.quadraticCurveTo(x + p[0] * k, y + p[1] * k, x + (p[0] + q[0]) / 2 * k, y + (p[1] + q[1]) / 2 * k);
    }
    c.closePath();
  }
  function stain(c, x, y, r, col, a, rnd) {
    var dark = [Math.round(col[0] * 0.72), Math.round(col[1] * 0.68), Math.round(col[2] * 0.64)], g, i, n, ang, d;
    var pts = blobPts(r, rnd, 10 + Math.floor(rnd() * 4), 0.24);
    soft(c, x, y, r * 1.6, col, a * 0.3);
    tracePts(c, pts, x, y, 1);
    g = c.createRadialGradient(x - r * 0.15, y - r * 0.1, 0, x, y, r * 1.12);   // к краю темнее, как у высохшей лужицы
    g.addColorStop(0, rgba(col, a * 0.42)); g.addColorStop(0.6, rgba(col, a * 0.62)); g.addColorStop(1, rgba(dark, a * 0.96));
    c.fillStyle = g; c.fill();
    c.strokeStyle = rgba(dark, a * 0.55); c.lineWidth = Math.max(1.1, r * 0.06); c.stroke();
    tracePts(c, pts, x + r * 0.04, y + r * 0.05, 0.66);                         // внутренний «ободок»
    c.strokeStyle = rgba(dark, a * 0.22); c.lineWidth = Math.max(0.8, r * 0.035); c.stroke();
    n = 4 + Math.floor(rnd() * 5);
    for (i = 0; i < n; i++) {                       // брызги вокруг пятна
      ang = rnd() * TAU; d = r * (1.12 + rnd() * 0.7);
      c.fillStyle = rgba(col, a * (0.45 + rnd() * 0.4));
      c.beginPath(); c.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d, 1 + rnd() * r * 0.11, 0, TAU); c.fill();
    }
  }
  function drip(c, x, y, len, w, col, a, bend) {
    var g = c.createLinearGradient(0, y, 0, y + len), b = bend || 0;
    g.addColorStop(0, rgba(col, a * 0.25)); g.addColorStop(1, rgba(col, a * 0.9));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - w * 0.5, y);
    c.quadraticCurveTo(x - w * 0.2 + b, y + len * 0.55, x - w * 0.34 + b, y + len);
    c.arc(x + b, y + len, w * 0.5, Math.PI, 0, true);
    c.quadraticCurveTo(x + w * 0.2 + b, y + len * 0.55, x + w * 0.5, y);
    c.closePath(); c.fill();
  }
  function paw(c, x, y, s, ang, a) {
    var col = [86, 62, 42], i, t;
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = rgba(col, a);
    c.beginPath(); c.ellipse(0, s * 0.22, s * 0.5, s * 0.4, 0, 0, TAU); c.fill();
    for (i = 0; i < 4; i++) {
      t = (-54 + i * 36) * Math.PI / 180;
      c.beginPath(); c.ellipse(Math.sin(t) * s * 0.74, -Math.cos(t) * s * 0.66 + s * 0.1, s * 0.17, s * 0.24, t, 0, TAU); c.fill();
    }
    c.restore();
  }
  function shuffle(arr, rnd) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }

  var STAIN_COLORS = [[114, 74, 40], [150, 104, 48], [128, 46, 76], [168, 136, 56], [96, 70, 46], [196, 110, 44]];

  function paintDirtDesign(c, rnd, photo) {
    var i, x, y, r, a, col;

    /* общий серо-бурый налёт: неровный, с разводами */
    c.fillStyle = rgba([166, 142, 112], photo ? 0.34 : 0.3);
    c.fillRect(-80, -80, VW + 160, VH + 160);
    for (i = 0; i < 24; i++) {
      x = rnd() * VW; y = photo ? rnd() * VH : 160 + rnd() * 240;
      soft(c, x, y, 50 + rnd() * 90, [122, 96, 66], 0.12 + rnd() * 0.2);
    }
    for (i = 0; i < 54; i++) {
      x = rnd() * VW; y = photo ? rnd() * VH : 160 + rnd() * 240;
      soft(c, x, y, 12 + rnd() * 40, [100, 76, 50], 0.07 + rnd() * 0.16);
    }
    c.lineCap = 'round';
    for (i = 0; i < 90; i++) {                        // затёртости
      x = rnd() * VW; y = photo ? rnd() * VH : 165 + rnd() * 225; a = (rnd() - 0.5) * 0.9; r = 14 + rnd() * 50;
      c.strokeStyle = rgba([92, 70, 46], 0.035 + rnd() * 0.075); c.lineWidth = 2 + rnd() * 7;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5 + (rnd() - 0.5) * 8, x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke();
    }
    c.globalCompositeOperation = 'destination-out';   // местами налёт слабее
    for (i = 0; i < 14; i++) {
      x = rnd() * VW; y = photo ? rnd() * VH : 160 + rnd() * 240;
      soft(c, x, y, 24 + rnd() * 60, [0, 0, 0], 0.1 + rnd() * 0.2);
    }
    c.globalCompositeOperation = 'source-over';

    if (!photo) {
      /* засаленные места и грязь в швах */
      [[214, 314, 78, 0.3], [386, 314, 78, 0.3], [170, 220, 56, 0.2], [300, 216, 56, 0.22], [430, 220, 56, 0.2], [95, 250, 44, 0.34], [505, 250, 44, 0.34]]
        .forEach(function (p) { soft(c, p[0], p[1], p[2], [92, 68, 44], p[3]); });
      c.lineCap = 'round';
      [[11, 0.09], [3, 0.2]].forEach(function (lw) {
        c.strokeStyle = rgba([84, 60, 40], lw[1]); c.lineWidth = lw[0];
        c.beginPath();
        c.moveTo(235, 192); c.lineTo(235, 290); c.moveTo(365, 192); c.lineTo(365, 290);
        c.moveTo(300, 292); c.lineTo(300, 342); c.moveTo(136, 288); c.lineTo(464, 288);
        c.moveTo(133, 244); c.lineTo(133, 372); c.moveTo(467, 244); c.lineTo(467, 372);
        c.stroke();
      });
    }

    /* пятна и потёки от них */
    var anchors = photo
      ? [[110, 110, 46], [300, 92, 40], [482, 128, 50], [150, 282, 54], [330, 250, 44], [470, 330, 52], [118, 430, 44], [300, 424, 50], [484, 452, 40]]
      : [[168, 224, 34], [300, 238, 30], [440, 222, 32], [200, 316, 34], [318, 320, 28], [424, 314, 36], [94, 300, 22], [506, 304, 22], [262, 262, 18]];
    var colors = shuffle(STAIN_COLORS.slice(), rnd);
    shuffle(anchors, rnd).slice(0, photo ? 7 : 6).forEach(function (p, k) {
      col = colors[k % colors.length]; a = 0.62 + rnd() * 0.26;
      x = p[0] + (rnd() - 0.5) * 22; y = p[1] + (rnd() - 0.5) * 14; r = p[2] * (0.82 + rnd() * 0.36);
      stain(c, x, y, r, col, a, rnd);
      if (y < 270 && rnd() < 0.75) {
        drip(c, x + (rnd() - 0.5) * r, y + r * 0.55, 28 + rnd() * 46, 5 + rnd() * 4, col, a * 0.8, (rnd() - 0.5) * 6);
        if (rnd() < 0.55) drip(c, x + (rnd() - 0.5) * r * 1.2, y + r * 0.55, 14 + rnd() * 26, 3.5 + rnd() * 3, col, a * 0.7, (rnd() - 0.5) * 4);
      }
    });

    /* каракули фломастером */
    var sx = photo ? 120 + rnd() * 360 : [170, 300, 430][Math.floor(rnd() * 3)], sy = photo ? 160 + rnd() * 220 : 236;
    c.lineJoin = 'round'; c.lineCap = 'round';
    [[3.6, 0.62, 0], [2, 0.3, 1.6]].forEach(function (pass) {
      var q = rng(Math.floor(sx * 7 + sy)), px = sx - 44, py = sy, nx, ny, k;
      c.strokeStyle = rgba([232, 80, 62], pass[1]); c.lineWidth = pass[0];
      c.beginPath(); c.moveTo(px + pass[2], py + pass[2]);
      for (k = 1; k <= 13; k++) {
        nx = sx - 44 + k * 7 + q() * 5; ny = sy + (k % 2 ? -1 : 1) * (10 + q() * 13);
        c.quadraticCurveTo(px + pass[2] + 6, (py + ny) / 2 + pass[2], nx + pass[2], ny + pass[2]);
        px = nx; py = ny;
      }
      c.stroke();
    });

    /* следы лап на сиденье */
    var seatPaws = photo
      ? [[150, 470, 0.7], [182, 440, 0.7], [208, 404, 0.75], [246, 376, 0.8], [270, 336, 0.8], [308, 310, 0.75], [330, 268, 0.7]]
      : [[236, 334, 1.35], [266, 312, 1.3], [298, 330, 1.4], [330, 308, 1.3], [362, 326, 1.35]];
    seatPaws.forEach(function (p) { paw(c, p[0], p[1], 13, p[2] + (rnd() - 0.5) * 0.25, 0.62 + rnd() * 0.22); });

    /* крошки и мелкий сор */
    for (i = 0; i < 130; i++) {
      x = photo ? rnd() * VW : 60 + rnd() * 480; y = photo ? rnd() * VH : 172 + rnd() * 210;
      c.fillStyle = rgba([70, 52, 36], 0.2 + rnd() * 0.4);
      c.beginPath(); c.arc(x, y, 0.5 + Math.pow(rnd(), 2) * 1.9, 0, TAU); c.fill();
    }

    if (photo) return;

    /* оставляем грязь только на диване */
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = '#000'; sofaPath(c); c.fill();
    c.globalCompositeOperation = 'source-over';

    /* ковёр: лёгкий налёт, пятно, следы лап и крошки */
    c.save();
    c.beginPath(); c.ellipse(300, 452, 270, 50, 0, 0, TAU); c.clip();
    c.fillStyle = rgba([150, 126, 98], 0.34); c.fillRect(0, 380, VW, 140);
    for (i = 0; i < 12; i++) soft(c, 40 + rnd() * 520, 410 + rnd() * 84, 24 + rnd() * 50, [104, 80, 54], 0.1 + rnd() * 0.16);
    c.restore();
    c.save(); c.translate(420 + (rnd() - 0.5) * 60, 458); c.scale(1, 0.36);
    stain(c, 0, 0, 30 + rnd() * 10, STAIN_COLORS[Math.floor(rnd() * 3)], 0.62, rnd);
    c.restore();
    [[112, 488, 0.62], [146, 464, 0.7], [166, 436, 0.62], [200, 418, 0.7]].forEach(function (p) {
      paw(c, p[0], p[1], 12.5, p[2] + (rnd() - 0.5) * 0.2, 0.66 + rnd() * 0.2);
    });
    for (i = 0; i < 46; i++) {
      a = rnd() * TAU; r = Math.sqrt(rnd());
      c.fillStyle = rgba([70, 52, 36], 0.25 + rnd() * 0.4);
      c.beginPath(); c.arc(300 + Math.cos(a) * r * 250, 452 + Math.sin(a) * r * 42, 0.7 + rnd() * 1.6, 0, TAU); c.fill();
    }
  }

  /* ---------- спрайты ---------- */
  function makeBrush() {
    var c = makeCanvas(96, 96), x = c.getContext('2d'), g = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.62, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    return c;
  }
  function makeSpark(col) {
    var s = 64, c = makeCanvas(s, s), x = c.getContext('2d'), m = s / 2, i, a, rr, g;
    g = x.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, rgba(col, 0.6)); g.addColorStop(0.5, rgba(col, 0.16)); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.beginPath();
    for (i = 0; i < 8; i++) { a = i / 8 * TAU - Math.PI / 2; rr = i % 2 ? 4.2 : 29; x.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr); }
    x.closePath();
    g = x.createRadialGradient(m, m, 0, m, m, 30);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#fff'); g.addColorStop(1, rgba(col, 1));
    x.fillStyle = g; x.fill();
    return c;
  }
  function mix(a, b, t) { return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))]; }
  function makeBubbleSprite(tint, warm) {
    var s = 176, c = makeCanvas(s, s), x = c.getContext('2d'), m = s / 2, r = m - 4, g, i, a0, a1, t, col, n = 96;
    var pal = [tint, [255, 255, 255], warm, [255, 150, 196], tint];
    g = x.createRadialGradient(m, m, r * 0.3, m, m, r);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, rgba(tint, 0.05)); g.addColorStop(0.92, rgba(tint, 0.26)); g.addColorStop(1, 'rgba(255,255,255,.5)');
    x.fillStyle = g; x.beginPath(); x.arc(m, m, r, 0, TAU); x.fill();
    x.lineWidth = 3.4;                                  // радужная плёнка по краю
    for (i = 0; i < n; i++) {
      a0 = i / n * TAU; a1 = (i + 1.4) / n * TAU;
      t = (i / n) * (pal.length - 1);
      col = mix(pal[Math.floor(t)], pal[Math.min(pal.length - 1, Math.floor(t) + 1)], t - Math.floor(t));
      x.strokeStyle = rgba(col, 0.34 + 0.4 * Math.pow(Math.sin(i / n * TAU * 1.5 + 0.8), 2));
      x.beginPath(); x.arc(m, m, r - 2.4, a0, a1); x.stroke();
    }
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1.2; x.beginPath(); x.arc(m, m, r, 0, TAU); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = r * 0.085; x.lineCap = 'round';   // блик-полумесяц
    x.beginPath(); x.arc(m, m, r * 0.74, Math.PI * 1.1, Math.PI * 1.4); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.ellipse(m - r * 0.2, m - r * 0.56, r * 0.1, r * 0.055, -0.5, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = r * 0.04;
    x.beginPath(); x.arc(m, m, r * 0.78, Math.PI * 0.18, Math.PI * 0.36); x.stroke();
    return c;
  }

  /* ---------- разметка ---------- */
  function titleHTML(title) {
    var words = String(title || '').trim().split(/\s+/).filter(Boolean), out = [], i, w;
    for (i = 0; i < words.length; i++) {          // короткие предлоги не отрываем от следующего слова
      w = words[i];
      while (w.replace(/[^A-Za-zА-Яа-яЁё]/g, '').length <= 2 && i < words.length - 1 && /[A-Za-zА-Яа-яЁё]$/.test(w)) { i++; w += ' ' + words[i]; }
      out.push(w);
    }
    return out.map(function (word, k) {
      return '<span class="hero__word"><span class="hero__word-in" style="--i:' + k + '">' + App.esc(word) + '</span></span>';
    }).join(' ');
  }
  function statsHTML(list) {
    var items = (Array.isArray(list) ? list : []).filter(function (s) {
      return s && ((s.value !== '' && s.value !== null && s.value !== undefined) || s.label);
    }).slice(0, 4);
    if (!items.length) return '';
    return '<ul class="hero__stats" data-n="' + items.length + '">' + items.map(function (s, i) {
      var has = s.value !== '' && s.value !== null && s.value !== undefined;
      var v = Number(s.value), isNum = has && isFinite(v) && typeof s.value !== 'boolean';
      var suf = s.suffix === null || s.suffix === undefined ? '' : String(s.suffix);
      var dec = isNum ? Math.min(2, (String(s.value).split('.')[1] || '').length) : 0;
      var num = '';
      if (has) {
        num = '<span class="hero__stat-bubble"><span class="hero__stat-num"' +
          (isNum ? ' data-count="' + App.esc(v) + '"' + (suf ? ' data-count-suffix="' + App.esc(suf) + '"' : '') + (dec ? ' data-count-decimals="' + dec + '"' : '') : '') + '>' +
          App.esc((isNum ? (dec ? v.toFixed(dec).replace('.', ',') : App.fmtNum(v)) : String(s.value)) + suf) + '</span></span>';
      }
      return '<li class="hero__stat" style="--i:' + i + '">' + num +
        (s.label ? '<span class="hero__stat-label">' + App.esc(s.label) + '</span>' : '') + '</li>';
    }).join('') + '</ul>';
  }

  function stageLabel(photo, interactive) {
    var description = photo ? 'Мебель в демонстрации чистки.' : 'Светлый диван в демонстрации чистки.';
    return interactive ? description + ' Проведите по пятнам или нажмите «Отмыть автоматически».' : description;
  }

  function render(el, content) {
    var h = (content && content.hero) || {};
    var img = h.image ? App.url(h.image) : '';
    var layout = content && content.layout;
    var bookingHidden = Array.isArray(layout) && layout.some(function (item) { return item.id === 'booking' && item.enabled === false; });
    var bookingText = h.ctaPrimary && !bookingHidden ? App.esc(h.ctaPrimary) : '';
    el.classList.add('hero');
    el.classList.toggle('hero--static', renders > 0);
    renders++;

    el.innerHTML =
      '<div class="hero__bg" aria-hidden="true">' +
        '<span class="hero__glow hero__glow--a"></span><span class="hero__glow hero__glow--b"></span><span class="hero__glow hero__glow--c"></span>' +
        '<span class="hero__streak"></span><canvas class="hero__bubbles"></canvas><span class="hero__probe"></span>' +
      '</div>' +
      '<div class="container hero__inner">' +
        '<div class="hero__copy">' +
          (h.badge ? '<p class="chip hero__badge"><span class="hero__badge-dot"></span>' + App.esc(h.badge) + '</p>' : '') +
          '<h1 class="hero__title">' + titleHTML(h.title) + '</h1>' +
          (h.subtitle ? '<p class="hero__sub">' + App.nl2br(h.subtitle) + '</p>' : '') +
          '<div class="hero__cta">' +
            (bookingText ? '<button type="button" class="btn btn--primary btn--lg hero__btn" data-book data-book-source="hero" data-magnetic data-ripple>' + bookingText + '</button>' : '') +
            (h.ctaSecondary ? '<a class="btn btn--ghost btn--lg hero__btn" href="#catalog">' + App.esc(h.ctaSecondary) + '</a>' : '') +
          '</div>' +
        '</div>' +
        '<div class="hero__scene">' +
          '<div class="hero__stage" role="img" aria-label="' + App.esc(stageLabel(!!img, false)) + '">' +
            (img ? '<img class="hero__photo" src="' + App.esc(img) + '" alt="" fetchpriority="high" decoding="async" draggable="false">' : sofaSVG()) +
            '<canvas class="hero__dirt"></canvas><span class="hero__sheen"></span>' +
          '</div>' +
          '<canvas class="hero__fx" aria-hidden="true"></canvas>' +
          '<div class="hero__nozzle" aria-hidden="true"><span class="hero__nozzle-in">' + nozzleSVG() + '</span></div>' +
          '<div class="hero__hud">' +
            '<div class="hero__meter" aria-hidden="true"><span class="hero__meter-ring"></span><span>Отмыто <b data-hero-pct>0%</b></span></div>' +
            '<button type="button" class="hero__auto">' + App.icon('sparkles') + '<span class="hero__auto-text">Отмыть автоматически</span></button>' +
          '</div>' +
          (h.wipeHint ? '<div class="hero__hint" aria-hidden="true"><span class="hero__hint-ico"><svg class="ico" viewBox="0 0 24 24"><path d="M3 12h18M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5"/></svg></span><span>' + App.esc(h.wipeHint) + '</span></div>' : '') +
          '<div class="hero__sticker" aria-hidden="true">' + App.icon('sparkles') + '<span>Чисто!</span></div>' +
          '<div class="hero__result" hidden>' +
            '<button type="button" class="hero__again">' + App.icon('refresh') + '<span>Повторить</span></button>' +
            (bookingText ? '<button type="button" class="btn btn--primary hero__result-book" data-book data-book-source="hero" data-ripple><span>' + bookingText + '</span></button>' : '') +
          '</div>' +
          '<p class="visually-hidden hero__live" role="status" aria-live="polite"></p>' +
        '</div>' +
        statsHTML(h.stats) +
      '</div>' +
      waveSVG('back', 1440, 40, 30) + waveSVG('front', 720, 30, 36);
  }

  /* ---------- поведение ---------- */
  function create(el) {
    var q = function (sel) { return App.qs(sel, el); };
    var scene = q('.hero__scene'), stage = q('.hero__stage'), dirtCv = q('.hero__dirt'), fxCv = q('.hero__fx'), bubCv = q('.hero__bubbles');
    var nozzleEl = q('.hero__nozzle'), pctEl = q('[data-hero-pct]'), ringEl = q('.hero__meter-ring');
    var autoBtn = q('.hero__auto'), againBtn = q('.hero__again'), liveEl = q('.hero__live'), probe = q('.hero__probe');
    var result = q('.hero__result');
    if (!scene || !stage || !dirtCv || !dirtCv.getContext) return { destroy: function () {} };

    var reduced = !!App.reducedMotion;
    var photo = !!q('.hero__photo');
    var dctx = dirtCv.getContext('2d'), fctx = fxCv.getContext('2d'), bctx = bubCv.getContext('2d');
    var maskCv = makeCanvas(MW, MH), mctx = maskCv.getContext('2d');
    if (!dctx || !fctx || !bctx || !mctx) return { destroy: function () {} };
    var brush = makeBrush();

    var alive = true, offs = [], timers = [];
    var W = 0, H = 0, dpr = 1, S = 1, OX = 0, OY = 0, brushR = 40, nzW = 96;
    var seed = (Math.random() * 1e9) | 0;
    var weights = new Float32Array(GW * GH), cleaned = new Uint8Array(GW * GH), total = 0, cleanSum = 0;
    var done = false, doneToken = 0, pct = -1, userWiped = false;
    var nz = { x: 0, y: 0, tx: 0, ty: 0, rot: -8, state: 'hidden', wiping: false, catchT: 0 };
    var touch = { id: null, sx: 0, sy: 0 };
    var script = null, parkTimer = 0;
    var parts = [], fxDirty = false;
    var visible = false, raf = 0, last = 0, clock = 0, twinkle = 0;
    var demoWait = reduced || demoPlayed ? -1 : 0.95;
    var tint = [18, 198, 189], warm = [255, 210, 63];
    var sparks = null, bubSprite = null;
    var bubs = [], pops = [], BW = 0, BH = 0, bs = 1;

    function on(target, evt, fn, opts) { target.addEventListener(evt, fn, opts); offs.push(function () { target.removeEventListener(evt, fn, opts); }); }
    function later(fn, ms) { var id = setTimeout(function () { if (alive) fn(); }, ms); timers.push(id); return id; }
    function say(text) { if (liveEl) liveEl.textContent = text; }

    /* --- цвета темы (обычная и новогодняя) для частиц и пузырей --- */
    function readTheme() {
      try {
        var cs = getComputedStyle(probe);
        tint = parseRGB(cs.color) || tint; warm = parseRGB(cs.backgroundColor) || warm;
      } catch (e) {}
      sparks = [makeSpark(tint), makeSpark(warm), makeSpark([255, 255, 255])];
      bubSprite = makeBubbleSprite(tint, warm);
    }

    /* --- размеры сцены и перерисовка грязи --- */
    function parkPoint() { return [W * (W < 430 ? 0.83 : 0.8), H * 0.835]; }
    function placeNozzle(bob) {
      nozzleEl.style.transform = 'translate3d(' + (nz.x - nzW / 2).toFixed(1) + 'px,' + (nz.y - nzW * 0.0917 + (bob || 0)).toFixed(1) + 'px,0) rotate(' + nz.rot.toFixed(2) + 'deg)';
    }
    function resizeScene() {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      var nd = Math.min(window.devicePixelRatio || 1, 2);
      if (w === W && h === H && nd === dpr) return;
      var first = !W, kx = W ? w / W : 1, ky = H ? h / H : 1;
      W = w; H = h; dpr = nd;
      S = Math.max(W / VW, H / VH); OX = (W - VW * S) / 2; OY = (H - VH * S) / 2;
      nzW = clamp(W * 0.162, 62, 96); brushR = nzW * 0.45;
      nozzleEl.style.width = nzW.toFixed(1) + 'px';
      dirtCv.width = Math.round(W * dpr); dirtCv.height = Math.round(H * dpr);
      fxCv.width = Math.round((W + PAD * 2) * dpr); fxCv.height = Math.round((H + PAD * 2) * dpr);
      paintDirt();
      nz.x *= kx; nz.y *= ky; nz.tx *= kx; nz.ty *= ky;
      if (first || nz.state === 'park' || nz.state === 'hidden') {
        var p = parkPoint(); nz.tx = p[0]; nz.ty = p[1];
        if (first || reduced) { nz.x = p[0]; nz.y = p[1]; }
      }
      if (first && (reduced || demoPlayed)) { nz.state = 'park'; scene.classList.add('is-nozzle'); }
      placeNozzle();
      progress();
      fxDirty = true;
    }
    function paintDirt() {
      var c = dctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      c.clearRect(0, 0, dirtCv.width, dirtCv.height);
      if (!done) {
        c.setTransform(dpr * S, 0, 0, dpr * S, dpr * OX, dpr * OY);
        paintDirtDesign(c, rng(seed), photo);
        c.setTransform(1, 0, 0, 1, 0, 0);
        measure();
        c.globalCompositeOperation = 'destination-out';
        c.drawImage(maskCv, 0, 0, dirtCv.width, dirtCv.height);
      }
      c.globalCompositeOperation = 'destination-out';
    }
    /* один замер на перерисовку: сколько грязи в каждой ячейке сетки (а не getImageData каждый кадр) */
    function measure() {
      var mw = GW * GS, mh = GH * GS, mc = makeCanvas(mw, mh), x = mc.getContext('2d'), d = null, i, r, cc, yy, xx, sum;
      try {
        x.imageSmoothingQuality = 'high';
        x.drawImage(dirtCv, 0, 0, mw, mh);
        d = x.getImageData(0, 0, mw, mh).data;
      } catch (e) { d = null; }
      total = 0; cleanSum = 0;
      for (r = 0; r < GH; r++) for (cc = 0; cc < GW; cc++) {
        i = r * GW + cc;
        if (d) {
          sum = 0;
          for (yy = 0; yy < GS; yy++) for (xx = 0; xx < GS; xx++) sum += d[((r * GS + yy) * mw + cc * GS + xx) * 4 + 3];
          sum /= GS * GS * 255;
          weights[i] = sum < 0.07 ? 0 : sum;
        } else weights[i] = 1;
        total += weights[i];
        if (cleaned[i]) cleanSum += weights[i];
      }
    }
    function progress() {
      var ratio = total > 0 ? cleanSum / total : 0;
      var p = done ? 100 : Math.min(99, Math.floor(ratio * 100 + 0.0001));
      if (p !== pct) {
        pct = p;
        if (pctEl) pctEl.textContent = p + '%';
        if (ringEl) ringEl.style.setProperty('--p', p);
      }
      if (!done && total > 0 && ratio >= DONE_AT) finish();
    }

    /* --- стирание --- */
    function stamp(x, y) {
      var rs = brushR * 1.18, fresh = 0;
      dctx.drawImage(brush, (x - rs) * dpr, (y - rs) * dpr, rs * 2 * dpr, rs * 2 * dpr);
      mctx.drawImage(brush, (x - rs) / W * MW, (y - rs) / H * MH, rs * 2 / W * MW, rs * 2 / H * MH);
      var cw = W / GW, ch = H / GH, rr = brushR * 0.94, r2 = rr * rr;
      var c0 = Math.max(0, Math.floor((x - rr) / cw)), c1 = Math.min(GW - 1, Math.floor((x + rr) / cw));
      var r0 = Math.max(0, Math.floor((y - rr) / ch)), r1 = Math.min(GH - 1, Math.floor((y + rr) / ch));
      var r, c, i, cx, cy, w;
      for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
        i = r * GW + c;
        if (cleaned[i]) continue;
        cx = (c + 0.5) * cw; cy = (r + 0.5) * ch;
        if ((cx - x) * (cx - x) + (cy - y) * (cy - y) > r2) continue;
        cleaned[i] = 1; w = weights[i];
        if (w > 0) {
          cleanSum += w; fresh++;
          if (!reduced) {
            if (Math.random() < 0.5) foam(cx + (Math.random() - 0.5) * cw, cy + (Math.random() - 0.5) * ch, 0);
            if (Math.random() < 0.085) spark(cx, cy, 0.12 + Math.random() * 0.4, 9 + Math.random() * 15);
          }
        }
      }
      return fresh;
    }
    function wipe(x0, y0, x1, y1) {
      if (done || !W) return;
      var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 0.35) return;
      var n = Math.max(1, Math.ceil(d / Math.max(2, brushR * 0.22))), fresh = 0, i;
      for (i = 1; i <= n; i++) fresh += stamp(x0 + dx * i / n, y0 + dy * i / n);
      if (fresh && !script && !userWiped) { userWiped = true; scene.classList.remove('is-hint'); }
      if (!reduced) spray(x1, y1, dx / d, dy / d, fresh);
      progress();
    }

    /* --- частицы: капли, пена, искры, кольца --- */
    function push(p) { if (parts.length < 320) { p.t = 0; parts.push(p); } }
    function foam(x, y, delay) { push({ k: 'f', x: x, y: y, r: 2.5 + Math.random() * 6.5, life: 0.45 + Math.random() * 0.7, delay: delay || 0, vy: -6 - Math.random() * 14 }); }
    function spark(x, y, delay, size) { push({ k: 's', x: x, y: y, r: size, life: 0.55 + Math.random() * 0.55, delay: delay || 0, rot: Math.random() * TAU, c: Math.random() < 0.45 ? 0 : Math.random() < 0.7 ? 1 : 2 }); }
    function drop(x, y, vx, vy, r) { push({ k: 'd', x: x, y: y, vx: vx, vy: vy, r: r, life: 0.5 + Math.random() * 0.5, delay: 0, c: Math.random() < 0.5 }); }
    function ring(x, y, r0, r1, life, delay) { push({ k: 'r', x: x, y: y, r: r0, r1: r1, life: life, delay: delay || 0 }); }
    function spray(x, y, ux, uy, fresh) {
      var n = fresh ? 2 : (Math.random() < 0.22 ? 1 : 0), i, side, a = nz.rot * Math.PI / 180;
      for (i = 0; i < n; i++) {
        side = (Math.random() * 2 - 1) * brushR * 0.95;
        drop(x + Math.cos(a) * side, y + Math.sin(a) * side - 2,
          -ux * (30 + Math.random() * 70) + (Math.random() - 0.5) * 150, -uy * 40 - 90 - Math.random() * 190, 1.3 + Math.random() * 2.4);
      }
    }
    function stepFx(dt) {
      if (!parts.length && !fxDirty) return;
      var c = fctx, i, p, u, k, sc, alive2 = [];
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fxCv.width, fxCv.height);
      c.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        if (p.delay > 0) { p.delay -= dt; alive2.push(p); continue; }
        p.t += dt; u = p.t / p.life;
        if (u >= 1) continue;
        alive2.push(p);
        if (p.k === 'd') {
          p.vy += 640 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          c.fillStyle = p.c ? rgba(tint, (1 - u * u) * 0.95) : 'rgba(255,255,255,' + ((1 - u * u) * 0.95).toFixed(3) + ')';
          c.beginPath(); c.arc(p.x, p.y, p.r * (1 - u * 0.4), 0, TAU); c.fill();
        } else if (p.k === 'f') {
          p.y += p.vy * dt;
          k = p.r * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.15)));
          c.fillStyle = 'rgba(255,255,255,' + ((1 - u) * 0.82).toFixed(3) + ')';
          c.beginPath(); c.arc(p.x, p.y, k, 0, TAU); c.fill();
          c.strokeStyle = rgba(tint, (1 - u) * 0.55); c.lineWidth = 1; c.stroke();
        } else if (p.k === 's') {
          sc = Math.sin(Math.PI * u);
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot + u * 1.3); c.scale(sc, sc);
          c.globalAlpha = Math.min(1, sc * 1.6);
          c.drawImage(sparks[p.c], -p.r, -p.r, p.r * 2, p.r * 2);
          c.restore();
        } else {
          k = easeOut(u);
          c.strokeStyle = 'rgba(255,255,255,' + ((1 - u) * 0.8).toFixed(3) + ')'; c.lineWidth = 1 + (1 - u) * 5;
          c.beginPath(); c.arc(p.x, p.y, lerp(p.r, p.r1, k), 0, TAU); c.stroke();
        }
      }
      parts = alive2;
      fxDirty = parts.length > 0;
    }

    /* --- финал и сброс --- */
    function finish() {
      if (done) return;
      done = true; script = null;
      var token = ++doneToken, i, n = 0, cells = [];
      for (i = 0; i < cleaned.length; i++) { cleaned[i] = 1; if (weights[i] > 0) cells.push(i); }
      cleanSum = total;
      mctx.globalCompositeOperation = 'source-over'; mctx.fillStyle = '#000'; mctx.fillRect(0, 0, MW, MH);
      scene.classList.remove('is-hint'); scene.classList.add('is-done');
      result.hidden = false;
      autoBtn.tabIndex = -1;
      progress();
      later(function () {                               // остаток грязи растворился: чистим холст
        if (!done || token !== doneToken) return;
        dctx.setTransform(1, 0, 0, 1, 0, 0); dctx.globalCompositeOperation = 'source-over';
        dctx.clearRect(0, 0, dirtCv.width, dirtCv.height); dctx.globalCompositeOperation = 'destination-out';
      }, 820);
      if (!reduced && W) {
        var cw = W / GW, ch = H / GH, cx = W * 0.5, cy = H * 0.56;
        for (i = 0; i < 46 && cells.length; i++) {
          n = cells[Math.floor(Math.random() * cells.length)];
          spark((n % GW + 0.5) * cw, (Math.floor(n / GW) + 0.5) * ch, Math.random() * 0.85, 12 + Math.random() * 22);
        }
        ring(cx, cy, 20, W * 0.52, 0.9, 0); ring(cx, cy, 10, W * 0.36, 0.9, 0.16);
        for (i = 0; i < 22; i++) drop(cx + (Math.random() - 0.5) * W * 0.5, cy, (Math.random() - 0.5) * 420, -180 - Math.random() * 360, 1.6 + Math.random() * 2.8);
        for (i = 0; i < 16; i++) foam(cx + (Math.random() - 0.5) * W * 0.7, cy + (Math.random() - 0.5) * H * 0.3, Math.random() * 0.3);
      }
      say('Чистка завершена. Отмыто сто процентов.');
      if (document.activeElement === autoBtn) againBtn.focus({ preventScroll: true });
      park();
      kick();
    }
    function reset() {
      var restoreFocus = document.activeElement === againBtn;
      doneToken++;
      seed = (Math.random() * 1e9) | 0;
      done = false; script = null; userWiped = false;
      for (var i = 0; i < cleaned.length; i++) cleaned[i] = 0;
      mctx.clearRect(0, 0, MW, MH);
      if (W) paintDirt();
      scene.classList.remove('is-done');
      autoBtn.removeAttribute('tabindex');
      if (restoreFocus) autoBtn.focus({ preventScroll: true });
      result.hidden = true;
      pct = -1; progress();
      scene.classList.add('is-hint');
      say('Можно повторить чистку.');
      park();
    }

    /* --- насадка: парковка, сценарии (демо и автоочистка) --- */
    function park() {
      clearTimeout(parkTimer);
      if (!W) return;
      var p = parkPoint();
      nz.state = 'park'; nz.wiping = false; nz.tx = p[0]; nz.ty = p[1];
      scene.classList.add('is-nozzle');
      if (reduced) { nz.x = p[0]; nz.y = p[1]; nz.rot = -8; placeNozzle(); }
    }
    function showHint() { if (!done && !userWiped) scene.classList.add('is-hint'); }
    function startDemo() {
      demoWait = -1;
      if (demoPlayed || done || !W || nz.state === 'follow' || nz.state === 'catch') { demoPlayed = true; if (nz.state === 'hidden') park(); showHint(); return; }
      demoPlayed = true;
      var a = [W * 0.1, H * 0.3], b = [W * 0.85, H * 0.8];
      nz.x = a[0]; nz.y = a[1]; nz.rot = -8; nz.state = 'script'; placeNozzle();
      scene.classList.add('is-nozzle');
      script = {
        kind: 'demo', t: -0.3, dur: 1.5,
        at: function (p) { var e = easeInOut(p); return [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + Math.sin(e * TAU) * H * 0.022]; },
        end: function () { park(); showHint(); }
      };
    }
    function startAuto() {
      if (done || !W || (script && script.kind === 'auto')) return;
      demoWait = -1; demoPlayed = true;
      scene.classList.remove('is-hint');
      if (reduced) { finish(); return; }
      say('Началась автоматическая чистка.');
      var rows = [], y, x0 = W * 0.03, x1 = W * 0.97, top = H * (photo ? 0.06 : 0.33), bot = H * 0.95, stepY = brushR * 1.45, flip = false, len = 0, i;
      for (y = top + brushR * 0.4; y < bot; y += stepY) { rows.push(flip ? [x1, y] : [x0, y], flip ? [x0, y] : [x1, y]); flip = !flip; }
      var segs = [];
      for (i = 1; i < rows.length; i++) { var d = Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]); segs.push(d); len += d; }
      nz.x = rows[0][0]; nz.y = rows[0][1]; nz.state = 'script'; placeNozzle();
      scene.classList.add('is-nozzle');
      script = {
        kind: 'auto', t: -0.15, dur: clamp(len / (W * 2.3), 1.6, 3.4),
        at: function (p) {
          var want = (p * p * (3 - 2 * p)) * len, k = 0;
          while (k < segs.length - 1 && want > segs[k]) { want -= segs[k]; k++; }
          var f = segs[k] ? clamp(want / segs[k], 0, 1) : 0;
          return [lerp(rows[k][0], rows[k + 1][0], f), lerp(rows[k][1], rows[k + 1][1], f)];
        },
        end: function () { if (!done) finish(); else park(); }
      };
      kick();
    }
    function stepNozzle(dt) {
      var px = nz.x, py = nz.y, bob = 0, s = script, p, pt, k;
      if (s) {
        s.t += dt; p = clamp(s.t / s.dur, 0, 1); pt = s.at(p);
        nz.x = pt[0]; nz.y = pt[1];
        if (s.t > 0) wipe(px, py, nz.x, nz.y);
        if (script === s && p >= 1) { script = null; s.end(); }
      } else if (nz.state === 'hidden') {
        return;
      } else {
        k = 1 - Math.exp(-dt * (nz.state === 'follow' ? 18 : nz.state === 'catch' ? 24 : 6));
        nz.x += (nz.tx - nz.x) * k; nz.y += (nz.ty - nz.y) * k;
        if (nz.state === 'catch') {                     // подлетаем к указателю, стирать начинаем уже рядом с ним
          nz.catchT += dt;
          if (nz.catchT > 0.16 || Math.abs(nz.tx - nz.x) + Math.abs(nz.ty - nz.y) < 22) nz.state = 'follow';
        }
        else if (nz.state === 'follow') { if (nz.wiping) wipe(px, py, nz.x, nz.y); }
        else bob = Math.sin(clock * 2.1) * 3;
      }
      var vx = (nz.x - px) / dt;
      nz.rot += (-8 + clamp(vx * 0.03, -18, 18) - nz.rot) * (1 - Math.exp(-dt * 9));
      placeNozzle(bob);
    }

    /* --- указатель (мышь: стирает при наведении; палец и перо: при ведении) --- */
    function local(e) {
      var r = stage.getBoundingClientRect();
      return [(e.clientX - r.left) * (W / (r.width || 1)), (e.clientY - r.top) * (H / (r.height || 1))];
    }
    function takeOver() {
      clearTimeout(parkTimer);
      if (script && script.kind === 'demo') script = null;
      if (demoWait > 0) { demoWait = -1; demoPlayed = true; }
    }
    function busy() { return !W || (script && script.kind === 'auto'); }
    function onMove(e) {
      if (busy()) return;
      var p = local(e), px, py;
      if (e.pointerType === 'mouse') {
        takeOver();
        if (nz.state !== 'follow' && nz.state !== 'catch') {
          scene.classList.add('is-nozzle');
          if (reduced) { nz.state = 'follow'; nz.x = p[0]; nz.y = p[1]; } else { nz.state = 'catch'; nz.catchT = 0; }
        }
        nz.wiping = true;
      } else {
        if (touch.id !== e.pointerId) return;
        if (!nz.wiping) {                               // вертикальный жест оставляем прокрутке страницы
          px = p[0] - touch.sx; py = p[1] - touch.sy;
          if (Math.abs(px) < 6 || Math.abs(px) < Math.abs(py) * 0.55) return;
          takeOver();
          nz.state = 'follow'; nz.wiping = true; nz.x = touch.sx; nz.y = touch.sy;
          scene.classList.add('is-nozzle');
        }
      }
      nz.tx = p[0]; nz.ty = p[1];
      if (reduced) {                                    // без анимации: насадка ставится прямо под указатель
        px = nz.x; py = nz.y; nz.x = p[0]; nz.y = p[1]; nz.rot = -8; placeNozzle();
        if (nz.state === 'follow' && nz.wiping) wipe(px, py, nz.x, nz.y);
      } else kick();
    }
    function onDown(e) {
      if (e.pointerType === 'mouse' || busy()) return;
      var p = local(e);
      touch.id = e.pointerId; touch.sx = p[0]; touch.sy = p[1];
      nz.wiping = false;
    }
    function onUp(e) {
      if (e.pointerType === 'mouse' || touch.id !== e.pointerId) return;
      touch.id = null;
      if (!nz.wiping) return;
      nz.wiping = false;
      clearTimeout(parkTimer); parkTimer = later(function () { if (touch.id === null && !script) park(); }, 650);
    }
    function onLeave(e) {
      if (e.pointerType !== 'mouse' || busy()) return;
      nz.wiping = false;
      clearTimeout(parkTimer); parkTimer = later(function () { if (!script && nz.state !== 'park') park(); }, 260);
    }

    /* --- мыльные пузыри на фоне --- */
    function spawnBubble(b, initial) {
      var small = BW < 720, k = Math.pow(Math.random(), 2.1);
      b.r = (small ? 5 : 7) + k * (small ? 26 : 44);
      b.x0 = Math.random() * BW;
      b.y = initial ? Math.random() * (BH + b.r * 2) : BH + b.r + Math.random() * 80;
      b.sp = 12 + Math.random() * 20 + (50 - b.r) * 0.4;
      b.amp = 6 + Math.random() * 22; b.fr = 0.3 + Math.random() * 0.7; b.ph = Math.random() * TAU;
      b.a = 0.38 + Math.random() * 0.5; b.rot = Math.random() * TAU; b.wait = 0; b.cx = b.x0; b.age = initial ? 1 : 0;
    }
    function resizeBubbles() {
      if (reduced) return;
      var w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      var sc = clamp(Math.min(Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(3.4e6 / (w * h))), 0.75, 2);
      if (w === BW && h === BH && sc === bs) return;
      var kx = BW ? w / BW : 1, ky = BH ? h / BH : 1, want, b;
      BW = w; BH = h; bs = sc;
      bubCv.width = Math.round(w * sc); bubCv.height = Math.round(h * sc);
      want = clamp(Math.round(w * h / 42000), 9, 30);
      bubs.forEach(function (o) { o.x0 *= kx; o.y *= ky; });
      while (bubs.length < want) { b = {}; spawnBubble(b, true); bubs.push(b); }
      if (bubs.length > want) bubs.length = want;
    }
    function popBubble(b) {
      pops.push({ x: b.cx, y: b.y, r: b.r, t: 0, o: Math.random() * TAU });
      b.wait = 0.7 + Math.random() * 2.6;
    }
    function stepBubbles(dt) {
      if (!BW) return;
      var c = bctx, i, b, s, al, u, k, j, a, d, p;
      c.setTransform(bs, 0, 0, bs, 0, 0); c.clearRect(0, 0, BW, BH);
      for (i = 0; i < bubs.length; i++) {
        b = bubs[i];
        if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) spawnBubble(b, false); continue; }
        b.y -= b.sp * dt; b.age = Math.min(1, b.age + dt * 1.2);
        if (b.y < -b.r - 6) { spawnBubble(b, false); continue; }
        b.cx = b.x0 + Math.sin(clock * b.fr + b.ph) * b.amp;
        s = 1 + Math.sin(clock * b.fr * 2.3 + b.ph) * 0.04;
        al = b.a * b.age * clamp((b.y + b.r) / 150, 0, 1);
        if (al <= 0.01) continue;
        c.save(); c.translate(b.cx, b.y); c.rotate(b.rot + Math.sin(clock * b.fr * 0.7 + b.ph) * 0.25); c.scale(s, 1 / s);
        c.globalAlpha = al; c.drawImage(bubSprite, -b.r, -b.r, b.r * 2, b.r * 2);
        c.restore();
      }
      if (pops.length) {                                // микровсплеск лопнувшего пузыря
        for (i = pops.length - 1; i >= 0; i--) {
          p = pops[i]; p.t += dt; u = p.t / 0.42;
          if (u >= 1) { pops.splice(i, 1); continue; }
          k = easeOut(u);
          c.globalAlpha = 1;
          c.strokeStyle = 'rgba(255,255,255,' + ((1 - u) * 0.75).toFixed(3) + ')'; c.lineWidth = 1.6 * (1 - u) + 0.4;
          c.beginPath(); c.arc(p.x, p.y, p.r * (1 + 0.45 * k), 0, TAU); c.stroke();
          c.fillStyle = rgba(mix(tint, [255, 255, 255], 0.55), (1 - u) * 0.95);
          for (j = 0; j < 9; j++) {
            a = p.o + j / 9 * TAU; d = p.r * (0.95 + 1.05 * k);
            c.beginPath(); c.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d + 34 * u * u, Math.max(0.7, p.r * 0.075) * (1 - u * 0.7), 0, TAU); c.fill();
          }
        }
      }
    }
    function hitBubbles(e, extra) {
      if (!BW || !bubs.length || (e.target && scene.contains(e.target))) return;
      var r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, i, b, dx, dy, rr;
      for (i = 0; i < bubs.length; i++) {
        b = bubs[i];
        if (b.wait > 0) continue;
        dx = x - b.cx; dy = y - b.y; rr = b.r + extra;
        if (dx * dx + dy * dy < rr * rr) popBubble(b);
      }
    }

    /* --- общий цикл: работает только когда секция на экране и вкладка активна --- */
    function frame(t) {
      raf = 0;
      if (!alive || !visible || document.hidden) return;
      var dt = last ? Math.min(0.1, Math.max(0.001, (t - last) / 1000)) : 0.016;
      last = t; clock += dt;
      stepBubbles(dt);
      if (W) {
        if (demoWait > 0) { demoWait -= dt; if (demoWait <= 0) startDemo(); }
        stepNozzle(dt);
        if (done && (twinkle -= dt) <= 0) {             // чистый диван изредка поблёскивает
          twinkle = 0.5 + Math.random() * 0.9;
          var n = Math.floor(Math.random() * GW * GH);
          if (weights[n] > 0) spark((n % GW + 0.5) * W / GW, (Math.floor(n / GW) + 0.5) * H / GH, 0, 10 + Math.random() * 14);
        }
        stepFx(dt);
      }
      raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (reduced || raf || !alive || !visible || document.hidden) return;
      last = 0; raf = requestAnimationFrame(frame);
    }

    /* --- запуск --- */
    readTheme();
    stage.setAttribute('aria-label', stageLabel(photo, true));
    scene.classList.add('is-live');
    on(stage, 'pointermove', onMove, { passive: true });
    on(stage, 'pointerdown', onDown, { passive: true });
    on(stage, 'pointerup', onUp, { passive: true });
    on(stage, 'pointercancel', onUp, { passive: true });
    on(stage, 'pointerleave', onLeave, { passive: true });
    on(stage, 'dragstart', function (e) { e.preventDefault(); });
    if (autoBtn) on(autoBtn, 'click', startAuto);
    if (againBtn) on(againBtn, 'click', reset);
    if (!reduced) {
      on(el, 'pointermove', function (e) { if (e.pointerType === 'mouse') hitBubbles(e, 2); }, { passive: true });
      on(el, 'pointerdown', function (e) { hitBubbles(e, e.pointerType === 'mouse' ? 8 : 20); }, { passive: true });
    }
    on(document, 'visibilitychange', kick);

    var photoEl = q('.hero__photo');
    function fallbackPhoto() {
      if (!alive || !photoEl.parentNode) return;
      var tmp = document.createElement('div'); tmp.innerHTML = sofaSVG();
      photoEl.parentNode.replaceChild(tmp.firstChild, photoEl);
      photo = false;
      stage.setAttribute('aria-label', stageLabel(false, true));
      if (W) { paintDirt(); pct = -1; progress(); }
    }
    if (photoEl) {
      on(photoEl, 'error', fallbackPhoto);
      if (photoEl.complete && !photoEl.naturalWidth) fallbackPhoto();
    }

    var resizeQueued = false;
    function onResize() {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(function () { resizeQueued = false; if (!alive) return; resizeScene(); resizeBubbles(); kick(); });
    }
    var ro = null, io = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(onResize); ro.observe(stage); ro.observe(el); }
    else on(window, 'resize', onResize, { passive: true });
    if (window.IntersectionObserver) {
      io = new IntersectionObserver(function (entries) { visible = entries[entries.length - 1].isIntersecting; kick(); }, { rootMargin: '80px 0px' });
      io.observe(el);
    } else visible = true;

    var offNy = App.on('ny:change', function () { later(function () { readTheme(); }, 80); });

    resizeScene(); resizeBubbles();
    if (reduced || demoPlayed) later(showHint, 700);
    kick();

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        clearTimeout(parkTimer);
        timers.forEach(clearTimeout); timers = [];
        offs.forEach(function (f) { try { f(); } catch (e) {} }); offs = [];
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        if (typeof offNy === 'function') offNy();
        parts = []; bubs = []; pops = []; script = null;
      }
    };
  }

  App.registerSection('hero', {
    render: render,
    init: function (el) {
      if (inst) { inst.destroy(); inst = null; }
      inst = create(el);
    },
    destroy: function () {
      if (inst) { inst.destroy(); inst = null; }
    }
  });
})();
