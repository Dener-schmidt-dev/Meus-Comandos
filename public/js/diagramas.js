(function() {
  'use strict';

  var cache = [];
  var editor = null;
  var currentId = null;
  var currentTitle = '';
  var saveTimer = null;
  var dirty = false;

  var SHAPES = [
    { type: 'start', label: 'Início', icon: '⬤', cls: 'shape-start' },
    { type: 'end', label: 'Fim', icon: '⬤', cls: 'shape-end' },
    { type: 'process', label: 'Processo', icon: '▭', cls: 'shape-process' },
    { type: 'decision', label: 'Decisão', icon: '◆', cls: 'shape-decision' },
    { type: 'data', label: 'Dados', icon: '▱', cls: 'shape-data' },
    { type: 'document', label: 'Documento', icon: '📄', cls: 'shape-document' },
    { type: 'database', label: 'Banco', icon: '🗄', cls: 'shape-database' },
    { type: 'subprocess', label: 'Subprocesso', icon: '▣', cls: 'shape-subprocess' },
    { type: 'note', label: 'Nota', icon: '📝', cls: 'shape-note' },
    { type: 'text', label: 'Texto', icon: 'T', cls: 'shape-text' }
  ];

  function u() { return window.MCUtils; }

  function $(id) { return document.getElementById(id); }

  function formatDate(d) {
    if (!d) return '';
    var dt = new Date(d);
    if (isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function normalizeSearch(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function showGallery() {
    $('diagramas-gallery').classList.remove('hidden');
    $('diagramas-editor').classList.add('hidden');
    currentId = null;
    editor = null;
  }

  function showEditor() {
    $('diagramas-gallery').classList.add('hidden');
    $('diagramas-editor').classList.remove('hidden');
  }

  function setDirty(val) {
    dirty = val;
    var badge = $('dg-dirty-badge');
    if (badge) badge.classList.toggle('hidden', !dirty);
  }

  function loadList() {
    return u().request('/diagramas').then(function(data) {
      cache = data;
      updateStats();
      renderGrid();
      return data;
    });
  }

  function updateStats() {
    setText('dg-stat-total', cache.length);
    var cats = {};
    cache.forEach(function(d) {
      if (d.categoria) cats[d.categoria] = true;
    });
    setText('dg-stat-categorias', Object.keys(cats).length);
  }

  function setText(id, val) {
    var el = $(id);
    if (el) el.textContent = String(val);
  }

  function getFiltered() {
    var q = ($('filter-diagrama-busca').value || '').trim();
    var cat = $('filter-diagrama-categoria').value;
    return cache.filter(function(d) {
      if (cat && d.categoria !== cat) return false;
      if (!q) return true;
      var nq = normalizeSearch(q);
      return normalizeSearch(d.titulo).indexOf(nq) !== -1 ||
        normalizeSearch(d.descricao).indexOf(nq) !== -1 ||
        normalizeSearch(d.categoria).indexOf(nq) !== -1;
    });
  }

  function populateCategoryFilter() {
    var select = $('filter-diagrama-categoria');
    if (!select) return;
    var current = select.value;
    var cats = {};
    cache.forEach(function(d) {
      if (d.categoria) cats[d.categoria] = true;
    });
    select.innerHTML = '<option value="">Todas as categorias</option>';
    Object.keys(cats).sort().forEach(function(c) {
      var opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      select.appendChild(opt);
    });
    if (current) select.value = current;
  }

  function renderGrid() {
    populateCategoryFilter();
    var data = getFiltered();
    var grid = $('diagramas-grid');
    var empty = $('diagramas-empty');

    if (!data.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      u().applyIcons();
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = data.map(function(d) {
      var thumb = d.thumbnail
        ? '<img src="' + d.thumbnail + '" alt="" class="dg-card-thumb-img">'
        : '<div class="dg-card-thumb-placeholder"><span data-icon="flowchart" data-icon-size="32"></span></div>';
      return '<div class="dg-card" data-id="' + d._id + '">' +
        '<div class="dg-card-preview">' + thumb + '</div>' +
        '<div class="dg-card-body">' +
          (d.categoria ? '<span class="dg-card-cat">' + u().escapeHtml(d.categoria) + '</span>' : '') +
          '<h3 class="dg-card-title">' + u().escapeHtml(d.titulo) + '</h3>' +
          '<p class="dg-card-desc">' + u().escapeHtml(d.descricao || 'Sem descrição') + '</p>' +
          '<div class="dg-card-footer">' +
            '<span class="dg-card-date">' + formatDate(d.updatedAt || d.createdAt) + '</span>' +
            '<div class="dg-card-actions">' +
              u().iconBtn('icon-edit', u().ICONS.edit, 'Editar', 'data-dg-edit="' + d._id + '"') +
              u().iconBtn('icon-copy', u().ICONS.copy, 'Duplicar', 'data-dg-dup="' + d._id + '"') +
              u().iconBtn('icon-delete', u().ICONS.trash, 'Excluir', 'data-dg-del="' + d._id + '"') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    u().applyIcons();

    grid.querySelectorAll('.dg-card').forEach(function(card) {
      card.addEventListener('click', function(e) {
        if (e.target.closest('.icon-btn')) return;
        openEditor(card.getAttribute('data-id'));
      });
    });

    grid.querySelectorAll('[data-dg-edit]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        openEditor(btn.getAttribute('data-dg-edit'));
      });
    });

    grid.querySelectorAll('[data-dg-dup]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        duplicateDiagram(btn.getAttribute('data-dg-dup'));
      });
    });

    grid.querySelectorAll('[data-dg-del]').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (!confirm('Excluir este diagrama?')) return;
        u().request('/diagramas/' + btn.getAttribute('data-dg-del'), { method: 'DELETE' })
          .then(function() {
            u().showToast('Diagrama excluído');
            loadList();
          })
          .catch(function(err) { u().showToast(err.message, true); });
      });
    });
  }

  function duplicateDiagram(id) {
    u().request('/diagramas/' + id + '/duplicate', { method: 'POST' })
      .then(function() {
        u().showToast('Diagrama duplicado!');
        loadList();
      })
      .catch(function(err) { u().showToast(err.message, true); });
  }

  function buildShapePalette() {
    var palette = $('dg-shape-palette');
    if (!palette) return;
    palette.innerHTML = SHAPES.map(function(s) {
      return '<button type="button" class="dg-shape-btn ' + s.cls + '" data-shape="' + s.type + '" draggable="true" title="' + s.label + '">' +
        '<span class="dg-shape-icon">' + s.icon + '</span>' +
        '<span class="dg-shape-label">' + s.label + '</span>' +
      '</button>';
    }).join('');

    palette.querySelectorAll('.dg-shape-btn').forEach(function(btn) {
      btn.addEventListener('dragstart', function(e) {
        e.dataTransfer.setData('text/shape', btn.getAttribute('data-shape'));
        e.dataTransfer.effectAllowed = 'copy';
      });
      btn.addEventListener('click', function() {
        if (!editor) return;
        var rect = $('dg-canvas-host').getBoundingClientRect();
        editor.dropShapeAt(btn.getAttribute('data-shape'), rect.left + rect.width / 2, rect.top + rect.height / 2);
      });
    });
  }

  function initEditorHost() {
    var host = $('dg-canvas-host');
    if (!host || editor) return;

    if (typeof window.DiagramEditor !== 'function') {
      u().showToast('Editor de diagramas não carregou. Recarregue a página (Ctrl+F5).', true);
      return;
    }

    editor = new window.DiagramEditor(host, {
      onChange: function(data, reason) {
        setDirty(true);
        if (reason === 'save-request') saveDiagram(true);
        scheduleAutoSave();
      },
      onSelectionChange: function(sel) {
        updatePropertiesPanel(sel);
      }
    });

    host.addEventListener('dragover', function(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });

    host.addEventListener('drop', function(e) {
      e.preventDefault();
      var shape = e.dataTransfer.getData('text/shape');
      if (shape && editor) editor.dropShapeAt(shape, e.clientX, e.clientY);
    });
  }

  function updatePropertiesPanel(sel) {
    var panel = $('dg-properties');
    if (!panel) return;

    if (!sel) {
      panel.innerHTML = '<p class="dg-prop-empty">Selecione um elemento para editar propriedades</p>';
      return;
    }

    if (sel.type === 'edge') {
      var e = sel.item;
      panel.innerHTML =
        '<h4>Conexão</h4>' +
        '<label>Rótulo</label>' +
        '<input type="text" class="input dg-prop-input" id="dg-prop-label" value="' + u().escapeAttr(e.label || '') + '">' +
        '<label>Cor</label>' +
        '<input type="color" class="input dg-prop-color" id="dg-prop-stroke" value="' + u().escapeAttr(e.stroke || '#94a3b8') + '">' +
        '<label class="dg-prop-check"><input type="checkbox" id="dg-prop-dashed"' + (e.dashed ? ' checked' : '') + '> Linha tracejada</label>';
    } else {
      var n = sel.item;
      panel.innerHTML =
        '<h4>' + u().escapeHtml(n.type) + '</h4>' +
        '<label>Texto</label>' +
        '<input type="text" class="input dg-prop-input" id="dg-prop-text" value="' + u().escapeAttr(n.text || '') + '">' +
        '<label>Cor de fundo</label>' +
        '<input type="color" class="input dg-prop-color" id="dg-prop-fill" value="' + u().escapeAttr(toHex(n.fill)) + '">' +
        '<label>Cor da borda</label>' +
        '<input type="color" class="input dg-prop-color" id="dg-prop-stroke" value="' + u().escapeAttr(toHex(n.stroke)) + '">' +
        '<label>Tamanho da fonte</label>' +
        '<input type="number" class="input dg-prop-input" id="dg-prop-font" min="10" max="28" value="' + (n.fontSize || 14) + '">';
    }

    panel.querySelectorAll('.dg-prop-input, .dg-prop-color, #dg-prop-dashed').forEach(function(el) {
      el.addEventListener('change', applyPropertiesFromPanel);
      el.addEventListener('input', applyPropertiesFromPanel);
    });
  }

  function toHex(color) {
    if (!color || color === 'transparent') return '#1e293b';
    if (color.charAt(0) === '#') return color.length === 7 ? color : '#1e293b';
    return '#1e293b';
  }

  function applyPropertiesFromPanel() {
    var sel = editor.getSelection();
    if (!sel) return;
    if (sel.type === 'edge') {
      editor.updateSelected({
        label: ($('dg-prop-label') && $('dg-prop-label').value) || '',
        stroke: ($('dg-prop-stroke') && $('dg-prop-stroke').value) || '#94a3b8',
        dashed: $('dg-prop-dashed') ? $('dg-prop-dashed').checked : false
      });
    } else {
      editor.updateSelected({
        text: ($('dg-prop-text') && $('dg-prop-text').value) || sel.item.text,
        fill: ($('dg-prop-fill') && $('dg-prop-fill').value) || sel.item.fill,
        stroke: ($('dg-prop-stroke') && $('dg-prop-stroke').value) || sel.item.stroke,
        fontSize: parseInt(($('dg-prop-font') && $('dg-prop-font').value) || 14, 10)
      });
    }
  }

  function scheduleAutoSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function() { saveDiagram(false); }, 2500);
  }

  function saveDiagram(showToast) {
    if (!editor || !currentId) return Promise.resolve();
    return editor.exportPng().then(function(thumb) {
      var body = {
        titulo: ($('dg-editor-title').value || currentTitle).trim() || 'Sem título',
        descricao: ($('dg-editor-desc').value || '').trim(),
        categoria: ($('dg-editor-categoria').value || '').trim(),
        dados: editor.getData(),
        thumbnail: thumb
      };
      return u().request('/diagramas/' + currentId, { method: 'PUT', body: body });
    }).then(function() {
      setDirty(false);
      currentTitle = $('dg-editor-title').value;
      if (showToast) u().showToast('Diagrama salvo!');
      loadList();
    }).catch(function(err) {
      if (showToast) u().showToast(err.message, true);
    });
  }

  function openEditor(id) {
    initEditorHost();
    if (!editor) return;
    showEditor();

    if (id) {
      u().request('/diagramas/' + id).then(function(item) {
        currentId = item._id;
        currentTitle = item.titulo;
        $('dg-editor-title').value = item.titulo;
        $('dg-editor-desc').value = item.descricao || '';
        $('dg-editor-categoria').value = item.categoria || '';
        editor.loadData(item.dados || { nodes: [], edges: [], viewport: { x: 40, y: 40, scale: 1 } });
        setDirty(false);
        setTimeout(function() { editor.fitToContent(); }, 80);
      }).catch(function(err) { u().showToast(err.message, true); });
    } else {
      u().request('/diagramas', {
        method: 'POST',
        body: {
          titulo: 'Novo diagrama',
          descricao: '',
          categoria: '',
          dados: { nodes: [], edges: [], viewport: { x: 40, y: 40, scale: 1 } }
        }
      }).then(function(item) {
        currentId = item._id;
        currentTitle = item.titulo;
        $('dg-editor-title').value = item.titulo;
        $('dg-editor-desc').value = '';
        $('dg-editor-categoria').value = '';
        editor.loadData(item.dados);
        setDirty(false);
        loadList();
      }).catch(function(err) { u().showToast(err.message, true); });
    }
  }

  function newDiagram() {
    openEditor(null);
  }

  function sendDiagramWhatsapp() {
    if (!editor || !currentId) {
      u().showToast('Salve o diagrama antes de enviar', true);
      return;
    }
    var btn = $('btn-dg-whatsapp');
    if (btn) btn.disabled = true;

    saveDiagram(false).then(function() {
      return editor.exportPng();
    }).then(function(pngBase64) {
      return u().request('/diagramas/' + currentId + '/enviar-whatsapp', {
        method: 'POST',
        body: { pngBase64: pngBase64 }
      });
    }).then(function() {
      u().showToast('Diagrama enviado no WhatsApp!');
    }).catch(function(err) {
      u().showToast(err.message, true);
    }).then(function() {
      if (btn) btn.disabled = false;
    });
  }

  function bindToolbar() {
    $('btn-novo-diagrama').addEventListener('click', newDiagram);
    $('btn-dg-empty-new').addEventListener('click', newDiagram);
    $('btn-dg-back').addEventListener('click', function() {
      if (dirty && !confirm('Há alterações não salvas. Sair mesmo assim?')) return;
      showGallery();
      loadList();
    });
    $('btn-dg-save').addEventListener('click', function() { saveDiagram(true); });
    $('btn-dg-export-pdf').addEventListener('click', function() {
      if (!editor) return;
      var title = ($('dg-editor-title').value || 'diagrama').trim();
      editor.exportPdf(title).then(function() {
        u().showToast('PDF gerado!');
      }).catch(function(err) { u().showToast(err.message, true); });
    });

    $('btn-dg-whatsapp').addEventListener('click', sendDiagramWhatsapp);

    $('btn-dg-export-png').addEventListener('click', function() {
      if (!editor) return;
      editor.exportPng().then(function(dataUrl) {
        var a = document.createElement('a');
        a.href = dataUrl;
        a.download = ($('dg-editor-title').value || 'diagrama') + '.png';
        a.click();
        u().showToast('PNG exportado!');
      });
    });
    $('btn-dg-print').addEventListener('click', function() {
      if (!editor) return;
      var svg = editor.exportSvgElement();
      var win = window.open('', '_blank');
      win.document.write('<html><head><title>Imprimir diagrama</title><style>body{margin:0;background:#fff;display:flex;justify-content:center;padding:20px}svg{max-width:100%;height:auto}</style></head><body></body></html>');
      win.document.body.appendChild(svg);
      win.document.close();
      win.focus();
      setTimeout(function() { win.print(); }, 400);
    });
    $('btn-dg-import-json').addEventListener('click', function() { $('dg-import-file').click(); });
    $('dg-import-file').addEventListener('change', function() {
      var file = this.files[0];
      if (!file || !editor) return;
      var reader = new FileReader();
      reader.onload = function() {
        try {
          var data = JSON.parse(reader.result);
          editor.loadData(data);
          setDirty(true);
          u().showToast('JSON importado');
        } catch (e) {
          u().showToast('JSON inválido', true);
        }
      };
      reader.readAsText(file);
      this.value = '';
    });
    $('btn-dg-export-json').addEventListener('click', function() {
      if (!editor) return;
      var blob = new Blob([JSON.stringify(editor.getData(), null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = ($('dg-editor-title').value || 'diagrama') + '.json';
      a.click();
    });

    $('filter-diagrama-busca').addEventListener('input', renderGrid);
    $('filter-diagrama-categoria').addEventListener('change', renderGrid);

    document.querySelectorAll('.dg-tool-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('.dg-tool-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        if (editor) editor.setTool(btn.getAttribute('data-tool'));
      });
    });

    $('btn-dg-undo').addEventListener('click', function() { if (editor) editor.undo(); });
    $('btn-dg-redo').addEventListener('click', function() { if (editor) editor.redo(); });
    $('btn-dg-zoom-in').addEventListener('click', function() { if (editor) editor.zoom(0.12); });
    $('btn-dg-zoom-out').addEventListener('click', function() { if (editor) editor.zoom(-0.12); });
    $('btn-dg-zoom-reset').addEventListener('click', function() { if (editor) editor.zoomReset(); });
    $('btn-dg-fit').addEventListener('click', function() { if (editor) editor.fitToContent(); });
    $('btn-dg-grid').addEventListener('click', function() {
      if (!editor) return;
      var btn = $('btn-dg-grid');
      var on = !btn.classList.contains('active');
      btn.classList.toggle('active', on);
      editor.setGrid(on, on);
    });
    $('btn-dg-grid').classList.add('active');
  }

  function refresh() {
    showGallery();
    loadList();
  }

  function init() {
    buildShapePalette();
    bindToolbar();
    refresh();
  }

  window.DiagramasApp = { init: init, refresh: refresh };
})();
