/* Админка каталога: работает только с защищённым Worker API. */
(function () {
  'use strict';
  var EP_KEY = 'niva-catalog-endpoint';
  var TOKEN_KEY = 'niva-catalog-token';
  var endpoint = sessionStorage.getItem(EP_KEY) || '';
  var token = sessionStorage.getItem(TOKEN_KEY) || '';
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function setStatus(text, cls) {
    var el = $('[data-catalog-status]');
    if (!el) return;
    el.textContent = text;
    el.className = 'small ' + (cls || 'muted');
  }
  function message(text) {
    var el = $('[data-catalog-message]');
    if (el) el.textContent = text || '';
  }
  function url(path) { return endpoint.replace(/\/$/, '') + path; }

  async function api(path, options) {
    if (!endpoint || !token) throw new Error('Сначала укажите URL Worker и токен.');
    options = options || {};
    var headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
    var res = await fetch(url(path), {
      method: options.method || 'GET',
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401) throw new Error('Неверный или отсутствующий токен (401).');
    if (res.status === 403) throw new Error('Недостаточно прав (403).');
    if (!res.ok) throw new Error((data && (data.error || data.message)) || ('HTTP ' + res.status));
    return data;
  }

  function renderSources(items) {
    var tbody = $('[data-catalog-sources]');
    if (!tbody) return;
    if (!items || !items.length) { tbody.innerHTML = '<tr><td colspan="6">Источников нет.</td></tr>'; return; }
    tbody.innerHTML = items.map(function (s) {
      return '<tr><td>' + esc(s.name) + '</td><td>' + esc(s.kind) + '</td><td>' + esc(s.api_type) + '</td><td>' + esc(s.status) + '</td><td>' + esc(s.last_http_status || '—') + '</td><td>' + esc(s.last_checked_at || '—') + '</td></tr>';
    }).join('');
  }
  function renderJobs(items) {
    var tbody = $('[data-catalog-jobs]');
    if (!tbody) return;
    if (!items || !items.length) { tbody.innerHTML = '<tr><td colspan="6">Заданий нет.</td></tr>'; return; }
    tbody.innerHTML = items.map(function (j) {
      var stats = j.stats ? JSON.stringify(j.stats) : '';
      return '<tr><td>' + esc(j.id) + '</td><td>' + esc(j.type) + '</td><td>' + esc(j.status) + '</td><td>' + esc(j.created_at) + '</td><td><span class="mono small">' + esc(stats) + '</span></td><td>' + (j.status === 'pending' ? '<button class="btn btn--sm" type="button" data-run-job="' + esc(j.id) + '">Запустить</button>' : '') + '</td></tr>';
    }).join('');
  }
  function renderErrors(items) {
    var tbody = $('[data-catalog-errors]');
    if (!tbody) return;
    if (!items || !items.length) { tbody.innerHTML = '<tr><td colspan="4">Ошибок нет.</td></tr>'; return; }
    tbody.innerHTML = items.map(function (e) {
      return '<tr><td>' + esc(e.job_id) + '</td><td>' + esc(e.source_id || '—') + '</td><td>' + esc(e.message) + '</td><td>' + esc(e.created_at) + '</td></tr>';
    }).join('');
  }

  async function loadAll() {
    message('Загрузка…');
    try {
      var results = await Promise.all([
        api('/api/admin/catalog/sources'),
        api('/api/admin/catalog/jobs'),
        api('/api/admin/catalog/errors')
      ]);
      renderSources(results[0].sources);
      renderJobs(results[1].jobs);
      renderErrors(results[2].errors);
      var priceNote = $('[data-admin-price-note]');
      if (priceNote) priceNote.hidden = false;
      setStatus('Подключено: ' + endpoint, 'ok');
      message('Данные обновлены.');
    } catch (e) {
      setStatus(e.message, 'error');
      message('');
    }
  }

  function init() {
    var ep = $('[data-catalog-endpoint]');
    var tk = $('[data-catalog-token]');
    if (ep) ep.value = endpoint;
    if (tk) tk.value = token;
    if (endpoint && token) setStatus('Сохранённое подключение: ' + endpoint, 'ok');

    var connect = $('[data-catalog-connect]');
    if (connect) connect.addEventListener('submit', function (e) {
      e.preventDefault();
      endpoint = ep.value.trim().replace(/\/$/, '');
      token = tk.value.trim();
      sessionStorage.setItem(EP_KEY, endpoint);
      sessionStorage.setItem(TOKEN_KEY, token);
      setStatus('Подключение сохранено', 'ok');
      loadAll();
    });
    var clear = $('[data-catalog-clear]');
    if (clear) clear.addEventListener('click', function () {
      endpoint = ''; token = '';
      sessionStorage.removeItem(EP_KEY); sessionStorage.removeItem(TOKEN_KEY);
      var priceNote = $('[data-admin-price-note]');
      if (priceNote) priceNote.hidden = true;
      if (ep) ep.value = ''; if (tk) tk.value = '';
      setStatus('Токен удалён из этого браузера', 'muted');
    });
    var load = $('[data-catalog-load]');
    if (load) load.addEventListener('click', loadAll);

    var linkcheck = $('[data-catalog-linkcheck]');
    if (linkcheck) linkcheck.addEventListener('click', async function () {
      linkcheck.disabled = true;
      message('Создаём задание…');
      try {
        var job = await api('/api/admin/catalog/jobs', { method: 'POST', body: { type: 'link-check' } });
        message('Задание ' + job.id + ' создано, проверяем ссылки…');
        await api('/api/admin/catalog/jobs/' + job.id + '/run', { method: 'POST' });
        message('Проверка ссылок завершена.');
        await loadAll();
      } catch (e) { message(e.message); }
      linkcheck.disabled = false;
    });

    var sourceForm = $('[data-catalog-source-form]');
    if (sourceForm) sourceForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var f = new FormData(sourceForm);
      try {
        await api('/api/admin/catalog/sources', { method: 'POST', body: { name: f.get('name'), baseUrl: f.get('baseUrl'), kind: f.get('kind'), apiType: f.get('apiType'), notes: f.get('notes') } });
        message('Источник добавлен.');
        sourceForm.reset();
        await loadAll();
      } catch (err) { message(err.message); }
    });

    var offerForm = $('[data-catalog-offer-form]');
    if (offerForm) offerForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var f = new FormData(offerForm);
      var price = f.get('price');
      try {
        await api('/api/admin/catalog/offers', { method: 'POST', body: { productId: f.get('productId'), shop: f.get('shop'), price: price === '' ? null : Number(price), availability: f.get('availability'), url: f.get('url') } });
        message('Предложение добавлено.');
        offerForm.reset();
      } catch (err) { message(err.message); }
    });

    var importForm = $('[data-catalog-import-form]');
    if (importForm) importForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      var f = new FormData(importForm);
      var offers;
      try { offers = JSON.parse(f.get('offers')); } catch (err) { message('JSON не разобран: ' + err.message); return; }
      if (!Array.isArray(offers)) { message('Нужен JSON-массив предложений.'); return; }
      try {
        var result = await api('/api/admin/catalog/offers/import', { method: 'POST', body: { offers: offers } });
        message('Импорт: получено ' + result.stats.received + ', добавлено ' + result.stats.imported + ', пропущено ' + result.stats.skipped + '.');
        importForm.reset();
      } catch (err) { message(err.message); }
    });

    document.addEventListener('click', async function (e) {
      var btn = e.target.closest('[data-run-job]');
      if (!btn) return;
      btn.disabled = true;
      try {
        var id = btn.getAttribute('data-run-job');
        await api('/api/admin/catalog/jobs/' + id + '/run', { method: 'POST' });
        message('Задание ' + id + ' выполнено.');
        await loadAll();
      } catch (err) { message(err.message); btn.disabled = false; }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
