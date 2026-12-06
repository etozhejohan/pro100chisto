/* ПРО100 ЧИСТО — ядро демонстрационной витрины. */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var DEFAULTS = window.DEFAULT_CONTENT || {};
  var LS_NY = 'p100_demo_ny';

  var sections = {};
  var readyFns = [];
  var listeners = {};
  var isReady = false;

  /* ---------- утилиты ---------- */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return s === null || s === undefined ? '' : String(s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }
  function fmtNum(n) { n = Math.round(Number(n) || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function fmtPrice(n) { return fmtNum(n) + ' ₽'; }
  function plural(n, one, few, many) {
    n = Math.abs(n) % 100; var n1 = n % 10;
    if (n > 10 && n < 20) return many; if (n1 > 1 && n1 < 5) return few; if (n1 === 1) return one; return many;
  }
  function url(path) {
    if (!path) return '';
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(path)) return path;
    return path;
  }
  function qs(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function qsa(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /* ---------- иконки (набор в js/icons.js: window.P100_ICONS) ---------- */
  function icon(name, cls) {
    var set = window.P100_ICONS || {};
    var body = set[name] || '<circle cx="12" cy="12" r="8"/>';
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  /* ---------- медиа: картинка или заглушка ---------- */
  function media(src, opts) {
    opts = opts || {};
    if (src) {
      return '<img class="media-img' + (opts.cls ? ' ' + opts.cls : '') + '" src="' + esc(url(src)) + '" alt="' + esc(opts.alt || '') + '" loading="' + (opts.eager ? 'eager' : 'lazy') + '" decoding="async">';
    }
    var kind = opts.kind === 'video' ? 'video' : 'photo';
    return '<div class="ph ph--' + kind + (opts.cls ? ' ' + opts.cls : '') + '" role="img" aria-label="' + esc(opts.alt || opts.label || 'Заглушка') + '">' +
      icon(kind === 'video' ? 'play' : 'image') + '<span>' + esc(opts.label || (kind === 'video' ? 'Здесь будет видео' : 'Здесь будет фото')) + '</span></div>';
  }

  /* ---------- события ---------- */
  function on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); return function () { off(evt, fn); }; }
  function off(evt, fn) { var a = listeners[evt]; if (!a) return; var i = a.indexOf(fn); if (i > -1) a.splice(i, 1); }
  function emit(evt, data) {
    (listeners[evt] || []).slice().forEach(function (fn) { try { fn(data); } catch (e) { console.error('[event:' + evt + ']', e); } });
  }

  /* ---------- модальное окно ---------- */
  var modalEl = null, modalOnClose = null, lastFocus = null, modalBackground = [];
  function modalOpen(opts) {
    opts = opts || {};
    modalClose(true);
    lastFocus = doc.activeElement;
    modalEl = doc.createElement('div');
    modalEl.className = 'modal' + (opts.size ? ' modal--' + opts.size : '') + (opts.cls ? ' ' + opts.cls : '');
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    if (opts.title) modalEl.setAttribute('aria-label', opts.title);
    modalEl.innerHTML = '<div class="modal__backdrop" data-modal-close></div>' +
      '<div class="modal__dialog" tabindex="-1">' +
      '<button class="modal__close" type="button" data-modal-close aria-label="Закрыть">' + icon('close') + '</button>' +
      (opts.title ? '<h3 class="modal__title">' + esc(opts.title) + '</h3>' : '') +
      '<div class="modal__body"></div></div>';
    var body = qs('.modal__body', modalEl);
    if (opts.node) body.appendChild(opts.node); else body.innerHTML = opts.html || '';
    doc.body.appendChild(modalEl);
    modalBackground = qsa('.skip-link, #site-header, #main, #site-footer').filter(function (el) { return !el.inert; });
    modalBackground.forEach(function (el) { el.inert = true; });
    doc.body.classList.add('is-locked');
    modalOnClose = opts.onClose || null;
    modalEl.addEventListener('click', function (e) { if (e.target.closest('[data-modal-close]')) modalClose(); });
    var opened = modalEl;
    requestAnimationFrame(function () { if (modalEl === opened) { opened.classList.add('is-open'); qs('.modal__dialog', opened).focus(); } });
    emit('modal:open', { el: modalEl });
    return modalEl;
  }
  function modalClose(silent) {
    if (!modalEl) return;
    var el = modalEl, cb = modalOnClose; modalEl = null; modalOnClose = null;
    el.classList.remove('is-open');
    el.inert = true;
    modalBackground.forEach(function (node) { node.inert = false; });
    modalBackground = [];
    doc.body.classList.remove('is-locked');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 380);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    if (cb) { try { cb(); } catch (e) { console.error(e); } }
    if (!silent) emit('modal:close', {});
  }
  doc.addEventListener('keydown', function (e) {
    if (!modalEl) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      modalClose();
      return;
    }
    if (e.key !== 'Tab') return;
    var controls = qsa('button, a[href], input, select, textarea, [tabindex]', modalEl).filter(function (el) {
      return !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0;
    });
    var first = controls[0], last = controls[controls.length - 1];
    if (!first) { e.preventDefault(); return; }
    if (e.shiftKey && (doc.activeElement === first || controls.indexOf(doc.activeElement) < 0)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && doc.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  /* ---------- уведомления ---------- */
  function toast(msg, type) {
    var box = qs('.toasts');
    if (!box) { box = doc.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); doc.body.appendChild(box); }
    var t = doc.createElement('div');
    t.className = 'toast toast--' + (type || 'info');
    t.innerHTML = icon(type === 'err' ? 'alert' : type === 'ok' ? 'check' : 'info') + '<span>' + esc(msg) + '</span>';
    box.appendChild(t);
    setTimeout(function () { t.classList.add('is-out'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 320); }, 4200);
  }

  /* ---------- секции ---------- */
  function sectionEl(id) { return qs('[data-section="' + id + '"]'); }
  function renderSection(id) {
    var mod = sections[id], el = sectionEl(id);
    if (!mod || !el) return;
    try { if (el.__p100 && mod.destroy) mod.destroy(el); } catch (e) { console.error('[section:' + id + '] destroy', e); }
    try {
      mod.render(el, App.content, App);
      el.__p100 = true;
      if (mod.init) mod.init(el, App.content, App);
      el.classList.add('is-rendered');
      emit('section:rendered', { id: id, el: el });
    } catch (e) { console.error('[section:' + id + ']', e); }
  }
  function applyLayout() {
    var main = qs('#main'); var layout = App.content.layout;
    if (!main || !Array.isArray(layout)) return;
    layout.forEach(function (item) {
      var el = qs('[data-section="' + item.id + '"]', main);
      if (!el) return;
      main.appendChild(el);
      el.hidden = item.enabled === false;
    });
  }
  function renderAll() {
    applyLayout();
    applyHead();
    Object.keys(sections).forEach(renderSection);
    emit('content:rendered', { content: App.content });
  }
  function registerSection(id, mod) {
    sections[id] = mod;
    if (isReady) renderSection(id);
  }
  function applyHead() {
    var c = App.content;
    if (root.hasAttribute('data-keep-title')) return;
    if (c.seo && c.seo.title) doc.title = c.seo.title;
    var d = qs('meta[name="description"]'); if (d && c.seo && c.seo.description) d.setAttribute('content', c.seo.description);
  }

  function ready(fn) { if (isReady) { try { fn(App); } catch (e) { console.error(e); } } else readyFns.push(fn); }

  /* ---------- переход к примеру бронирования ---------- */
  function book(prefill) {
    var target = sectionEl('booking');
    if (!target || target.hidden) return;
    modalClose(true);
    App.bookingPrefill = prefill || {};
    emit('booking:prefill', App.bookingPrefill);
    if (location.hash !== '#booking') history.pushState(null, '', '#booking');
    var focusTarget = qs('[data-booking-focus]', target);
    if (focusTarget) focusTarget.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: App.reducedMotion ? 'instant' : 'smooth', block: 'start' });
  }
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-book]');
    if (!b) return;
    e.preventDefault();
    var p = {};
    if (b.getAttribute('data-book-item')) p.item = b.getAttribute('data-book-item');
    if (b.getAttribute('data-book-days')) p.days = Number(b.getAttribute('data-book-days'));
    if (b.getAttribute('data-book-source')) p.source = b.getAttribute('data-book-source');
    book(p);
  });

  /* ---------- новогодний режим (визуал в js/newyear.js) ---------- */
  var ny = {
    isOn: function () { return root.getAttribute('data-ny') === 'on'; },
    set: function (state, silent) {
      state = !!state;
      root.setAttribute('data-ny', state ? 'on' : 'off');
      if (!silent) { try { localStorage.setItem(LS_NY, state ? '1' : '0'); } catch (e) {} }
      emit('ny:change', { on: state });
    },
    toggle: function () { ny.set(!ny.isOn()); return ny.isOn(); }
  };

  /* ---------- публичный объект ---------- */
  var App = window.App = {
    content: DEFAULTS,
    reducedMotion: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
    isTouch: !!(window.matchMedia && window.matchMedia('(hover: none)').matches),
    bookingPrefill: null,
    registerSection: registerSection, renderSection: renderSection, renderAll: renderAll, ready: ready,
    on: on, off: off, emit: emit,
    esc: esc, nl2br: nl2br, fmtNum: fmtNum, fmtPrice: fmtPrice, plural: plural, url: url,
    qs: qs, qsa: qsa, uid: uid,
    icon: icon, media: media,
    modal: { open: modalOpen, close: modalClose },
    toast: toast, ny: ny, book: book,
    getItem: function (id) { var it = (App.content.catalog && App.content.catalog.items) || []; for (var i = 0; i < it.length; i++) if (it[i].id === id) return it[i]; return null; }
  };

  /* ---------- запуск ---------- */
  function boot() {
    var saved = null;
    try { saved = localStorage.getItem(LS_NY); } catch (e) {}
    var theme = (DEFAULTS.theme && DEFAULTS.theme.newYear) || {};
    ny.set(saved !== null ? saved === '1' : !!theme.enabledByDefault, true);
    isReady = true;
    root.classList.add('app-ready');
    renderAll();
    readyFns.splice(0).forEach(function (fn) { try { fn(App); } catch (e) { console.error(e); } });
    emit('app:ready', App);
    if (location.hash.length > 1) {
      var target = doc.getElementById(location.hash.slice(1));
      if (target) requestAnimationFrame(function () { target.scrollIntoView({ behavior: 'instant' }); });
    }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})();
