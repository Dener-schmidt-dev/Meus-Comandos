const settingsStore = require('./settingsStore');

const MESES = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

const MESES_LONGOS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const DEFAULT_CONFIG = {
  receitaMensal: 0,
  imposto: 0,
  contabilidade: 0,
  resumoMensalEnabled: true,
  resumoMensalDia: 20,
  resumoMensalHora: 8,
  lastResumoMensalAt: null
};

function getConfig() {
  var stored = settingsStore.getSettings().contasFinanceiro || {};
  return Object.assign({}, DEFAULT_CONFIG, stored);
}

function saveConfig(partial) {
  var current = settingsStore.getSettings();
  if (!current.contasFinanceiro) current.contasFinanceiro = {};
  var cfg = current.contasFinanceiro;
  if (partial.receitaMensal !== undefined) cfg.receitaMensal = Math.max(0, Number(partial.receitaMensal) || 0);
  if (partial.imposto !== undefined) cfg.imposto = Math.max(0, Number(partial.imposto) || 0);
  if (partial.contabilidade !== undefined) cfg.contabilidade = Math.max(0, Number(partial.contabilidade) || 0);
  if (partial.resumoMensalEnabled !== undefined) cfg.resumoMensalEnabled = !!partial.resumoMensalEnabled;
  if (partial.resumoMensalDia !== undefined) {
    cfg.resumoMensalDia = Math.max(1, Math.min(28, parseInt(partial.resumoMensalDia, 10) || 20));
  }
  if (partial.resumoMensalHora !== undefined) {
    cfg.resumoMensalHora = Math.max(0, Math.min(23, parseInt(partial.resumoMensalHora, 10) || 8));
  }
  settingsStore.saveSettings({ contasFinanceiro: cfg });
  return getConfig();
}

function setLastResumoMensal() {
  var current = settingsStore.getSettings();
  if (!current.contasFinanceiro) current.contasFinanceiro = {};
  current.contasFinanceiro.lastResumoMensalAt = new Date().toISOString();
  settingsStore.saveSettings({ contasFinanceiro: current.contasFinanceiro });
}

function findPagamento(conta, mes, ano) {
  return (conta.pagamentos || []).find(function(p) {
    return p.mes === mes && p.ano === ano;
  });
}

function totalPago(conta) {
  return (conta.pagamentos || []).reduce(function(sum, p) {
    return sum + (p.pago ? (Number(p.valor) || 0) : 0);
  }, 0);
}

function isContaAtiva(conta) {
  if (conta.encerrada) return false;
  if (conta.recorrente) return true;
  return saldoRestante(conta) > 0;
}

function saldoRestante(conta) {
  if (conta.encerrada) return 0;
  if (conta.recorrente) return null;
  return Math.max(0, (Number(conta.valorTotal) || 0) - totalPago(conta));
}

function valorMensalEfetivo(conta) {
  var padrao = Number(conta.valorMensalPadrao) || 0;
  if (padrao > 0) return padrao;
  var pagos = (conta.pagamentos || []).filter(function(p) { return p.pago; });
  if (!pagos.length) return 0;
  var media = pagos.reduce(function(s, p) { return s + (Number(p.valor) || 0); }, 0) / pagos.length;
  return Math.round(media * 100) / 100;
}

function previsaoQuitacao(conta) {
  if (conta.recorrente || conta.encerrada) {
    return { meses: null, dataPrevisao: null };
  }
  var restante = saldoRestante(conta);
  if (restante <= 0) return { meses: 0, dataPrevisao: new Date().toISOString() };
  var mensal = valorMensalEfetivo(conta);
  if (mensal <= 0) return { meses: null, dataPrevisao: null };
  var meses = Math.ceil(restante / mensal);
  var dt = new Date();
  dt.setMonth(dt.getMonth() + meses);
  dt.setDate(1);
  return { meses: meses, dataPrevisao: dt.toISOString() };
}

function roundMoney(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function totalParcelasMes(conta, mes, ano) {
  if (!isContaAtiva(conta)) return 0;
  var p = findPagamento(conta, mes, ano);
  return p ? (Number(p.valor) || 0) : 0;
}

function sumPagamentosValores(pagamentos) {
  return roundMoney((pagamentos || []).reduce(function(sum, p) {
    return sum + (Number(p.valor) || 0);
  }, 0));
}

function recalcContaFromPagamentos(conta) {
  if (!conta.recorrente) {
    var soma = sumPagamentosValores(conta.pagamentos);
    if (soma > 0) conta.valorTotal = soma;
  }
  return conta;
}

function sortPagamentosList(pagamentos) {
  return sortPagamentos((pagamentos || []).slice());
}

function buildParcelasIniciais(conta, mesesMax) {
  mesesMax = mesesMax || 24;
  var now = new Date();
  var padrao = roundMoney(conta.valorMensalPadrao);

  if (conta.recorrente) {
    var rec = [];
    for (var r = 0; r < mesesMax; r++) {
      var dtr = new Date(now.getFullYear(), now.getMonth() + r, 1);
      rec.push({
        mes: dtr.getMonth() + 1,
        ano: dtr.getFullYear(),
        valor: padrao,
        pago: false,
        pagoEm: null
      });
    }
    return rec;
  }

  var valorTotal = roundMoney(conta.valorTotal);
  if (valorTotal <= 0 || padrao <= 0) return [];

  var parcelas = [];
  var restante = valorTotal;
  var i = 0;
  while (restante > 0 && i < mesesMax) {
    var dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
    var valor = roundMoney(Math.min(padrao, restante));
    parcelas.push({
      mes: dt.getMonth() + 1,
      ano: dt.getFullYear(),
      valor: valor,
      pago: false,
      pagoEm: null
    });
    restante = roundMoney(restante - valor);
    i++;
  }
  return parcelas;
}

function ensurePagamentosMeses(conta, mesesMax) {
  mesesMax = mesesMax || 24;
  var now = new Date();
  var padrao = roundMoney(conta.valorMensalPadrao);
  var pagamentos = (conta.pagamentos || []).slice();

  if (conta.recorrente) {
    for (var i = 0; i < mesesMax; i++) {
      var dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
      var mes = dt.getMonth() + 1;
      var ano = dt.getFullYear();
      if (!findPagamento({ pagamentos: pagamentos }, mes, ano)) {
        pagamentos.push({ mes: mes, ano: ano, valor: padrao, pago: false, pagoEm: null });
      }
    }
    return sortPagamentos(pagamentos);
  }

  var valorTotal = roundMoney(conta.valorTotal);
  if (valorTotal <= 0 || padrao <= 0) {
    return sortPagamentos(pagamentos.filter(function(p) { return p.pago; }));
  }

  var pagos = pagamentos.filter(function(p) { return p.pago; });
  var restante = roundMoney(valorTotal - totalPago({ pagamentos: pagos }));
  if (restante <= 0) {
    return sortPagamentos(pagos);
  }

  var result = pagos.slice();
  var offset = 0;
  var guard = 0;
  while (restante > 0 && guard < mesesMax) {
    var dt2 = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    var mes2 = dt2.getMonth() + 1;
    var ano2 = dt2.getFullYear();
    offset++;
    guard++;

    var jaPago = result.find(function(p) { return p.mes === mes2 && p.ano === ano2 && p.pago; });
    if (jaPago) continue;

    var existente = result.find(function(p) { return p.mes === mes2 && p.ano === ano2 && !p.pago; });
    var valor = roundMoney(Math.min(padrao, restante));

    if (existente) {
      existente.valor = valor;
    } else {
      result.push({ mes: mes2, ano: ano2, valor: valor, pago: false, pagoEm: null });
    }

    restante = roundMoney(restante - valor);
  }

  return sortPagamentos(result);
}

function syncPagamentosNoDocumento(conta) {
  if (conta.recorrente) {
    conta.pagamentos = ensurePagamentosMeses(conta, 24);
  } else {
    conta.pagamentos = sortPagamentosList(conta.pagamentos);
    recalcContaFromPagamentos(conta);
  }
  return conta;
}

function sortPagamentos(pagamentos) {
  return pagamentos.sort(function(a, b) {
    if (a.ano !== b.ano) return a.ano - b.ano;
    return a.mes - b.mes;
  });
}

function enrichConta(conta) {
  var obj = conta.toObject ? conta.toObject() : Object.assign({}, conta);
  obj.recorrente = !!obj.recorrente;
  obj.encerrada = !!obj.encerrada;
  if (obj.recorrente && !obj.encerrada) {
    obj.pagamentos = ensurePagamentosMeses(obj, 24);
  } else {
    obj.pagamentos = sortPagamentosList(obj.pagamentos);
    if (!obj.recorrente) {
      var soma = sumPagamentosValores(obj.pagamentos);
      if (soma > 0) obj.valorTotal = soma;
    }
  }
  obj.totalPago = totalPago(obj);
  obj.saldoRestante = saldoRestante(obj);
  obj.valorMensalEfetivo = valorMensalEfetivo(obj);
  obj.previsao = previsaoQuitacao(obj);
  obj.ativa = isContaAtiva(obj);
  return obj;
}

function valorParcelaMes(conta, mes, ano) {
  return totalParcelasMes(conta, mes, ano);
}

function parcelaPaga(conta, mes, ano) {
  var p = findPagamento(conta, mes, ano);
  return !!(p && p.pago);
}

function buildDashboard(contas) {
  var config = getConfig();
  var enriched = contas.map(enrichConta).filter(function(c) { return c.ativa; });

  var gastoPorConta = enriched.map(function(c) {
    return {
      id: c._id,
      nome: c.nome,
      cor: c.cor,
      mensal: c.valorMensalEfetivo,
      totalPago: c.totalPago,
      valorTotal: c.valorTotal,
      recorrente: c.recorrente
    };
  }).sort(function(a, b) { return b.mensal - a.mensal; });

  var saldoRestanteLista = enriched.filter(function(c) { return !c.recorrente; }).map(function(c) {
    return {
      id: c._id,
      nome: c.nome,
      cor: c.cor,
      restante: c.saldoRestante,
      valorTotal: c.valorTotal,
      percentual: c.valorTotal > 0 ? Math.round((c.saldoRestante / c.valorTotal) * 100) : 0
    };
  }).sort(function(a, b) { return b.restante - a.restante; });

  var previsaoQuitacao = enriched.filter(function(c) { return !c.recorrente; }).map(function(c) {
    return {
      id: c._id,
      nome: c.nome,
      cor: c.cor,
      meses: c.previsao.meses,
      dataPrevisao: c.previsao.dataPrevisao,
      saldoRestante: c.saldoRestante
    };
  }).filter(function(c) { return c.saldoRestante > 0; });

  var sobraMensal = [];
  var now = new Date();
  for (var i = 0; i < 12; i++) {
    var dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
    var mes = dt.getMonth() + 1;
    var ano = dt.getFullYear();
    var parcelas = enriched.reduce(function(sum, c) {
      if (!isContaAtiva(c)) return sum;
      return sum + totalParcelasMes(c, mes, ano);
    }, 0);
    var despesasFixas = (Number(config.imposto) || 0) + (Number(config.contabilidade) || 0);
    var totalDespesas = despesasFixas + parcelas;
    var receita = Number(config.receitaMensal) || 0;
    sobraMensal.push({
      mes: mes,
      ano: ano,
      label: MESES[mes - 1] + '/' + String(ano).slice(-2),
      receita: receita,
      despesasFixas: despesasFixas,
      parcelas: parcelas,
      totalDespesas: totalDespesas,
      sobra: receita - totalDespesas
    });
  }

  var nowMes = now.getMonth() + 1;
  var nowAno = now.getFullYear();
  var pendenteMes = enriched.reduce(function(sum, c) {
    if (!isContaAtiva(c)) return sum;
    var p = findPagamento(c, nowMes, nowAno);
    if (!p || p.pago) return sum;
    return sum + (Number(p.valor) || 0);
  }, 0);

  return {
    config: config,
    resumo: {
      totalContas: enriched.length,
      totalRestante: enriched.filter(function(c) { return !c.recorrente; })
        .reduce(function(s, c) { return s + (c.saldoRestante || 0); }, 0),
      pendenteMesAtual: pendenteMes,
      receitaMensal: config.receitaMensal
    },
    gastoPorConta: gastoPorConta,
    saldoRestante: saldoRestanteLista,
    previsaoQuitacao: previsaoQuitacao,
    sobraMensal: sobraMensal
  };
}

function buildResumoMensal(contas) {
  var now = new Date();
  var mes = now.getMonth() + 1;
  var ano = now.getFullYear();
  var config = getConfig();
  var enriched = contas.map(enrichConta).filter(function(c) { return c.ativa; });
  var itens = [];
  var totalPendente = 0;
  var totalPago = 0;

  enriched.forEach(function(c) {
    var valor = valorParcelaMes(c, mes, ano);
    var pago = parcelaPaga(c, mes, ano);
    if (pago) totalPago += valor;
    else totalPendente += valor;
    itens.push({
      id: c._id,
      nome: c.nome,
      cor: c.cor,
      valor: valor,
      pago: pago,
      recorrente: c.recorrente
    });
  });

  var imposto = Number(config.imposto) || 0;
  var contabilidade = Number(config.contabilidade) || 0;
  var despesasFixas = imposto + contabilidade;
  var receita = Number(config.receitaMensal) || 0;
  var sobra = receita - despesasFixas - totalPendente - totalPago;
  var gastoAtual = despesasFixas + totalPendente + totalPago;

  var prevMes = mes - 1;
  var prevAno = ano;
  if (prevMes < 1) {
    prevMes = 12;
    prevAno--;
  }
  var gastoAnterior = calcGastoTotalMes(contas, prevMes, prevAno);
  var comparativo = buildComparativoMes(gastoAtual, gastoAnterior, sobra, prevMes);

  return {
    mes: mes,
    ano: ano,
    itens: itens,
    totalPendente: totalPendente,
    totalPago: totalPago,
    imposto: imposto,
    contabilidade: contabilidade,
    despesasFixas: despesasFixas,
    receita: receita,
    sobraEstimada: sobra,
    gastoAtual: gastoAtual,
    gastoAnterior: gastoAnterior,
    comparativo: comparativo,
    contas: enriched
  };
}

function calcGastoTotalMes(contas, mes, ano) {
  var config = getConfig();
  var enriched = contas.map(enrichConta).filter(function(c) { return c.ativa; });
  var parcelas = enriched.reduce(function(sum, c) {
    return sum + totalParcelasMes(c, mes, ano);
  }, 0);
  var despesasFixas = (Number(config.imposto) || 0) + (Number(config.contabilidade) || 0);
  return roundMoney(parcelas + despesasFixas);
}

function buildComparativoMes(gastoAtual, gastoAnterior, sobra, prevMes) {
  var diff = roundMoney(gastoAtual - gastoAnterior);
  var absDiff = Math.abs(diff);
  var fmt = function(n) {
    return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };
  var mesAnteriorNome = MESES_LONGOS[(prevMes || 1) - 1] || '';
  var dica = '';
  var tom = 'neutro';

  if (sobra < 0) {
    dica = 'Atenção: suas despesas superam a receita deste mês. Revise gastos e priorize o essencial.';
    tom = 'alerta';
  } else if (diff > 50) {
    dica = 'Você está gastando ' + fmt(absDiff) + ' a mais que em ' + mesAnteriorNome + '. Vale revisar se dá para economizar.';
    tom = 'alerta';
  } else if (diff < -50) {
    dica = 'Ótimo! Você gastou ' + fmt(absDiff) + ' a menos que em ' + mesAnteriorNome + '. Continue assim.';
    tom = 'positivo';
  } else if (sobra < 300) {
    dica = 'Sobra apertada este mês (' + fmt(sobra) + '). Evite gastos extras até fechar o mês.';
    tom = 'alerta';
  } else {
    dica = 'Seus gastos estão estáveis em relação a ' + mesAnteriorNome + '. Sobra estimada: ' + fmt(sobra) + '.';
    tom = 'positivo';
  }

  return {
    mesAnterior: prevMes,
    mesAnteriorNome: mesAnteriorNome,
    gastoAtual: gastoAtual,
    gastoAnterior: gastoAnterior,
    diferenca: diff,
    dica: dica,
    tom: tom
  };
}

function parcelasRestantesDesdeMes(conta, mes, ano) {
  if (conta.recorrente || conta.encerrada) return null;
  var futuras = (conta.pagamentos || []).filter(function(p) {
    if (p.pago) return false;
    if (p.ano > ano) return true;
    if (p.ano === ano && p.mes >= mes) return true;
    return false;
  });
  return futuras.length;
}

function saldoRestanteDesdeMes(conta, mes, ano) {
  if (conta.recorrente || conta.encerrada) return null;
  var futuras = (conta.pagamentos || []).filter(function(p) {
    if (p.pago) return false;
    if (p.ano > ano) return true;
    if (p.ano === ano && p.mes >= mes) return true;
    return false;
  });
  return roundMoney(futuras.reduce(function(s, p) { return s + (Number(p.valor) || 0); }, 0));
}

function buildMesDetalhe(contas, mes, ano) {
  var config = getConfig();
  var enriched = contas.map(enrichConta).filter(function(c) { return c.ativa; });
  var imposto = Number(config.imposto) || 0;
  var contabilidade = Number(config.contabilidade) || 0;
  var despesasFixas = imposto + contabilidade;
  var receita = Number(config.receitaMensal) || 0;
  var contasMes = [];
  var totalParcelas = 0;
  var totalPendente = 0;
  var totalPago = 0;

  enriched.forEach(function(c) {
    var p = findPagamento(c, mes, ano);
    if (!p) return;

    var valor = Number(p.valor) || 0;
    totalParcelas += valor;
    if (p.pago) totalPago += valor;
    else totalPendente += valor;

    contasMes.push({
      id: c._id,
      nome: c.nome,
      cor: c.cor,
      valor: valor,
      pago: !!p.pago,
      recorrente: !!c.recorrente,
      parcelasRestantes: parcelasRestantesDesdeMes(c, mes, ano),
      saldoRestante: saldoRestanteDesdeMes(c, mes, ano)
    });
  });

  contasMes.sort(function(a, b) {
    if (a.pago !== b.pago) return a.pago ? 1 : -1;
    return b.valor - a.valor;
  });

  var totalDespesas = roundMoney(despesasFixas + totalParcelas);
  var sobra = roundMoney(receita - totalDespesas);

  var prevMes = mes - 1;
  var prevAno = ano;
  if (prevMes < 1) {
    prevMes = 12;
    prevAno--;
  }
  var gastoAtual = totalDespesas;
  var gastoAnterior = calcGastoTotalMes(contas, prevMes, prevAno);
  var comparativo = buildComparativoMes(gastoAtual, gastoAnterior, sobra, prevMes);

  return {
    mes: mes,
    ano: ano,
    label: MESES[mes - 1] + '/' + String(ano).slice(-2),
    labelLongo: MESES_LONGOS[mes - 1] + ' de ' + ano,
    receita: receita,
    imposto: imposto,
    contabilidade: contabilidade,
    despesasFixas: despesasFixas,
    totalParcelas: roundMoney(totalParcelas),
    totalPendente: roundMoney(totalPendente),
    totalPago: roundMoney(totalPago),
    totalDespesas: totalDespesas,
    sobra: sobra,
    comparativo: comparativo,
    contas: contasMes
  };
}

function formatMoney(n) {
  return (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function shouldSendResumoMensal() {
  var config = getConfig();
  if (config.resumoMensalEnabled === false) return false;

  var now = new Date();
  var dia = typeof config.resumoMensalDia === 'number' ? config.resumoMensalDia : 20;
  var hora = typeof config.resumoMensalHora === 'number' ? config.resumoMensalHora : 8;

  if (now.getDate() !== dia || now.getHours() !== hora || now.getMinutes() > 0) {
    return false;
  }

  var last = config.lastResumoMensalAt;
  if (last) {
    var lastDt = new Date(last);
    if (lastDt.getFullYear() === now.getFullYear() &&
        lastDt.getMonth() === now.getMonth() &&
        lastDt.getDate() === now.getDate()) {
      return false;
    }
  }

  return true;
}

module.exports = {
  getConfig: getConfig,
  saveConfig: saveConfig,
  setLastResumoMensal: setLastResumoMensal,
  enrichConta: enrichConta,
  ensurePagamentosMeses: ensurePagamentosMeses,
  buildParcelasIniciais: buildParcelasIniciais,
  syncPagamentosNoDocumento: syncPagamentosNoDocumento,
  findPagamento: findPagamento,
  totalPago: totalPago,
  saldoRestante: saldoRestante,
  isContaAtiva: isContaAtiva,
  buildDashboard: buildDashboard,
  buildResumoMensal: buildResumoMensal,
  buildMesDetalhe: buildMesDetalhe,
  shouldSendResumoMensal: shouldSendResumoMensal,
  formatMoney: formatMoney,
  recalcContaFromPagamentos: recalcContaFromPagamentos,
  sumPagamentosValores: sumPagamentosValores,
  totalParcelasMes: totalParcelasMes
};
