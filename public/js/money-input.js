(function(global) {
  'use strict';

  function digitsOnly(str) {
    return String(str || '').replace(/\D/g, '');
  }

  function formatBRLFromCents(cents) {
    var n = Math.max(0, parseInt(cents, 10) || 0);
    var reais = Math.floor(n / 100);
    var centavos = n % 100;
    var str = reais.toLocaleString('pt-BR');
    return 'R$ ' + str + ',' + String(centavos).padStart(2, '0');
  }

  function parseBRL(str) {
    var digits = digitsOnly(str);
    if (!digits) return 0;
    return parseInt(digits, 10) / 100;
  }

  function formatNumber(n) {
    return formatBRLFromCents(Math.round((Number(n) || 0) * 100));
  }

  function bindMoneyInput(el) {
    if (!el || el._moneyBound) return;
    el._moneyBound = true;
    el.setAttribute('inputmode', 'decimal');
    el.setAttribute('autocomplete', 'off');
    el.classList.add('input-money');

    el.addEventListener('focus', function() {
      setTimeout(function() { el.select(); }, 0);
    });

    el.addEventListener('input', function() {
      var digits = digitsOnly(el.value);
      if (!digits) {
        el.value = '';
        return;
      }
      el.value = formatBRLFromCents(digits);
      el.dispatchEvent(new CustomEvent('money-change', { bubbles: true, detail: { value: parseBRL(el.value) } }));
    });

    el.addEventListener('blur', function() {
      if (!digitsOnly(el.value)) {
        el.value = 'R$ 0,00';
      }
    });
  }

  function bindAll(root) {
    (root || document).querySelectorAll('.input-money, [data-money]').forEach(bindMoneyInput);
  }

  function setValue(el, n) {
    if (!el) return;
    bindMoneyInput(el);
    el.value = formatNumber(n);
  }

  function getValue(el) {
    if (!el) return 0;
    return parseBRL(el.value);
  }

  global.MoneyInput = {
    bind: bindMoneyInput,
    bindAll: bindAll,
    format: formatNumber,
    parse: parseBRL,
    getValue: getValue,
    setValue: setValue
  };
})(window);
