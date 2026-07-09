(function() {
  'use strict';

  function u() {
    return window.MCUtils;
  }

  function run(endpoint, options) {
    options = options || {};
    if (options.confirm && !confirm(options.confirm)) {
      return Promise.resolve();
    }

    var btn = options.button;
    if (btn) btn.disabled = true;

    return u().request('/export/sheets/' + endpoint, {
      method: 'POST',
      body: options.body || {}
    }).then(function(res) {
      var msg = 'Planilha criada: ' + (res.title || endpoint);
      if (res.rows !== undefined) msg += ' (' + res.rows + ' linhas)';
      u().showToast(msg);
      if (res.url) window.open(res.url, '_blank');
      return res;
    }).catch(function(err) {
      u().showToast(err.message, true);
    }).then(function(res) {
      if (btn) btn.disabled = false;
      return res;
    });
  }

  function exportComandos(btn) {
    return run('comandos', { button: btn });
  }

  function exportAcessos(btn) {
    return run('acessos', {
      button: btn,
      confirm: 'Exportar acessos para o Google Sheets?\n\nAs senhas NÃO serão incluídas na planilha.'
    });
  }

  function exportTarefas(btn) {
    return run('tarefas', { button: btn });
  }

  function exportDashboard(btn) {
    var mesEl = document.getElementById('dash-mes');
    var anoEl = document.getElementById('dash-ano');
    return run('dashboard', {
      button: btn,
      body: {
        mes: mesEl ? parseInt(mesEl.value, 10) : undefined,
        ano: anoEl ? parseInt(anoEl.value, 10) : undefined
      }
    });
  }

  function bindButtons() {
    var map = [
      ['btn-export-sheets-comandos', exportComandos],
      ['btn-export-sheets-acessos', exportAcessos],
      ['btn-export-sheets-tarefas', exportTarefas],
      ['btn-export-sheets-dashboard', exportDashboard]
    ];

    map.forEach(function(item) {
      var el = document.getElementById(item[0]);
      if (el) {
        el.addEventListener('click', function() {
          item[1](el);
        });
      }
    });
  }

  window.SheetsExport = {
    run: run,
    exportComandos: exportComandos,
    exportAcessos: exportAcessos,
    exportTarefas: exportTarefas,
    exportDashboard: exportDashboard,
    init: bindButtons
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindButtons);
  } else {
    bindButtons();
  }
})();
