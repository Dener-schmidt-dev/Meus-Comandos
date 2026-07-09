(function() {
  'use strict';

  function u() {
    return window.MCUtils;
  }

  function exportPasso(id, btn) {
    if (!id) {
      u().showToast('Nenhum passo a passo selecionado', true);
      return Promise.resolve();
    }

    if (btn) btn.disabled = true;

    return u().request('/passos/' + id + '/export/google-doc', { method: 'POST' })
      .then(function(res) {
        u().showToast('Documento criado: ' + (res.title || 'Passo a passo'));
        if (res.url) window.open(res.url, '_blank');
        return res;
      })
      .catch(function(err) {
        u().showToast(err.message, true);
      })
      .then(function(res) {
        if (btn) btn.disabled = false;
        return res;
      });
  }

  function exportRunbook(btn) {
    var categoriaEl = document.getElementById('filter-categoria');
    var categoria = categoriaEl ? categoriaEl.value : '';
    var label = categoria
      ? (categoriaEl.options[categoriaEl.selectedIndex].text || 'categoria')
      : 'todas as categorias';

    if (!confirm('Gerar runbook no Google Docs para ' + label + '?')) {
      return Promise.resolve();
    }

    if (btn) btn.disabled = true;

    var path = '/commands/export/runbook';
    if (categoria) path += '?categoria=' + encodeURIComponent(categoria);

    return u().request(path, { method: 'POST' })
      .then(function(res) {
        u().showToast('Runbook criado: ' + (res.title || 'Runbook'));
        if (res.url) window.open(res.url, '_blank');
        return res;
      })
      .catch(function(err) {
        u().showToast(err.message, true);
      })
      .then(function(res) {
        if (btn) btn.disabled = false;
        return res;
      });
  }

  function bindButtons() {
    var runbookBtn = document.getElementById('btn-export-runbook');
    if (runbookBtn) {
      runbookBtn.addEventListener('click', function() {
        exportRunbook(runbookBtn);
      });
    }

    var passoBtn = document.getElementById('passo-view-export-docs');
    if (passoBtn) {
      passoBtn.addEventListener('click', function() {
        var view = window.PassoAPassoApp && window.PassoAPassoApp.getCurrentView
          ? window.PassoAPassoApp.getCurrentView()
          : null;
        exportPasso(view && view._id, passoBtn);
      });
    }
  }

  window.DocsExport = {
    exportPasso: exportPasso,
    exportRunbook: exportRunbook,
    init: bindButtons
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindButtons);
  } else {
    bindButtons();
  }
})();
