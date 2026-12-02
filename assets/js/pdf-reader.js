/* Встроенный PDF-просмотрщик на PDF.js: страницы, масштаб, полный экран, поиск по тексту. */
(function () {
  'use strict';

  var root = document.body ? document.body.dataset.root || '' : '';
  if (!window.pdfjsLib) {
    document.querySelectorAll('[data-pdf-reader]').forEach(function (el) {
      var status = el.querySelector('[data-status]');
      if (status) status.textContent = 'Не удалось загрузить модуль просмотрщика. Скачайте PDF по ссылке.';
    });
    return;
  }

  window.pdfjsLib.GlobalWorkerOptions.workerSrc = root + 'assets/vendor/pdfjs/pdf.worker.min.js';

  function initReader(el) {
    var src = el.getAttribute('data-src');
    var title = el.getAttribute('data-title') || 'PDF';
    var canvas = el.querySelector('canvas');
    var stage = el.querySelector('[data-stage]');
    var statusEl = el.querySelector('[data-status]');
    var pageInfo = el.querySelector('[data-page-info]');
    var pageInput = el.querySelector('[data-page-input]');
    var zoomLabel = el.querySelector('[data-zoom-label]');
    var searchInput = el.querySelector('[data-search]');
    var searchRun = el.querySelector('[data-search-run]');
    var searchClear = el.querySelector('[data-search-clear]');
    var searchCount = el.querySelector('[data-search-count]');
    var searchResults = el.querySelector('[data-search-results]');
    var ctx = canvas.getContext('2d');

    var pdf = null;
    var total = 0;
    var pageNo = 1;
    var zoom = 1; // 1 = по ширине
    var renderTask = null;
    var textCache = null;
    var matches = [];

    function setStatus(text, isError) {
      if (!statusEl) return;
      statusEl.textContent = text || '';
      statusEl.hidden = !text;
      statusEl.classList.toggle('is-error', !!isError);
    }

    function updateInfo() {
      if (pageInfo) pageInfo.textContent = 'Страница ' + pageNo + ' из ' + total;
      if (pageInput) { pageInput.max = total; pageInput.value = pageNo; }
      if (zoomLabel) zoomLabel.textContent = Math.round(zoom * 100) + '%';
    }

    function fitScale() {
      if (!pdf || !stage) return 1;
      return Math.max(0.2, (stage.clientWidth - 48) / 595.28);
    }

    function render() {
      if (!pdf) return;
      if (renderTask) { try { renderTask.cancel(); } catch (e) {} }
      var pagePromise = pdf.getPage(pageNo);
      pagePromise.then(function (page) {
        var base = page.getViewport({ scale: 1 });
        var scale = fitScale() * zoom;
        var viewport = page.getViewport({ scale: scale });
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = Math.floor(viewport.width) + 'px';
        canvas.style.height = Math.floor(viewport.height) + 'px';
        var task = page.render({ canvasContext: ctx, viewport: viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null });
        renderTask = task;
        task.promise.then(function () { renderTask = null; setStatus(''); })
          .catch(function (err) { if (err && err.name !== 'RenderingCancelledException') setStatus('Ошибка отображения страницы', true); });
        updateInfo();
      }).catch(function () { setStatus('Не удалось открыть страницу', true); });
    }

    function go(n) {
      pageNo = Math.min(total, Math.max(1, n));
      render();
    }

    function setZoom(value) {
      zoom = Math.min(4, Math.max(0.4, value));
      render();
    }

    function collectText() {
      if (textCache) return Promise.resolve(textCache);
      var pages = [];
      var chain = Promise.resolve();
      for (var i = 1; i <= total; i++) {
        (function (n) {
          chain = chain.then(function () {
            return pdf.getPage(n).then(function (p) { return p.getTextContent(); }).then(function (content) {
              var text = content.items.map(function (it) { return it.str; }).join(' ').replace(/\s+/g, ' ');
              pages[n] = text;
            }).catch(function () { pages[n] = ''; });
          });
        })(i);
      }
      return chain.then(function () { textCache = pages; return pages; });
    }

    function runSearch() {
      var query = (searchInput && searchInput.value || '').trim();
      if (!query || !pdf) return;
      setStatus('Идёт поиск по тексту…');
      collectText().then(function (pages) {
        var q = query.toLowerCase();
        matches = [];
        for (var n = 1; n <= total; n++) {
          var text = (pages[n] || '');
          var lower = text.toLowerCase();
          var idx = lower.indexOf(q);
          while (idx !== -1 && matches.length < 200) {
            matches.push({ page: n, snippet: text.slice(Math.max(0, idx - 55), idx + q.length + 70) });
            idx = lower.indexOf(q, idx + q.length);
          }
        }
        setStatus('');
        if (searchCount) searchCount.textContent = matches.length ? matches.length + ' совпад.' : 'не найдено';
        if (searchResults) {
          searchResults.hidden = false;
          searchResults.innerHTML = matches.length
            ? matches.slice(0, 80).map(function (m, i) {
                return '<button type="button" class="pdf-reader__match" data-match="' + i + '"><b>стр. ' + m.page + '</b> …' + escapeHtml(m.snippet) + '…</button>';
              }).join('')
            : '<div class="pdf-reader__match-empty">В тексте документа нет вхождений «' + escapeHtml(query) + '».</div>';
        }
        if (matches.length) go(matches[0].page);
      });
    }

    function escapeHtml(s) {
      return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    if (searchRun) searchRun.addEventListener('click', runSearch);
    if (searchInput) searchInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } });
    if (searchClear) searchClear.addEventListener('click', function () {
      if (searchInput) searchInput.value = '';
      if (searchCount) searchCount.textContent = '';
      if (searchResults) { searchResults.hidden = true; searchResults.innerHTML = ''; }
      matches = [];
    });
    if (searchResults) searchResults.addEventListener('click', function (e) {
      var b = e.target.closest('[data-match]');
      if (!b) return;
      var m = matches[Number(b.getAttribute('data-match'))];
      if (m) { go(m.page); b.classList.add('is-active'); }
    });

    el.querySelectorAll('[data-prev]').forEach(function (b) { b.addEventListener('click', function () { go(pageNo - 1); }); });
    el.querySelectorAll('[data-next]').forEach(function (b) { b.addEventListener('click', function () { go(pageNo + 1); }); });
    el.querySelectorAll('[data-zoom-out]').forEach(function (b) { b.addEventListener('click', function () { setZoom(zoom / 1.2); }); });
    el.querySelectorAll('[data-zoom-in]').forEach(function (b) { b.addEventListener('click', function () { setZoom(zoom * 1.2); }); });
    el.querySelectorAll('[data-zoom-fit]').forEach(function (b) { b.addEventListener('click', function () { zoom = 1; render(); }); });
    if (pageInput) pageInput.addEventListener('change', function () { go(parseInt(pageInput.value, 10) || 1); });

    var fsBtn = el.querySelector('[data-fullscreen]');
    if (fsBtn) {
      fsBtn.addEventListener('click', function () {
        el.classList.toggle('is-fullscreen');
        fsBtn.setAttribute('aria-pressed', String(el.classList.contains('is-fullscreen')));
        setTimeout(render, 60);
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && el.classList.contains('is-fullscreen')) { el.classList.remove('is-fullscreen'); setTimeout(render, 60); }
    });

    var resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(render, 150);
    });

    setStatus('Загрузка PDF…');
    window.pdfjsLib.getDocument({ url: src, withCredentials: false }).promise.then(function (doc) {
      pdf = doc;
      total = doc.numPages;
      setStatus('');
      updateInfo();
      render();
    }).catch(function (err) {
      setStatus('Не удалось загрузить PDF: ' + (err && err.message ? err.message : 'неизвестная ошибка') + '. Скачайте файл по ссылке.', true);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-pdf-reader]').forEach(initReader);
  });
})();
