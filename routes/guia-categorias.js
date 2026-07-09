const express = require('express');
const GuiaCategoria = require('../models/GuiaCategoria');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    var categorias = await GuiaCategoria.find().sort({ nome: 1 });
    res.json(categorias);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var nome = req.body.nome;
    if (!nome || !nome.trim()) {
      return res.status(400).json({ error: 'Nome da categoria é obrigatório' });
    }
    var categoria = await GuiaCategoria.create({ nome: nome.trim() });
    res.status(201).json(categoria);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ error: 'Categoria já existe' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var Tutorial = require('../models/Tutorial');
    var PassoAPasso = require('../models/PassoAPasso');
    var count = await Promise.all([
      Tutorial.countDocuments({ categoria: req.params.id }),
      PassoAPasso.countDocuments({ categoria: req.params.id })
    ]);
    if (count[0] > 0 || count[1] > 0) {
      return res.status(400).json({ error: 'Categoria possui tutoriais ou passos vinculados' });
    }
    await GuiaCategoria.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
