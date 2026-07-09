(function() {
  'use strict';

  var tiposCache = [];
  var tarefasCache = [];
  var reuniaoCache = { tarefas: [], dataReferencia: null };
  var currentView = 'kanban';
  var searchQuery = '';
  var pendingStatus = 'a_fazer';
  var draggedId = null;
  var pendingStatusIds = {};
  var boardEventsBound = false;

  var STATUS_COLUMNS = ['a_fazer', 'em_andamento', 'concluido'];

  var PRIORIDADE_LABELS = {
    alta: 'Alta',
    media: 'Média',
    baixa: 'Baixa'
  };

  var TIPO_CORES = [
    { bg: 'rgba(59, 130, 246, 0.2)', border: 'rgba(59, 130, 246, 0.5)', text: '#93c5fd', dot: '#3b82f6' },
    { bg: 'rgba(16, 185, 129, 0.2)', border: 'rgba(16, 185, 129, 0.5)', text: '#6ee7b7', dot: '#10b981' },
    { bg: 'rgba(245, 158, 11, 0.2)', border: 'rgba(245, 158, 11, 0.5)', text: '#fcd34d', dot: '#f59e0b' },
    { bg: 'rgba(239, 68, 68, 0.2)', border: 'rgba(239, 68, 68, 0.5)', text: '#fca5a5', dot: '#ef4444' },
    { bg: 'rgba(168, 85, 247, 0.2)', border: 'rgba(168, 85, 247, 0.5)', text: '#d8b4fe', dot: '#a855f7' },
    { bg: 'rgba(236, 72, 153, 0.2)', border: 'rgba(236, 72, 153, 0.5)', text: '#f9a8d4', dot: '#ec4899' },
    { bg: 'rgba(20, 184, 166, 0.2)', border: 'rgba(20, 184, 166, 0.5)', text: '#5eead4', dot: '#14b8a6' },
    { bg: 'rgba(249, 115, 22, 0.2)', border: 'rgba(249, 115, 22, 0.5)', text: '#fdba74', dot: '#f97316' }
  ];

  function u() { return window.MCUtils; }

  function tipoStyle(corIndex) {
    return TIPO_CORES[corIndex % TIPO_CORES.length] || TIPO_CORES[0];
  }

  function todayISO() {
    var d = new Date();
    return dateToISO(d);
  }

  function dateToISO(d) {
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function itemDataISO(item) {
    if (!item || !item.data) return '';
    return dateToISO(new Date(item.data));
  }

  function formatDateShort(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  }

  function formatYesterdayLabel(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (!iso) d.setDate(d.getDate() - 1);
    var str = d.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function resolveStatus(tarefa) {
    if (tarefa.status) return tarefa.status;
    return tarefa.concluida ? 'concluido' : 'a_fazer';
  }

  function googleBadge(tarefa) {
    if (tarefa.origem === 'google') {
      return '<span class="cal-google-badge" title="Do Google Tasks">G</span>';
    }
    if (tarefa.googleTaskId) {
      return '<span class="cal-google-badge cal-google-badge-sync" title="Sincronizado com Google Tasks">G</span>';
    }
    return '';
  }

  function prioridadeBadge(prioridade) {
    var p = prioridade || 'media';
    var cls = 'kanban-priority-' + p;
    return '<span class="kanban-priority ' + cls + '">' +
      u().icon('flag', 12) + ' ' + PRIORIDADE_LABELS[p] +
    '</span>';
  }

  function matchesSearch(tarefa, query) {
    if (!query) return true;
    var q = query.toLowerCase();
    var titulo = (tarefa.titulo || '').toLowerCase();
    var desc = (tarefa.descricao || '').toLowerCase();
    var tipo = tarefa.tipo ? (tarefa.tipo.nome || '').toLowerCase() : '';
    return titulo.indexOf(q) !== -1 || desc.indexOf(q) !== -1 || tipo.indexOf(q) !== -1;
  }

  function getFilteredTarefas() {
    return tarefasCache.filter(function(t) {
      return matchesSearch(t, searchQuery);
    });
  }

  function descPreview(text, maxLen) {
    if (!text) return '';
    maxLen = maxLen || 80;
    var plain = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`]+`/g, ' ')
      .replace(/\*\*|__|~~|\*/g, '')
      .replace(/^#{1,4}\s+/gm, '')
      .replace(/^[-*]\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (plain.length > maxLen) plain = plain.slice(0, maxLen).trim() + '…';
    return plain;
  }

  function computeStatsFromCache() {
    var aFazer = 0;
    var emAndamento = 0;
    var concluidas = 0;
    tarefasCache.forEach(function(t) {
      var st = resolveStatus(t);
      if (st === 'concluido') concluidas++;
      else if (st === 'em_andamento') emAndamento++;
      else aFazer++;
    });
    updateStats({
      aFazer: aFazer,
      emAndamento: emAndamento,
      concluidas: concluidas,
      total: tarefasCache.length
    });
  }

  function renderKanbanCard(tarefa) {
    var descHtml = tarefa.descricao
      ? '<p class="kanban-card-desc">' + u().escapeHtml(descPreview(tarefa.descricao)) + '</p>'
      : '';

    return '<article class="kanban-card' + (pendingStatusIds[tarefa._id] ? ' kanban-card-pending' : '') + '" draggable="true" data-id="' + tarefa._id + '" data-status="' + resolveStatus(tarefa) + '">' +
      '<div class="kanban-card-top">' +
        '<h4 class="kanban-card-title">' + googleBadge(tarefa) + u().escapeHtml(tarefa.titulo) + '</h4>' +
        '<div class="kanban-card-actions">' +
          u().iconBtn('icon-edit', u().ICONS.edit, 'Editar', 'data-edit-tarefa="' + tarefa._id + '"') +
          u().iconBtn('icon-delete', u().ICONS.trash, 'Excluir', 'data-delete-tarefa="' + tarefa._id + '"') +
        '</div>' +
      '</div>' +
      descHtml +
      '<div class="kanban-card-footer">' +
        prioridadeBadge(tarefa.prioridade) +
        '<span class="kanban-date">' + u().icon('calendar', 12) + ' ' + formatDateShort(tarefa.data) + '</span>' +
      '</div>' +
    '</article>';
  }

  function renderListCard(tarefa) {
    var tipo = tarefa.tipo;
    var c = tipo ? tipoStyle(tipo.cor || 0) : TIPO_CORES[0];
    var status = resolveStatus(tarefa);
    var statusLabel = status === 'concluido' ? 'Concluído' : (status === 'em_andamento' ? 'Em Andamento' : 'A Fazer');
    var descHtml = tarefa.descricao
      ? '<p class="tarefa-card-desc">' + u().escapeHtml(descPreview(tarefa.descricao)) + '</p>'
      : '';

    return '<article class="tarefa-card tarefa-card-list" data-id="' + tarefa._id + '" style="--tarefa-accent:' + c.dot + '">' +
      '<div class="tarefa-card-accent"></div>' +
      '<div class="tarefa-card-body">' +
        '<div class="tarefa-card-row">' +
          '<span class="kanban-status-pill kanban-status-' + status + '">' + statusLabel + '</span>' +
          '<h4 class="tarefa-card-title">' + googleBadge(tarefa) + u().escapeHtml(tarefa.titulo) + '</h4>' +
        '</div>' +
        descHtml +
        '<div class="kanban-card-footer">' +
          prioridadeBadge(tarefa.prioridade) +
          '<span class="kanban-date">' + u().icon('calendar', 12) + ' ' + formatDateShort(tarefa.data) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="tarefa-card-actions">' +
        u().iconBtn('icon-edit', u().ICONS.edit, 'Editar', 'data-edit-tarefa="' + tarefa._id + '"') +
        u().iconBtn('icon-delete', u().ICONS.trash, 'Excluir', 'data-delete-tarefa="' + tarefa._id + '"') +
      '</div>' +
    '</article>';
  }

  function updateStatsFromCache() {
    var aFazer = 0;
    var emAndamento = 0;
    var concluidas = 0;

    tarefasCache.forEach(function(t) {
      var st = resolveStatus(t);
      if (st === 'concluido') concluidas++;
      else if (st === 'em_andamento') emAndamento++;
      else aFazer++;
    });

    updateStats({
      aFazer: aFazer,
      emAndamento: emAndamento,
      concluidas: concluidas,
      total: tarefasCache.length
    });
  }

  function setTarefaStatusLocal(tarefa, newStatus) {
    tarefa.status = newStatus;
    tarefa.concluida = newStatus === 'concluido';
    tarefa.concluidaEm = newStatus === 'concluido' ? new Date().toISOString() : null;
  }

  function changeStatus(id, newStatus) {
    var tarefa = tarefasCache.find(function(t) { return t._id === id; });
    if (!tarefa) return Promise.resolve();

    var oldStatus = resolveStatus(tarefa);
    if (oldStatus === newStatus) return Promise.resolve();

    var snapshot = {
      status: tarefa.status,
      concluida: tarefa.concluida,
      concluidaEm: tarefa.concluidaEm
    };

    pendingStatusIds[id] = true;
    setTarefaStatusLocal(tarefa, newStatus);
    updateStatsFromCache();
    renderBoard();

    return u().request('/tarefas/' + id + '/status', {
      method: 'PATCH',
      body: { status: newStatus }
    }).then(function(updated) {
      delete pendingStatusIds[id];
      var idx = tarefasCache.findIndex(function(t) { return t._id === id; });
      if (idx >= 0 && updated) tarefasCache[idx] = updated;
      renderBoard();
    }).catch(function(err) {
      delete pendingStatusIds[id];
      tarefa.status = snapshot.status;
      tarefa.concluida = snapshot.concluida;
      tarefa.concluidaEm = snapshot.concluidaEm;
      updateStatsFromCache();
      renderBoard();
      u().showToast(err.message, true);
    });
  }

  function initBoardEvents() {
    if (boardEventsBound) return;
    boardEventsBound = true;

    var kanban = document.getElementById('tarefas-view-kanban');
    var lista = document.getElementById('tarefas-view-lista');

    function handleActionClick(e) {
      var editBtn = e.target.closest('[data-edit-tarefa]');
      if (editBtn) {
        e.stopPropagation();
        var item = tarefasCache.find(function(t) { return t._id === editBtn.getAttribute('data-edit-tarefa'); });
        if (item) openTarefaForm(item);
        return;
      }

      var deleteBtn = e.target.closest('[data-delete-tarefa]');
      if (deleteBtn) {
        e.stopPropagation();
        if (!confirm('Excluir esta tarefa?')) return;
        u().request('/tarefas/' + deleteBtn.getAttribute('data-delete-tarefa'), { method: 'DELETE' })
          .then(function() {
            u().showToast('Tarefa excluída');
            refresh(false, true);
          })
          .catch(function(err) { u().showToast(err.message, true); });
      }
    }

    if (kanban) {
      kanban.addEventListener('click', handleActionClick);

      kanban.addEventListener('dragstart', function(e) {
        var card = e.target.closest('.kanban-card');
        if (!card || card.classList.contains('kanban-card-pending')) {
          e.preventDefault();
          return;
        }
        draggedId = card.getAttribute('data-id');
        card.classList.add('kanban-card-dragging');
        e.dataTransfer.effectAllowed = 'move';
      });

      kanban.addEventListener('dragend', function(e) {
        var card = e.target.closest('.kanban-card');
        if (card) card.classList.remove('kanban-card-dragging');
        draggedId = null;
        kanban.querySelectorAll('.kanban-cards').forEach(function(col) {
          col.classList.remove('kanban-drop-target');
        });
      });

      kanban.addEventListener('dragover', function(e) {
        var col = e.target.closest('.kanban-cards');
        if (!col) return;
        e.preventDefault();
        col.classList.add('kanban-drop-target');
      });

      kanban.addEventListener('dragleave', function(e) {
        var col = e.target.closest('.kanban-cards');
        if (col && !col.contains(e.relatedTarget)) {
          col.classList.remove('kanban-drop-target');
        }
      });

      kanban.addEventListener('drop', function(e) {
        var col = e.target.closest('.kanban-cards');
        if (!col || !draggedId) return;
        e.preventDefault();
        col.classList.remove('kanban-drop-target');
        var newStatus = col.getAttribute('data-status');
        var tarefa = tarefasCache.find(function(t) { return t._id === draggedId; });
        if (!tarefa || resolveStatus(tarefa) === newStatus) return;
        changeStatus(draggedId, newStatus);
      });
    }

    if (lista) {
      lista.addEventListener('click', handleActionClick);
    }
  }

  function renderKanban() {
    var filtered = getFilteredTarefas();
    var grouped = { a_fazer: [], em_andamento: [], concluido: [] };

    filtered.forEach(function(t) {
      var st = resolveStatus(t);
      if (grouped[st]) grouped[st].push(t);
    });

    STATUS_COLUMNS.forEach(function(status) {
      var col = document.getElementById('kanban-col-' + status);
      var countEl = document.getElementById('kanban-count-' + status);
      if (!col) return;

      var items = grouped[status] || [];
      if (countEl) countEl.textContent = items.length;

      col.innerHTML = items.map(function(t) {
        return renderKanbanCard(t);
      }).join('');
    });

    var emptyBoard = document.getElementById('tarefas-empty-board');
    var kanban = document.getElementById('tarefas-view-kanban');
    if (emptyBoard && kanban) {
      var showEmpty = !tarefasCache.length;
      emptyBoard.classList.toggle('hidden', !showEmpty || currentView !== 'kanban');
      kanban.classList.toggle('hidden', showEmpty && currentView === 'kanban');
    }
  }

  function renderList() {
    var filtered = getFilteredTarefas();
    var list = document.getElementById('tarefas-list-all');
    var empty = document.getElementById('tarefas-empty-lista');

    if (!filtered.length) {
      list.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    list.innerHTML = filtered.map(function(t) {
      return renderListCard(t);
    }).join('');
  }

  function renderBoard() {
    if (currentView === 'kanban') {
      renderKanban();
    } else {
      renderList();
    }
  }

  function updateStats(stats) {
    document.getElementById('stat-a-fazer').textContent = stats.aFazer;
    document.getElementById('stat-em-andamento').textContent = stats.emAndamento;
    document.getElementById('stat-concluidas').textContent = stats.concluidas;

    var summary = document.getElementById('tarefas-summary');
    if (summary) {
      summary.textContent = stats.total + ' tarefas · ' + stats.concluidas + ' concluídas';
    }
  }

  function loadStats() {
    return u().request('/tarefas/stats').then(function(stats) {
      updateStats(stats);
      return stats;
    });
  }

  function loadTarefas() {
    return u().request('/tarefas?visao=board').then(function(data) {
      tarefasCache = data;
      computeStatsFromCache();
      renderBoard();
    });
  }

  function groupByTipo(tarefas) {
    var groups = [];
    var map = {};

    tarefas.forEach(function(t) {
      var key = t.tipo ? String(t.tipo._id) : '_outros';
      if (!map[key]) {
        map[key] = { tipo: t.tipo, items: [] };
        groups.push(map[key]);
      }
      map[key].items.push(t);
    });

    groups.sort(function(a, b) {
      var na = a.tipo ? a.tipo.nome : 'zzz';
      var nb = b.tipo ? b.tipo.nome : 'zzz';
      return na.localeCompare(nb, 'pt-BR');
    });

    return groups;
  }

  function buildReuniaoTexto(tarefas, dataLabel) {
    var lines = ['Daily — ' + dataLabel, ''];
    var groups = groupByTipo(tarefas);

    groups.forEach(function(grupo) {
      var nome = grupo.tipo ? grupo.tipo.nome : 'Outros';
      lines.push(nome + ':');
      grupo.items.forEach(function(t) {
        var item = '• ' + t.titulo;
        if (t.descricao) item += ' — ' + t.descricao;
        lines.push(item);
      });
      lines.push('');
    });

    return lines.join('\n').trim();
  }

  function renderReuniaoView(payload) {
    var tarefas = payload.tarefas || [];
    var dataLabel = formatYesterdayLabel(payload.dataReferencia);
    reuniaoCache = { tarefas: tarefas, dataReferencia: payload.dataReferencia };

    document.getElementById('reuniao-date-label').textContent =
      'Concluídas em ' + dataLabel;

    var container = document.getElementById('tarefas-reuniao-content');
    var empty = document.getElementById('tarefas-empty-reuniao');

    if (!tarefas.length) {
      container.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    var groups = groupByTipo(tarefas);

    container.innerHTML = groups.map(function(grupo, gi) {
      var c = grupo.tipo ? tipoStyle(grupo.tipo.cor || 0) : TIPO_CORES[0];
      var nome = grupo.tipo ? grupo.tipo.nome : 'Outros';
      var itens = grupo.items.map(function(t) {
        var desc = t.descricao
          ? '<span class="reuniao-item-desc"> — ' + u().formatRichText(t.descricao) + '</span>'
          : '';
        return '<li class="reuniao-item">' +
          '<span class="reuniao-item-title">' + u().escapeHtml(t.titulo) + '</span>' +
          desc +
        '</li>';
      }).join('');

      return '<section class="reuniao-grupo" style="animation-delay:' + (gi * 0.06) + 's">' +
        '<div class="reuniao-grupo-header" style="border-color:' + c.border + ';color:' + c.text + '">' +
          '<span class="reuniao-grupo-dot" style="background:' + c.dot + '"></span>' +
          '<h4>' + u().escapeHtml(nome) + '</h4>' +
          '<span class="reuniao-grupo-count">' + grupo.items.length + '</span>' +
        '</div>' +
        '<ul class="reuniao-lista">' + itens + '</ul>' +
      '</section>';
    }).join('');
  }

  function openReuniaoModal() {
    u().request('/tarefas?visao=reuniao').then(function(payload) {
      renderReuniaoView(payload);
      u().openModal('modal-reuniao');
    });
  }

  function copyReuniaoResumo() {
    if (!reuniaoCache.tarefas.length) {
      u().showToast('Nada para copiar', true);
      return;
    }
    var texto = buildReuniaoTexto(
      reuniaoCache.tarefas,
      formatYesterdayLabel(reuniaoCache.dataReferencia)
    );
    if (navigator.clipboard) {
      navigator.clipboard.writeText(texto).then(function() {
        u().showToast('Resumo copiado!');
      });
    } else {
      u().showToast('Copie manualmente o texto exibido', true);
    }
  }

  function loadTipos() {
    return u().request('/tarefa-tipos').then(function(data) {
      tiposCache = data;
      populateTipoSelect();
      renderTiposList();
      return data;
    });
  }

  function populateTipoSelect() {
    var select = document.getElementById('tarefa-tipo');
    if (!select) return;
    var current = select.value;
    select.innerHTML = '<option value="">Selecione o tipo</option>';
    tiposCache.forEach(function(tipo) {
      var opt = document.createElement('option');
      opt.value = tipo._id;
      opt.textContent = tipo.nome;
      select.appendChild(opt);
    });
    if (current) select.value = current;
  }

  function renderTiposList() {
    var container = document.getElementById('tarefa-tipos-list');
    if (!container) return;

    if (!tiposCache.length) {
      container.innerHTML = '<p class="empty-msg">Nenhum tipo cadastrado.</p>';
      return;
    }

    container.innerHTML = tiposCache.map(function(tipo) {
      var c = tipoStyle(tipo.cor || 0);
      return '<div class="tarefa-tipo-item">' +
        '<span class="tarefa-tipo-dot" style="background:' + c.dot + '"></span>' +
        '<span class="tarefa-tipo-nome">' + u().escapeHtml(tipo.nome) + '</span>' +
        '<button type="button" class="tag-delete" data-id="' + tipo._id + '" title="Excluir">' + u().ICONS.trash + '</button>' +
      '</div>';
    }).join('');

    container.querySelectorAll('.tag-delete').forEach(function(btn) {
      btn.addEventListener('click', function() {
        if (!confirm('Excluir este tipo?')) return;
        u().request('/tarefa-tipos/' + btn.getAttribute('data-id'), { method: 'DELETE' })
          .then(function() {
            u().showToast('Tipo excluído');
            loadTipos();
          })
          .catch(function(err) { u().showToast(err.message, true); });
      });
    });
  }

  function renderColorPicker() {
    var container = document.getElementById('tarefa-tipo-cores');
    if (!container) return;

    container.innerHTML = TIPO_CORES.map(function(c, i) {
      return '<button type="button" class="tarefa-cor-btn' + (i === 0 ? ' active' : '') + '" data-cor="' + i + '" style="background:' + c.dot + '" title="Cor ' + (i + 1) + '"></button>';
    }).join('');

    container.querySelectorAll('.tarefa-cor-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        container.querySelectorAll('.tarefa-cor-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        document.getElementById('tarefa-tipo-cor').value = btn.getAttribute('data-cor');
      });
    });
  }

  function openTipoModal() {
    document.getElementById('tarefa-tipo-nome').value = '';
    document.getElementById('tarefa-tipo-cor').value = '0';
    renderColorPicker();
    loadTipos();
    u().openModal('modal-tarefa-tipo');
  }

  function openTarefaForm(item, defaultStatus) {
    var isEdit = !!item;
    document.getElementById('tarefa-form-title').textContent = isEdit ? 'Editar Tarefa' : 'Nova Tarefa';
    document.getElementById('tarefa-id').value = isEdit ? item._id : '';
    document.getElementById('tarefa-titulo').value = isEdit ? item.titulo : '';
    document.getElementById('tarefa-descricao').value = isEdit ? (item.descricao || '') : '';

    var dataInput = document.getElementById('tarefa-data');
    if (dataInput) {
      dataInput.value = isEdit && item.data ? itemDataISO(item) : todayISO();
    }

    document.getElementById('tarefa-prioridade').value = isEdit ? (item.prioridade || 'media') : 'media';
    document.getElementById('tarefa-status').value = isEdit
      ? resolveStatus(item)
      : (defaultStatus || pendingStatus || 'a_fazer');

    loadTipos().then(function() {
      document.getElementById('tarefa-tipo').value = isEdit && item.tipo
        ? (item.tipo._id || item.tipo)
        : '';
    });

    u().openModal('modal-tarefa');
  }

  function setView(view) {
    currentView = view;
    document.querySelectorAll('.tarefas-view-btn').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });

    var kanbanEl = document.getElementById('tarefas-view-kanban');
    var listaEl = document.getElementById('tarefas-view-lista');
    var emptyBoard = document.getElementById('tarefas-empty-board');

    if (view === 'kanban') {
      listaEl.classList.add('hidden');
      var showEmpty = !tarefasCache.length;
      emptyBoard.classList.toggle('hidden', !showEmpty);
      kanbanEl.classList.toggle('hidden', showEmpty);
      renderKanban();
    } else {
      kanbanEl.classList.add('hidden');
      emptyBoard.classList.add('hidden');
      listaEl.classList.remove('hidden');
      renderList();
    }
  }

  function initViewToggle() {
    document.querySelectorAll('.tarefas-view-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        setView(btn.getAttribute('data-view'));
      });
    });
  }

  function initSearch() {
    var input = document.getElementById('tarefas-search');
    if (!input) return;
    var timer = null;
    input.addEventListener('input', function() {
      clearTimeout(timer);
      timer = setTimeout(function() {
        searchQuery = input.value.trim();
        renderBoard();
      }, 200);
    });
  }

  function initMoreMenu() {
    var btn = document.getElementById('btn-tarefas-more');
    var dropdown = document.getElementById('tarefas-more-dropdown');
    if (!btn || !dropdown) return;

    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      dropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', function() {
      dropdown.classList.add('hidden');
    });

    dropdown.addEventListener('click', function(e) {
      e.stopPropagation();
    });
  }

  function initKanbanAddButtons() {
    document.querySelectorAll('.kanban-add-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        if (!tiposCache.length) {
          u().showToast('Cadastre um tipo de tarefa primeiro', true);
          openTipoModal();
          return;
        }
        openTarefaForm(null, btn.getAttribute('data-add-status'));
      });
    });
  }

  function initForms() {
    document.getElementById('btn-nova-tarefa').addEventListener('click', function() {
      if (!tiposCache.length) {
        u().showToast('Cadastre um tipo de tarefa primeiro', true);
        openTipoModal();
        return;
      }
      openTarefaForm(null, 'a_fazer');
    });

    ['btn-tarefa-tipo', 'btn-tarefa-novo-tipo'].forEach(function(id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', openTipoModal);
    });

    document.getElementById('btn-reuniao-daily').addEventListener('click', openReuniaoModal);
    document.getElementById('btn-copiar-reuniao').addEventListener('click', copyReuniaoResumo);

    document.getElementById('form-tarefa').addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('tarefa-id').value;
      var dataInput = document.getElementById('tarefa-data');
      var taskDate = dataInput && dataInput.value ? dataInput.value : todayISO();

      var body = {
        titulo: document.getElementById('tarefa-titulo').value,
        descricao: document.getElementById('tarefa-descricao').value,
        tipo: document.getElementById('tarefa-tipo').value,
        data: taskDate,
        prioridade: document.getElementById('tarefa-prioridade').value,
        status: document.getElementById('tarefa-status').value
      };

      if (!body.tipo) {
        u().showToast('Selecione o tipo da tarefa', true);
        return;
      }

      var promise = id
        ? u().request('/tarefas/' + id, { method: 'PUT', body: body })
        : u().request('/tarefas', { method: 'POST', body: body });

      promise.then(function() {
        u().showToast(id ? 'Tarefa atualizada!' : 'Tarefa criada!');
        u().closeModal('modal-tarefa');
        refresh(false, true);
      }).catch(function(err) { u().showToast(err.message, true); });
    });

    document.getElementById('form-tarefa-tipo').addEventListener('submit', function(e) {
      e.preventDefault();
      var nome = document.getElementById('tarefa-tipo-nome').value.trim();
      var cor = parseInt(document.getElementById('tarefa-tipo-cor').value, 10) || 0;

      if (!nome) return;

      u().request('/tarefa-tipos', { method: 'POST', body: { nome: nome, cor: cor } })
        .then(function(created) {
          u().showToast('Tipo criado!');
          document.getElementById('tarefa-tipo-nome').value = '';
          return loadTipos().then(function() { return created; });
        })
        .then(function(created) {
          if (created && created._id && !document.getElementById('modal-tarefa').classList.contains('hidden')) {
            document.getElementById('tarefa-tipo').value = created._id;
          }
        })
        .catch(function(err) { u().showToast(err.message, true); });
    });
  }

  function maybeSyncGoogle() {
    return u().request('/tarefas/google/status').then(function(st) {
      if (!st.connected || !st.syncEnabled || !st.syncOnOpen || st.needsReconnect) return null;
      return u().request('/tarefas/google/sync', { method: 'POST' });
    }).catch(function() { return null; });
  }

  function syncGoogleManual() {
    var btn = document.getElementById('btn-tasks-sync-google');
    if (btn) btn.disabled = true;
    return u().request('/tarefas/google/sync', { method: 'POST' })
      .then(function(res) {
        if (res.skipped) {
          var msg = 'Sync indisponível';
          if (res.reason === 'not_connected') msg = 'Conecte o Google em Configurações';
          else if (res.reason === 'missing_scope') msg = 'Reconecte o Google para incluir Tasks';
          else if (res.reason === 'disabled') msg = 'Sync de tarefas desativado';
          u().showToast(msg, true);
          return;
        }
        if (res.error) {
          u().showToast(res.error, true);
          return;
        }
        var s = res.stats || {};
        u().showToast('Google: ' + (s.imported || 0) + ' importadas, ' + (s.exported || 0) + ' enviadas');
        return refresh(true);
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() { if (btn) btn.disabled = false; });
  }

  function refresh(runSync, skipTipos) {
    function loadData() {
      var jobs = [loadTarefas()];
      if (!skipTipos) jobs.push(loadTipos());
      return Promise.all(jobs);
    }

    function backgroundSync() {
      return maybeSyncGoogle().then(function(res) {
        if (!res || res.skipped || res.error) return;
        var s = res.stats || {};
        if ((s.imported || 0) + (s.exported || 0) + (s.updated || 0) > 0) {
          return loadTarefas();
        }
      }).catch(function() {});
    }

    if (runSync === true) {
      return maybeSyncGoogle().then(loadData);
    }

    return loadData().then(backgroundSync);
  }

  function init() {
    initBoardEvents();
    initViewToggle();
    initSearch();
    initMoreMenu();
    initKanbanAddButtons();
    initForms();
    renderColorPicker();
    var syncBtn = document.getElementById('btn-tasks-sync-google');
    if (syncBtn) syncBtn.addEventListener('click', syncGoogleManual);
    u().applyIcons();
    refresh();
  }

  window.TarefasApp = { init: init, refresh: refresh, syncGoogleManual: syncGoogleManual };
})();
