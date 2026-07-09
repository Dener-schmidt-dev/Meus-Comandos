(function() {
  'use strict';

  var cache = [];
  var currentView = 'kanban';
  var searchQuery = '';
  var pendingStatus = 'a_fazer';
  var draggedId = null;
  var pendingStatusIds = {};
  var boardEventsBound = false;
  var detailChart = null;
  var detailId = null;
  var editingId = null;

  var STATUS_COLUMNS = ['a_fazer', 'fazendo', 'testando', 'validada'];

  var STATUS_LABELS = {
    a_fazer: 'A Fazer',
    fazendo: 'Fazendo',
    testando: 'Testando',
    validada: 'Validada'
  };

  var STATUS_COLORS = {
    a_fazer: '#94a3b8',
    fazendo: '#60a5fa',
    testando: '#f59e0b',
    validada: '#22c55e'
  };

  var PRIORIDADE_LABELS = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

  function u() { return window.MCUtils; }
  function $(id) { return document.getElementById(id); }

  function formatDateShort(d) {
    if (!d) return '';
    return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  }

  function formatDateTime(d) {
    if (!d) return '';
    return new Date(d).toLocaleString('pt-BR', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
    });
  }

  function countRetornos(item) {
    if (!item.historicoStatus) return 0;
    var idx = { a_fazer: 0, fazendo: 1, testando: 2, validada: 3 };
    var count = 0;
    item.historicoStatus.forEach(function(h) {
      if (h.anterior && idx[h.status] < idx[h.anterior]) count++;
    });
    return count;
  }

  function diasNoFluxo(item) {
    if (!item.createdAt) return 0;
    var start = new Date(item.createdAt);
    var end = item.status === 'validada' && item.updatedAt ? new Date(item.updatedAt) : new Date();
    return Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
  }

  function matchesSearch(item, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return (item.titulo || '').toLowerCase().indexOf(q) !== -1 ||
      (item.descricao || '').toLowerCase().indexOf(q) !== -1 ||
      (item.emailParceiro || '').toLowerCase().indexOf(q) !== -1;
  }

  function getFiltered() {
    return cache.filter(function(c) { return matchesSearch(c, searchQuery); });
  }

  function brandLink(url, brand, title) {
    if (!url) return '';
    return '<a href="' + u().escapeAttr(url) + '" target="_blank" rel="noopener noreferrer" ' +
      'class="cust-brand-link cust-brand-' + brand + '" title="' + u().escapeAttr(title) + '" ' +
      'onclick="event.stopPropagation()">' + u().brandIcon(brand, 18) + '</a>';
  }

  function renderCardIcons(item) {
    var html = '<div class="cust-card-icons">';
    if (item.linkTarefa) html += brandLink(item.linkTarefa, 'esaas', 'Abrir tarefa no eSaaS');
    (item.linksPR || []).forEach(function(pr, i) {
      html += brandLink(pr.url, 'github', pr.titulo || ('PR ' + (i + 1)));
    });
    if ((item.comentarios || []).length) {
      html += '<span class="cust-card-badge" title="Comentários">' +
        u().icon('fileText', 14) + ' ' + item.comentarios.length + '</span>';
    }
    if (item.documentoArquivo || item.documentoGoogleUrl) {
      html += '<span class="cust-card-badge cust-badge-doc" title="Documento">' + u().icon('fileText', 14) + '</span>';
    }
    if (item.videoArquivo) {
      html += '<span class="cust-card-badge cust-badge-video" title="Vídeo tutorial">' + u().icon('play', 14) + '</span>';
    }
    if (countRetornos(item) > 0) {
      html += '<span class="cust-card-badge cust-badge-return" title="Retornos no fluxo">↩ ' + countRetornos(item) + '</span>';
    }
    html += '</div>';
    return html;
  }

  function getInitials(name) {
    var n = (name || '').trim();
    if (!n) return '?';
    var parts = n.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return n.slice(0, 2).toUpperCase();
  }

  var AVATAR_COLORS = ['#4f8cff', '#7c3aed', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4'];

  function avatarColor(name) {
    var hash = 0;
    var s = (name || '').toLowerCase();
    for (var i = 0; i < s.length; i++) hash = s.charCodeAt(i) + ((hash << 5) - hash);
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  }

  function updateCommentAvatar() {
    var autor = ($('cust-comment-autor').value || '').trim();
    var el = $('cust-comment-avatar');
    if (!el) return;
    el.textContent = getInitials(autor || '?');
    el.style.background = autor ? avatarColor(autor) : 'linear-gradient(135deg, #4f8cff, #7c3aed)';
  }

  function descPreview(text, maxLen) {
    if (!text) return '';
    maxLen = maxLen || 90;
    var plain = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`]+`/g, ' ')
      .replace(/\*\*|__|~~/g, '')
      .replace(/^#{1,4}\s+/gm, '')
      .replace(/^[-*]\s+/gm, '')
      .replace(/^---+$/gm, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (plain.length > maxLen) plain = plain.slice(0, maxLen).trim() + '…';
    return plain;
  }

  function formatDescription(text) {
    if (!text || !text.trim()) {
      return '<p class="cust-desc-empty">Sem descrição</p>';
    }

    var lines = text.split(/\r?\n/);
    var html = [];
    var inList = false;

    function closeList() {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
    }

    lines.forEach(function(line) {
      var trimmed = line.trim();

      if (!trimmed) {
        closeList();
        return;
      }

      if (/^-{3,}$/.test(trimmed)) {
        closeList();
        html.push('<hr class="cust-desc-hr">');
        return;
      }

      var hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeList();
        var level = hMatch[1].length;
        html.push(
          '<h' + level + ' class="cust-desc-h' + level + '">' +
          u().formatRichText(hMatch[2]) +
          '</h' + level + '>'
        );
        return;
      }

      if (/^[-*]\s+/.test(trimmed)) {
        if (!inList) {
          html.push('<ul class="cust-desc-list">');
          inList = true;
        }
        html.push('<li>' + u().formatRichText(trimmed.replace(/^[-*]\s+/, '')) + '</li>');
        return;
      }

      closeList();
      html.push('<p>' + u().formatRichText(trimmed) + '</p>');
    });

    closeList();
    return html.join('');
  }

  function renderMiniTimeline(item) {
    var hist = item.historicoStatus || [];
    if (hist.length < 2) return '';
    var w = 100;
    var h = 22;
    var points = hist.map(function(h, i) {
      var idx = STATUS_COLUMNS.indexOf(h.status);
      var x = hist.length === 1 ? w / 2 : (i / (hist.length - 1)) * w;
      var y = h - 4 - (idx / 3) * (h - 8);
      return x + ',' + y;
    }).join(' ');
    return '<svg class="cust-mini-chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
      '<polyline points="' + points + '" fill="none" stroke="#4f8cff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function renderKanbanCard(item) {
    var prio = item.prioridade || 'media';
    return '<article class="kanban-card cust-card' + (pendingStatusIds[item._id] ? ' kanban-card-pending' : '') + '" ' +
      'draggable="true" data-id="' + item._id + '" data-status="' + item.status + '">' +
      '<div class="kanban-card-top">' +
        '<h4 class="kanban-card-title">' + u().escapeHtml(item.titulo) + '</h4>' +
        '<div class="kanban-card-actions">' +
          u().iconBtn('icon-edit', u().ICONS.edit, 'Detalhes', 'data-cust-detail="' + item._id + '"') +
          u().iconBtn('icon-delete', u().ICONS.trash, 'Excluir', 'data-cust-delete="' + item._id + '"') +
        '</div>' +
      '</div>' +
      (item.emailParceiro ? '<p class="cust-card-email">' + u().escapeHtml(item.emailParceiro) + '</p>' : '') +
      (item.descricao ? '<p class="kanban-card-desc">' + u().escapeHtml(descPreview(item.descricao)) + '</p>' : '') +
      renderCardIcons(item) +
      '<div class="kanban-card-footer">' +
        '<span class="kanban-priority kanban-priority-' + prio + '">' + u().icon('flag', 12) + ' ' + PRIORIDADE_LABELS[prio] + '</span>' +
        '<span class="kanban-date">' + u().icon('calendar', 12) + ' ' + diasNoFluxo(item) + 'd</span>' +
      '</div>' +
    '</article>';
  }

  function renderListCard(item) {
    var prio = item.prioridade || 'media';
    return '<article class="tarefa-card tarefa-card-list cust-list-card" data-id="' + item._id + '">' +
      '<div class="tarefa-card-accent" style="background:' + STATUS_COLORS[item.status] + '"></div>' +
      '<div class="tarefa-card-body">' +
        '<div class="tarefa-card-row">' +
          '<span class="kanban-status-pill cust-status-' + item.status + '">' + STATUS_LABELS[item.status] + '</span>' +
          '<h4 class="tarefa-card-title">' + u().escapeHtml(item.titulo) + '</h4>' +
        '</div>' +
        (item.emailParceiro ? '<p class="cust-card-email">' + u().escapeHtml(item.emailParceiro) + '</p>' : '') +
        renderCardIcons(item) +
        '<div class="kanban-card-footer">' +
          '<span class="kanban-priority kanban-priority-' + prio + '">' + PRIORIDADE_LABELS[prio] + '</span>' +
          '<span class="kanban-date">' + formatDateShort(item.updatedAt) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="tarefa-card-actions">' +
        u().iconBtn('icon-edit', u().ICONS.edit, 'Detalhes', 'data-cust-detail="' + item._id + '"') +
        u().iconBtn('icon-delete', u().ICONS.trash, 'Excluir', 'data-cust-delete="' + item._id + '"') +
      '</div>' +
    '</article>';
  }

  function updateStats() {
    var counts = { a_fazer: 0, fazendo: 0, testando: 0, validada: 0 };
    cache.forEach(function(c) { counts[c.status] = (counts[c.status] || 0) + 1; });
    STATUS_COLUMNS.forEach(function(st) {
      var el = $('cust-stat-' + st.replace('_', '-'));
      var col = $('cust-count-' + st);
      if (el) el.textContent = counts[st] || 0;
      if (col) col.textContent = counts[st] || 0;
    });
    var summary = $('cust-summary');
    if (summary) {
      summary.textContent = cache.length + ' customizações · ' + (counts.validada || 0) + ' validadas';
    }
  }

  function renderBoard() {
    var filtered = getFiltered();
    var hasAny = cache.length > 0;
    var hasFiltered = filtered.length > 0;

    $('cust-empty-board').classList.toggle('hidden', hasFiltered || !hasAny);
    $('cust-empty-lista').classList.toggle('hidden', hasFiltered || !hasAny);

    if (currentView === 'kanban') {
      $('cust-view-kanban').classList.remove('hidden');
      $('cust-view-lista').classList.add('hidden');
      STATUS_COLUMNS.forEach(function(st) {
        var col = $('cust-col-' + st);
        if (!col) return;
        var items = filtered.filter(function(c) { return c.status === st; });
        col.innerHTML = items.map(renderKanbanCard).join('');
      });
    } else {
      $('cust-view-kanban').classList.add('hidden');
      $('cust-view-lista').classList.remove('hidden');
      $('cust-list-all').innerHTML = filtered.map(renderListCard).join('');
    }

    u().applyIcons();
    updateStats();
  }

  function changeStatus(id, newStatus) {
    var item = cache.find(function(c) { return c._id === id; });
    if (!item || item.status === newStatus) return Promise.resolve();

    var snapshot = JSON.parse(JSON.stringify(item));
    pendingStatusIds[id] = true;
    item.status = newStatus;
    renderBoard();

    return u().request('/customizacoes/' + id + '/status', {
      method: 'PATCH',
      body: { status: newStatus }
    }).then(function(updated) {
      delete pendingStatusIds[id];
      var idx = cache.findIndex(function(c) { return c._id === id; });
      if (idx >= 0 && updated) cache[idx] = updated;
      renderBoard();
      if (detailId === id) openDetail(id);
    }).catch(function(err) {
      delete pendingStatusIds[id];
      var idx = cache.findIndex(function(c) { return c._id === id; });
      if (idx >= 0) cache[idx] = snapshot;
      renderBoard();
      u().showToast(err.message, true);
    });
  }

  function initBoardEvents() {
    if (boardEventsBound) return;
    boardEventsBound = true;

    var kanban = $('cust-view-kanban');
    var lista = $('cust-view-lista');

    function handleClick(e) {
      var detailBtn = e.target.closest('[data-cust-detail]');
      if (detailBtn) {
        e.stopPropagation();
        openDetail(detailBtn.getAttribute('data-cust-detail'));
        return;
      }
      var delBtn = e.target.closest('[data-cust-delete]');
      if (delBtn) {
        e.stopPropagation();
        if (!confirm('Excluir esta customização?')) return;
        u().request('/customizacoes/' + delBtn.getAttribute('data-cust-delete'), { method: 'DELETE' })
          .then(function() { u().showToast('Excluída'); return loadList(); })
          .catch(function(err) { u().showToast(err.message, true); });
        return;
      }
      var card = e.target.closest('.cust-card, .cust-list-card');
      if (card && !e.target.closest('.kanban-card-actions, .tarefa-card-actions, a')) {
        openDetail(card.getAttribute('data-id'));
      }
    }

    [kanban, lista].forEach(function(el) {
      if (!el) return;
      el.addEventListener('click', handleClick);
    });

    if (kanban) {
      kanban.addEventListener('dragstart', function(e) {
        var card = e.target.closest('.kanban-card');
        if (!card || card.classList.contains('kanban-card-pending')) { e.preventDefault(); return; }
        draggedId = card.getAttribute('data-id');
        card.classList.add('kanban-card-dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      kanban.addEventListener('dragend', function() {
        kanban.querySelectorAll('.kanban-card-dragging').forEach(function(c) {
          c.classList.remove('kanban-card-dragging');
        });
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
        if (col && !col.contains(e.relatedTarget)) col.classList.remove('kanban-drop-target');
      });
      kanban.addEventListener('drop', function(e) {
        var col = e.target.closest('.kanban-cards');
        if (!col || !draggedId) return;
        e.preventDefault();
        col.classList.remove('kanban-drop-target');
        changeStatus(draggedId, col.getAttribute('data-status'));
      });
      kanban.addEventListener('click', function(e) {
        var addBtn = e.target.closest('.kanban-add-btn');
        if (!addBtn) return;
        pendingStatus = addBtn.getAttribute('data-add-status') || 'a_fazer';
        openForm();
      });
    }
  }

  function loadList() {
    return u().request('/customizacoes').then(function(data) {
      cache = data || [];
      renderBoard();
      return cache;
    });
  }

  function openForm(item) {
    editingId = item ? item._id : null;
    $('form-customizacao-item').reset();
    $('cust-form-status').value = item ? item.status : pendingStatus;
    $('cust-form-prioridade').value = item ? (item.prioridade || 'media') : 'media';
    if (item) {
      $('cust-form-titulo').value = item.titulo || '';
      $('cust-form-descricao').value = item.descricao || '';
      $('cust-form-email').value = item.emailParceiro || '';
      $('cust-form-tarefa').value = item.linkTarefa || '';
      resetPRList(item.linksPR);
    } else {
      resetPRList();
    }
    $('cust-form-modal-title').textContent = item ? 'Editar customização' : 'Nova customização';
    u().openModal('modal-customizacao-item');
    u().applyIcons();
  }

  function resetPRList(links) {
    var list = $('cust-form-pr-list');
    if (!list) return;
    list.innerHTML = '';
    var items = links && links.length ? links : [{}];
    items.forEach(function(pr) { list.appendChild(createPRRow(pr)); });
  }

  function createPRRow(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'cust-pr-row';
    row.innerHTML =
      '<input type="url" class="input cust-pr-url" placeholder="https://github.com/.../pull/..." value="' + u().escapeAttr(data.url || '') + '">' +
      '<input type="text" class="input cust-pr-titulo" placeholder="Título (opcional)" value="' + u().escapeAttr(data.titulo || '') + '">' +
      '<button type="button" class="cust-row-remove" title="Remover">' + u().icon('trash', 14) + '</button>';
    return row;
  }

  function collectPRs() {
    var list = $('cust-form-pr-list');
    if (!list) return [];
    return Array.prototype.slice.call(list.querySelectorAll('.cust-pr-row')).map(function(row) {
      return {
        url: (row.querySelector('.cust-pr-url').value || '').trim(),
        titulo: (row.querySelector('.cust-pr-titulo').value || '').trim()
      };
    }).filter(function(p) { return p.url; });
  }

  function submitForm(e) {
    e.preventDefault();
    var titulo = ($('cust-form-titulo').value || '').trim();
    if (!titulo) { u().showToast('Informe o título', true); return; }

    var body = {
      titulo: titulo,
      descricao: ($('cust-form-descricao').value || '').trim(),
      status: $('cust-form-status').value,
      prioridade: $('cust-form-prioridade').value,
      emailParceiro: ($('cust-form-email').value || '').trim(),
      linkTarefa: ($('cust-form-tarefa').value || '').trim(),
      linksPR: collectPRs()
    };

    var btn = $('cust-form-submit');
    btn.disabled = true;
    var promise = editingId
      ? u().request('/customizacoes/' + editingId, { method: 'PUT', body: body })
      : u().request('/customizacoes', { method: 'POST', body: body });

    promise.then(function(saved) {
      u().closeModal('modal-customizacao-item');
      u().showToast(editingId ? 'Atualizada' : 'Customização criada');
      editingId = null;
      return loadList().then(function() {
        if (saved && saved._id) openDetail(saved._id);
      });
    }).catch(function(err) {
      u().showToast(err.message, true);
    }).finally(function() {
      btn.disabled = false;
    });
  }

  function buildDetailChart(item) {
    var canvas = $('cust-detail-chart');
    if (!canvas || typeof Chart === 'undefined') return;

    if (detailChart) { detailChart.destroy(); detailChart = null; }

    var hist = item.historicoStatus || [];
    if (!hist.length) return;

    var labels = hist.map(function(h, i) {
      return i === 0 ? 'Início' : formatDateShort(h.data);
    });
    var values = hist.map(function(h) { return STATUS_COLUMNS.indexOf(h.status); });

    detailChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: 'Status',
          data: values,
          borderColor: '#4f8cff',
          backgroundColor: 'rgba(79, 140, 255, 0.15)',
          fill: true,
          tension: 0.2,
          pointRadius: 5,
          pointBackgroundColor: values.map(function(v) {
            return STATUS_COLORS[STATUS_COLUMNS[v]] || '#4f8cff';
          }),
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function(ctx) {
                var h = hist[ctx.dataIndex];
                var lines = [STATUS_LABELS[h.status]];
                if (h.observacao) lines.push(h.observacao);
                return lines;
              }
            }
          }
        },
        scales: {
          y: {
            min: -0.2,
            max: 3.2,
            ticks: {
              stepSize: 1,
              callback: function(v) { return STATUS_LABELS[STATUS_COLUMNS[v]] || ''; }
            },
            grid: { color: 'rgba(45, 51, 72, 0.35)' }
          },
          x: { grid: { display: false } }
        }
      }
    });
  }

  function renderComments(item) {
    var wrap = $('cust-detail-comments');
    if (!wrap) return;
    var comments = item.comentarios || [];
    var badge = $('cust-comments-count-badge');
    if (badge) badge.textContent = comments.length;

    if (!comments.length) {
      wrap.innerHTML = '<p class="cust-comments-empty">Nenhum comentário ainda.<br>Seja o primeiro a comentar.</p>';
      return;
    }
    wrap.innerHTML = comments.slice().reverse().map(function(c) {
      var autor = c.autor || 'Anônimo';
      var bg = avatarColor(autor);
      return '<div class="cust-comment-bubble">' +
        '<div class="cust-comment-avatar-sm" style="background:' + bg + '">' + u().escapeHtml(getInitials(autor)) + '</div>' +
        '<div class="cust-comment-body">' +
          '<div class="cust-comment-top">' +
            '<span class="cust-comment-author">' + u().escapeHtml(autor) + '</span>' +
            '<span class="cust-comment-time">' + formatDateTime(c.createdAt) + '</span>' +
          '</div>' +
          '<p class="cust-comment-text">' + u().escapeHtml(c.texto) + '</p>' +
        '</div>' +
      '</div>';
    }).join('');
    wrap.scrollTop = 0;
  }

  function openDetail(id) {
    var item = cache.find(function(c) { return c._id === id; });
    if (!item) return;
    detailId = id;

    $('cust-detail-title').textContent = item.titulo;
    $('cust-detail-status').textContent = STATUS_LABELS[item.status];
    $('cust-detail-status').className = 'cust-detail-status cust-status-' + item.status;
    var descEl = $('cust-detail-desc');
    if (descEl) {
      descEl.innerHTML = formatDescription(item.descricao);
      u().bindLinks(descEl);
    }
    $('cust-detail-email').textContent = item.emailParceiro || '—';

    var links = $('cust-detail-links');
    var linksHtml = '';
    if (item.linkTarefa) linksHtml += brandLink(item.linkTarefa, 'esaas', 'Tarefa eSaaS');
    (item.linksPR || []).forEach(function(pr, i) {
      linksHtml += brandLink(pr.url, 'github', pr.titulo || ('PR ' + (i + 1)));
    });
    links.innerHTML = linksHtml || '<span class="cust-muted">Nenhum link</span>';

    $('cust-stat-dias').textContent = diasNoFluxo(item);
    $('cust-stat-retornos').textContent = countRetornos(item);
    $('cust-stat-comentarios').textContent = (item.comentarios || []).length;

    var docTile = $('cust-asset-doc');
    var docInfo = $('cust-detail-doc-info');
    var docToolbar = docTile ? docTile.querySelector('.cust-asset-toolbar') : null;
    var oldOpenDoc = $('cust-open-doc');
    if (oldOpenDoc) oldOpenDoc.remove();

    if (item.documentoArquivo) {
      if (docTile) docTile.classList.add('has-file');
      docInfo.innerHTML = '<a href="/uploads/' + u().escapeAttr(item.documentoArquivo) + '" target="_blank" rel="noopener" title="Abrir documento">' +
        u().escapeHtml(item.documentoNome || 'Documento anexado') + '</a>';
      if (docToolbar) {
        var openDoc = document.createElement('a');
        openDoc.id = 'cust-open-doc';
        openDoc.className = 'cust-icon-action';
        openDoc.href = '/uploads/' + item.documentoArquivo;
        openDoc.target = '_blank';
        openDoc.rel = 'noopener';
        openDoc.title = 'Abrir documento';
        openDoc.innerHTML = '<span data-icon="fileText" data-icon-size="17"></span>';
        docToolbar.insertBefore(openDoc, docToolbar.firstChild);
      }
    } else if (item.documentoGoogleUrl) {
      if (docTile) docTile.classList.add('has-file');
      docInfo.innerHTML = '<a href="' + u().escapeAttr(item.documentoGoogleUrl) + '" target="_blank" rel="noopener">Google Doc</a>';
    } else {
      if (docTile) docTile.classList.remove('has-file');
      docInfo.textContent = 'Nenhum anexo';
    }

    var vidTile = $('cust-asset-video');
    var vidInfo = $('cust-detail-video-info');
    var vidToolbar = $('cust-video-toolbar');
    var oldPlay = $('cust-play-video');
    if (oldPlay) oldPlay.remove();

    if (item.videoArquivo) {
      if (vidTile) vidTile.classList.add('has-file');
      vidInfo.textContent = item.videoNome || 'Vídeo anexado';
      var playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.id = 'cust-play-video';
      playBtn.className = 'cust-icon-action';
      playBtn.title = 'Assistir tutorial';
      playBtn.innerHTML = '<span data-icon="play" data-icon-size="17"></span>';
      playBtn.addEventListener('click', function() {
        var video = document.getElementById('video-player');
        if (!video) return;
        document.getElementById('video-player-title').textContent = item.videoNome || item.titulo;
        video.src = '/uploads/' + item.videoArquivo;
        video.load();
        u().openModal('modal-video-player');
        video.play().catch(function() {});
      });
      if (vidToolbar) vidToolbar.insertBefore(playBtn, vidToolbar.firstChild);
    } else {
      if (vidTile) vidTile.classList.remove('has-file');
      vidInfo.textContent = 'Nenhum anexo';
    }

    $('cust-comment-autor').value = localStorage.getItem('mc-cust-autor') || '';
    $('cust-comment-texto').value = '';
    updateCommentAvatar();
    renderComments(item);
    buildDetailChart(item);
    u().openModal('modal-customizacao-detail');
    u().applyIcons();
  }

  function addComment() {
    if (!detailId) return;
    var texto = ($('cust-comment-texto').value || '').trim();
    var autor = ($('cust-comment-autor').value || '').trim();
    if (!texto) { u().showToast('Digite um comentário', true); return; }
    if (autor) localStorage.setItem('mc-cust-autor', autor);

    u().request('/customizacoes/' + detailId + '/comentarios', {
      method: 'POST',
      body: { texto: texto, autor: autor }
    }).then(function(updated) {
      var idx = cache.findIndex(function(c) { return c._id === detailId; });
      if (idx >= 0) cache[idx] = updated;
      $('cust-comment-texto').value = '';
      renderComments(updated);
      $('cust-stat-comentarios').textContent = (updated.comentarios || []).length;
      var list = $('cust-detail-comments');
      if (list) list.scrollTop = 0;
      renderBoard();
      u().showToast('Comentário adicionado');
    }).catch(function(err) { u().showToast(err.message, true); });
  }

  function uploadFile(endpoint, field, fileInput) {
    if (!detailId || !fileInput.files || !fileInput.files[0]) {
      u().showToast('Selecione um arquivo', true);
      return;
    }
    var fd = new FormData();
    fd.append(field, fileInput.files[0]);
    fetch('/api' + endpoint, { method: 'POST', body: fd })
      .then(function(res) { return res.json().then(function(data) { return { ok: res.ok, data: data }; }); })
      .then(function(result) {
        if (!result.ok) throw new Error(result.data.error || 'Erro no upload');
        var idx = cache.findIndex(function(c) { return c._id === detailId; });
        if (idx >= 0) cache[idx] = result.data;
        openDetail(detailId);
        renderBoard();
        u().showToast('Arquivo anexado');
        fileInput.value = '';
      })
      .catch(function(err) { u().showToast(err.message, true); });
  }

  function openDocWizard() {
    if (!detailId) return;
    var item = cache.find(function(c) { return c._id === detailId; });
    if (window.CustomizacaoDocApp && window.CustomizacaoDocApp.open) {
      window.CustomizacaoDocApp.open({
        titulo: item ? item.titulo : '',
        customizacaoId: detailId
      });
    } else {
      u().showToast('Gerador de documento não disponível', true);
    }
  }

  function cloneBase() {
    if (!detailId) return;
    var item = cache.find(function(c) { return c._id === detailId; });
    if (!item || !item.emailParceiro) {
      u().showToast('Cadastre o e-mail do parceiro no card', true);
      return;
    }
    if (window.BaseDownloadApp && window.BaseDownloadApp.openForPartner) {
      window.BaseDownloadApp.openForPartner(item.emailParceiro);
    } else {
      u().showToast('Baixar base não disponível', true);
    }
  }

  function attachDocumentoFromWizard(id, blob, filename) {
    if (!id || !blob) return;
    var fd = new FormData();
    fd.append('documento', blob, filename || 'customizacao.docx');
    fetch('/api/customizacoes/' + id + '/documento', { method: 'POST', body: fd })
      .then(function(res) { return res.json().then(function(data) { return { ok: res.ok, data: data }; }); })
      .then(function(result) {
        if (!result.ok) throw new Error(result.data.error || 'Erro ao anexar documento');
        var idx = cache.findIndex(function(c) { return c._id === id; });
        if (idx >= 0) cache[idx] = result.data;
        if (detailId === id) openDetail(id);
        renderBoard();
        u().showToast('Documento vinculado ao card');
      })
      .catch(function(err) { u().showToast(err.message, true); });
  }

  function init() {
    initBoardEvents();

    var btnNova = $('btn-nova-customizacao');
    if (btnNova) btnNova.addEventListener('click', function() {
      pendingStatus = 'a_fazer';
      openForm();
    });

    var form = $('form-customizacao-item');
    if (form) form.addEventListener('submit', submitForm);

    $('cust-add-pr').addEventListener('click', function() {
      $('cust-form-pr-list').appendChild(createPRRow());
      u().applyIcons();
    });

    $('cust-form-pr-list').addEventListener('click', function(e) {
      if (!e.target.closest('.cust-row-remove')) return;
      var list = $('cust-form-pr-list');
      if (list.querySelectorAll('.cust-pr-row').length <= 1) {
        u().showToast('Mantenha ao menos um campo de PR', true);
        return;
      }
      e.target.closest('.cust-pr-row').remove();
    });

    document.querySelectorAll('.cust-view-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        currentView = btn.getAttribute('data-view');
        document.querySelectorAll('.cust-view-btn').forEach(function(b) {
          b.classList.toggle('active', b === btn);
        });
        renderBoard();
      });
    });

    $('cust-search').addEventListener('input', function() {
      searchQuery = this.value.trim();
      renderBoard();
    });

    $('cust-comment-submit').addEventListener('click', addComment);
    $('cust-comment-autor').addEventListener('input', updateCommentAvatar);
    $('cust-comment-texto').addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        addComment();
      }
    });
    $('cust-detail-edit').addEventListener('click', function() {
      var item = cache.find(function(c) { return c._id === detailId; });
      if (item) { u().closeModal('modal-customizacao-detail'); openForm(item); }
    });
    $('cust-detail-doc-wizard').addEventListener('click', openDocWizard);
    $('cust-detail-doc-upload').addEventListener('click', function() {
      $('cust-doc-file').click();
    });
    $('cust-doc-file').addEventListener('change', function() {
      uploadFile('/customizacoes/' + detailId + '/documento', 'documento', this);
    });
    $('cust-detail-video-upload').addEventListener('click', function() {
      $('cust-video-file').click();
    });
    $('cust-video-file').addEventListener('change', function() {
      uploadFile('/customizacoes/' + detailId + '/video', 'video', this);
    });
    $('cust-detail-clone-base').addEventListener('click', cloneBase);
  }

  function refresh() { return loadList(); }

  window.CustomizacoesApp = {
    init: init,
    refresh: refresh,
    attachDocumento: attachDocumentoFromWizard
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
