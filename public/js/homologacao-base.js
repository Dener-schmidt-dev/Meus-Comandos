(function() {
  'use strict';

  var preparedData = null;
  var isSubmitting = false;
  var EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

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
    document.getElementById('homolog-step-vpn').classList.add('hidden');
    document.getElementById('homolog-step-email').classList.add('hidden');
    document.getElementById('homolog-step-resultado').classList.add('hidden');
  }

  function clearEmailValidation() {
    var input = document.getElementById('homolog-email');
    var hint = document.getElementById('homolog-email-hint');
    input.classList.remove('input-invalid');
    if (hint) {
      hint.textContent = '';
      hint.classList.add('hidden');
    }
  }

  function setEmailInvalid(message) {
    var input = document.getElementById('homolog-email');
    var hint = document.getElementById('homolog-email-hint');
    input.classList.add('input-invalid');
    if (hint) {
      hint.textContent = message;
      hint.classList.remove('hidden');
    }
  }

  function isValidEmail(value) {
    return EMAIL_RE.test(String(value || '').trim());
  }

  function resetModal() {
    preparedData = null;
    isSubmitting = false;
    hideAllSteps();
    document.getElementById('homolog-step-vpn').classList.remove('hidden');
    document.getElementById('homolog-email').value = '';
    document.getElementById('homolog-info').innerHTML = '';
    clearEmailValidation();

    var confirmar = document.getElementById('homolog-confirmar');
    confirmar.disabled = false;
    confirmar.textContent = 'Gerar comando';

    var executar = document.getElementById('homolog-executar');
    executar.disabled = false;
    executar.textContent = 'Executar no terminal';
  }

  function openModal() {
    resetModal();
    u().openModal('modal-homolog-base');
    closeFabMenu();
    u().applyIcons();
  }

  function showEmailStep() {
    hideAllSteps();
    document.getElementById('homolog-step-email').classList.remove('hidden');
    document.getElementById('homolog-email').focus();
  }

  function renderResult(data) {
    preparedData = data;
    document.getElementById('homolog-info').innerHTML =
      '<strong>Servidor origem:</strong> wl' + data.dbserver +
      ' &nbsp;|&nbsp; <strong>Base ID:</strong> ' + u().escapeHtml(data.baseId) +
      ' &nbsp;|&nbsp; <strong>Destino:</strong> ' + u().escapeHtml(data.destino) +
      '<br><code class="base-download-cmd" id="homolog-cmd-text">' + u().formatMultiline(data.comando) + '</code>';

    hideAllSteps();
    document.getElementById('homolog-step-resultado').classList.remove('hidden');
    u().applyIcons();
  }

  function confirmHomolog() {
    if (isSubmitting) return;

    var email = document.getElementById('homolog-email').value.trim().toLowerCase();
    clearEmailValidation();

    if (!email) {
      setEmailInvalid('Informe o e-mail do parceiro.');
      u().showToast('Informe o e-mail do parceiro', true);
      return;
    }

    if (!isValidEmail(email)) {
      setEmailInvalid('E-mail inválido. Use o formato nome@empresa.com.br');
      u().showToast('E-mail inválido', true);
      return;
    }

    var confirmar = document.getElementById('homolog-confirmar');
    isSubmitting = true;
    confirmar.disabled = true;
    confirmar.textContent = 'Consultando MongoDB...';

    u().request('/homologacao-base/preview', {
      method: 'POST',
      body: { email: email }
    }).then(function(res) {
      renderResult(res.data);
      u().showToast('Comando gerado');
      confirmar.disabled = false;
      confirmar.textContent = 'Gerar comando';
      isSubmitting = false;
    }).catch(function(err) {
      if (err.message && err.message.indexOf('não encontrado') >= 0) {
        setEmailInvalid('E-mail não encontrado em BaseSistemaWL / ASPNETUsers');
      }
      u().showToast(err.message, true);
      confirmar.disabled = false;
      confirmar.textContent = 'Gerar comando';
      isSubmitting = false;
    });
  }

  function copyCommand() {
    if (!preparedData || !preparedData.comando) return;
    u().copyToClipboard(preparedData.comando);
  }

  function executeCommand() {
    if (!preparedData || isSubmitting) return;

    var executar = document.getElementById('homolog-executar');
    isSubmitting = true;
    executar.disabled = true;
    executar.textContent = 'Abrindo terminal...';

    u().request('/homologacao-base/execute', {
      method: 'POST',
      body: { email: preparedData.email }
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
    var fabBtn = document.getElementById('fab-homolog-base');
    if (fabBtn) {
      fabBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        openModal();
      });
    }

    document.getElementById('homolog-vpn-continuar').addEventListener('click', showEmailStep);

    document.getElementById('homolog-voltar-email').addEventListener('click', function() {
      hideAllSteps();
      document.getElementById('homolog-step-vpn').classList.remove('hidden');
      clearEmailValidation();
    });

    document.getElementById('homolog-voltar-resultado').addEventListener('click', function() {
      hideAllSteps();
      document.getElementById('homolog-step-email').classList.remove('hidden');
      preparedData = null;
    });

    document.getElementById('homolog-confirmar').addEventListener('click', confirmHomolog);
    document.getElementById('homolog-copiar').addEventListener('click', copyCommand);
    document.getElementById('homolog-executar').addEventListener('click', executeCommand);

    var emailInput = document.getElementById('homolog-email');
    emailInput.addEventListener('input', function() {
      emailInput.value = emailInput.value.trim().toLowerCase();
      if (isValidEmail(emailInput.value) || !emailInput.value) {
        clearEmailValidation();
      }
    });

    emailInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmHomolog();
      }
    });

    document.getElementById('modal-homolog-base').addEventListener('click', function(e) {
      if (e.target.classList.contains('modal-close')) {
        resetModal();
      }
    });
  }

  window.HomologacaoBaseApp = { init: init };
})();
