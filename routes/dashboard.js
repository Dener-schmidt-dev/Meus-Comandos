const express = require('express');
const Tarefa = require('../models/Tarefa');
const TarefaTipo = require('../models/TarefaTipo');

const router = express.Router();

var MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

var MESES_CURTO = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

function monthRange(ano, mes) {
  var inicio = new Date(ano, mes - 1, 1, 0, 0, 0, 0);
  var fim = new Date(ano, mes, 0, 23, 59, 59, 999);
  return { inicio: inicio, fim: fim };
}

function parsePeriod(req) {
  var now = new Date();
  var mes = parseInt(req.query.mes, 10) || (now.getMonth() + 1);
  var ano = parseInt(req.query.ano, 10) || now.getFullYear();
  if (mes < 1 || mes > 12) mes = now.getMonth() + 1;
  if (ano < 2000 || ano > 2100) ano = now.getFullYear();
  return { mes: mes, ano: ano };
}

router.get('/', async function(req, res) {
  try {
    var periodo = parsePeriod(req);
    var range = monthRange(periodo.ano, periodo.mes);

    var total = await Tarefa.countDocuments({
      data: { $gte: range.inicio, $lte: range.fim }
    });

    var pendentes = await Tarefa.countDocuments({
      data: { $gte: range.inicio, $lte: range.fim },
      concluida: false
    });

    var concluidas = await Tarefa.countDocuments({
      concluidaEm: { $gte: range.inicio, $lte: range.fim }
    });

    var porTipoRaw = await Tarefa.aggregate([
      {
        $match: {
          data: { $gte: range.inicio, $lte: range.fim }
        }
      },
      {
        $group: {
          _id: '$tipo',
          total: { $sum: 1 },
          concluidas: {
            $sum: { $cond: [{ $eq: ['$concluida', true] }, 1, 0] }
          }
        }
      },
      { $sort: { total: -1 } }
    ]);

    var tipos = await TarefaTipo.find().lean();
    var tiposMap = {};
    tipos.forEach(function(t) { tiposMap[String(t._id)] = t; });

    var porTipo = porTipoRaw.map(function(row) {
      var tipo = tiposMap[String(row._id)] || { nome: 'Sem tipo', cor: 0 };
      return {
        tipoId: row._id,
        nome: tipo.nome,
        cor: tipo.cor || 0,
        total: row.total,
        concluidas: row.concluidas,
        pendentes: row.total - row.concluidas
      };
    });

    var comparativoMensal = [];
    for (var i = 5; i >= 0; i--) {
      var ref = new Date(periodo.ano, periodo.mes - 1 - i, 1);
      var m = ref.getMonth() + 1;
      var y = ref.getFullYear();
      var mr = monthRange(y, m);

      var totalMes = await Tarefa.countDocuments({
        data: { $gte: mr.inicio, $lte: mr.fim }
      });

      var concluidasMes = await Tarefa.countDocuments({
        concluidaEm: { $gte: mr.inicio, $lte: mr.fim }
      });

      var taxa = totalMes > 0 ? Math.round((concluidasMes / totalMes) * 100) : 0;

      comparativoMensal.push({
        mes: m,
        ano: y,
        label: MESES_CURTO[m - 1] + '/' + String(y).slice(-2),
        labelLongo: MESES[m - 1] + ' ' + y,
        total: totalMes,
        concluidas: concluidasMes,
        taxa: taxa,
        atual: i === 0
      });
    }

    res.json({
      periodo: {
        mes: periodo.mes,
        ano: periodo.ano,
        label: MESES[periodo.mes - 1] + ' ' + periodo.ano
      },
      resumo: {
        total: total,
        concluidas: concluidas,
        pendentes: pendentes
      },
      porTipo: porTipo,
      comparativoMensal: comparativoMensal
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
