(function() {
  'use strict';

  var MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var MESES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  var CORES = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];

  var contasCache = [];
  var configCache = null;
  var currentContaId = null;
  var currentContaMeta = null;
  var currentTab = 'cards';
  var saveTimers = {};
  var dashMesSelecionado = null;

  function u() { return window.MCUtils; }
  function money() { return window.MoneyInput; }

  function formatMoney(n) {
    return money().format(n);
  }

  function escapeHtml(s) {
    return u().escapeHtml(s);
  }

  function nowMesAno() {
    var d = new Date();
    return { mes: d.getMonth() + 1, ano: d.getFullYear() };
  }

  function mesLabelCurto(mes, ano) {
    return MESES_CURTOS[mes - 1] + '/' + String(ano).slice(-2);
  }

  function loadContas() {
    return u().request('/contas').then(function(data) {
      contasCache = data || [];
      return contasCache;
    });
  }

  function loadConfig() {
    return u().request('/contas/config').then(function(data) {
      configCache = data;
      return configCache;
    });
  }

  function calcTotalsFromRows(recorrente, rows) {
    var totalPago = 0;
    var somaValores = 0;
    var countValores = 0;

    rows.forEach(function(row) {
      var input = row.querySelector('.conta-valor-input');
      var valor = money().getValue(input);
      var pago = row.querySelector('.conta-pago-check').checked;
      somaValores += valor;
      countValores++;
      if (pago) totalPago += valor;
    });

    somaValores = Math.round(somaValores * 100) / 100;
    var valorTotal = recorrente ? (currentContaMeta && currentContaMeta.valorTotal) || somaValores : somaValores;
    var restante = recorrente ? null : Math.max(0, somaValores - totalPago);
    var mensal = countValores > 0 ? somaValores / countValores : 0;

    return {
      valorTotal: Math.round(valorTotal * 100) / 100,
      totalPago: Math.round(totalPago * 100) / 100,
      saldoRestante: restante == null ? null : Math.round(restante * 100) / 100,
      valorMensal: Math.round(mensal * 100) / 100
    };
  }

  function updateModalTotals(animate) {
    if (!currentContaMeta) return;
    var tbody = document.getElementById('conta-pagamentos-body');
    if (!tbody) return;

    var rows = Array.prototype.slice.call(tbody.querySelectorAll('tr'));
    var totals = calcTotalsFromRows(currentContaMeta.recorrente, rows);

    var elTotal = document.getElementById('conta-modal-total');
    var elPago = document.getElementById('conta-modal-pago');
    var elRest = document.getElementById('conta-modal-restante');
    var elMensal = document.getElementById('conta-modal-mensal');

    if (elTotal) {
      elTotal.textContent = currentContaMeta.recorrente
        ? 'Recorrente'
        : formatMoney(totals.valorTotal);
    }
    elPago.textContent = formatMoney(totals.totalPago);
    elRest.textContent = currentContaMeta.recorrente ? 'Recorrente' : formatMoney(totals.saldoRestante);
    elMensal.textContent = formatMoney(totals.valorMensal);

    if (animate) {
      [elPago, elRest, elMensal].forEach(function(el) {
        el.classList.add('updated');
        setTimeout(function() { el.classList.remove('updated'); }, 300);
      });
    }
  }

  function renderStats() {
    var totalRestante = contasCache.reduce(function(s, c) {
      if (c.recorrente || c.saldoRestante == null) return s;
      return s + (c.saldoRestante || 0);
    }, 0);
    var now = nowMesAno();
    var gastoMes = contasCache.reduce(function(s, c) {
      if (c.encerrada) return s;
      if (!c.recorrente && (c.saldoRestante || 0) <= 0) return s;
      var p = (c.pagamentos || []).find(function(x) {
        return x.mes === now.mes && x.ano === now.ano;
      });
      if (!p) return s;
      return s + Number(p.valor);
    }, 0);
    var pendenteMes = contasCache.reduce(function(s, c) {
      if (c.encerrada) return s;
      if (!c.recorrente && (c.saldoRestante || 0) <= 0) return s;
      var p = (c.pagamentos || []).find(function(x) {
        return x.mes === now.mes && x.ano === now.ano;
      });
      if (!p || p.pago) return s;
      return s + Number(p.valor);
    }, 0);

    document.getElementById('contas-stat-restante').textContent = formatMoney(totalRestante);
    document.getElementById('contas-stat-pendente').textContent = formatMoney(pendenteMes);
    document.getElementById('contas-stat-count').textContent = String(
      contasCache.filter(function(c) { return !c.encerrada; }).length
    );

    if (configCache) {
      var sobra = (Number(configCache.receitaMensal) || 0) -
        (Number(configCache.imposto) || 0) -
        (Number(configCache.contabilidade) || 0) - gastoMes;
      var elSobra = document.getElementById('contas-stat-sobra');
      elSobra.textContent = formatMoney(sobra);
      elSobra.className = 'contas-stat-value ' + (sobra >= 0 ? 'contas-stat-green' : 'contas-stat-red');
    }
  }

  function renderCards() {
    var grid = document.getElementById('contas-grid');
    var empty = document.getElementById('contas-empty');
    if (!grid) return;

    var ativas = contasCache.filter(function(c) { return !c.encerrada; });
    if (!ativas.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    var now = nowMesAno();

    grid.innerHTML = ativas.map(function(c) {
      var pct = (!c.recorrente && c.valorTotal > 0)
        ? Math.round(((c.totalPago || 0) / c.valorTotal) * 100)
        : 0;
      var p = (c.pagamentos || []).find(function(x) {
        return x.mes === now.mes && x.ano === now.ano;
      });
      var mesPendente = (c.recorrente || (c.saldoRestante || 0) > 0) && !(p && p.pago);
      var badge = c.recorrente
        ? '<span class="conta-card-badge">Recorrente</span>'
        : ((c.saldoRestante || 0) <= 0
          ? '<span class="conta-card-badge">Quitada</span>'
          : (mesPendente
            ? '<span class="conta-card-badge pending">Pendente</span>'
            : '<span class="conta-card-badge">Em dia</span>'));

      var restanteTxt = c.recorrente ? formatMoney(c.valorMensalEfetivo) + '/mês' : formatMoney(c.saldoRestante);

      return '<article class="conta-card" data-id="' + c._id + '" style="--conta-cor:' + escapeHtml(c.cor || '#3b82f6') + '">' +
        '<div class="conta-card-name">' + escapeHtml(c.nome) + '</div>' +
        '<div class="conta-card-row"><span>' + (c.recorrente ? 'Mensal' : 'Restante') + '</span><strong>' + restanteTxt + '</strong></div>' +
        (!c.recorrente ? '<div class="conta-card-progress"><div class="conta-card-progress-bar" style="width:' + pct + '%;background:' + escapeHtml(c.cor || '#3b82f6') + '"></div></div>' : '') +
        badge +
        '</article>';
    }).join('');

    grid.querySelectorAll('.conta-card').forEach(function(card) {
      card.addEventListener('click', function() {
        openContaModal(card.getAttribute('data-id'));
      });
    });
  }

  function renderPagamentosRows(conta) {
    var tbody = document.getElementById('conta-pagamentos-body');
    if (!tbody) return;
    tbody.innerHTML = (conta.pagamentos || []).map(function(p) {
      var cls = p.pago ? 'pago' : '';
      return '<tr class="' + cls + '" data-mes="' + p.mes + '" data-ano="' + p.ano + '">' +
        '<td>' + mesLabelCurto(p.mes, p.ano) + '</td>' +
        '<td><input type="text" class="conta-valor-input input-money" data-money value="' + formatMoney(p.valor) + '"></td>' +
        '<td><input type="checkbox" class="conta-pago-check"' + (p.pago ? ' checked' : '') + '></td>' +
        '<td><button type="button" class="icon-btn conta-parcela-del" title="Excluir parcela">&times;</button></td>' +
        '</tr>';
    }).join('');
    money().bindAll(tbody);
    bindPagamentoEvents();
  }

  function openContaModal(id) {
    currentContaId = id;
    u().request('/contas/' + id).then(function(conta) {
      currentContaMeta = {
        valorTotal: conta.valorTotal,
        valorMensalPadrao: conta.valorMensalPadrao,
        recorrente: conta.recorrente
      };

      document.getElementById('conta-modal-title').textContent = conta.nome;
      document.getElementById('conta-modal-total').textContent = conta.recorrente
        ? 'Recorrente' : formatMoney(conta.valorTotal);
      document.getElementById('conta-modal-pago').textContent = formatMoney(conta.totalPago);
      document.getElementById('conta-modal-restante').textContent = conta.recorrente
        ? 'Recorrente' : formatMoney(conta.saldoRestante);
      document.getElementById('conta-modal-mensal').textContent = formatMoney(conta.valorMensalEfetivo);

      var btnEncerrar = document.getElementById('btn-conta-encerrar');
      if (btnEncerrar) {
        btnEncerrar.classList.toggle('hidden', !conta.recorrente || conta.encerrada);
      }

      renderPagamentosRows(conta);
      u().openModal('modal-conta');
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function bindPagamentoEvents() {
    var tbody = document.getElementById('conta-pagamentos-body');
    if (!tbody || !currentContaId) return;

    tbody.querySelectorAll('.conta-valor-input').forEach(function(input) {
      input.addEventListener('money-change', function() {
        updateModalTotals(true);
        scheduleSavePagamento(input.closest('tr'));
      });
      input.addEventListener('change', function() {
        savePagamento(input.closest('tr'));
      });
    });

    tbody.querySelectorAll('.conta-pago-check').forEach(function(check) {
      check.addEventListener('change', function() {
        var row = check.closest('tr');
        row.classList.toggle('pago', check.checked);
        updateModalTotals(true);
        savePagamento(row);
      });
    });

    tbody.querySelectorAll('.conta-parcela-del').forEach(function(btn) {
      btn.addEventListener('click', function() {
        deleteParcela(btn.closest('tr'));
      });
    });
  }

  function nextParcelaMesAno(rows) {
    var last = null;
    rows.forEach(function(row) {
      var mes = parseInt(row.getAttribute('data-mes'), 10);
      var ano = parseInt(row.getAttribute('data-ano'), 10);
      if (!last || ano > last.ano || (ano === last.ano && mes > last.mes)) {
        last = { mes: mes, ano: ano };
      }
    });
    if (!last) {
      var now = nowMesAno();
      return now;
    }
    var dt = new Date(last.ano, last.mes - 1, 1);
    dt.setMonth(dt.getMonth() + 1);
    return { mes: dt.getMonth() + 1, ano: dt.getFullYear() };
  }

  function addParcela() {
    if (!currentContaId) return;
    var tbody = document.getElementById('conta-pagamentos-body');
    var rows = Array.prototype.slice.call(tbody.querySelectorAll('tr'));
    var next = nextParcelaMesAno(rows);
    var valorPadrao = currentContaMeta && currentContaMeta.valorMensalPadrao
      ? currentContaMeta.valorMensalPadrao
      : 0;

    u().request('/contas/' + currentContaId + '/pagamentos', {
      method: 'POST',
      body: { mes: next.mes, ano: next.ano, valor: valorPadrao, pago: false }
    }).then(function(conta) {
      currentContaMeta.valorTotal = conta.valorTotal;
      renderPagamentosRows(conta);
      updateModalTotals(true);
      refreshContaCache(conta);
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function deleteParcela(row) {
    if (!currentContaId || !row) return;
    var mes = parseInt(row.getAttribute('data-mes'), 10);
    var ano = parseInt(row.getAttribute('data-ano'), 10);
    if (!confirm('Excluir a parcela de ' + mesLabelCurto(mes, ano) + '?')) return;

    u().request('/contas/' + currentContaId + '/pagamentos/' + ano + '/' + mes, {
      method: 'DELETE'
    }).then(function(conta) {
      currentContaMeta.valorTotal = conta.valorTotal;
      renderPagamentosRows(conta);
      updateModalTotals(true);
      refreshContaCache(conta);
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function refreshContaCache(conta) {
    var idx = contasCache.findIndex(function(c) { return c._id === currentContaId; });
    if (idx >= 0) contasCache[idx] = conta;
    renderStats();
    renderCards();
    if (currentTab === 'dashboard') renderCompactDashboard();
  }

  function scheduleSavePagamento(row) {
    if (!row) return;
    var key = row.getAttribute('data-ano') + '-' + row.getAttribute('data-mes');
    if (saveTimers[key]) clearTimeout(saveTimers[key]);
    saveTimers[key] = setTimeout(function() {
      savePagamento(row, true);
    }, 400);
  }

  function savePagamento(row, silent) {
    if (!currentContaId || !row) return;
    var mes = parseInt(row.getAttribute('data-mes'), 10);
    var ano = parseInt(row.getAttribute('data-ano'), 10);
    var valor = money().getValue(row.querySelector('.conta-valor-input'));
    var pago = row.querySelector('.conta-pago-check').checked;

    return u().request('/contas/' + currentContaId + '/pagamentos/' + ano + '/' + mes, {
      method: 'PUT',
      body: { valor: valor, pago: pago }
    }).then(function(conta) {
      currentContaMeta.valorTotal = conta.valorTotal;
      currentContaMeta.recorrente = conta.recorrente;
      document.getElementById('conta-modal-total').textContent = conta.recorrente
        ? 'Recorrente' : formatMoney(conta.valorTotal);
      updateModalTotals(false);
      refreshContaCache(conta);
    }).catch(function(err) {
      if (!silent) u().showToast(err.message, true);
    });
  }

  function toggleNovaContaRecorrente() {
    var chk = document.getElementById('nova-conta-recorrente');
    var wrapTotal = document.getElementById('nova-conta-total-wrap');
    var total = document.getElementById('nova-conta-total');
    var mensal = document.getElementById('nova-conta-mensal');
    if (!chk || !wrapTotal) return;
    var rec = chk.checked;
    wrapTotal.classList.toggle('hidden', rec);
    if (total) total.required = !rec;
    if (mensal) mensal.required = rec;
  }

  function openNovaContaModal() {
    document.getElementById('form-nova-conta').reset();
    document.getElementById('nova-conta-cor').value = '#3b82f6';
    document.getElementById('nova-conta-recorrente').checked = false;
    toggleNovaContaRecorrente();
    money().setValue(document.getElementById('nova-conta-total'), 0);
    money().setValue(document.getElementById('nova-conta-mensal'), 0);
    renderColorSwatches('nova-conta-cores', '#3b82f6', function(cor) {
      document.getElementById('nova-conta-cor').value = cor;
    });
    u().openModal('modal-nova-conta');
  }

  function renderColorSwatches(containerId, selected, onPick) {
    var el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = CORES.map(function(cor) {
      return '<button type="button" class="conta-color-swatch' + (cor === selected ? ' active' : '') + '" style="background:' + cor + '" data-cor="' + cor + '"></button>';
    }).join('');
    el.querySelectorAll('.conta-color-swatch').forEach(function(btn) {
      btn.addEventListener('click', function() {
        el.querySelectorAll('.conta-color-swatch').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        onPick(btn.getAttribute('data-cor'));
      });
    });
  }

  function saveNovaConta(e) {
    e.preventDefault();
    var nome = document.getElementById('nova-conta-nome').value.trim();
    var recorrente = document.getElementById('nova-conta-recorrente').checked;
    var valorTotal = money().getValue(document.getElementById('nova-conta-total'));
    var mensal = money().getValue(document.getElementById('nova-conta-mensal'));
    var cor = document.getElementById('nova-conta-cor').value || '#3b82f6';

    if (!nome) {
      u().showToast('Informe o nome da conta', true);
      return;
    }
    if (recorrente && mensal <= 0) {
      u().showToast('Informe a mensalidade', true);
      return;
    }

    u().request('/contas', {
      method: 'POST',
      body: {
        nome: nome,
        valorTotal: recorrente ? 0 : valorTotal,
        valorMensalPadrao: mensal,
        recorrente: recorrente,
        cor: cor
      }
    }).then(function() {
      u().closeModal('modal-nova-conta');
      u().showToast('Conta criada');
      refresh();
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function setResumoFeedback(msg, type) {
    var el = document.getElementById('contas-resumo-feedback');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'contas-resumo-feedback' + (type ? ' is-' + type : '');
    el.classList.toggle('hidden', !msg);
  }

  function openConfigModal() {
    loadConfig().then(function(cfg) {
      money().setValue(document.getElementById('contas-cfg-receita'), cfg.receitaMensal || 0);
      money().setValue(document.getElementById('contas-cfg-imposto'), cfg.imposto || 0);
      money().setValue(document.getElementById('contas-cfg-contabilidade'), cfg.contabilidade || 0);
      document.getElementById('contas-cfg-resumo-enabled').checked = cfg.resumoMensalEnabled !== false;
      document.getElementById('contas-cfg-resumo-dia').value = cfg.resumoMensalDia || 20;
      document.getElementById('contas-cfg-resumo-hora').value = cfg.resumoMensalHora || 8;
      setResumoFeedback('', null);
      u().openModal('modal-contas-config');
    });
  }

  function saveConfig(e) {
    e.preventDefault();
    u().request('/contas/config', {
      method: 'PUT',
      body: {
        receitaMensal: money().getValue(document.getElementById('contas-cfg-receita')),
        imposto: money().getValue(document.getElementById('contas-cfg-imposto')),
        contabilidade: money().getValue(document.getElementById('contas-cfg-contabilidade')),
        resumoMensalEnabled: document.getElementById('contas-cfg-resumo-enabled').checked,
        resumoMensalDia: parseInt(document.getElementById('contas-cfg-resumo-dia').value, 10) || 20,
        resumoMensalHora: parseInt(document.getElementById('contas-cfg-resumo-hora').value, 10) || 8
      }
    }).then(function() {
      u().closeModal('modal-contas-config');
      u().showToast('Configurações salvas');
      refresh();
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function deleteCurrentConta() {
    if (!currentContaId) return;
    if (!confirm('Excluir esta conta permanentemente?')) return;
    u().request('/contas/' + currentContaId, { method: 'DELETE' }).then(function() {
      u().closeModal('modal-conta');
      currentContaId = null;
      currentContaMeta = null;
      u().showToast('Conta excluída');
      refresh();
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function encerrarConta() {
    if (!currentContaId) return;
    if (!confirm('Encerrar esta conta recorrente? Ela não aparecerá mais nos resumos.')) return;
    u().request('/contas/' + currentContaId + '/encerrar', { method: 'PUT' }).then(function() {
      u().closeModal('modal-conta');
      currentContaId = null;
      u().showToast('Conta encerrada');
      refresh();
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function sendResumoWhatsapp() {
    var btn = document.getElementById('btn-contas-resumo-now');
    var btnLabel = btn ? btn.textContent : 'Enviar resumo agora';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Enviando...';
    }
    setResumoFeedback('Gerando imagem e enviando para o WhatsApp...', 'loading');

    u().request('/contas/resumo-whatsapp', { method: 'POST' })
      .then(function(result) {
        var msg = 'Resumo enviado com sucesso no WhatsApp!';
        if (result && result.modo === 'imagem-anexo') {
          msg = 'Resumo enviado com sucesso — imagem anexada no WhatsApp!';
        } else if (result && result.modo === 'imagem-link') {
          msg = 'Resumo enviado com sucesso — mensagem curta + link da imagem no WhatsApp!';
        } else if (result && result.modo === 'texto') {
          msg = 'Resumo enviado como texto no WhatsApp (imagem indisponível)';
        }
        setResumoFeedback(msg, 'success');
        u().showToast(msg, false, 5000);
      })
      .catch(function(err) {
        var errMsg = err.message || 'Falha ao enviar resumo';
        setResumoFeedback(errMsg, 'error');
        u().showToast(errMsg, true, 5000);
      })
      .finally(function() {
        if (btn) {
          btn.disabled = false;
          btn.textContent = btnLabel;
        }
      });
  }

  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.contas-tab').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-contas-tab') === tab);
    });
    document.getElementById('contas-view-cards').classList.toggle('hidden', tab !== 'cards');
    document.getElementById('contas-view-dashboard').classList.toggle('hidden', tab !== 'dashboard');
    if (tab === 'dashboard') renderCompactDashboard();
  }

  function renderBarList(containerId, items, valueKey, emptyMsg) {
    var el = document.getElementById(containerId);
    if (!el) return;
    if (!items.length) {
      el.innerHTML = '<p class="cdash-empty">' + emptyMsg + '</p>';
      return;
    }
    var max = Math.max.apply(null, items.map(function(i) { return Number(i[valueKey]) || 0; }).concat([1]));
    el.innerHTML = items.map(function(item) {
      var val = Number(item[valueKey]) || 0;
      var pct = Math.max(2, Math.round((val / max) * 100));
      return '<div class="cdash-row">' +
        '<span class="cdash-label" title="' + escapeHtml(item.nome) + '">' + escapeHtml(item.nome) + '</span>' +
        '<div class="cdash-bar-track"><div class="cdash-bar-fill" style="width:' + pct + '%;background:' + (item.cor || '#3b82f6') + '"></div></div>' +
        '<span class="cdash-val">' + formatMoney(val) + '</span>' +
        '</div>';
    }).join('');
  }

  function buildDashMonthOptions() {
    var options = [];
    var now = new Date();
    for (var i = 0; i < 24; i++) {
      var dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
      options.push({
        mes: dt.getMonth() + 1,
        ano: dt.getFullYear(),
        label: MESES_CURTOS[dt.getMonth()] + '/' + String(dt.getFullYear()).slice(-2)
      });
    }
    return options;
  }

  function initDashMonthSelect() {
    var sel = document.getElementById('cdash-mes-select');
    if (!sel || sel.options.length) return;

    var now = nowMesAno();
    buildDashMonthOptions().forEach(function(opt, idx) {
      var o = document.createElement('option');
      o.value = opt.ano + '-' + opt.mes;
      o.textContent = opt.label;
      if (opt.mes === now.mes && opt.ano === now.ano) o.selected = true;
      sel.appendChild(o);
    });

    sel.addEventListener('change', function() {
      var parts = sel.value.split('-');
      renderMesDetalhe(parseInt(parts[1], 10), parseInt(parts[0], 10));
    });
  }

  function renderMesDetalhe(mes, ano) {
    dashMesSelecionado = { mes: mes, ano: ano };
    var resumoEl = document.getElementById('cdash-mes-resumo');
    var dicaEl = document.getElementById('cdash-mes-dica');
    var listEl = document.getElementById('cdash-mes-list');
    if (!resumoEl || !listEl) return;

    u().request('/contas/mes/' + ano + '/' + mes).then(function(data) {
      resumoEl.innerHTML =
        '<div class="cdash-mes-stat"><label>Receita</label><strong>' + formatMoney(data.receita) + '</strong></div>' +
        '<div class="cdash-mes-stat"><label>Parcelas</label><strong>' + formatMoney(data.totalParcelas) + '</strong></div>' +
        '<div class="cdash-mes-stat"><label>Imposto + contab.</label><strong>' + formatMoney(data.despesasFixas) + '</strong></div>' +
        '<div class="cdash-mes-stat ' + (data.sobra >= 0 ? 'pos' : 'neg') + '"><label>Sobra</label><strong>' + formatMoney(data.sobra) + '</strong></div>';

      if (dicaEl && data.comparativo && data.comparativo.dica) {
        dicaEl.textContent = data.comparativo.dica;
        dicaEl.className = 'cdash-mes-dica ' + (data.comparativo.tom || 'neutro');
        dicaEl.classList.remove('hidden');
      } else if (dicaEl) {
        dicaEl.classList.add('hidden');
      }

      var fixasHtml = '';
      if ((data.imposto || 0) > 0 || (data.contabilidade || 0) > 0) {
        fixasHtml = '<div class="cdash-mes-fixas">' +
          ((data.imposto || 0) > 0 ? '<span>Imposto: <strong>' + formatMoney(data.imposto) + '</strong></span>' : '') +
          ((data.contabilidade || 0) > 0 ? '<span>Contabilidade: <strong>' + formatMoney(data.contabilidade) + '</strong></span>' : '') +
          '</div>';
      }

      if (!data.contas || !data.contas.length) {
        listEl.innerHTML = fixasHtml + '<p class="cdash-empty">Nenhuma parcela neste mês.</p>';
        return;
      }

      listEl.innerHTML = fixasHtml +
        '<div class="cdash-mes-head-row">' +
          '<span>Conta</span><span>Valor</span><span>Status</span><span>Faltam</span><span>Restante</span>' +
        '</div>' +
        data.contas.map(function(c) {
        var badge = c.pago
          ? '<span class="cdash-mes-badge ok">Pago</span>'
          : '<span class="cdash-mes-badge pend">A pagar</span>';
        var rec = c.recorrente ? ' <span class="cdash-mes-badge rec">Recorrente</span>' : '';
        var parcelasTxt = c.recorrente
          ? '—'
          : (c.parcelasRestantes != null ? c.parcelasRestantes + ' parc.' : '—');
        var saldoTxt = c.recorrente
          ? 'Recorrente'
          : formatMoney(c.saldoRestante);

        return '<div class="cdash-mes-row' + (c.pago ? ' is-pago' : '') + '">' +
          '<div class="cdash-mes-row-name">' +
            '<span class="cdash-mes-dot" style="background:' + escapeHtml(c.cor || '#3b82f6') + '"></span>' +
            '<span>' + escapeHtml(c.nome) + '</span>' +
          '</div>' +
          '<span class="cdash-mes-val">' + formatMoney(c.valor) + '</span>' +
          '<span>' + badge + rec + '</span>' +
          '<span class="cdash-mes-meta" title="Parcelas restantes">' + parcelasTxt + '</span>' +
          '<span class="cdash-mes-meta" title="Saldo restante">' + saldoTxt + '</span>' +
        '</div>';
      }).join('');
    }).catch(function(err) {
      listEl.innerHTML = '<p class="cdash-empty">' + escapeHtml(err.message) + '</p>';
    });
  }

  function renderCompactDashboard() {
    initDashMonthSelect();
    var sel = document.getElementById('cdash-mes-select');
    if (sel && sel.value) {
      var parts = sel.value.split('-');
      renderMesDetalhe(parseInt(parts[1], 10), parseInt(parts[0], 10));
    } else {
      var now = nowMesAno();
      renderMesDetalhe(now.mes, now.ano);
    }

    u().request('/contas/dashboard').then(function(data) {
      renderBarList('cdash-gasto', (data.gastoPorConta || []).filter(function(c) { return c.mensal > 0; }), 'mensal', 'Sem parcelas');
      renderBarList('cdash-saldo', (data.saldoRestante || []).filter(function(c) { return c.restante > 0; }), 'restante', 'Tudo quitado');

      var prevEl = document.getElementById('cdash-previsao');
      var prev = (data.previsaoQuitacao || []).filter(function(c) { return c.meses != null; });
      if (prevEl) {
        prevEl.innerHTML = prev.length ? prev.map(function(c) {
          var dt = c.dataPrevisao ? new Date(c.dataPrevisao) : null;
          var dtStr = dt ? MESES_CURTOS[dt.getMonth()] + '/' + dt.getFullYear() : '—';
          return '<div class="cdash-prev-row"><span>' + escapeHtml(c.nome) + '</span>' +
            '<span class="cdash-prev-badge">' + c.meses + 'm</span><span>' + dtStr + '</span></div>';
        }).join('') : '<p class="cdash-empty">Sem previsão</p>';
      }

      var sobraEl = document.getElementById('cdash-sobra');
      if (sobraEl) {
        sobraEl.innerHTML = (data.sobraMensal || []).map(function(s) {
          var cls = s.sobra >= 0 ? 'pos' : 'neg';
          var short = Math.abs(s.sobra) >= 1000
            ? (s.sobra / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k'
            : String(Math.round(s.sobra));
          var isSelected = dashMesSelecionado &&
            dashMesSelecionado.mes === s.mes &&
            dashMesSelecionado.ano === s.ano;
          return '<button type="button" class="cdash-sobra-cell ' + cls + (isSelected ? ' active' : '') + '" title="' + formatMoney(s.sobra) + '" data-mes="' + s.mes + '" data-ano="' + s.ano + '">' +
            '<span class="cdash-sobra-mes">' + escapeHtml(s.label) + '</span>' +
            '<span class="cdash-sobra-val">' + short + '</span></button>';
        }).join('');

        sobraEl.querySelectorAll('.cdash-sobra-cell').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var mes = parseInt(btn.getAttribute('data-mes'), 10);
            var ano = parseInt(btn.getAttribute('data-ano'), 10);
            var sel = document.getElementById('cdash-mes-select');
            if (sel) sel.value = ano + '-' + mes;
            renderMesDetalhe(mes, ano);
            sobraEl.querySelectorAll('.cdash-sobra-cell').forEach(function(b) {
              b.classList.toggle('active', b === btn);
            });
          });
        });
      }
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function refresh() {
    return Promise.all([loadContas(), loadConfig()]).then(function() {
      renderStats();
      renderCards();
      if (currentTab === 'dashboard') renderCompactDashboard();
    });
  }

  function init() {
    money().bindAll(document.getElementById('page-contas'));

    document.querySelectorAll('.contas-tab').forEach(function(btn) {
      btn.addEventListener('click', function() {
        switchTab(btn.getAttribute('data-contas-tab'));
      });
    });

    var recChk = document.getElementById('nova-conta-recorrente');
    if (recChk) recChk.addEventListener('change', toggleNovaContaRecorrente);

    document.getElementById('btn-nova-conta').addEventListener('click', openNovaContaModal);
    document.getElementById('btn-contas-config').addEventListener('click', openConfigModal);
    document.getElementById('form-nova-conta').addEventListener('submit', saveNovaConta);
    document.getElementById('form-contas-config').addEventListener('submit', saveConfig);
    document.getElementById('btn-conta-delete').addEventListener('click', deleteCurrentConta);

    var btnEnc = document.getElementById('btn-conta-encerrar');
    if (btnEnc) btnEnc.addEventListener('click', encerrarConta);

    var btnAddParcela = document.getElementById('btn-conta-add-parcela');
    if (btnAddParcela) btnAddParcela.addEventListener('click', addParcela);

    var btnResumo = document.getElementById('btn-contas-resumo-now');
    if (btnResumo) btnResumo.addEventListener('click', sendResumoWhatsapp);

    refresh();
  }

  window.ContasApp = { refresh: refresh, init: init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
