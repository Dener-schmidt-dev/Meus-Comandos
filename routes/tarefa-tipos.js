const express = require('express');
const TarefaTipo = require('../models/TarefaTipo');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    var tipos = await TarefaTipo.find().sort({ nome: 1 });
    res.json(tipos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var nome = req.body.nome;
    var cor = req.body.cor;
    if (!nome || !nome.trim()) {
      return res.status(400).json({ error: 'Nome do tipo é obrigatório' });
    }
    var tipo = await TarefaTipo.create({
      nome: nome.trim(),
      cor: typeof cor === 'number' ? cor : undefined
    });
    res.status(201).json(tipo);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ error: 'Tipo já existe' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var Tarefa = require('../models/Tarefa');
    var count = await Tarefa.countDocuments({ tipo: req.params.id });
    if (count > 0) {
      return res.status(400).json({ error: 'Tipo possui tarefas vinculadas' });
    }
    await TarefaTipo.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
