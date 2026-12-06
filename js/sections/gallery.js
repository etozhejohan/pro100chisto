/* =====================================================================
   ПРО100 ЧИСТО — секция «Фото и видео» (gallery).
   Содержимое: content.gallery {title, subtitle, photosTitle, videosTitle,
   photos[{src, caption}], videos[{src, poster, title}]}.
   Пустой src = заглушка. Свой лайтбокс для фото (FLIP из плитки),
   видео открывается в окне App.modal: сторонний плеер создаётся только по клику.
   Экспорт: window.P100Video.parse(src) (нужен и админ-панели, поэтому файл
   обязан работать без window.App).
   ===================================================================== */
(function () {
  'use strict';

  /* ================= 1. Разбор ссылки на видео (чистая функция) =================
     parseVideo(src) -> { kind:'file'|'iframe'|'link'|'empty', url, provider, label, vertical }
     file   : url = исходный путь (на сайте пропускается через App.url)
     iframe : url = адрес плеера для встраивания
     link   : url = внешняя ссылка (открывается в новой вкладке)
     empty  : пусто; если строка была, но не распознана, добавляется invalid:true */
  var VIDEO_LABELS = { file: 'Видеофайл', vk: 'VK Видео', rutube: 'Rutube', youtube: 'YouTube', link: 'Внешняя ссылка' };
  var VIDEO_FILE_RE = /\.(?:mp4|webm|mov|m4v)$/i;
  var VK_ID_RE = /(video|clip)(-?\d+)_(\d+)/;

  function vres(kind, url, provider, vertical) {
    return { kind: kind, url: url || '', provider: provider || '', label: VIDEO_LABELS[provider] || '', vertical: !!vertical };
  }
  function vbad() { var r = vres('empty', ''); r.invalid = true; return r; }
  function ytStart(q) {
    var t = q.get('start') || q.get('t') || '';
    var m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
    return t && m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }

  function parseVideo(src) {
    var s = String(src === null || src === undefined ? '' : src).trim();
    if (!s) return vres('empty', '');

    /* вставили код встраивания целиком: берём адрес из src */
    var fr = /<iframe[^>]*\ssrc\s*=\s*["']?([^"'\s>]+)/i.exec(s);
    if (fr) s = fr[1].replace(/&amp;/g, '&');
    if (/[<>"`]/.test(s)) return vbad();

    /* файл */
    var scheme = (/^([a-z][a-z0-9+-]*):/i.exec(s) || [])[1] || '';
    var isWeb = /^https?$/i.test(scheme);
    if (/^data:video\//i.test(s) || /^blob:/i.test(s)) return vres('file', s, 'file');
    if (/^(?:\.?\/)?uploads\//i.test(s)) return vres('file', s, 'file');
    var bareHost = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?\//i.test(s);
    if (!scheme && s.indexOf('//') !== 0 && !bareHost && VIDEO_FILE_RE.test(s.split(/[?#]/)[0])) {
      return vres('file', s, 'file');
    }

    /* ссылка */
    var href = s;
    if (/^\/\//.test(href)) href = 'https:' + href;
    else if (!scheme) {
      if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[\/?#:]|$)/i.test(href)) return vbad();
      href = 'https://' + href;
    } else if (!isWeb) return vbad();

    var u;
    try { u = new URL(href); } catch (e) { return vbad(); }
    var host = u.hostname.toLowerCase().replace(/^(?:www|m|mobile)\./, '');
    var path = u.pathname, q = u.searchParams, m;
    if (VIDEO_FILE_RE.test(path) && u.origin === window.location.origin) return vres('file', u.href, 'file');
    u.protocol = 'https:';

    if (/^(?:vk\.com|vk\.ru|vkvideo\.ru)$/.test(host)) {
      if (/^\/video_ext\.php$/i.test(path) && q.get('oid') && q.get('id')) return vres('iframe', 'https://vk.com/video_ext.php' + u.search, 'vk');
      m = VK_ID_RE.exec(q.get('z') || '') || VK_ID_RE.exec(path);
      if (m) return vres('iframe', 'https://vk.com/video_ext.php?oid=' + m[2] + '&id=' + m[3] + '&hd=2&autoplay=1', 'vk', m[1] === 'clip');
      return vres('link', u.href, 'link');
    }

    if (host === 'rutube.ru') {
      if (/^\/(?:play\/)?embed\/[0-9a-z]+/i.test(path)) return vres('iframe', 'https://rutube.ru' + path + u.search, 'rutube');
      m = /^\/(video|shorts)\/(?:private\/)?([0-9a-f]{16,})(?:\/|$)/i.exec(path);
      if (m) {
        var key = q.get('p');
        return vres('iframe', 'https://rutube.ru/play/embed/' + m[2] + (key ? '?p=' + encodeURIComponent(key) : ''), 'rutube', m[1].toLowerCase() === 'shorts');
      }
      return vres('link', u.href, 'link');
    }

    if (/^(?:youtube\.com|music\.youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(host)) {
      var id = '';
      if (host === 'youtu.be') id = path.split('/')[1] || '';
      else if ((m = /^\/(?:embed|shorts|live|v)\/([^\/?#]+)/.exec(path))) id = m[1];
      else if (/^\/watch\/?$/.test(path)) id = q.get('v') || '';
      if (id === 'videoseries' && q.get('list')) return vres('iframe', 'https://www.youtube-nocookie.com/embed/videoseries' + u.search, 'youtube');
      if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        var start = ytStart(q);
        return vres('iframe', 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0' + (start ? '&start=' + start : ''), 'youtube', /^\/shorts\//.test(path));
      }
      return vres('link', u.href, 'link');
    }

    return vres('link', u.href, 'link');
  }

  window.P100Video = { parse: parseVideo };

  var App = window.App;
  if (!App || !App.registerSection) return;          // файл подключён в админ-панели: нужен только разбор ссылок

  /* ================= 2. Мозаика: шаблоны плиток [ширина, высота] =================
     Каждый шаблон заполняет целое число рядов без дыр (при grid-auto-flow: dense).
     D: 4 колонки (от 640 px), M: 2 колонки (телефон). */
  var D = {
    1: [[4, 2]],
    2: [[2, 2], [2, 2]],
    3: [[2, 2], [1, 2], [1, 2]],
    4: [[2, 2], [1, 2], [1, 1], [1, 1]],
    5: [[2, 2], [1, 1], [1, 1], [1, 1], [1, 1]],
    6: [[2, 2], [1, 2], [1, 1], [1, 2], [2, 1], [1, 1]],
    7: [[2, 2], [1, 2], [1, 1], [1, 2], [1, 1], [1, 1], [1, 1]],
    8: [[2, 2], [1, 2], [1, 1], [1, 1], [1, 2], [1, 1], [2, 2], [1, 1]]
  };
  var D_ALT = [[1, 1], [1, 2], [2, 2], [1, 2], [1, 1], [2, 1]];
  var M = {
    1: [[2, 2]],
    2: [[1, 2], [1, 2]],
    3: [[2, 2], [1, 1], [1, 1]],
    4: [[2, 2], [1, 2], [1, 1], [1, 1]],
    5: [[2, 2], [1, 1], [1, 1], [1, 2], [1, 2]],
    6: [[2, 2], [1, 2], [1, 1], [1, 1], [1, 1], [1, 1]],
    7: [[2, 2], [1, 2], [1, 1], [1, 1], [1, 1], [1, 2], [1, 1]],
    8: [[2, 2], [1, 2], [1, 1], [1, 1], [1, 2], [1, 1], [2, 2], [1, 1]]
  };
  var M_ALT = [[1, 2], [1, 1], [1, 1], [2, 2], [1, 1], [1, 1]];

  /* длинный список режется на блоки по 6 (чередуя зеркальный вариант), хвост 3..8 берётся из таблицы */
  function spans(n, table, alt) {
    var out = [], k = 0;
    while (n > 8) { out = out.concat(k % 2 ? alt : table[6]); n -= 6; k++; }
    return n > 0 ? out.concat(table[n]) : out;
  }

  /* ================= 3. Состояние ================= */
  var st = { tab: null, offs: [], obs: [], timers: [], photos: [], videos: [], shown: 0, step: 12, lb: null, videoOpen: false };
  var esc = App.esc, icon = App.icon, qs = App.qs, qsa = App.qsa;
  var PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8.5 5.6v12.8a.9.9 0 0 0 1.37.77l10.2-6.4a.9.9 0 0 0 0-1.54L9.87 4.83A.9.9 0 0 0 8.5 5.6z" fill="currentColor"/></svg>';

  var VIDEO_BACKDROP = '<span class="gallery-ph gallery-ph--video gallery-video__canvas" aria-hidden="true"></span>';

  function trim(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function list(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    st.offs.push(function () { target.removeEventListener(type, fn, opts); });
  }
  function later(fn, ms) { var t = setTimeout(fn, ms); st.timers.push(t); return t; }

  /* ================= 4. Разметка ================= */
  function tileHtml(p, i, hidden) {
    var cap = trim(p.caption), src = trim(p.src);
    var h = '<li class="gallery-tile' + (src ? '' : ' gallery-tile--empty') + '" data-reveal="zoom" data-reveal-delay="' + (i % 6) * 80 + '"' +
      ' style="--i:' + (i % 12) + ';--reveal-delay:' + (i % 6) * 80 + 'ms"' + (hidden ? ' hidden' : '') + '><div class="gallery-tile__box">';
    if (src) {
      h += App.media(src, { alt: cap || 'Фото ' + (i + 1), cls: 'gallery-tile__img' }) +
        (cap ? '<span class="gallery-tile__cap">' + esc(cap) + '</span>' : '') +
        '<span class="gallery-tile__zoom" aria-hidden="true">' + icon('zoom-in') + '</span>' +
        '<button class="gallery-tile__open" type="button" data-gallery-photo="' + i + '" aria-label="' + esc('Открыть фото' + (cap ? ': ' + cap : '')) + '"></button>';
    } else {
      h += App.media('', { label: cap || 'Здесь будет фото', cls: 'gallery-ph' });
    }
    return h + '</div></li>';
  }

  function videoHtml(v, i) {
    var info = parseVideo(v.src), title = trim(v.title), poster = trim(v.poster);
    var empty = info.kind === 'empty', link = info.kind === 'link';
    var note = link ? icon('external') + '<span>Откроется в новой вкладке</span>' : (info.kind === 'iframe' && info.label ? '<span>' + esc(info.label) + '</span>' : '');
    var h = '<li class="gallery-video' + (empty ? ' gallery-video--empty' : '') + '" data-reveal="up" data-reveal-delay="' + (i % 6) * 80 + '"' +
      ' style="--i:' + (i % 12) + ';--reveal-delay:' + (i % 6) * 80 + 'ms"><div class="gallery-video__box">' +
      '<div class="gallery-video__media">' +
      (poster ? App.media(poster, { alt: '', cls: 'gallery-video__img' }) : VIDEO_BACKDROP) +
      (info.kind === 'file' && !poster ? '<video class="gallery-video__frame" muted playsinline preload="none" tabindex="-1" aria-hidden="true" data-gallery-frame="' + esc(App.url(info.url)) + '"></video>' : '') +
      '</div>' +
      (empty
        ? '<span class="gallery-video__availability">' + icon('video') + 'Видео ещё не добавлено</span>'
        : '<span class="gallery-video__play" aria-hidden="true">' + PLAY_SVG + '</span>') +
      (title || note ? '<div class="gallery-video__info">' +
        (title ? '<h3 class="gallery-video__title">' + esc(title) + '</h3>' : '') +
        (note ? '<p class="gallery-video__note">' + note + '</p>' : '') + '</div>' : '');
    if (link) {
      h += '<a class="gallery-video__open" href="' + esc(info.url) + '" target="_blank" rel="noopener" aria-label="' + esc('Открыть видео в новой вкладке' + (title ? ': ' + title : '')) + '"></a>';
    } else if (!empty) {
      h += '<button class="gallery-video__open" type="button" data-gallery-video="' + i + '" aria-label="' + esc('Смотреть видео' + (title ? ': ' + title : '')) + '"></button>';
    }
    return h + '</div></li>';
  }

  function render(el, content) {
    var g = content.gallery || {};
    var photos = st.photos = list(g.photos), videos = st.videos = list(g.videos);
    var empty = !photos.length && !videos.length;
    el.classList.add('gallery');
    el.classList.toggle('gallery--empty', empty);
    if (empty) { el.innerHTML = ''; return; }

    var both = photos.length > 0 && videos.length > 0;
    var tab = st.tab = both ? (st.tab === 'videos' ? 'videos' : 'photos') : (photos.length ? 'photos' : 'videos');
    var title = trim(g.title), sub = trim(g.subtitle);
    var tPhotos = trim(g.photosTitle) || 'Фото', tVideos = trim(g.videosTitle) || 'Видео';

    /* сколько плиток показать сразу: на телефоне 6, иначе 12 (остальное по кнопке) */
    st.step = window.matchMedia && window.matchMedia('(max-width: 639px)').matches ? 6 : 12;
    st.shown = photos.length <= st.step + 2 ? photos.length : st.step;

    var h = '<div class="gallery__decor" aria-hidden="true"><span class="gallery__bubble gallery__bubble--a"></span>' +
      '<span class="gallery__bubble gallery__bubble--b"></span><span class="gallery__bubble gallery__bubble--c"></span></div>' +
      '<div class="container gallery__inner"><div class="gallery__top">';
    if (title || sub) {
      h += '<div class="sec-head" data-reveal="up">' + (title ? '<h2 class="sec-title">' + esc(title) + '</h2>' : '') +
        (sub ? '<p class="sec-sub">' + esc(sub) + '</p>' : '') + '</div>';
    }
    if (both) {
      var photoCount = photos.filter(function (photo) { return trim(photo.src); }).length;
      var videoCount = videos.filter(function (video) { return parseVideo(video.src).kind !== 'empty'; }).length;
      h += '<div class="gallery__tabs" role="tablist" aria-label="' + esc(title || 'Фото и видео') + '" data-active="' + tab + '" data-reveal="up" data-reveal-delay="120">' +
        '<span class="gallery__tabs-pill" aria-hidden="true"></span>' +
        tabHtml('photos', tPhotos, photoCount, 'image', tab) + tabHtml('videos', tVideos, videoCount, 'video', tab) + '</div>';
    }
    h += '</div>';

    if (photos.length) {
      h += '<div class="gallery__panel" id="gallery-panel-photos"' + (both ? ' role="tabpanel" aria-labelledby="gallery-tab-photos"' : '') + (tab === 'photos' ? '' : ' hidden') + '>' +
        '<ul class="gallery-grid" aria-label="' + esc(tPhotos) + '">' +
        photos.map(function (p, i) { return tileHtml(p, i, i >= st.shown); }).join('') + '</ul>' +
        (st.shown < photos.length ? '<div class="gallery-more"><button class="btn btn--ghost gallery-more__btn" type="button" data-gallery-more data-ripple>' +
          icon('plus') + '<span data-gallery-more-text></span></button></div>' : '') + '</div>';
    }
    if (videos.length) {
      var n = videos.length;
      var mod = n === 1 ? ' gallery-videos--n1' : (n === 2 || n === 4 ? ' gallery-videos--n2' : (n % 3 === 0 ? ' gallery-videos--feature' : ''));
      h += '<div class="gallery__panel" id="gallery-panel-videos"' + (both ? ' role="tabpanel" aria-labelledby="gallery-tab-videos"' : '') + (tab === 'videos' ? '' : ' hidden') + '>' +
        '<ul class="gallery-videos' + mod + '" aria-label="' + esc(tVideos) + '">' + videos.map(videoHtml).join('') + '</ul>' +
        (n > 1 ? '<div class="gallery-strip" aria-hidden="true" style="--n:' + n + '"><span class="gallery-strip__thumb"></span></div>' : '') + '</div>';
    }
    el.innerHTML = h + '</div>';
    layoutGrid(el);
  }

  function tabHtml(id, label, count, ico, active) {
    var on = id === active;
    return '<button class="gallery__tab' + (on ? ' is-active' : '') + '" type="button" role="tab" id="gallery-tab-' + id + '" aria-controls="gallery-panel-' + id + '"' +
      ' aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-gallery-tab="' + id + '">' + icon(ico) +
      '<span>' + esc(label) + '</span>' + (count ? '<span class="gallery__tab-count">' + count + '</span>' : '') + '</button>';
  }

  /* размеры плиток для показанного количества + подпись кнопки «Показать ещё» */
  function layoutGrid(el) {
    var tiles = qsa('.gallery-tile', el), d = spans(st.shown, D, D_ALT), m = spans(st.shown, M, M_ALT);
    tiles.forEach(function (t, i) {
      if (i >= st.shown) return;
      t.style.setProperty('--dw', d[i][0]); t.style.setProperty('--dh', d[i][1]);
      t.style.setProperty('--mw', m[i][0]); t.style.setProperty('--mh', m[i][1]);
      t.classList.toggle('gallery-tile--lg', d[i][0] > 1 && d[i][1] > 1);
    });
    var more = qs('.gallery-more', el), text = qs('[data-gallery-more-text]', el), left = st.photos.length - st.shown;
    if (more) more.hidden = left <= 0;
    if (text && left > 0) text.textContent = 'Показать ещё ' + left + ' фото';
  }

  /* ================= 5. Поведение секции ================= */
  function setTab(el, name, focus) {
    var tabs = qs('.gallery__tabs', el);
    if (!tabs || st.tab === name) return;
    st.tab = name;
    tabs.setAttribute('data-active', name);
    qsa('.gallery__tab', tabs).forEach(function (b) {
      var active = b.getAttribute('data-gallery-tab') === name;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
      b.tabIndex = active ? 0 : -1;
      if (active && focus) b.focus();
    });
    var pill = qs('.gallery__tabs-pill', tabs);
    pill.classList.remove('is-flow-r', 'is-flow-l');
    void pill.offsetWidth;                                   // перезапуск анимации «перетекания»
    pill.classList.add(name === 'videos' ? 'is-flow-r' : 'is-flow-l');
    qsa('.gallery__panel', el).forEach(function (p) {
      var show = p.id === 'gallery-panel-' + name;
      p.hidden = !show;
      p.classList.remove('is-enter');
      if (!show) return;
      /* вкладку открыли вручную: плитки появляются своей ступенчатой анимацией, а не по прокрутке */
      p.classList.add('is-switched');
      qsa('[data-reveal]', p).forEach(function (n) { n.classList.add('is-in'); });
      void p.offsetWidth;
      p.classList.add('is-enter');
      later(function () { p.classList.remove('is-enter'); }, 1400);
    });
    updateStrip(el);
  }

  function showMore(el) {
    var tiles = qsa('.gallery-tile', el), from = st.shown, left = st.photos.length - from;
    if (left <= 0) return;
    st.shown = left <= st.step + 2 ? st.photos.length : from + st.step;
    tiles.slice(from, st.shown).forEach(function (t, k) {
      t.hidden = false;
      t.style.setProperty('--i', k);
      t.classList.add('is-in', 'gallery-tile--new');
    });
    layoutGrid(el);
    var first = tiles[from] && qs('.gallery-tile__open', tiles[from]);
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* полоска-указатель под лентой видео на телефоне */
  function updateStrip(el) {
    var sc = qs('.gallery-videos', el), thumb = qs('.gallery-strip__thumb', el);
    if (!sc || !thumb) return;
    var max = sc.scrollWidth - sc.clientWidth, n = st.videos.length;
    var p = max > 0 ? Math.min(1, Math.max(0, sc.scrollLeft / max)) : 0;
    thumb.style.transform = 'translateX(' + (p * (n - 1) * 100).toFixed(2) + '%)';
  }

  function init(el) {
    if (el.classList.contains('gallery--empty')) return;

    on(el, 'click', function (e) {
      var t = e.target.closest('[data-gallery-tab],[data-gallery-photo],[data-gallery-video],[data-gallery-more]');
      if (!t || !el.contains(t)) return;
      if (t.hasAttribute('data-gallery-tab')) setTab(el, t.getAttribute('data-gallery-tab'));
      else if (t.hasAttribute('data-gallery-more')) showMore(el);
      else if (t.hasAttribute('data-gallery-photo')) openPhoto(el, t);
      else openVideo(st.videos[+t.getAttribute('data-gallery-video')]);
    });

    on(el, 'keydown', function (e) {
      var t = e.target.closest && e.target.closest('.gallery__tab');
      if (!t) return;
      var next = e.key === 'ArrowRight' || e.key === 'End' ? 'videos' : (e.key === 'ArrowLeft' || e.key === 'Home' ? 'photos' : '');
      if (next) { e.preventDefault(); setTab(el, next, true); qs('#gallery-tab-' + next, el).focus(); }
    });

    /* битая картинка: вместо значка ошибки показываем заглушку */
    on(el, 'error', function (e) {
      var img = e.target, box;
      if (!img || img.tagName !== 'IMG') return;
      if ((box = img.closest('.gallery-tile__box'))) {
        var cap = qs('.gallery-tile__cap', box);
        box.parentNode.classList.add('gallery-tile--empty');
        box.innerHTML = App.media('', { label: cap ? cap.textContent : 'Фото недоступно', cls: 'gallery-ph' });
      } else if ((box = img.closest('.gallery-video__media'))) {
        box.innerHTML = VIDEO_BACKDROP;
      }
    }, true);

    var sc = qs('.gallery-videos', el), raf = 0;
    if (sc && qs('.gallery-strip', el)) {
      on(sc, 'scroll', function () {
        if (raf) return;
        raf = requestAnimationFrame(function () { raf = 0; updateStrip(el); });
      }, { passive: true });
      st.offs.push(function () { cancelAnimationFrame(raf); });
    }

    if ('IntersectionObserver' in window) {
      /* бесконечные анимации (перелив заглушек, пульс кнопок) идут только пока секция на экране */
      if (!App.reducedMotion) {
        var live = new IntersectionObserver(function (en) { el.classList.toggle('is-live', en[en.length - 1].isIntersecting); }, { rootMargin: '80px 0px' });
        live.observe(el); st.obs.push(live);
      }
      /* загруженный ролик без обложки: первым кадром становится сам ролик (только метаданные, только рядом с экраном) */
      var frames = qsa('[data-gallery-frame]', el);
      if (frames.length) {
        var lazy = new IntersectionObserver(function (en) {
          en.forEach(function (x) {
            if (!x.isIntersecting) return;
            var v = x.target, url = v.getAttribute('data-gallery-frame');
            lazy.unobserve(v);
            v.addEventListener('loadeddata', function () { v.classList.add('is-ready'); });
            v.preload = 'metadata';
            v.src = /^(?:data|blob):/i.test(url) || url.indexOf('#') > -1 ? url : url + '#t=0.1';
          });
        }, { rootMargin: '200px 0px' });
        frames.forEach(function (v) { lazy.observe(v); });
        st.obs.push(lazy);
      }
    } else if (!App.reducedMotion) {
      el.classList.add('is-live');
    }
  }

  function destroy(el) {
    st.offs.splice(0).forEach(function (off) { try { off(); } catch (e) {} });
    st.obs.splice(0).forEach(function (o) { o.disconnect(); });
    st.timers.splice(0).forEach(clearTimeout);
    lbClose(true);
    if (st.videoOpen) App.modal.close();
    if (el) el.classList.remove('is-live');
  }

  /* ================= 6. Видео в окне ================= */
  function openVideo(v) {
    if (!v) return;
    var info = parseVideo(v.src), title = trim(v.title) || 'Видео';
    if (info.kind === 'empty') return;
    if (info.kind === 'link') { window.open(info.url, '_blank', 'noopener'); return; }

    var box = document.createElement('div'), player, modal;
    box.className = 'gallery-player' + (info.vertical ? ' gallery-player--vertical' : '');
    if (info.kind === 'file') {
      player = document.createElement('video');
      player.controls = true; player.autoplay = true; player.playsInline = true;
      player.setAttribute('playsinline', '');
      if (trim(v.poster)) player.poster = App.url(trim(v.poster));
      player.addEventListener('loadedmetadata', function () {
        if (!player.videoWidth || !player.videoHeight || !modal) return;
        var ratio = player.videoWidth / player.videoHeight;
        box.style.aspectRatio = player.videoWidth + ' / ' + player.videoHeight;
        if (ratio < 1.6) qs('.modal__dialog', modal).style.width = 'min(100%, 960px, calc((100dvh - 120px) * ' + ratio.toFixed(4) + '))';
      });
      player.addEventListener('error', function () {
        box.innerHTML = '<p class="gallery-player__err">' + icon('alert') + '<span>Не удалось загрузить видео. Попробуйте позже.</span></p>';
      });
      player.src = App.url(info.url);
    } else {
      player = document.createElement('iframe');
      player.title = title;
      player.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
      player.setAttribute('allowfullscreen', '');
      player.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      player.src = info.url;                                 // запрос к стороннему сервису уходит только сейчас, по клику
    }
    player.className = 'gallery-player__media';
    box.appendChild(player);

    st.videoOpen = true;
    modal = App.modal.open({
      size: 'lg', cls: 'gallery-video-modal' + (info.vertical ? ' gallery-video-modal--vertical' : ''), title: title, node: box,
      onClose: function () {
        st.videoOpen = false;
        if (player.tagName === 'VIDEO') { try { player.pause(); player.removeAttribute('src'); player.load(); } catch (e) {} }
        box.textContent = '';                                // плеер удаляется из DOM: звук и загрузка останавливаются сразу
      }
    });
  }

  /* ================= 7. Лайтбокс для фото ================= */
  var imgCache = {};
  function loadImg(url) {
    if (imgCache[url]) return imgCache[url];
    return (imgCache[url] = new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { res({ w: im.naturalWidth || 1, h: im.naturalHeight || 1 }); };
      im.onerror = function () { delete imgCache[url]; rej(new Error('img')); };
      im.src = url;
    }));
  }
  function easeOut(p) { return 1 - Math.pow(1 - p, 4); }
  function easeInOut(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function mix(a, b, p) { return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, w: a.w + (b.w - a.w) * p, h: a.h + (b.h - a.h) * p }; }
  function rectOf(node) { var r = node.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }

  /* анимация на rAF: меняем только transform/opacity */
  function tween(ms, step, done) {
    var t0 = null, id = 0, dead = false;
    if (App.reducedMotion || ms <= 0) { step(1); if (done) done(); return { stop: function () {} }; }
    function frame(t) {
      if (dead) return;
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / ms);
      step(p);
      if (p < 1) id = requestAnimationFrame(frame); else if (done) done();
    }
    id = requestAnimationFrame(frame);
    return { stop: function () { dead = true; cancelAnimationFrame(id); } };
  }

  function lockScroll(lock) {
    var b = document.body;
    if (lock) {
      var bar = window.innerWidth - document.documentElement.clientWidth;
      b.classList.add('is-locked');
      st.lockPad = bar > 0;
      if (st.lockPad) b.style.paddingRight = bar + 'px';     // страница не «прыгает», когда пропадает полоса прокрутки
    } else {
      b.classList.remove('is-locked');
      if (st.lockPad) b.style.paddingRight = '';
      st.lockPad = false;
    }
  }

  /* видимый прямоугольник плитки (или null, если плитка скрыта или вне экрана) */
  function tileRect(item) {
    var box = item.box;
    if (!box || !box.isConnected || box.offsetParent === null) return null;
    var r = rectOf(box);
    if (r.w < 2 || r.h < 2 || r.y + r.h < 0 || r.y > window.innerHeight || r.x + r.w < 0 || r.x > window.innerWidth) return null;
    return r;
  }

  /* рамка лайтбокса занимает прямоугольник R, картинка внутри кадрируется как object-fit: cover */
  function setFlip(lb, R) {
    var F = lb.fit, sx = R.w / F.w, sy = R.h / F.h, k = Math.max(sx, sy);
    lb.fig.style.transform = 'translate(' + (R.x - F.x) + 'px,' + (R.y - F.y) + 'px) scale(' + sx + ',' + sy + ')';
    lb.img.style.transform = 'scale(' + k / sx + ',' + k / sy + ')';
    lb.fig.style.borderRadius = lb.radius / sx + 'px / ' + lb.radius / sy + 'px';
  }
  function clearFlip(lb) { lb.fig.style.transform = ''; lb.img.style.transform = ''; lb.fig.style.borderRadius = ''; }

  function lbLayout() {
    var lb = st.lb;
    if (!lb || !lb.nat) return;
    var s = lb.stage.getBoundingClientRect();
    var k = Math.min(s.width / lb.nat.w, s.height / lb.nat.h, 1.5);
    var w = Math.max(1, Math.round(lb.nat.w * k)), h = Math.max(1, Math.round(lb.nat.h * k));
    lb.fit = { x: Math.round(s.left + (s.width - w) / 2), y: Math.round(s.top + (s.height - h) / 2), w: w, h: h };
    lb.fig.style.left = lb.fit.x + 'px'; lb.fig.style.top = lb.fit.y + 'px';
    lb.fig.style.width = w + 'px'; lb.fig.style.height = h + 'px';
  }

  function openPhoto(el, btn) {
    if (st.lb) return;
    var buttons = qsa('[data-gallery-photo]', el);
    var items = buttons.map(function (b) {
      var p = st.photos[+b.getAttribute('data-gallery-photo')] || {}, box = b.closest('.gallery-tile__box'), cap = trim(p.caption);
      return { src: App.url(trim(p.src)), caption: cap, alt: cap || 'Фото', btn: b, box: box, img: qs('img', box) };
    });
    var index = Math.max(0, buttons.indexOf(btn));
    if (items.length) lbOpen(items, index);
  }

  function lbOpen(items, index) {
    var d = document.createElement('div'), n = items.length;
    d.className = 'gallery-lb' + (n < 2 ? ' gallery-lb--single' : '');
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Просмотр фото'); d.tabIndex = -1;
    d.innerHTML = '<div class="gallery-lb__backdrop"></div><div class="gallery-lb__stage"></div>' +
      '<figure class="gallery-lb__fig"><img class="gallery-lb__img" alt="" draggable="false"></figure>' +
      '<span class="gallery-lb__spin" aria-hidden="true"></span>' +
      '<p class="gallery-lb__err">' + icon('alert') + '<span>Не удалось загрузить фото</span></p>' +
      '<div class="gallery-lb__bar"><span class="gallery-lb__count" aria-live="polite"></span>' +
      '<button class="gallery-lb__btn gallery-lb__close" type="button" aria-label="Закрыть">' + icon('close') + '</button></div>' +
      '<button class="gallery-lb__btn gallery-lb__nav gallery-lb__nav--prev" type="button" aria-label="Предыдущее фото">' + icon('chevron-left') + '</button>' +
      '<button class="gallery-lb__btn gallery-lb__nav gallery-lb__nav--next" type="button" aria-label="Следующее фото">' + icon('chevron-right') + '</button>' +
      '<p class="gallery-lb__cap"></p>';
    var lb = st.lb = {
      el: d, items: items, index: index, target: index, token: 0, anim: null, phase: '', closing: false, drag: null, dragged: false, pointers: 0,
      fit: null, nat: null, radius: 20, lastFocus: document.activeElement, offs: [], lifted: null,
      backdrop: qs('.gallery-lb__backdrop', d), stage: qs('.gallery-lb__stage', d), fig: qs('.gallery-lb__fig', d), img: qs('.gallery-lb__img', d),
      count: qs('.gallery-lb__count', d), cap: qs('.gallery-lb__cap', d), close: qs('.gallery-lb__close', d)
    };
    function bind(target, type, fn, opts) { target.addEventListener(type, fn, opts); lb.offs.push(function () { target.removeEventListener(type, fn, opts); }); }

    lockScroll(true);
    document.body.appendChild(d);
    lb.radius = parseFloat(getComputedStyle(lb.fig).borderTopLeftRadius) || 20;

    bind(d, 'click', function (e) {
      var t = e.target;
      if (t.closest('.gallery-lb__close')) return lbClose();
      if (t.closest('.gallery-lb__nav--prev')) return lbGo(-1);
      if (t.closest('.gallery-lb__nav--next')) return lbGo(1);
      if (lb.dragged) { lb.dragged = false; return; }
      if (t.closest('.gallery-lb__fig,.gallery-lb__cap,.gallery-lb__bar')) return;
      lbClose();                                             // клик по фону
    });
    bind(document, 'keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); lbClose(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); lbGo(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); lbGo(1); }
      else if (e.key === 'Tab') {                            // ловушка фокуса
        var f = qsa('button', d).filter(function (b) { return b.offsetParent !== null; });
        var i = f.indexOf(document.activeElement);
        if (!f.length) { e.preventDefault(); d.focus(); }
        else if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
      }
    }, true);
    bind(document, 'focusin', function (e) { if (!d.contains(e.target)) lb.close.focus(); });
    bind(window, 'resize', function () { if (lb.closing) return; if (lb.anim) lb.anim.stop(); lb.phase = ''; lbLayout(); if (lb.fit) { clearFlip(lb); lb.fig.style.opacity = '1'; } });

    /* свайпы: влево/вправо листают, вниз закрывают */
    bind(d, 'pointerdown', function (e) {
      lb.pointers++;
      lb.dragged = false;
      if (lb.pointers > 1) { if (lb.drag && lb.drag.axis) dragBack(); lb.drag = null; return; }
      if (e.button || lb.closing || e.target.closest('button')) return;
      lb.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, axis: '', t: e.timeStamp };
    });
    bind(d, 'pointermove', function (e) {
      var g = lb.drag;
      if (!g || g.id !== e.pointerId || !lb.fit) return;
      g.dx = e.clientX - g.x; g.dy = e.clientY - g.y;
      if (!g.axis) {
        if (Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) return;
        g.axis = Math.abs(g.dx) > Math.abs(g.dy) ? 'x' : 'y';
        lb.dragged = true;
        if (lb.anim) lb.anim.stop();
        lb.phase = '';
        clearFlip(lb); lb.fig.style.opacity = '1';
        try { d.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (g.axis === 'x') {
        var dx = n < 2 ? g.dx * 0.25 : g.dx;
        lb.fig.style.transform = 'translate(' + dx + 'px,0)';
      } else {
        var dy = g.dy < 0 ? g.dy * 0.2 : g.dy;
        lb.fig.style.transform = 'translate(0,' + dy + 'px)';
        lb.backdrop.style.opacity = String(Math.max(0.35, 1 - Math.max(0, dy) / 420));
      }
    });
    function dragBack() {
      var g = lb.drag, x = g.axis === 'x' ? (n < 2 ? g.dx * 0.25 : g.dx) : 0, y = g.axis === 'y' ? (g.dy < 0 ? g.dy * 0.2 : g.dy) : 0;
      lb.backdrop.style.opacity = '';
      lb.anim = tween(260, function (p) { var e = 1 - easeOut(p); lb.fig.style.transform = 'translate(' + x * e + 'px,' + y * e + 'px)'; }, function () { lb.fig.style.transform = ''; });
    }
    function pointerEnd(e) {
      lb.pointers = Math.max(0, lb.pointers - 1);
      var g = lb.drag;
      if (!g || g.id !== e.pointerId) return;
      lb.drag = null;
      if (!g.axis) return;
      var speed = Math.abs(g.axis === 'x' ? g.dx : g.dy) / Math.max(1, e.timeStamp - g.t);
      if (g.axis === 'x' && n > 1 && e.type === 'pointerup' && (Math.abs(g.dx) > 70 || speed > 0.5)) lbGo(g.dx < 0 ? 1 : -1, g.dx);
      else if (g.axis === 'y' && e.type === 'pointerup' && (g.dy > 90 || (g.dy > 30 && speed > 0.6))) lbClose();
      else { lb.drag = g; dragBack(); lb.drag = null; }
    }
    bind(d, 'pointerup', pointerEnd);
    bind(d, 'pointercancel', pointerEnd);

    lbShow(index, 0, true);
    requestAnimationFrame(function () { if (st.lb === lb && !lb.closing) d.classList.add('is-open'); });
    try { lb.close.focus({ preventScroll: true }); } catch (e) {}
  }

  function lift(lb, item) {
    if (lb.lifted) lb.lifted.classList.remove('is-lifted');
    lb.lifted = item ? item.box : null;
    if (lb.lifted) lb.lifted.classList.add('is-lifted');
  }

  function lbShow(i, dir, first) {
    var lb = st.lb;
    if (!lb) return;
    var item = lb.items[i], n = lb.items.length, token = ++lb.token;
    lb.index = lb.target = i;
    lb.phase = 'load';
    lb.count.textContent = (i + 1) + ' из ' + n;
    lb.cap.textContent = item.caption;
    lb.cap.hidden = !item.caption;
    lb.el.classList.remove('is-error');
    var spin = setTimeout(function () { if (st.lb === lb && lb.token === token) lb.el.classList.add('is-loading'); }, 180);
    var known = item.img && item.img.isConnected && item.img.complete && item.img.naturalWidth
      ? Promise.resolve({ w: item.img.naturalWidth, h: item.img.naturalHeight }) : loadImg(item.src);

    known.then(function (nat) {
      clearTimeout(spin);
      if (st.lb !== lb || lb.token !== token || lb.closing) return;
      lb.el.classList.remove('is-loading');
      lb.nat = nat;
      lb.img.alt = item.alt;
      lb.img.src = item.src;
      lbLayout();
      clearFlip(lb);
      lb.phase = 'in';
      var from = first ? tileRect(item) : null, F = lb.fit;
      if (from) {
        /* FLIP: картинка «вырастает» из плитки */
        lift(lb, item);
        setFlip(lb, from);
        lb.fig.style.opacity = '1';
        lb.anim = tween(480, function (p) { setFlip(lb, mix(from, F, easeOut(p))); }, function () { clearFlip(lb); lift(lb, null); lb.phase = ''; });
      } else if (dir) {
        lb.fig.style.opacity = '0';
        lb.anim = tween(340, function (p) { var e = easeOut(p); lb.fig.style.transform = 'translate(' + dir * 80 * (1 - e) + 'px,0)'; lb.fig.style.opacity = String(Math.min(1, p * 2.2)); },
          function () { lb.fig.style.transform = ''; lb.fig.style.opacity = '1'; lb.phase = ''; });
      } else {
        var small = { x: F.x + F.w * 0.04, y: F.y + F.h * 0.04, w: F.w * 0.92, h: F.h * 0.92 };
        lb.anim = tween(360, function (p) { setFlip(lb, mix(small, F, easeOut(p))); lb.fig.style.opacity = String(Math.min(1, p * 2)); },
          function () { clearFlip(lb); lb.fig.style.opacity = '1'; lb.phase = ''; });
      }
      /* соседние фото загружаем заранее */
      if (n > 1) { loadImg(lb.items[(i + 1) % n].src).catch(function () {}); loadImg(lb.items[(i - 1 + n) % n].src).catch(function () {}); }
    }, function () {
      clearTimeout(spin);
      if (st.lb !== lb || lb.token !== token) return;
      lb.nat = lb.fit = null;
      lb.phase = '';
      lb.fig.style.opacity = '0';
      lb.el.classList.remove('is-loading');
      lb.el.classList.add('is-error');
    });
  }

  function lbGo(dir, fromX) {
    var lb = st.lb, n = lb ? lb.items.length : 0;
    if (!lb || lb.closing || n < 2) return;
    lb.target = (lb.target + dir + n) % n;
    lb.dir = dir;
    if (lb.phase === 'out') return;                          // уже уезжает: просто поменяли цель
    if (lb.anim) lb.anim.stop();
    lb.token++;
    lift(lb, null);
    if (!lb.fit) { lbShow(lb.target, dir); return; }
    var x0 = fromX || 0, o0 = parseFloat(lb.fig.style.opacity || '1') || 0;
    clearFlip(lb);
    lb.phase = 'out';
    lb.anim = tween(170, function (p) {
      lb.fig.style.transform = 'translate(' + (x0 - lb.dir * 90 * p) + 'px,0)';
      lb.fig.style.opacity = String(o0 * (1 - p));
    }, function () { lbShow(lb.target, lb.dir); });
  }

  function lbClose(instant) {
    var lb = st.lb;
    if (!lb || lb.closing) return;
    lb.closing = true;
    lb.token++;
    if (lb.anim) lb.anim.stop();
    lb.offs.splice(0).forEach(function (off) { off(); });
    lb.el.classList.remove('is-open', 'is-loading');
    lb.el.classList.add('is-closing');
    lb.backdrop.style.opacity = '';
    var item = lb.items[lb.index];

    function finish() {
      lift(lb, null);
      if (lb.el.parentNode) lb.el.parentNode.removeChild(lb.el);
      lockScroll(false);
      if (st.lb === lb) st.lb = null;
      var back = item && item.btn && item.btn.isConnected && item.btn.offsetParent !== null ? item.btn : lb.lastFocus;
      if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) {} }
    }
    if (instant) return finish();

    var to = lb.fit && !App.reducedMotion ? tileRect(item) : null;
    if (to) {
      var from = rectOf(lb.fig);
      lb.fig.style.opacity = '1';
      lift(lb, item);
      lb.anim = tween(360, function (p) { setFlip(lb, mix(from, to, easeInOut(p))); }, finish);   // обратно в плитку
    } else {
      var o0 = parseFloat(lb.fig.style.opacity || '1') || 0;
      lb.anim = tween(240, function (p) { lb.fig.style.opacity = String(o0 * (1 - p)); }, finish);
    }
  }

  App.registerSection('gallery', { render: render, init: init, destroy: destroy });
})();
