/* =====================================================================
   ПРО100 ЧИСТО — секция «Вопросы и ответы» (faq).
   Слева липкая колонка: шапка + карточка со ссылкой на каталог.
   Справа: живой поиск и аккордеон (открыт один вопрос).
   Данные: content.faq {title, subtitle, items[{q, a}]}.
   ===================================================================== */
(function () {
  'use strict';

  var App = window.App;
  if (!App) return;

  var STATE = '__faqState';        // служебное состояние на элементе секции
  var KEEP = '__faqKeep';          // что запомнить между перерисовками (открытый вопрос)
  var MIN_FOR_SEARCH = 5;          // поиск показываем, когда вопросов не меньше
  var MAX_LINE = 14;               // дальше строки ответа появляются одновременно

  var TICK = '<svg class="faq-item__tick" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg>';

  /* ---------- данные ---------- */
  function str(v) { return v === null || v === undefined ? '' : String(v); }

  function getItems(content) {
    var faq = (content && content.faq) || {};
    var list = Array.isArray(faq.items) ? faq.items : [];
    var out = [];
    list.forEach(function (it) {
      var q = str(it && it.q).trim();
      if (!q) return;
      out.push({ q: q, a: str(it && it.a).trim() });
    });
    return out;
  }

  /* ---------- поиск: нормализация, диапазоны совпадений, подсветка ---------- */
  function norm(s) { return str(s).toLowerCase().replace(/ё/g, 'е'); }

  function findRanges(text, terms) {
    var low = norm(text), out = [];
    if (!terms.length || low.length !== text.length) return out;
    terms.forEach(function (t) {
      var i = 0;
      while ((i = low.indexOf(t, i)) > -1) { out.push([i, i + t.length]); i += t.length; }
    });
    if (out.length < 2) return out;
    out.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [out[0]];
    for (var k = 1; k < out.length; k++) {
      var last = merged[merged.length - 1];
      if (out[k][0] <= last[1]) last[1] = Math.max(last[1], out[k][1]); else merged.push(out[k]);
    }
    return merged;
  }

  /* HTML куска text[s..e) с <mark> на совпадениях */
  function slice(text, s, e, ranges, markCls) {
    var html = '', pos = s;
    for (var i = 0; i < ranges.length; i++) {
      var r = ranges[i];
      if (r[1] <= s) continue;
      if (r[0] >= e) break;
      var a = Math.max(r[0], s), b = Math.min(r[1], e);
      html += App.esc(text.slice(pos, a)) + '<mark class="faq-mark' + (markCls || '') + '">' + App.esc(text.slice(a, b)) + '</mark>';
      pos = b;
    }
    return html + App.esc(text.slice(pos, e));
  }

  function questionHTML(text, ranges) { return slice(text, 0, text.length, ranges); }

  /* Ответ. split=true: каждое слово в своём <span>, чтобы проявлять текст по строкам.
     Переводы строк сохраняются, как в App.nl2br. */
  function answerHTML(text, ranges, split) {
    if (!split) return slice(text, 0, text.length, ranges).replace(/\r\n|\n|\r/g, '<br>');
    var re = /(\r\n|\n|\r)|([ \t]+)|([^ \t\r\n]+)/g, m, html = '';
    while ((m = re.exec(text))) {
      var s = m.index, e = s + m[0].length;
      if (m[1]) html += '<br>';
      else if (m[2]) html += slice(text, s, e, ranges, ' faq-mark--gap');
      else html += '<span class="faq-w">' + slice(text, s, e, ranges) + '</span>';
    }
    return html;
  }

  /* ---------- декоративный знак вопроса из пузырей ---------- */
  function qmarkHTML() {
    var R = [7, 8.6, 6.6, 8, 9.2, 7, 8.6, 6.4, 8.2, 7.4, 8.6, 7];
    var pts = [], i, a;
    for (i = 0; i < 12; i++) {                         // дуга «крючка»
      a = (180 + i * 21.5) * Math.PI / 180;
      pts.push([50 + 30 * Math.cos(a), 44 + 30 * Math.sin(a), R[i]]);
    }
    pts.push([57, 78, 7.2], [51.5, 89, 7.8], [50, 101.5, 6.6]);   // ножка
    pts.push([50, 128, 10.5]);                                    // точка
    var big = pts.length;
    pts.push([11, 22, 3], [91, 19, 4], [95, 60, 2.6], [33, 72, 3], [71, 94, 3.6],
      [29, 110, 2.6], [69, 122, 3], [7, 62, 3.6], [85, 86, 2.4], [41, 5, 2.6], [30, 134, 3.2]);   // брызги
    var html = '';
    pts.forEach(function (p, n) {
      var x = (p[0] - p[2]).toFixed(2), y = ((p[1] - p[2]) / 150 * 100).toFixed(2), w = (p[2] * 2).toFixed(2);
      var dur = (5.2 + (n * 37 % 11) * 0.42).toFixed(2), delay = (-(n * 53 % 17) * 0.47).toFixed(2);
      var fy = -(5 + (n * 29 % 9)), fx = (n % 2 ? 1 : -1) * (2 + (n * 13 % 5));
      html += '<i class="faq__qb' + (n >= big ? ' faq__qb--sm' : '') + '" style="left:' + x + '%;top:' + y + '%;width:' + w +
        '%;--d:' + dur + 's;--t:' + delay + 's;--fx:' + fx + 'px;--fy:' + fy + 'px"></i>';
    });
    return html;
  }

  /* ---------- разметка ---------- */
  function helpHTML(id) {
    return '<aside class="faq-help" aria-labelledby="' + id + '-help" data-reveal="up" data-reveal-delay="140">' +
      '<span class="faq-help__deco" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
      '<div class="faq-help__intro">' +
      '<h3 class="faq-help__title" id="' + id + '-help">Подберите технику</h3>' +
      '<p class="faq-help__text">В каталоге описано, для каких поверхностей подходит каждый аппарат.</p></div>' +
      '<a class="btn btn--primary btn--block faq-help__btn" href="#catalog">' +
      App.icon('chevron-right') + '<span>Открыть каталог</span></a></aside>';
  }

  function itemHTML(it, i, id, open) {
    var qid = id + '-q' + i, aid = id + '-a' + i;
    var answer = it.a ? App.nl2br(it.a) : '';
    return '<div class="faq-item' + (open ? ' is-open' : '') + '" data-faq-item="' + i + '" data-reveal="up" data-reveal-delay="' + Math.min(i * 70, 560) + '">' +
      '<span class="faq-item__bar" aria-hidden="true"></span>' +
      '<h3 class="faq-item__head">' +
      '<button class="faq-item__btn" type="button" id="' + qid + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + aid + '">' +
      '<span class="faq-item__mark" aria-hidden="true"><span class="faq-item__bub">?</span><span class="faq-item__burst"></span><span class="faq-item__done">' + TICK + '</span></span>' +
      '<span class="faq-item__label"><span class="faq-item__q" data-faq-q>' + App.esc(it.q) + '</span>' +
      '<span class="faq-item__hint" data-faq-hint hidden>' + App.icon('search') + 'Совпадение в ответе</span></span>' +
      '<span class="faq-item__sign" aria-hidden="true"></span>' +
      '</button></h3>' +
      '<div class="faq-item__panel" id="' + aid + '" role="region" aria-labelledby="' + qid + '" aria-hidden="' + (open ? 'false' : 'true') + '">' +
      '<div class="faq-item__clip"><div class="faq-item__a' + (it.a ? '' : ' faq-item__a--empty') + '" data-faq-a>' +
      (answer || 'Ответ пока не добавлен.') + '</div></div></div>' +
      '</div>';
  }

  function searchHTML(id, total) {
    return '<div class="faq-search" role="search" data-faq-search data-reveal="up">' +
      '<label class="visually-hidden" for="' + id + '-s">Найти вопрос</label>' +
      '<span class="faq-search__ico" aria-hidden="true">' + App.icon('search') + '</span>' +
      '<input class="input faq-search__input" id="' + id + '-s" type="search" placeholder="Найти вопрос" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-controls="' + id + '-list" data-faq-input>' +
      '<span class="faq-search__count" data-faq-count aria-hidden="true" hidden></span>' +
      '<button class="faq-search__clear" type="button" aria-label="Очистить поиск" data-faq-clear hidden>' + App.icon('close') + '</button>' +
      '<p class="visually-hidden" role="status" aria-live="polite" data-faq-status data-total="' + total + '"></p>' +
      '</div>';
  }

  function emptyHTML() {
    return '<div class="faq-empty" data-faq-empty hidden>' +
      '<span class="faq-empty__art" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<div class="faq-empty__body">' +
      '<p class="faq-empty__title">Ничего не нашлось</p>' +
      '<p class="faq-empty__text">Попробуйте другой запрос или вернитесь к списку вопросов.</p>' +
      '<div class="faq-empty__row">' +
      '<button class="btn btn--ghost faq-empty__reset" type="button" data-faq-reset>Сбросить поиск</button></div>' +
      '</div></div>';
  }

  /* ---------- render ---------- */
  function render(el, content) {
    var faq = (content && content.faq) || {};
    var items = getItems(content);
    var lay = null;
    (Array.isArray(content && content.layout) ? content.layout : []).forEach(function (l) { if (l && l.id === 'faq') lay = l; });

    if (!items.length) {                      // пустой список: секции нет
      el.innerHTML = '';
      el.hidden = true;
      el[KEEP] = null;
      return;
    }
    el.hidden = !!(lay && lay.enabled === false);

    var id = el.id || 'faq';
    var keep = el[KEEP];
    var open = keep && typeof keep.open === 'number' ? keep.open : 0;   // -1 = все закрыты
    if (open >= items.length) open = 0;
    el[KEEP] = null;

    var title = str(faq.title).trim() || 'Вопросы и ответы';
    var sub = str(faq.subtitle).trim();
    var list = '';
    items.forEach(function (it, i) { list += itemHTML(it, i, id, i === open); });

    el.innerHTML =
      '<div class="container faq__grid" data-faq data-faq-id="' + id + '">' +
      '<div class="faq__aside">' +
      '<div class="sec-head faq__head" data-reveal="up"><h2 class="sec-title">' + App.esc(title) + '</h2>' +
      (sub ? '<p class="sec-sub">' + App.nl2br(sub) + '</p>' : '') + '</div>' +
      '<div class="faq__helpwrap">' +
      '<div class="faq__qmark" aria-hidden="true" data-reveal="zoom" data-reveal-delay="220"><div class="faq__qmark-move" data-parallax="0.07"><div class="faq__qmark-in">' + qmarkHTML() + '</div></div></div>' +
      helpHTML(id) +
      '</div></div>' +
      '<div class="faq__main">' +
      (items.length >= MIN_FOR_SEARCH ? searchHTML(id, items.length) : '') +
      '<div class="faq-list" id="' + id + '-list" data-faq-list>' + list + '</div>' +
      emptyHTML() +
      '</div></div>';
  }

  /* ---------- init ---------- */
  function init(el, content) {
    var root = App.qs('[data-faq]', el);
    if (!root) return;

    var data = getItems(content);
    var list = App.qs('[data-faq-list]', root);
    var nodes = App.qsa('.faq-item', list);
    var input = App.qs('[data-faq-input]', root);
    var clearBtn = App.qs('[data-faq-clear]', root);
    var countEl = App.qs('[data-faq-count]', root);
    var statusEl = App.qs('[data-faq-status]', root);
    var searchBox = App.qs('[data-faq-search]', root);
    var emptyEl = App.qs('[data-faq-empty]', root);
    var split = !App.reducedMotion;
    var st = el[STATE] = { timers: {}, io: null, open: -1, query: '', before: -1 };

    nodes.forEach(function (n, i) { if (n.classList.contains('is-open')) st.open = i; });

    function btnOf(i) { return App.qs('.faq-item__btn', nodes[i]); }
    function ansOf(i) { return App.qs('[data-faq-a]', nodes[i]); }
    function later(key, fn, ms) { clearTimeout(st.timers[key]); st.timers[key] = setTimeout(fn, ms); }

    /* слова ответа получают номер своей строки: по нему считается задержка появления */
    function measure(i) {
      var words = nodes[i].querySelectorAll('.faq-w');
      if (!words.length) return;
      var tops = [], k;
      for (k = 0; k < words.length; k++) tops.push(words[k].offsetTop);
      var line = -1, last = -9999;
      for (k = 0; k < words.length; k++) {
        if (Math.abs(tops[k] - last) > 4) { line++; last = tops[k]; }
        words[k].style.setProperty('--l', Math.min(line, MAX_LINE));
      }
    }

    function paintAnswer(i, ranges) {
      var a = ansOf(i);
      if (!a || !data[i] || !data[i].a) return;
      a.innerHTML = answerHTML(data[i].a, ranges || [], split);
    }

    /* пузырь «лопается» */
    function pop(i) {
      if (App.reducedMotion) return;
      var n = nodes[i];
      n.classList.remove('is-popping');
      void n.offsetWidth;
      n.classList.add('is-popping');
      later('pop' + i, function () { n.classList.remove('is-popping'); }, 750);
    }

    function setState(i, on) {
      nodes[i].classList.toggle('is-open', on);
      btnOf(i).setAttribute('aria-expanded', on ? 'true' : 'false');
      App.qs('.faq-item__panel', nodes[i]).setAttribute('aria-hidden', on ? 'false' : 'true');
    }

    function open(i, opts) {
      opts = opts || {};
      if (i === st.open) return;
      if (st.open > -1) setState(st.open, false);
      st.open = i;
      if (i < 0) return;
      measure(i);
      setState(i, true);
      if (!opts.quiet) pop(i);
      if (!opts.noScroll) later('scroll', function () { keepInView(i); }, 540);
    }

    /* если закрывшийся выше вопрос «утянул» открытый под шапку, возвращаем его в поле зрения */
    function keepInView(i) {
      if (st.open !== i || !nodes[i] || nodes[i].hidden) return;
      var top = nodes[i].getBoundingClientRect().top;
      var head = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 76;
      if (top < head + 8) {
        window.scrollBy({ top: top - head - 16, behavior: App.reducedMotion ? 'auto' : 'smooth' });
      }
    }

    function visible() {
      var out = [];
      nodes.forEach(function (n, i) { if (!n.hidden) out.push(i); });
      return out;
    }

    function focusBtn(i) { var b = btnOf(i); if (b) b.focus(); }

    /* ---------- аккордеон: мышь и клавиатура ---------- */
    list.addEventListener('click', function (e) {
      var b = e.target.closest('.faq-item__btn');
      if (!b || !list.contains(b)) return;
      var i = nodes.indexOf(b.closest('.faq-item'));
      if (i < 0) return;
      open(i === st.open ? -1 : i);
    });

    list.addEventListener('keydown', function (e) {
      var b = e.target.closest && e.target.closest('.faq-item__btn');
      if (!b) return;
      var vis = visible(), cur = vis.indexOf(nodes.indexOf(b.closest('.faq-item'))), next = -1;
      if (e.key === 'ArrowDown') next = vis[(cur + 1) % vis.length];
      else if (e.key === 'ArrowUp') {
        if (cur === 0 && input) { e.preventDefault(); input.focus(); return; }
        next = vis[(cur - 1 + vis.length) % vis.length];
      }
      else if (e.key === 'Home') next = vis[0];
      else if (e.key === 'End') next = vis[vis.length - 1];
      else return;
      e.preventDefault();
      if (next !== undefined && next > -1) focusBtn(next);
    });

    /* ---------- живой поиск ---------- */
    function applySearch(raw) {
      var q = norm(raw).trim();
      if (clearBtn) clearBtn.hidden = !raw;
      if (q === st.query) return;
      var wasEmpty = !st.query;
      st.query = q;
      var terms = q ? q.split(/\s+/) : [];
      var shown = 0, firstShown = -1;

      nodes.forEach(function (n, i) {
        var d = data[i];
        var hay = norm(d.q + '\n' + d.a);
        var ok = terms.every(function (t) { return hay.indexOf(t) > -1; });
        var rq = ok ? findRanges(d.q, terms) : [];
        var ra = ok ? findRanges(d.a, terms) : [];
        var qEl = App.qs('[data-faq-q]', n), hint = App.qs('[data-faq-hint]', n);
        qEl.innerHTML = questionHTML(d.q, rq);
        paintAnswer(i, ra);
        if (hint) hint.hidden = !(ok && terms.length && !rq.length && ra.length);
        n.classList.add('is-in');                       // чтобы появление по прокрутке не прятало найденное
        if (ok) {
          if (n.hidden) {
            n.hidden = false;
            if (!App.reducedMotion) {
              n.classList.remove('faq-item--back'); void n.offsetWidth; n.classList.add('faq-item--back');
            }
          }
          if (firstShown < 0) firstShown = i;
          shown++;
        } else {
          n.hidden = true;
          n.classList.remove('faq-item--back');
        }
      });

      if (wasEmpty && terms.length) st.before = st.open;            // что было открыто до поиска
      if (terms.length && shown && (st.open < 0 || nodes[st.open].hidden)) open(firstShown, { noScroll: true });
      else if (st.open > -1 && nodes[st.open].hidden) { setState(st.open, false); st.open = -1; }
      if (!terms.length && !wasEmpty) open(st.before, { noScroll: true, quiet: true });

      if (emptyEl) emptyEl.hidden = !(terms.length && !shown);
      list.hidden = !!(terms.length && !shown);
      if (searchBox) searchBox.classList.toggle('is-active', !!terms.length);
      if (countEl) {
        countEl.hidden = !terms.length;
        countEl.textContent = shown + ' из ' + nodes.length;
        countEl.classList.toggle('is-none', !shown);
      }
      if (statusEl) {
        later('status', function () {
          statusEl.textContent = !terms.length ? (wasEmpty ? '' : 'Показаны все вопросы.') :
            shown ? ((shown % 10 === 1 && shown % 100 !== 11 ? 'Нашёлся ' : 'Нашлось ') + shown + ' ' + App.plural(shown, 'вопрос', 'вопроса', 'вопросов') + '.') :
              'Ничего не нашлось.';
        }, 350);
      }
    }

    function resetSearch(focus) {
      if (!input) return;
      input.value = '';
      applySearch('');
      if (focus) input.focus();
    }

    if (input) {
      input.addEventListener('input', function () { applySearch(input.value); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); resetSearch(false); }
        else if (e.key === 'ArrowDown' || e.key === 'Enter') {
          var vis = visible();
          e.preventDefault();
          if (vis.length) focusBtn(vis[0]);
        }
      });
    }
    if (clearBtn) clearBtn.addEventListener('click', function () { resetSearch(true); });
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-faq-reset]')) resetSearch(true);
    });

    /* ---------- слова ответа для построчного появления ---------- */
    if (split) {
      nodes.forEach(function (n, i) { paintAnswer(i, []); });
      if (st.open > -1) measure(st.open);
    }

    /* ---------- пузыри плавают, только пока секция на экране ---------- */
    if (!App.reducedMotion && 'IntersectionObserver' in window) {
      st.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { root.classList.toggle('is-live', en.isIntersecting); });
      }, { rootMargin: '80px 0px' });
      st.io.observe(el);
    }
  }

  /* ---------- destroy ---------- */
  function destroy(el) {
    var st = el[STATE];
    if (!st) return;
    Object.keys(st.timers).forEach(function (k) { clearTimeout(st.timers[k]); });
    if (st.io) st.io.disconnect();
    el[KEEP] = { open: st.open };
    el[STATE] = null;
  }

  App.registerSection('faq', { render: render, init: init, destroy: destroy });
})();
