/* AI-помощник NIVA WIKI.
 * Режим по умолчанию — локальный retrieval по корпусу ассистента: отвечает только
 * фактами из энциклопедии, со ссылками, статусом и источником. Если данных нет —
 * честно сообщает об отсутствии. Генеративный backend включается через
 * window.NIVA_AI_ENDPOINT (секреты только на сервере).
 */
(function () {
  'use strict';

  var root = document.body ? document.body.dataset.root || '' : '';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var GAP_KEY = 'niva-ai-gaps-v1';
  var DIALOG_KEY = 'niva-ai-dialog-v1';
  var MAX_HISTORY = 14;
  var NOT_FOUND = 'К сожалению, информация по вашему запросу пока отсутствует в нашей энциклопедии.';

  var STATUS = {
    'verified-official': { label: 'Подтверждено заводской документацией', short: 'Заводская документация', tone: 'green' },
    'verified-multiple': { label: 'Подтверждено несколькими надёжными источниками', short: 'Несколько источников', tone: 'green' },
    'verified-single': { label: 'Подтверждено одним надёжным источником', short: 'Один источник', tone: 'blue' },
    'needs-confirmation': { label: 'Требует дополнительной проверки', short: 'Требует проверки', tone: 'amber' },
    educational: { label: 'Учебный или справочный материал', short: 'Справочный материал', tone: 'gray' },
    'applicability-unknown': { label: 'Применимость не установлена', short: 'Применимость ?', tone: 'gray' }
  };

  var STOP = ('и в во на не ни но а или же ли бы это этот эта эти тот та те как так что чтобы где когда ' +
    'какой какая какие каких каком какую кто чем чего чему почему зачем сколько есть был была были быть ' +
    'мне меня мой моя мое мои тебя твой ваш ваша ваше наши наша мы вы ты он она оно они его ее их ' +
    'по по-моему при от до из к ко о об обо у с со для без над под между через после перед около ' +
    'можно нужно надо подскажи покажи найди расскажи объясни помоги пожалуйста плиз').split(' ');

  var SYNONYMS = {
    'фара': 'фара свет ближний дальний',
    'фары': 'фара свет ближний дальний',
    'фар': 'фара свет ближний дальний',
    'ближн': 'ближний свет фара',
    'дальн': 'дальний свет фара',
    'габарит': 'габарит свет фонарь',
    'бензонасос': 'бензонасос топливный насос',
    'бензонасоса': 'бензонасос топливный насос',
    'насос': 'насос топливный бензонасос',
    'эбу': 'электронный блок управления эбу',
    'ecu': 'электронный блок управления эбу',
    'контроллер': 'электронный блок управления эбу контроллер',
    'разъем': 'разъём разъем соединение коннектор',
    'разъема': 'разъём разъем соединение коннектор',
    'разъём': 'разъём разъем соединение коннектор',
    'жгут': 'жгут проводка провода',
    'проводк': 'проводка жгут провода',
    'распиновк': 'распиновка контакты выводы пин',
    'пин': 'контакт вывод распиновка',
    'контакт': 'контакт вывод распиновка',
    'предохранит': 'предохранитель реле монтажный блок',
    'предохранитель': 'предохранитель реле монтажный блок',
    'реле': 'реле предохранитель монтажный блок',
    'датчик': 'датчик',
    'зарядк': 'зарядка аккумулятор генератор',
    'аккумулятор': 'аккумулятор зарядка генератор',
    'генератор': 'генератор зарядка',
    'стартер': 'стартер пуск двигатель',
    'вентилятор': 'вентилятор охлаждение радиатор',
    'троит': 'троит нестабильно двигатель',
    'глохн': 'глохнет двигатель',
    'не запускается': 'пуск стартер двигатель не запускается',
    'не работает': 'не работает неисправность',
    'не включается': 'не включается неисправность',
    'схем': 'схема электрическая',
    'момент': 'момент затяжки',
    'затяжк': 'момент затяжки',
    'греет': 'перегрев нагревается греется',
    'троит': 'троение пропуски зажигания',
    'чек': 'check engine ошибка неисправность',
    'давлен': 'давление масла',
    'температур': 'температура датчик',
    'оборот': 'обороты холостой ход',
    'холостой': 'холостой ход обороты',
    'масл': 'масло смазка',
    'антифриз': 'антифриз охлаждение',
    'расход': 'расход топливо',
    'бардач': 'вещевой ящик',
    'бордач': 'вещевой ящик',
    'перчаточ': 'вещевой ящик',
    'вещев': 'вещевой ящик',
    'лампочк': 'лампа освещение',
    'подсветк': 'подсветка освещение',
    'комплектац': 'комплектация оснащение',
    'оснащен': 'оснащение комплектация',
    'характеристик': 'характеристики',
    'расположен': 'расположение находится',
    'находит': 'расположение находится'
  };

  var INTENTS = [
    { id: 'dtc', re: /(P\d{4}|код ошибки|коды ошибок|dtc|ошибк[аи] ЭСУД)/i, kinds: { dtc: 4 } },
    { id: 'pinout', re: /(распинов|пин\b|контакт|вывод|разъ[её]м|разъем|жгут)/i, kinds: { pinout: 4, connector: 2 } },
    { id: 'fuse', re: /(предохран|реле|монтажн|лампоч|подсветк|вещев|бардач|бордач|перчаточ)/i, kinds: { fuse: 4, scheme: 1 } },
    { id: 'scheme', re: /(схем|электросхем|проводк|жгут|электрическ)/i, kinds: { scheme: 2.5, connector: 1.5, diagram: 2 } },
    { id: 'fault', re: /(не запуск|не работ|не включ|троит|глохн|перегрев|ошибк|стук|шум|течь|теч|дым|зарядк|стартер|бензонасос|вентилятор|датчик|неисправ)/i, kinds: { fault: 3, procedure: 1 } },
    { id: 'torque', re: /(момент|затяж|н[·.]?м\b|нм)/i, kinds: { torque: 4 } },
    { id: 'spec', re: /(характеристик|объем|мощност|расход|масл|антифриз|заправочн|комплектац|оснащен|(?:^|\s)шин|вязкост|api|acea)/i, kinds: { spec: 2, equipment: 1.5 } },
    { id: 'config', re: /(комплектац|оснащен|версии|какие были|что входило|FAM|GLC|GLS|LC\b|LE\+?|L\b)/i, kinds: { configuration: 3, trim: 2, period: 1 } },
    { id: 'vehicle', re: /(истори|когда начали|когда выпуска|производств|поколен|рестайлинг|модельный год)/i, kinds: { vehicle: 3, period: 2 } },
    { id: 'where', re: /(где|располож|находит|стоит)/i, kinds: { component: 1, unit: 1, fuse: 1 } }
  ];

  var ENTITY_RULES = [
    { id: 'central-lock', re: /(центральн[а-яё]*\s+замок|центральн[а-яё]*\s+запира|централк)/i, strong: ['запира', 'центральн', 'блокиров'], kinds: { component: 2.5, unit: 1.8, procedure: 1.3, fuse: 1.5 } },
    { id: 'glovebox', re: /(бардач|бордач|перчаточ|вещев)/i, strong: ['вещев', 'ящик'], kinds: { fuse: 2.5, component: 1.2, procedure: 1 } },
    { id: 'wiper', re: /(стеклоочист|дворник|щетк)/i, strong: ['стеклоочист', 'дворник', 'щетк'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } },
    { id: 'heater', re: /(отопител|печк|обдув)/i, strong: ['отопител', 'печк'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } },
    { id: 'starter', re: /(стартер|пуск[а-яё]* двигател)/i, strong: ['стартер', 'пуск'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } },
    { id: 'generator', re: /(генератор|зарядк)/i, strong: ['генератор', 'зарядк'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } },
    { id: 'fuel-pump', re: /(бензонасос|топливн[а-яё]* насос)/i, strong: ['бензонасос', 'насос'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } },
    { id: 'thermostat', re: /термостат/i, strong: ['термостат'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } },
    { id: 'fan', re: /(вентилятор|охлажд)/i, strong: ['вентилятор', 'охлажд'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } },
    { id: 'brake-pads', re: /(колодк|тормозн[а-яё]* колод)/i, strong: ['колодк'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2 } },
    { id: 'spark-plugs', re: /(свеч|свеч[а-яё]* зажиган)/i, strong: ['свеч'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2 } },
    { id: 'battery', re: /(аккумулятор|акб)/i, strong: ['аккумулятор', 'акб'], kinds: { component: 2.5, unit: 1.5, procedure: 1.2, fuse: 1.2 } }
  ];

  var state = {
    chunks: null,
    idf: null,
    total: 0,
    messages: [],
    pending: false,
    endpoint: null
  };

  /* ---------------------------- утилиты ---------------------------- */

  function normalize(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^a-zа-я0-9]+/g, ' ')
      .trim();
  }

  function stem(token) {
    if (!token || token.length < 5) return token;
    var endings = ['ами', 'ями', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'ой', 'ей', 'ый', 'ий', 'ая', 'ое', 'ые', 'ых', 'ам', 'ям', 'ом', 'ем', 'ую', 'юю', 'ов', 'ев', 'ах', 'ях', 'а', 'я', 'ы', 'и', 'е', 'у', 'о', 'ь'];
    for (var i = 0; i < endings.length; i++) {
      var e = endings[i];
      if (token.length - e.length >= 4 && token.slice(-e.length) === e) return token.slice(0, -e.length);
    }
    return token;
  }

  function tokensOf(str) {
    return normalize(str).split(' ').filter(function (t) { return t.length > 1 && STOP.indexOf(t) === -1; });
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function statusInfo(status) {
    return STATUS[status] || STATUS['needs-confirmation'];
  }

  function statusBadge(status) {
    var s = statusInfo(status);
    return '<span class="ai-badge ai-badge--' + s.tone + '" title="' + escapeHtml(s.label) + '">' + escapeHtml(s.short) + '</span>';
  }

  function markdownLite(text) {
    var html = escapeHtml(text);
    // Жирный текст
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Инлайновый код
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    var lines = html.split(/\n+/);
    var out = [];
    var inList = false;
    lines.forEach(function (line) {
      var trimmed = line.trim();
      if (/^[-*•]\s+/.test(trimmed)) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push('<li>' + trimmed.replace(/^[-*•]\s+/, '') + '</li>');
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        if (trimmed) out.push('<p>' + trimmed + '</p>');
      }
    });
    if (inList) out.push('</ul>');
    return out.join('');
  }

  function renderBackendAnswer(data) {
    var html = markdownLite(String(data.answer || ''));
    if (data.applicabilityWarning) {
      html += '<div class="callout callout--warning" style="margin:10px 0"><div class="callout__body"><strong>Применимость</strong><p>' + escapeHtml(data.applicabilityWarning) + '</p></div></div>';
    }
    var list = Array.isArray(data.citations) ? data.citations : (Array.isArray(data.sources) ? data.sources : []);
    if (list.length) {
      html += '<div class="ai-cite">Источники: ' + list.slice(0, 4).map(function (s, i) {
        var label = (i + 1) + '. ' + escapeHtml(s.title || 'Источник');
        if (s.url) return '<a href="' + escapeHtml(root + String(s.url).replace(/^\//, '')) + '">' + label + '</a>';
        return label;
      }).join(' · ');
      if (list[0].statusLabel) html += ' · ' + statusBadge(list[0].status);
      html += '</div>';
    }
    if (Array.isArray(data.related) && data.related.length) {
      html += '<div class="ai-links" style="margin-top:8px">' + data.related.slice(0, 4).map(function (r) {
        if (!r.url) return '';
        return '<a href="' + escapeHtml(root + String(r.url).replace(/^\//, '')) + '">' + escapeHtml(r.title || 'Материал') + ' →</a>';
      }).join('') + '</div>';
    }
    return html;
  }

  function sourceLine(chunks) {
    var seen = {};
    var parts = [];
    chunks.forEach(function (c) {
      (c.sources || []).forEach(function (s) {
        var key = (s.title || '') + '|' + (s.url || '');
        if (seen[key]) return;
        seen[key] = 1;
        var title = escapeHtml(s.title || 'Источник');
        if (s.url) {
          var url = /^https?:/i.test(s.url) ? s.url : root + s.url;
          parts.push('<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' + title + '</a>');
        } else {
          parts.push(title);
        }
      });
    });
    return parts.slice(0, 3).join(' · ');
  }

  function chunkLinks(chunks, limit) {
    var out = [];
    var seen = {};
    chunks.slice(0, limit || 5).forEach(function (c) {
      var href = root + c.url + (c.anchor ? '#' + c.anchor : '');
      if (seen[href]) return;
      seen[href] = 1;
      out.push('<a href="' + escapeHtml(href) + '">' + escapeHtml(c.title) + ' →</a>');
    });
    return out.length ? '<div class="ai-links">' + out.join('') + '</div>' : '';
  }

  /* ------------------------- загрузка корпуса ------------------------- */

  function loadChunks() {
    if (window.NIVA_CHUNKS) {
      state.chunks = window.NIVA_CHUNKS;
      prepareIndex();
      return Promise.resolve(state.chunks);
    }
    if (state.loading) return state.loading;
    state.loading = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = root + 'assets/js/assistant-chunks.js';
      script.onload = function () {
        state.chunks = window.NIVA_CHUNKS || [];
        prepareIndex();
        resolve(state.chunks);
      };
      script.onerror = function () { reject(new Error('assistant-index-load-failed')); };
      document.head.appendChild(script);
    });
    return state.loading;
  }

  function prepareIndex() {
    if (state.idf || !state.chunks) return;
    var df = {};
    state.chunks.forEach(function (c) {
      c._n = normalize([c.title, c.text, c.part, c.system, c.unit].join(' '));
      c._stems = {};
      var toks = c._n.split(' ').filter(Boolean);
      var seen = {};
      toks.forEach(function (t) {
        var st = stem(t);
        if (!seen[st]) { seen[st] = 1; df[st] = (df[st] || 0) + 1; }
        c._stems[st] = 1;
      });
    });
    state.total = state.chunks.length;
    state.idf = {};
    Object.keys(df).forEach(function (k) {
      state.idf[k] = Math.log(1 + state.total / df[k]);
    });
  }

  /* --------------------------- retrieval --------------------------- */

  function detectIntent(query) {
    for (var i = 0; i < INTENTS.length; i++) {
      if (INTENTS[i].re.test(query)) return INTENTS[i];
    }
    var q = normalize(query);
    var entity = null;
    for (var j = 0; j < ENTITY_RULES.length; j++) {
      if (ENTITY_RULES[j].re.test(q)) { entity = ENTITY_RULES[j]; break; }
    }
    if (entity) {
      var symptom = /(не работает|не работают|не включа|не запуска|не открыва|не закрыва|не горит|перестал|отказ|сломал)/i.test(q);
      return { id: symptom ? 'component-symptom' : 'component', entity: entity, kinds: entity.kinds };
    }
    if (/(не работает|не работают|не включа|не запуска|не открыва|не закрыва|не горит|перестал|отказ|сломал)/i.test(q)) {
      return { id: 'fault', kinds: { fault: 3, procedure: 1 } };
    }
    return null;
  }

  function expandTokens(tokens) {
    var out = [];
    var seen = {};
    tokens.forEach(function (t) {
      if (!seen[t]) { seen[t] = 1; out.push({ token: t, weight: 1 }); }
      var st = stem(t);
      if (!seen[st]) { seen[st] = 1; out.push({ token: st, weight: 1 }); }
      Object.keys(SYNONYMS).forEach(function (key) {
        if (t.indexOf(key) !== -1 || key.indexOf(t) !== -1) {
          tokensOf(SYNONYMS[key]).forEach(function (s) {
            if (!seen[s]) { seen[s] = 1; out.push({ token: s, weight: 0.45 }); }
          });
        }
      });
    });
    return out;
  }

  function snippet(text, queryTokens) {
    if (!text) return '';
    var sentences = text.split(/(?<=[.!?])\s+/).slice(0, 8);
    var best = '';
    var bestScore = 0;
    sentences.forEach(function (sentence) {
      var n = normalize(sentence);
      var score = 0;
      queryTokens.forEach(function (t) { if (n.indexOf(t) !== -1) score++; });
      if (score > bestScore) { bestScore = score; best = sentence; }
    });
    if (!best) return '';
    best = best.length > 340 ? best.slice(0, 337) + '…' : best;
    return best;
  }

  function retrieve(query, contextQueries) {
    if (!state.chunks) return [];
    var rawTokens = tokensOf(query);
    if (!rawTokens.length) return [];
    var expanded = expandTokens(rawTokens);
    var intent = detectIntent(query);
    var qNorm = normalize(query);
    var contextTokens = [];
    (contextQueries || []).forEach(function (q) { contextTokens = contextTokens.concat(tokensOf(q)); });

    var results = [];
    state.chunks.forEach(function (c) {
      var score = 0;
      var matched = 0;
      expanded.forEach(function (entry) {
        if (!entry.token) return;
        var inTitle = normalize(c.title).indexOf(entry.token) !== -1;
        var inHay = c._n.indexOf(entry.token) !== -1;
        var inStem = !!c._stems[entry.token] || c._n.indexOf(stem(entry.token)) !== -1;
        var w = state.idf[entry.token] || 0.7;
        if (inHay) { score += w * entry.weight; matched++; }
        else if (inStem) { score += w * 0.7 * entry.weight; matched++; }
        if (inTitle) score += (state.idf[entry.token] || 0.7) * 0.8;
      });
      if (!matched) return;

      if (c._n.indexOf(qNorm) !== -1) score += 6;
      if (intent && intent.kinds[c.kind]) score += intent.kinds[c.kind];
      if (contextTokens.length && c._n.indexOf(contextTokens[contextTokens.length - 1]) !== -1) score += 0.6;

      var st = statusInfo(c.status);
      score += { green: 0.9, blue: 0.6, amber: 0.25, gray: 0.1 }[st.tone] || 0;

      var active = window.NIVA_ACTIVE_CONFIG || null;
      if (active) {
        if ((c.configs || []).indexOf(active.id) !== -1) score += 3;
        var years = c.years;
        if (years && active.year) {
          score += active.year >= years.from && active.year <= years.to ? 1.5 : -0.4;
        }
      }
      results.push({ chunk: c, score: score });
    });

    results.sort(function (a, b) { return b.score - a.score; });
    return results;
  }

  /* ------------------------- ответы ------------------------- */

  function citeBlock(chunks) {
    var top = chunks[0];
    var html = '<div class="ai-cite">' + statusBadge(top.status);
    var src = sourceLine(chunks);
    if (src) html += ' Источник: ' + src;
    html += '</div>';
    return html;
  }

  function answerFuse(matches) {
    var fuses = matches.filter(function (m) { return m.chunk.kind === 'fuse'; }).slice(0, 5);
    if (!fuses.length) return null;
    var html = '<p>По справочнику предохранителей и реле:</p><ul>';
    fuses.forEach(function (m) {
      var x = m.chunk.extra || {};
      html += '<li><strong>' + escapeHtml(x.code || m.chunk.title) + '</strong> — ' +
        escapeHtml(x.rating || '—') + ', ' + escapeHtml((m.chunk.text.match(/Назначение: ([^.]+)/) || [])[1] || x.purpose || '') +
        '. Блок: ' + escapeHtml(x.block || '—') + ' (' + escapeHtml(x.variantTitle || '') + ').</li>';
    });
    html += '</ul>' + citeBlock(fuses.map(function (m) { return m.chunk; })) + chunkLinks(fuses.map(function (m) { return m.chunk; }), 3);
    html += '<p class="ai-disclaimer">Нумерация и номиналы зависят от года выпуска и комплектации — сверяйте с выбранной конфигурацией автомобиля.</p>';
    return html;
  }

  function answerFault(matches, query) {
    var genericFaultWords = ['не', 'работает', 'работ', 'включается', 'запускается', 'лампочка', 'лампа', 'свет', 'подсветка', 'бардачок', 'вещевой', 'ящик'];
    var qTokens = tokensOf(query || '').filter(function (t) { return genericFaultWords.indexOf(stem(t)) === -1 && genericFaultWords.indexOf(t) === -1; });
    var faults = matches.filter(function (m) {
      if (m.chunk.kind !== 'fault') return false;
      var hay = normalize(m.chunk.title + ' ' + m.chunk.text);
      return qTokens.some(function (t) { return hay.indexOf(stem(t)) !== -1 || hay.indexOf(t) !== -1; });
    }).slice(0, 2);
    if (!faults.length) return null;
    var top = faults[0].chunk;
    var x = top.extra || {};
    var html = '<p>Похоже на неисправность «' + escapeHtml(top.title) + '».</p>';
    if (x.causes && x.causes.length) {
      html += '<p><strong>Возможные причины:</strong></p><ul>' + x.causes.slice(0, 5).map(function (c) { return '<li>' + escapeHtml(c) + '</li>'; }).join('') + '</ul>';
    }
    if (x.diagnostics && x.diagnostics.length) {
      html += '<p><strong>Что проверить:</strong></p><ul>' + x.diagnostics.slice(0, 5).map(function (c) { return '<li>' + escapeHtml(c) + '</li>'; }).join('') + '</ul>';
    }
    html += '<p>Это вероятные причины по материалам энциклопедии, а не установленный диагноз. Чтобы сузить поиск, уточните: год выпуска и двигатель, когда именно проявляется неисправность, есть ли ошибки на панели приборов.</p>';
    html += citeBlock([top]) + chunkLinks(faults.map(function (m) { return m.chunk; }), 2);
    html += '<p class="ai-disclaimer">Проверки в электрических цепях и топливной системе выполняйте только с соблюдением мер безопасности. При отсутствии опыта доверьте диагностику квалифицированному специалисту.</p>';
    return html;
  }

  function answerScheme(matches, intent) {
    var schemes = matches.filter(function (m) {
      return ['scheme', 'connector', 'diagram'].indexOf(m.chunk.kind) !== -1;
    }).slice(0, 6);
    if (!schemes.length) return null;
    var html = '<p>В энциклопедии есть следующие материалы по схемам:</p><ul>';
    schemes.forEach(function (m) {
      html += '<li><a href="' + escapeHtml(root + m.chunk.url + (m.chunk.anchor ? '#' + m.chunk.anchor : '')) + '">' + escapeHtml(m.chunk.title) + '</a>';
      var ex = m.chunk.extra || {};
      if (ex.categoryLabel) html += ' — ' + escapeHtml(ex.categoryLabel);
      if (m.chunk.years) html += ' · ' + m.chunk.years.from + '–' + m.chunk.years.to;
      html += '</li>';
    });
    html += '</ul>' + citeBlock(schemes.map(function (m) { return m.chunk; })) + chunkLinks(schemes.map(function (m) { return m.chunk; }), 3);
    html += '<p class="ai-disclaimer">Учебные SVG-схемы помечены как реконструкции; оригинальные схемы имеют источник и статус проверки на своей странице.</p>';
    return html;
  }

  function answerDtc(matches) {
    var list = matches.filter(function (m) { return m.chunk.kind === 'dtc'; }).slice(0, 5);
    if (!list.length) return null;
    var html = '<p>Подтверждённые коды неисправностей:</p><ul>';
    list.forEach(function (m) {
      var ex = m.chunk.extra || {};
      html += '<li><strong>' + escapeHtml(ex.code || m.chunk.title) + '</strong> — ' + escapeHtml(m.chunk.title.replace(/^[A-Z]\d{4}\s*—\s*/, '')) +
        (ex.category ? '. Категория: ' + escapeHtml(ex.category) : '') + '</li>';
    });
    html += '</ul>' + citeBlock(list.map(function (m) { return m.chunk; })) + chunkLinks(list.map(function (m) { return m.chunk; }), 3);
    html += '<p class="ai-disclaimer">Код указывает на цепь/систему, а не обязательно на конкретную деталь. Проверяйте по официальной методике; при отсутствии опыта обратитесь к специалисту.</p>';
    return html;
  }

  function answerPinout(matches, query) {
    var pins = matches.filter(function (m) { return m.chunk.kind === 'pinout'; });
    var genericWords = ['распинов', 'разъем', 'разъема', 'разъём', 'разъёма', 'контакт', 'контакты', 'пин', 'вывод', 'выводы', 'схем', 'схема', 'жгут', 'года', 'год', 'версия', 'версии'];
    var specificPinTokens = tokensOf(query).filter(function (t) { return !genericWords.some(function (g) { return t.indexOf(g) === 0; }) && !/^\d+$/.test(t); });
    var specificPins = pins.filter(function (m) {
      var hay = normalize(m.chunk.title + ' ' + m.chunk.text);
      return specificPinTokens.every(function (t) { return hay.indexOf(stem(t)) !== -1 || hay.indexOf(t) !== -1; });
    });
    if (pins.length && specificPinTokens.length && specificPins.length) {
      var qPin = (query.match(/(?:контакт|пин|вывод)\s*(\d{1,3})/i) || [])[1];
      var filtered = qPin ? specificPins.filter(function (m) { return String(m.chunk.extra && m.chunk.extra.pin) === qPin; }) : specificPins;
      var list = (filtered.length ? filtered : specificPins).slice(0, 10);
      var html = '<p>Подтверждённые контакты по материалам энциклопедии:</p><ul>';
      list.forEach(function (m) {
        var ex = m.chunk.extra || {};
        html += '<li><strong>' + escapeHtml(ex.connectorTitle || '') + '</strong>, контакт ' + escapeHtml(String(ex.pin)) + ': ' + escapeHtml(ex.signal || '—') + (ex.wire ? ' (провод: ' + escapeHtml(ex.wire) + ')' : '') + '</li>';
      });
      html += '</ul>' + citeBlock(list.map(function (m) { return m.chunk; })) + chunkLinks(list.map(function (m) { return m.chunk; }), 3);
      html += '<p class="ai-disclaimer">Цвета проводов и контакты без подтверждения в таблицах не указываются. Сверяйте номер ЭБУ и жгут по документации.</p>';
      return html;
    }
    var connectors = matches.filter(function (m) { return m.chunk.kind === 'connector'; }).slice(0, 6);
    if (!connectors.length) return null;
    var generic = ['разъем', 'разъема', 'разъём', 'разъёма', 'распиновк', 'распиновка', 'пин', 'контакт', 'контакты', 'вывод', 'выводы', 'схем', 'схема', 'соединен', 'года', 'год', 'версии', 'версия'];
    var specificTokens = tokensOf(query).filter(function (t) { return generic.indexOf(stem(t)) === -1 && generic.indexOf(t) === -1 && !/^\d+$/.test(t); });
    if (!specificTokens.length) return null;
    var specific = connectors.filter(function (m) {
      if (m.score < 6) return false;
      var hay = normalize(m.chunk.title);
      return specificTokens.every(function (t) { return hay.indexOf(stem(t)) !== -1 || hay.indexOf(t) !== -1; });
    });
    if (!specific.length) return null;
    var html = '<p>Подтверждённой таблицы контактов для этого разъёма в энциклопедии нет. Есть изображение/схема разъёма:</p><ul>';
    specific.slice(0, 4).forEach(function (m) {
      html += '<li><a href="' + escapeHtml(root + m.chunk.url + (m.chunk.anchor ? '#' + m.chunk.anchor : '')) + '">' + escapeHtml(m.chunk.title) + '</a></li>';
    });
    html += '</ul>' + citeBlock(specific.slice(0, 3).map(function (m) { return m.chunk; }));
    return html;
  }

  function answerComponent(matches, intent) {
    var entity = intent && intent.entity;
    if (!entity) return null;
    var list = matches.filter(function (m) {
      if (['component', 'unit', 'procedure', 'fuse'].indexOf(m.chunk.kind) === -1) return false;
      var hay = normalize(m.chunk.title + ' ' + m.chunk.text);
      if (entity.id === 'central-lock') {
        if (hay.indexOf('запира') !== -1) return true;
        if (hay.indexOf('блокиров') !== -1 && hay.indexOf('двер') !== -1) return true;
        if (hay.indexOf('центральн') !== -1 && hay.indexOf('двер') !== -1) return true;
        return false;
      }
      return (entity.strong || []).some(function (t) { return hay.indexOf(stem(t)) !== -1 || hay.indexOf(t) !== -1; });
    }).slice(0, 3);
    if (!list.length) return null;
    var html = '<p>В энциклопедии есть материалы по этому узлу:</p><ul>';
    list.forEach(function (m) {
      html += '<li><a href="' + escapeHtml(root + m.chunk.url + (m.chunk.anchor ? '#' + m.chunk.anchor : '')) + '">' + escapeHtml(m.chunk.title) + '</a> — ' + escapeHtml(snippet(m.chunk.text, tokensOf(state.lastQuery || '')) || m.chunk.text.slice(0, 220)) + '</li>';
    });
    html += '</ul>' + citeBlock(list) + chunkLinks(list, 3);
    if (intent.id === 'component-symptom') {
      html += '<p class="ai-disclaimer">Это материалы по узлу, а не установленный диагноз. Подтверждённой записи именно об этой неисправности может не быть — уточните симптом и проверьте цепь по схеме.</p>';
    }
    return html;
  }

  function answerConfig(matches) {
    var list = matches.filter(function (m) { return ['configuration', 'trim', 'period'].indexOf(m.chunk.kind) !== -1; }).slice(0, 6);
    if (!list.length) return null;
    var html = '<p>Подтверждённые конфигурации и комплектации в энциклопедии:</p><ul>';
    list.forEach(function (m) {
      var c = m.chunk;
      var years = c.years ? (c.years.from === c.years.to ? c.years.from : c.years.from + '–' + c.years.to) : '';
      html += '<li><a href="' + escapeHtml(root + c.url + (c.anchor ? '#' + c.anchor : '')) + '">' + escapeHtml(c.title) + '</a>' +
        (years ? ' — ' + years + ' гг.' : '') + '</li>';
    });
    html += '</ul>' + citeBlock(list.map(function (m) { return m.chunk; })) + chunkLinks(list.map(function (m) { return m.chunk; }), 2);
    html += '<p class="ai-disclaimer">Полное сравнение конфигураций — в разделе «Автомобили»; точная комплектация конкретной машины проверяется по VIN.</p>';
    return html;
  }

  function answerVehicle(matches) {
    var list = matches.filter(function (m) { return ['vehicle', 'period'].indexOf(m.chunk.kind) !== -1; }).slice(0, 3);
    if (!list.length) return null;
    var html = '<p>По материалам энциклопедии:</p>';
    list.forEach(function (m) {
      html += '<p><strong>' + escapeHtml(m.chunk.title) + '</strong>: ' + escapeHtml(snippet(m.chunk.text, tokensOf(state.lastQuery || '')) || m.chunk.text.slice(0, 300)) + '</p>';
    });
    html += citeBlock(list.map(function (m) { return m.chunk; })) + chunkLinks(list.map(function (m) { return m.chunk; }), 2);
    return html;
  }

  function answerQuote(matches, intent) {
    var top = matches[0];
    if (!top) return null;
    var quote = snippet(top.chunk.text, tokensOf(state.lastQuery || ''));
    if (!quote) return null;
    var whereIntent = intent && intent.id === 'where';
    var hasLocation = /(располож|находит|под |над |слева|справа|в блоке|в салоне|под панель|в моторн|на панели|за |перед )/i.test(quote);
    var html = '';
    if (whereIntent && !hasLocation) {
      html += '<p>Точного описания расположения в материалах энциклопедии нет. Ближайший подтверждённый материал:</p>';
    } else {
      html += '<p>В материалах энциклопедии указано:</p>';
    }
    html += '<blockquote class="ai-quote">' + escapeHtml(quote) + '</blockquote>';
    if (intent && intent.id === 'torque') html = '<p>По данным энциклопедии:</p><blockquote class="ai-quote">' + escapeHtml(quote) + '</blockquote>';
    html += citeBlock(matches.slice(0, 3).map(function (m) { return m.chunk; }));
    html += chunkLinks(matches.slice(0, 3).map(function (m) { return m.chunk; }), 3);
    return html;
  }

  function answerGeneric(matches) {
    var top = matches[0];
    if (!top) return null;
    var quote = snippet(top.chunk.text, tokensOf(state.lastQuery || ''));
    if (quote) return answerQuote(matches, null);
    var html = '<p>Точной формулировки в базе нет, но есть близкие материалы:</p><ul>';
    matches.slice(0, 5).forEach(function (m) {
      html += '<li><a href="' + escapeHtml(root + m.chunk.url + (m.chunk.anchor ? '#' + m.chunk.anchor : '')) + '">' + escapeHtml(m.chunk.title) + '</a> — ' + escapeHtml(m.chunk.system || m.chunk.kind) + '</li>';
    });
    html += '</ul>';
    return html;
  }

  function classifyMissing(intent, query) {
    if (intent) {
      return { pinout: 'pinout', fuse: 'fuse', scheme: 'scheme', fault: 'fault', torque: 'torque', spec: 'spec' }[intent.id] || 'general';
    }
    if (/датчик/i.test(query)) return 'sensor';
    if (/комплектац/i.test(query)) return 'trim';
    if (/(год|20\d\d)/.test(query)) return 'year-difference';
    if (/(распинов|контакт|вывод)/i.test(query)) return 'pinout';
    return 'general';
  }

  function logGap(query, intent, reason) {
    try {
      var list = JSON.parse(localStorage.getItem(GAP_KEY) || '[]');
      var cfg = window.NIVA_ACTIVE_CONFIG ? window.NIVA_ACTIVE_CONFIG.id : '';
      var norm = normalize(query);
      var found = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].norm === norm && list[i].config === cfg) { found = list[i]; break; }
      }
      var now = new Date().toISOString();
      if (found) {
        found.count = (found.count || 1) + 1;
        found.lastAt = now;
        found.missing = reason;
      } else {
        list.unshift({
          id: 'g' + Date.now().toString(36),
          question: query.slice(0, 300),
          norm: norm,
          intent: intent ? intent.id : 'general',
          missing: reason,
          config: cfg,
          count: 1,
          firstAt: now,
          lastAt: now
        });
      }
      localStorage.setItem(GAP_KEY, JSON.stringify(list.slice(0, 200)));
    } catch (e) { /* localStorage может быть недоступен */ }
  }

  /* --------------------------- рендер --------------------------- */

  function addMessage(role, html, save) {
    var msg = { role: role, html: html, at: Date.now() };
    state.messages.push(msg);
    if (save !== false) persistDialog();
    renderMessages();
  }

  function persistDialog() {
    try {
      var dialog = state.messages.slice(-MAX_HISTORY).map(function (m) { return { role: m.role, html: m.html }; });
      sessionStorage.setItem(DIALOG_KEY, JSON.stringify(dialog));
    } catch (e) {}
  }

  function restoreDialog() {
    try {
      var raw = sessionStorage.getItem(DIALOG_KEY);
      if (!raw) return;
      var dialog = JSON.parse(raw);
      if (Array.isArray(dialog) && dialog.length) state.messages = dialog;
    } catch (e) {}
  }

  function renderMessages() {
    var box = $('[data-ai-messages]');
    if (!box) return;
    if (!state.messages.length) {
      box.innerHTML = greetingHtml();
      bindSuggestions(box);
      return;
    }
    box.innerHTML = state.messages.map(function (m) {
      return '<div class="ai-msg ai-msg--' + m.role + '">' + m.html + '</div>';
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  function greetingHtml() {
    var cfg = window.NIVA_ACTIVE_CONFIG;
    var html = '<div class="ai-empty"><p><strong>Чем помочь?</strong> Спросите обычным языком — я найду ответ в материалах энциклопедии и покажу источник.</p>' +
      '<div class="ai-suggest">' +
      '<button type="button" data-ai-suggest="Где находится лампа ближнего света?">Где лампа ближнего света?</button>' +
      '<button type="button" data-ai-suggest="Какой предохранитель отвечает за ближний свет?">Предохранитель ближнего света</button>' +
      '<button type="button" data-ai-suggest="Покажи электрическую схему фар">Схема фар</button>' +
      '<button type="button" data-ai-suggest="Не запускается двигатель">Не запускается двигатель</button>' +
      '</div>' +
      (cfg ? '<p style="margin-top:8px">Контекст: ' + escapeHtml(cfg.title || cfg.id) + '.</p>' : '') +
      '</div>';
    return html;
  }

  function bindSuggestions(scope) {
    $$('[data-ai-suggest]', scope).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var q = btn.getAttribute('data-ai-suggest');
        ask(q);
      });
    });
  }

  /* --------------------------- обработка --------------------------- */

  function findAnswer(query) {
    var context = state.messages.filter(function (m) { return m.role === 'user'; }).map(function (m) { return m.q || ''; }).slice(-3);
    var matches = retrieve(query, context);
    var intent = detectIntent(query);
    var topScore = matches.length ? matches[0].score : 0;

    if (topScore < 3.2) {
      logGap(query, intent, classifyMissing(intent, query));
      return { html: '<p>' + escapeHtml(NOT_FOUND) + '</p>' };
    }

    var html = null;
    if (intent) {
      if (intent.id === 'fuse') html = answerFuse(matches);
      if (!html && intent.id === 'dtc') html = answerDtc(matches);
      if (!html && intent.id === 'pinout') html = answerPinout(matches, query);
      if (!html && intent.id === 'fault') html = answerFault(matches, query);
      if (!html && (intent.id === 'component' || intent.id === 'component-symptom')) html = answerComponent(matches, intent);
      if (!html && intent.id === 'scheme') html = answerScheme(matches, intent);
      if (!html && intent.id === 'config') html = answerConfig(matches);
      if (!html && intent.id === 'vehicle') html = answerVehicle(matches);
      if (!html && (intent.id === 'where' || intent.id === 'spec' || intent.id === 'torque')) html = answerQuote(matches, intent);
    } else {
      html = answerGeneric(matches);
    }

    if (!html) {
      logGap(query, intent, classifyMissing(intent, query));
      html = '<p>' + escapeHtml(NOT_FOUND) + '</p>';
      if (intent && intent.id === 'pinout') {
        var connLinks = matches.filter(function (m) { return m.chunk.kind === 'connector'; }).slice(0, 3).map(function (m) { return m.chunk; });
        if (connLinks.length) {
          html += '<p class="ai-disclaimer">В энциклопедии есть только схемы разъёмов без подтверждённой распиновки контактов.</p>' + chunkLinks(connLinks, 2);
        }
      }
    }
    if (intent && intent.id === 'pinout' && html && html.indexOf(NOT_FOUND) === -1) {
      logGap(query, intent, 'pinout');
    }
    return { html: html };
  }

  function ask(question) {
    var text = String(question || '').trim();
    if (!text || state.pending) return;
    var input = $('[data-ai-input]');
    if (input) input.value = '';
    state.lastQuery = text;
    addMessage('user', '<p>' + escapeHtml(text) + '</p>');
    state.messages[state.messages.length - 1].q = text;
    persistDialog();
    showTyping(true);
    state.pending = true;

    loadChunks().then(function () {
      if (state.endpoint) return askBackend(text);
      return null;
    }).then(function (backendHtml) {
      setTimeout(function () {
        var html = backendHtml || findAnswer(text).html;
        addMessage('bot', html);
        showTyping(false);
        state.pending = false;
      }, 260);
    }).catch(function () {
      setTimeout(function () {
        addMessage('bot', '<p>' + escapeHtml(NOT_FOUND) + '</p><p class="ai-disclaimer">Не удалось загрузить индекс энциклопедии. Обычный поиск продолжает работать.</p>');
        showTyping(false);
        state.pending = false;
      }, 200);
    });
  }

  function askBackend(question) {
    var payload = {
      question: question,
      config: window.NIVA_ACTIVE_CONFIG || null,
      history: state.messages.slice(-6).map(function (m) { return { role: m.role, text: m.q || '' }; })
    };
    return fetch(state.endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      if (!data || !data.answer) return null;
      var mode = $('[data-ai-mode]');
      if (mode) mode.textContent = data.mode === 'llm' ? 'AI-бэкенд · генеративный режим' : 'AI-бэкенд · ответ по базе';
      if (!data.found) {
        logGap(question, detectIntent(question), classifyMissing(detectIntent(question), question));
        // Не подменяем честный not-found локальным ответом: показываем его и связанные материалы.
        return renderBackendAnswer(data);
      }
      return renderBackendAnswer(data);
    }).catch(function (err) {
      var mode = $('[data-ai-mode]');
      if (mode) mode.textContent = /http 429/.test(String(err && err.message)) ? 'AI-бэкенд: лимит запросов · локальный ответ' : 'AI-бэкенд недоступен · локальный режим';
      return null;
    });
  }

  function showTyping(on) {
    var el = $('[data-ai-typing]');
    if (el) el.hidden = !on;
    if (on) {
      var box = $('[data-ai-messages]');
      if (box) box.scrollTop = box.scrollHeight;
    }
  }

  /* --------------------------- панель --------------------------- */

  function getEndpoint() {
    if (window.NIVA_AI_ENDPOINT) return window.NIVA_AI_ENDPOINT;
    try {
      var override = new URLSearchParams(window.location.search).get('aiEndpoint');
      if (override) return override;
    } catch (e) {}
    var meta = document.querySelector('meta[name="niva-ai-endpoint"]');
    return meta ? meta.getAttribute('content') : null;
  }

  function syncContext() {
    var el = $('[data-ai-context]');
    if (!el) return;
    var cfg = window.NIVA_ACTIVE_CONFIG;
    if (cfg) {
      el.hidden = false;
      el.textContent = 'Контекст: ' + (cfg.title || cfg.id);
    } else {
      el.hidden = true;
    }
  }

  function openPanel() {
    var panel = $('#ai-panel');
    if (!panel) return;
    panel.hidden = false;
    syncContext();
    loadChunks().catch(function () {});
    renderMessages();
    var input = $('[data-ai-input]');
    if (input) setTimeout(function () { input.focus(); }, 60);
  }

  function closePanel() {
    var panel = $('#ai-panel');
    if (panel) panel.hidden = true;
  }

  function newDialog() {
    state.messages = [];
    state.lastQuery = '';
    try { sessionStorage.removeItem(DIALOG_KEY); } catch (e) {}
    renderMessages();
    var input = $('[data-ai-input]');
    if (input) input.focus();
  }

  function init() {
    var panel = $('#ai-panel');
    if (!panel) return;
    state.endpoint = getEndpoint();
    var mode = $('[data-ai-mode]');
    if (mode && state.endpoint) mode.textContent = 'AI-бэкенд подключён';

    $$('[data-ai-open]').forEach(function (b) { b.addEventListener('click', openPanel); });
    $$('[data-ai-close]').forEach(function (b) { b.addEventListener('click', closePanel); });
    $$('[data-ai-new]').forEach(function (b) { b.addEventListener('click', newDialog); });
    var form = $('[data-ai-form]');
    var input = $('[data-ai-input]');
    if (form && input) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        ask(input.value);
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) closePanel();
    });
    restoreDialog();
    renderMessages();
    syncContext();
    document.addEventListener('niva-config-changed', function () { syncContext(); });
    // Явная ссылка на помощника (?ai=1&q=...) — это действие пользователя, а не автозапуск.
    try {
      var params = new URLSearchParams(location.search);
      if (params.get('ai') === '1') {
        openPanel();
        var preset = params.get('q');
        if (preset) ask(preset);
      }
    } catch (e) {}
    if (window.NIVA_MODE === 'admin') {
      var ctx = $('[data-ai-context]');
      if (ctx) { ctx.hidden = false; ctx.textContent = 'Административный режим'; }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // Публичный интерфейс для тестов и внешних сценариев.
  window.NivaAI = {
    ask: ask,
    open: openPanel,
    close: closePanel,
    newDialog: newDialog,
    findAnswer: findAnswer,
    retrieve: retrieve,
    logGap: logGap,
    GAP_KEY: GAP_KEY
  };
})();
