/* Каталог шин: сортировка поверх общей системы фильтров. */
(function () {
  'use strict';

  function initCatalogSort() {
    var grid = document.querySelector('[data-catalog-grid]');
    var sort = document.querySelector('[data-catalog-sort]');
    if (!grid || !sort) return;
    var items = Array.prototype.slice.call(grid.querySelectorAll('[data-filter-item]'));
    if (!items.length) return;

    function value(item, key) {
      return item.getAttribute('data-' + key) || '';
    }

    function sizeValue(item) {
      var m = value(item, 'size').match(/(\d+)\/(\d+)\s*R(\d+)/i);
      if (!m) return 0;
      return parseInt(m[2], 10) * 100000 + parseInt(m[3], 10) * 1000 + parseInt(m[1], 10);
    }

    function compare(a, b) {
      var mode = sort.value;
      if (mode === 'segment') {
        return (parseInt(value(a, 'segment-order'), 10) || 9) - (parseInt(value(b, 'segment-order'), 10) || 9) || value(a, 'name').localeCompare(value(b, 'name'), 'ru');
      }
      if (mode === 'season') {
        return (parseInt(value(a, 'season-order'), 10) || 9) - (parseInt(value(b, 'season-order'), 10) || 9) || value(a, 'name').localeCompare(value(b, 'name'), 'ru');
      }
      if (mode === 'category') {
        return (parseInt(value(a, 'category-order'), 10) || 9) - (parseInt(value(b, 'category-order'), 10) || 9) || value(a, 'name').localeCompare(value(b, 'name'), 'ru');
      }
      if (mode === 'viscosity') {
        return value(a, 'viscosity-order').localeCompare(value(b, 'viscosity-order'), 'ru') || value(a, 'name').localeCompare(value(b, 'name'), 'ru');
      }
      if (mode === 'size') {
        return sizeValue(a) - sizeValue(b) || value(a, 'name').localeCompare(value(b, 'name'), 'ru');
      }
      return value(a, 'name').localeCompare(value(b, 'name'), 'ru');
    }

    sort.addEventListener('change', function () {
      items.sort(compare);
      items.forEach(function (item) { grid.appendChild(item); });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCatalogSort);
  } else {
    initCatalogSort();
  }
})();
