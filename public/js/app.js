(function() {
  'use strict';

  var API = '/api';
  var categories = [];
  var debounceTimer = null;
  var currentAccessDetail = null;

  var ICON_PATHS = {
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m10.5 12.5 8-8"/><path d="M18 6l2 2"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7H11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
    restore: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    package: '<path d="M16.5 9.4 7.55 4.24"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    play: '<polygon points="5 3 19 12 5 21 5 3"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
    logo: '<polyline points="4 17 10 11 14 15 20 9"/><rect x="3" y="3" width="18" height="18" rx="3"/>',
    dashboard: '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',
    tasks: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    github: '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.09.28-2.35 0-3.5 0 0-1 0-3 1.5a10.3 10.3 0 0 0-5 0C7 5 6 5 6 5c-.3 1.15-.3 2.41 0 3.5A5.4 5.4 0 0 0 4 12c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.5 20 9 22"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    externalLink: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>',
    flowchart: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="9" y="15" width="6" height="6" rx="1"/><path d="M6 6v3h3"/><path d="M18 6v3h-3"/><path d="M12 12v3"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    starFilled: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    chevronLeft: '<polyline points="15 18 9 12 15 6"/>',
    chevronRight: '<polyline points="9 18 15 12 9 6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
    moreVertical: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>'
  };

  function icon(name, size) {
    size = size || 20;
    var inner = ICON_PATHS[name];
    if (!inner) return '';
    return '<svg class="mc-icon" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }

  var ICONS = {
    copy: icon('copy', 15),
    edit: icon('edit', 15),
    trash: icon('trash', 15),
    key: icon('key', 28),
    restore: icon('restore', 15),
    save: icon('save', 20),
    folder: icon('folder', 15),
    calendar: icon('calendar', 14),
    package: icon('package', 22),
    route: icon('route', 28),
    play: icon('play', 28),
    bell: icon('bell', 22),
    eye: icon('eye', 15),
    upload: icon('upload', 15),
    eye: icon('eye', 18)
  };

  function applyIcons() {
    document.querySelectorAll('[data-icon]').forEach(function(el) {
      var name = el.getAttribute('data-icon');
      var size = parseInt(el.getAttribute('data-icon-size'), 10) || 20;
      el.innerHTML = icon(name, size);
    });
  }

  function iconBtn(cls, icon, title, attrs) {
    return '<button type="button" class="icon-btn ' + cls + '" title="' + title + '" ' + (attrs || '') + '>' + icon + '</button>';
  }

  // --- API helpers ---
  function request(url, options) {
    options = options || {};
    return fetch(API + url, {
      headers: { 'Content-Type': 'application/json' },
      method: options.method || 'GET',
      body: options.body ? JSON.stringify(options.body) : undefined
    }).then(function(res) {
      return res.text().then(function(text) {
        var data = null;
        if (text) {
          try {
            data = JSON.parse(text);
          } catch (e) {
            if (res.status === 404) {
              throw new Error('Rota da API não encontrada. Reinicie o servidor (npm start).');
            }
            throw new Error('Resposta inválida do servidor. Reinicie o servidor e tente novamente.');
          }
        }
        if (!res.ok) throw new Error((data && data.error) || 'Erro na requisição');
        return data;
      });
    });
  }

  // --- Toast ---
  function showToast(msg, isError, durationMs) {
    var toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove('hidden', 'error');
    if (isError) toast.classList.add('error');
    var ms = typeof durationMs === 'number' ? durationMs : 3000;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function() { toast.classList.add('hidden'); }, ms);
  }

  // --- Auth ---
  function checkAuth() {
    if (!localStorage.getItem('mc_session')) {
      window.location.href = '/login.html';
      return false;
    }
    return true;
  }

  function logout() {
    localStorage.removeItem('mc_session');
    window.location.href = '/login.html';
  }

  function initLogout() {
    var btn = document.getElementById('btn-logout');
    if (btn) {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        logout();
      });
    }
  }

  function initQuickLinks() {
    var trigger = document.getElementById('fab-trigger');
    var menu = document.getElementById('fab-menu');
    var wrapper = document.getElementById('fab-quick');
    if (!trigger || !menu || !wrapper) return;

    trigger.addEventListener('click', function(e) {
      e.stopPropagation();
      var closed = menu.classList.toggle('hidden');
      trigger.classList.toggle('open', !closed);
      trigger.setAttribute('aria-expanded', closed ? 'false' : 'true');
    });

    document.addEventListener('click', function(e) {
      if (!wrapper.contains(e.target)) {
        menu.classList.add('hidden');
        trigger.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
      }
    });

    menu.querySelectorAll('.fab-menu-item').forEach(function(link) {
      link.addEventListener('click', function() {
        menu.classList.add('hidden');
        trigger.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // --- Navigation ---
  function initNavigation() {
    var buttons = document.querySelectorAll('.nav-btn[data-page]');
    buttons.forEach(function(btn) {
      btn.addEventListener('click', function() {
        var page = btn.getAttribute('data-page');
        if (!page) return;

        buttons.forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        document.querySelectorAll('.page').forEach(function(p) { p.classList.remove('active'); });
        var pageEl = document.getElementById('page-' + page);
        if (pageEl) pageEl.classList.add('active');

        if (page === 'listagem' && window.CommandsApp) window.CommandsApp.refresh();
        if (page === 'dashboard' && window.DashboardApp) window.DashboardApp.refresh();
        if (page === 'acessos' && window.AccessesApp) window.AccessesApp.refresh();
        if (page === 'agendamentos' && window.CalendarApp) window.CalendarApp.refresh();
        if (page === 'passoapasso' && window.PassoAPassoApp) window.PassoAPassoApp.refresh();
        if (page === 'tarefas' && window.TarefasApp) window.TarefasApp.refresh(false, true);
        if (page === 'customizacoes' && window.CustomizacoesApp) window.CustomizacoesApp.refresh();
        if (page === 'diagramas' && window.DiagramasApp) window.DiagramasApp.refresh();
        if (page === 'contas' && window.ContasApp) window.ContasApp.refresh();
        if (page === 'publicacoes' && window.PublicacoesApp) window.PublicacoesApp.refresh();
        if (page === 'configuracoes' && window.SettingsApp) window.SettingsApp.refresh();
      });
    });
  }

  // --- Modals ---
  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  function initModals() {
    document.querySelectorAll('.modal-close').forEach(function(el) {
      el.addEventListener('click', function() {
        el.closest('.modal').classList.add('hidden');
      });
    });
  }

  // --- Categories ---
  function loadCategories() {
    return request('/categories').then(function(data) {
      categories = data;
      populateCategorySelects();
      return data;
    });
  }

  function populateCategorySelects() {
    var selects = [
      document.getElementById('filter-categoria'),
      document.getElementById('comando-categoria')
    ];

    selects.forEach(function(select) {
      var current = select.value;
      var isFilter = select.id === 'filter-categoria';
      select.innerHTML = isFilter
        ? '<option value="">Todas as categorias</option>'
        : '<option value="">Selecione uma categoria</option>';

      categories.forEach(function(cat) {
        var opt = document.createElement('option');
        opt.value = cat._id;
        opt.textContent = cat.nome;
        select.appendChild(opt);
      });

      if (current) select.value = current;
    });
  }

  function loadCategoriesList() {
    loadCategories().then(function(data) {
      var container = document.getElementById('categories-list');
      if (!container) return;

      if (!data.length) {
        container.innerHTML = '<p class="empty-msg">Nenhuma categoria cadastrada.</p>';
        return;
      }
      container.innerHTML = data.map(function(cat) {
        return '<div class="tag">' +
          escapeHtml(cat.nome) +
          '<button class="tag-delete" data-id="' + cat._id + '" title="Excluir">' + ICONS.trash + '</button>' +
          '</div>';
      }).join('');

      container.querySelectorAll('.tag-delete').forEach(function(btn) {
        btn.addEventListener('click', function() {
          if (!confirm('Excluir esta categoria?')) return;
          request('/categories/' + btn.getAttribute('data-id'), { method: 'DELETE' })
            .then(function() {
              showToast('Categoria excluída');
              loadCategoriesList();
              if (window.CommandsApp) window.CommandsApp.refresh();
            })
            .catch(function(err) { showToast(err.message, true); });
        });
      });
    });
  }

  function openCategoryModal() {
    document.getElementById('categoria-nome').value = '';
    loadCategoriesList();
    openModal('modal-categoria');
  }

  // --- Commands (listagem em commands.js) ---
  function openEditCommand(cmd) {
    loadCategories().then(function() {
      document.getElementById('modal-comando-title').textContent = 'Editar Comando';
      document.getElementById('comando-id').value = cmd._id;
      document.getElementById('comando-titulo').value = cmd.titulo;
      document.getElementById('comando-texto').value = cmd.comando;
      document.getElementById('comando-categoria').value = cmd.categoria ? (cmd.categoria._id || cmd.categoria) : '';
      document.getElementById('comando-sistema').value = cmd.sistema || '';
      openModal('modal-comando');
    });
  }

  // --- Accesses (listagem em accesses.js) ---
  function openAccessDetail(acc) {
    currentAccessDetail = acc;
    document.getElementById('detalhe-acesso-titulo').textContent = acc.titulo;

    var fields = '';
    if (acc.usuario) {
      fields += '<div class="detail-field"><span class="detail-label">Usuário</span><span class="detail-value">' + linkifyText(acc.usuario) + '</span></div>';
    }
    if (acc.senha) {
      fields += '<div class="detail-field"><span class="detail-label">Senha</span>' +
        '<span class="detail-value detail-senha" id="detalhe-senha-val">••••••••</span>' +
        '<button type="button" class="btn btn-secondary btn-xs" id="detalhe-toggle-senha">Mostrar</button>' +
        '<button type="button" class="icon-btn icon-copy" id="detalhe-copy-senha" title="Copiar senha" style="display:none">' + ICONS.copy + '</button>' +
        '</div>';
    }
    if (acc.url) {
      fields += '<div class="detail-field"><span class="detail-label">URL</span><span class="detail-value">' + renderLinkIcon(acc.url) + '</span></div>';
    }
    if (acc.observacoes) {
      fields += '<div class="detail-field"><span class="detail-label">Observações</span><span class="detail-value">' + linkifyText(acc.observacoes, true) + '</span></div>';
    }
    if (!fields) {
      fields = '<p class="empty-msg" style="padding:16px">Nenhum detalhe cadastrado.</p>';
    }

    document.getElementById('detalhe-acesso-body').innerHTML = fields;
    bindLinks(document.getElementById('detalhe-acesso-body'));

    var toggleBtn = document.getElementById('detalhe-toggle-senha');
    var copySenhaBtn = document.getElementById('detalhe-copy-senha');
    if (toggleBtn && acc.senha) {
      var visible = false;
      toggleBtn.addEventListener('click', function() {
        visible = !visible;
        document.getElementById('detalhe-senha-val').textContent = visible ? acc.senha : '••••••••';
        toggleBtn.textContent = visible ? 'Ocultar' : 'Mostrar';
        if (copySenhaBtn) copySenhaBtn.style.display = visible ? 'inline-flex' : 'none';
      });
      if (copySenhaBtn) {
        copySenhaBtn.addEventListener('click', function() {
          copyToClipboard(acc.senha);
        });
      }
    }

    openModal('modal-acesso-detalhe');
  }

  function openEditAccess(acc) {
    document.getElementById('modal-acesso-title').textContent = 'Editar Acesso';
    document.getElementById('acesso-id').value = acc._id;
    document.getElementById('acesso-titulo').value = acc.titulo;
    document.getElementById('acesso-usuario').value = acc.usuario || '';
    document.getElementById('acesso-senha').value = acc.senha || '';
    document.getElementById('acesso-url').value = acc.url || '';
    document.getElementById('acesso-obs').value = acc.observacoes || '';
    openModal('modal-acesso');
  }

  // --- Forms ---
  function initForms() {
    document.getElementById('form-categoria').addEventListener('submit', function(e) {
      e.preventDefault();
      var nome = document.getElementById('categoria-nome').value;
      request('/categories', { method: 'POST', body: { nome: nome } })
        .then(function() {
          showToast('Categoria cadastrada!');
          document.getElementById('categoria-nome').value = '';
          closeModal('modal-categoria');
          loadCategories();
          loadCategoriesList();
          if (window.CommandsApp) window.CommandsApp.refresh();
        })
        .catch(function(err) { showToast(err.message, true); });
    });

    document.getElementById('form-comando').addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('comando-id').value;
      var body = {
        titulo: document.getElementById('comando-titulo').value,
        comando: document.getElementById('comando-texto').value,
        categoria: document.getElementById('comando-categoria').value,
        sistema: document.getElementById('comando-sistema').value
      };

      var promise = id
        ? request('/commands/' + id, { method: 'PUT', body: body })
        : request('/commands', { method: 'POST', body: body });

      promise.then(function() {
        showToast('Comando salvo!');
        document.getElementById('form-comando').reset();
        document.getElementById('comando-id').value = '';
        closeModal('modal-comando');
        if (window.CommandsApp) window.CommandsApp.refresh();
      }).catch(function(err) { showToast(err.message, true); });
    });

    document.getElementById('form-acesso').addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('acesso-id').value;
      var body = {
        titulo: document.getElementById('acesso-titulo').value,
        usuario: document.getElementById('acesso-usuario').value,
        senha: document.getElementById('acesso-senha').value,
        url: document.getElementById('acesso-url').value,
        observacoes: document.getElementById('acesso-obs').value
      };

      var promise = id
        ? request('/accesses/' + id, { method: 'PUT', body: body })
        : request('/accesses', { method: 'POST', body: body });

      promise.then(function() {
        showToast('Acesso salvo!');
        document.getElementById('form-acesso').reset();
        document.getElementById('acesso-id').value = '';
        document.getElementById('modal-acesso-title').textContent = 'Cadastrar Acesso';
        closeModal('modal-acesso');
        if (window.AccessesApp) window.AccessesApp.refresh();
      }).catch(function(err) { showToast(err.message, true); });
    });
  }

  // --- Buttons ---
  function initButtons() {
    var btnNovaCategoria = document.getElementById('btn-nova-categoria');
    if (btnNovaCategoria) {
      btnNovaCategoria.addEventListener('click', openCategoryModal);
    }

    document.getElementById('btn-cadastrar-acesso').addEventListener('click', function() {
      document.getElementById('form-acesso').reset();
      document.getElementById('acesso-id').value = '';
      document.getElementById('modal-acesso-title').textContent = 'Cadastrar Acesso';
      openModal('modal-acesso');
    });

    document.getElementById('toggle-senha').addEventListener('click', function() {
      var input = document.getElementById('acesso-senha');
      var iconEl = this.querySelector('[data-icon]');
      input.type = input.type === 'password' ? 'text' : 'password';
      if (iconEl) {
        iconEl.setAttribute('data-icon', input.type === 'password' ? 'eye' : 'eyeOff');
        iconEl.innerHTML = icon(iconEl.getAttribute('data-icon'), 18);
      }
    });

    document.getElementById('detalhe-acesso-editar').innerHTML = ICONS.edit;
    document.getElementById('detalhe-acesso-editar').addEventListener('click', function() {
      if (currentAccessDetail) {
        closeModal('modal-acesso-detalhe');
        openEditAccess(currentAccessDetail);
      }
    });
  }

  // --- Filters ---
  function initFilters() {
  }

  // --- Utils ---
  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function looksLikeUrl(str) {
    if (!str) return false;
    str = str.trim();
    if (/^https?:\/\//i.test(str)) return true;
    if (/^www\./i.test(str)) return true;
    if (/^mailto:/i.test(str)) return true;
    if (isEmail(str)) return true;
    if (/\s/.test(str)) return false;
    return /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(?:\/\S*)?$/.test(str);
  }

  function resolveLinkFields(conteudo, label) {
    var a = (conteudo || '').trim();
    var b = (label || '').trim();
    var aIsUrl = looksLikeUrl(a);
    var bIsUrl = looksLikeUrl(b);

    if (aIsUrl && !bIsUrl) return { url: a, title: b || null };
    if (bIsUrl && !aIsUrl) return { url: b, title: a || null };
    if (aIsUrl && bIsUrl) return { url: a, title: b || null };
    return { url: a, title: b || null };
  }

  function urlToLabel(rawUrl) {
    var url = (rawUrl || '').replace(/[.,;:!?)]+$/, '');
    if (!url) return '';
    if (isEmail(url)) return url;
    var normalized = /^https?:\/\//i.test(url) ? url : 'https://' + url;
    try {
      var parsed = new URL(normalized);
      var host = parsed.hostname.replace(/^www\./, '');
      var path = parsed.pathname.replace(/\/$/, '');
      if (path && path !== '/') {
        var segments = path.split('/').filter(Boolean);
        var last = segments[segments.length - 1];
        if (last && last.length <= 28) {
          return host + ' › ' + last;
        }
      }
      return host;
    } catch (e) {
      return url.length > 42 ? url.slice(0, 39) + '…' : url;
    }
  }

  function renderLinkTag(href, label, fullUrl, inline) {
    var title = fullUrl || href;
    var text = label || urlToLabel(title);
    var anchor = '<a class="link-blink link-tag" href="' + escapeAttr(href) + '" target="_blank" rel="noopener noreferrer" title="' + escapeAttr(title) + '">' +
      icon('externalLink', 14) +
      '<span class="link-tag-label">' + escapeHtml(text) + '</span></a>';
    return inline ? anchor : '<span class="link-tag-row">' + anchor + '</span>';
  }

  function formatMultiline(str) {
    if (!str) return '';
    return escapeHtml(str).replace(/\r?\n/g, '<br>');
  }

  function formatRichText(str, options) {
    if (!str) return '';
    options = options || {};
    var iconOnly = options.iconOnly;
    var tokens = [];
    var escaped = escapeHtml(str);

    function protect(html) {
      var id = tokens.length;
      tokens.push(html);
      return '\x00T' + id + '\x00';
    }

    escaped = escaped.replace(/`([^`\r\n]+)`/g, function(_, code) {
      return protect('<code class="md-inline-code">' + code + '</code>');
    });

    escaped = escaped.replace(/\[([^\]\r\n]+)\]\(([^)\s]+)\)/g, function(_, label, url) {
      var clean = url.replace(/[.,;:!?)]+$/, '');
      var href = isEmail(clean) ? 'mailto:' + clean : normalizeUrl(clean);
      return protect(renderLinkTag(href, label.trim(), clean, true));
    });

    URL_REGEX.lastIndex = 0;
    escaped = escaped.replace(URL_REGEX, function(match) {
      var clean = match.replace(/[.,;:!?)]+$/, '');
      var suffix = match.slice(clean.length);
      var href = isEmail(clean) ? 'mailto:' + clean : (/^https?:\/\//i.test(clean) ? clean : 'https://' + clean);
      var link;

      if (iconOnly) {
        link = '<a class="link-blink link-blink-icon" href="' + escapeAttr(href) + '" target="_blank" rel="noopener noreferrer" title="' + escapeAttr(clean) + '">' + icon('externalLink', 22) + '</a>';
      } else {
        link = renderLinkTag(href, null, clean, false);
      }

      return protect(link) + suffix;
    });

    escaped = escaped.replace(/\*\*([^*\r\n]+)\*\*/g, '<strong>$1</strong>');
    escaped = escaped.replace(/__([^_\r\n]+)__/g, '<strong>$1</strong>');
    escaped = escaped.replace(/\*([^*\r\n]+)\*/g, '<em>$1</em>');
    escaped = escaped.replace(/~~([^~\r\n]+)~~/g, '<del>$1</del>');

    escaped = escaped.replace(/\x00T(\d+)\x00/g, function(_, id) {
      return tokens[parseInt(id, 10)];
    });

    return escaped.replace(/\r?\n/g, '<br>');
  }

  function escapeAttr(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  var URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(?:\/[^\s<>"']*)?|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;

  function normalizeUrl(url) {
    if (!url) return '';
    url = url.trim();
    if (!looksLikeUrl(url)) return '';
    if (/^mailto:/i.test(url)) return url;
    if (/^https?:\/\//i.test(url)) return url;
    if (isEmail(url)) return 'mailto:' + url;
    return 'https://' + url;
  }

  function isEmail(str) {
    return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(str);
  }

  function renderLink(url, label, inline) {
    var resolved = resolveLinkFields(url, label);
    if (!resolved.url) return '';
    var href = normalizeUrl(resolved.url);
    if (!href) return '';
    return renderLinkTag(href, resolved.title, resolved.url, inline !== false);
  }

  function renderLinkIcon(url) {
    if (!url || !url.trim()) return '';
    var href = normalizeUrl(url);
    var title = url.trim();
    return '<a class="link-blink link-blink-icon" href="' + escapeAttr(href) + '" target="_blank" rel="noopener noreferrer" title="' + escapeAttr(title) + '">' + icon('externalLink', 28) + '</a>';
  }

  function linkifyText(str, iconOnly) {
    return formatRichText(str, { iconOnly: iconOnly });
  }

  function bindLinks(container) {
    if (!container) return;
    container.querySelectorAll('a.link-blink').forEach(function(link) {
      link.addEventListener('click', function(e) {
        e.stopPropagation();
      });
    });
  }

  function renderSistemaTag(sistema) {
    if (!sistema) return '';
    var cls = sistema === 'VendaERP' ? 'tag-venda' : 'tag-esaas';
    return '<span class="command-tag-sistema ' + cls + '">' + escapeHtml(sistema) + '</span>';
  }

  function copyToClipboard(text) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function() {
        showToast('Copiado!');
      });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('Copiado!');
    }
  }

  // --- Init ---
  function init() {
    if (!checkAuth()) return;

    window.MCUtils = {
      request: request,
      showToast: showToast,
      openModal: openModal,
      closeModal: closeModal,
      ICONS: ICONS,
      icon: icon,
      escapeHtml: escapeHtml,
      escapeAttr: escapeAttr,
      formatMultiline: formatMultiline,
      formatRichText: formatRichText,
      linkifyText: linkifyText,
      renderLink: renderLink,
      renderLinkTag: renderLinkTag,
      renderLinkIcon: renderLinkIcon,
      resolveLinkFields: resolveLinkFields,
      urlToLabel: urlToLabel,
      bindLinks: bindLinks,
      iconBtn: iconBtn,
      applyIcons: applyIcons,
      brandIcon: function(name, size, color) {
        return window.BrandIcons ? window.BrandIcons.icon(name, size, color) : '';
      },
      isBrandIcon: function(name) {
        return window.BrandIcons ? window.BrandIcons.isBrand(name) : false;
      },
      copyToClipboard: copyToClipboard,
      reloadAfterRestore: function() {
        loadCategories().then(function() {
          if (window.CommandsApp) window.CommandsApp.refresh();
          if (window.AccessesApp) window.AccessesApp.refresh();
          if (window.CalendarApp) window.CalendarApp.refresh();
          if (window.PassoAPassoApp) window.PassoAPassoApp.refresh();
          if (window.TarefasApp) window.TarefasApp.refresh();
          if (window.DiagramasApp) window.DiagramasApp.refresh();
          if (window.DashboardApp) window.DashboardApp.refresh();
          if (window.PublicacoesApp) window.PublicacoesApp.refresh();
        });
      }
    };

    window.openEditCommand = openEditCommand;
    window.openNewCommand = function() {
      loadCategories().then(function() {
        if (!categories.length) {
          showToast('Cadastre uma categoria primeiro', true);
          openCategoryModal();
          return;
        }
        document.getElementById('form-comando').reset();
        document.getElementById('comando-id').value = '';
        document.getElementById('modal-comando-title').textContent = 'Cadastrar Comando';
        openModal('modal-comando');
      });
    };
    window.openCategoryModal = openCategoryModal;
    window.openAccessDetail = openAccessDetail;
    window.openEditAccess = openEditAccess;

    applyIcons();

    initNavigation();
    initModals();
    initForms();
    initButtons();
    initFilters();
    initLogout();
    initQuickLinks();

    if (window.CalendarApp) {
      window.CalendarApp.init();
    }

    if (window.SettingsApp) {
      window.SettingsApp.init();
    }

    if (window.ThemeApp) {
      window.ThemeApp.init();
    }

    if (window.ReminderApp) {
      window.ReminderApp.init();
    }

    if (window.PassoAPassoApp) {
      window.PassoAPassoApp.init();
    }

    if (window.CommandsApp) {
      window.CommandsApp.init();
    }

    if (window.AccessesApp) {
      window.AccessesApp.init();
    }

    if (window.TarefasApp) {
      window.TarefasApp.init();
    }

    if (window.CustomizacoesApp) {
      window.CustomizacoesApp.init();
    }

    if (window.DiagramasApp) {
      window.DiagramasApp.init();
    }

    if (window.DashboardApp) {
      window.DashboardApp.init();
    }

    if (window.BaseDownloadApp) {
      window.BaseDownloadApp.init();
    }
    if (window.HomologacaoBaseApp) {
      window.HomologacaoBaseApp.init();
    }

    loadCategories().then(function() {
      if (window.CommandsApp) window.CommandsApp.refresh();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
