const express = require('express');
const Agendamento = require('../models/Agendamento');
const AgendamentoRecorrente = require('../models/AgendamentoRecorrente');
const recorrenciaService = require('../services/agendamentoRecorrencia');
const tipoService = require('../services/agendamentoTipos');
const icsExport = require('../services/icsExport');
const googleCalendar = require('../services/googleCalendar');
const settingsStore = require('../services/settingsStore');

const router = express.Router();

function scheduleGooglePush(fn) {
  fn().catch(function(err) {
    console.warn('[Google Calendar]', err.message);
  });
}

function parseDataHora(data, hora) {
  if (!data || !hora) return null;
  var parts = data.split('-');
  var timeParts = hora.split(':');
  if (parts.length !== 3 || timeParts.length < 2) return null;
  var dt = new Date(
    parseInt(parts[0], 10),
    parseInt(parts[1], 10) - 1,
    parseInt(parts[2], 10),
    parseInt(timeParts[0], 10),
    parseInt(timeParts[1], 10),
    0,
    0
  );
  return isNaN(dt.getTime()) ? null : dt;
}

function normalizeDiasSemana(dias) {
  if (!Array.isArray(dias)) return [];
  return dias.map(function(d) { return parseInt(d, 10); }).filter(function(d) {
    return !isNaN(d) && d >= 0 && d <= 6;
  });
}

async function loadExpanded(inicio, fim) {
  var rules = await AgendamentoRecorrente.find({ ativo: true }).lean();
  return recorrenciaService.expandRecorrencias(rules, inicio, fim);
}

function enrichEvento(item) {
  var tipo = tipoService.normalizeTipo(item.tipo);
  return Object.assign({}, item, {
    tipo: tipo,
    cor: tipoService.corForTipo(tipo),
    google: item.origem === 'google' || !!item.googleEventId
  });
}

function enrichLista(lista) {
  return lista.map(enrichEvento);
}

async function loadPeriodo(inicio, fim) {
  var unicos = await Agendamento.find({
    dataHora: { $gte: inicio, $lte: fim }
  }).sort({ dataHora: 1 }).lean();

  var recorrentes = await loadExpanded(inicio, fim);
  return enrichLista(recorrenciaService.mergeAgendamentos(
    unicos.map(function(a) { return Object.assign({}, a, { recorrente: false }); }),
    recorrentes
  ));
}

function parseDateParam(str, endOfDay) {
  if (!str) return null;
  var parts = str.split('-');
  if (parts.length !== 3) return null;
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10) - 1;
  var d = parseInt(parts[2], 10);
  if (endOfDay) return new Date(y, m, d, 23, 59, 59, 999);
  return new Date(y, m, d, 0, 0, 0, 0);
}

router.get('/', async function(req, res) {
  try {
    var mes = parseInt(req.query.mes, 10);
    var ano = parseInt(req.query.ano, 10);

    if (!mes || !ano) {
      return res.status(400).json({ error: 'Parâmetros mes e ano são obrigatórios' });
    }

    var inicio = new Date(ano, mes - 1, 1, 0, 0, 0, 0);
    var fim = new Date(ano, mes, 0, 23, 59, 59, 999);

    var merged = await loadPeriodo(inicio, fim);
    res.json(merged);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/periodo', async function(req, res) {
  try {
    var inicio = parseDateParam(req.query.de, false);
    var fim = parseDateParam(req.query.ate, true);
    if (!inicio || !fim) {
      return res.status(400).json({ error: 'Parâmetros de e ate são obrigatórios (YYYY-MM-DD)' });
    }
    res.json(await loadPeriodo(inicio, fim));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/export/ics', async function(req, res) {
  try {
    var mes = parseInt(req.query.mes, 10);
    var ano = parseInt(req.query.ano, 10);
    var inicio;
    var fim;

    if (req.query.de && req.query.ate) {
      inicio = parseDateParam(req.query.de, false);
      fim = parseDateParam(req.query.ate, true);
    } else if (mes && ano) {
      inicio = new Date(ano, mes - 1, 1, 0, 0, 0, 0);
      fim = new Date(ano, mes, 0, 23, 59, 59, 999);
    } else {
      return res.status(400).json({ error: 'Informe mes e ano ou de e ate' });
    }

    var eventos = await loadPeriodo(inicio, fim);
    var ics = icsExport.buildIcs(eventos);
    var nome = 'agendamentos-' + (mes && ano ? (ano + '-' + pad2(mes)) : req.query.de) + '.ics';

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="' + nome + '"');
    res.send(ics);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

router.post('/google/sync', async function(req, res) {
  try {
    var mes = parseInt(req.query.mes, 10);
    var ano = parseInt(req.query.ano, 10);
    var result;

    if (req.query.de && req.query.ate) {
      var inicio = parseDateParam(req.query.de, false);
      var fim = parseDateParam(req.query.ate, true);
      if (!inicio || !fim) {
        return res.status(400).json({ error: 'Parâmetros de e ate inválidos' });
      }
      result = await googleCalendar.syncRange(inicio, fim);
    } else if (mes && ano) {
      result = await googleCalendar.syncMonth(mes, ano);
    } else {
      var now = new Date();
      result = await googleCalendar.syncMonth(now.getMonth() + 1, now.getFullYear());
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google/status', function(req, res) {
  try {
    res.json(googleCalendar.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/proximos', async function(req, res) {
  try {
    var agora = new Date();
    agora.setSeconds(0, 0);

    var fim = new Date(agora);
    fim.setDate(fim.getDate() + 60);

    var unicos = await Agendamento.find({
      dataHora: { $gte: agora }
    }).sort({ dataHora: 1 }).limit(12).lean();

    var recorrentes = await loadExpanded(agora, fim);
    recorrentes = recorrentes.filter(function(item) {
      return new Date(item.dataHora) >= agora;
    });

    var merged = recorrenciaService.mergeAgendamentos(
      unicos.map(function(a) { return Object.assign({}, a, { recorrente: false }); }),
      recorrentes
    ).slice(0, 10);

    res.json(enrichLista(merged));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/alertas', async function(req, res) {
  try {
    var agora = new Date();
    var windowMin = settingsStore.getMaxAlertWindowMinutes();
    var limite = new Date(agora.getTime() + windowMin * 60 * 1000);

    var unicos = await Agendamento.find({
      dataHora: { $gte: agora, $lte: limite }
    }).sort({ dataHora: 1 }).lean();

    var inicioDia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 0, 0, 0, 0);
    var fimDia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 23, 59, 59, 999);
    var recorrentes = await loadExpanded(inicioDia, fimDia);
    recorrentes = recorrentes.filter(function(item) {
      var t = new Date(item.dataHora).getTime();
      return t >= agora.getTime() && t <= limite.getTime();
    });

    var merged = recorrenciaService.mergeAgendamentos(
      unicos.map(function(a) { return Object.assign({}, a, { recorrente: false }); }),
      recorrentes
    );

    res.json(enrichLista(merged));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/recorrentes/:id/duplicar', async function(req, res) {
  try {
    var orig = await AgendamentoRecorrente.findById(req.params.id);
    if (!orig) {
      return res.status(404).json({ error: 'Rotina recorrente não encontrada' });
    }

    var copy = await AgendamentoRecorrente.create({
      titulo: orig.titulo + ' (cópia)',
      descricao: orig.descricao,
      hora: orig.hora,
      diasSemana: orig.diasSemana.slice(),
      dataInicio: orig.dataInicio,
      dataFim: orig.dataFim,
      tipo: orig.tipo || 'outro',
      ativo: true
    });

    res.status(201).json(copy);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/recorrentes/:id/toggle', async function(req, res) {
  try {
    var item = await AgendamentoRecorrente.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Rotina recorrente não encontrada' });
    }
    item.ativo = !item.ativo;
    await item.save();
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/recorrentes', async function(req, res) {
  try {
    var lista = await AgendamentoRecorrente.find().sort({ titulo: 1 }).lean();
    res.json(lista);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/recorrentes', async function(req, res) {
  try {
    var titulo = req.body.titulo;
    var descricao = req.body.descricao || '';
    var hora = req.body.hora;
    var diasSemana = normalizeDiasSemana(req.body.diasSemana);
    var dataInicio = req.body.dataInicio ? new Date(req.body.dataInicio) : new Date();
    var dataFim = req.body.dataFim ? new Date(req.body.dataFim) : null;

    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }
    if (!recorrenciaService.parseHora(hora)) {
      return res.status(400).json({ error: 'Hora inválida' });
    }
    if (!diasSemana.length) {
      return res.status(400).json({ error: 'Selecione ao menos um dia da semana' });
    }

    var item = await AgendamentoRecorrente.create({
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      hora: hora.trim(),
      diasSemana: diasSemana,
      dataInicio: dataInicio,
      dataFim: dataFim,
      tipo: tipoService.normalizeTipo(req.body.tipo),
      ativo: true
    });

    scheduleGooglePush(function() {
      return googleCalendar.pushRecurringRule(item.toObject());
    });

    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/recorrentes/:id', async function(req, res) {
  try {
    var update = {};
    if (req.body.titulo) update.titulo = req.body.titulo.trim();
    if (req.body.descricao !== undefined) update.descricao = req.body.descricao.trim();
    if (req.body.hora) {
      if (!recorrenciaService.parseHora(req.body.hora)) {
        return res.status(400).json({ error: 'Hora inválida' });
      }
      update.hora = req.body.hora.trim();
    }
    if (req.body.diasSemana) {
      var dias = normalizeDiasSemana(req.body.diasSemana);
      if (!dias.length) {
        return res.status(400).json({ error: 'Selecione ao menos um dia da semana' });
      }
      update.diasSemana = dias;
    }
    if (req.body.dataInicio) update.dataInicio = new Date(req.body.dataInicio);
    if (req.body.dataFim !== undefined) {
      update.dataFim = req.body.dataFim ? new Date(req.body.dataFim) : null;
    }
    if (req.body.ativo !== undefined) update.ativo = !!req.body.ativo;
    if (req.body.tipo !== undefined) update.tipo = tipoService.normalizeTipo(req.body.tipo);

    var item = await AgendamentoRecorrente.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    );

    if (!item) {
      return res.status(404).json({ error: 'Rotina recorrente não encontrada' });
    }

    scheduleGooglePush(function() {
      return googleCalendar.pushRecurringRule(item.toObject());
    });

    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/recorrentes/:id', async function(req, res) {
  try {
    var item = await AgendamentoRecorrente.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Rotina recorrente não encontrada' });
    }
    scheduleGooglePush(function() {
      return googleCalendar.removeRecurringRule(item.toObject());
    });
    await item.deleteOne();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var titulo = req.body.titulo;
    var data = req.body.data;
    var hora = req.body.hora;
    var descricao = req.body.descricao || '';

    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }

    var dataHora = parseDataHora(data, hora);
    if (!dataHora) {
      return res.status(400).json({ error: 'Data e hora inválidas' });
    }

    var agendamento = await Agendamento.create({
      titulo: titulo.trim(),
      dataHora: dataHora,
      descricao: descricao.trim(),
      tipo: tipoService.normalizeTipo(req.body.tipo)
    });

    res.status(201).json(enrichEvento(Object.assign({}, agendamento.toObject(), { recorrente: false })));

    scheduleGooglePush(function() {
      return googleCalendar.pushSingleAgendamento(agendamento.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    if (String(req.params.id).indexOf('rec:') === 0) {
      return res.status(400).json({ error: 'Use a edição de rotina recorrente para este agendamento' });
    }

    var titulo = req.body.titulo;
    var data = req.body.data;
    var hora = req.body.hora;
    var descricao = req.body.descricao;

    var update = {};
    if (titulo) update.titulo = titulo.trim();
    if (descricao !== undefined) update.descricao = descricao.trim();
    if (req.body.tipo !== undefined) update.tipo = tipoService.normalizeTipo(req.body.tipo);

    if (data && hora) {
      var dataHora = parseDataHora(data, hora);
      if (!dataHora) {
        return res.status(400).json({ error: 'Data e hora inválidas' });
      }
      update.dataHora = dataHora;
    }

    var agendamento = await Agendamento.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    );

    if (!agendamento) {
      return res.status(404).json({ error: 'Agendamento não encontrado' });
    }

    res.json(enrichEvento(Object.assign({}, agendamento.toObject(), { recorrente: false })));

    scheduleGooglePush(function() {
      return googleCalendar.pushSingleAgendamento(agendamento.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/mover', async function(req, res) {
  try {
    if (String(req.params.id).indexOf('rec:') === 0) {
      return res.status(400).json({ error: 'Rotinas recorrentes não podem ser arrastadas' });
    }

    var data = req.body.data;
    if (!data) {
      return res.status(400).json({ error: 'Data é obrigatória (YYYY-MM-DD)' });
    }

    var agendamento = await Agendamento.findById(req.params.id);
    if (!agendamento) {
      return res.status(404).json({ error: 'Agendamento não encontrado' });
    }

    var atual = new Date(agendamento.dataHora);
    var parts = data.split('-');
    if (parts.length !== 3) {
      return res.status(400).json({ error: 'Data inválida' });
    }

    var nova = new Date(
      parseInt(parts[0], 10),
      parseInt(parts[1], 10) - 1,
      parseInt(parts[2], 10),
      atual.getHours(),
      atual.getMinutes(),
      0,
      0
    );

    if (isNaN(nova.getTime())) {
      return res.status(400).json({ error: 'Data inválida' });
    }

    agendamento.dataHora = nova;
    await agendamento.save();

    res.json(enrichEvento(Object.assign({}, agendamento.toObject(), { recorrente: false })));

    scheduleGooglePush(function() {
      return googleCalendar.pushSingleAgendamento(agendamento.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    if (String(req.params.id).indexOf('rec:') === 0) {
      return res.status(400).json({ error: 'Use a exclusão de rotina recorrente para este agendamento' });
    }

    var agendamento = await Agendamento.findById(req.params.id);
    if (!agendamento) {
      return res.status(404).json({ error: 'Agendamento não encontrado' });
    }

    var snapshot = agendamento.toObject();
    await agendamento.deleteOne();
    scheduleGooglePush(function() {
      return googleCalendar.removeSingleAgendamento(snapshot);
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
