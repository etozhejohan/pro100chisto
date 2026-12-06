/* =====================================================================
   ПРО100 ЧИСТО: шапка сайта (секция header).
   Состояния на #site-header (можно опираться соседним агентам):
     .header--top     прозрачная шапка над тёмным первым экраном
     .header--solid   «матовое стекло» (после прокрутки и на внутренних страницах)
     .header--hidden  спрятана при прокрутке вниз (узкие экраны)
     .header--menu-open  открыто мобильное меню
   Точка стыка: [data-logo-mark] (знак).
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App) return;

  var win = window, doc = document, root = doc.documentElement;
  var esc = App.esc;

  var SOLID_AFTER = 40;        // px прокрутки, после которых шапка становится «стеклом»
  var SPY_LINE = 0.4;          // доля высоты окна: линия, по которой определяется активный раздел
  var PILL_CAP = 28;           // ширина «шапочки» пилюли (радиус 20 + плоская часть)
  var PILL_LAP = 6;            // нахлёст середины под шапочки, чтобы не было швов
  var PILL_MIN = PILL_CAP * 2;

  var introPlayed = false;     // вступительная анимация только при первом показе
  var st = null;               // состояние текущего экземпляра

  /* Запасной знак, если js/icons.js ещё не загружен */
  var FALLBACK_MARK =
    '<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true" focusable="false">' +
    '<path class="header__mark-drop" d="M24 3C30.5 11.5 40 20 40 29.5a16 16 0 0 1-32 0C8 20 17.5 11.5 24 3Z"/>' +
    '<path class="header__mark-shine" d="M16.5 30.5a7.5 7.5 0 0 0 5.2 6.6"/>' +
    '</svg>';

  /* ---------- помощники ---------- */
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }

  /* Название с выделенными цифрами: «ПРО<100> ЧИСТО» */
  function brandHtml(name) {
    return String(name).split(/(\d+)/).map(function (part, i) {
      return i % 2 ? '<span class="header__name-num">' + esc(part) + '</span>' : esc(part);
    }).join('');
  }

  function navData(c) {
    var seen = new Set(['booking']);
    return (Array.isArray(c.nav) ? c.nav : []).flatMap(function (item) {
      var label = str(item && item.label), href = str(item && item.href);
      if (!label || !/^#[a-z][a-z0-9-]*$/.test(href)) return [];
      var hash = href.slice(1), target = doc.getElementById(hash);
      if (!target || target.hidden || seen.has(hash)) return [];
      seen.add(hash);
      return [{ label: label, hash: hash, href: href }];
    });
  }

  function logoHtml(c, withHook, extraCls) {
    var b = c.brand || {};
    var name = str(b.name) || 'ПРО100 ЧИСТО';
    var caption = str(b.tagline) || str(b.city);
    var img = str(b.logoImage);
    var mark = img
      ? '<img class="header__mark-img" src="' + esc(App.url(img)) + '" alt="" decoding="async">'
      : (win.P100_LOGO_MARK || FALLBACK_MARK);
    return '<a class="header__logo' + (extraCls ? ' ' + extraCls : '') + '" data-header-home href="' +
      esc(doc.getElementById('hero') ? '#hero' : '#main') + '" aria-label="' + esc(name) + ': на главную">' +
      '<span class="header__mark' + (img ? ' header__mark--img' : '') + '"' + (withHook ? ' data-logo-mark' : '') + '>' + mark + '</span>' +
      '<span class="header__brand"><span class="header__name">' + brandHtml(name) + '</span>' +
      (caption ? '<span class="header__tag">' + esc(caption) + '</span>' : '') + '</span></a>';
  }

  function linkAttrs(n) { return ' href="' + esc(n.href) + '"'; }

  function burgerHtml(cls, attrs) {
    return '<button class="header__burger' + (cls ? ' ' + cls : '') + '" type="button" data-header-toggle ' + attrs + '>' +
      '<span class="header__burger-box" aria-hidden="true"><i></i><i></i><i></i></span></button>';
  }

  /* ---------- разметка ---------- */
  function render(el, c) {
    c = c || {};
    var nav = navData(c);

    /* панель */
    var navHtml = '';
    if (nav.length) {
      navHtml = '<nav class="header__nav" aria-label="Основное меню"><div class="header__track">' +
        '<span class="header__pill" aria-hidden="true"><i class="header__pill-l"></i><i class="header__pill-m"></i><i class="header__pill-r"></i></span>' +
        '<ul class="header__list">' +
        nav.map(function (n, i) {
          return '<li class="header__item" style="--i:' + (i + 1) + '"><a class="header__link" data-nav="' + i + '"' + linkAttrs(n) + '>' + esc(n.label) + '</a></li>';
        }).join('') +
        '<li class="header__item header__more" hidden>' +
        '<button class="header__link header__more-btn" type="button" aria-expanded="false" aria-controls="header-more">Ещё' + App.icon('chevron-down') + '</button>' +
        '<ul class="header__more-panel" id="header-more" inert>' +
        nav.map(function (n, i) {
          return '<li hidden><a class="header__more-link" data-nav="' + i + '"' + linkAttrs(n) + '>' + esc(n.label) + '</a></li>';
        }).join('') +
        '</ul></li></ul></div></nav>';
    } else {
      navHtml = '<div class="header__nav"></div>';
    }

    var actions = '<div class="header__actions" style="--i:' + (nav.length + 2) + '">' +
      '<div class="header__ny" data-ny-slot></div>' +
      '<button class="btn btn--primary btn--sm header__cta" type="button" data-book data-book-source="header" data-magnetic>Пример бронирования</button>' +
      burgerHtml('', 'aria-expanded="false" aria-controls="header-menu" aria-label="Открыть меню"') +
      '</div>';

    /* мобильное меню */
    var k = 0;
    var mNav = nav.length ? '<nav class="header__menu-nav" aria-label="Меню"><ul class="header__menu-list">' +
      nav.map(function (n, i) {
        return '<li class="header__menu-item" style="--i:' + (k++) + '"><a class="header__menu-link" data-nav="' + i + '"' + linkAttrs(n) + '>' +
          '<span>' + esc(n.label) + '</span>' + App.icon('chevron-right') + '</a></li>';
      }).join('') + '</ul></nav>' : '<div class="header__menu-nav"></div>';

    var mFoot = '<div class="header__menu-foot">' +
      '<div class="header__menu-item" data-ny-slot="menu" style="--i:' + (k++) + '"></div>' +
      '<div class="header__menu-item header__menu-cta" style="--i:' + k + '">' +
      '<button class="btn btn--primary header__menu-book" type="button" data-book data-book-source="menu">Пример бронирования</button>' +
      '</div></div>';

    var menu = '<div class="header__menu" id="header-menu" role="dialog" aria-modal="true" aria-label="Меню сайта" inert>' +
      '<span class="header__menu-bg" aria-hidden="true"></span>' +
      '<div class="header__menu-fx" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '<div class="header__menu-scroll">' +
      '<div class="header__menu-top">' + logoHtml(c, false, 'header__logo--menu') +
      burgerHtml('header__menu-close', 'aria-label="Закрыть меню"') + '</div>' +
      mNav + mFoot + '</div></div>';

    el.classList.add('header');
    el.classList.remove('header--live', 'header--hidden', 'header--menu-open', 'header--intro');
    el.innerHTML =
      '<div class="header__scrim" aria-hidden="true"></div>' +
      '<div class="header__glass" aria-hidden="true"></div>' +
      '<div class="header__progress" aria-hidden="true"><span class="header__progress-mask"><span class="header__progress-fill"></span></span></div>' +
      '<div class="header__inner">' + logoHtml(c, true, '') + navHtml + actions + '</div>' +
      menu;
    el.__headerNav = nav;
  }

  /* ---------- поведение ---------- */
  function init(el) {
    var q = function (sel) { return el.querySelector(sel); };
    var qa = function (sel) { return Array.prototype.slice.call(el.querySelectorAll(sel)); };
    var mm = function (query) { return win.matchMedia ? win.matchMedia(query) : { matches: false }; };

    var s = st = {
      el: el,
      data: el.__headerNav || [],
      offs: [], timers: [], raf: 0, liveRaf: 0, fitRaf: 0,
      overDark: false, solid: null, hidden: false, menuOpen: false, moreOpen: false,
      lastY: win.pageYOffset || 0, atBottom: false,
      activeIdx: -1, hoverIdx: null, overflow: {}, spy: [], io: null, ro: null, spyLock: 0,
      pill: { l: 0, r: 0, tl: 0, tr: 0, t: 0, raf: 0, visible: false },
      mqDesk: mm('(min-width:1180px)'),
      mqHide: mm('(max-width:900px), (max-height:520px)'),
      mqHover: mm('(hover:hover)'),
      progMask: q('.header__progress-mask'), progFill: q('.header__progress-fill'),
      nav: q('.header__nav'), list: q('.header__list'),
      items: qa('.header__list > .header__item:not(.header__more)'),
      links: qa('.header__list > .header__item > a.header__link'),
      more: q('.header__more'), moreBtn: q('.header__more-btn'), morePanel: q('.header__more-panel'), moreItems: qa('.header__more-panel > li'),
      pillEl: q('.header__pill'), pillM: q('.header__pill-m'), pillR: q('.header__pill-r'),
      obscured: [],
      burger: q('.header__inner [data-header-toggle]'),
      menu: q('.header__menu'), menuScroll: q('.header__menu-scroll'), menuClose: q('.header__menu-close')
    };

    function listen(target, type, fn, opts) {
      if (!target) return;
      target.addEventListener(type, fn, opts);
      s.offs.push(function () { target.removeEventListener(type, fn, opts); });
    }
    function later(fn, ms) { var id = setTimeout(fn, ms); s.timers.push(id); return id; }
    function alive() { return st === s; }

    /* ---- режим: над тёмным первым экраном шапка прозрачная, иначе сразу «стекло» + отступ ---- */
    function detectOverDark() {
      var main = doc.getElementById('main');
      if (!main) return false;
      for (var i = 0; i < main.children.length; i++) {
        var k = main.children[i];
        if (k.hidden) continue;
        return k.classList.contains('section--dark');
      }
      return false;
    }
    function applyMode() {
      s.overDark = detectOverDark();
      doc.body.classList.toggle('header-offset', !s.overDark);
      tick();
    }

    /* ---- прокрутка: полоса прогресса, «стекло», скрытие на телефоне ---- */
    function setSolid(v) {
      if (s.solid === v) return;
      s.solid = v;
      el.classList.toggle('header--solid', v);
      el.classList.toggle('header--top', !v);
    }
    function setHidden(v) {
      if (s.hidden === v) return;
      s.hidden = v;
      el.classList.toggle('header--hidden', v);
      if (v) closeMore();
    }
    function tick() {
      s.raf = 0;
      if (!alive()) return;
      var y = Math.max(0, win.pageYOffset || root.scrollTop || 0);
      var max = Math.max(0, root.scrollHeight - win.innerHeight);
      var p = max > 0 ? Math.min(1, y / max) : 0;
      if (s.progMask) {
        s.progMask.style.transform = 'translate3d(' + ((p - 1) * 100).toFixed(3) + '%,0,0)';
        s.progFill.style.transform = 'translate3d(' + ((1 - p) * 100).toFixed(3) + '%,0,0)';
      }
      setSolid(!s.overDark || y > SOLID_AFTER);

      var kb = doc.activeElement && el.contains(doc.activeElement) && focusVisible(doc.activeElement);
      if (s.menuOpen || kb || !s.mqHide.matches || y < 120) {
        setHidden(false);
        s.lastY = y;
      } else {
        var d = y - s.lastY;
        if (Math.abs(d) >= 8) { setHidden(d > 0); s.lastY = y; }
      }

      var bottom = max > 200 && y >= max - 2;
      if (bottom !== s.atBottom) { s.atBottom = bottom; updateActive(); }
      else if (!s.io && s.spy.length) updateActive();
    }
    function focusVisible(node) { try { return node.matches(':focus-visible'); } catch (e) { return true; } }
    function onScroll() { if (!s.raf) s.raf = requestAnimationFrame(tick); }

    /* ---- активный пункт (scrollspy) ---- */
    function setActive(idx) {
      if (idx === s.activeIdx) return;
      s.activeIdx = idx;
      qa('[data-nav]').forEach(function (a) {
        var on = Number(a.getAttribute('data-nav')) === idx;
        a.classList.toggle('is-active', on);
        if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
      });
      if (s.more) s.more.classList.toggle('has-active', idx > -1 && !!s.overflow[idx]);
      movePill(false);
    }
    function updateActive() {
      if (!alive() || !s.spy.length) return;
      var now = Date.now();
      if (now < s.spyLock) return;
      var line = win.innerHeight * SPY_LINE, vh = win.innerHeight;
      var best = -1, bestTop = -Infinity, low = -1, lowTop = -Infinity;
      s.spy.forEach(function (o) {
        if (o.el.hidden || !o.el.isConnected) return;
        var top = o.el.getBoundingClientRect().top;
        if (top <= line && top > bestTop) { bestTop = top; best = o.i; }
        if (top < vh - 48 && top > lowTop) { lowTop = top; low = o.i; }
      });
      if (s.atBottom && low > -1) best = low;        // конец страницы: последний видимый раздел
      setActive(best);
    }
    function setupSpy() {
      if (s.io) { s.io.disconnect(); s.io = null; }
      s.spy = [];
      s.data.forEach(function (n, i) {
        if (!n.hash) return;
        var t = doc.getElementById(n.hash);
        if (t && !el.contains(t)) s.spy.push({ i: i, el: t });
      });
      if (!s.spy.length) { setActive(-1); return; }
      if ('IntersectionObserver' in win) {
        var pct = Math.round(SPY_LINE * 100);
        s.io = new IntersectionObserver(function () { updateActive(); }, { rootMargin: '-' + pct + '% 0px -' + (100 - pct) + '% 0px', threshold: 0 });
        s.spy.forEach(function (o) { s.io.observe(o.el); });
      }
      updateActive();
    }
    function lockSpy(idx) {
      setActive(idx);                                 // сразу подсветить выбранный пункт
      s.spyLock = Date.now() + 1100;                  // и не дёргать пилюлю, пока страница едет к разделу
      later(function () { if (alive()) { s.spyLock = 0; updateActive(); } }, 1150);
    }

    /* ---- «жидкая» пилюля: передний край летит быстрее заднего ---- */
    function pillNode() {
      if (!s.pillEl || !s.mqDesk.matches) return null;
      if (s.hoverIdx === 'more') return s.more && !s.more.hidden ? s.more : null;
      var idx = s.hoverIdx !== null ? s.hoverIdx : s.activeIdx;
      if (idx === null || idx < 0 || !s.items[idx]) return null;
      if (s.overflow[idx]) return s.more && !s.more.hidden ? s.more : null;
      return s.items[idx];
    }
    function drawPill() {
      var p = s.pill, w = Math.max(PILL_MIN, p.r - p.l);
      var stretch = Math.max(0, w - (p.tr - p.tl));
      var sy = 1 - Math.min(0.22, stretch / 420);
      s.pillEl.style.transform = 'translate3d(' + p.l.toFixed(2) + 'px,0,0) scaleY(' + sy.toFixed(3) + ')';
      s.pillM.style.transform = 'translate3d(' + (PILL_CAP - PILL_LAP) + 'px,0,0) scaleX(' + ((w - 2 * (PILL_CAP - PILL_LAP)) / 100).toFixed(4) + ')';
      s.pillR.style.transform = 'translate3d(' + (w - PILL_CAP).toFixed(2) + 'px,0,0)';
    }
    function pillFrame(t) {
      var p = s.pill;
      p.raf = 0;
      if (!alive()) return;
      var dt = Math.min(0.05, Math.max(0.001, (t - p.t) / 1000));
      p.t = t;
      var right = (p.tl + p.tr) > (p.l + p.r);
      var fast = 1 - Math.exp(-dt * 19), slow = 1 - Math.exp(-dt * 8.5);
      p.l += (p.tl - p.l) * (right ? slow : fast);
      p.r += (p.tr - p.r) * (right ? fast : slow);
      if (Math.abs(p.tl - p.l) < 0.35 && Math.abs(p.tr - p.r) < 0.35) { p.l = p.tl; p.r = p.tr; drawPill(); return; }
      drawPill();
      p.raf = requestAnimationFrame(pillFrame);
    }
    function movePill(snap) {
      if (!s.pillEl) return;
      var p = s.pill, node = pillNode();
      if (!node) { s.pillEl.classList.remove('is-on'); p.visible = false; return; }
      var l = node.offsetLeft, r = l + node.offsetWidth;
      if (r - l < PILL_MIN) { var c = (l + r) / 2; l = c - PILL_MIN / 2; r = c + PILL_MIN / 2; }
      p.tl = l; p.tr = r;
      if (snap || !p.visible || App.reducedMotion || doc.hidden) {
        if (p.raf) { cancelAnimationFrame(p.raf); p.raf = 0; }
        p.l = l; p.r = r; drawPill();
      } else if (!p.raf) {
        p.t = performance.now();
        p.raf = requestAnimationFrame(pillFrame);
      }
      p.visible = true;
      s.pillEl.classList.add('is-on');
    }

    /* ---- если пункты не помещаются, лишнее уходит в «Ещё» ---- */
    function fit() {
      s.fitRaf = 0;
      if (!alive() || !s.items.length || !s.nav) return;
      var i;
      for (i = 0; i < s.items.length; i++) s.items[i].hidden = false;
      s.more.hidden = true;
      var over = {}, any = false;
      if (s.mqDesk.matches) {
        var widths = s.items.map(function (li) { return li.offsetWidth; });
        var need = widths.reduce(function (a, b) { return a + b; }, 0);
        var avail = s.nav.clientWidth;
        if (need > avail) {
          s.more.hidden = false;
          var room = avail - s.more.offsetWidth, used = 0;
          for (i = 0; i < s.items.length; i++) {
            used += widths[i];
            if (used > room) { any = true; over[i] = true; s.items[i].hidden = true; }
          }
        }
      }
      s.overflow = over;
      s.moreItems.forEach(function (li, idx) { li.hidden = !over[idx]; });
      s.more.classList.toggle('has-active', s.activeIdx > -1 && !!over[s.activeIdx]);
      if (!any) closeMore();
      movePill(true);
    }
    function scheduleFit() { if (!s.fitRaf) s.fitRaf = requestAnimationFrame(fit); }

    /* ---- выпадающее «Ещё» ---- */
    function openMore() {
      if (s.moreOpen || !s.more || s.more.hidden) return;
      s.moreOpen = true;
      s.more.classList.add('is-open');
      s.morePanel.inert = false;
      s.moreBtn.setAttribute('aria-expanded', 'true');
    }
    function closeMore() {
      if (!s.moreOpen) return;
      s.moreOpen = false;
      s.more.classList.remove('is-open');
      s.morePanel.inert = true;
      s.moreBtn.setAttribute('aria-expanded', 'false');
    }

    /* ---- мобильное меню ---- */
    function focusables() {
      return Array.prototype.slice.call(s.menu.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        .filter(function (n) { return n.getClientRects().length > 0; });
    }
    function openMenu() {
      if (s.menuOpen || !s.menu) return;
      s.menuOpen = true;
      closeMore();
      setHidden(false);
      var r = s.burger.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var vw = win.innerWidth, vh = win.innerHeight;
      var rad = Math.ceil(Math.sqrt(Math.pow(Math.max(cx, vw - cx), 2) + Math.pow(Math.max(cy, vh - cy), 2))) + 32;
      s.menu.style.setProperty('--header-ox', cx.toFixed(1) + 'px');
      s.menu.style.setProperty('--header-oy', cy.toFixed(1) + 'px');
      s.menu.style.setProperty('--header-or', rad + 'px');
      s.menu.inert = false;
      s.menuScroll.scrollTop = 0;
      el.classList.add('header--menu-open');
      root.classList.add('header-lock');
      void s.menu.offsetWidth;                       // зафиксировать исходное состояние для перехода
      s.menu.classList.add('is-open');
      s.burger.setAttribute('aria-expanded', 'true');
      s.burger.setAttribute('aria-label', 'Закрыть меню');
      s.menuClose.focus({ preventScroll: true });
      s.obscured = [q('.header__inner')].concat(Array.from(doc.body.children).filter(function (node) {
        return node !== el && !node.matches('script, noscript') && !node.inert;
      }));
      s.obscured.forEach(function (node) { node.inert = true; });
    }
    function closeMenu(restoreFocus) {
      if (!s.menuOpen) return;
      s.menuOpen = false;
      s.menu.classList.remove('is-open');
      s.obscured.forEach(function (node) { node.inert = false; });
      s.obscured = [];
      s.menu.inert = true;
      el.classList.remove('header--menu-open');
      root.classList.remove('header-lock');
      s.burger.setAttribute('aria-expanded', 'false');
      s.burger.setAttribute('aria-label', 'Открыть меню');
      s.lastY = win.pageYOffset || 0;
      if (restoreFocus) { try { s.burger.focus({ preventScroll: true }); } catch (e) {} }
    }

    function focusSection(id) {
      var target = doc.getElementById(id);
      if (!target) return;
      var heading = target.querySelector('h1, h2') || target;
      if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      return target;
    }

    function toTop() {
      win.scrollTo({ top: 0, behavior: App.reducedMotion ? 'auto' : 'smooth' });
      if (location.hash) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    }

    /* ---- слушатели ---- */
    listen(el, 'click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var plain = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

      if (t.closest('[data-header-toggle]')) { if (s.menuOpen) closeMenu(true); else openMenu(); return; }
      if (t.closest('.header__more-btn')) { if (s.moreOpen) closeMore(); else openMore(); return; }

      if (t.closest('[data-header-home]') && plain) {
        e.preventDefault();
        closeMenu(false);
        focusSection('hero');
        toTop();
        return;
      }
      var link = t.closest('[data-nav]');
      if (link && plain) {
        var idx = Number(link.getAttribute('data-nav'));
        closeMore();
        closeMenu(false);
        if (s.data[idx]) {
          e.preventDefault();
          lockSpy(idx);
          var item = s.data[idx], target = focusSection(item.hash);
          if (target) {
            if (location.hash !== item.href) history.pushState(null, '', item.href);
            target.scrollIntoView({ behavior: App.reducedMotion ? 'auto' : 'smooth' });
          }
        }
        return;
      }
      if (s.menuOpen && t.closest('a, [data-book]')) closeMenu(false);
    });

    if (s.list) {
      var hoverOn = function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var next = null;
        if (t.closest('.header__more')) next = 'more';
        else { var a = t.closest('a.header__link'); if (a) next = Number(a.getAttribute('data-nav')); }
        if (next !== null && next !== s.hoverIdx) { s.hoverIdx = next; movePill(false); }
      };
      var hoverOff = function () { if (s.hoverIdx !== null) { s.hoverIdx = null; movePill(false); } };
      if (s.mqHover.matches) {
        listen(s.list, 'mouseover', hoverOn);
        listen(s.list, 'mouseleave', hoverOff);
      }
      listen(s.list, 'focusin', function (e) { if (focusVisible(e.target)) hoverOn(e); });
      listen(s.list, 'focusout', function (e) { if (!s.list.contains(e.relatedTarget)) { hoverOff(); closeMore(); } });

      var moreTimer = 0;
      if (s.mqHover.matches) {
        listen(s.more, 'mouseenter', function () { clearTimeout(moreTimer); openMore(); });
        listen(s.more, 'mouseleave', function () { clearTimeout(moreTimer); moreTimer = later(function () { if (!s.morePanel.contains(doc.activeElement)) closeMore(); }, 180); });
      }
    }

    listen(doc, 'click', function (e) { if (s.moreOpen && s.more && !s.more.contains(e.target)) closeMore(); });
    listen(doc, 'keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (s.menuOpen) { e.preventDefault(); closeMenu(true); }
        else if (s.moreOpen) { closeMore(); try { s.moreBtn.focus(); } catch (err) {} }
        return;
      }
      if (e.key === 'Tab' && s.menuOpen) {          // ловушка фокуса
        var f = focusables();
        if (!f.length) { e.preventDefault(); return; }
        var first = f[0], last = f[f.length - 1], cur = doc.activeElement;
        if (!s.menu.contains(cur)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
      }
    });
    listen(el, 'focusin', function () { if (s.hidden) setHidden(false); });

    listen(win, 'scroll', onScroll, { passive: true });
    listen(win, 'resize', function () { onScroll(); scheduleFit(); }, { passive: true });
    listen(win, 'pageshow', onScroll);

    var onDesk = function () {
      if (s.mqDesk.matches && s.menuOpen) {
        closeMenu(false);
        q('.header__inner .header__logo').focus({ preventScroll: true });
      }
      scheduleFit();
    };
    if (s.mqDesk.addEventListener) listen(s.mqDesk, 'change', onDesk);
    else if (s.mqDesk.addListener) { s.mqDesk.addListener(onDesk); s.offs.push(function () { s.mqDesk.removeListener(onDesk); }); }

    if ('ResizeObserver' in win && s.nav) {
      s.ro = new ResizeObserver(scheduleFit);
      s.ro.observe(s.nav);
    }
    if (doc.fonts && doc.fonts.ready && doc.fonts.ready.then) doc.fonts.ready.then(function () { if (alive()) scheduleFit(); });

    s.offs.push(App.on('content:rendered', function () { applyMode(); setupSpy(); scheduleFit(); }));

    /* ---- первый проход ---- */
    applyMode();
    if (s.items.length) fit();
    setupSpy();

    if (!introPlayed) {
      introPlayed = true;
      if (!App.reducedMotion) {
        el.classList.add('header--intro');
        later(function () { el.classList.remove('header--intro'); }, 1600);
      }
    }
    /* переходы между состояниями включаем после первого кадра, чтобы не было анимации при загрузке */
    s.liveRaf = requestAnimationFrame(function () {
      s.liveRaf = requestAnimationFrame(function () { s.liveRaf = 0; if (alive()) el.classList.add('header--live'); });
    });

    s.closeMenu = closeMenu;
  }

  function destroy(el) {
    var s = st;
    if (!s) return;
    st = null;
    try { s.closeMenu(false); } catch (e) {}
    s.offs.forEach(function (off) { try { off(); } catch (e) {} });
    s.timers.forEach(clearTimeout);
    if (s.raf) cancelAnimationFrame(s.raf);
    if (s.fitRaf) cancelAnimationFrame(s.fitRaf);
    if (s.liveRaf) cancelAnimationFrame(s.liveRaf);
    if (s.pill.raf) cancelAnimationFrame(s.pill.raf);
    if (s.io) s.io.disconnect();
    if (s.ro) s.ro.disconnect();
    root.classList.remove('header-lock');
    if (doc.body) doc.body.classList.remove('header-offset');
    if (el) el.classList.remove('header--menu-open', 'header--hidden', 'header--live', 'header--intro');
  }

  App.registerSection('header', { render: render, init: init, destroy: destroy });
})();
