const express = require('express');
const Category = require('../models/Category');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    const categories = await Category.find().sort({ nome: 1 });
    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    const { nome } = req.body;
    if (!nome || !nome.trim()) {
      return res.status(400).json({ error: 'Nome da categoria é obrigatório' });
    }
    const category = await Category.create({ nome: nome.trim() });
    res.status(201).json(category);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ error: 'Categoria já existe' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    const Command = require('../models/Command');
    const count = await Command.countDocuments({ categoria: req.params.id });
    if (count > 0) {
      return res.status(400).json({ error: 'Categoria possui comandos vinculados' });
    }
    await Category.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
