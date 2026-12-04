/* Подтягивает подтверждённые предложения магазинов из публичного API каталога. */
(function () {
  'use strict';
  var box = document.querySelector('[data-catalog-offers]');
  if (!box) return;
  var endpointMeta = document.querySelector('meta[name="niva-catalog-endpoint"]');
  var endpoint = endpointMeta ? endpointMeta.getAttribute('content') : '';
  var productId = box.getAttribute('data-product-id');
  var note = box.querySelector('[data-catalog-offers-note]');
  var list = box.querySelector('[data-catalog-offers-list]');
  if (!endpoint || !productId || !list) return;
  var LABELS = { in_stock: 'В наличии', order: 'Под заказ', out_of_stock: 'Нет в наличии', unknown: 'Наличие не подтверждено' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  fetch(endpoint.replace(/\/$/, '') + '/api/catalog/products/' + encodeURIComponent(productId), { headers: { accept: 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) {
      var offers = data.offers || [];
      if (!offers.length) {
        if (note) note.textContent = 'Подтверждённых предложений магазинов пока нет. Цена и наличие не подтверждены.';
        return;
      }
      if (note) note.textContent = 'Предложения магазинов из API; дата проверки указана для каждой позиции.';
      list.innerHTML = offers.map(function (o) {
        var price = o.price == null ? 'Цена не указана' : new Intl.NumberFormat('ru-RU').format(o.price) + ' ' + (o.currency || 'RUB');
        return '<li><a href="' + esc(o.url) + '" target="_blank" rel="noopener noreferrer">' + esc(o.shop) + '</a> — ' + esc(price) + ' · ' + esc(LABELS[o.availability] || 'Наличие не подтверждено') + ' <span class="small muted">(' + esc(o.checked_at || 'дата не указана') + ')</span></li>';
      }).join('');
    })
    .catch(function () {
      if (note) note.textContent = 'API каталога пока не подключён или недоступен. Цена и наличие не подтверждены.';
    });
})();
