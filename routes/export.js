const express = require('express');
const Command = require('../models/Command');
const Access = require('../models/Access');
const Tarefa = require('../models/Tarefa');
const TarefaTipo = require('../models/TarefaTipo');
const googleSheets = require('../services/googleSheets');
const googleAuth = require('../services/googleAuth');

const router = express.Router();

var MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

var MESES_CURTO = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

function ensureGoogle() {
  if (!googleAuth.isConnected()) {
    throw new Error('Conecte o Google em Configurações → Conectar');
  }
  if (!googleSheets.hasSheetsScope()) {
    throw new Error('Reconecte o Google para incluir o escopo Sheets');
  }
}

function monthRange(ano, mes) {
  var inicio = new Date(ano, mes - 1, 1, 0, 0, 0, 0);
  var fim = new Date(ano, mes, 0, 23, 59, 59, 999);
  return { inicio: inicio, fim: fim };
}

function parsePeriod(req) {
  var now = new Date();
  var mes = parseInt(req.body.mes || req.query.mes, 10) || (now.getMonth() + 1);
  var ano = parseInt(req.body.ano || req.query.ano, 10) || now.getFullYear();
  if (mes < 1 || mes > 12) mes = now.getMonth() + 1;
  if (ano < 2000 || ano > 2100) ano = now.getFullYear();
  return { mes: mes, ano: ano };
}

function formatDateBR(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('pt-BR');
}

router.get('/status', function(req, res) {
  try {
    res.json(googleSheets.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sheets/comandos', async function(req, res) {
  try {
    ensureGoogle();

    var commands = await Command.find().populate('categoria', 'nome').sort({ titulo: 1 }).lean();
    var rows = [['Título', 'Comando', 'Categoria', 'Sistema']];

    commands.forEach(function(cmd) {
      rows.push([
        cmd.titulo || '',
        cmd.comando || '',
        (cmd.categoria && cmd.categoria.nome) ? cmd.categoria.nome : '',
        cmd.sistema || ''
      ]);
    });

    var title = 'comandos-' + googleSheets.todaySuffix();
    var result = await googleSheets.createSpreadsheet(title, [
      { title: 'Comandos', rows: rows }
    ]);

    res.json({
      success: true,
      title: result.title,
      url: result.url,
      spreadsheetId: result.spreadsheetId,
      rows: rows.length - 1
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sheets/acessos', async function(req, res) {
  try {
    ensureGoogle();

    var accesses = await Access.find().sort({ titulo: 1 }).lean();
    var rows = [['Título', 'URL', 'Usuário', 'Observações']];

    accesses.forEach(function(acc) {
      rows.push([
        acc.titulo || '',
        acc.url || '',
        acc.usuario || '',
        acc.observacoes || ''
      ]);
    });

    var title = 'acessos-' + googleSheets.todaySuffix();
    var result = await googleSheets.createSpreadsheet(title, [
      { title: 'Acessos', rows: rows }
    ]);

    res.json({
      success: true,
      title: result.title,
      url: result.url,
      spreadsheetId: result.spreadsheetId,
      rows: rows.length - 1,
      note: 'Senhas não foram exportadas por segurança'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sheets/tarefas', async function(req, res) {
  try {
    ensureGoogle();

    var tarefas = await Tarefa.find().populate('tipo', 'nome').sort({ data: -1 }).lean();
    var rows = [['Título', 'Tipo', 'Data', 'Status', 'Concluída em']];

    tarefas.forEach(function(t) {
      rows.push([
        t.titulo || '',
        (t.tipo && t.tipo.nome) ? t.tipo.nome : '',
        formatDateBR(t.data),
        t.concluida ? 'Concluída' : 'Pendente',
        t.concluidaEm ? formatDateBR(t.concluidaEm) : ''
      ]);
    });

    var title = 'tarefas-' + googleSheets.todaySuffix();
    var result = await googleSheets.createSpreadsheet(title, [
      { title: 'Tarefas', rows: rows }
    ]);

    res.json({
      success: true,
      title: result.title,
      url: result.url,
      spreadsheetId: result.spreadsheetId,
      rows: rows.length - 1
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sheets/dashboard', async function(req, res) {
  try {
    ensureGoogle();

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
      { $match: { data: { $gte: range.inicio, $lte: range.fim } } },
      {
        $group: {
          _id: '$tipo',
          total: { $sum: 1 },
          concluidas: { $sum: { $cond: [{ $eq: ['$concluida', true] }, 1, 0] } }
        }
      },
      { $sort: { total: -1 } }
    ]);

    var tipos = await TarefaTipo.find().lean();
    var tiposMap = {};
    tipos.forEach(function(t) { tiposMap[String(t._id)] = t; });

    var resumoRows = [
      ['Período', MESES[periodo.mes - 1] + ' ' + periodo.ano],
      [],
      ['Indicador', 'Valor'],
      ['Total de tarefas (com data no mês)', total],
      ['Concluídas no mês', concluidas],
      ['Pendentes no mês', pendentes],
      ['Taxa de conclusão (%)', total > 0 ? Math.round((concluidas / total) * 100) : 0]
    ];

    var porTipoRows = [['Tipo', 'Total', 'Concluídas', 'Pendentes']];
    porTipoRaw.forEach(function(row) {
      var tipo = tiposMap[String(row._id)] || { nome: 'Sem tipo' };
      porTipoRows.push([
        tipo.nome,
        row.total,
        row.concluidas,
        row.total - row.concluidas
      ]);
    });

    var comparativoRows = [['Mês', 'Total', 'Concluídas', 'Taxa (%)']];
    for (var i = 5; i >= 0; i--) {
      var ref = new Date(periodo.ano, periodo.mes - 1 - i, 1);
      var m = ref.getMonth() + 1;
      var y = ref.getFullYear();
      var mr = monthRange(y, m);
      var totalMes = await Tarefa.countDocuments({ data: { $gte: mr.inicio, $lte: mr.fim } });
      var concluidasMes = await Tarefa.countDocuments({
        concluidaEm: { $gte: mr.inicio, $lte: mr.fim }
      });
      var taxa = totalMes > 0 ? Math.round((concluidasMes / totalMes) * 100) : 0;
      comparativoRows.push([
        MESES_CURTO[m - 1] + '/' + String(y).slice(-2),
        totalMes,
        concluidasMes,
        taxa
      ]);
    }

    var title = 'dashboard-' + periodo.ano + '-' + String(periodo.mes).padStart(2, '0') + '-' + googleSheets.todaySuffix();
    var result = await googleSheets.createSpreadsheet(title, [
      { title: 'Resumo', rows: resumoRows },
      { title: 'Por tipo', rows: porTipoRows },
      { title: 'Comparativo 6 meses', rows: comparativoRows }
    ]);

    res.json({
      success: true,
      title: result.title,
      url: result.url,
      spreadsheetId: result.spreadsheetId,
      periodo: MESES[periodo.mes - 1] + ' ' + periodo.ano
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
