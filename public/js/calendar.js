(function() {
  'use strict';

  var MESES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  var DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  var DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  var TIPOS = {
    reuniao: { label: 'Reunião', cor: '#2563EB' },
    backup: { label: 'Backup', cor: '#22C55E' },
    desenvolvimento: { label: 'Desenvolvimento', cor: '#A855F7' },
    planejamento: { label: 'Planejamento', cor: '#F97316' },
    rotina: { label: 'Rotina', cor: '#EAB308' },
    outro: { label: 'Outro', cor: '#94A3B8' }
  };

  var LEGACY_TIPOS = {
    daily: 'desenvolvimento',
    publicacao: 'rotina'
  };

  var PRESETS = {
    'seg-qui': [1, 2, 3, 4],
    'seg-sex': [1, 5],
    'dias-uteis': [1, 2, 3, 4, 5]
  };

  var currentYear;
  var currentMonth;
  var viewMode = 'month';
  var weekStart = null;
  var monthData = [];
  var weekData = [];
  var rotinasCache = [];
  var todayData = [];
  var upcomingLimit = 5;
  var selectedDateKey = null;
  var formMode = 'unico';
  var editingRecAtivo = true;

  function u() {
    return window.MCUtils;
  }

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function dateKey(y, m, d) {
    return y + '-' + pad(m) + '-' + pad(d);
  }

  function parseKey(key) {
    var p = key.split('-');
    return { y: parseInt(p[0], 10), m: parseInt(p[1], 10), d: parseInt(p[2], 10) };
  }

  function formatDayLabel(key) {
    var p = parseKey(key);
    return pad(p.d) + ' de ' + MESES[p.m - 1] + ' de ' + p.y;
  }

  function formatWeekday(key) {
    var p = parseKey(key);
    var dt = new Date(p.y, p.m - 1, p.d);
    return DIAS[dt.getDay()];
  }

  function toInputTime(iso) {
    var dt = new Date(iso);
    return pad(dt.getHours()) + ':' + pad(dt.getMinutes());
  }

  function toInputDateFromIso(iso) {
    var dt = new Date(iso);
    return dateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }

  function isToday(y, m, d) {
    var now = new Date();
    return now.getFullYear() === y && now.getMonth() + 1 === m && now.getDate() === d;
  }

  function formatDiasSemana(dias) {
    return (dias || []).slice().sort(function(a, b) { return a - b; }).map(function(d) {
      return DIAS_CURTOS[d] || d;
    }).join(', ');
  }

  function normalizeTipoKey(tipo) {
    if (TIPOS[tipo]) return tipo;
    if (LEGACY_TIPOS[tipo]) return LEGACY_TIPOS[tipo];
    return 'outro';
  }

  function eventCor(item) {
    if (item.cor) return item.cor;
    return TIPOS[normalizeTipoKey(item.tipo)].cor;
  }

  function tipoLabel(tipo) {
    return TIPOS[normalizeTipoKey(tipo)].label;
  }

  function formatRecorrencia(item) {
    if (!item.recorrente) return '';
    var dias = item.diasSemana || [];
    if (dias.length === 7) return 'Diário';
    if (dias.length === 5 && [1, 2, 3, 4, 5].every(function(d) { return dias.indexOf(d) >= 0; })) {
      return 'Diário · Dias úteis';
    }
    var freq = formatDiasSemana(dias);
    if (item.hora) freq += ' · ' + item.hora;
    return freq;
  }

  function googleBadge(item) {
    if (item.origem === 'google') {
      return '<span class="cal-google-badge" title="Do Google Agenda">G</span>';
    }
    if (item.google || item.googleEventId) {
      return '<span class="cal-google-badge cal-google-badge-sync" title="Sincronizado com Google">G</span>';
    }
    return '';
  }

  function maybeSyncGoogle() {
    return u().request('/agendamentos/google/status').then(function(st) {
      if (!st.connected || !st.syncEnabled || !st.syncOnOpen) return null;
      return u().request('/agendamentos/google/sync?mes=' + currentMonth + '&ano=' + currentYear, { method: 'POST' });
    }).catch(function() { return null; });
  }

  function syncGoogleManual() {
    var btn = document.getElementById('cal-sync-google');
    if (btn) btn.disabled = true;
    return u().request('/agendamentos/google/sync?mes=' + currentMonth + '&ano=' + currentYear, { method: 'POST' })
      .then(function(res) {
        if (res.skipped) {
          u().showToast(res.reason === 'not_connected' ? 'Conecte o Google em Configurações' : 'Sync desativado', true);
          return;
        }
        if (res.error) {
          u().showToast(res.error, true);
          return;
        }
        var s = res.stats || {};
        u().showToast('Google: ' + (s.imported || 0) + ' importados, ' + (s.exported || 0) + ' enviados');
        return refresh(false);
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() { if (btn) btn.disabled = false; });
  }

  function getWeekStart(date) {
    var d = new Date(date);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - d.getDay());
    return d;
  }

  function groupByDay(items) {
    var map = {};
    items.forEach(function(item) {
      var dt = new Date(item.dataHora);
      var key = dateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      if (!map[key]) map[key] = [];
      map[key].push(item);
    });
    Object.keys(map).forEach(function(key) {
      map[key].sort(function(a, b) {
        return new Date(a.dataHora) - new Date(b.dataHora);
      });
    });
    return map;
  }

  function loadMonth() {
    return u().request('/agendamentos?mes=' + currentMonth + '&ano=' + currentYear)
      .then(function(data) {
        monthData = data;
        return data;
      });
  }

  function loadWeek() {
    if (!weekStart) weekStart = getWeekStart(new Date());
    var end = new Date(weekStart);
    end.setDate(end.getDate() + 6);
    var de = dateKey(weekStart.getFullYear(), weekStart.getMonth() + 1, weekStart.getDate());
    var ate = dateKey(end.getFullYear(), end.getMonth() + 1, end.getDate());
    return u().request('/agendamentos/periodo?de=' + de + '&ate=' + ate)
      .then(function(data) {
        weekData = data;
        return data;
      });
  }

  function loadRotinas() {
    return u().request('/agendamentos/recorrentes').then(function(data) {
      rotinasCache = data;
      return data;
    });
  }

  function renderTipoLegend() {
    var legend = document.getElementById('cal-tipo-legend');
    if (!legend) return;
    legend.innerHTML = Object.keys(TIPOS).map(function(key) {
      return '<span class="cal-tipo-legend-item">' +
        '<span class="cal-tipo-legend-dot" style="background:' + TIPOS[key].cor + '"></span>' +
        TIPOS[key].label +
      '</span>';
    }).join('');
  }

  function renderEventMenu(item) {
    return '<div class="cal-event-menu">' +
      '<button type="button" class="icon-btn cal-event-menu-btn" data-menu-id="' + u().escapeAttr(String(item._id)) + '" title="Opções">' +
        u().icon('moreVertical', 14) +
      '</button>' +
      '<div class="cal-event-dropdown hidden" data-dropdown-id="' + u().escapeAttr(String(item._id)) + '">' +
        '<button type="button" data-edit-id="' + u().escapeAttr(String(item._id)) + '">Editar</button>' +
        '<button type="button" class="cal-event-delete" data-delete-id="' + u().escapeAttr(String(item._id)) + '">Excluir</button>' +
      '</div>' +
    '</div>';
  }

  function bindEventMenus(container, items) {
    if (!container) return;
    container.querySelectorAll('[data-menu-id]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-menu-id');
        var dropdown = container.querySelector('[data-dropdown-id="' + id + '"]');
        var wasOpen = dropdown && !dropdown.classList.contains('hidden');
        container.querySelectorAll('.cal-event-dropdown').forEach(function(el) { el.classList.add('hidden'); });
        if (dropdown && !wasOpen) dropdown.classList.remove('hidden');
      });
    });

    container.querySelectorAll('[data-edit-id]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var item = items.find(function(a) { return String(a._id) === btn.getAttribute('data-edit-id'); });
        if (item) openEditForm(item);
      });
    });

    container.querySelectorAll('[data-delete-id]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var item = items.find(function(a) { return String(a._id) === btn.getAttribute('data-delete-id'); });
        if (!item || !confirm('Excluir este agendamento?')) return;
        if (item.recorrente && item.recorrenciaId) {
          u().request('/agendamentos/recorrentes/' + item.recorrenciaId, { method: 'DELETE' })
            .then(function() { u().showToast('Rotina excluída'); refresh(); })
            .catch(function(err) { u().showToast(err.message, true); });
          return;
        }
        u().request('/agendamentos/' + item._id, { method: 'DELETE' })
          .then(function() { u().showToast('Agendamento excluído'); refresh(); })
          .catch(function(err) { u().showToast(err.message, true); });
      });
    });
  }

  function loadToday() {
    var now = new Date();
    var key = dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return u().request('/agendamentos/periodo?de=' + key + '&ate=' + key).then(function(data) {
      todayData = data;
      renderTodayPanel();
      return data;
    });
  }

  function renderTodayPanel() {
    var dateEl = document.getElementById('cal-hoje-date');
    var summaryEl = document.getElementById('cal-hoje-summary');
    var listEl = document.getElementById('cal-hoje-list');
    var emptyEl = document.getElementById('cal-hoje-empty');
    if (!dateEl || !listEl) return;

    var now = new Date();
    dateEl.innerHTML =
      '<span class="cal-hoje-date-day">' + pad(now.getDate()) + '</span>' +
      '<span class="cal-hoje-date-rest">' + MESES[now.getMonth()] + ' ' + now.getFullYear() + '</span>';

    if (!todayData.length) {
      if (summaryEl) summaryEl.innerHTML = '';
      listEl.innerHTML = '';
      if (emptyEl) emptyEl.classList.remove('hidden');
      return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    var nextTime = toInputTime(todayData[0].dataHora);
    if (summaryEl) {
      summaryEl.innerHTML =
        '<span class="cal-hoje-count">' + todayData.length + ' agendamento' + (todayData.length > 1 ? 's' : '') + '</span>' +
        '<span class="cal-hoje-next">Próximo: ' + nextTime + '</span>';
    }

    listEl.innerHTML = todayData.map(function(item) {
      var cor = eventCor(item);
      var recIcon = item.recorrente ? '<span class="cal-event-rec-icon" title="Rotina">' + u().icon('restore', 12) + '</span>' : '';
      return '<div class="cal-hoje-item" style="--event-color:' + cor + '">' +
        '<span class="cal-hoje-item-dot"></span>' +
        '<div class="cal-hoje-item-body">' +
          '<div class="cal-hoje-item-head">' +
            '<span class="cal-hoje-item-time">' + toInputTime(item.dataHora) + '</span>' +
            '<span class="cal-hoje-item-title">' + u().escapeHtml(item.titulo) + recIcon + googleBadge(item) + '</span>' +
          '</div>' +
          '<span class="cal-hoje-item-meta">' + (formatRecorrencia(item) || tipoLabel(item.tipo)) + '</span>' +
        '</div>' +
        renderEventMenu(item) +
      '</div>';
    }).join('');

    u().applyIcons();
    bindEventMenus(listEl, todayData);

    listEl.querySelectorAll('.cal-hoje-item-body').forEach(function(el, idx) {
      el.style.cursor = 'pointer';
      el.addEventListener('click', function() {
        if (todayData[idx]) openEditForm(todayData[idx]);
      });
    });
  }

  function loadUpcoming() {
    return u().request('/agendamentos/proximos').then(function(data) {
      var container = document.getElementById('cal-upcoming');
      var empty = document.getElementById('cal-upcoming-empty');
      var now = new Date();
      var todayKey = dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
      var filtered = data.filter(function(item) {
        var dt = new Date(item.dataHora);
        var key = dateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
        return key !== todayKey;
      }).slice(0, upcomingLimit);

      if (!filtered.length) {
        if (container) container.innerHTML = '';
        if (empty) empty.classList.remove('hidden');
        return;
      }

      if (empty) empty.classList.add('hidden');
      container.innerHTML = filtered.map(function(item) {
        var dt = new Date(item.dataHora);
        var day = pad(dt.getDate());
        var monthShort = MESES[dt.getMonth()].substring(0, 3).toUpperCase();
        var time = toInputTime(item.dataHora);
        var cor = eventCor(item);
        var weekday = DIAS_CURTOS[dt.getDay()];
        return '<button type="button" class="cal-upcoming-item" data-id="' + u().escapeAttr(String(item._id)) + '">' +
          '<div class="cal-upcoming-date" style="border-color:' + cor + '">' +
            '<span class="cal-upcoming-day">' + day + '</span>' +
            '<span class="cal-upcoming-month">' + monthShort + '</span>' +
          '</div>' +
          '<div class="cal-upcoming-info">' +
            '<span class="cal-upcoming-title">' +
              '<span class="cal-upcoming-dot" style="background:' + cor + '"></span>' +
              u().escapeHtml(item.titulo) + googleBadge(item) +
            '</span>' +
            '<span class="cal-upcoming-time">' + weekday + ' · ' + time + '</span>' +
          '</div>' +
        '</button>';
      }).join('');

      container.querySelectorAll('.cal-upcoming-item').forEach(function(btn) {
        btn.addEventListener('click', function() {
          var id = btn.getAttribute('data-id');
          var item = data.find(function(a) { return String(a._id) === id; });
          if (item) openEditForm(item);
        });
      });
    });
  }

  function populateMonthSelect() {
    var select = document.getElementById('cal-month-select');
    if (!select) return;

    var options = [];
    var startYear = currentYear - 1;
    var endYear = currentYear + 2;
    var y;
    var m;

    for (y = startYear; y <= endYear; y++) {
      for (m = 1; m <= 12; m++) {
        var val = y + '-' + pad(m);
        options.push('<option value="' + val + '">' + MESES[m - 1] + ' ' + y + '</option>');
      }
    }

    select.innerHTML = options.join('');
    select.value = currentYear + '-' + pad(currentMonth);
  }

  function updateNavLabel() {
    populateMonthSelect();
    var select = document.getElementById('cal-month-select');
    if (select && viewMode === 'month') {
      select.value = currentYear + '-' + pad(currentMonth);
    }
  }

  function renderCalendar() {
    var grid = document.getElementById('cal-grid');
    if (!grid) return;

    updateNavLabel();

    var byDay = groupByDay(monthData);
    var firstDay = new Date(currentYear, currentMonth - 1, 1);
    var startWeekday = firstDay.getDay();
    var daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
    var daysInPrev = new Date(currentYear, currentMonth - 1, 0).getDate();

    var cells = [];
    var i;

    for (i = startWeekday - 1; i >= 0; i--) {
      cells.push({ day: daysInPrev - i, other: true, m: currentMonth - 1, y: currentYear });
    }

    for (i = 1; i <= daysInMonth; i++) {
      cells.push({ day: i, other: false, m: currentMonth, y: currentYear });
    }

    var remaining = 42 - cells.length;
    for (i = 1; i <= remaining; i++) {
      cells.push({ day: i, other: true, m: currentMonth + 1, y: currentYear });
    }

    grid.innerHTML = cells.map(function(cell) {
      var m = cell.m;
      var y = cell.y;
      if (m < 1) { m = 12; y--; }
      if (m > 12) { m = 1; y++; }

      var key = dateKey(y, m, cell.day);
      var events = byDay[key] || [];
      var isSelected = selectedDateKey === key;
      var classes = ['cal-day'];
      if (cell.other) classes.push('cal-day-other');
      if (isToday(y, m, cell.day)) classes.push('cal-day-today');
      if (isSelected) classes.push('cal-day-selected');
      if (events.length) classes.push('cal-day-has-events');

      var eventsHtml;
      if (!events.length && !cell.other) {
        eventsHtml = '<span class="cal-day-empty">Sem agendamentos</span>';
      } else if (events.length) {
        eventsHtml = events.slice(0, 2).map(function(ev) {
          var cor = eventCor(ev);
          var label = ev.titulo.length > 14 ? ev.titulo.slice(0, 14) + '…' : ev.titulo;
          return '<span class="cal-day-event">' +
            '<span class="cal-day-event-dot" style="background:' + cor + '"></span>' +
            '<span class="cal-day-event-label">' + u().escapeHtml(label) + '</span>' +
          '</span>';
        }).join('');
        if (events.length > 2) {
          eventsHtml += '<span class="cal-day-more">+' + (events.length - 2) + '</span>';
        }
      } else {
        eventsHtml = '';
      }

      return '<button type="button" class="' + classes.join(' ') + '" data-date="' + key + '">' +
        '<span class="cal-day-num">' + cell.day + '</span>' +
        '<div class="cal-day-events">' + eventsHtml + '</div>' +
      '</button>';
    }).join('');

    grid.querySelectorAll('.cal-day:not(.cal-day-other)').forEach(function(btn) {
      btn.addEventListener('click', function() {
        selectedDateKey = btn.getAttribute('data-date');
        renderCalendar();
        if (viewMode === 'day') renderDayView();
        else openDayModal(selectedDateKey);
      });
    });
  }

  function renderDayView() {
    var panel = document.getElementById('cal-day-panel');
    if (!panel) return;

    if (!selectedDateKey) {
      var now = new Date();
      selectedDateKey = dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
    }

    updateNavLabel();
    var p = parseKey(selectedDateKey);
    currentYear = p.y;
    currentMonth = p.m;

    u().request('/agendamentos/periodo?de=' + selectedDateKey + '&ate=' + selectedDateKey).then(function(events) {
      panel.innerHTML =
        '<div class="cal-day-panel-head">' +
          '<h3>' + formatDayLabel(selectedDateKey) + '</h3>' +
          '<p>' + formatWeekday(selectedDateKey) + '</p>' +
        '</div>' +
        (events.length
          ? '<div class="cal-day-panel-list">' + events.map(function(item) {
              var cor = eventCor(item);
              return '<button type="button" class="cal-day-panel-item" data-id="' + u().escapeAttr(String(item._id)) + '" style="border-left-color:' + cor + '">' +
                '<span class="cal-day-panel-time">' + toInputTime(item.dataHora) + '</span>' +
                '<span class="cal-day-panel-title">' + u().escapeHtml(item.titulo) + googleBadge(item) + '</span>' +
                '<span class="cal-day-panel-meta">' + (formatRecorrencia(item) || tipoLabel(item.tipo)) + '</span>' +
              '</button>';
            }).join('') + '</div>'
          : '<p class="cal-day-panel-empty">Nenhum agendamento neste dia.</p>');

      panel.querySelectorAll('.cal-day-panel-item').forEach(function(btn) {
        btn.addEventListener('click', function() {
          var item = events.find(function(a) { return String(a._id) === btn.getAttribute('data-id'); });
          if (item) openEditForm(item);
        });
      });
    });
  }

  function renderWeekView() {
    var grid = document.getElementById('cal-week-grid');
    if (!grid || !weekStart) return;

    updateNavLabel();
    var byDay = groupByDay(weekData);
    var cols = [];

    for (var i = 0; i < 7; i++) {
      var d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      var y = d.getFullYear();
      var m = d.getMonth() + 1;
      var day = d.getDate();
      var key = dateKey(y, m, day);
      var events = byDay[key] || [];
      var today = isToday(y, m, day);

      var eventsHtml = events.map(function(item) {
        var cor = eventCor(item);
        var rec = item.recorrente;
        var draggable = rec ? '' : ' draggable="true"';
        var recBadge = rec ? '<span class="cal-week-event-rec-badge" title="Rotina fixa">↻</span>' : '';
        return '<button type="button" class="cal-week-event' + (rec ? ' cal-week-event-rec' : '') + '"' +
          draggable +
          ' data-id="' + u().escapeAttr(String(item._id)) + '"' +
          ' data-recorrente="' + (rec ? '1' : '0') + '"' +
          ' style="border-left-color:' + cor + ';background:' + cor + '22">' +
          '<span class="cal-week-event-time">' + toInputTime(item.dataHora) + '</span>' +
          '<span class="cal-week-event-title">' + recBadge + googleBadge(item) + u().escapeHtml(item.titulo) + '</span>' +
        '</button>';
      }).join('');

      cols.push(
        '<div class="cal-week-col' + (today ? ' cal-week-col-today' : '') + '" data-date="' + key + '">' +
          '<div class="cal-week-col-head">' +
            '<span class="cal-week-col-weekday">' + DIAS_CURTOS[d.getDay()] + '</span>' +
            '<span class="cal-week-col-day">' + day + '</span>' +
          '</div>' +
          '<div class="cal-week-col-body">' + (eventsHtml || '<span class="cal-upcoming-empty">—</span>') + '</div>' +
        '</div>'
      );
    }

    grid.innerHTML = cols.join('');
    bindWeekInteractions(grid, byDay);
  }

  function bindWeekInteractions(grid, byDay) {
    grid.querySelectorAll('.cal-week-event').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        if (btn.classList.contains('cal-week-event-dragging')) return;
        var id = btn.getAttribute('data-id');
        var all = [];
        Object.keys(byDay).forEach(function(k) { all = all.concat(byDay[k]); });
        var item = all.find(function(a) { return String(a._id) === id; });
        if (item) openEditForm(item);
      });

      if (btn.getAttribute('draggable') === 'true') {
        btn.addEventListener('dragstart', function(e) {
          e.dataTransfer.setData('text/plain', btn.getAttribute('data-id'));
          btn.classList.add('cal-week-event-dragging');
        });
        btn.addEventListener('dragend', function() {
          btn.classList.remove('cal-week-event-dragging');
        });
      }
    });

    grid.querySelectorAll('.cal-week-col').forEach(function(col) {
      col.addEventListener('dragover', function(e) {
        e.preventDefault();
        col.classList.add('cal-week-col-drag-over');
      });
      col.addEventListener('dragleave', function() {
        col.classList.remove('cal-week-col-drag-over');
      });
      col.addEventListener('drop', function(e) {
        e.preventDefault();
        col.classList.remove('cal-week-col-drag-over');
        var id = e.dataTransfer.getData('text/plain');
        var date = col.getAttribute('data-date');
        if (!id || !date) return;
        u().request('/agendamentos/' + id + '/mover', { method: 'PATCH', body: { data: date } })
          .then(function() {
            u().showToast('Agendamento remarcado');
            refresh();
          })
          .catch(function(err) { u().showToast(err.message, true); });
      });
    });
  }

  function setViewMode(mode) {
    viewMode = mode;

    document.querySelectorAll('.cal-view-tab').forEach(function(tab) {
      tab.classList.toggle('active', tab.getAttribute('data-view') === mode);
    });

    document.getElementById('cal-month-view').classList.toggle('hidden', mode !== 'month');
    document.getElementById('cal-week-view').classList.toggle('hidden', mode !== 'week');
    document.getElementById('cal-day-view').classList.toggle('hidden', mode !== 'day');

    if (mode === 'week') {
      var today = new Date();
      if (today.getFullYear() === currentYear && today.getMonth() + 1 === currentMonth) {
        weekStart = getWeekStart(today);
      } else {
        weekStart = getWeekStart(new Date(currentYear, currentMonth - 1, 15));
      }
    }

    refresh();
  }

  function goToToday() {
    var n = new Date();
    currentYear = n.getFullYear();
    currentMonth = n.getMonth() + 1;
    selectedDateKey = dateKey(currentYear, currentMonth, n.getDate());
    weekStart = getWeekStart(n);
    viewMode = 'month';
    document.querySelectorAll('.cal-view-tab').forEach(function(tab) {
      tab.classList.toggle('active', tab.getAttribute('data-view') === 'month');
    });
    document.getElementById('cal-month-view').classList.remove('hidden');
    document.getElementById('cal-week-view').classList.add('hidden');
    document.getElementById('cal-day-view').classList.add('hidden');
    refresh();
  }

  function refresh(runSync) {
    var start = function() {
      if (viewMode === 'day') {
        renderDayView();
      } else if (viewMode === 'month') {
        renderCalendar();
        loadMonth().then(function() {
          renderCalendar();
        }).catch(function(err) {
          monthData = [];
          renderCalendar();
          if (u()) u().showToast(err.message || 'Erro ao carregar agendamentos', true);
        });
      } else {
        renderWeekView();
        loadWeek().then(function() {
          renderWeekView();
        }).catch(function(err) {
          weekData = [];
          renderWeekView();
          if (u()) u().showToast(err.message || 'Erro ao carregar semana', true);
        });
      }

      loadRotinas().catch(function() {
        rotinasCache = [];
      });

      renderTipoLegend();

      loadToday().catch(function() {
        todayData = [];
        renderTodayPanel();
      });

      return loadUpcoming().catch(function() {
        var container = document.getElementById('cal-upcoming');
        var empty = document.getElementById('cal-upcoming-empty');
        if (container) container.innerHTML = '';
        if (empty) empty.classList.remove('hidden');
      });
    };

    if (runSync === false) return start();

    return maybeSyncGoogle().then(function() {
      return start();
    });
  }

  function exportIcs() {
    var url;
    if (viewMode === 'week' && weekStart) {
      var end = new Date(weekStart);
      end.setDate(end.getDate() + 6);
      var de = dateKey(weekStart.getFullYear(), weekStart.getMonth() + 1, weekStart.getDate());
      var ate = dateKey(end.getFullYear(), end.getMonth() + 1, end.getDate());
      url = '/agendamentos/export/ics?de=' + de + '&ate=' + ate;
    } else {
      url = '/agendamentos/export/ics?mes=' + currentMonth + '&ano=' + currentYear;
    }
    window.location.href = url;
    u().showToast('Exportando agenda .ics...');
  }

  function openDayModal(key) {
    selectedDateKey = key;
    var data = viewMode === 'week' ? weekData : monthData;
    var byDay = groupByDay(data);
    var events = byDay[key] || [];

    document.getElementById('agendamento-dia-weekday').textContent = formatWeekday(key);
    document.getElementById('agendamento-dia-label').textContent = formatDayLabel(key);

    var list = document.getElementById('agendamento-dia-list');
    var empty = document.getElementById('agendamento-dia-empty');

    showDayView();

    if (!events.length) {
      list.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      list.innerHTML = events.map(function(item) {
        var cor = eventCor(item);
        var recBadge = item.recorrente ? '<span class="agendamento-event-rec" title="Rotina fixa">↻</span>' : '';
        return '<button type="button" class="agendamento-event-item' + (item.recorrente ? ' agendamento-event-recorrente' : '') + '" data-id="' + u().escapeAttr(String(item._id)) + '" style="border-left:3px solid ' + cor + '">' +
          '<span class="agendamento-event-time">' + toInputTime(item.dataHora) + '</span>' +
          '<div class="agendamento-event-body">' +
            '<span class="agendamento-event-title">' + recBadge + googleBadge(item) + u().escapeHtml(item.titulo) + '</span>' +
            (item.descricao ? '<span class="agendamento-event-desc">' + u().linkifyText(item.descricao) + '</span>' : '') +
            (item.recorrente ? '<span class="agendamento-event-meta">Rotina: ' + formatDiasSemana(item.diasSemana) + ' às ' + item.hora + '</span>' : '') +
          '</div>' +
        '</button>';
      }).join('');

      list.querySelectorAll('.agendamento-event-item').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          if (e.target.closest('a.link-blink')) return;
          var id = btn.getAttribute('data-id');
          var item = events.find(function(a) { return String(a._id) === id; });
          if (item) openEditForm(item);
        });
      });

      u().bindLinks(list);
    }

    u().openModal('modal-agendamento');
  }

  function showDayView() {
    document.getElementById('agendamento-day-view').classList.remove('hidden');
    document.getElementById('agendamento-form-view').classList.add('hidden');
  }

  function showFormView() {
    document.getElementById('agendamento-day-view').classList.add('hidden');
    document.getElementById('agendamento-form-view').classList.remove('hidden');
  }

  function updateRecActions(recId, ativo) {
    var actions = document.getElementById('agendamento-rec-actions');
    var pausarBtn = document.getElementById('agendamento-pausar');
    if (!actions || !pausarBtn) return;

    if (recId) {
      actions.classList.remove('hidden');
      editingRecAtivo = ativo !== false;
      pausarBtn.textContent = editingRecAtivo ? 'Pausar rotina' : 'Retomar rotina';
    } else {
      actions.classList.add('hidden');
    }
  }

  function setFormMode(mode) {
    formMode = mode;
    var isRec = mode === 'recorrente';

    document.getElementById('tab-agendamento-unico').classList.toggle('active', !isRec);
    document.getElementById('tab-agendamento-recorrente').classList.toggle('active', isRec);
    document.getElementById('agendamento-campo-data').classList.toggle('hidden', isRec);
    document.getElementById('agendamento-campo-recorrente').classList.toggle('hidden', !isRec);

    var dataInput = document.getElementById('agendamento-data');
    if (isRec) {
      dataInput.removeAttribute('required');
    } else {
      dataInput.setAttribute('required', 'required');
    }
  }

  function getSelectedDias() {
    var dias = [];
    document.querySelectorAll('#agendamento-dias-semana .dia-chip.active').forEach(function(btn) {
      dias.push(parseInt(btn.getAttribute('data-dia'), 10));
    });
    return dias.sort(function(a, b) { return a - b; });
  }

  function setSelectedDias(dias) {
    document.querySelectorAll('#agendamento-dias-semana .dia-chip').forEach(function(btn) {
      var d = parseInt(btn.getAttribute('data-dia'), 10);
      btn.classList.toggle('active', dias.indexOf(d) >= 0);
    });
  }

  function resetFormFields() {
    document.getElementById('agendamento-id').value = '';
    document.getElementById('agendamento-recorrencia-id').value = '';
    document.getElementById('agendamento-titulo').value = '';
    document.getElementById('agendamento-data').value = selectedDateKey || toInputDateFromIso(new Date().toISOString());
    document.getElementById('agendamento-hora').value = '09:00';
    document.getElementById('agendamento-descricao').value = '';
    document.getElementById('agendamento-tipo').value = 'outro';
    document.getElementById('agendamento-rec-inicio').value = '';
    document.getElementById('agendamento-rec-fim').value = '';
    setSelectedDias([]);
    document.getElementById('agendamento-excluir').classList.add('hidden');
    updateRecActions(null);
  }

  function openNewForm(mode) {
    resetFormFields();
    setFormMode(mode || 'unico');
    document.getElementById('agendamento-form-title').textContent =
      formMode === 'recorrente' ? 'Nova rotina recorrente' : 'Novo agendamento';
    showFormView();
    u().openModal('modal-agendamento');
  }

  function openEditRecorrente(item) {
    setFormMode('recorrente');
    document.getElementById('agendamento-form-title').textContent = 'Editar rotina recorrente';
    document.getElementById('agendamento-id').value = '';
    document.getElementById('agendamento-recorrencia-id').value = item._id;
    document.getElementById('agendamento-titulo').value = item.titulo;
    document.getElementById('agendamento-hora').value = item.hora;
    document.getElementById('agendamento-descricao').value = item.descricao || '';
    document.getElementById('agendamento-tipo').value = item.tipo || 'outro';
    document.getElementById('agendamento-rec-inicio').value = item.dataInicio ? toInputDateFromIso(item.dataInicio) : '';
    document.getElementById('agendamento-rec-fim').value = item.dataFim ? toInputDateFromIso(item.dataFim) : '';
    setSelectedDias(item.diasSemana || []);
    document.getElementById('agendamento-excluir').classList.remove('hidden');
    document.getElementById('agendamento-excluir').innerHTML = u().ICONS.trash;
    updateRecActions(item._id, item.ativo);
    showFormView();
    u().openModal('modal-agendamento');
  }

  function openEditForm(item) {
    if (item.recorrente && item.recorrenciaId) {
      var rotina = rotinasCache.find(function(r) { return r._id === item.recorrenciaId; });
      if (rotina) {
        openEditRecorrente(rotina);
        return;
      }
      openEditRecorrente({
        _id: item.recorrenciaId,
        titulo: item.titulo,
        hora: item.hora || toInputTime(item.dataHora),
        descricao: item.descricao,
        diasSemana: item.diasSemana || [],
        dataInicio: item.dataInicio,
        dataFim: item.dataFim,
        tipo: item.tipo,
        ativo: item.ativo
      });
      return;
    }

    setFormMode('unico');
    selectedDateKey = toInputDateFromIso(item.dataHora);
    document.getElementById('agendamento-form-title').textContent = 'Editar agendamento';
    document.getElementById('agendamento-id').value = item._id;
    document.getElementById('agendamento-recorrencia-id').value = '';
    document.getElementById('agendamento-titulo').value = item.titulo;
    document.getElementById('agendamento-data').value = toInputDateFromIso(item.dataHora);
    document.getElementById('agendamento-hora').value = toInputTime(item.dataHora);
    document.getElementById('agendamento-descricao').value = item.descricao || '';
    document.getElementById('agendamento-tipo').value = item.tipo || 'outro';
    document.getElementById('agendamento-excluir').classList.remove('hidden');
    document.getElementById('agendamento-excluir').innerHTML = u().ICONS.trash;
    updateRecActions(null);
    showFormView();
    u().openModal('modal-agendamento');
  }

  function initCalendar() {
    var now = new Date();
    currentYear = now.getFullYear();
    currentMonth = now.getMonth() + 1;
    weekStart = getWeekStart(now);

    renderCalendar();
    renderTipoLegend();
    populateMonthSelect();
    refresh();
    if (u()) u().applyIcons();

    document.getElementById('cal-prev').addEventListener('click', function() {
      if (viewMode === 'week') {
        weekStart.setDate(weekStart.getDate() - 7);
        refresh();
        return;
      }
      if (viewMode === 'day' && selectedDateKey) {
        var p = parseKey(selectedDateKey);
        var d = new Date(p.y, p.m - 1, p.d);
        d.setDate(d.getDate() - 1);
        selectedDateKey = dateKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
        currentYear = d.getFullYear();
        currentMonth = d.getMonth() + 1;
        renderDayView();
        return;
      }
      currentMonth--;
      if (currentMonth < 1) { currentMonth = 12; currentYear--; }
      refresh();
    });

    document.getElementById('cal-next').addEventListener('click', function() {
      if (viewMode === 'week') {
        weekStart.setDate(weekStart.getDate() + 7);
        refresh();
        return;
      }
      if (viewMode === 'day' && selectedDateKey) {
        var p = parseKey(selectedDateKey);
        var d = new Date(p.y, p.m - 1, p.d);
        d.setDate(d.getDate() + 1);
        selectedDateKey = dateKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
        currentYear = d.getFullYear();
        currentMonth = d.getMonth() + 1;
        renderDayView();
        return;
      }
      currentMonth++;
      if (currentMonth > 12) { currentMonth = 1; currentYear++; }
      refresh();
    });

    var monthSelect = document.getElementById('cal-month-select');
    if (monthSelect) {
      monthSelect.addEventListener('change', function() {
        var parts = monthSelect.value.split('-');
        currentYear = parseInt(parts[0], 10);
        currentMonth = parseInt(parts[1], 10);
        refresh();
      });
    }

    document.getElementById('cal-view-today').addEventListener('click', goToToday);

    document.getElementById('cal-view-month').addEventListener('click', function() {
      setViewMode('month');
    });

    document.getElementById('cal-view-week').addEventListener('click', function() {
      setViewMode('week');
    });

    document.getElementById('cal-view-day').addEventListener('click', function() {
      if (!selectedDateKey) {
        var n = new Date();
        selectedDateKey = dateKey(n.getFullYear(), n.getMonth() + 1, n.getDate());
      }
      viewMode = 'day';
      document.querySelectorAll('.cal-view-tab').forEach(function(tab) {
        tab.classList.toggle('active', tab.getAttribute('data-view') === 'day');
      });
      document.getElementById('cal-month-view').classList.add('hidden');
      document.getElementById('cal-week-view').classList.add('hidden');
      document.getElementById('cal-day-view').classList.remove('hidden');
      renderDayView();
    });

    document.getElementById('cal-ver-agenda').addEventListener('click', function() {
      var n = new Date();
      openDayModal(dateKey(n.getFullYear(), n.getMonth() + 1, n.getDate()));
    });

    document.getElementById('cal-ver-todos').addEventListener('click', function() {
      setViewMode('week');
    });

    document.getElementById('cal-ver-mais').addEventListener('click', function() {
      upcomingLimit += 5;
      loadUpcoming();
    });

    document.addEventListener('click', function() {
      document.querySelectorAll('.cal-event-dropdown').forEach(function(el) {
        el.classList.add('hidden');
      });
    });

    document.getElementById('cal-export-ics').addEventListener('click', exportIcs);
    document.getElementById('cal-sync-google').addEventListener('click', syncGoogleManual);

    document.getElementById('btn-nova-rotina').addEventListener('click', function() {
      selectedDateKey = null;
      openNewForm('recorrente');
    });

    document.getElementById('btn-novo-agendamento').addEventListener('click', function() {
      openNewForm('unico');
    });

    document.querySelectorAll('.agendamento-tipo-tab').forEach(function(tab) {
      tab.addEventListener('click', function() {
        setFormMode(tab.getAttribute('data-tipo'));
      });
    });

    document.querySelectorAll('.dias-semana-presets [data-preset]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var key = btn.getAttribute('data-preset');
        if (PRESETS[key]) setSelectedDias(PRESETS[key]);
      });
    });

    document.querySelectorAll('#agendamento-dias-semana .dia-chip').forEach(function(chip) {
      chip.addEventListener('click', function() {
        chip.classList.toggle('active');
      });
    });

    document.getElementById('agendamento-voltar').addEventListener('click', function() {
      var recId = document.getElementById('agendamento-recorrencia-id').value;
      if (selectedDateKey && !recId) {
        openDayModal(selectedDateKey);
      } else {
        u().closeModal('modal-agendamento');
      }
    });

    document.getElementById('agendamento-duplicar').addEventListener('click', function() {
      var recId = document.getElementById('agendamento-recorrencia-id').value;
      if (!recId) return;
      u().request('/agendamentos/recorrentes/' + recId + '/duplicar', { method: 'POST' })
        .then(function(copy) {
          u().showToast('Rotina duplicada!');
          refresh();
          openEditRecorrente(copy);
        })
        .catch(function(err) { u().showToast(err.message, true); });
    });

    document.getElementById('agendamento-pausar').addEventListener('click', function() {
      var recId = document.getElementById('agendamento-recorrencia-id').value;
      if (!recId) return;
      var msg = editingRecAtivo
        ? 'Pausar esta rotina? Ela deixará de aparecer no calendário até ser retomada.'
        : 'Retomar esta rotina?';
      if (!confirm(msg)) return;
      u().request('/agendamentos/recorrentes/' + recId + '/toggle', { method: 'PATCH' })
        .then(function(item) {
          u().showToast(item.ativo ? 'Rotina retomada' : 'Rotina pausada');
          updateRecActions(recId, item.ativo);
          refresh();
        })
        .catch(function(err) { u().showToast(err.message, true); });
    });

    document.getElementById('agendamento-excluir').addEventListener('click', function() {
      var recId = document.getElementById('agendamento-recorrencia-id').value;
      var id = document.getElementById('agendamento-id').value;

      if (recId) {
        if (!confirm('Excluir esta rotina recorrente? Ela sumirá de todos os dias da semana.')) return;
        u().request('/agendamentos/recorrentes/' + recId, { method: 'DELETE' })
          .then(function() {
            u().showToast('Rotina excluída');
            u().closeModal('modal-agendamento');
            refresh();
          })
          .catch(function(err) { u().showToast(err.message, true); });
        return;
      }

      if (!id || !confirm('Excluir este agendamento?')) return;
      u().request('/agendamentos/' + id, { method: 'DELETE' })
        .then(function() {
          u().showToast('Agendamento excluído');
          u().closeModal('modal-agendamento');
          refresh();
        })
        .catch(function(err) { u().showToast(err.message, true); });
    });

    document.getElementById('form-agendamento').addEventListener('submit', function(e) {
      e.preventDefault();

      var recId = document.getElementById('agendamento-recorrencia-id').value;
      var id = document.getElementById('agendamento-id').value;
      var titulo = document.getElementById('agendamento-titulo').value.trim();
      var hora = document.getElementById('agendamento-hora').value;
      var descricao = document.getElementById('agendamento-descricao').value;
      var tipo = document.getElementById('agendamento-tipo').value;

      if (!titulo) {
        u().showToast('Informe o título', true);
        return;
      }

      if (formMode === 'recorrente' || recId) {
        var dias = getSelectedDias();
        if (!dias.length) {
          u().showToast('Selecione ao menos um dia da semana', true);
          return;
        }

        var body = {
          titulo: titulo,
          hora: hora,
          descricao: descricao,
          diasSemana: dias,
          tipo: tipo,
          dataInicio: document.getElementById('agendamento-rec-inicio').value || undefined,
          dataFim: document.getElementById('agendamento-rec-fim').value || null
        };

        var promise = recId
          ? u().request('/agendamentos/recorrentes/' + recId, { method: 'PUT', body: body })
          : u().request('/agendamentos/recorrentes', { method: 'POST', body: body });

        promise.then(function() {
          u().showToast(recId ? 'Rotina atualizada!' : 'Rotina criada!');
          u().closeModal('modal-agendamento');
          refresh();
        }).catch(function(err) { u().showToast(err.message, true); });
        return;
      }

      var body = {
        titulo: titulo,
        data: document.getElementById('agendamento-data').value,
        hora: hora,
        descricao: descricao,
        tipo: tipo
      };

      var promise = id
        ? u().request('/agendamentos/' + id, { method: 'PUT', body: body })
        : u().request('/agendamentos', { method: 'POST', body: body });

      promise.then(function() {
        u().showToast(id ? 'Agendamento atualizado!' : 'Agendamento criado!');
        u().closeModal('modal-agendamento');
        refresh();
      }).catch(function(err) { u().showToast(err.message, true); });
    });
  }

  window.CalendarApp = {
    init: initCalendar,
    refresh: refresh,
    syncGoogle: syncGoogleManual
  };
})();
