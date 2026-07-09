const express = require('express');
const fs = require('fs');
const path = require('path');
const PassoAPasso = require('../models/PassoAPasso');
const googleDocs = require('../services/googleDocs');
const { uploadImage, IMAGES_DIR } = require('../config/upload');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    var filter = {};
    if (req.query.categoria) {
      filter.categoria = req.query.categoria;
    }
    var items = await PassoAPasso.find(filter)
      .populate('categoria', 'nome')
      .sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async function(req, res) {
  try {
    var item = await PassoAPasso.findById(req.params.id).populate('categoria', 'nome');
    if (!item) {
      return res.status(404).json({ error: 'Passo a passo não encontrado' });
    }
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/upload-imagem', uploadImage.single('imagem'), function(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Imagem é obrigatória' });
    }
    res.json({ path: 'images/' + req.file.filename });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var titulo = req.body.titulo;
    var passos = req.body.passos;
    var categoria = req.body.categoria || null;

    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }
    if (!passos || !passos.length) {
      return res.status(400).json({ error: 'Adicione pelo menos um passo' });
    }

    var item = await PassoAPasso.create({
      titulo: titulo.trim(),
      categoria: categoria || undefined,
      passos: passos
    });

    var populated = await PassoAPasso.findById(item._id).populate('categoria', 'nome');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    var titulo = req.body.titulo;
    var passos = req.body.passos;
    var categoria = req.body.categoria;

    var item = await PassoAPasso.findByIdAndUpdate(
      req.params.id,
      {
        titulo: titulo ? titulo.trim() : undefined,
        passos: passos,
        categoria: categoria
      },
      { new: true, runValidators: true }
    ).populate('categoria', 'nome');

    if (!item) {
      return res.status(404).json({ error: 'Passo a passo não encontrado' });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/export/google-doc', async function(req, res) {
  try {
    var item = await PassoAPasso.findById(req.params.id).populate('categoria', 'nome');
    if (!item) {
      return res.status(404).json({ error: 'Passo a passo não encontrado' });
    }
    var result = await googleDocs.exportPassoAPasso(item);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var item = await PassoAPasso.findByIdAndDelete(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Passo a passo não encontrado' });
    }

    item.passos.forEach(function(passo) {
      (passo.blocos || []).forEach(function(bloco) {
        if (bloco.tipo === 'imagem' && bloco.conteudo) {
          var filepath = path.join(IMAGES_DIR, path.basename(bloco.conteudo));
          if (fs.existsSync(filepath)) {
            fs.unlinkSync(filepath);
          }
        }
      });
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
