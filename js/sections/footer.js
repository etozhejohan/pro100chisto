/* ПРО100 ЧИСТО — подвал демонстрационной витрины. */
(function () {
  'use strict';

  var App = window.App;
  var sections = ['#catalog', '#cases', '#steps', '#calculator', '#faq', '#booking'];

  function render(el, content) {
    var brand = content.brand || {};
    var footer = content.footer || {};
    var name = brand.name || 'ПРО100 ЧИСТО';
    var esc = App.esc;
    var links = (content.nav || []).filter(function (link) {
      return sections.indexOf(link.href) !== -1;
    }).map(function (link) {
      return '<li><a class="footer__link" href="' + esc(link.href) + '">' + esc(link.label) + '</a></li>';
    }).join('');

    el.classList.add('footer', 'section--dark');
    el.innerHTML =
      '<svg class="footer__wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
        '<path class="footer__wave-back" d="M0 25C260 113 448 2 724 25s456 74 716 0v55H0Z"/>' +
        '<path class="footer__wave-front" d="M0 62C247 7 459 23 721 43s484 10 719-7v44H0Z"/>' +
      '</svg>' +
      '<div class="footer__body"><div class="container">' +
        '<div class="footer__grid">' +
          '<div class="footer__identity">' +
            '<a class="footer__brand" href="#hero"><span class="footer__logo">' + window.P100_LOGO_MARK +
            '</span><span class="footer__brand-name">' + esc(name) + '</span></a>' +
            '<p class="footer__about">' + esc(footer.text || 'Демонстрационная витрина аренды моющей техники.') + '</p>' +
          '</div>' +
          (links ? '<nav aria-label="Разделы в подвале"><ul class="footer__list">' + links + '</ul></nav>' : '') +
        '</div>' +
        '<div class="footer__bottom"><a class="footer__top" href="#hero">Наверх ' + App.icon('arrow-up') + '</a></div>' +
      '</div></div>';
  }

  App.registerSection('footer', { render: render });
})();
