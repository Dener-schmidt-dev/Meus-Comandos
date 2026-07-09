(function() {
  'use strict';

  var STORAGE_KEY = 'mc-theme';

  function getTheme() {
    var stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
    return 'dark';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEY, theme);

    var iconEl = document.getElementById('theme-toggle-icon');
    var labelEl = document.getElementById('theme-toggle-label');
    var btn = document.getElementById('btn-theme-toggle');

    if (iconEl) {
      iconEl.setAttribute('data-icon', theme === 'dark' ? 'sun' : 'moon');
      if (window.MCUtils && window.MCUtils.applyIcons) {
        window.MCUtils.applyIcons();
      }
    }
    if (labelEl) {
      labelEl.textContent = theme === 'dark' ? 'Tema claro' : 'Tema escuro';
    }
    if (btn) {
      btn.title = theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro';
    }
  }

  function toggleTheme() {
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
  }

  function init() {
    applyTheme(getTheme());
    var btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        toggleTheme();
      });
    }
  }

  window.ThemeApp = { init: init, toggle: toggleTheme, get: getTheme, apply: applyTheme };
})();
