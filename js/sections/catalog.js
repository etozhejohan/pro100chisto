/* =====================================================================
   ПРО100 ЧИСТО — секция «Каталог техники» (агент catalog).
   Карточки техники, фильтр по категориям (FLIP), окно «Подробнее».
   Все тексты берутся из content.catalog, цены по срокам считаются из
   content.calculator.discounts.
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App) return;

  var EASE_OUT = 'cubic-bezier(.22,1,.36,1)';
  var EASE_IN_OUT = 'cubic-bezier(.65,0,.35,1)';
  var MINUS = '−';

  /* ---------- мелкие помощники ---------- */
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function isSvg(src) { return /\.svg(?:[?#].*)?$/i.test(src) || /^data:image\/svg/i.test(src); }
  function badgeClass(badge) { return /хит|топ|популярн|выбор/i.test(badge) ? 'chip--coral' : 'chip--sun'; }
  function priceOf(item) { var n = Number(item.priceDay); return isFinite(n) && n > 0 ? Math.round(n) : 0; }

  /* скидки из калькулятора: по возрастанию срока, без повторов и мусора */
  function discountTiers(content) {
    var raw = (content.calculator && content.calculator.discounts) || [];
    var byFrom = {};
    (Array.isArray(raw) ? raw : []).forEach(function (d) {
      if (!d) return;
      var from = Math.round(Number(d.fromDays)), pct = Number(d.percent);
      if (!(from > 1) || !(pct > 0) || !(pct < 100)) return;
      if (!byFrom[from] || byFrom[from] < pct) byFrom[from] = pct;
    });
    return Object.keys(byFrom).map(function (k) { return { from: Number(k), pct: byFrom[k] }; })
      .sort(function (a, b) { return a.from - b.from; });
  }
  function fmtPct(p) { return String(Math.round(p * 10) / 10).replace('.', ','); }

  function calculatorEnabled(content) {
    var layout = content.layout;
    if (!Array.isArray(layout)) return true;
    for (var i = 0; i < layout.length; i++) if (layout[i] && layout[i].id === 'calculator') return layout[i].enabled !== false;
    return true;
  }

  /* ---------- зона иллюстрации (общая для карточки и окна) ---------- */
  function mediaHtml(item) {
    return App.media(str(item.image), { alt: str(item.name), label: 'Фото техники', cls: 'catalog-stage__img' });
  }
  function stageKind(item) {
    var src = str(item.image);
    return !src ? 'empty' : (isSvg(src) ? 'svg' : 'photo');
  }
  function stageHtml(item, cls, attrs, extra) {
    return '<div class="catalog-stage catalog-stage--' + stageKind(item) + (cls ? ' ' + cls : '') + '"' + (attrs || '') + '>' +
      '<span class="catalog-stage__disc" aria-hidden="true"></span>' +
      '<span class="catalog-stage__spot" aria-hidden="true"></span>' +
      '<span class="catalog-fizz catalog-fizz--back" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<div class="catalog-stage__pic">' + mediaHtml(item) + '</div>' +
      '<span class="catalog-fizz catalog-fizz--front" aria-hidden="true"><i></i><i></i></span>' +
      (extra || '') +
      '</div>';
  }
  /* картинка не загрузилась (файл удалили или ещё не нарисовали): ставим заглушку */
  function swapBroken(img) {
    var stage = img.closest && img.closest('.catalog-stage');
    var pic = img.parentNode;
    if (!stage || !pic) return;
    pic.innerHTML = App.media('', { alt: img.getAttribute('alt') || '', label: 'Фото техники', cls: 'catalog-stage__img' });
    stage.classList.remove('catalog-stage--svg', 'catalog-stage--photo');
    stage.classList.add('catalog-stage--empty');
  }

  /* ---------- карточка ---------- */
  function cardHtml(item, i, catIndex) {
    var esc = App.esc;
    var id = str(item.id);
    var name = str(item.name) || 'Техника';
    var busy = item.available === false;
    var price = priceOf(item);
    var badge = str(item.badge);
    var deposit = str(item.deposit);
    var short = str(item.short);
    var category = str(item.category);
    var titleId = 'catalog-item-' + i;
    var bookItem = id ? ' data-book-item="' + esc(id) + '"' : '';

    var mark = busy
      ? '<span class="chip catalog-card__badge catalog-card__badge--busy">' + App.icon('clock') + 'Сейчас занята</span>'
      : (badge ? '<span class="chip ' + badgeClass(badge) + ' catalog-card__badge">' + esc(badge) + '</span>' : '');

    var mainBtn = busy
      ? '<button type="button" class="btn catalog-card__btn catalog-card__btn--wait" data-book' + bookItem + ' data-book-source="catalog" data-ripple>Узнать, когда освободится</button>'
      : '<button type="button" class="btn btn--primary catalog-card__btn catalog-card__btn--main" data-book' + bookItem + ' data-book-source="catalog" data-ripple>Выбрать для примера<span class="visually-hidden">: ' + esc(name) + '</span></button>';

    return '<li class="catalog__cell" data-cat="' + catIndex + '" data-reveal="up" data-reveal-delay="' + ((i % 3) * 90) + '">' +
      '<article class="catalog-card' + (busy ? ' catalog-card--busy' : '') + '" data-tilt aria-labelledby="' + titleId + '">' +
        stageHtml(item, 'catalog-card__stage', ' data-catalog-more="' + i + '"', mark) +
        '<div class="catalog-card__body">' +
          (category ? '<p class="catalog-card__cat">' + esc(category) + '</p>' : '') +
          '<h3 class="catalog-card__name" id="' + titleId + '">' + esc(name) + '</h3>' +
          (short ? '<p class="catalog-card__short">' + esc(short) + '</p>' : '') +
          '<div class="catalog-card__buy">' +
            '<p class="catalog-card__price">' +
              (price
                ? '<span class="price catalog-card__sum">' + App.fmtPrice(price) + '</span> <span class="catalog-card__per">за сутки</span>'
                : '<span class="price catalog-card__sum catalog-card__sum--ask">Без примера цены</span>') +
            '</p>' +
            (deposit ? '<p class="catalog-card__deposit">' + App.icon('shield') + '<span>' + esc(deposit) + '</span></p>' : '') +
          '</div>' +
          '<div class="catalog-card__actions">' + mainBtn +
            '<button type="button" class="btn btn--ghost catalog-card__btn" data-catalog-more="' + i + '" aria-haspopup="dialog">Подробнее<span class="visually-hidden">: ' + esc(name) + '</span></button>' +
          '</div>' +
        '</div>' +
        '<span class="catalog-card__sheen" aria-hidden="true"></span>' +
      '</article>' +
    '</li>';
  }

  /* ---------- фильтр ---------- */
  function filterHtml(cats, counts, total) {
    var esc = App.esc;
    var chips = [{ key: 'all', label: 'Вся техника', n: total }].concat(cats.map(function (c, i) { return { key: String(i), label: c, n: counts[i] }; }));
    var inner = function (c) { return '<span class="catalog-filter__label">' + esc(c.label) + '</span><span class="catalog-filter__n">' + c.n + '</span>'; };
    return '<div class="catalog-filter" role="group" aria-label="Категории техники" data-reveal="up" data-reveal-delay="80">' +
      '<div class="catalog-filter__track">' +
        chips.map(function (c, i) {
          return '<button type="button" class="catalog-filter__chip' + (i === 0 ? ' is-active' : '') + '" data-catalog-filter="' + c.key + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' + inner(c) + '</button>';
        }).join('') +
        '<div class="catalog-filter__ink" aria-hidden="true">' +
          chips.map(function (c) { return '<span class="catalog-filter__chip">' + inner(c) + '</span>'; }).join('') +
        '</div>' +
      '</div>' +
      '<p class="visually-hidden" aria-live="polite" data-catalog-status></p>' +
    '</div>';
  }

  /* ---------- окно «Подробнее» ---------- */
  function modalHtml(item, content) {
    var esc = App.esc;
    var id = str(item.id);
    var name = str(item.name) || 'Техника';
    var busy = item.available === false;
    var price = priceOf(item);
    var category = str(item.category);
    var description = str(item.description) || str(item.short);
    var deposit = str(item.deposit);
    var features = (Array.isArray(item.features) ? item.features : []).map(str).filter(Boolean);
    var tiers = price ? discountTiers(content) : [];
    var bookItem = id ? ' data-book-item="' + esc(id) + '"' : '';
    var maxPct = tiers.reduce(function (m, t) { return Math.max(m, t.pct); }, 0);

    var rates = '';
    if (price) {
      rates = '<section class="catalog-modal__block" aria-labelledby="catalog-modal-rates">' +
        '<h4 class="catalog-modal__label" id="catalog-modal-rates">Пример цен по срокам</h4>' +
        '<table class="catalog-rates">' +
          '<thead class="visually-hidden"><tr><th scope="col">Срок аренды</th><th scope="col">Цена в сутки</th><th scope="col">Скидка</th></tr></thead>' +
          '<tbody>' +
            '<tr class="catalog-rates__row"><th scope="row" class="catalog-rates__term">1 сутки</th>' +
              '<td class="catalog-rates__price"><b class="price">' + App.fmtPrice(price) + '</b> в сутки</td>' +
              '<td class="catalog-rates__off"></td></tr>' +
            tiers.map(function (t) {
              var p = Math.round(price * (1 - t.pct / 100));
              return '<tr class="catalog-rates__row"><th scope="row" class="catalog-rates__term">от ' + t.from + ' суток</th>' +
                '<td class="catalog-rates__price"><b class="price">' + App.fmtPrice(p) + '</b> в сутки</td>' +
                '<td class="catalog-rates__off"><span class="catalog-rates__pct' + (t.pct === maxPct ? ' catalog-rates__pct--best' : '') + '">' + MINUS + fmtPct(t.pct) + '%</span></td></tr>';
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</section>';
    }

    var cta = busy
      ? '<button type="button" class="btn btn--primary catalog-modal__btn" data-book' + bookItem + ' data-book-source="catalog-modal" data-ripple>Узнать, когда освободится</button>'
      : '<button type="button" class="btn btn--primary catalog-modal__btn" data-book' + bookItem + ' data-book-source="catalog-modal" data-ripple>Выбрать для примера</button>';

    return '<div class="catalog-modal__grid">' +
        stageHtml(item, 'catalog-modal__stage' + (busy ? ' catalog-modal__stage--busy' : '')) +
        '<div class="catalog-modal__info">' +
          '<div class="catalog-modal__tags">' +
            (category ? '<span class="chip">' + esc(category) + '</span>' : '') +
            (busy ? '<span class="chip catalog-modal__busy">' + App.icon('clock') + 'Сейчас занята</span>' : '') +
          '</div>' +
          '<h3 class="catalog-modal__name" id="catalog-modal-title">' + esc(name) + '</h3>' +
          (description ? '<p class="catalog-modal__text">' + App.nl2br(description) + '</p>' : '') +
          (features.length
            ? '<section class="catalog-modal__block" aria-labelledby="catalog-modal-kit">' +
                '<h4 class="catalog-modal__label" id="catalog-modal-kit">В комплекте</h4>' +
                '<ul class="catalog-modal__features">' +
                  features.map(function (f) { return '<li class="catalog-modal__feature"><span class="catalog-modal__tick">' + App.icon('check') + '</span><span>' + esc(f) + '</span></li>'; }).join('') +
                '</ul>' +
              '</section>'
            : '') +
          rates +
        '</div>' +
        (deposit
          ? '<p class="catalog-modal__deposit">' + App.icon('shield') + '<span><span class="catalog-modal__deposit-label">Залог</span>' + esc(deposit) + '</span></p>'
          : '') +
      '</div>' +
      '<div class="catalog-modal__bar">' +
        '<p class="catalog-modal__price">' +
          (price
            ? '<span class="price catalog-modal__sum">' + App.fmtPrice(price) + '</span> <span class="catalog-modal__per">за сутки</span>'
            : '<span class="price catalog-modal__sum catalog-modal__sum--ask">Без примера цены</span>') +
        '</p>' +
        '<div class="catalog-modal__actions">' +
          (price && calculatorEnabled(content) ? '<a class="link catalog-modal__calc" href="#calculator" data-catalog-jump>Рассчитать стоимость</a>' : '') +
          cta +
        '</div>' +
      '</div>';
  }

  function openModal(st, item, content) {
    var m = App.modal.open({
      size: 'lg', cls: 'catalog-modal', html: modalHtml(item, content),
      onClose: function () { if (st.modal === m) st.modal = null; }
    });
    st.modal = m;
    if (!m) return;
    m.setAttribute('aria-labelledby', 'catalog-modal-title');
    var img = App.qs('.catalog-stage__img', m);
    if (img && img.tagName === 'IMG') img.addEventListener('error', function () { swapBroken(img); });
    /* ссылка на калькулятор: сначала закрыть окно, дальше сработает обычный переход по якорю */
    m.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-catalog-jump]')) App.modal.close();
    });
  }

  /* ---------- FLIP-перестроение сетки ---------- */
  function clearCellStyle(cell) {
    var s = cell.style;
    s.position = s.left = s.top = s.width = s.height = s.pointerEvents = s.zIndex = '';
  }
  function stopAnims(st) {
    st.anims.forEach(function (a) { a.onfinish = null; try { a.cancel(); } catch (e) {} });
    st.anims = [];
    st.cells.forEach(function (c) { if (c.el.style.position) clearCellStyle(c.el); });
  }
  /* карточки, которые ещё не проявились при прокрутке, показываем сразу, чтобы не спорить с перестроением */
  function settleReveal(st) {
    if (!document.documentElement.classList.contains('fx-ready')) return;
    var touched = [];
    st.cells.forEach(function (c) {
      if (c.el.classList.contains('is-in')) return;
      c.el.style.transition = 'none';
      c.el.classList.add('is-in');
      touched.push(c.el);
    });
    if (st.foot && !st.foot.classList.contains('is-in')) { st.foot.style.transition = 'none'; st.foot.classList.add('is-in'); touched.push(st.foot); }
    if (!touched.length) return;
    void st.grid.offsetWidth;
    touched.forEach(function (n) { n.style.transition = ''; });
  }

  function applyFilter(st, key, animate) {
    var cells = st.cells;
    var want = function (c) { return key === 'all' || c.cat === key; };
    var canAnimate = animate && !App.reducedMotion && typeof st.grid.animate === 'function';

    var first = null, footFirst = null;
    if (canAnimate) {
      first = cells.map(function (c) { return c.el.hidden ? null : c.el.getBoundingClientRect(); });
      footFirst = st.foot ? st.foot.getBoundingClientRect() : null;
    }
    stopAnims(st);

    var shown = cells.filter(want).length;
    if (st.status) st.status.textContent = 'Показано: ' + shown + ' ' + App.plural(shown, 'аппарат', 'аппарата', 'аппаратов');

    if (!canAnimate) { cells.forEach(function (c) { c.el.hidden = !want(c); }); return; }

    settleReveal(st);

    var staying = [], leaving = [], entering = [];
    cells.forEach(function (c, i) {
      var visible = !c.el.hidden, need = want(c);
      if (visible && need) staying.push({ el: c.el, from: first[i] });
      else if (visible && !need) leaving.push(c.el);
      else if (!visible && need) entering.push(c.el);
    });

    /* уходящие карточки вынимаем из потока на их же месте */
    var boxes = leaving.map(function (n) { return { l: n.offsetLeft, t: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight }; });
    leaving.forEach(function (n, i) {
      var s = n.style, b = boxes[i];
      s.position = 'absolute'; s.left = b.l + 'px'; s.top = b.t + 'px'; s.width = b.w + 'px'; s.height = b.h + 'px';
      s.pointerEvents = 'none'; s.zIndex = '0';
    });
    entering.forEach(function (n) { n.hidden = false; });

    var push = function (a) { st.anims.push(a); return a; };

    staying.forEach(function (s) {
      var last = s.el.getBoundingClientRect();
      var dx = s.from.left - last.left, dy = s.from.top - last.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      push(s.el.animate(
        [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(0,0)' }],
        { duration: 620, easing: EASE_OUT }
      ));
    });
    entering.forEach(function (n, i) {
      push(n.animate(
        [{ opacity: 0, transform: 'scale(.84)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 520, delay: 140 + i * 60, easing: EASE_OUT, fill: 'backwards' }
      ));
    });
    leaving.forEach(function (n) {
      var a = push(n.animate(
        [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.7)' }],
        { duration: 300, easing: EASE_IN_OUT, fill: 'forwards' }
      ));
      a.onfinish = function () { n.hidden = true; clearCellStyle(n); try { a.cancel(); } catch (e) {} };
    });
    if (st.foot && footFirst) {
      var dy = footFirst.top - st.foot.getBoundingClientRect().top;
      if (Math.abs(dy) >= 1) push(st.foot.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }], { duration: 620, easing: EASE_OUT }));
    }
  }

  /* ---------- подложка активного чипа ---------- */
  function setInk(st, box) {
    st.ink.style.clipPath = st.ink.style.webkitClipPath =
      'inset(' + box.t + 'px ' + box.r + 'px ' + box.b + 'px ' + box.l + 'px round 999px)';
  }
  function movePill(st, instant) {
    var btn = st.active, track = st.track;
    if (!btn || !track) return;
    var box = {
      t: btn.offsetTop, l: btn.offsetLeft,
      r: track.clientWidth - btn.offsetLeft - btn.offsetWidth,
      b: track.clientHeight - btn.offsetTop - btn.offsetHeight
    };
    var prev = st.pill;
    st.pill = box;
    clearTimeout(st.pillTimer);
    if (instant || !prev || App.reducedMotion) {
      st.ink.style.transition = 'none';
      setInk(st, box);
      void st.ink.offsetWidth;
      st.ink.style.transition = '';
      return;
    }
    if (prev.t === box.t && prev.l !== box.l) {
      /* «перетекание»: сначала тянется передний край, потом подтягивается задний */
      var right = box.l > prev.l;
      setInk(st, { t: box.t, b: box.b, l: right ? prev.l : box.l, r: right ? box.r : prev.r });
      st.pillTimer = setTimeout(function () { setInk(st, box); }, 150);
    } else {
      setInk(st, box);
    }
  }
  function centerChip(st) {
    var sc = st.filter, btn = st.active;
    if (!sc || !btn || sc.scrollWidth <= sc.clientWidth + 1) return;
    var a = btn.getBoundingClientRect(), b = sc.getBoundingClientRect();
    var delta = (a.left + a.width / 2) - (b.left + b.width / 2);
    try { sc.scrollBy({ left: delta, behavior: App.reducedMotion ? 'auto' : 'smooth' }); } catch (e) { sc.scrollLeft += delta; }
  }

  /* ---------- секция ---------- */
  function listItems(content) {
    var items = content.catalog && content.catalog.items;
    return (Array.isArray(items) ? items : []).filter(function (it) { return it && typeof it === 'object'; });
  }

  function render(el, content) {
    var esc = App.esc;
    var cat = content.catalog || {};
    var items = listItems(content);
    var title = str(cat.title) || 'Техника в аренду';
    var subtitle = str(cat.subtitle);
    var note = str(cat.priceNote);

    var cats = [];
    items.forEach(function (it) { var c = str(it.category); if (c && cats.indexOf(c) === -1) cats.push(c); });
    var counts = cats.map(function (c) { return items.filter(function (it) { return str(it.category) === c; }).length; });

    var head = '<div class="sec-head" data-reveal="up">' +
      '<h2 class="sec-title">' + esc(title) + '</h2>' +
      (subtitle ? '<p class="sec-sub">' + esc(subtitle) + '</p>' : '') +
      '</div>';

    var decor = '<div class="catalog__decor" aria-hidden="true">' +
      '<span class="catalog-bubble catalog__decor-a" data-parallax="0.1"></span>' +
      '<span class="catalog-bubble catalog__decor-b" data-parallax="0.18"></span>' +
      '<span class="catalog-bubble catalog__decor-c" data-parallax="0.06"></span>' +
      '</div>';

    var body;
    if (!items.length) {
      body = '<div class="catalog-empty" data-reveal="up">' +
        '<div class="catalog-empty__art" aria-hidden="true">' +
          '<span class="catalog-bubble catalog-empty__b1"></span><span class="catalog-bubble catalog-empty__b2"></span><span class="catalog-bubble catalog-empty__b3"></span>' +
        '</div>' +
        '<h3 class="catalog-empty__title">Техника скоро появится</h3>' +
        '<p class="catalog-empty__text">В демонстрационном каталоге пока нет техники.</p>' +
        '<button type="button" class="btn btn--primary" data-book data-book-source="catalog" data-ripple>Пример бронирования</button>' +
      '</div>';
    } else {
      body = (cats.length > 1 ? filterHtml(cats, counts, items.length) : '') +
        '<ul class="catalog__grid">' +
          items.map(function (it, i) { return cardHtml(it, i, cats.indexOf(str(it.category))); }).join('') +
        '</ul>' +
        '<div class="catalog__foot" data-reveal="up">' +
          (note ? '<p class="catalog__note">' + App.icon('info') + '<span>' + esc(note) + '</span></p>' : '<span></span>') +
          (calculatorEnabled(content)
            ? '<a class="btn btn--dark catalog__calc" href="#calculator" data-magnetic data-ripple>' + App.icon('wallet') + 'Рассчитать стоимость</a>'
            : '') +
        '</div>';
    }

    el.innerHTML = '<div class="container"><div class="catalog">' + decor + head + body + '</div></div>';
  }

  function init(el, content) {
    var root = App.qs('.catalog', el);
    if (!root) return;
    var items = listItems(content);
    var grid = App.qs('.catalog__grid', root);

    var st = el.__catalog = {
      grid: grid,
      foot: App.qs('.catalog__foot', root),
      filter: App.qs('.catalog-filter', root),
      track: App.qs('.catalog-filter__track', root),
      ink: App.qs('.catalog-filter__ink', root),
      status: App.qs('[data-catalog-status]', root),
      cells: grid ? App.qsa('.catalog__cell', grid).map(function (n) { return { el: n, cat: n.getAttribute('data-cat') }; }) : [],
      active: App.qs('.catalog-filter__chip.is-active', root),
      anims: [], timers: [], pill: null, pillTimer: 0, ro: null, io: null, modal: null
    };

    /* слушатели висят на корне разметки: при повторном render он заменяется целиком */
    root.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.closest) return;
      var chip = t.closest('[data-catalog-filter]');
      if (chip) {
        if (chip === st.active) return;
        if (st.active) { st.active.classList.remove('is-active'); st.active.setAttribute('aria-pressed', 'false'); }
        chip.classList.add('is-active'); chip.setAttribute('aria-pressed', 'true');
        st.active = chip;
        movePill(st, false);
        centerChip(st);
        applyFilter(st, chip.getAttribute('data-catalog-filter'), true);
        return;
      }
      var more = t.closest('[data-catalog-more]');
      if (more) {
        var item = items[Number(more.getAttribute('data-catalog-more'))];
        if (item) openModal(st, item, content);
      }
    });
    root.addEventListener('error', function (e) {
      var t = e.target;
      if (t && t.tagName === 'IMG' && t.classList.contains('catalog-stage__img')) swapBroken(t);
    }, true);

    /* подложка фильтра следит за размерами чипов (шрифты, поворот экрана) */
    if (st.track && st.ink) {
      movePill(st, true);
      st.filter.classList.add('is-live');
      if (typeof ResizeObserver === 'function') {
        st.ro = new ResizeObserver(function () { movePill(st, true); });
        st.ro.observe(st.track);
        App.qsa('.catalog-filter__chip', st.track).forEach(function (n) { if (n.tagName === 'BUTTON') st.ro.observe(n); });
      }
    }

    /* один раз, когда карточка попала на экран: стайка пузырьков (видно и без наведения, на телефонах тоже) */
    if (!App.reducedMotion && typeof IntersectionObserver === 'function' && st.cells.length) {
      st.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var stage = en.target;
          st.io.unobserve(stage);
          var cell = stage.closest('.catalog__cell');
          var wait = 350 + (Number(cell && cell.getAttribute('data-reveal-delay')) || 0);
          st.timers.push(setTimeout(function () {
            stage.classList.add('is-puff');
            st.timers.push(setTimeout(function () { stage.classList.remove('is-puff'); }, 2600));
          }, wait));
        });
      }, { threshold: 0.6 });
      App.qsa('.catalog-card:not(.catalog-card--busy) .catalog-card__stage', root).forEach(function (n) { st.io.observe(n); });
    }
  }

  function destroy(el) {
    var st = el.__catalog;
    if (!st) return;
    st.anims.forEach(function (a) { a.onfinish = null; try { a.cancel(); } catch (e) {} });
    st.timers.forEach(clearTimeout);
    clearTimeout(st.pillTimer);
    if (st.ro) st.ro.disconnect();
    if (st.io) st.io.disconnect();
    if (st.modal) App.modal.close(true);
    el.__catalog = null;
  }

  App.registerSection('catalog', { render: render, init: init, destroy: destroy });
})();
