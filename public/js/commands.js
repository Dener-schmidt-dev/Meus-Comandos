(function() {
  'use strict';

  var commandsCache = [];
  var currentPage = 1;
  var pageSize = 8;
  var viewCommandId = null;
  var debounceTimer = null;
  var FAV_KEY = 'mc-cmd-favorites';

  var CAT_THEMES = [
    { match: /mongo/i, icon: 'database', color: '#22c55e', tagBg: 'rgba(34,197,94,0.15)', tagColor: '#22c55e' },
    { match: /prod/i, icon: 'archive', color: '#ef4444', tagBg: 'rgba(239,68,68,0.15)', tagColor: '#ef4444' },
    { match: /homolog/i, icon: 'package', color: '#a855f7', tagBg: 'rgba(168,85,247,0.15)', tagColor: '#a855f7' },
    { match: /backup/i, icon: 'save', color: '#f59e0b', tagBg: 'rgba(245,158,11,0.15)', tagColor: '#f59e0b' },
    { match: /git|deploy/i, icon: 'github', color: '#f97316', tagBg: 'rgba(249,115,22,0.15)', tagColor: '#f97316' }
  ];

  function u() { return window.MCUtils; }

  function getCategoryTheme(name) {
    var n = name || '';
    for (var i = 0; i < CAT_THEMES.length; i++) {
      if (CAT_THEMES[i].match.test(n)) return CAT_THEMES[i];
    }
    return { icon: 'folder', color: '#3b82f6', tagBg: 'rgba(59,130,246,0.15)', tagColor: '#3b82f6' };
  }

  function getFavorites() {
    try {
      var raw = localStorage.getItem(FAV_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function isFavorite(id) {
    return getFavorites().indexOf(id) !== -1;
  }

  function toggleFavorite(id) {
    var favs = getFavorites();
    var idx = favs.indexOf(id);
    if (idx === -1) favs.push(id);
    else favs.splice(idx, 1);
    localStorage.setItem(FAV_KEY, JSON.stringify(favs));
  }

  function truncateText(text, max) {
    if (!text) return '';
    var oneLine = String(text).replace(/\s+/g, ' ').trim();
    if (oneLine.length <= max) return oneLine;
    return oneLine.slice(0, max - 1) + '…';
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return d.toLocaleDateString('pt-BR') + ' ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function renderSistemaTag(sistema) {
    if (!sistema) return '';
    var cls = sistema === 'VendaERP' ? 'cmd-tag-venda' : 'cmd-tag-esaas';
    return '<span class="cmd-card-tag ' + cls + '">' + u().escapeHtml(sistema) + '</span>';
  }

  function renderCategoryTag(name) {
    var theme = getCategoryTheme(name);
    return '<span class="cmd-card-tag" style="background:' + theme.tagBg + ';color:' + theme.tagColor + '">' +
      u().escapeHtml(name) + '</span>';
  }

  function sortCommands(list) {
    var sort = document.getElementById('filter-ordenar').value;
    var sorted = list.slice();
    sorted.sort(function(a, b) {
      if (sort === 'az') return (a.titulo || '').localeCompare(b.titulo || '', 'pt-BR');
      if (sort === 'za') return (b.titulo || '').localeCompare(a.titulo || '', 'pt-BR');
      var da = new Date(a.updatedAt || a.createdAt).getTime();
      var db = new Date(b.updatedAt || b.createdAt).getTime();
      if (sort === 'oldest') return da - db;
      return db - da;
    });
    return sorted;
  }

  function renderCategoryPills(categories) {
    var container = document.getElementById('cmd-category-pills');
    if (!container) return;

    var activeId = document.getElementById('filter-categoria').value;
    var pills = '<button type="button" class="cmd-pill' + (!activeId ? ' active' : '') + '" data-cat="">' +
      u().icon('list', 14) + ' Todos</button>';

    categories.forEach(function(cat) {
      var theme = getCategoryTheme(cat.nome);
      var active = activeId === cat._id ? ' active' : '';
      pills += '<button type="button" class="cmd-pill' + active + '" data-cat="' + cat._id + '" style="--pill-color:' + theme.color + '">' +
        u().icon(theme.icon, 14) + ' ' + u().escapeHtml(cat.nome) +
      '</button>';
    });

    container.innerHTML = pills;
  }

  function renderCommandCard(cmd) {
    var catName = cmd.categoria ? cmd.categoria.nome : 'Sem categoria';
    var theme = getCategoryTheme(catName);
    var fav = isFavorite(cmd._id);
    var desc = truncateText(cmd.comando, 110);

    return '<article class="cmd-card" data-id="' + cmd._id + '">' +
      '<div class="cmd-card-top">' +
        '<div class="cmd-card-icon" style="background:' + theme.tagBg + ';color:' + theme.color + '">' +
          u().icon(theme.icon, 18) +
        '</div>' +
        '<div class="cmd-card-tags">' +
          renderCategoryTag(catName) +
          renderSistemaTag(cmd.sistema) +
        '</div>' +
        '<button type="button" class="cmd-fav-btn' + (fav ? ' active' : '') + '" data-fav="' + cmd._id + '" title="Favorito">' +
          u().icon(fav ? 'starFilled' : 'star', 16) +
        '</button>' +
      '</div>' +
      '<h3 class="cmd-card-title">' + u().escapeHtml(cmd.titulo) + '</h3>' +
      '<p class="cmd-card-desc">' + u().escapeHtml(desc) + '</p>' +
      '<div class="cmd-card-meta">' +
        '<span>' + u().icon('calendar', 12) + ' ' + formatDateTime(cmd.updatedAt || cmd.createdAt) + '</span>' +
      '</div>' +
      '<div class="cmd-card-actions">' +
        u().iconBtn('cmd-act-copy', u().ICONS.copy, 'Copiar', 'data-copy="' + u().escapeAttr(cmd.comando) + '"') +
        u().iconBtn('cmd-act-view', u().ICONS.eye, 'Visualizar', 'data-view="' + cmd._id + '"') +
        '<button type="button" class="btn btn-primary btn-xs cmd-act-edit" data-edit="' + cmd._id + '" title="Editar">' +
          u().icon('edit', 14) +
        '</button>' +
      '</div>' +
    '</article>';
  }

  function renderPagination(total) {
    var totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;

    var start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    var end = Math.min(currentPage * pageSize, total);

    document.getElementById('cmd-pagination-info').textContent =
      'Mostrando ' + start + ' a ' + end + ' de ' + total + ' comandos';

    document.getElementById('cmd-page-prev').disabled = currentPage <= 1;
    document.getElementById('cmd-page-next').disabled = currentPage >= totalPages;

    var numbers = document.getElementById('cmd-page-numbers');
    var html = '';
    for (var p = 1; p <= totalPages; p++) {
      if (totalPages > 7 && p > 3 && p < totalPages - 2 && Math.abs(p - currentPage) > 1) {
        if (p === 4 || p === totalPages - 3) html += '<span class="cmd-page-ellipsis">…</span>';
        continue;
      }
      html += '<button type="button" class="cmd-page-num' + (p === currentPage ? ' active' : '') + '" data-page="' + p + '">' + p + '</button>';
    }
    numbers.innerHTML = html;
  }

  function renderCommands() {
    var container = document.getElementById('commands-list');
    var empty = document.getElementById('commands-empty');
    var sorted = sortCommands(commandsCache);
    var total = sorted.length;

    if (!total) {
      container.innerHTML = '';
      empty.classList.remove('hidden');
      renderPagination(0);
      return;
    }

    empty.classList.add('hidden');
    var start = (currentPage - 1) * pageSize;
    var pageItems = sorted.slice(start, start + pageSize);

    container.innerHTML = pageItems.map(renderCommandCard).join('');
    renderPagination(total);
    u().applyIcons();
  }

  function openViewModal(cmd) {
    viewCommandId = cmd._id;
    document.getElementById('cmd-view-title').textContent = cmd.titulo;
    var catName = cmd.categoria ? cmd.categoria.nome : 'Sem categoria';
    document.getElementById('cmd-view-tags').innerHTML =
      renderCategoryTag(catName) + renderSistemaTag(cmd.sistema);
    document.getElementById('cmd-view-text').textContent = cmd.comando;
    u().openModal('modal-comando-view');
  }

  function bindGridEvents() {
    var grid = document.getElementById('commands-list');
    if (!grid || grid._cmdBound) return;
    grid._cmdBound = true;

    grid.addEventListener('click', function(e) {
      var favBtn = e.target.closest('[data-fav]');
      if (favBtn) {
        e.stopPropagation();
        toggleFavorite(favBtn.getAttribute('data-fav'));
        renderCommands();
        return;
      }

      var copyBtn = e.target.closest('[data-copy]');
      if (copyBtn) {
        e.stopPropagation();
        u().copyToClipboard(copyBtn.getAttribute('data-copy'));
        return;
      }

      var viewBtn = e.target.closest('[data-view]');
      if (viewBtn) {
        e.stopPropagation();
        var cmd = commandsCache.find(function(c) { return c._id === viewBtn.getAttribute('data-view'); });
        if (cmd) openViewModal(cmd);
        return;
      }

      var editBtn = e.target.closest('[data-edit]');
      if (editBtn) {
        e.stopPropagation();
        var item = commandsCache.find(function(c) { return c._id === editBtn.getAttribute('data-edit'); });
        if (item && window.openEditCommand) window.openEditCommand(item);
      }
    });
  }

  function loadCommands() {
    var categoria = document.getElementById('filter-categoria').value;
    var sistema = document.getElementById('filter-sistema').value;
    var busca = document.getElementById('filter-busca').value;
    var params = [];
    if (sistema) params.push('sistema=' + encodeURIComponent(sistema));
    if (categoria) params.push('categoria=' + categoria);
    if (busca) params.push('busca=' + encodeURIComponent(busca));
    var query = params.length ? '?' + params.join('&') : '';

    return u().request('/commands' + query).then(function(data) {
      commandsCache = data;
      renderCommands();
    });
  }

  function refreshCategories(categories) {
    var select = document.getElementById('filter-categoria');
    if (!select) return;
    var current = select.value;
    select.innerHTML = '<option value="">Todas as categorias</option>';
    categories.forEach(function(cat) {
      var opt = document.createElement('option');
      opt.value = cat._id;
      opt.textContent = cat.nome;
      select.appendChild(opt);
    });
    if (current) select.value = current;
    renderCategoryPills(categories);
  }

  function initFilters() {
    document.getElementById('filter-sistema').addEventListener('change', function() {
      currentPage = 1;
      loadCommands();
    });

    document.getElementById('filter-categoria').addEventListener('change', function() {
      currentPage = 1;
      renderCategoryPills(window.AppCategories || []);
      loadCommands();
    });

    document.getElementById('filter-ordenar').addEventListener('change', function() {
      currentPage = 1;
      renderCommands();
    });

    document.getElementById('filter-busca').addEventListener('input', function() {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function() {
        currentPage = 1;
        loadCommands();
      }, 300);
    });

    document.getElementById('cmd-page-size').addEventListener('change', function() {
      pageSize = parseInt(this.value, 10) || 8;
      currentPage = 1;
      renderCommands();
    });

    document.getElementById('cmd-page-prev').addEventListener('click', function() {
      if (currentPage > 1) {
        currentPage--;
        renderCommands();
      }
    });

    document.getElementById('cmd-page-next').addEventListener('click', function() {
      var totalPages = Math.ceil(commandsCache.length / pageSize);
      if (currentPage < totalPages) {
        currentPage++;
        renderCommands();
      }
    });

    document.getElementById('cmd-page-numbers').addEventListener('click', function(e) {
      var btn = e.target.closest('[data-page]');
      if (!btn) return;
      currentPage = parseInt(btn.getAttribute('data-page'), 10);
      renderCommands();
    });

    document.getElementById('cmd-category-pills').addEventListener('click', function(e) {
      var pill = e.target.closest('.cmd-pill');
      if (!pill) return;
      document.getElementById('filter-categoria').value = pill.getAttribute('data-cat') || '';
      currentPage = 1;
      renderCategoryPills(window.AppCategories || []);
      loadCommands();
    });
  }

  function initActions() {
    document.getElementById('btn-novo-comando').addEventListener('click', function() {
      if (window.openNewCommand) window.openNewCommand();
    });

    document.getElementById('cmd-view-copy').addEventListener('click', function() {
      var text = document.getElementById('cmd-view-text').textContent;
      u().copyToClipboard(text);
    });

    document.getElementById('cmd-view-edit').addEventListener('click', function() {
      u().closeModal('modal-comando-view');
      var cmd = commandsCache.find(function(c) { return c._id === viewCommandId; });
      if (cmd && window.openEditCommand) window.openEditCommand(cmd);
    });
  }

  function init() {
    bindGridEvents();
    initFilters();
    initActions();
    u().applyIcons();
  }

  function refresh() {
    return u().request('/categories').then(function(cats) {
      window.AppCategories = cats;
      refreshCategories(cats);
      return loadCommands();
    });
  }

  window.CommandsApp = { init: init, refresh: refresh, load: loadCommands };
})();
