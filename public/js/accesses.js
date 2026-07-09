(function() {
  'use strict';

  var accessesCache = [];
  var currentPage = 1;
  var pageSize = 8;
  var activePill = '';
  var debounceTimer = null;
  var FAV_KEY = 'mc-acc-favorites';

  var TYPE_RULES = [
    { id: 'aws', label: 'AWS', match: /aws|amazon/i, icon: 'aws', brand: true, color: '#FF9900', tagBg: 'rgba(255,153,0,0.15)', tagColor: '#FF9900' },
    { id: 'github', label: 'GitHub', match: /github|git\b/i, icon: 'github', brand: true, color: '#ffffff', tagBg: 'rgba(228,228,231,0.15)', tagColor: '#e4e4e7' },
    { id: 'vpn', label: 'VPN', match: /vpn|openvpn|wireguard/i, icon: 'vpn', brand: true, color: '#EA7E20', tagBg: 'rgba(234,126,32,0.15)', tagColor: '#EA7E20' },
    { id: 'painel', label: 'Painel', match: /painel|panel|admin|dashboard|portal/i, icon: 'monitor', color: '#3b82f6', tagBg: 'rgba(59,130,246,0.15)', tagColor: '#3b82f6' },
    { id: 'esaas', label: 'eSaaS', match: /esaas|vendaerp/i, icon: 'esaas', brand: true, color: '#ec4899', tagBg: 'rgba(236,72,153,0.15)', tagColor: '#ec4899' }
  ];

  var AMBIENTE_RULES = [
    { id: 'producao', label: 'Produção', match: /produ[cç][aã]o|\bprod\b/i, tagBg: 'rgba(239,68,68,0.15)', tagColor: '#ef4444' },
    { id: 'homologacao', label: 'Homologação', match: /homolog/i, tagBg: 'rgba(168,85,247,0.15)', tagColor: '#a855f7' },
    { id: 'interno', label: 'Interno', match: /interno|internal/i, tagBg: 'rgba(34,197,94,0.15)', tagColor: '#22c55e' }
  ];

  var PILLS = [
    { id: '', label: 'Todos', icon: 'grid' },
    { id: 'favoritos', label: 'Favoritos', icon: 'star' },
    { id: 'aws', label: 'AWS', icon: 'aws', brand: true },
    { id: 'github', label: 'GitHub', icon: 'github', brand: true },
    { id: 'vpn', label: 'VPN', icon: 'vpn', brand: true },
    { id: 'painel', label: 'Painel', icon: 'monitor' },
    { id: 'esaas', label: 'eSaaS', icon: 'esaas', brand: true },
    { id: 'producao', label: 'Produção', icon: 'archive', dot: '#ef4444' },
    { id: 'homologacao', label: 'Homologação', icon: 'package', dot: '#a855f7' }
  ];

  function renderTypeIcon(name, size, color, isBrand) {
    if (isBrand && window.BrandIcons && window.BrandIcons.isBrand(name)) {
      return window.BrandIcons.icon(name, size, color);
    }
    return u().icon(name, size);
  }

  function pillIconColor(pill, active) {
    if (active) return '#ffffff';
    if (pill.icon === 'aws') return '#FF9900';
    if (pill.icon === 'vpn') return '#EA7E20';
    return null;
  }

  function u() { return window.MCUtils; }

  function combinedText(acc) {
    return [acc.titulo, acc.usuario, acc.url, acc.observacoes].join(' ');
  }

  function detectType(acc) {
    var text = combinedText(acc);
    for (var i = 0; i < TYPE_RULES.length; i++) {
      if (TYPE_RULES[i].match.test(text)) return TYPE_RULES[i];
    }
    return { id: 'outros', label: 'Outros', icon: 'key', color: '#3b82f6', tagBg: 'rgba(59,130,246,0.15)', tagColor: '#3b82f6' };
  }

  function detectAmbiente(acc) {
    var text = combinedText(acc);
    for (var i = 0; i < AMBIENTE_RULES.length; i++) {
      if (AMBIENTE_RULES[i].match.test(text)) return AMBIENTE_RULES[i];
    }
    return null;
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

  function maskValue(value) {
    if (!value) return '—';
    var str = String(value).trim();
    if (str.length <= 8) return '••••••••';
    return str.slice(0, 4) + '•••••' + str.slice(-4);
  }

  function primaryField(acc) {
    if (acc.usuario) return { label: 'Usuário', value: acc.usuario, copy: acc.usuario };
    if (acc.url) return { label: 'URI', value: acc.url, copy: acc.url };
    if (acc.senha) return { label: 'Senha', value: acc.senha, copy: acc.senha };
    return { label: 'Detalhe', value: acc.titulo, copy: acc.titulo };
  }

  function copyValue(acc) {
    if (acc.senha) return acc.senha;
    if (acc.usuario) return acc.usuario;
    if (acc.url) return acc.url;
    return acc.titulo;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('pt-BR');
  }

  function sortAccesses(list) {
    var sort = document.getElementById('filter-acesso-ordenar').value;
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

  function matchesFilters(acc) {
    var tipo = document.getElementById('filter-acesso-tipo').value;
    var ambiente = document.getElementById('filter-acesso-ambiente').value;
    var detectedType = detectType(acc).id;
    var detectedAmb = detectAmbiente(acc);

    if (tipo && detectedType !== tipo) return false;
    if (ambiente && (!detectedAmb || detectedAmb.id !== ambiente)) return false;

    if (activePill === 'favoritos') return isFavorite(acc._id);
    if (activePill && activePill !== 'favoritos') {
      if (activePill === 'producao' || activePill === 'homologacao') {
        return detectedAmb && detectedAmb.id === activePill;
      }
      return detectedType === activePill;
    }
    return true;
  }

  function getFiltered() {
    return sortAccesses(accessesCache.filter(matchesFilters));
  }

  function renderPills() {
    var container = document.getElementById('acc-category-pills');
    if (!container) return;

    container.innerHTML = PILLS.map(function(pill) {
      var active = activePill === pill.id ? ' active' : '';
      var dot = pill.dot
        ? '<span class="acc-pill-dot" style="background:' + pill.dot + '"></span>'
        : renderTypeIcon(pill.icon, 14, pillIconColor(pill, !!active), pill.brand);
      return '<button type="button" class="acc-pill' + active + '" data-pill="' + pill.id + '">' +
        dot + ' ' + pill.label +
      '</button>';
    }).join('');
  }

  function renderBadge(acc) {
    var amb = detectAmbiente(acc);
    if (amb) {
      return '<span class="acc-card-badge" style="background:' + amb.tagBg + ';color:' + amb.tagColor + '">' +
        amb.label + '</span>';
    }
    var tipo = detectType(acc);
    return '<span class="acc-card-badge" style="background:' + tipo.tagBg + ';color:' + tipo.tagColor + '">' +
      tipo.label + '</span>';
  }

  function renderAccessCard(acc) {
    var tipo = detectType(acc);
    var fav = isFavorite(acc._id);
    var field = primaryField(acc);

    return '<article class="acc-card" data-id="' + acc._id + '">' +
      '<div class="acc-card-top">' +
        '<div class="acc-card-icon" style="background:' + tipo.tagBg + ';color:' + tipo.color + '">' +
          renderTypeIcon(tipo.icon, 18, tipo.brand ? tipo.color : null, tipo.brand) +
        '</div>' +
        '<div class="acc-card-heading">' +
          '<h3 class="acc-card-title">' + u().escapeHtml(acc.titulo) + '</h3>' +
          renderBadge(acc) +
        '</div>' +
        '<button type="button" class="acc-fav-btn' + (fav ? ' active' : '') + '" data-fav="' + acc._id + '" title="Favorito">' +
          u().icon(fav ? 'starFilled' : 'star', 16) +
        '</button>' +
      '</div>' +
      '<div class="acc-card-field">' +
        '<span class="acc-field-label">' + field.label + '</span>' +
        '<div class="acc-field-row">' +
          '<span class="acc-field-value">' + u().escapeHtml(maskValue(field.value)) + '</span>' +
          '<button type="button" class="icon-btn acc-field-copy" title="Copiar" data-copy-field="' + acc._id + '">' + u().ICONS.copy + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="acc-card-meta">Atualizado: ' + formatDate(acc.updatedAt || acc.createdAt) + '</div>' +
      '<div class="acc-card-actions">' +
        '<button type="button" class="btn btn-secondary btn-xs acc-act-copy" data-copy="' + acc._id + '">' +
          u().icon('copy', 12) + ' Copiar' +
        '</button>' +
        '<button type="button" class="btn btn-secondary btn-xs acc-act-view" data-view="' + acc._id + '">' +
          u().icon('eye', 12) + ' Ver' +
        '</button>' +
        '<div class="acc-more-menu">' +
          '<button type="button" class="icon-btn acc-more-btn" data-more="' + acc._id + '" title="Mais opções">' +
            u().icon('moreVertical', 16) +
          '</button>' +
          '<div class="acc-more-dropdown hidden" data-dropdown="' + acc._id + '">' +
            '<button type="button" data-edit="' + acc._id + '">Editar</button>' +
            '<button type="button" class="acc-more-delete" data-delete="' + acc._id + '">Excluir</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderPagination(total) {
    var totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;

    var start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    var end = Math.min(currentPage * pageSize, total);

    document.getElementById('acc-pagination-info').textContent =
      'Mostrando ' + start + ' a ' + end + ' de ' + total + ' acessos';

    document.getElementById('acc-page-prev').disabled = currentPage <= 1;
    document.getElementById('acc-page-next').disabled = currentPage >= totalPages;

    var numbers = document.getElementById('acc-page-numbers');
    var html = '';
    for (var p = 1; p <= totalPages; p++) {
      if (totalPages > 7 && p > 3 && p < totalPages - 2 && Math.abs(p - currentPage) > 1) {
        if (p === 4 || p === totalPages - 3) html += '<span class="acc-page-ellipsis">…</span>';
        continue;
      }
      html += '<button type="button" class="acc-page-num' + (p === currentPage ? ' active' : '') + '" data-page="' + p + '">' + p + '</button>';
    }
    numbers.innerHTML = html;
  }

  function renderAccesses() {
    var container = document.getElementById('accesses-list');
    var empty = document.getElementById('accesses-empty');
    var filtered = getFiltered();
    var total = filtered.length;

    if (!total) {
      container.innerHTML = '';
      empty.classList.remove('hidden');
      renderPagination(0);
      return;
    }

    empty.classList.add('hidden');
    var start = (currentPage - 1) * pageSize;
    var pageItems = filtered.slice(start, start + pageSize);
    container.innerHTML = pageItems.map(renderAccessCard).join('');
    renderPagination(total);
    u().applyIcons();
  }

  function closeAllDropdowns() {
    document.querySelectorAll('.acc-more-dropdown').forEach(function(el) {
      el.classList.add('hidden');
    });
  }

  function bindGridEvents() {
    var grid = document.getElementById('accesses-list');
    if (!grid || grid._accBound) return;
    grid._accBound = true;

    grid.addEventListener('click', function(e) {
      var favBtn = e.target.closest('[data-fav]');
      if (favBtn) {
        e.stopPropagation();
        toggleFavorite(favBtn.getAttribute('data-fav'));
        renderAccesses();
        return;
      }

      var moreBtn = e.target.closest('[data-more]');
      if (moreBtn) {
        e.stopPropagation();
        var id = moreBtn.getAttribute('data-more');
        var dropdown = document.querySelector('[data-dropdown="' + id + '"]');
        var wasOpen = dropdown && !dropdown.classList.contains('hidden');
        closeAllDropdowns();
        if (dropdown && !wasOpen) dropdown.classList.remove('hidden');
        return;
      }

      var copyBtn = e.target.closest('[data-copy]');
      if (copyBtn) {
        e.stopPropagation();
        var acc = accessesCache.find(function(a) { return a._id === copyBtn.getAttribute('data-copy'); });
        if (acc) u().copyToClipboard(copyValue(acc));
        closeAllDropdowns();
        return;
      }

      var copyFieldBtn = e.target.closest('[data-copy-field]');
      if (copyFieldBtn) {
        e.stopPropagation();
        var accF = accessesCache.find(function(a) { return a._id === copyFieldBtn.getAttribute('data-copy-field'); });
        if (accF) u().copyToClipboard(primaryField(accF).copy);
        return;
      }

      var viewBtn = e.target.closest('[data-view]');
      if (viewBtn) {
        e.stopPropagation();
        var accV = accessesCache.find(function(a) { return a._id === viewBtn.getAttribute('data-view'); });
        if (accV && window.openAccessDetail) window.openAccessDetail(accV);
        closeAllDropdowns();
        return;
      }

      var editBtn = e.target.closest('[data-edit]');
      if (editBtn) {
        e.stopPropagation();
        var accE = accessesCache.find(function(a) { return a._id === editBtn.getAttribute('data-edit'); });
        if (accE && window.openEditAccess) window.openEditAccess(accE);
        closeAllDropdowns();
        return;
      }

      var deleteBtn = e.target.closest('[data-delete]');
      if (deleteBtn) {
        e.stopPropagation();
        if (!confirm('Excluir este acesso?')) return;
        u().request('/accesses/' + deleteBtn.getAttribute('data-delete'), { method: 'DELETE' })
          .then(function() {
            u().showToast('Acesso excluído');
            refresh();
          })
          .catch(function(err) { u().showToast(err.message, true); });
        closeAllDropdowns();
      }
    });

    document.addEventListener('click', closeAllDropdowns);
  }

  function loadAccesses() {
    var busca = document.getElementById('filter-acessos').value;
    var query = busca ? '?busca=' + encodeURIComponent(busca) : '';

    return u().request('/accesses' + query).then(function(data) {
      accessesCache = data;
      renderAccesses();
    });
  }

  function initFilters() {
    document.getElementById('filter-acessos').addEventListener('input', function() {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function() {
        currentPage = 1;
        loadAccesses();
      }, 300);
    });

    ['filter-acesso-tipo', 'filter-acesso-ambiente', 'filter-acesso-ordenar'].forEach(function(id) {
      document.getElementById(id).addEventListener('change', function() {
        currentPage = 1;
        if (id === 'filter-acesso-tipo') {
          activePill = document.getElementById('filter-acesso-tipo').value || activePill;
          renderPills();
        }
        if (id === 'filter-acesso-ambiente') {
          var amb = document.getElementById('filter-acesso-ambiente').value;
          if (amb) activePill = amb;
          renderPills();
        }
        renderAccesses();
      });
    });

    document.getElementById('acc-page-size').addEventListener('change', function() {
      pageSize = parseInt(this.value, 10) || 8;
      currentPage = 1;
      renderAccesses();
    });

    document.getElementById('acc-page-prev').addEventListener('click', function() {
      if (currentPage > 1) {
        currentPage--;
        renderAccesses();
      }
    });

    document.getElementById('acc-page-next').addEventListener('click', function() {
      var totalPages = Math.ceil(getFiltered().length / pageSize);
      if (currentPage < totalPages) {
        currentPage++;
        renderAccesses();
      }
    });

    document.getElementById('acc-page-numbers').addEventListener('click', function(e) {
      var btn = e.target.closest('[data-page]');
      if (!btn) return;
      currentPage = parseInt(btn.getAttribute('data-page'), 10);
      renderAccesses();
    });

    document.getElementById('acc-category-pills').addEventListener('click', function(e) {
      var pill = e.target.closest('.acc-pill');
      if (!pill) return;
      activePill = pill.getAttribute('data-pill') || '';
      if (activePill === 'aws' || activePill === 'github' || activePill === 'vpn' || activePill === 'painel' || activePill === 'esaas') {
        document.getElementById('filter-acesso-tipo').value = activePill;
        document.getElementById('filter-acesso-ambiente').value = '';
      } else if (activePill === 'producao' || activePill === 'homologacao') {
        document.getElementById('filter-acesso-ambiente').value = activePill;
        document.getElementById('filter-acesso-tipo').value = '';
      } else {
        document.getElementById('filter-acesso-tipo').value = '';
        document.getElementById('filter-acesso-ambiente').value = '';
      }
      currentPage = 1;
      renderPills();
      renderAccesses();
    });
  }

  function init() {
    renderPills();
    bindGridEvents();
    initFilters();
    u().applyIcons();
  }

  function refresh() {
    return loadAccesses();
  }

  window.AccessesApp = { init: init, refresh: refresh, load: loadAccesses };
})();
