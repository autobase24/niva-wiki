/* Чебылёв Н. — клиентская логика энциклопедии Chevrolet Niva 2017 */
(function () {
  'use strict';

  var root = document.body ? document.body.dataset.root || '' : '';
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ------------------------------------------------------------------ */
  /*  Тема                                                              */
  /* ------------------------------------------------------------------ */
  function initTheme() {
    var toggles = $$('[data-theme-toggle]');
    if (!toggles.length) return;
    var meta = document.querySelector('meta[name="theme-color"]');

    function sync() {
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      toggles.forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(dark));
        var label = btn.querySelector('[data-theme-label]');
        if (label) label.textContent = dark ? 'Светлая тема' : 'Тёмная тема';
      });
      if (meta) meta.setAttribute('content', dark ? '#070d17' : '#0b1320');
    }

    toggles.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (dark) document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', 'dark');
        try { localStorage.setItem('niva-theme', dark ? 'light' : 'dark'); } catch (e) {}
        sync();
      });
    });
    sync();
  }

  /* ------------------------------------------------------------------ */
  /*  Мобильная навигация                                               */
  /* ------------------------------------------------------------------ */
  function initNav() {
    var sidebar = $('.sidebar');
    var openBtn = $('[data-nav-open]');
    var backdrop = $('.nav-backdrop');
    if (!sidebar || !openBtn) return;

    function open() {
      sidebar.classList.add('is-open');
      if (backdrop) backdrop.hidden = false;
      document.body.style.overflow = 'hidden';
      openBtn.setAttribute('aria-expanded', 'true');
    }
    function close() {
      sidebar.classList.remove('is-open');
      if (backdrop) backdrop.hidden = true;
      document.body.style.overflow = '';
      openBtn.setAttribute('aria-expanded', 'false');
    }
    openBtn.addEventListener('click', open);
    $$('[data-nav-close]').forEach(function (b) { b.addEventListener('click', close); });
    if (backdrop) backdrop.addEventListener('click', close);
    $$('.sidebar a').forEach(function (a) { a.addEventListener('click', close); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', function () { if (window.innerWidth > 1180) close(); });
  }

  /* ------------------------------------------------------------------ */
  /*  Поиск                                                              */
  /* ------------------------------------------------------------------ */
  var searchApi = { normalize: normalize, search: searchEntries };

  function normalize(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^a-zа-я0-9]+/g, ' ')
      .trim();
  }

  function searchEntries(query, limit) {
    var index = window.NIVA_SEARCH || [];
    var q = normalize(query);
    if (!q) return [];
    var tokens = q.split(' ').filter(Boolean);
    var qCompact = q.replace(/ /g, '');
    var results = [];

    for (var i = 0; i < index.length; i++) {
      var item = index[i];
      var hay = item.s || normalize(item.title + ' ' + (item.subtitle || '') + ' ' + (item.part || ''));
      var score = 0;
      var allFound = true;
      for (var t = 0; t < tokens.length; t++) {
        var tok = tokens[t];
        var idx = hay.indexOf(tok);
        if (idx === -1) { allFound = false; break; }
        score += 6;
        if (idx === 0 || hay.charAt(idx - 1) === ' ') score += 10;
        if (tok.length > 3) score += 2;
      }
      if (!allFound) continue;
      var compactHay = hay.replace(/ /g, '');
      if (qCompact.length > 2 && compactHay.indexOf(qCompact) !== -1) score += 26;
      if (item.title && normalize(item.title).indexOf(q) === 0) score += 24;
      if (item.part && normalize(item.part).replace(/ /g, '').indexOf(qCompact) !== -1) score += 30;
      var weights = { system: 5, unit: 4, component: 3, diagram: 2, procedure: 2, document: 1, page: 1 };
      score += weights[item.type] || 0;
      results.push({ item: item, score: score });
    }
    results.sort(function (a, b) { return b.score - a.score; });
    var cap = limit || 40;
    return results.slice(0, cap).map(function (r) { return r.item; });
  }

  function initSearch() {
    var form = $('#site-search');
    var input = $('[data-search-input]');
    var panel = $('[data-search-panel]');
    if (!form || !input || !panel) return;
    var hits = [];
    var focused = -1;

    function openPanel() { panel.hidden = false; }
    function closePanel() { panel.hidden = true; focused = -1; }

    function iconFor(type) {
      return {
        system: 'grid', unit: 'layers', component: 'boltFastener', diagram: 'schematic',
        procedure: 'wrench', document: 'file', page: 'info', vehicle: 'car', section: 'grid',
        dtc: 'warning', pinout: 'plug', sensor: 'sensor', legend: 'book', fault: 'warning'
      }[type] || 'search';
    }
    function typeLabel(type) {
      return {
        system: 'Система', unit: 'Узел', component: 'Деталь', diagram: 'Схема',
        procedure: 'Работа', document: 'Документ', page: 'Страница', vehicle: 'Автомобиль', section: 'Раздел',
        dtc: 'Код DTC', pinout: 'Распиновка', sensor: 'Датчик/ЭБУ', legend: 'Легенда', fault: 'Неисправность'
      }[type] || '';
    }
    var groupOrder = ['fault', 'vehicle', 'dtc', 'pinout', 'sensor', 'legend', 'system', 'unit', 'component', 'diagram', 'procedure', 'document', 'page', 'section'];

    function render(query) {
      if (!query || query.trim().length < 2) { closePanel(); return; }
      var results = searchEntries(query, 10);
      hits = results;
      if (!results.length) {
        panel.innerHTML = '<div class="search-panel__empty">По запросу «' + escapeHtml(query) + '» ничего не найдено. Попробуйте номер детали или другое слово.</div>';
        openPanel();
        return;
      }
      var groups = {};
      results.forEach(function (r) { (groups[r.type] = groups[r.type] || []).push(r); });
      var html = '';
      groupOrder.forEach(function (type) {
        if (!groups[type]) return;
        html += '<div class="search-panel__group"><div class="search-panel__label">' + typeLabel(type) + '</div>';
        groups[type].forEach(function (r) {
          html += '<a class="search-hit" href="' + root + r.url + '">' +
            '<span class="search-hit__icon">' + svgIcon(iconFor(type)) + '</span>' +
            '<span class="search-hit__body"><span class="search-hit__title">' + highlight(r.title, query) + '</span>' +
            '<span class="search-hit__meta">' + escapeHtml(r.subtitle || '') + '</span></span>' +
            '<span class="search-hit__type">' + typeLabel(type) + '</span></a>';
        });
        html += '</div>';
      });
      html += '<a class="search-panel__all" href="' + root + 'search.html?q=' + encodeURIComponent(query) + '"><span>Все результаты по запросу</span><span>→</span></a>';
      panel.innerHTML = html;
      openPanel();
      focused = -1;
    }

    var timer;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      var value = input.value;
      timer = setTimeout(function () { render(value); }, 110);
    });
    input.addEventListener('focus', function () { if (input.value.trim().length > 1) render(input.value); });
    var searchClear = form.querySelector('[data-search-clear]');
    function syncClear() { form.classList.toggle('has-value', !!input.value.trim()); }
    input.addEventListener('input', syncClear);
    if (searchClear) searchClear.addEventListener('click', function () {
      input.value = '';
      syncClear();
      closePanel();
      input.focus();
    });
    syncClear();
    input.addEventListener('keydown', function (e) {
      var items = $$('.search-hit', panel);
      if (e.key === 'ArrowDown' && !panel.hidden) {
        e.preventDefault();
        focused = Math.min(focused + 1, items.length - 1);
        items.forEach(function (el, i) { el.classList.toggle('is-focused', i === focused); });
        if (items[focused]) items[focused].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp' && !panel.hidden) {
        e.preventDefault();
        focused = Math.max(focused - 1, 0);
        items.forEach(function (el, i) { el.classList.toggle('is-focused', i === focused); });
      } else if (e.key === 'Enter' && focused >= 0 && items[focused]) {
        e.preventDefault();
        window.location.href = items[focused].getAttribute('href');
      } else if (e.key === 'Escape') {
        closePanel();
        input.blur();
      }
    });
    document.addEventListener('click', function (e) {
      if (!form.contains(e.target)) closePanel();
    });
    form.addEventListener('submit', function () { closePanel(); });

    window.addEventListener('keydown', function (e) {
      var isK = e.key === 'k' || e.key === 'K';
      if (isK && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        input.focus();
        input.select();
      }
      if (e.key === '/' && document.activeElement !== input && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        e.preventDefault();
        input.focus();
      }
    });
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function highlight(text, query) {
    var safe = escapeHtml(text);
    var q = normalize(query);
    if (!q) return safe;
    var tokens = normalize(text).split(' ').filter(Boolean);
    // простая подсветка первого совпавшего слова без потери исходной разметки
    var words = q.split(' ').filter(function (w) { return w.length > 2; });
    words.forEach(function (w) {
      var re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
      safe = safe.replace(re, '<mark>$1</mark>');
    });
    return safe;
  }

  function svgIcon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  /* ------------------------------------------------------------------ */
  /*  Фильтры списков (мультивыбор, поиск, сброс, счётчик)              */
  /* ------------------------------------------------------------------ */
  function initFilters() {
    $$('[data-filterable]').forEach(function (scope) {
      var items = $$('[data-filter-item]', scope);
      if (!items.length) items = $$('[data-filter-item]');
      if (!items.length) return;
      var chips = $$('[data-filter-chip]', scope);
      var selects = $$('[data-filter-select]', scope);
      var input = $('[data-filter-text]', scope);
      var searchBtn = $('[data-filter-search]', scope);
      var clearBtn = $('[data-filter-clear]', scope);
      var resetBtn = $('[data-filter-reset]', scope);
      var counter = $('[data-filter-count]', scope);
      var emptyState = $('[data-filter-empty]', scope) || $('[data-filter-empty]');
      var state = {};

      function valuesOf(item, key) {
        var raw = item.getAttribute('data-' + key) || '';
        // мультизначные ключи: системы и теги хранятся через пробел
        if (key === 'system' || key === 'tag' || key === 'unit') return raw.split(/\s+/).filter(Boolean);
        return raw ? [raw] : [];
      }

      function matches(item, ignoreKey) {
        if (input && input.value.trim()) {
          var tokens = normalize(input.value).split(' ').filter(Boolean);
          var hay = item.getAttribute('data-search') || '';
          for (var t = 0; t < tokens.length; t++) {
            if (hay.indexOf(tokens[t]) === -1) return false;
          }
        }
        for (var key in state) {
          if (key === ignoreKey) continue;
          var set = state[key];
          if (!set || !set.size) continue;
          var vals = valuesOf(item, key);
          var ok = false;
          set.forEach(function (v) { if (vals.indexOf(v) !== -1) ok = true; });
          if (!ok) return false;
        }
        return true;
      }

      function syncChips() {
        chips.forEach(function (chip) {
          var key = chip.getAttribute('data-filter-key');
          var val = chip.getAttribute('data-filter-value');
          var set = state[key];
          var active = val ? !!set && set.has(val) : !set || !set.size;
          chip.classList.toggle('is-active', active);
          chip.setAttribute('aria-pressed', active ? 'true' : 'false');
          var countEl = chip.querySelector('.count');
          if (!countEl) return;
          var n = 0;
          if (!val) {
            items.forEach(function (it) { if (matches(it, key)) n++; });
          } else {
            items.forEach(function (it) {
              if (matches(it, key) && valuesOf(it, key).indexOf(val) !== -1) n++;
            });
          }
          countEl.textContent = n;
          chip.disabled = n === 0 && !!val;
        });
      }

      function syncUrl() {
        if (!scope.hasAttribute('data-filter-url')) return;
        var params = new URLSearchParams(window.location.search);
        ['type', 'system', 'category', 'status', 'format', 'source', 'severity', 'difficulty', 'tag', 'season', 'brand', 'size', 'studded', 'segment', 'fitment', 'unit'].forEach(function (key) {
          params.delete(key);
          var set = state[key];
          if (set && set.size) params.set(key, Array.from(set).join(','));
        });
        var qs = params.toString();
        history.replaceState({}, '', window.location.pathname + (qs ? '?' + qs : ''));
      }

      function apply(updateUrl) {
        var shown = 0;
        items.forEach(function (item) {
          var ok = matches(item);
          item.classList.toggle('is-hidden', !ok);
          if (ok) shown++;
        });
        if (counter) counter.textContent = shown + ' из ' + items.length;
        if (emptyState) emptyState.hidden = shown !== 0;
        syncChips();
        if (updateUrl !== false) syncUrl();
      }

      chips.forEach(function (chip) {
        chip.addEventListener('click', function () {
          var key = chip.getAttribute('data-filter-key');
          var value = chip.getAttribute('data-filter-value');
          if (!state[key]) state[key] = new Set();
          if (!value) {
            state[key].clear();
          } else if (state[key].has(value)) {
            state[key].delete(value);
          } else {
            state[key].add(value);
          }
          apply();
        });
      });

      selects.forEach(function (sel) {
        sel.addEventListener('change', function () {
          var key = sel.getAttribute('data-filter-key');
          if (!state[key]) state[key] = new Set();
          state[key].clear();
          if (sel.value) state[key].add(sel.value);
          apply();
        });
      });

      if (input) {
        var timer;
        var wrap = input.closest('.filter-search');
        function syncClear() { if (wrap) wrap.classList.toggle('has-value', !!input.value.trim()); }
        input.addEventListener('input', function () {
          syncClear();
          clearTimeout(timer);
          timer = setTimeout(function () { apply(); }, 140);
        });
        syncClear();
      }
      if (searchBtn) searchBtn.addEventListener('click', function () { apply(); if (input) input.focus(); });
      if (clearBtn) clearBtn.addEventListener('click', function () {
        if (input) input.value = '';
        var wrap = input && input.closest('.filter-search');
        if (wrap) wrap.classList.remove('has-value');
        apply();
        if (input) input.focus();
      });
      if (resetBtn) resetBtn.addEventListener('click', function () {
        state = {};
        chips.forEach(function (c) { c.classList.remove('is-active'); });
        selects.forEach(function (s) { s.value = ''; });
        if (input) input.value = '';
        var wrap = input && input.closest('.filter-search');
        if (wrap) wrap.classList.remove('has-value');
        apply();
      });

      // предустановленные фильтры из адресной строки
      var params = new URLSearchParams(window.location.search);
      ['type', 'system', 'category', 'status', 'format', 'source', 'severity', 'difficulty', 'tag', 'season', 'brand', 'size', 'studded', 'segment', 'fitment', 'unit'].forEach(function (key) {
        var raw = params.get(key);
        if (!raw) return;
        state[key] = new Set(raw.split(',').filter(Boolean));
        selects.forEach(function (sel) {
          if (sel.getAttribute('data-filter-key') === key && sel.value === '' && raw.indexOf(',') === -1) {
            var exists = Array.prototype.some.call(sel.options, function (o) { return o.value === raw; });
            if (exists) sel.value = raw;
          }
        });
      });
      apply(false);
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Появление карточек при прокрутке                                  */
  /* ------------------------------------------------------------------ */
  function initReveal() {
    var selector = '.system-grid > *, .diagram-grid > *, .doc-grid > *, .doc-grid--3 > *, .component-grid > *, .photo-grid > *, .unit-grid > *, .mod-grid > *, .scheme-grid > *';
    var els = $$(selector);
    if (!els.length) return;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) return;
    var below = [];
    els.forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight - 30) {
        el.classList.add('reveal', 'is-visible');
      } else {
        el.classList.add('reveal');
        below.push(el);
      }
    });
    if (!below.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -30px 0px', threshold: 0.05 });
    below.forEach(function (el) { io.observe(el); });
    // страховка: если observer не сработал, показываем карточки принудительно
    setTimeout(function () {
      below.forEach(function (el) { el.classList.add('is-visible'); });
    }, 1400);
  }

  /* ------------------------------------------------------------------ */
  /*  Лайтбокс для фотографий                                           */
  /* ------------------------------------------------------------------ */
  function initLightbox() {
    var box = $('#lightbox');
    var triggers = $$('[data-lightbox]');
    if (!box || !triggers.length) return;
    var img = box.querySelector('[data-lightbox-img]');
    var title = box.querySelector('[data-lightbox-title]');
    var credit = box.querySelector('[data-lightbox-credit]');
    var items = [];
    var index = 0;

    triggers.forEach(function (el) {
      items.push({
        src: el.getAttribute('data-lightbox'),
        title: el.getAttribute('data-title') || '',
        credit: el.getAttribute('data-credit') || ''
      });
    });

    function show(i) {
      if (!items.length) return;
      index = (i + items.length) % items.length;
      var item = items[index];
      img.src = item.src;
      img.alt = item.title;
      title.textContent = item.title;
      credit.innerHTML = item.credit;
      box.hidden = false;
      requestAnimationFrame(function () { box.classList.add('is-open'); });
      document.body.style.overflow = 'hidden';
    }
    function close() {
      box.classList.remove('is-open');
      document.body.style.overflow = '';
      setTimeout(function () { box.hidden = true; }, 200);
    }
    triggers.forEach(function (el, i) {
      el.addEventListener('click', function (e) { e.preventDefault(); show(i); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(i); } });
    });
    var closeBtn = box.querySelector('[data-lightbox-close]');
    if (closeBtn) closeBtn.addEventListener('click', close);
    box.addEventListener('click', function (e) { if (e.target === box || e.target.classList.contains('lightbox__body')) close(); });
    box.querySelectorAll('[data-lightbox-prev]').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); show(index - 1); }); });
    box.querySelectorAll('[data-lightbox-next]').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); show(index + 1); }); });
    window.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(index - 1);
      if (e.key === 'ArrowRight') show(index + 1);
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Справочник предохранителей: выбор строки → карточка               */
  /* ------------------------------------------------------------------ */
  function initFuseDirectory() {
    var scope = $('[data-fuse-directory]');
    var detail = $('#fuse-detail');
    if (!scope || !detail) return;
    var rows = $$('[data-fuse-code]', scope);
    var fields = {
      code: detail.querySelector('[data-fuse-field="code"]'),
      type: detail.querySelector('[data-fuse-field="type"]'),
      rating: detail.querySelector('[data-fuse-field="rating"]'),
      purpose: detail.querySelector('[data-fuse-field="purpose"]'),
      circuit: detail.querySelector('[data-fuse-field="circuit"]'),
      location: detail.querySelector('[data-fuse-field="location"]'),
      notes: detail.querySelector('[data-fuse-field="notes"]'),
      source: detail.querySelector('[data-fuse-field="source"]')
    };
    function select(row) {
      rows.forEach(function (r) { r.classList.remove('is-selected'); r.setAttribute('aria-selected', 'false'); });
      row.classList.add('is-selected');
      row.setAttribute('aria-selected', 'true');
      Object.keys(fields).forEach(function (key) {
        if (!fields[key]) return;
        fields[key].textContent = row.getAttribute('data-' + key) || '—';
      });
      if (detail.hasAttribute('data-scroll') && window.innerWidth < 1180) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    rows.forEach(function (row) {
      row.addEventListener('click', function (e) {
        if (e.target.closest('a')) return;
        select(row);
      });
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(row); } });
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Просмотрщик схем                                                  */
  /* ------------------------------------------------------------------ */
  function initViewers() {
    $$('[data-viewer]').forEach(function (viewer) {
      var stage = $('[data-stage]', viewer);
      var canvas = $('[data-canvas]', viewer);
      var img = $('.viewer__img', viewer);
      var label = $('[data-zoom-label]', viewer);
      if (!stage || !canvas || !img) return;

      var scale = 1, tx = 0, ty = 0;
      var min = 0.25, max = 5;

      function apply() {
        canvas.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
        if (label) label.textContent = Math.round(scale * 100) + '%';
      }
      function reset() {
        scale = 1;
        tx = 0; ty = 0;
        // небольшие фрагменты (например, схемы разъёмов) показываем крупнее
        if (img && img.naturalWidth && img.naturalWidth < 520 && stage.clientWidth > 200) {
          scale = Math.min(4, Math.max(1, (stage.clientWidth - 90) / img.naturalWidth));
        }
        apply();
      }
      function zoom(factor, cx, cy) {
        var next = Math.min(max, Math.max(min, scale * factor));
        if (next === scale) return;
        var rect = stage.getBoundingClientRect();
        var px = cx == null ? rect.width / 2 : cx - rect.left;
        var py = cy == null ? rect.height / 2 : cy - rect.top;
        var ox = (px - rect.width / 2 - tx) / scale;
        var oy = (py - rect.height / 2 - ty) / scale;
        scale = next;
        tx = px - rect.width / 2 - ox * scale;
        ty = py - rect.height / 2 - oy * scale;
        apply();
      }

      $$('[data-zoom-in]', viewer).forEach(function (b) { b.addEventListener('click', function () { zoom(1.2); }); });
      $$('[data-zoom-out]', viewer).forEach(function (b) { b.addEventListener('click', function () { zoom(1 / 1.2); }); });
      $$('[data-zoom-reset]', viewer).forEach(function (b) { b.addEventListener('click', reset); });

      stage.addEventListener('wheel', function (e) {
        e.preventDefault();
        zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
      }, { passive: false });

      var dragging = false, lastX = 0, lastY = 0;
      stage.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        dragging = true;
        lastX = e.clientX; lastY = e.clientY;
        stage.setPointerCapture(e.pointerId);
      });
      stage.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        tx += e.clientX - lastX;
        ty += e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        apply();
      });
      stage.addEventListener('pointerup', function () { dragging = false; });
      stage.addEventListener('pointercancel', function () { dragging = false; });
      stage.addEventListener('dblclick', function (e) { zoom(1.5, e.clientX, e.clientY); });

      var fsBtn = $('[data-fullscreen]', viewer);
      if (fsBtn) {
        fsBtn.addEventListener('click', function () {
          viewer.classList.toggle('is-fullscreen');
          fsBtn.setAttribute('aria-pressed', String(viewer.classList.contains('is-fullscreen')));
        });
      }
      document.addEventListener('keydown', function (e) {
        if (viewer.classList.contains('is-fullscreen') && e.key === 'Escape') viewer.classList.remove('is-fullscreen');
      });
      img.addEventListener('load', reset);
      if (img.complete) reset();
      apply();
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Просмотрщик PDF                                                   */
  /* ------------------------------------------------------------------ */
  function initPdfViewers() {
    $$('[data-pdf-viewer]').forEach(function (viewer) {
      var iframe = $('iframe', viewer);
      if (!iframe) return;
      var base = iframe.getAttribute('data-src') || iframe.getAttribute('src');
      var pageInput = $('[data-pdf-page]', viewer);
      var total = parseInt(viewer.getAttribute('data-pages') || '0', 10);
      var zoomSelect = $('[data-pdf-zoom]', viewer);
      var page = 1;
      var zoom = 'page-width';

      function url() {
        return base + '?v=' + encodeURIComponent(zoom) + '#page=' + page + '&zoom=' + zoom;
      }
      function load() {
        iframe.setAttribute('src', url());
        if (pageInput) pageInput.value = page;
      }
      function go(n) {
        page = Math.min(total || n, Math.max(1, n));
        load();
      }
      if (pageInput) {
        pageInput.addEventListener('change', function () { go(parseInt(pageInput.value, 10) || 1); });
      }
      $$('[data-pdf-prev]', viewer).forEach(function (b) { b.addEventListener('click', function () { go(page - 1); }); });
      $$('[data-pdf-next]', viewer).forEach(function (b) { b.addEventListener('click', function () { go(page + 1); }); });
      if (zoomSelect) {
        zoomSelect.addEventListener('change', function () { zoom = zoomSelect.value; load(); });
      }
      $$('[data-pdf-jump]', viewer).forEach(function (b) {
        b.addEventListener('click', function () { go(parseInt(b.getAttribute('data-pdf-jump'), 10) || 1); });
      });
      load();
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Подсветка блока при переходе по глубокой ссылке                   */
  /* ------------------------------------------------------------------ */
  function initAnchorHighlight() {
    if (!location.hash || location.hash.length < 2) return;
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.add('is-search-target');
    var timer = setTimeout(function () { el.classList.remove('is-search-target'); }, 6000);
    el.addEventListener('click', function () { clearTimeout(timer); }, { once: true });
  }

  /* ------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initNav();
    initSearch();
    initFilters();
    initReveal();
    initLightbox();
    initFuseDirectory();
    initViewers();
    initPdfViewers();
    initAnchorHighlight();
  });

  window.NivaSearch = searchApi;
})();


