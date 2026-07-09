const express = require('express');
const Conta = require('../models/Conta');
const contasFinanceiro = require('../services/contasFinanceiro');
const contasResumoImage = require('../services/contasResumoImage');

const router = express.Router();

router.get('/config', function(req, res) {
  try {
    res.json(contasFinanceiro.getConfig());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/config', function(req, res) {
  try {
    var config = contasFinanceiro.saveConfig(req.body || {});
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/dashboard', async function(req, res) {
  try {
    var contas = await Conta.find().sort({ nome: 1 });
    res.json(contasFinanceiro.buildDashboard(contas));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/mes/:ano/:mes', async function(req, res) {
  try {
    var mes = parseInt(req.params.mes, 10);
    var ano = parseInt(req.params.ano, 10);
    if (isNaN(mes) || mes < 1 || mes > 12 || isNaN(ano)) {
      return res.status(400).json({ error: 'Mês ou ano inválido' });
    }
    var contas = await Conta.find().sort({ nome: 1 });
    res.json(contasFinanceiro.buildMesDetalhe(contas, mes, ano));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/resumo-preview', async function(req, res) {
  try {
    var contas = await Conta.find().sort({ nome: 1 });
    var data = contasFinanceiro.buildResumoMensal(contas);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(contasResumoImage.buildHtml(data));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async function(req, res) {
  try {
    var contas = await Conta.find().sort({ nome: 1 });
    res.json(contas.map(contasFinanceiro.enrichConta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var body = req.body || {};
    if (!body.nome || !String(body.nome).trim()) {
      return res.status(400).json({ error: 'Nome da conta é obrigatório' });
    }

    var recorrente = !!body.recorrente;
    var mensal = Math.max(0, Number(body.valorMensalPadrao) || 0);
    var valorTotal = 0;

    if (recorrente) {
      if (mensal <= 0) {
        return res.status(400).json({ error: 'Informe o valor da mensalidade' });
      }
    } else {
      valorTotal = Number(body.valorTotal);
      if (isNaN(valorTotal) || valorTotal < 0) {
        return res.status(400).json({ error: 'Valor total inválido' });
      }
    }

    var conta = new Conta({
      nome: String(body.nome).trim(),
      valorTotal: valorTotal,
      valorMensalPadrao: mensal,
      recorrente: recorrente,
      encerrada: false,
      cor: body.cor || '#3b82f6',
      pagamentos: contasFinanceiro.buildParcelasIniciais({
        recorrente: recorrente,
        valorTotal: valorTotal,
        valorMensalPadrao: mensal
      }, 24)
    });

    await conta.save();
    res.status(201).json(contasFinanceiro.enrichConta(conta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/resumo-whatsapp', async function(req, res) {
  try {
    var emailNotifications = require('../services/emailNotifications');
    var result = await emailNotifications.sendContasResumoMensalWhatsapp({
      pngBase64: req.body && req.body.pngBase64
    });
    res.json({ ok: true, modo: (result && result.modo) || 'texto' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async function(req, res) {
  try {
    var conta = await Conta.findById(req.params.id);
    if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });
    if (conta.recorrente && !conta.encerrada) {
      contasFinanceiro.syncPagamentosNoDocumento(conta);
      await conta.save();
    }
    res.json(contasFinanceiro.enrichConta(conta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    var conta = await Conta.findById(req.params.id);
    if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });

    var body = req.body || {};
    if (body.nome !== undefined) conta.nome = String(body.nome).trim();
    if (body.valorTotal !== undefined && !conta.recorrente) {
      conta.valorTotal = Math.max(0, Number(body.valorTotal) || 0);
    }
    if (body.valorMensalPadrao !== undefined) {
      conta.valorMensalPadrao = Math.max(0, Number(body.valorMensalPadrao) || 0);
    }
    if (body.cor !== undefined) conta.cor = body.cor;

    if (conta.recorrente) {
      contasFinanceiro.syncPagamentosNoDocumento(conta);
    } else {
      conta.pagamentos = (conta.pagamentos || []).sort(function(a, b) {
        if (a.ano !== b.ano) return a.ano - b.ano;
        return a.mes - b.mes;
      });
      contasFinanceiro.recalcContaFromPagamentos(conta);
    }
    await conta.save();
    res.json(contasFinanceiro.enrichConta(conta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/encerrar', async function(req, res) {
  try {
    var conta = await Conta.findById(req.params.id);
    if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });
    if (!conta.recorrente) {
      return res.status(400).json({ error: 'Apenas contas recorrentes podem ser encerradas por aqui' });
    }
    conta.encerrada = true;
    await conta.save();
    res.json(contasFinanceiro.enrichConta(conta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/pagamentos/:ano/:mes', async function(req, res) {
  try {
    var conta = await Conta.findById(req.params.id);
    if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });

    var mes = parseInt(req.params.mes, 10);
    var ano = parseInt(req.params.ano, 10);
    if (isNaN(mes) || mes < 1 || mes > 12 || isNaN(ano)) {
      return res.status(400).json({ error: 'Mês ou ano inválido' });
    }

    var body = req.body || {};
    var pagamentos = (conta.pagamentos || []).slice();
    var idx = pagamentos.findIndex(function(p) { return p.mes === mes && p.ano === ano; });

    if (idx < 0) {
      pagamentos.push({
        mes: mes,
        ano: ano,
        valor: Math.max(0, Number(body.valor) || conta.valorMensalPadrao || 0),
        pago: !!body.pago,
        pagoEm: body.pago ? new Date() : null
      });
    } else {
      if (body.valor !== undefined) pagamentos[idx].valor = Math.max(0, Number(body.valor) || 0);
      if (body.pago !== undefined) {
        pagamentos[idx].pago = !!body.pago;
        pagamentos[idx].pagoEm = body.pago ? (pagamentos[idx].pagoEm || new Date()) : null;
      }
    }

    conta.pagamentos = pagamentos.sort(function(a, b) {
      if (a.ano !== b.ano) return a.ano - b.ano;
      return a.mes - b.mes;
    });

    if (conta.recorrente) {
      contasFinanceiro.syncPagamentosNoDocumento(conta);
    } else {
      contasFinanceiro.recalcContaFromPagamentos(conta);
    }
    await conta.save();
    res.json(contasFinanceiro.enrichConta(conta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/pagamentos', async function(req, res) {
  try {
    var conta = await Conta.findById(req.params.id);
    if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });

    var body = req.body || {};
    var mes = parseInt(body.mes, 10);
    var ano = parseInt(body.ano, 10);
    if (isNaN(mes) || mes < 1 || mes > 12 || isNaN(ano)) {
      return res.status(400).json({ error: 'Mês ou ano inválido' });
    }

    var pagamentos = (conta.pagamentos || []).slice();
    if (pagamentos.find(function(p) { return p.mes === mes && p.ano === ano; })) {
      return res.status(400).json({ error: 'Já existe parcela para este mês' });
    }

    pagamentos.push({
      mes: mes,
      ano: ano,
      valor: Math.max(0, Number(body.valor) || conta.valorMensalPadrao || 0),
      pago: !!body.pago,
      pagoEm: body.pago ? new Date() : null
    });

    conta.pagamentos = pagamentos.sort(function(a, b) {
      if (a.ano !== b.ano) return a.ano - b.ano;
      return a.mes - b.mes;
    });

    if (conta.recorrente) {
      contasFinanceiro.syncPagamentosNoDocumento(conta);
    } else {
      contasFinanceiro.recalcContaFromPagamentos(conta);
    }
    await conta.save();
    res.json(contasFinanceiro.enrichConta(conta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id/pagamentos/:ano/:mes', async function(req, res) {
  try {
    var conta = await Conta.findById(req.params.id);
    if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });

    var mes = parseInt(req.params.mes, 10);
    var ano = parseInt(req.params.ano, 10);
    if (isNaN(mes) || mes < 1 || mes > 12 || isNaN(ano)) {
      return res.status(400).json({ error: 'Mês ou ano inválido' });
    }

    var pagamentos = (conta.pagamentos || []).slice();
    var idx = pagamentos.findIndex(function(p) { return p.mes === mes && p.ano === ano; });
    if (idx < 0) return res.status(404).json({ error: 'Parcela não encontrada' });

    pagamentos.splice(idx, 1);
    conta.pagamentos = pagamentos;

    if (conta.recorrente) {
      contasFinanceiro.syncPagamentosNoDocumento(conta);
    } else {
      contasFinanceiro.recalcContaFromPagamentos(conta);
    }
    await conta.save();
    res.json(contasFinanceiro.enrichConta(conta));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var conta = await Conta.findByIdAndDelete(req.params.id);
    if (!conta) return res.status(404).json({ error: 'Conta não encontrada' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
