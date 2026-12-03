/* Сравнение двух подтверждённых конфигураций Chevrolet Niva. */
(function () {
  'use strict';
  var data = window.NIVA_VEHICLES;
  if (!data) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var leftSel = $('[data-compare-left]');
  var rightSel = $('[data-compare-right]');
  var out = $('[data-compare-output]');
  var summary = $('[data-compare-summary]');
  if (!leftSel || !rightSel || !out) return;

  var byId = {};
  (data.configs || []).forEach(function (c) { byId[c.id] = c; });
  var periods = data.periods || [];
  var engines = {};
  (data.engines || []).forEach(function (e) { engines[e.id] = e; });
  var transmissions = {};
  (data.transmissions || []).forEach(function (t) { transmissions[t.id] = t; });
  var electricals = {};
  (data.electrical || []).forEach(function (e) { electricals[e.id] = e; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function period(id) { return periods.find(function (p) { return p.id === id; }) || null; }
  function engine(id) { return engines[id] || null; }
  function transmission(id) { return transmissions[id] || null; }
  function electrical(id) { return electricals[id] || null; }

  function options(selected) {
    var html = '';
    periods.forEach(function (p) {
      var list = (data.configs || []).filter(function (c) { return c.periodId === p.id; });
      if (!list.length) return;
      html += '<optgroup label="' + esc(p.title) + '">';
      list.forEach(function (c) {
        html += '<option value="' + esc(c.id) + '"' + (c.id === selected ? ' selected' : '') + '>' +
          esc(c.trim + ' · ' + c.years.from + '–' + c.years.to + ' · ' + c.title.split(',')[0].replace('Chevrolet Niva ', '')) + '</option>';
      });
      html += '</optgroup>';
    });
    return html;
  }

  function normalizeFeatures(list) {
    return (list || []).map(function (x) { return String(x).trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' '); });
  }

  function featureDiff(a, b) {
    var na = normalizeFeatures(a.features);
    var nb = normalizeFeatures(b.features);
    var onlyA = (a.features || []).filter(function (x, i) { return nb.indexOf(na[i]) === -1; });
    var onlyB = (b.features || []).filter(function (x, i) { return na.indexOf(nb[i]) === -1; });
    return { onlyA: onlyA, onlyB: onlyB };
  }

  var STATUS_LABELS = {
    'verified-official': 'Подтверждено заводской документацией',
    'verified-multiple': 'Подтверждено несколькими источниками',
    'verified-single': 'Подтверждено одним надёжным источником',
    'needs-confirmation': 'Требует дополнительной проверки',
    educational: 'Учебный/справочный материал',
    'applicability-unknown': 'Применимость не установлена'
  };

  function render() {
    var a = byId[leftSel.value];
    var b = byId[rightSel.value];
    if (!a || !b) return;
    var rows = [
      ['Период', period(a.periodId) ? period(a.periodId).title : '—', period(b.periodId) ? period(b.periodId).title : '—'],
      ['Годы', a.years.from + '–' + a.years.to, b.years.from + '–' + b.years.to],
      ['Комплектация', a.trim, b.trim],
      ['Двигатель', engine(a.engineId) ? engine(a.engineId).title : '—', engine(b.engineId) ? engine(b.engineId).title : '—'],
      ['Мощность', engine(a.engineId) && engine(a.engineId).powerHp ? engine(a.engineId).powerHp + ' л.с.' : '—', engine(b.engineId) && engine(b.engineId).powerHp ? engine(b.engineId).powerHp + ' л.с.' : '—'],
      ['Крутящий момент', engine(a.engineId) && engine(a.engineId).torqueNm ? engine(a.engineId).torqueNm + ' Н·м' : '—', engine(b.engineId) && engine(b.engineId).torqueNm ? engine(b.engineId).torqueNm + ' Н·м' : '—'],
      ['Трансмиссия', transmission(a.transmissionId) ? transmission(a.transmissionId).title : '—', transmission(b.transmissionId) ? transmission(b.transmissionId).title : '—'],
      ['Электрооборудование', electrical(a.electrical) ? electrical(a.electrical).title : '—', electrical(b.electrical) ? electrical(b.electrical).title : '—'],
      ['Статус', STATUS_LABELS[a.status] || a.status, STATUS_LABELS[b.status] || b.status]
    ];
    var diffCount = 0;
    var html = '<table class="compare-table"><thead><tr><th>Параметр</th><th>Автомобиль A</th><th>Автомобиль B</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var same = String(r[1]) === String(r[2]);
      if (!same) diffCount++;
      html += '<tr class="' + (same ? 'is-same' : 'is-diff') + '"><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>';
    });
    html += '</tbody></table>';

    var diff = featureDiff(a, b);
    html += '<div class="section"><h2>Комплектация: подтверждённые отличия</h2><div class="compare-list">' +
      '<article><h3>Только у A — ' + esc(a.trim) + '</h3>' + (diff.onlyA.length ? '<ul>' + diff.onlyA.slice(0, 12).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="small muted">Отличий в подтверждённом списке нет.</p>') + '</article>' +
      '<article><h3>Только у B — ' + esc(b.trim) + '</h3>' + (diff.onlyB.length ? '<ul>' + diff.onlyB.slice(0, 12).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="small muted">Отличий в подтверждённом списке нет.</p>') + '</article>' +
      '</div></div>';

    var changesA = (a.changes || []).map(function (x) { return x.event; });
    var changesB = (b.changes || []).map(function (x) { return x.event; });
    var evA = changesA.filter(function (x) { return changesB.indexOf(x) === -1; }).slice(0, 8);
    var evB = changesB.filter(function (x) { return changesA.indexOf(x) === -1; }).slice(0, 8);
    html += '<div class="section"><h2>Изменения периода</h2><div class="compare-list">' +
      '<article><h3>Указаны для A</h3>' + (evA.length ? '<ul>' + evA.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="small muted">Нет отдельных подтверждённых событий.</p>') + '</article>' +
      '<article><h3>Указаны для B</h3>' + (evB.length ? '<ul>' + evB.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="small muted">Нет отдельных подтверждённых событий.</p>') + '</article>' +
      '</div></div>';

    html += '<div class="section"><div class="quick-row">' +
      '<a class="quick-link" href="vehicles/' + esc(a.id) + '.html">Карточка A</a>' +
      '<a class="quick-link" href="vehicles/' + esc(b.id) + '.html">Карточка B</a>' +
      '</div></div>';
    out.innerHTML = html;

    if (summary) {
      summary.innerHTML = 'Выбраны: <strong>' + esc(a.title) + '</strong> и <strong>' + esc(b.title) + '</strong>. ' +
        'Различий по ключевым параметрам: <strong>' + diffCount + '</strong>. ' +
        'Различия в комплектации: ' + diff.onlyA.length + ' / ' + diff.onlyB.length + '. ' +
        'Сравнение показывает только подтверждённые сведения из каталога.';
    }
  }

  function init() {
    var params = new URLSearchParams(location.search);
    var active = window.NivaConfig ? window.NivaConfig.get() : null;
    var all = data.configs || [];
    var left = params.get('left') || (active && byId[active.id] ? active.id : (data.meta && data.meta.defaultConfig) || all[0].id);
    var right = params.get('right');
    if (!right || right === left) {
      var other = all.find(function (c) { return c.id !== left && c.engineId !== (byId[left] && byId[left].engineId); });
      if (!other) other = all.find(function (c) { return c.id !== left; });
      right = other ? other.id : left;
    }
    leftSel.innerHTML = options(left);
    rightSel.innerHTML = options(right);
    leftSel.addEventListener('change', render);
    rightSel.addEventListener('change', render);
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
