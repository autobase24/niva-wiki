/* Выбор конфигурации автомобиля, «мой гараж» и адаптация страниц. */
(function () {
  'use strict';

  var data = window.NIVA_VEHICLES;
  if (!data || !data.configs || !data.configs.length) return;

  var ROOT = document.body ? document.body.dataset.root || '' : '';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var CONFIG_KEY = 'niva-config';
  var YEAR_KEY = 'niva-year';
  var GARAGE_KEY = 'niva-garage';
  var RANK = { 'verified-official': 6, 'verified-multiple': 5, 'verified-single': 4, 'needs-confirmation': 3, educational: 2, 'applicability-unknown': 1 };

  var configs = data.configs.slice().sort(function (a, b) { return a.years.from - b.years.from || a.years.to - b.years.to || a.trim.localeCompare(b.trim); });
  var periods = data.periods || [];
  var byId = {};
  configs.forEach(function (c) { byId[c.id] = c; });

  var params = new URLSearchParams(location.search);
  var defaultId = (data.meta && data.meta.defaultConfig) || configs[0].id;
  var currentId = params.get('config') || localStorage.getItem(CONFIG_KEY) || defaultId;
  if (!byId[currentId]) currentId = defaultId;

  var currentYear = parseInt(params.get('year') || localStorage.getItem(YEAR_KEY) || '', 10);
  var current = byId[currentId];
  if (!currentYear || currentYear < current.years.from || currentYear > current.years.to) {
    currentYear = Math.min(Math.max(currentYear || current.years.from, current.years.from), current.years.to);
  }

  function configsForYear(year) {
    return configs.filter(function (c) { return year >= c.years.from && year <= c.years.to; });
  }

  function bestConfigForYear(year, preferTrim) {
    var list = configsForYear(year);
    if (!list.length) return null;
    var same = list.filter(function (c) { return preferTrim && c.trim === preferTrim; });
    var pool = same.length ? same : list;
    pool = pool.slice().sort(function (a, b) {
      return (RANK[b.status] || 0) - (RANK[a.status] || 0) || a.trim.localeCompare(b.trim);
    });
    return pool[0];
  }

  function persist() {
    try {
      localStorage.setItem(CONFIG_KEY, current.id);
      localStorage.setItem(YEAR_KEY, String(currentYear));
    } catch (e) {}
    var url = new URL(location.href);
    url.searchParams.set('config', current.id);
    url.searchParams.set('year', String(currentYear));
    history.replaceState({}, '', url.pathname + url.search + url.hash);
  }

  function activeConfig() {
    return Object.assign({}, current, { year: currentYear, titleWithYear: current.title });
  }

  function renderConfigSelect() {
    var sel = $('[data-vehicle-config]');
    if (!sel) return;
    var html = '';
    periods.forEach(function (p) {
      var list = configs.filter(function (c) { return c.periodId === p.id; });
      if (!list.length) return;
      html += '<optgroup label="' + esc(p.title) + '">';
      list.forEach(function (c) {
        html += '<option value="' + esc(c.id) + '"' + (c.id === current.id ? ' selected' : '') + '>' +
          esc((c.years.from === c.years.to ? c.years.from : c.years.from + '–' + c.years.to) + ' · ' + c.trim) + '</option>';
      });
      html += '</optgroup>';
    });
    sel.innerHTML = html;
  }

  function renderYearSelect() {
    var sel = $('[data-vehicle-year]');
    if (!sel) return;
    var available = {};
    configs.forEach(function (c) { for (var y = c.years.from; y <= c.years.to; y++) available[y] = 1; });
    var html = '';
    for (var y = 2002; y <= 2020; y++) {
      if (!available[y]) continue;
      html += '<option value="' + y + '"' + (y === currentYear ? ' selected' : '') + '>' + y + '</option>';
    }
    sel.innerHTML = html;
  }

  function renderTitle() {
    var el = $('[data-active-vehicle-title]');
    if (el) el.textContent = current.title + ' · ' + currentYear + ' г.';
  }

  function bannerText() {
    var isDefault = current.id === defaultId && currentYear === 2017;
    if (isDefault) return '';
    return 'Выбран автомобиль: ' + current.title + ' (' + currentYear + ' г.). ' +
      'Материалы этой страницы подготовлены для Chevrolet Niva 2017; применимость к выбранной конфигурации не подтверждена, если не указано иное.';
  }

  function renderBanner() {
    var box = $('[data-config-banner]');
    if (!box) return;
    var text = bannerText();
    var page = document.body.getAttribute('data-page') || '';
    var cls = document.body.className || '';
    if (!text || /^(vehicles|vehicle-config|compare)$/.test(page) || /(vehicles-page|vehicle-config-page|compare-page)/.test(cls)) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var el = $('[data-config-banner-text]', box);
    if (el) el.textContent = text;
  }

  function renderGarage() {
    var box = $('[data-garage-list]');
    if (!box) return;
    var list = [];
    try { list = JSON.parse(localStorage.getItem(GARAGE_KEY) || '[]'); } catch (e) {}
    list = list.filter(function (id) { return byId[id]; });
    box.innerHTML = list.length
      ? list.map(function (id) {
        var c = byId[id];
        return '<span class="garage-chip"><a href="' + ROOT + 'vehicles/' + esc(c.id) + '.html">' + esc(c.trim + ' · ' + c.years.from + '–' + c.years.to) + '</a><button type="button" data-garage-remove="' + esc(id) + '" aria-label="Убрать из гаража">×</button></span>';
      }).join('')
      : '';
    box.hidden = !list.length;
    $$('[data-garage-remove]', box).forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        var next = list.filter(function (x) { return x !== b.getAttribute('data-garage-remove'); });
        try { localStorage.setItem(GARAGE_KEY, JSON.stringify(next)); } catch (e2) {}
        renderGarage();
      });
    });
  }

  function adaptFuses() {
    var select = $('[data-filter-select][data-filter-key="variant"]') || $('select[data-filter-select]');
    if (!select || !$('#fuse-detail')) return;
    var wanted = current.electrical === 'before-2009' ? 'before-2009' : 'since-2009';
    if (select.value === wanted) return;
    var exists = Array.prototype.some.call(select.options, function (o) { return o.value === wanted; });
    if (!exists) return;
    select.value = wanted;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function adaptNotes() {
    var note = bannerText();
    $$('[data-config-note]').forEach(function (el) {
      el.hidden = !note;
      el.textContent = note;
    });
  }

  function emit() {
    window.NIVA_ACTIVE_CONFIG = activeConfig();
    var ev;
    try { ev = new CustomEvent('niva-config-changed', { detail: window.NIVA_ACTIVE_CONFIG }); } catch (e) {
      ev = document.createEvent('CustomEvent');
      ev.initCustomEvent('niva-config-changed', false, false, window.NIVA_ACTIVE_CONFIG);
    }
    document.dispatchEvent(ev);
  }

  function refresh() {
    renderYearSelect();
    renderConfigSelect();
    renderTitle();
    renderBanner();
    adaptNotes();
    adaptFuses();
    persist();
    emit();
  }

  function setConfig(id, year) {
    if (!byId[id]) return;
    current = byId[id];
    currentId = id;
    currentYear = year && year >= current.years.from && year <= current.years.to ? year : current.years.from;
    refresh();
  }

  function init() {
    window.NIVA_ACTIVE_CONFIG = activeConfig();
    renderGarage();
    refresh();

    var yearSel = $('[data-vehicle-year]');
    if (yearSel) yearSel.addEventListener('change', function () {
      var y = parseInt(yearSel.value, 10);
      var cfg = bestConfigForYear(y, current.trim);
      if (cfg) { current = cfg; currentId = cfg.id; currentYear = y; refresh(); }
    });

    var cfgSel = $('[data-vehicle-config]');
    if (cfgSel) cfgSel.addEventListener('change', function () {
      var cfg = byId[cfgSel.value];
      if (!cfg) return;
      current = cfg;
      currentId = cfg.id;
      if (currentYear < cfg.years.from || currentYear > cfg.years.to) currentYear = cfg.years.from;
      refresh();
    });

    var addBtn = $('[data-garage-add]');
    if (addBtn) addBtn.addEventListener('click', function () {
      var list = [];
      try { list = JSON.parse(localStorage.getItem(GARAGE_KEY) || '[]'); } catch (e) {}
      if (list.indexOf(current.id) === -1) list.push(current.id);
      try { localStorage.setItem(GARAGE_KEY, JSON.stringify(list)); } catch (e) {}
      renderGarage();
    });

    document.addEventListener('click', function (e) {
      var pick = e.target.closest && e.target.closest('[data-config-pick]');
      if (!pick) return;
      var id = pick.getAttribute('data-config-pick');
      if (!byId[id]) return;
      setConfig(id);
      pick.classList.add('is-selected');
      if (pick.tagName === 'BUTTON') pick.innerHTML = '✓ Выбрано';
      setTimeout(function () { pick.classList.remove('is-selected'); }, 1600);
    });
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  window.NivaConfig = {
    get: activeConfig,
    set: setConfig,
    configs: configs,
    periods: periods,
    byId: byId,
    activeYear: function () { return currentYear; },
    garageKey: GARAGE_KEY
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
