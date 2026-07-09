(function() {
  'use strict';

  var currentStep = 1;
  var passoCounter = 0;
  var pendingCustomizacaoId = null;
  var activeEditor = null;
  var emojiTargetEditor = null;

  var STEP_COLORS = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
    '#a855f7', '#ec4899', '#14b8a6', '#f97316'
  ];

  var EMOJI_GROUPS = {
    'Trabalho': ['⚙️', '🔧', '🛠️', '📋', '📊', '📈', '💼', '🏢', '✅', '❌', '⚠️', '🔔'],
    'Tech': ['💻', '🖥️', '📱', '🔗', '🔒', '🔑', '🗄️', '☁️', '🔄', '🚀', '🐛', '✨'],
    'Comunicação': ['💬', '📧', '📞', '📝', '📌', '📎', '👤', '👥', '🤝', '💡', '🎯', '🏆'],
    'Status': ['✔️', '⏳', '🔴', '🟢', '🟡', '🔵', '⭐', '❗', '❓', '➡️', '⬅️', '🔀']
  };

  var PASSO_TIPOS = [
    { value: '', label: 'Tipo do passo...' },
    { value: 'Configuração', label: '⚙️ Configuração' },
    { value: 'Navegação', label: '🧭 Navegação' },
    { value: 'Ação', label: '▶️ Ação' },
    { value: 'Validação', label: '✅ Validação' },
    { value: 'Resultado', label: '🎯 Resultado esperado' }
  ];

  var PASSO_TEMPLATES = [
    {
      label: '⚙️ Configurar',
      titulo: 'Configuração da funcionalidade',
      emoji: '⚙️',
      tipo: 'Configuração',
      cor: '#10b981',
      descricaoHtml: '<p>Acesse o menu de configurações do sistema.</p><p>Localize a opção relacionada à customização.</p>'
    },
    {
      label: '📝 Preencher',
      titulo: 'Preencher os dados',
      emoji: '📝',
      tipo: 'Ação',
      cor: '#3b82f6',
      descricaoHtml: '<p>Informe os campos necessários conforme a regra de negócio.</p>'
    },
    {
      label: '✅ Validar',
      titulo: 'Validar o resultado',
      emoji: '✅',
      tipo: 'Validação',
      cor: '#f59e0b',
      descricaoHtml: '<p>Execute o fluxo e confirme se o comportamento está correto.</p>'
    }
  ];

  var dragPassoEl = null;
  var SAVED_FLOWS_KEY = 'mc_cust_flow_templates';
  var MAX_SAVED_FLOWS = 20;

  function u() { return window.MCUtils; }

  function closeFabMenu() {
    var menu = document.getElementById('fab-menu');
    var trigger = document.getElementById('fab-trigger');
    if (menu) menu.classList.add('hidden');
    if (trigger) {
      trigger.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    }
  }

  function getTitulo() {
    return (document.getElementById('cust-titulo').value || '').trim();
  }

  function getDescricaoHtml() {
    return document.getElementById('cust-descricao').innerHTML;
  }

  function getPassosData() {
    var items = [];
    document.querySelectorAll('.cust-passo-item').forEach(function(el, idx) {
      items.push({
        titulo: (el.querySelector('.cust-passo-titulo').value || '').trim(),
        descricaoHtml: el.querySelector('.cust-passo-desc').innerHTML,
        emoji: el.querySelector('.cust-passo-emoji').textContent.trim(),
        cor: el.getAttribute('data-cor') || STEP_COLORS[idx % STEP_COLORS.length],
        imagem: el.getAttribute('data-imagem') || '',
        tipo: (el.querySelector('.cust-passo-tipo') && el.querySelector('.cust-passo-tipo').value) || ''
      });
    });
    return items;
  }

  function normalizeHtmlForExport(html) {
    var s = String(html || '');
    s = s.replace(/<div([^>]*)>/gi, '<p$1>');
    s = s.replace(/<\/div>/gi, '</p>');
    s = s.replace(/<p[^>]*>\s*<\/p>/gi, '');
    return s;
  }

  function updatePassosStats() {
    var count = document.querySelectorAll('.cust-passo-item').length;
    var el = document.getElementById('cust-stat-count');
    if (el) el.textContent = String(count);
  }

  function tipoBadgeHtml(tipo) {
    if (!tipo) return '';
    return '<span class="cust-tipo-badge">' + escapeHtml(tipo) + '</span>';
  }

  function collectData() {
    return {
      titulo: getTitulo(),
      descricaoHtml: getDescricaoHtml(),
      passos: getPassosData()
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function imageUrl(path) {
    if (!path) return '';
    if (path.indexOf('http') === 0 || path.indexOf('data:') === 0 || path.indexOf('/uploads/') === 0) {
      return path;
    }
    return '/uploads/' + String(path).replace(/^\/+/, '');
  }

  function buildResumoPreview(data) {
    var text = (data.descricaoHtml || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) return 'Customização documentada em ' + new Date().toLocaleDateString('pt-BR');
    return text.length > 280 ? text.slice(0, 277) + '...' : text;
  }

  function buildPreviewHtmlLocal(data) {
    var titulo = String(data.titulo || 'Título da customização').trim();
    var passos = data.passos || [];
    var descricao = data.descricaoHtml || '<p class="cust-muted">Descreva o que foi customizado...</p>';
    var resumo = buildResumoPreview(data);

    var passosHtml = passos.length
      ? passos.map(function(p, idx) {
          var cor = p.cor || STEP_COLORS[idx % STEP_COLORS.length];
          var imgHtml = p.imagem
            ? '<figure class="cust-flow-img"><img src="' + imageUrl(p.imagem) + '" alt="Passo ' + (idx + 1) + '"></figure>'
            : '';
          return '<article class="cust-flow-step" style="--step-color:' + cor + '">' +
            '<div class="cust-flow-num">' + (idx + 1) + '</div>' +
            '<div class="cust-flow-body">' +
              '<h3>' + (p.emoji ? p.emoji + ' ' : '') + escapeHtml(p.titulo || 'Passo ' + (idx + 1)) +
                tipoBadgeHtml(p.tipo) + '</h3>' +
              '<div class="cust-flow-desc">' + (p.descricaoHtml || '') + '</div>' +
              imgHtml +
            '</div>' +
          '</article>';
        }).join('')
      : '<p class="cust-muted">Adicione passos do fluxo na etapa 3...</p>';

    return '<div class="cust-doc cust-doc-template">' +
      '<header class="cust-doc-header">' +
        '<h1 class="cust-doc-title-main">CUSTOMIZAÇÃO <span class="cust-doc-pipe">|</span> ' + escapeHtml(titulo) + '</h1>' +
      '</header>' +
      '<section class="cust-doc-section">' +
        '<h2 class="cust-section-heading"><span class="cust-section-num">1</span> Resumo</h2>' +
        '<div class="cust-doc-content cust-resumo">' + escapeHtml(resumo) + '</div>' +
      '</section>' +
      '<section class="cust-doc-section">' +
        '<h2 class="cust-section-heading"><span class="cust-section-num">2</span> O que foi feito na customização</h2>' +
        '<div class="cust-doc-content">' + descricao + '</div>' +
      '</section>' +
      '<section class="cust-doc-section">' +
        '<h2 class="cust-section-heading"><span class="cust-section-num">3</span> Fluxo para testar</h2>' +
        '<div class="cust-flow-list">' + passosHtml + '</div>' +
      '</section>' +
    '</div>';
  }

  function updatePreview() {
    var data = collectData();
    document.getElementById('cust-preview-doc').innerHTML = buildPreviewHtmlLocal(data);
  }

  function debouncePreview() {
    clearTimeout(debouncePreview._t);
    debouncePreview._t = setTimeout(updatePreview, 280);
  }

  function showStep(step) {
    currentStep = step;
    [1, 2, 3].forEach(function(n) {
      var panel = document.getElementById('cust-panel-' + n);
      if (panel) panel.classList.toggle('hidden', n !== step);
      if (panel) panel.classList.toggle('active', n === step);
    });

    document.querySelectorAll('.cust-step-indicator').forEach(function(el) {
      var s = parseInt(el.getAttribute('data-step'), 10);
      el.classList.toggle('active', s === step);
      el.classList.toggle('done', s < step);
    });

    document.getElementById('cust-btn-voltar').disabled = step === 1;
    document.getElementById('cust-btn-proximo').classList.toggle('hidden', step === 3);
    document.getElementById('cust-btn-download').classList.toggle('hidden', step !== 3);
    document.getElementById('cust-btn-export').classList.toggle('hidden', step !== 3);

    updatePreview();
  }

  function validateStep(step) {
    if (step === 1 && !getTitulo()) {
      u().showToast('Informe o título da customização', true);
      document.getElementById('cust-titulo').focus();
      return false;
    }
    if (step === 2) {
      var desc = document.getElementById('cust-descricao').textContent.trim();
      if (!desc) {
        u().showToast('Descreva o que foi customizado', true);
        document.getElementById('cust-descricao').focus();
        return false;
      }
    }
    if (step === 3) {
      var passos = getPassosData();
      if (!passos.length) {
        u().showToast('Adicione ao menos um passo no fluxo', true);
        return false;
      }
      for (var i = 0; i < passos.length; i++) {
        if (!passos[i].titulo) {
          u().showToast('Preencha o título do passo ' + (i + 1), true);
          return false;
        }
      }
    }
    return true;
  }

  function execCmd(cmd, value) {
    if (!activeEditor) return;
    activeEditor.focus();
    document.execCommand(cmd, false, value || null);
    debouncePreview();
  }

  function bindToolbar(toolbarId, editorEl, colorInputId, emojiBtnId, imgBtnId, imgFileId) {
    var toolbar = document.getElementById(toolbarId);
    if (!toolbar) return;

    toolbar.querySelectorAll('[data-cmd]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        activeEditor = editorEl;
        var cmd = btn.getAttribute('data-cmd');
        if (cmd === 'insertParagraph') {
          document.execCommand('insertParagraph', false, null);
          debouncePreview();
        } else {
          execCmd(cmd);
        }
      });
    });

    var colorInput = document.getElementById(colorInputId);
    if (colorInput) {
      colorInput.addEventListener('input', function() {
        activeEditor = editorEl;
        execCmd('foreColor', colorInput.value);
      });
    }

    var emojiBtn = document.getElementById(emojiBtnId);
    if (emojiBtn) {
      emojiBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        activeEditor = editorEl;
        emojiTargetEditor = editorEl;
        openEmojiPicker(emojiBtn);
      });
    }

    var imgBtn = document.getElementById(imgBtnId);
    var imgFile = document.getElementById(imgFileId);
    if (imgBtn && imgFile) {
      imgBtn.addEventListener('click', function() { imgFile.click(); });
      imgFile.addEventListener('change', function() {
        if (!imgFile.files || !imgFile.files[0]) return;
        uploadAndInsertImage(imgFile.files[0], editorEl);
        imgFile.value = '';
      });
    }

    editorEl.addEventListener('focus', function() { activeEditor = editorEl; });
    editorEl.addEventListener('input', debouncePreview);
  }

  function uploadImage(file) {
    var fd = new FormData();
    fd.append('imagem', file);
    return fetch('/api/customizacao/upload-imagem', { method: 'POST', body: fd })
      .then(function(r) { return r.json(); })
      .then(function(data) {
        if (data.error) throw new Error(data.error);
        return data.path;
      });
  }

  function uploadAndInsertImage(file, editorEl) {
    uploadImage(file).then(function(path) {
      var url = '/uploads/' + path.replace(/^\/+/, '');
      editorEl.focus();
      document.execCommand('insertImage', false, url);
      debouncePreview();
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function buildEmojiPicker() {
    var container = document.getElementById('cust-emoji-picker');
    if (!container || container.dataset.built) return;
    container.dataset.built = '1';

    var html = '';
    Object.keys(EMOJI_GROUPS).forEach(function(group) {
      html += '<div class="cust-emoji-group"><span class="cust-emoji-group-label">' + group + '</span><div class="cust-emoji-grid">';
      EMOJI_GROUPS[group].forEach(function(em) {
        html += '<button type="button" class="cust-emoji-btn" data-emoji="' + em + '">' + em + '</button>';
      });
      html += '</div></div>';
    });
    container.innerHTML = html;

    container.querySelectorAll('.cust-emoji-btn').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        if (emojiTargetEditor) {
          emojiTargetEditor.focus();
          document.execCommand('insertText', false, btn.getAttribute('data-emoji'));
          debouncePreview();
        }
        container.classList.add('hidden');
      });
    });

    document.addEventListener('click', function() {
      container.classList.add('hidden');
    });
  }

  function openEmojiPicker(anchor) {
    var picker = document.getElementById('cust-emoji-picker');
    var rect = anchor.getBoundingClientRect();
    picker.style.top = (rect.bottom + 6) + 'px';
    picker.style.left = Math.max(8, rect.left - 80) + 'px';
    picker.classList.remove('hidden');
  }

  function createPassoItem(data) {
    passoCounter += 1;
    var id = passoCounter;
    var idx = document.querySelectorAll('.cust-passo-item').length;
    var cor = (data && data.cor) || STEP_COLORS[idx % STEP_COLORS.length];
    var emoji = (data && data.emoji) || (['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'][idx] || '⚙️');
    var titulo = (data && data.titulo) || '';
    var descHtml = (data && data.descricaoHtml) || '';
    var imagem = (data && data.imagem) || '';
    var tipo = (data && data.tipo) || '';
    var collapsed = !!(data && data.collapsed);

    var tipoOptions = PASSO_TIPOS.map(function(t) {
      return '<option value="' + u().escapeAttr(t.value) + '"' + (t.value === tipo ? ' selected' : '') + '>' + t.label + '</option>';
    }).join('');

    var el = document.createElement('div');
    el.className = 'cust-passo-item' + (collapsed ? ' collapsed' : '');
    el.setAttribute('data-id', id);
    el.setAttribute('data-cor', cor);
    el.draggable = true;
    if (imagem) el.setAttribute('data-imagem', imagem);

    el.innerHTML =
      '<div class="cust-passo-line" aria-hidden="true"></div>' +
      '<div class="cust-passo-card" style="--step-color:' + cor + '">' +
        '<div class="cust-passo-header">' +
          '<button type="button" class="cust-passo-drag" title="Arrastar para reordenar">⠿</button>' +
          '<div class="cust-passo-num">' + (idx + 1) + '</div>' +
          '<button type="button" class="cust-passo-emoji" title="Escolher emoji">' + emoji + '</button>' +
          '<div class="cust-passo-header-main">' +
            '<input type="text" class="input cust-passo-titulo" placeholder="Ex: Acessar menu Configurações → Produtos" value="' + u().escapeAttr(titulo) + '">' +
            '<select class="input cust-passo-tipo">' + tipoOptions + '</select>' +
          '</div>' +
          '<div class="cust-passo-colors">' +
            STEP_COLORS.map(function(c) {
              return '<button type="button" class="cust-cor-dot' + (c === cor ? ' active' : '') + '" data-cor="' + c + '" style="background:' + c + '" title="Cor"></button>';
            }).join('') +
          '</div>' +
          '<div class="cust-passo-actions">' +
            '<button type="button" class="icon-btn cust-passo-collapse" title="Expandir/recolher">▼</button>' +
            '<button type="button" class="icon-btn cust-passo-dup" title="Duplicar passo">⧉</button>' +
            '<button type="button" class="icon-btn cust-passo-up" title="Subir">↑</button>' +
            '<button type="button" class="icon-btn cust-passo-down" title="Descer">↓</button>' +
            '<button type="button" class="icon-btn cust-passo-del" title="Remover">' + u().ICONS.trash + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="cust-passo-body">' +
          '<label class="cust-passo-label">O que fazer neste passo</label>' +
          '<div class="cust-passo-editor-wrap">' +
            '<div class="cust-toolbar cust-toolbar-sm">' +
              '<button type="button" class="cust-tool-btn" data-pcmd="bold"><b>B</b></button>' +
              '<button type="button" class="cust-tool-btn" data-pcmd="italic"><i>I</i></button>' +
              '<button type="button" class="cust-tool-btn" data-pcmd="underline"><u>U</u></button>' +
              '<button type="button" class="cust-tool-btn" data-pcmd="insertUnorderedList" title="Lista">•≡</button>' +
              '<button type="button" class="cust-tool-btn" data-pcmd="insertParagraph" title="Nova linha">↵</button>' +
              '<button type="button" class="cust-tool-btn cust-passo-emoji-btn" title="Emoji">😀</button>' +
              '<button type="button" class="cust-tool-btn cust-passo-img-btn" title="Imagem inline">🖼</button>' +
              '<input type="file" class="cust-passo-img-inline-file hidden" accept="image/*">' +
            '</div>' +
            '<div class="cust-editor cust-passo-desc" contenteditable="true" data-placeholder="Descreva claramente: onde clicar, o que preencher e o que deve acontecer...">' + descHtml + '</div>' +
          '</div>' +
          '<div class="cust-passo-screenshot">' +
            '<label class="cust-passo-label">Screenshot / evidência <span class="cust-optional">(opcional)</span></label>' +
            '<div class="cust-passo-img-zone' + (imagem ? ' has-image' : '') + '">' +
              '<div class="cust-passo-img-preview' + (imagem ? '' : ' hidden') + '">' +
                (imagem ? '<img src="/uploads/' + imagem.replace(/^\/+/, '') + '" alt="Imagem do passo">' : '') +
                '<button type="button" class="btn btn-secondary btn-sm cust-passo-img-rm">Remover</button>' +
              '</div>' +
              '<button type="button" class="cust-img-upload-btn cust-passo-screenshot-btn' + (imagem ? ' hidden' : '') + '">' +
                '<span>📷</span> Anexar print deste passo' +
              '</button>' +
              '<input type="file" class="cust-passo-img-file hidden" accept="image/*">' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    bindPassoEvents(el);
    return el;
  }

  function renumberPassos() {
    document.querySelectorAll('.cust-passo-item').forEach(function(el, idx) {
      var num = el.querySelector('.cust-passo-num');
      if (num) {
        num.textContent = idx + 1;
        var cor = el.getAttribute('data-cor') || STEP_COLORS[idx % STEP_COLORS.length];
        num.style.background = cor;
        var card = el.querySelector('.cust-passo-card');
        if (card) card.style.setProperty('--step-color', cor);
      }
      var isLast = idx === document.querySelectorAll('.cust-passo-item').length - 1;
      el.classList.toggle('is-last', isLast);
    });
    updatePassosStats();
  }

  function duplicatePasso(el) {
    var data = {
      titulo: el.querySelector('.cust-passo-titulo').value,
      descricaoHtml: el.querySelector('.cust-passo-desc').innerHTML,
      emoji: el.querySelector('.cust-passo-emoji').textContent.trim(),
      cor: el.getAttribute('data-cor'),
      imagem: el.getAttribute('data-imagem') || '',
      tipo: el.querySelector('.cust-passo-tipo').value
    };
    var clone = createPassoItem(data);
    el.parentNode.insertBefore(clone, el.nextSibling);
    renumberPassos();
    debouncePreview();
    clone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function bindPassoEvents(el) {
    var descEditor = el.querySelector('.cust-passo-desc');

    el.querySelector('.cust-passo-titulo').addEventListener('input', debouncePreview);
    el.querySelector('.cust-passo-tipo').addEventListener('change', debouncePreview);

    el.querySelectorAll('[data-pcmd]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        activeEditor = descEditor;
        var cmd = btn.getAttribute('data-pcmd');
        if (cmd === 'insertParagraph') {
          document.execCommand('insertParagraph', false, null);
        } else {
          execCmd(cmd);
        }
      });
    });

    el.querySelector('.cust-passo-emoji-btn').addEventListener('click', function(e) {
      e.stopPropagation();
      activeEditor = descEditor;
      emojiTargetEditor = descEditor;
      openEmojiPicker(e.currentTarget);
    });

    el.querySelector('.cust-passo-emoji').addEventListener('click', function(e) {
      e.stopPropagation();
      emojiTargetEditor = null;
      var btn = e.currentTarget;
      var picker = document.getElementById('cust-emoji-picker');
      var handler = function(ev) {
        ev.stopPropagation();
        var em = ev.target.getAttribute('data-emoji');
        if (em) {
          btn.textContent = em;
          debouncePreview();
          picker.classList.add('hidden');
        }
      };
      picker.classList.remove('hidden');
      var rect = btn.getBoundingClientRect();
      picker.style.top = (rect.bottom + 6) + 'px';
      picker.style.left = rect.left + 'px';
      picker.onclick = handler;
    });

    var imgBtnInline = el.querySelector('.cust-passo-img-btn');
    var imgFileInline = el.querySelector('.cust-passo-img-inline-file');
    if (imgBtnInline && imgFileInline) {
      imgBtnInline.addEventListener('click', function() { imgFileInline.click(); });
      imgFileInline.addEventListener('change', function() {
        if (!imgFileInline.files || !imgFileInline.files[0]) return;
        uploadAndInsertImage(imgFileInline.files[0], descEditor);
        imgFileInline.value = '';
      });
    }

    var screenshotBtn = el.querySelector('.cust-passo-screenshot-btn');
    var imgFile = el.querySelector('.cust-passo-img-file');
    if (screenshotBtn && imgFile) {
      screenshotBtn.addEventListener('click', function() { imgFile.click(); });
      imgFile.addEventListener('change', function() {
        if (!imgFile.files || !imgFile.files[0]) return;
        uploadImage(imgFile.files[0]).then(function(path) {
          el.setAttribute('data-imagem', path);
          var zone = el.querySelector('.cust-passo-img-zone');
          var preview = el.querySelector('.cust-passo-img-preview');
          zone.classList.add('has-image');
          preview.classList.remove('hidden');
          preview.querySelector('img').src = '/uploads/' + path.replace(/^\/+/, '');
          screenshotBtn.classList.add('hidden');
          debouncePreview();
        }).catch(function(err) { u().showToast(err.message, true); });
        imgFile.value = '';
      });
    }

    el.querySelector('.cust-passo-img-rm').addEventListener('click', function() {
      el.removeAttribute('data-imagem');
      var zone = el.querySelector('.cust-passo-img-zone');
      var preview = el.querySelector('.cust-passo-img-preview');
      zone.classList.remove('has-image');
      preview.classList.add('hidden');
      if (screenshotBtn) screenshotBtn.classList.remove('hidden');
      debouncePreview();
    });

    el.querySelectorAll('.cust-cor-dot').forEach(function(dot) {
      dot.addEventListener('click', function() {
        var cor = dot.getAttribute('data-cor');
        el.setAttribute('data-cor', cor);
        el.querySelector('.cust-passo-num').style.background = cor;
        var card = el.querySelector('.cust-passo-card');
        if (card) card.style.setProperty('--step-color', cor);
        el.querySelectorAll('.cust-cor-dot').forEach(function(d) { d.classList.remove('active'); });
        dot.classList.add('active');
        debouncePreview();
      });
    });

    descEditor.addEventListener('focus', function() { activeEditor = descEditor; });
    descEditor.addEventListener('input', debouncePreview);

    el.querySelector('.cust-passo-collapse').addEventListener('click', function() {
      el.classList.toggle('collapsed');
    });

    el.querySelector('.cust-passo-dup').addEventListener('click', function() {
      duplicatePasso(el);
    });

    el.querySelector('.cust-passo-del').addEventListener('click', function() {
      el.remove();
      renumberPassos();
      debouncePreview();
    });

    el.querySelector('.cust-passo-up').addEventListener('click', function() {
      var prev = el.previousElementSibling;
      if (prev) {
        el.parentNode.insertBefore(el, prev);
        renumberPassos();
        debouncePreview();
      }
    });

    el.querySelector('.cust-passo-down').addEventListener('click', function() {
      var next = el.nextElementSibling;
      if (next) {
        el.parentNode.insertBefore(next, el);
        renumberPassos();
        debouncePreview();
      }
    });

    el.addEventListener('dragstart', function(e) {
      dragPassoEl = el;
      el.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    el.addEventListener('dragend', function() {
      el.classList.remove('dragging');
      document.querySelectorAll('.cust-passo-item').forEach(function(item) {
        item.classList.remove('drag-over');
      });
      dragPassoEl = null;
    });

    el.addEventListener('dragover', function(e) {
      e.preventDefault();
      if (!dragPassoEl || dragPassoEl === el) return;
      el.classList.add('drag-over');
    });

    el.addEventListener('dragleave', function() {
      el.classList.remove('drag-over');
    });

    el.addEventListener('drop', function(e) {
      e.preventDefault();
      el.classList.remove('drag-over');
      if (!dragPassoEl || dragPassoEl === el) return;
      var rect = el.getBoundingClientRect();
      var after = e.clientY > rect.top + rect.height / 2;
      if (after) {
        el.parentNode.insertBefore(dragPassoEl, el.nextSibling);
      } else {
        el.parentNode.insertBefore(dragPassoEl, el);
      }
      renumberPassos();
      debouncePreview();
    });
  }

  function addPasso(data) {
    var list = document.getElementById('cust-passos-list');
    list.appendChild(createPassoItem(data));
    renumberPassos();
    debouncePreview();
  }

  function resetWizard() {
    currentStep = 1;
    passoCounter = 0;
    document.getElementById('cust-titulo').value = '';
    document.getElementById('cust-descricao').innerHTML = '';
    document.getElementById('cust-passos-list').innerHTML = '';
    showStep(1);
    renderSavedFlows();
  }

  function openModal(options) {
    options = options || {};
    pendingCustomizacaoId = options.customizacaoId || null;
    resetWizard();
    if (options.titulo) {
      document.getElementById('cust-titulo').value = options.titulo;
    }
    if (!options.customizacaoId) closeFabMenu();
    u().openModal('modal-customizacao');
    u().applyIcons();
    addPasso({ titulo: '', emoji: '1️⃣' });
    setTimeout(function() {
      document.getElementById('cust-titulo').focus();
    }, 100);
  }

  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    var mime = parts[0].match(/:(.*?);/);
    mime = mime ? mime[1] : 'image/png';
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function uploadDataUrl(dataUrl) {
    var blob = dataUrlToBlob(dataUrl);
    if (!blob) return Promise.reject(new Error('Imagem inválida'));
    var ext = blob.type.indexOf('jpeg') >= 0 ? '.jpg' : blob.type.indexOf('gif') >= 0 ? '.gif' : '.png';
    var fd = new FormData();
    fd.append('imagem', blob, 'inline' + ext);
    return fetch('/api/customizacao/upload-imagem', { method: 'POST', body: fd })
      .then(function(r) { return r.json(); })
      .then(function(res) {
        if (res.error) throw new Error(res.error);
        return '/uploads/' + res.path.replace(/^\/+/, '');
      });
  }

  function replaceDataUrlsInHtml(html) {
    var re = /src="(data:image\/[^"]+)"/g;
    var matches = [];
    var m;
    while ((m = re.exec(html)) !== null) {
      matches.push(m[1]);
    }
    if (!matches.length) return Promise.resolve(html);

    var chain = Promise.resolve(html);
    matches.forEach(function(dataUrl) {
      chain = chain.then(function(current) {
        return uploadDataUrl(dataUrl).then(function(uploaded) {
          return current.split(dataUrl).join(uploaded);
        });
      });
    });
    return chain;
  }

  function stripDataUrls(html) {
    return String(html || '').replace(/src=["']data:image[^"']+["']/gi, '');
  }

  function normalizeExportData(data) {
    return {
      titulo: String(data.titulo || '').trim(),
      descricaoHtml: normalizeHtmlForExport(stripDataUrls(data.descricaoHtml || '')),
      passos: (data.passos || []).map(function(p) {
        var imagem = p.imagem || '';
        if (imagem.indexOf('/uploads/') === 0) {
          imagem = imagem.replace(/^\/uploads\//, '');
        }
        return {
          titulo: p.titulo,
          descricaoHtml: normalizeHtmlForExport(stripDataUrls(p.descricaoHtml || '')),
          emoji: p.emoji,
          cor: p.cor,
          imagem: imagem,
          tipo: p.tipo || ''
        };
      })
    };
  }

  function buildTemplateButtons() {
    var container = document.getElementById('cust-template-btns');
    if (!container || container.dataset.built) return;
    container.dataset.built = '1';
    PASSO_TEMPLATES.forEach(function(tpl) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cust-template-btn';
      btn.textContent = tpl.label;
      btn.addEventListener('click', function() {
        addPasso(tpl);
        u().showToast('Passo "' + tpl.titulo + '" adicionado');
      });
      container.appendChild(btn);
    });
  }

  function getSavedFlows() {
    try {
      var raw = localStorage.getItem(SAVED_FLOWS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function setSavedFlows(list) {
    localStorage.setItem(SAVED_FLOWS_KEY, JSON.stringify(list.slice(0, MAX_SAVED_FLOWS)));
  }

  function renderSavedFlows() {
    var container = document.getElementById('cust-saved-list');
    if (!container) return;
    var flows = getSavedFlows();

    if (!flows.length) {
      container.innerHTML = '<p class="cust-saved-empty">Nenhum fluxo salvo ainda — monte os passos e clique em Salvar</p>';
      return;
    }

    container.innerHTML = flows.map(function(flow) {
      var date = flow.createdAt ? new Date(flow.createdAt).toLocaleDateString('pt-BR') : '';
      return '<div class="cust-saved-item" data-id="' + u().escapeAttr(flow.id) + '">' +
        '<div class="cust-saved-info">' +
          '<strong>' + escapeHtml(flow.name) + '</strong>' +
          '<span>' + (flow.passos ? flow.passos.length : 0) + ' passos · ' + date + '</span>' +
        '</div>' +
        '<div class="cust-saved-actions">' +
          '<button type="button" class="btn btn-primary btn-sm cust-load-flow" data-id="' + u().escapeAttr(flow.id) + '">Carregar</button>' +
          '<button type="button" class="icon-btn cust-del-flow" data-id="' + u().escapeAttr(flow.id) + '" title="Excluir">' + u().ICONS.trash + '</button>' +
        '</div>' +
      '</div>';
    }).join('');

    container.querySelectorAll('.cust-load-flow').forEach(function(btn) {
      btn.addEventListener('click', function() {
        loadSavedFlow(btn.getAttribute('data-id'));
      });
    });

    container.querySelectorAll('.cust-del-flow').forEach(function(btn) {
      btn.addEventListener('click', function() {
        deleteSavedFlow(btn.getAttribute('data-id'));
      });
    });

    u().applyIcons();
  }

  function saveCurrentFlow() {
    var passos = getPassosData();
    if (!passos.length) {
      u().showToast('Adicione passos antes de salvar o fluxo', true);
      return;
    }

    var defaultName = getTitulo() ? 'Fluxo — ' + getTitulo() : 'Fluxo ' + new Date().toLocaleDateString('pt-BR');
    var name = window.prompt('Nome do fluxo salvo:', defaultName);
    if (!name || !name.trim()) return;

    var flows = getSavedFlows();
    flows.unshift({
      id: 'flow_' + Date.now(),
      name: name.trim(),
      passos: passos.map(function(p) {
        return {
          titulo: p.titulo,
          descricaoHtml: p.descricaoHtml,
          emoji: p.emoji,
          cor: p.cor,
          imagem: p.imagem,
          tipo: p.tipo || ''
        };
      }),
      createdAt: new Date().toISOString()
    });
    setSavedFlows(flows);
    renderSavedFlows();
    u().showToast('Fluxo "' + name.trim() + '" salvo!');
  }

  function loadSavedFlow(id) {
    var flow = getSavedFlows().filter(function(f) { return f.id === id; })[0];
    if (!flow) return;

    if (getPassosData().length && !window.confirm('Substituir os passos atuais pelo fluxo "' + flow.name + '"?')) {
      return;
    }

    document.getElementById('cust-passos-list').innerHTML = '';
    passoCounter = 0;
    (flow.passos || []).forEach(function(p) {
      addPasso(p);
    });
    if (!flow.passos || !flow.passos.length) {
      addPasso({ titulo: '', emoji: '1️⃣' });
    }
    u().showToast('Fluxo "' + flow.name + '" carregado');
  }

  function deleteSavedFlow(id) {
    var flow = getSavedFlows().filter(function(f) { return f.id === id; })[0];
    if (!flow) return;
    if (!window.confirm('Excluir o fluxo "' + flow.name + '"?')) return;
    setSavedFlows(getSavedFlows().filter(function(f) { return f.id !== id; }));
    renderSavedFlows();
    u().showToast('Fluxo excluído');
  }

  function prepareDataForExport(data) {
    return replaceDataUrlsInHtml(data.descricaoHtml || '').then(function(descricaoHtml) {
      var passos = data.passos || [];
      var chain = Promise.resolve(passos.map(function(p) {
        return {
          titulo: p.titulo,
          descricaoHtml: p.descricaoHtml,
          emoji: p.emoji,
          cor: p.cor,
          imagem: p.imagem,
          tipo: p.tipo || ''
        };
      }));

      passos.forEach(function(p, idx) {
        chain = chain.then(function(list) {
          return replaceDataUrlsInHtml(p.descricaoHtml || '').then(function(cleanDesc) {
            list[idx].descricaoHtml = cleanDesc;
            if (p.imagem && p.imagem.indexOf('data:') === 0) {
              return uploadDataUrl(p.imagem).then(function(url) {
                list[idx].imagem = url.replace(/^\/uploads\//, '');
                return list;
              });
            }
            return list;
          });
        });
      });

      return chain.then(function(cleanPassos) {
        return normalizeExportData({
          titulo: data.titulo,
          descricaoHtml: descricaoHtml,
          passos: cleanPassos
        });
      });
    });
  }

  function downloadDocx() {
    if (!validateStep(3)) return;
    var btn = document.getElementById('cust-btn-download');
    btn.disabled = true;
    prepareDataForExport(collectData()).then(function(data) {
      return fetch('/api/customizacao/export/docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    }).then(function(r) {
      if (!r.ok) return r.json().then(function(e) { throw new Error(e.error); });
      return r.blob();
    }).then(function(blob) {
      var nome = 'CUSTOMIZAÇÃO _ ' + getTitulo().replace(/[\\/:*?"<>|]/g, '-');
      if (pendingCustomizacaoId && window.CustomizacoesApp && window.CustomizacoesApp.attachDocumento) {
        window.CustomizacoesApp.attachDocumento(pendingCustomizacaoId, blob, nome + '.docx');
        pendingCustomizacaoId = null;
        u().showToast('Documento vinculado ao card de customização!');
      } else {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = nome + '.docx';
        a.click();
        URL.revokeObjectURL(a.href);
        u().showToast('Documento DOCX baixado com o template padrão!');
      }
    }).catch(function(err) {
      u().showToast(err.message, true);
    }).then(function() {
      btn.disabled = false;
    });
  }

  function exportGoogleDoc() {
    if (!validateStep(3)) return;
    var btn = document.getElementById('cust-btn-export');
    btn.disabled = true;
    btn.textContent = 'Gerando...';
    prepareDataForExport(collectData())
      .then(function(data) {
        return u().request('/customizacao/export/google-doc', { method: 'POST', body: data });
      })
      .then(function(res) {
        u().showToast('Documento criado: ' + res.title);
        if (pendingCustomizacaoId && res.url) {
          return u().request('/customizacoes/' + pendingCustomizacaoId, {
            method: 'PUT',
            body: { documentoGoogleUrl: res.url }
          }).then(function(updated) {
            if (window.CustomizacoesApp && window.CustomizacoesApp.refresh) {
              window.CustomizacoesApp.refresh();
            }
            pendingCustomizacaoId = null;
            return res;
          });
        }
        if (res.url) window.open(res.url, '_blank');
        u().closeModal('modal-customizacao');
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() {
        btn.disabled = false;
        btn.textContent = 'Google Docs';
      });
  }

  function init() {
    buildEmojiPicker();
    buildTemplateButtons();
    renderSavedFlows();

    document.getElementById('fab-customizacao-doc').addEventListener('click', openModal);

    var saveFlowBtn = document.getElementById('cust-save-flow-btn');
    if (saveFlowBtn) saveFlowBtn.addEventListener('click', saveCurrentFlow);

    bindToolbar('cust-toolbar-desc', document.getElementById('cust-descricao'),
      'cust-color-desc', 'cust-emoji-desc', 'cust-img-desc', 'cust-img-desc-file');

    document.getElementById('cust-titulo').addEventListener('input', debouncePreview);

    document.getElementById('cust-btn-proximo').addEventListener('click', function() {
      if (!validateStep(currentStep)) return;
      showStep(currentStep + 1);
    });

    document.getElementById('cust-btn-voltar').addEventListener('click', function() {
      if (currentStep > 1) showStep(currentStep - 1);
    });

    document.getElementById('cust-add-passo').addEventListener('click', function() {
      addPasso({});
    });

    document.getElementById('cust-btn-download').addEventListener('click', downloadDocx);
    document.getElementById('cust-btn-export').addEventListener('click', exportGoogleDoc);

    document.querySelectorAll('.cust-step-indicator').forEach(function(el) {
      el.addEventListener('click', function() {
        var target = parseInt(el.getAttribute('data-step'), 10);
        if (target === currentStep) return;
        if (target < currentStep) {
          showStep(target);
          return;
        }
        for (var s = currentStep; s < target; s++) {
          if (!validateStep(s)) return;
        }
        showStep(target);
      });
    });
  }

  window.CustomizacaoDocApp = { init: init, open: openModal };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
