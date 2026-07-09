const express = require('express');
const Tarefa = require('../models/Tarefa');
const googleTasks = require('../services/googleTasks');

const router = express.Router();

function scheduleGooglePush(fn) {
  fn().catch(function(err) {
    console.warn('[Google Tasks]', err.message);
  });
}

function startOfDay(date) {
  var d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date) {
  var d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function parseData(str) {
  if (!str) return startOfDay(new Date());
  var parts = String(str).split('-');
  if (parts.length !== 3) return startOfDay(new Date());
  var dt = new Date(
    parseInt(parts[0], 10),
    parseInt(parts[1], 10) - 1,
    parseInt(parts[2], 10),
    12, 0, 0, 0
  );
  return isNaN(dt.getTime()) ? startOfDay(new Date()) : dt;
}

function resolveStatus(tarefa) {
  if (tarefa.status) return tarefa.status;
  return tarefa.concluida ? 'concluido' : 'a_fazer';
}

function applyStatusFields(update, status) {
  if (!status) return;
  update.status = status;
  if (status === 'concluido') {
    update.concluida = true;
    update.concluidaEm = update.concluidaEm || new Date();
  } else {
    update.concluida = false;
    update.concluidaEm = null;
  }
}

function normalizeTarefaDoc(doc) {
  if (!doc) return doc;
  var obj = doc.toObject ? doc.toObject() : doc;
  if (!obj.status) {
    obj.status = obj.concluida ? 'concluido' : 'a_fazer';
  }
  if (!obj.prioridade) {
    obj.prioridade = 'media';
  }
  return obj;
}

function dayRangeFromISO(str) {
  if (!str) {
    return { start: startOfDay(new Date()), end: endOfDay(new Date()) };
  }
  var parts = String(str).split('-');
  if (parts.length !== 3) {
    return { start: startOfDay(new Date()), end: endOfDay(new Date()) };
  }
  var start = new Date(
    parseInt(parts[0], 10),
    parseInt(parts[1], 10) - 1,
    parseInt(parts[2], 10),
    0, 0, 0, 0
  );
  if (isNaN(start.getTime())) {
    return { start: startOfDay(new Date()), end: endOfDay(new Date()) };
  }
  return { start: start, end: endOfDay(start) };
}

router.get('/stats', async function(req, res) {
  try {
    var rows = await Tarefa.aggregate([
      {
        $project: {
          status: {
            $cond: [
              { $eq: ['$status', 'concluido'] },
              'concluido',
              {
                $cond: [
                  { $eq: ['$status', 'em_andamento'] },
                  'em_andamento',
                  {
                    $cond: [
                      { $eq: ['$concluida', true] },
                      'concluido',
                      'a_fazer'
                    ]
                  }
                ]
              }
            ]
          }
        }
      },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    var aFazer = 0;
    var emAndamento = 0;
    var concluidas = 0;
    rows.forEach(function(row) {
      if (row._id === 'concluido') concluidas = row.count;
      else if (row._id === 'em_andamento') emAndamento = row.count;
      else aFazer += row.count;
    });
    var total = aFazer + emAndamento + concluidas;

    res.json({
      aFazer: aFazer,
      emAndamento: emAndamento,
      concluidas: concluidas,
      total: total,
      pendentes: aFazer + emAndamento,
      totalPendentes: aFazer + emAndamento,
      concluidasHoje: concluidas,
      totalConcluidas: concluidas
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async function(req, res) {
  try {
    var visao = req.query.visao || 'board';
    var filter = {};

    if (visao === 'board' || visao === 'todas') {
      filter = {};
    } else if (visao === 'hoje') {
      var range = dayRangeFromISO(req.query.data);
      filter.data = { $gte: range.start, $lte: range.end };
      filter.concluida = false;
    } else if (visao === 'reuniao') {
      var ontem = new Date();
      ontem.setDate(ontem.getDate() - 1);
      filter = {
        concluidaEm: { $gte: startOfDay(ontem), $lte: endOfDay(ontem) }
      };
    } else if (visao === 'concluidas') {
      filter.concluida = true;
      var periodo = req.query.periodo || '30d';
      if (periodo !== 'all') {
        var dias = periodo === '7d' ? 7 : 30;
        var desde = new Date();
        desde.setDate(desde.getDate() - dias);
        desde.setHours(0, 0, 0, 0);
        filter.concluidaEm = { $gte: desde };
      }
      if (req.query.de || req.query.ate) {
        var deRange = req.query.de ? dayRangeFromISO(req.query.de).start : null;
        var ateRange = req.query.ate ? dayRangeFromISO(req.query.ate).end : null;
        filter.concluidaEm = filter.concluidaEm || {};
        if (deRange) filter.concluidaEm.$gte = deRange;
        if (ateRange) filter.concluidaEm.$lte = ateRange;
      }
    } else if (visao === 'pendentes') {
      filter = { concluida: false };
      var filtro = req.query.filtro;
      if (filtro === 'atrasadas') {
        filter.data = { $lt: startOfDay(new Date()) };
      } else if (filtro === 'hoje') {
        var hojeRange = dayRangeFromISO(req.query.data);
        filter.data = { $gte: hojeRange.start, $lte: hojeRange.end };
      } else if (filtro === 'semana') {
        var inicioSemana = startOfDay(new Date());
        var fimSemana = new Date();
        fimSemana.setDate(fimSemana.getDate() + 7);
        filter.data = { $gte: inicioSemana, $lte: endOfDay(fimSemana) };
      }
    }

    var sort;
    if (visao === 'board' || visao === 'todas') {
      sort = { status: 1, data: 1, createdAt: -1 };
    } else if (visao === 'concluidas') {
      sort = { concluidaEm: -1 };
    } else if (visao === 'reuniao') {
      sort = { concluidaEm: 1 };
    } else if (visao === 'pendentes') {
      sort = { data: 1, createdAt: -1 };
    } else {
      sort = { createdAt: -1 };
    }

    var tarefas = await Tarefa.find(filter)
      .populate('tipo', 'nome cor')
      .sort(sort);

    if (visao === 'reuniao') {
      var ontemRef = new Date();
      ontemRef.setDate(ontemRef.getDate() - 1);
      return res.json({
        dataReferencia: ontemRef.toISOString(),
        tarefas: tarefas.map(normalizeTarefaDoc)
      });
    }

    res.json(tarefas.map(normalizeTarefaDoc));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google/status', function(req, res) {
  try {
    res.json(googleTasks.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/google/sync', async function(req, res) {
  try {
    var result = await googleTasks.syncAll();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var titulo = req.body.titulo;
    var descricao = req.body.descricao || '';
    var tipo = req.body.tipo;
    var data = parseData(req.body.data);

    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }
    if (!tipo) {
      return res.status(400).json({ error: 'Tipo da tarefa é obrigatório' });
    }

    var status = req.body.status || 'a_fazer';
    var prioridade = req.body.prioridade || 'media';
    var createFields = {
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      tipo: tipo,
      data: data,
      prioridade: prioridade
    };
    applyStatusFields(createFields, status);

    var tarefa = await Tarefa.create(createFields);

    var populated = await Tarefa.findById(tarefa._id).populate('tipo', 'nome cor');
    res.status(201).json(normalizeTarefaDoc(populated));

    scheduleGooglePush(function() {
      return googleTasks.pushSingleTarefa(tarefa.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    var titulo = req.body.titulo;
    var descricao = req.body.descricao;
    var tipo = req.body.tipo;

    var update = {};
    if (titulo) update.titulo = titulo.trim();
    if (descricao !== undefined) update.descricao = descricao.trim();
    if (tipo) update.tipo = tipo;
    if (req.body.data) update.data = parseData(req.body.data);
    if (req.body.prioridade) update.prioridade = req.body.prioridade;
    if (req.body.status) applyStatusFields(update, req.body.status);

    var tarefa = await Tarefa.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    ).populate('tipo', 'nome cor');

    if (!tarefa) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    res.json(normalizeTarefaDoc(tarefa));

    scheduleGooglePush(function() {
      return googleTasks.pushSingleTarefa(tarefa.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/status', async function(req, res) {
  try {
    var status = req.body.status;
    if (!status || !['a_fazer', 'em_andamento', 'concluido'].includes(status)) {
      return res.status(400).json({ error: 'Status inválido' });
    }

    var update = {};
    applyStatusFields(update, status);

    var tarefa = await Tarefa.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    ).populate('tipo', 'nome cor');

    if (!tarefa) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    res.json(normalizeTarefaDoc(tarefa));

    scheduleGooglePush(function() {
      return googleTasks.pushSingleTarefa(tarefa.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/concluir', async function(req, res) {
  try {
    var tarefa = await Tarefa.findByIdAndUpdate(
      req.params.id,
      { status: 'concluido', concluida: true, concluidaEm: new Date() },
      { new: true }
    ).populate('tipo', 'nome cor');

    if (!tarefa) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    res.json(normalizeTarefaDoc(tarefa));

    scheduleGooglePush(function() {
      return googleTasks.pushSingleTarefa(tarefa.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/desfazer', async function(req, res) {
  try {
    var tarefa = await Tarefa.findByIdAndUpdate(
      req.params.id,
      { status: 'a_fazer', concluida: false, concluidaEm: null },
      { new: true }
    ).populate('tipo', 'nome cor');

    if (!tarefa) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    res.json(normalizeTarefaDoc(tarefa));

    scheduleGooglePush(function() {
      return googleTasks.pushSingleTarefa(tarefa.toObject());
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var tarefa = await Tarefa.findById(req.params.id);
    if (!tarefa) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }
    var snapshot = tarefa.toObject();
    await tarefa.deleteOne();
    res.json({ success: true });

    scheduleGooglePush(function() {
      return googleTasks.removeSingleTarefa(snapshot);
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
