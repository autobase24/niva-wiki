/* Страница результатов поиска */
(function () {
  'use strict';
  var root = document.body.dataset.root || '';
  var form = document.getElementById('search-page-form');
  var input = document.getElementById('search-page-input');
  var resultsEl = document.getElementById('search-results');
  var introEl = document.getElementById('search-intro');
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-search-type]'));
  if (!input || !resultsEl) return;

  var params = new URLSearchParams(window.location.search);
  var query = params.get('q') || '';
  input.value = query;
  var activeType = 'all';
  var allResults = [];

  var groups = [
    { type: 'fault', label: 'Неисправности', icon: 'warning' },
    { type: 'vehicle', label: 'Автомобили и конфигурации', icon: 'car' },
    { type: 'dtc', label: 'Коды неисправностей', icon: 'warning' },
    { type: 'pinout', label: 'Распиновки', icon: 'plug' },
    { type: 'sensor', label: 'Датчики и ЭБУ', icon: 'sensor' },
    { type: 'legend', label: 'Легенды схем', icon: 'book' },
    { type: 'system', label: 'Системы', icon: 'grid' },
    { type: 'unit', label: 'Узлы', icon: 'layers' },
    { type: 'component', label: 'Компоненты и детали', icon: 'boltFastener' },
    { type: 'diagram', label: 'Схемы', icon: 'schematic' },
    { type: 'procedure', label: 'Инструкции и работы', icon: 'wrench' },
    { type: 'document', label: 'Документация', icon: 'file' },
    { type: 'section', label: 'Разделы', icon: 'grid' },
    { type: 'page', label: 'Разделы сайта', icon: 'info' }
  ];

  var STATUS = {
    'verified-official': { label: 'Заводская документация', tone: 'green' },
    'verified-multiple': { label: 'Несколько источников', tone: 'green' },
    'verified-single': { label: 'Один источник', tone: 'blue' },
    'needs-confirmation': { label: 'Требует проверки', tone: 'amber' },
    educational: { label: 'Справочный', tone: 'gray' },
    'applicability-unknown': { label: 'Применимость ?', tone: 'gray' },
    'verified-secondary': { label: 'Один источник', tone: 'blue' },
    confirmed: { label: 'Несколько источников', tone: 'green' },
    experience: { label: 'Требует проверки', tone: 'amber' }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function mark(text) {
    var safe = esc(text);
    var q = String(query || '').trim();
    if (!q) return safe;
    var words = q.split(/\s+/).filter(function (w) { return w.length > 1; }).slice(0, 6);
    words.forEach(function (w) {
      var re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
      safe = safe.replace(re, '<mark>$1</mark>');
    });
    return safe;
  }
  function svgIcon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function typeMeta(type) {
    for (var i = 0; i < groups.length; i++) if (groups[i].type === type) return groups[i];
    return { label: type, icon: 'info' };
  }

  function render() {
    resultsEl.innerHTML = '';
    if (!query || query.trim().length < 2) {
      if (introEl) introEl.hidden = false;
      resultsEl.innerHTML = '<div class="empty">' +
        svgIcon('search') +
        '<h3>Введите запрос</h3>' +
        '<p>Ищите по названию узла, номеру детали, схеме или инструкции. Например: «прокладка ГБЦ», «21214-1003020», «тормозные колодки», «зарядка».</p></div>';
      return;
    }
    if (introEl) introEl.hidden = true;
    allResults = window.NivaSearch ? window.NivaSearch.search(query, 500) : [];

    var visible = activeType === 'all' ? allResults : allResults.filter(function (r) { return r.type === activeType; });

    chips.forEach(function (chip) {
      var type = chip.getAttribute('data-search-type');
      var count = type === 'all' ? allResults.length : allResults.filter(function (r) { return r.type === type; }).length;
      var num = chip.querySelector('.count');
      if (num) num.textContent = count;
      chip.classList.toggle('is-active', type === activeType);
      chip.disabled = count === 0 && type !== 'all';
    });

    if (!visible.length) {
      resultsEl.innerHTML = '<div class="empty">' + svgIcon('search') +
        '<h3>Ничего не найдено</h3><p>По запросу «' + esc(query) + '» совпадений нет. Попробуйте изменить формулировку или искать по каталожному номеру.</p></div>';
      return;
    }

    var groupsHtml = '';
    groups.forEach(function (g) {
      var items = visible.filter(function (r) { return r.type === g.type; });
      if (!items.length) return;
      groupsHtml += '<section class="result-group"><div class="result-group__head">' +
        svgIcon(g.icon) + '<h2>' + g.label + '</h2><span class="count">' + items.length + '</span></div>';
      items.forEach(function (r) {
        var meta = r.subtitle || '';
        if (r.part) meta = (meta ? meta + ' · ' : '') + r.part;
        var st = r.status ? STATUS[r.status] : null;
        var stBadge = st ? '<span class="status-badge status-badge--' + st.tone + '">' + esc(st.label) + '</span>' : '';
        var similarQuery = (r.title || '').split(/\s+/).slice(0, 4).join(' ');
        var pathText = ['Главная', r.subtitle || '', r.title].filter(Boolean).join(' → ');
        groupsHtml += '<div class="result-wrap">' +
          '<a class="result-item" href="' + root + r.url + '">' +
          '<span class="result-item__icon">' + svgIcon(r.type === 'component' ? 'boltFastener' : g.icon) + '</span>' +
          '<span class="result-item__body"><span class="result-item__title">' + mark(r.title) + '</span>' +
          '<span class="result-item__meta">' + esc(meta) + '</span>' + (stBadge ? '<span class="result-item__status">' + stBadge + '</span>' : '') + '</span>' +
          (r.part ? '<span class="result-item__part">' + esc(r.part) + '</span>' : '<span class="result-item__type badge badge--gold">' + esc(g.label) + '</span>') +
          '</a>' +
          '<div class="result-actions">' +
          '<a href="' + window.location.pathname + '?q=' + encodeURIComponent(similarQuery) + '">Похожие материалы</a>' +
          '<button type="button" data-result-path>' + (r.subtitle ? 'Показать путь' : 'Путь к информации') + '</button>' +
          '</div>' +
          '<div class="result-path" hidden>' + esc(pathText) + '</div>' +
          '</div>';
      });
      groupsHtml += '</section>';
    });

    var summary = '<div class="catalog-summary">Найдено ' + allResults.length + ' результатов по запросу «' + esc(query) + '»</div>';
    resultsEl.innerHTML = summary + groupsHtml;
    Array.prototype.forEach.call(resultsEl.querySelectorAll('[data-result-path]'), function (btn) {
      btn.addEventListener('click', function () {
        var path = btn.closest('.result-wrap').querySelector('.result-path');
        if (!path) return;
        path.hidden = !path.hidden;
        btn.textContent = path.hidden ? 'Показать путь' : 'Скрыть путь';
      });
    });
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      activeType = chip.getAttribute('data-search-type');
      render();
    });
  });

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var value = input.value.trim();
      if (!value) return;
      var url = window.location.pathname + '?q=' + encodeURIComponent(value);
      window.history.replaceState({}, '', url);
      query = value;
      activeType = 'all';
      render();
    });
  }

  if (query) {
    document.title = 'Поиск: ' + query + ' — Chevrolet Niva 2017';
  }
  render();
})();
