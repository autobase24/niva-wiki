/* Каталог автомобилей: фильтры по году/комплектации/периоду, «мой гараж». */
(function () {
  'use strict';
  var data = window.NIVA_VEHICLES;
  if (!data) return;
  var root = document.body.dataset.root || '';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function initFilters() {
    var grid = $('[data-vehicle-grid]');
    if (!grid) return;
    var cards = $$('[data-filter-item]', grid);
    var yearSel = $('[data-vc-year]');
    var trimSel = $('[data-vc-trim]');
    var periodSel = $('[data-vc-period]');
    var search = $('[data-vc-search]');
    var reset = $('[data-vc-reset]');
    var searchBtn = $('[data-vc-search-btn]');
    var clear = $('[data-vc-clear]');
    var counter = $('[data-vc-count]');
    var empty = $('[data-vc-empty]');

    function norm(s) {
      return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
    }

    function apply() {
      var year = yearSel ? parseInt(yearSel.value, 10) : null;
      var trim = trimSel ? trimSel.value : '';
      var period = periodSel ? periodSel.value : '';
      var tokens = norm(search ? search.value : '').split(' ').filter(Boolean);
      var shown = 0;
      cards.forEach(function (card) {
        var from = parseInt(card.getAttribute('data-years-from'), 10);
        var to = parseInt(card.getAttribute('data-years-to'), 10);
        var ok = true;
        if (year && !(year >= from && year <= to)) ok = false;
        if (trim && card.getAttribute('data-trim') !== trim) ok = false;
        if (period && card.getAttribute('data-period') !== period) ok = false;
        if (ok && tokens.length) {
          var hay = norm(card.getAttribute('data-search') || card.textContent);
          ok = tokens.every(function (t) { return hay.indexOf(t) !== -1; });
        }
        card.hidden = !ok;
        if (ok) shown++;
      });
      if (counter) counter.textContent = shown + ' из ' + cards.length;
      if (empty) empty.hidden = shown !== 0;
    }

    [yearSel, trimSel, periodSel].forEach(function (el) { if (el) el.addEventListener('change', apply); });
    if (search) {
      var timer;
      search.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(apply, 120);
      });
    }
    if (clear && search) clear.addEventListener('click', function () { search.value = ''; apply(); search.focus(); });
    if (searchBtn) searchBtn.addEventListener('click', function () { apply(); if (search) search.focus(); });
    if (reset) reset.addEventListener('click', function () {
      if (yearSel) yearSel.value = '';
      if (trimSel) trimSel.value = '';
      if (periodSel) periodSel.value = '';
      if (search) search.value = '';
      apply();
    });
    apply();
  }

  function initGarage() {
    var section = $('[data-my-garage-section]');
    var box = $('[data-my-garage]');
    if (!section || !box || !window.NivaConfig) return;
    var byId = {};
    (data.configs || []).forEach(function (c) { byId[c.id] = c; });
    var list = [];
    try { list = JSON.parse(localStorage.getItem(window.NivaConfig.garageKey) || '[]'); } catch (e) {}
    list = list.filter(function (id) { return byId[id]; });
    if (!list.length) { section.hidden = true; return; }
    section.hidden = false;
    box.innerHTML = list.map(function (id) {
      var c = byId[id];
      return '<article class="vehicle-card"><div class="vehicle-card__head"><h3><a href="' + root + 'vehicles/' + esc(c.id) + '.html">' + esc(c.title) + '</a></h3></div>' +
        '<div class="vehicle-card__meta"><span class="badge">' + esc(c.trim) + '</span><span class="badge badge--mono">' + c.years.from + '–' + c.years.to + '</span></div>' +
        '<div class="vehicle-card__actions"><a class="is-primary" href="' + root + 'vehicles/' + esc(c.id) + '.html">Открыть</a>' +
        '<button type="button" data-config-pick="' + esc(c.id) + '">Выбрать</button></div></article>';
    }).join('');
  }

  function init() {
    initFilters();
    initGarage();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
