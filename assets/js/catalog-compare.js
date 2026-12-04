/* Сравнение товаров каталога: выбор до 3 позиций и таблица. */
(function () {
  'use strict';
  var KEY = 'niva-catalog-compare';
  var MAX = 3;
  function read() { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function write(ids) { sessionStorage.setItem(KEY, JSON.stringify(ids)); }

  function initSelection() {
    var boxes = Array.prototype.slice.call(document.querySelectorAll('[data-compare-id]'));
    var bar = document.querySelector('[data-compare-bar]');
    if (!boxes.length || !bar) return;
    var countEl = bar.querySelector('[data-compare-count]');
    var openBtn = bar.querySelector('[data-compare-open]');
    var clearBtn = bar.querySelector('[data-compare-clear]');
    var ids = read().filter(function (id) { return boxes.some(function (b) { return b.getAttribute('data-compare-id') === id; }); });

    function sync() {
      boxes.forEach(function (b) { b.checked = ids.indexOf(b.getAttribute('data-compare-id')) !== -1; });
      bar.hidden = ids.length === 0;
      if (countEl) countEl.textContent = String(ids.length);
      if (openBtn) openBtn.disabled = ids.length < 2;
      if (clearBtn) clearBtn.disabled = ids.length === 0;
    }

    boxes.forEach(function (box) {
      box.addEventListener('change', function () {
        var id = box.getAttribute('data-compare-id');
        if (box.checked) {
          if (ids.length >= MAX) { box.checked = false; return; }
          if (ids.indexOf(id) === -1) ids.push(id);
        } else {
          ids = ids.filter(function (x) { return x !== id; });
        }
        write(ids);
        sync();
      });
    });
    if (openBtn) openBtn.addEventListener('click', function () {
      if (ids.length < 2) return;
      window.location.href = 'compare-catalog.html?ids=' + encodeURIComponent(ids.join(','));
    });
    if (clearBtn) clearBtn.addEventListener('click', function () { ids = []; write(ids); sync(); });
    sync();
  }

  function initTable() {
    var root = document.querySelector('[data-compare-root]');
    if (!root) return;
    var data = window.CATALOG_COMPARE_DATA || [];
    var params = new URLSearchParams(window.location.search);
    var ids = (params.get('ids') || '').split(',').filter(Boolean).slice(0, MAX);
    var items = ids.map(function (id) { return data.find(function (x) { return x.id === id; }); }).filter(Boolean);
    if (items.length < 2) {
      root.innerHTML = '<p class="muted">Выберите хотя бы два товара в каталоге: <a href="tires.html">шины</a> или <a href="oils.html">масла</a>.</p>';
      return;
    }
    var labels = [];
    items.forEach(function (item) { item.fields.forEach(function (f) { if (labels.indexOf(f.label) === -1) labels.push(f.label); }); });
    var table = document.createElement('div');
    table.className = 'table-wrap';
    var html = '<table class="data-table compare-table"><thead><tr><th>Характеристика</th>';
    items.forEach(function (item) { html += '<th><a href="' + item.url + '">' + esc(item.title) + '</a></th>'; });
    html += '</tr></thead><tbody>';
    labels.forEach(function (label) {
      html += '<tr><td>' + esc(label) + '</td>';
      items.forEach(function (item) {
        var field = item.fields.find(function (f) { return f.label === label; });
        html += '<td class="val">' + esc(field ? field.value : '—') + '</td>';
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    table.innerHTML = html;
    root.innerHTML = '';
    root.appendChild(table);
    var note = document.createElement('p');
    note.className = 'small muted';
    note.textContent = 'Цены и наличие не сравниваются: в каталоге нет подтверждённых предложений магазинов.';
    root.appendChild(note);
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { initSelection(); initTable(); });
  } else { initSelection(); initTable(); }
})();
