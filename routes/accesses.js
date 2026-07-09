const express = require('express');
const Access = require('../models/Access');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    const filter = {};
    const { busca } = req.query;

    if (busca) {
      filter.$or = [
        { titulo: { $regex: busca, $options: 'i' } },
        { usuario: { $regex: busca, $options: 'i' } },
        { url: { $regex: busca, $options: 'i' } },
        { observacoes: { $regex: busca, $options: 'i' } }
      ];
    }

    const accesses = await Access.find(filter).sort({ titulo: 1 });
    res.json(accesses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    const { titulo, usuario, senha, url, observacoes } = req.body;
    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }

    const access = await Access.create({
      titulo: titulo.trim(),
      usuario: usuario || '',
      senha: senha || '',
      url: url || '',
      observacoes: observacoes || ''
    });

    res.status(201).json(access);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    const { titulo, usuario, senha, url, observacoes } = req.body;
    const access = await Access.findByIdAndUpdate(
      req.params.id,
      {
        titulo: titulo ? titulo.trim() : undefined,
        usuario,
        senha,
        url,
        observacoes
      },
      { new: true, runValidators: true }
    );

    if (!access) {
      return res.status(404).json({ error: 'Acesso não encontrado' });
    }
    res.json(access);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    const access = await Access.findByIdAndDelete(req.params.id);
    if (!access) {
      return res.status(404).json({ error: 'Acesso não encontrado' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
