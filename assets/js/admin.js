/* Локальный административный журнал пробелов (демо-режим статического сайта). */
(function () {
  'use strict';
  var KEY = 'niva-ai-gaps-v1';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var list = $('[data-admin-list]');
  var empty = $('[data-admin-empty]');
  var count = $('[data-admin-count]');
  if (!list) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; }
  }
  function fmt(iso) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleString('ru-RU'); } catch (e) { return iso; }
  }
  function render() {
    var gaps = read().sort(function (a, b) { return String(b.lastAt).localeCompare(String(a.lastAt)); });
    if (count) count.textContent = gaps.length + ' записей';
    if (empty) empty.hidden = gaps.length !== 0;
    list.innerHTML = gaps.map(function (g) {
      return '<article class="admin-gap">' +
        '<div class="admin-gap__head"><span class="admin-gap__q">' + esc(g.question) + '</span>' +
        '<span class="admin-gap__badge">×' + (g.count || 1) + '</span></div>' +
        '<div class="admin-gap__meta">' +
        '<span>Тип: ' + esc(g.missing || g.intent || 'general') + '</span>' +
        (g.config ? '<span>Конфигурация: ' + esc(g.config) + '</span>' : '<span>Конфигурация: не выбрана</span>') +
        '<span>Впервые: ' + esc(fmt(g.firstAt)) + '</span>' +
        '<span>Последний раз: ' + esc(fmt(g.lastAt)) + '</span>' +
        '</div></article>';
    }).join('');
  }
  function exportJson() {
    var gaps = read();
    var payload = {
      exportedAt: new Date().toISOString(),
      source: 'NIVA WIKI · локальный журнал (admin.html)',
      count: gaps.length,
      gaps: gaps
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'niva-gaps-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function init() {
    var refresh = $('[data-admin-refresh]');
    var exp = $('[data-admin-export]');
    var clear = $('[data-admin-clear]');
    if (refresh) refresh.addEventListener('click', render);
    if (exp) exp.addEventListener('click', exportJson);
    if (clear) clear.addEventListener('click', function () {
      if (!confirm('Очистить локальный журнал пробелов?')) return;
      try { localStorage.removeItem(KEY); } catch (e) {}
      render();
    });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
