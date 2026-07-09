(function() {
  'use strict';

  var selectedSistema = null;
  var preparedData = null;
  var isSubmitting = false;
  var pendingEmail = null;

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

  function hideAllSteps() {
    document.getElementById('base-download-step-sistema').classList.add('hidden');
    document.getElementById('base-download-step-email').classList.add('hidden');
    document.getElementById('base-download-step-resultado').classList.add('hidden');
  }

  function resetModal() {
    selectedSistema = null;
    preparedData = null;
    isSubmitting = false;

    hideAllSteps();
    document.getElementById('base-download-step-sistema').classList.remove('hidden');
    document.getElementById('base-download-email').value = '';
    document.getElementById('base-download-info').innerHTML = '';

    var confirmar = document.getElementById('base-download-confirmar');
    confirmar.disabled = false;
    confirmar.textContent = 'Confirmar';

    var executar = document.getElementById('base-download-executar');
    executar.disabled = false;
    executar.textContent = 'Executar no terminal';
  }

  function openModal() {
    resetModal();
    u().openModal('modal-baixar-base');
    closeFabMenu();
  }

  function openForPartner(email) {
    resetModal();
    pendingEmail = email || '';
    u().openModal('modal-baixar-base');
  }

  function showEmailStep(sistema) {
    selectedSistema = sistema;
    var label = sistema === 'vendaerp' ? 'vendaERP' : 'eSaaS';

    hideAllSteps();
    document.getElementById('base-download-sistema-label').textContent = label;
    document.getElementById('base-download-step-email').classList.remove('hidden');

    if (pendingEmail) {
      document.getElementById('base-download-email').value = pendingEmail;
      pendingEmail = null;
    }

    document.getElementById('base-download-email').focus();
  }

  function renderResult(data) {
    preparedData = data;
    document.getElementById('base-download-info').innerHTML =
      '<strong>DB Server:</strong> wl' + data.dbserver +
      ' &nbsp;|&nbsp; <strong>Base ID:</strong> ' + u().escapeHtml(data.baseId) +
      '<br><code class="base-download-cmd" id="base-download-cmd-text">' + u().formatMultiline(data.comando) + '</code>';

    hideAllSteps();
    document.getElementById('base-download-step-resultado').classList.remove('hidden');
    u().applyIcons();
  }

  function confirmDownload() {
    if (isSubmitting || !selectedSistema) return;

    var email = document.getElementById('base-download-email').value.trim();
    if (!email) {
      u().showToast('Informe o e-mail do parceiro/cliente', true);
      return;
    }

    var confirmar = document.getElementById('base-download-confirmar');
    isSubmitting = true;
    confirmar.disabled = true;
    confirmar.textContent = 'Gerando...';

    u().request('/base-download/preview', {
      method: 'POST',
      body: {
        sistema: selectedSistema,
        email: email
      }
    }).then(function(res) {
      renderResult(res.data);
      u().showToast('Comando gerado');
      confirmar.disabled = false;
      confirmar.textContent = 'Confirmar';
      isSubmitting = false;
    }).catch(function(err) {
      u().showToast(err.message, true);
      confirmar.disabled = false;
      confirmar.textContent = 'Confirmar';
      isSubmitting = false;
    });
  }

  function copyCommand() {
    if (!preparedData || !preparedData.comando) return;
    u().copyToClipboard(preparedData.comando);
  }

  function executeCommand() {
    if (!preparedData || !selectedSistema || isSubmitting) return;

    var executar = document.getElementById('base-download-executar');
    isSubmitting = true;
    executar.disabled = true;
    executar.textContent = 'Abrindo terminal...';

    u().request('/base-download/execute', {
      method: 'POST',
      body: {
        sistema: selectedSistema,
        email: preparedData.email
      }
    }).then(function() {
      u().showToast('Terminal aberto com o comando');
      executar.disabled = false;
      executar.textContent = 'Executar no terminal';
      isSubmitting = false;
    }).catch(function(err) {
      u().showToast(err.message, true);
      executar.disabled = false;
      executar.textContent = 'Executar no terminal';
      isSubmitting = false;
    });
  }

  function init() {
    var fabBtn = document.getElementById('fab-baixar-base');
    if (fabBtn) {
      fabBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        openModal();
      });
    }

    document.querySelectorAll('.base-sistema-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        showEmailStep(btn.getAttribute('data-sistema'));
      });
    });

    document.getElementById('base-download-voltar').addEventListener('click', function() {
      hideAllSteps();
      document.getElementById('base-download-step-sistema').classList.remove('hidden');
      selectedSistema = null;
    });

    document.getElementById('base-download-voltar-resultado').addEventListener('click', function() {
      hideAllSteps();
      document.getElementById('base-download-step-email').classList.remove('hidden');
      preparedData = null;
    });

    document.getElementById('base-download-confirmar').addEventListener('click', confirmDownload);
    document.getElementById('base-download-copiar').addEventListener('click', copyCommand);
    document.getElementById('base-download-executar').addEventListener('click', executeCommand);

    document.getElementById('base-download-email').addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmDownload();
      }
    });

    document.getElementById('modal-baixar-base').addEventListener('click', function(e) {
      if (e.target.classList.contains('modal-close')) {
        resetModal();
      }
    });
  }

  window.BaseDownloadApp = { init: init, openForPartner: openForPartner };
})();
