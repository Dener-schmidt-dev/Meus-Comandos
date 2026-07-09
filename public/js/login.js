(function() {
  'use strict';

  var ICON_PATHS = {
    logo: '<polyline points="4 17 10 11 14 15 20 9"/><rect x="3" y="3" width="18" height="18" rx="3"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
    arrow: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'
  };

  function icon(name, size) {
    size = size || 20;
    var inner = ICON_PATHS[name];
    if (!inner) return '';
    return '<svg class="mc-icon" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }

  function applyIcons() {
    document.querySelectorAll('[data-icon]').forEach(function(el) {
      var name = el.getAttribute('data-icon');
      var size = parseInt(el.getAttribute('data-icon-size'), 10) || 20;
      el.innerHTML = icon(name, size);
    });
  }

  if (localStorage.getItem('mc_session')) {
    window.location.href = '/';
  }

  document.addEventListener('DOMContentLoaded', function() {
    applyIcons();

    var form = document.getElementById('login-form');
    var usuarioInput = document.getElementById('login-usuario');
    var senhaInput = document.getElementById('login-senha');
    var errorEl = document.getElementById('login-error');
    var submitBtn = document.getElementById('login-submit');
    var togglePw = document.getElementById('login-toggle-pw');

    togglePw.addEventListener('click', function() {
      var iconEl = togglePw.querySelector('[data-icon]');
      senhaInput.type = senhaInput.type === 'password' ? 'text' : 'password';
      if (iconEl) {
        iconEl.setAttribute('data-icon', senhaInput.type === 'password' ? 'eye' : 'eyeOff');
        iconEl.innerHTML = icon(iconEl.getAttribute('data-icon'), 18);
      }
    });

    form.addEventListener('submit', function(e) {
      e.preventDefault();
      errorEl.classList.add('hidden');

      var usuario = usuarioInput.value.trim();
      var senha = senhaInput.value;

      if (!usuario || !senha) {
        errorEl.textContent = 'Preencha usuário e senha.';
        errorEl.classList.remove('hidden');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.querySelector('span').textContent = 'Entrando...';

      fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: usuario, senha: senha })
      })
        .then(function(res) {
          return res.json().then(function(data) {
            return { ok: res.ok, data: data };
          });
        })
        .then(function(result) {
          if (!result.ok) {
            throw new Error(result.data.error || 'Usuário ou senha incorretos');
          }
          localStorage.setItem('mc_session', JSON.stringify({
            usuario: result.data.usuario,
            loginAt: new Date().toISOString()
          }));
          window.location.href = '/';
        })
        .catch(function(err) {
          errorEl.textContent = err.message || 'Não foi possível entrar. Verifique se o servidor está rodando.';
          errorEl.classList.remove('hidden');
          submitBtn.disabled = false;
          submitBtn.querySelector('span').textContent = 'Entrar';
        });
    });
  });
})();
