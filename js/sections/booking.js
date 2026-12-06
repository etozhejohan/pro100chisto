/* ПРО100 ЧИСТО — демонстрация бронирования без отправки данных. */
(function () {
  'use strict';

  var App = window.App;
  var dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' });

  function daysLabel(days) {
    return days + ' ' + App.plural(days, 'сутки', 'суток', 'суток');
  }

  function render(el, content) {
    var options = content.booking || {};
    var items = (content.catalog || {}).items || [];
    var maxDays = Number((content.calculator || {}).maxDays) || 14;
    var esc = App.esc;
    var itemFields = items.map(function (item, index) {
      return '<label class="booking__option"><input type="checkbox" value="' + esc(item.id) + '"' +
        (index === 0 ? ' checked' : '') + '><span>' + esc(item.name) + '</span></label>';
    }).join('');
    var dayOptions = [];
    for (var days = 1; days <= maxDays; days += 1) {
      dayOptions.push('<option value="' + days + '">' + daysLabel(days) + '</option>');
    }

    el.innerHTML =
      '<div class="booking__container container"><div class="booking__grid">' +
        '<div class="booking__intro">' +
          '<div class="sec-head booking__head"><h2 class="sec-title" id="booking-title" tabindex="-1" data-booking-focus>' +
            esc(options.title || 'Пример бронирования') + '</h2><p class="sec-sub">' +
            esc(options.subtitle || 'Выберите технику, дату и срок, чтобы посмотреть пример бронирования.') +
          '</p></div>' +
          '<p class="booking__notice">' + App.icon('info') +
            '<span>В демоверсии бронь не создаётся. Выбранные параметры остаются на этой странице.</span></p>' +
        '</div>' +
        '<div class="booking__card">' +
          '<fieldset class="booking__equipment"><legend class="field__label">Техника</legend>' +
            (itemFields || '<p class="booking__empty">В каталоге пока нет техники для примера.</p>') +
          '</fieldset>' +
          '<p class="booking__error" role="status" data-booking-error></p>' +
          '<div class="booking__period">' +
            '<div class="field"><label class="field__label" for="booking-date">Дата начала (необязательно)</label>' +
              '<input class="input" type="date" id="booking-date"></div>' +
            '<div class="field"><label class="field__label" for="booking-days">Срок аренды</label>' +
              '<select class="select" id="booking-days">' + dayOptions.join('') + '</select></div>' +
          '</div>' +
          '<div class="booking__actions"><button type="button" class="btn btn--primary" data-booking-preview' +
            (items.length ? '' : ' disabled') + '>' + esc(options.button || 'Посмотреть пример') + '</button>' +
            '<a class="booking__calc" href="#calculator">К калькулятору ' + App.icon('arrow-right') + '</a></div>' +
          '<div class="booking__summary" data-booking-summary hidden>' +
            '<h3 tabindex="-1" data-booking-summary-title>Параметры примера</h3>' +
            '<dl><div><dt>Техника</dt><dd data-booking-summary-items></dd></div>' +
            '<div data-booking-summary-date-row hidden><dt>Дата начала</dt><dd data-booking-summary-date></dd></div>' +
            '<div><dt>Срок аренды</dt><dd data-booking-summary-days></dd></div>' +
            '<div data-booking-summary-extras-row hidden><dt>Опции из калькулятора</dt><dd data-booking-summary-extras></dd></div>' +
            '<div data-booking-summary-price-row hidden><dt>Пример стоимости</dt><dd data-booking-summary-price></dd></div></dl>' +
          '</div>' +
        '</div>' +
      '</div></div>';

    el.setAttribute('aria-labelledby', 'booking-title');
  }

  function init(el) {
    var fields = App.qsa('.booking__option input', el);
    if (!fields.length) return;

    var dayField = App.qs('#booking-days', el);
    var dateField = App.qs('#booking-date', el);
    var preview = App.qs('[data-booking-preview]', el);
    var error = App.qs('[data-booking-error]', el);
    var summary = App.qs('[data-booking-summary]', el);
    var quote = null;

    function clearSummary() {
      summary.hidden = true;
      error.textContent = '';
    }

    function updateSummaryLine(name, value) {
      App.qs('[data-booking-summary-' + name + ']', summary).textContent = value;
      var row = App.qs('[data-booking-summary-' + name + '-row]', summary);
      if (row) row.hidden = !value;
    }

    function showSummary() {
      var selected = fields.filter(function (field) { return field.checked; });
      if (!selected.length) {
        error.textContent = 'Выберите хотя бы один прибор.';
        fields[0].focus();
        return;
      }

      updateSummaryLine('items', selected.map(function (field) {
        return App.getItem(field.value).name;
      }).join(', '));
      updateSummaryLine('date', dateField.valueAsDate ? dateFormat.format(dateField.valueAsDate) : '');
      updateSummaryLine('days', daysLabel(Number(dayField.value)));
      updateSummaryLine('extras', quote ? quote.extras.join(', ') : '');
      updateSummaryLine('price', quote ? App.fmtPrice(quote.total) : '');

      summary.hidden = false;
      App.qs('[data-booking-summary-title]', summary).focus();
    }

    function applyPrefill(prefill) {
      if (!prefill || !prefill.item) return;

      var itemIds = Array.isArray(prefill.items) ? prefill.items : [prefill.item];
      var hasSelection = fields.some(function (field) { return itemIds.indexOf(field.value) !== -1; });
      if (!hasSelection) return;

      fields.forEach(function (field) {
        field.checked = itemIds.indexOf(field.value) !== -1;
      });
      var days = String(prefill.days || 1);
      dayField.value = App.qsa('option', dayField).some(function (option) { return option.value === days; }) ? days : '1';
      quote = null;
      if (prefill.source === 'calculator' && Number.isFinite(prefill.total)) {
        var extras = Array.isArray(prefill.extras) ? prefill.extras.slice() : [];
        if (prefill.delivery) extras.unshift('Доставка и вывоз');
        quote = { total: prefill.total, extras: extras };
      }
      clearSummary();
    }

    el.onchange = function (event) {
      if (event.target !== dateField) quote = null;
      clearSummary();
    };
    preview.addEventListener('click', showSummary);
    el.unsubscribeBookingPrefill = App.on('booking:prefill', applyPrefill);
    applyPrefill(App.bookingPrefill);
  }

  function destroy(el) {
    if (el.unsubscribeBookingPrefill) {
      el.unsubscribeBookingPrefill();
      delete el.unsubscribeBookingPrefill;
    }
    el.onchange = null;
  }

  App.registerSection('booking', { render: render, init: init, destroy: destroy });
})();
