(function() {
  'use strict';

  var currentPassoView = null;
  var currentViewMode = 'lista';
  var currentGuideStep = 0;
  var stepCounter = 0;
  var dragStepEl = null;
  var guiaCategorias = [];
  var tutorialsCache = [];
  var passosCache = [];
  var progressCache = {};

  var TAG_COLORS = [
    { bg: 'rgba(59, 130, 246, 0.92)', color: '#fff' },
    { bg: 'rgba(16, 185, 129, 0.92)', color: '#fff' },
    { bg: 'rgba(245, 158, 11, 0.92)', color: '#1a1d27' },
    { bg: 'rgba(239, 68, 68, 0.92)', color: '#fff' },
    { bg: 'rgba(168, 85, 247, 0.92)', color: '#fff' },
    { bg: 'rgba(236, 72, 153, 0.92)', color: '#fff' },
    { bg: 'rgba(20, 184, 166, 0.92)', color: '#fff' },
    { bg: 'rgba(249, 115, 22, 0.92)', color: '#fff' }
  ];

  var STEP_TEMPLATES = {
    config: {
      titulo: 'Configuração',
      blocos: [
        { tipo: 'icone', conteudo: '⚙️', label: '' },
        { tipo: 'texto', conteudo: 'Acesse o menu de configurações e localize a opção necessária.', label: '' }
      ]
    },
    acao: {
      titulo: 'Executar ação',
      blocos: [
        { tipo: 'icone', conteudo: '▶️', label: '' },
        { tipo: 'texto', conteudo: 'Realize a ação conforme descrito abaixo.', label: '' }
      ]
    },
    validacao: {
      titulo: 'Validar resultado',
      blocos: [
        { tipo: 'icone', conteudo: '✅', label: '' },
        { tipo: 'texto', conteudo: 'Confirme se o comportamento está correto após a execução.', label: '' }
      ]
    },
    resultado: {
      titulo: 'Resultado esperado',
      blocos: [
        { tipo: 'icone', conteudo: '🎯', label: '' },
        { tipo: 'texto', conteudo: 'Descreva o resultado final esperado.', label: '' }
      ]
    }
  };

  function u() { return window.MCUtils; }

  function uploadUrl(path) {
    return '/uploads/' + path;
  }

  function guiaCatColorIndex(key) {
    var hash = 0;
    var str = String(key || '');
    for (var i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return Math.abs(hash) % TAG_COLORS.length;
  }

  function renderGuiaCatTag(categoria) {
    if (!categoria || !categoria.nome) return '';
    var idx = guiaCatColorIndex(categoria._id || categoria.nome);
    var colors = TAG_COLORS[idx];
    return '<span class="guia-cat-tag" style="background:' + colors.bg + ';color:' + colors.color + '">' +
      u().escapeHtml(categoria.nome) +
    '</span>';
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    var d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function normalizeSearch(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function matchesSearch(text, query) {
    if (!query) return true;
    return normalizeSearch(text).indexOf(normalizeSearch(query)) !== -1;
  }

  function progressKey(id) {
    return 'mc_pap_progress_' + id;
  }

  function loadProgress(id) {
    if (progressCache[id]) return progressCache[id];
    try {
      var raw = localStorage.getItem(progressKey(id));
      progressCache[id] = raw ? JSON.parse(raw) : [];
    } catch (e) {
      progressCache[id] = [];
    }
    return progressCache[id];
  }

  function saveProgress(id, completed) {
    progressCache[id] = completed.slice();
    try {
      localStorage.setItem(progressKey(id), JSON.stringify(completed));
    } catch (e) { /* ignore */ }
  }

  function isStepDone(id, index) {
    return loadProgress(id).indexOf(index) !== -1;
  }

  function toggleStepDone(id, index) {
    var done = loadProgress(id).slice();
    var pos = done.indexOf(index);
    if (pos === -1) done.push(index);
    else done.splice(pos, 1);
    done.sort(function(a, b) { return a - b; });
    saveProgress(id, done);
    return done;
  }

  function resetProgress(id) {
    saveProgress(id, []);
  }

  function updatePapStats() {
    var totalEtapas = passosCache.reduce(function(sum, p) {
      return sum + (p.passos || []).length;
    }, 0);

    setText('pap-stat-tutorials', tutorialsCache.length);
    setText('pap-stat-passos', passosCache.length);
    setText('pap-stat-categorias', guiaCategorias.length);
    setText('pap-stat-etapas', totalEtapas);
    setText('pap-badge-tutorial', tutorialsCache.length);
    setText('pap-badge-passos', passosCache.length);
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = String(value);
  }

  function updateHeaderButtons(tabName) {
    var btnTutorial = document.getElementById('btn-novo-tutorial');
    var btnPasso = document.getElementById('btn-novo-passo');
    if (tabName === 'tutorial') {
      btnTutorial.classList.remove('hidden');
      btnPasso.classList.add('hidden');
    } else {
      btnTutorial.classList.add('hidden');
      btnPasso.classList.remove('hidden');
    }
  }

  // --- Categorias Guia ---
  function loadGuiaCategorias() {
    return u().request('/guia-categorias').then(function(data) {
      guiaCategorias = data;
      populateGuiaCategorySelects();
      renderGuiaCategoriasList();
      updatePapStats();
      return data;
    });
  }

  function populateGuiaCategorySelects() {
    var selects = [
      { el: document.getElementById('filter-tutorial-categoria'), filter: true },
      { el: document.getElementById('filter-passos-categoria'), filter: true },
      { el: document.getElementById('tutorial-categoria'), filter: false },
      { el: document.getElementById('passo-categoria'), filter: false }
    ];

    selects.forEach(function(item) {
      var select = item.el;
      if (!select) return;
      var current = select.value;
      select.innerHTML = item.filter
        ? '<option value="">Todas as categorias</option>'
        : '<option value="">Sem categoria</option>';

      guiaCategorias.forEach(function(cat) {
        var opt = document.createElement('option');
        opt.value = cat._id;
        opt.textContent = cat.nome;
        select.appendChild(opt);
      });

      if (current) select.value = current;
    });
  }

  function renderGuiaCategoriasList() {
    var container = document.getElementById('guia-categorias-list');
    if (!container) return;

    if (!guiaCategorias.length) {
      container.innerHTML = '<p class="empty-msg">Nenhuma categoria cadastrada.</p>';
      return;
    }

    container.innerHTML = guiaCategorias.map(function(cat) {
      return '<div class="tag">' +
        u().escapeHtml(cat.nome) +
        '<button type="button" class="tag-delete" data-id="' + cat._id + '" title="Excluir">' + u().ICONS.trash + '</button>' +
      '</div>';
    }).join('');

    container.querySelectorAll('.tag-delete').forEach(function(btn) {
      btn.addEventListener('click', function() {
        if (!confirm('Excluir esta categoria?')) return;
        u().request('/guia-categorias/' + btn.getAttribute('data-id'), { method: 'DELETE' })
          .then(function() {
            u().showToast('Categoria excluída');
            loadGuiaCategorias().then(function() {
              loadTutorials();
              loadPassos();
            });
          })
          .catch(function(err) { u().showToast(err.message, true); });
      });
    });
  }

  function openGuiaCategoriaModal() {
    document.getElementById('guia-categoria-nome').value = '';
    loadGuiaCategorias();
    u().openModal('modal-guia-categoria');
  }

  function initGuiaCategoriaForm() {
    ['btn-guia-categoria-tutorial', 'btn-guia-categoria-passos', 'btn-tutorial-nova-cat', 'btn-passo-nova-cat'].forEach(function(id) {
      var btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', openGuiaCategoriaModal);
    });

    document.getElementById('form-guia-categoria').addEventListener('submit', function(e) {
      e.preventDefault();
      var nome = document.getElementById('guia-categoria-nome').value.trim();
      if (!nome) return;

      u().request('/guia-categorias', { method: 'POST', body: { nome: nome } })
        .then(function(created) {
          u().showToast('Categoria criada!');
          document.getElementById('guia-categoria-nome').value = '';
          return loadGuiaCategorias().then(function() { return created; });
        })
        .then(function(created) {
          if (created && created._id) {
            var tutorialSel = document.getElementById('tutorial-categoria');
            var passoSel = document.getElementById('passo-categoria');
            if (tutorialSel && !document.getElementById('modal-tutorial').classList.contains('hidden')) {
              tutorialSel.value = created._id;
            }
            if (passoSel && !document.getElementById('modal-passo-form').classList.contains('hidden')) {
              passoSel.value = created._id;
            }
          }
        })
        .catch(function(err) { u().showToast(err.message, true); });
    });
  }

  // --- Tabs ---
  function initTabs() {
    document.querySelectorAll('.pap-tab').forEach(function(tab) {
      tab.addEventListener('click', function() {
        var name = tab.getAttribute('data-tab');
        document.querySelectorAll('.pap-tab').forEach(function(t) { t.classList.remove('active'); });
        document.querySelectorAll('.pap-tab-panel').forEach(function(p) { p.classList.remove('active'); });
        tab.classList.add('active');
        document.getElementById('tab-' + name).classList.add('active');
        updateHeaderButtons(name);
      });
    });
    updateHeaderButtons('tutorial');
  }

  // --- Tutorials ---
  function getFilteredTutorials() {
    var query = (document.getElementById('filter-tutorial-busca').value || '').trim();
    var categoria = document.getElementById('filter-tutorial-categoria').value;
    return tutorialsCache.filter(function(t) {
      if (categoria && String(t.categoria && (t.categoria._id || t.categoria)) !== categoria) return false;
      return matchesSearch(t.titulo, query);
    });
  }

  function renderTutorials(data) {
    var grid = document.getElementById('tutorials-grid');
    var empty = document.getElementById('tutorials-empty');

    if (!data.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      u().applyIcons();
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = data.map(function(t) {
      return '<div class="tutorial-card" data-id="' + t._id + '">' +
        '<div class="tutorial-preview" data-play="' + u().escapeAttr(t.arquivo) + '">' +
          renderGuiaCatTag(t.categoria) +
          '<video src="' + uploadUrl(t.arquivo) + '#t=0.5" muted preload="metadata" class="tutorial-video-thumb"></video>' +
          '<div class="tutorial-play-btn">' + u().ICONS.play + '</div>' +
        '</div>' +
        '<div class="tutorial-card-footer">' +
          '<div class="tutorial-card-info">' +
            '<span class="tutorial-card-title">' + u().escapeHtml(t.titulo) + '</span>' +
            '<span class="tutorial-card-date">' + formatDate(t.createdAt) + '</span>' +
          '</div>' +
          '<div class="tutorial-card-actions">' +
            u().iconBtn('icon-edit', u().ICONS.edit, 'Editar', 'data-edit-tutorial="' + t._id + '"') +
            u().iconBtn('icon-delete', u().ICONS.trash, 'Excluir', 'data-delete-tutorial="' + t._id + '"') +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    grid.querySelectorAll('.tutorial-preview').forEach(function(el) {
      el.addEventListener('click', function() {
        var card = el.closest('.tutorial-card');
        var title = card.querySelector('.tutorial-card-title').textContent;
        openVideoPlayer(title, el.getAttribute('data-play'));
      });
    });

    grid.querySelectorAll('[data-edit-tutorial]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var item = tutorialsCache.find(function(t) {
          return t._id === btn.getAttribute('data-edit-tutorial');
        });
        if (item) openTutorialForm(item);
      });
    });

    grid.querySelectorAll('[data-delete-tutorial]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (!confirm('Excluir este tutorial?')) return;
        u().request('/tutorials/' + btn.getAttribute('data-delete-tutorial'), { method: 'DELETE' })
          .then(function() {
            u().showToast('Tutorial excluído');
            loadTutorials();
          })
          .catch(function(err) { u().showToast(err.message, true); });
      });
    });
  }

  function loadTutorials() {
    var categoria = document.getElementById('filter-tutorial-categoria').value;
    var url = '/tutorials' + (categoria ? '?categoria=' + categoria : '');

    u().request(url).then(function(data) {
      tutorialsCache = data;
      updatePapStats();
      renderTutorials(getFilteredTutorials());
    });
  }

  function openVideoPlayer(title, arquivo) {
    var video = document.getElementById('video-player');
    document.getElementById('video-player-title').textContent = title;
    video.src = uploadUrl(arquivo);
    video.load();
    u().openModal('modal-video-player');
    video.play().catch(function() {});
  }

  function openTutorialForm(item) {
    var isEdit = !!item;
    document.getElementById('tutorial-form-title').textContent = isEdit ? 'Editar Tutorial' : 'Novo Tutorial';
    document.getElementById('tutorial-id').value = isEdit ? item._id : '';
    document.getElementById('tutorial-titulo').value = isEdit ? item.titulo : '';
    document.getElementById('tutorial-video').value = '';
    document.getElementById('tutorial-video-name').textContent = isEdit
      ? (item.nomeOriginal || 'Vídeo atual')
      : 'Nenhum arquivo selecionado';
    document.getElementById('tutorial-video-hint').classList.toggle('hidden', !isEdit);
    populateGuiaCategorySelects();
    document.getElementById('tutorial-categoria').value = isEdit && item.categoria
      ? (item.categoria._id || item.categoria)
      : '';
    u().openModal('modal-tutorial');
  }

  function initTutorialForm() {
    document.getElementById('btn-buscar-video').addEventListener('click', function() {
      document.getElementById('tutorial-video').click();
    });

    document.getElementById('tutorial-video').addEventListener('change', function() {
      var name = this.files[0] ? this.files[0].name : 'Nenhum arquivo selecionado';
      document.getElementById('tutorial-video-name').textContent = name;
    });

    document.getElementById('btn-novo-tutorial').addEventListener('click', function() {
      openTutorialForm(null);
    });

    var emptyBtn = document.getElementById('btn-empty-novo-tutorial');
    if (emptyBtn) emptyBtn.addEventListener('click', function() { openTutorialForm(null); });

    document.getElementById('filter-tutorial-categoria').addEventListener('change', loadTutorials);

    var searchEl = document.getElementById('filter-tutorial-busca');
    if (searchEl) {
      searchEl.addEventListener('input', function() {
        renderTutorials(getFilteredTutorials());
      });
    }

    document.getElementById('form-tutorial').addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('tutorial-id').value;
      var fileInput = document.getElementById('tutorial-video');
      if (!id && !fileInput.files[0]) {
        u().showToast('Selecione um vídeo', true);
        return;
      }

      var formData = new FormData();
      formData.append('titulo', document.getElementById('tutorial-titulo').value);
      var cat = document.getElementById('tutorial-categoria').value;
      if (id) {
        formData.append('categoria', cat);
      } else if (cat) {
        formData.append('categoria', cat);
      }
      if (fileInput.files[0]) formData.append('video', fileInput.files[0]);

      var url = id ? '/api/tutorials/' + id : '/api/tutorials';
      var method = id ? 'PUT' : 'POST';

      fetch(url, { method: method, body: formData })
        .then(function(res) { return res.json().then(function(d) { return { ok: res.ok, data: d }; }); })
        .then(function(r) {
          if (!r.ok) throw new Error(r.data.error || 'Erro ao salvar');
          u().showToast(id ? 'Tutorial atualizado!' : 'Tutorial salvo!');
          u().closeModal('modal-tutorial');
          loadTutorials();
        })
        .catch(function(err) { u().showToast(err.message, true); });
    });

    document.querySelectorAll('#modal-video-player .modal-close').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var video = document.getElementById('video-player');
        video.pause();
        video.src = '';
      });
    });
  }

  // --- Passo a Passo ---
  function getFilteredPassos() {
    var query = (document.getElementById('filter-passos-busca').value || '').trim();
    var categoria = document.getElementById('filter-passos-categoria').value;
    return passosCache.filter(function(p) {
      if (categoria && String(p.categoria && (p.categoria._id || p.categoria)) !== categoria) return false;
      if (matchesSearch(p.titulo, query)) return true;
      return (p.passos || []).some(function(s) { return matchesSearch(s.titulo, query); });
    });
  }

  function renderPassoCards(data) {
    var grid = document.getElementById('passos-grid');
    var empty = document.getElementById('passos-empty');

    if (!data.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      u().applyIcons();
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = data.map(function(p) {
      var passos = (p.passos || []).sort(function(a, b) { return a.ordem - b.ordem; });
      var count = passos.length;
      var done = loadProgress(p._id);
      var progressPct = count ? Math.round((done.length / count) * 100) : 0;
      var previewSteps = passos.slice(0, 3);

      return '<div class="passo-card" data-id="' + p._id + '">' +
        renderGuiaCatTag(p.categoria) +
        '<div class="passo-card-top">' +
          '<div class="passo-card-icon">' + u().ICONS.route + '</div>' +
          '<span class="passo-card-title">' + u().escapeHtml(p.titulo) + '</span>' +
        '</div>' +
        '<div class="passo-card-meta">' +
          '<span class="passo-card-count">' + count + ' passo' + (count !== 1 ? 's' : '') + '</span>' +
          (count ? '<span class="passo-card-progress">' + progressPct + '% concluído</span>' : '') +
        '</div>' +
        (count ? '<div class="passo-card-progress-bar"><div class="passo-card-progress-fill" style="width:' + progressPct + '%"></div></div>' : '') +
        '<ul class="passo-card-steps">' +
          previewSteps.map(function(s, i) {
            return '<li class="passo-card-step-item' + (isStepDone(p._id, i) ? ' done' : '') + '">' +
              '<span class="passo-card-step-num">' + (i + 1) + '</span>' +
              '<span class="passo-card-step-title">' + u().escapeHtml(s.titulo || 'Passo ' + (i + 1)) + '</span>' +
            '</li>';
          }).join('') +
          (count > 3 ? '<li class="passo-card-step-more">+' + (count - 3) + ' mais</li>' : '') +
        '</ul>' +
        '<div class="passo-card-footer">' +
          '<span class="passo-card-date">' + formatDate(p.updatedAt || p.createdAt) + '</span>' +
          '<div class="passo-card-actions">' +
            u().iconBtn('icon-copy', u().ICONS.copy, 'Duplicar', 'data-dup-passo="' + p._id + '"') +
            u().iconBtn('icon-edit', u().ICONS.edit, 'Editar', 'data-edit-passo="' + p._id + '"') +
            u().iconBtn('icon-delete', u().ICONS.trash, 'Excluir', 'data-delete-passo="' + p._id + '"') +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    grid.querySelectorAll('.passo-card').forEach(function(card) {
      card.addEventListener('click', function(e) {
        if (e.target.closest('.icon-btn')) return;
        var item = passosCache.find(function(p) { return p._id === card.getAttribute('data-id'); });
        if (item) openPassoView(item);
      });
    });

    grid.querySelectorAll('[data-edit-passo]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var item = passosCache.find(function(p) {
          return p._id === btn.getAttribute('data-edit-passo');
        });
        if (item) openPassoForm(item);
      });
    });

    grid.querySelectorAll('[data-dup-passo]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        var item = passosCache.find(function(p) {
          return p._id === btn.getAttribute('data-dup-passo');
        });
        if (item) duplicatePasso(item);
      });
    });

    grid.querySelectorAll('[data-delete-passo]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (!confirm('Excluir este passo a passo?')) return;
        u().request('/passos/' + btn.getAttribute('data-delete-passo'), { method: 'DELETE' })
          .then(function() {
            u().showToast('Excluído');
            loadPassos();
          })
          .catch(function(err) { u().showToast(err.message, true); });
      });
    });
  }

  function loadPassos() {
    var categoria = document.getElementById('filter-passos-categoria').value;
    var url = '/passos' + (categoria ? '?categoria=' + categoria : '');

    u().request(url).then(function(data) {
      passosCache = data;
      updatePapStats();
      renderPassoCards(getFilteredPassos());
    });
  }

  function duplicatePasso(item) {
    var body = {
      titulo: item.titulo + ' (cópia)',
      categoria: item.categoria ? (item.categoria._id || item.categoria) : null,
      passos: (item.passos || []).map(function(s, i) {
        return {
          ordem: i + 1,
          titulo: s.titulo,
          blocos: (s.blocos || []).map(function(b) {
            return { tipo: b.tipo, conteudo: b.conteudo, label: b.label || '' };
          })
        };
      })
    };

    u().request('/passos', { method: 'POST', body: body })
      .then(function() {
        u().showToast('Guia duplicado!');
        loadPassos();
      })
      .catch(function(err) { u().showToast(err.message, true); });
  }

  function renderBloco(bloco) {
    switch (bloco.tipo) {
      case 'codigo':
        return '<div class="timeline-code-wrap">' +
          '<button type="button" class="btn-copy-code" data-copy="' + u().escapeAttr(bloco.conteudo) + '" title="Copiar código">' + u().ICONS.copy + '</button>' +
          '<pre class="timeline-code"><code>' + u().escapeHtml(bloco.conteudo) + '</code></pre>' +
        '</div>';
      case 'link': {
        var link = u().resolveLinkFields(bloco.conteudo, bloco.label);
        return u().renderLink(link.url, link.title, false);
      }
      case 'imagem':
        return '<img class="timeline-img" src="' + uploadUrl(bloco.conteudo) + '" alt="">';
      case 'icone':
        return '<span class="timeline-icon">' + u().escapeHtml(bloco.conteudo) + '</span>';
      default:
        return '<p class="timeline-text">' + u().linkifyText(bloco.conteudo) + '</p>';
    }
  }

  function getSortedPassos(item) {
    return (item.passos || []).slice().sort(function(a, b) { return a.ordem - b.ordem; });
  }

  function updateViewProgressUI() {
    if (!currentPassoView) return;
    var passos = getSortedPassos(currentPassoView);
    var done = loadProgress(currentPassoView._id);
    var pct = passos.length ? Math.round((done.length / passos.length) * 100) : 0;

    var fill = document.getElementById('passo-view-progress-fill');
    var text = document.getElementById('passo-view-progress-text');
    var bar = fill && fill.parentElement;

    if (fill) fill.style.width = pct + '%';
    if (text) text.textContent = done.length + ' / ' + passos.length + ' concluídos';
    if (bar) {
      bar.setAttribute('aria-valuenow', String(pct));
      bar.setAttribute('aria-valuemax', '100');
    }
  }

  function renderPassoSidebar(passos) {
    var sidebar = document.getElementById('passo-view-sidebar');
    if (!sidebar || !currentPassoView) return;

    sidebar.innerHTML = passos.map(function(passo, index) {
      var done = isStepDone(currentPassoView._id, index);
      var active = currentViewMode === 'guia' && index === currentGuideStep;
      return '<button type="button" class="passo-nav-item' + (done ? ' done' : '') + (active ? ' active' : '') + '" data-step="' + index + '">' +
        '<span class="passo-nav-num">' + (done ? '✓' : (index + 1)) + '</span>' +
        '<span class="passo-nav-title">' + u().escapeHtml(passo.titulo) + '</span>' +
      '</button>';
    }).join('');

    sidebar.querySelectorAll('.passo-nav-item').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var idx = parseInt(btn.getAttribute('data-step'), 10);
        if (currentViewMode === 'guia') {
          currentGuideStep = idx;
          renderPassoTimeline();
        } else {
          var target = document.getElementById('timeline-item-' + idx);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  }

  function renderPassoTimeline() {
    if (!currentPassoView) return;
    var passos = getSortedPassos(currentPassoView);
    var timeline = document.getElementById('passo-timeline');
    var controls = document.getElementById('passo-view-controls');

    if (!passos.length) {
      timeline.innerHTML = '<p class="empty-msg">Sem passos cadastrados.</p>';
      if (controls) controls.classList.add('hidden');
      return;
    }

    timeline.classList.toggle('passo-timeline-guia', currentViewMode === 'guia');
    if (controls) controls.classList.toggle('hidden', currentViewMode !== 'guia');

    var itemsToRender = currentViewMode === 'guia' ? [passos[currentGuideStep]] : passos;
    var startIndex = currentViewMode === 'guia' ? currentGuideStep : 0;

    timeline.innerHTML = itemsToRender.map(function(passo, relIndex) {
      var index = currentViewMode === 'guia' ? currentGuideStep : relIndex;
      var blocos = (passo.blocos || []).map(renderBloco).join('');
      var isLast = index === passos.length - 1;
      var done = isStepDone(currentPassoView._id, index);

      return '<div class="timeline-item' + (isLast ? ' timeline-item-last' : '') + (done ? ' timeline-item-done' : '') + '" id="timeline-item-' + index + '" data-step="' + index + '" style="animation-delay:' + (relIndex * 0.08) + 's">' +
        '<div class="timeline-marker">' +
          '<span class="timeline-num' + (done ? ' done' : '') + '">' + (done ? '✓' : (index + 1)) + '</span>' +
          (currentViewMode === 'lista' && !isLast ? '<span class="timeline-line"></span>' : '') +
        '</div>' +
        '<div class="timeline-content">' +
          '<div class="timeline-step-header">' +
            '<h4 class="timeline-step-title">' + u().escapeHtml(passo.titulo) + '</h4>' +
            (currentViewMode === 'lista'
              ? '<button type="button" class="btn btn-secondary btn-xs timeline-toggle-done" data-step="' + index + '">' + (done ? 'Desfazer' : 'Concluir') + '</button>'
              : '') +
          '</div>' +
          '<div class="timeline-blocks">' + blocos + '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    if (currentViewMode === 'guia') {
      var indicator = document.getElementById('passo-view-step-indicator');
      if (indicator) indicator.textContent = (currentGuideStep + 1) + ' / ' + passos.length;

      var markBtn = document.getElementById('passo-view-mark-done');
      if (markBtn) {
        var isDone = isStepDone(currentPassoView._id, currentGuideStep);
        markBtn.textContent = isDone ? '✓ Passo concluído' : '✓ Concluir passo';
        markBtn.classList.toggle('btn-primary', !isDone);
        markBtn.classList.toggle('btn-secondary', isDone);
      }
    }

    timeline.querySelectorAll('.btn-copy-code').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        u().copyToClipboard(btn.getAttribute('data-copy'));
      });
    });

    timeline.querySelectorAll('.timeline-toggle-done').forEach(function(btn) {
      btn.addEventListener('click', function() {
        toggleStepDone(currentPassoView._id, parseInt(btn.getAttribute('data-step'), 10));
        renderPassoSidebar(passos);
        renderPassoTimeline();
        updateViewProgressUI();
        renderPassoCards(getFilteredPassos());
      });
    });

    u().bindLinks(timeline);
    renderPassoSidebar(passos);
    updateViewProgressUI();
  }

  function setViewMode(mode) {
    currentViewMode = mode;
    document.querySelectorAll('.passo-mode-btn').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === mode);
    });
    if (mode === 'guia' && currentPassoView) {
      var passos = getSortedPassos(currentPassoView);
      if (currentGuideStep >= passos.length) currentGuideStep = Math.max(0, passos.length - 1);
    }
    renderPassoTimeline();
  }

  function openPassoView(item) {
    currentPassoView = item;
    currentViewMode = 'lista';
    currentGuideStep = 0;

    document.getElementById('passo-view-title').textContent = item.titulo;

    var meta = document.getElementById('passo-view-meta');
    if (meta) {
      var passos = getSortedPassos(item);
      var parts = [];
      if (item.categoria && item.categoria.nome) parts.push(item.categoria.nome);
      parts.push(passos.length + ' passo' + (passos.length !== 1 ? 's' : ''));
      parts.push(formatDate(item.updatedAt || item.createdAt));
      meta.textContent = parts.join(' · ');
    }

    document.querySelectorAll('.passo-mode-btn').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === 'lista');
    });

    renderPassoTimeline();
    u().openModal('modal-passo-view');
  }

  function initPassoViewControls() {
    document.querySelectorAll('.passo-mode-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        setViewMode(btn.getAttribute('data-mode'));
      });
    });

    document.getElementById('passo-view-prev').addEventListener('click', function() {
      if (currentGuideStep > 0) {
        currentGuideStep--;
        renderPassoTimeline();
      }
    });

    document.getElementById('passo-view-next').addEventListener('click', function() {
      var passos = getSortedPassos(currentPassoView);
      if (currentGuideStep < passos.length - 1) {
        currentGuideStep++;
        renderPassoTimeline();
      }
    });

    document.getElementById('passo-view-mark-done').addEventListener('click', function() {
      if (!currentPassoView) return;
      toggleStepDone(currentPassoView._id, currentGuideStep);
      var passos = getSortedPassos(currentPassoView);
      if (currentGuideStep < passos.length - 1) currentGuideStep++;
      renderPassoTimeline();
      renderPassoCards(getFilteredPassos());
    });

    document.getElementById('passo-view-reset-progress').addEventListener('click', function() {
      if (!currentPassoView) return;
      if (!confirm('Zerar o progresso deste guia?')) return;
      resetProgress(currentPassoView._id);
      currentGuideStep = 0;
      renderPassoTimeline();
      renderPassoCards(getFilteredPassos());
      u().showToast('Progresso reiniciado');
    });

    document.addEventListener('keydown', function(e) {
      var modal = document.getElementById('modal-passo-view');
      if (!modal || modal.classList.contains('hidden') || currentViewMode !== 'guia') return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        document.getElementById('passo-view-next').click();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        document.getElementById('passo-view-prev').click();
      }
    });
  }

  // --- Passo Editor ---
  function updateStepCount() {
    var count = document.querySelectorAll('#passo-steps-list .step-editor').length;
    setText('passo-steps-count', count);
  }

  function createStepEditor(step, index) {
    stepCounter = Math.max(stepCounter, index + 1);
    var blocosHtml = (step.blocos || []).map(function(b, bi) {
      return createBlockRow(index, bi, b);
    }).join('');

    return '<div class="step-editor" data-step-index="' + index + '" draggable="true">' +
      '<div class="step-editor-header">' +
        '<span class="step-drag-handle" title="Arrastar para reordenar">⠿</span>' +
        '<span class="step-editor-num">' + (index + 1) + '</span>' +
        '<input type="text" class="input step-titulo" placeholder="Título do passo" value="' + u().escapeAttr(step.titulo || '') + '" required>' +
        '<div class="step-editor-actions">' +
          '<button type="button" class="icon-btn btn-step-up" title="Mover para cima">↑</button>' +
          '<button type="button" class="icon-btn btn-step-down" title="Mover para baixo">↓</button>' +
          '<button type="button" class="icon-btn btn-step-dup" title="Duplicar passo">' + u().ICONS.copy + '</button>' +
          '<button type="button" class="icon-btn icon-delete btn-remove-step" title="Remover passo">' + u().ICONS.trash + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="step-blocos" data-step="' + index + '">' + blocosHtml + '</div>' +
      '<div class="step-bloco-actions">' +
        '<button type="button" class="btn btn-secondary btn-xs btn-add-bloco" data-tipo="texto" data-step="' + index + '">+ Texto</button>' +
        '<button type="button" class="btn btn-secondary btn-xs btn-add-bloco" data-tipo="codigo" data-step="' + index + '">+ Código</button>' +
        '<button type="button" class="btn btn-secondary btn-xs btn-add-bloco" data-tipo="link" data-step="' + index + '">+ Link</button>' +
        '<button type="button" class="btn btn-secondary btn-xs btn-add-bloco" data-tipo="imagem" data-step="' + index + '">+ Imagem</button>' +
        '<button type="button" class="btn btn-secondary btn-xs btn-add-bloco" data-tipo="icone" data-step="' + index + '">+ Ícone</button>' +
      '</div>' +
    '</div>';
  }

  function createBlockRow(stepIndex, blockIndex, bloco) {
    bloco = bloco || { tipo: 'texto', conteudo: '', label: '' };
    var tipo = bloco.tipo;
    var content = '';

    if (tipo === 'texto') {
      content = '<textarea class="input textarea bloco-conteudo" rows="2" placeholder="Texto...">' + u().escapeHtml(bloco.conteudo) + '</textarea>';
    } else if (tipo === 'codigo') {
      content = '<textarea class="input textarea bloco-conteudo code-input" rows="3" placeholder="Código...">' + u().escapeHtml(bloco.conteudo) + '</textarea>';
    } else if (tipo === 'link') {
      content = '<input type="text" class="input bloco-label" placeholder="Título do link (ex: API V2)" value="' + u().escapeAttr(bloco.label || '') + '">' +
        '<input type="text" class="input bloco-conteudo" placeholder="URL (https://...)" value="' + u().escapeAttr(bloco.conteudo) + '">';
    } else if (tipo === 'imagem') {
      content = '<div class="bloco-imagem-wrap">' +
        (bloco.conteudo ? '<img src="' + uploadUrl(bloco.conteudo) + '" class="bloco-img-preview">' : '') +
        '<input type="file" class="bloco-imagem-file" accept="image/*" hidden>' +
        '<input type="hidden" class="bloco-conteudo" value="' + u().escapeAttr(bloco.conteudo || '') + '">' +
        '<button type="button" class="btn btn-secondary btn-xs btn-pick-imagem">' + u().ICONS.folder + ' Buscar imagem</button>' +
      '</div>';
    } else if (tipo === 'icone') {
      content = '<input type="text" class="input bloco-conteudo" placeholder="Emoji ou ícone (ex: ✅ 🚀)" value="' + u().escapeAttr(bloco.conteudo) + '">';
    }

    return '<div class="bloco-row" data-tipo="' + tipo + '">' +
      '<span class="bloco-tipo-badge">' + tipo + '</span>' +
      '<div class="bloco-fields">' + content + '</div>' +
      '<button type="button" class="icon-btn icon-delete btn-remove-bloco" title="Remover">' + u().ICONS.trash + '</button>' +
    '</div>';
  }

  function bindStepDrag(el) {
    el.addEventListener('dragstart', function(e) {
      dragStepEl = el;
      el.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    el.addEventListener('dragend', function() {
      el.classList.remove('dragging');
      document.querySelectorAll('#passo-steps-list .step-editor').forEach(function(item) {
        item.classList.remove('drag-over');
      });
      dragStepEl = null;
    });

    el.addEventListener('dragover', function(e) {
      e.preventDefault();
      if (!dragStepEl || dragStepEl === el) return;
      el.classList.add('drag-over');
    });

    el.addEventListener('dragleave', function() {
      el.classList.remove('drag-over');
    });

    el.addEventListener('drop', function(e) {
      e.preventDefault();
      el.classList.remove('drag-over');
      if (!dragStepEl || dragStepEl === el) return;
      var rect = el.getBoundingClientRect();
      var after = e.clientY > rect.top + rect.height / 2;
      if (after) {
        el.parentNode.insertBefore(dragStepEl, el.nextSibling);
      } else {
        el.parentNode.insertBefore(dragStepEl, el);
      }
      renumberSteps();
    });
  }

  function moveStep(el, direction) {
    var list = document.getElementById('passo-steps-list');
    if (direction === -1 && el.previousElementSibling) {
      list.insertBefore(el, el.previousElementSibling);
    } else if (direction === 1 && el.nextElementSibling) {
      list.insertBefore(el.nextElementSibling, el);
    }
    renumberSteps();
  }

  function duplicateStepEditor(el) {
    var titulo = el.querySelector('.step-titulo').value;
    var blocos = [];
    el.querySelectorAll('.bloco-row').forEach(function(row) {
      var tipo = row.getAttribute('data-tipo');
      var conteudoEl = row.querySelector('.bloco-conteudo');
      var conteudo = conteudoEl ? (conteudoEl.value || conteudoEl.textContent || '').trim() : '';
      var labelEl = row.querySelector('.bloco-label');
      var label = labelEl ? labelEl.value.trim() : '';
      blocos.push({ tipo: tipo, conteudo: conteudo, label: label });
    });

    var list = document.getElementById('passo-steps-list');
    var index = list.querySelectorAll('.step-editor').length;
    el.insertAdjacentHTML('afterend', createStepEditor({ titulo: titulo + ' (cópia)', blocos: blocos }, index));
    bindStepEditorEvents();
  }

  function bindStepEditorEvents() {
    var list = document.getElementById('passo-steps-list');

    list.querySelectorAll('.step-editor').forEach(function(el) {
      if (!el._dragBound) {
        bindStepDrag(el);
        el._dragBound = true;
      }
    });

    list.querySelectorAll('.btn-remove-step').forEach(function(btn) {
      btn.onclick = function() {
        btn.closest('.step-editor').remove();
        renumberSteps();
      };
    });

    list.querySelectorAll('.btn-step-up').forEach(function(btn) {
      btn.onclick = function() { moveStep(btn.closest('.step-editor'), -1); };
    });

    list.querySelectorAll('.btn-step-down').forEach(function(btn) {
      btn.onclick = function() { moveStep(btn.closest('.step-editor'), 1); };
    });

    list.querySelectorAll('.btn-step-dup').forEach(function(btn) {
      btn.onclick = function() { duplicateStepEditor(btn.closest('.step-editor')); };
    });

    list.querySelectorAll('.btn-add-bloco').forEach(function(btn) {
      btn.onclick = function() {
        var stepIdx = btn.getAttribute('data-step');
        var tipo = btn.getAttribute('data-tipo');
        var container = list.querySelector('.step-blocos[data-step="' + stepIdx + '"]');
        var blockIndex = container.querySelectorAll('.bloco-row').length;
        container.insertAdjacentHTML('beforeend', createBlockRow(parseInt(stepIdx, 10), blockIndex, { tipo: tipo, conteudo: '', label: '' }));
        bindBlockEvents(container);
      };
    });

    list.querySelectorAll('.step-blocos').forEach(bindBlockEvents);
    updateStepCount();
  }

  function bindBlockEvents(container) {
    container.querySelectorAll('.btn-remove-bloco').forEach(function(btn) {
      btn.onclick = function() { btn.closest('.bloco-row').remove(); };
    });

    container.querySelectorAll('.btn-pick-imagem').forEach(function(btn) {
      btn.onclick = function() {
        var row = btn.closest('.bloco-row');
        var fileInput = row.querySelector('.bloco-imagem-file');
        fileInput.click();
        fileInput.onchange = function() {
          if (!fileInput.files[0]) return;
          var formData = new FormData();
          formData.append('imagem', fileInput.files[0]);
          fetch('/api/passos/upload-imagem', { method: 'POST', body: formData })
            .then(function(res) { return res.json().then(function(d) { return { ok: res.ok, data: d }; }); })
            .then(function(r) {
              if (!r.ok) throw new Error(r.data.error || 'Erro no upload');
              row.querySelector('.bloco-conteudo').value = r.data.path;
              var preview = row.querySelector('.bloco-img-preview');
              if (!preview) {
                preview = document.createElement('img');
                preview.className = 'bloco-img-preview';
                row.querySelector('.bloco-imagem-wrap').insertBefore(preview, row.querySelector('.bloco-imagem-file'));
              }
              preview.src = uploadUrl(r.data.path);
            })
            .catch(function(err) { u().showToast(err.message, true); });
        };
      };
    });
  }

  function renumberSteps() {
    document.querySelectorAll('#passo-steps-list .step-editor').forEach(function(el, i) {
      el.setAttribute('data-step-index', i);
      el.querySelector('.step-editor-num').textContent = i + 1;
      el.querySelector('.step-blocos').setAttribute('data-step', i);
      el.querySelectorAll('.btn-add-bloco').forEach(function(b) { b.setAttribute('data-step', i); });
    });
    updateStepCount();
  }

  function addStepFromTemplate(templateKey) {
    var tpl = STEP_TEMPLATES[templateKey];
    if (!tpl) return;
    var list = document.getElementById('passo-steps-list');
    var index = list.querySelectorAll('.step-editor').length;
    list.insertAdjacentHTML('beforeend', createStepEditor({
      titulo: tpl.titulo,
      blocos: tpl.blocos.slice()
    }, index));
    bindStepEditorEvents();
  }

  function collectPassosFromForm() {
    var steps = [];
    document.querySelectorAll('#passo-steps-list .step-editor').forEach(function(el, i) {
      var titulo = el.querySelector('.step-titulo').value.trim();
      if (!titulo) return;

      var blocos = [];
      el.querySelectorAll('.bloco-row').forEach(function(row) {
        var tipo = row.getAttribute('data-tipo');
        var conteudoEl = row.querySelector('.bloco-conteudo');
        var conteudo = conteudoEl ? (conteudoEl.value || conteudoEl.textContent || '').trim() : '';
        var labelEl = row.querySelector('.bloco-label');
        var label = labelEl ? labelEl.value.trim() : '';
        if (conteudo || tipo === 'icone') {
          blocos.push({ tipo: tipo, conteudo: conteudo, label: label });
        }
      });

      steps.push({ ordem: i + 1, titulo: titulo, blocos: blocos });
    });
    return steps;
  }

  function openPassoForm(item) {
    document.getElementById('passo-form-title').textContent = item ? 'Editar Passo a Passo' : 'Novo Passo a Passo';
    document.getElementById('passo-id').value = item ? item._id : '';
    document.getElementById('passo-titulo').value = item ? item.titulo : '';
    populateGuiaCategorySelects();
    document.getElementById('passo-categoria').value = item && item.categoria
      ? (item.categoria._id || item.categoria)
      : '';

    var passos = item ? (item.passos || []).sort(function(a, b) { return a.ordem - b.ordem; }) : [{ ordem: 1, titulo: '', blocos: [] }];
    if (!passos.length) passos = [{ ordem: 1, titulo: '', blocos: [] }];

    document.getElementById('passo-steps-list').innerHTML = passos.map(function(s, i) {
      return createStepEditor(s, i);
    }).join('');

    bindStepEditorEvents();
    u().openModal('modal-passo-form');
  }

  function initPassoForm() {
    document.getElementById('btn-novo-passo').addEventListener('click', function() {
      openPassoForm(null);
    });

    var emptyBtn = document.getElementById('btn-empty-novo-passo');
    if (emptyBtn) emptyBtn.addEventListener('click', function() { openPassoForm(null); });

    document.getElementById('filter-passos-categoria').addEventListener('change', loadPassos);

    var searchEl = document.getElementById('filter-passos-busca');
    if (searchEl) {
      searchEl.addEventListener('input', function() {
        renderPassoCards(getFilteredPassos());
      });
    }

    document.getElementById('btn-add-passo-step').addEventListener('click', function() {
      var list = document.getElementById('passo-steps-list');
      var index = list.querySelectorAll('.step-editor').length;
      list.insertAdjacentHTML('beforeend', createStepEditor({ titulo: '', blocos: [] }, index));
      bindStepEditorEvents();
    });

    document.querySelectorAll('.passo-template-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        addStepFromTemplate(btn.getAttribute('data-template'));
      });
    });

    document.getElementById('form-passo').addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('passo-id').value;
      var cat = document.getElementById('passo-categoria').value;
      var body = {
        titulo: document.getElementById('passo-titulo').value,
        categoria: cat || null,
        passos: collectPassosFromForm()
      };

      if (!body.passos.length) {
        u().showToast('Adicione pelo menos um passo', true);
        return;
      }

      var promise = id
        ? u().request('/passos/' + id, { method: 'PUT', body: body })
        : u().request('/passos', { method: 'POST', body: body });

      promise.then(function() {
        u().showToast('Passo a passo salvo!');
        u().closeModal('modal-passo-form');
        loadPassos();
      }).catch(function(err) { u().showToast(err.message, true); });
    });

    document.getElementById('passo-view-editar').innerHTML = u().ICONS.edit;
    document.getElementById('passo-view-excluir').innerHTML = u().ICONS.trash;

    document.getElementById('passo-view-editar').addEventListener('click', function() {
      if (currentPassoView) {
        u().closeModal('modal-passo-view');
        openPassoForm(currentPassoView);
      }
    });

    document.getElementById('passo-view-excluir').addEventListener('click', function() {
      if (!currentPassoView || !confirm('Excluir este passo a passo?')) return;
      u().request('/passos/' + currentPassoView._id, { method: 'DELETE' })
        .then(function() {
          u().showToast('Excluído');
          u().closeModal('modal-passo-view');
          loadPassos();
        })
        .catch(function(err) { u().showToast(err.message, true); });
    });

    initPassoViewControls();
  }

  function refresh() {
    loadGuiaCategorias().then(function() {
      loadTutorials();
      loadPassos();
    });
  }

  function init() {
    initTabs();
    initGuiaCategoriaForm();
    initTutorialForm();
    initPassoForm();
    refresh();
  }

  window.PassoAPassoApp = {
    init: init,
    refresh: refresh,
    getCurrentView: function() { return currentPassoView; }
  };
})();
