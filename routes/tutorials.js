const express = require('express');
const fs = require('fs');
const path = require('path');
const Tutorial = require('../models/Tutorial');
const { uploadVideo, VIDEOS_DIR } = require('../config/upload');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    var filter = {};
    if (req.query.categoria) {
      filter.categoria = req.query.categoria;
    }
    var tutorials = await Tutorial.find(filter)
      .populate('categoria', 'nome')
      .sort({ createdAt: -1 });
    res.json(tutorials);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', uploadVideo.single('video'), async function(req, res) {
  try {
    var titulo = req.body.titulo;
    var categoria = req.body.categoria || null;
    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Vídeo é obrigatório' });
    }

    var tutorial = await Tutorial.create({
      titulo: titulo.trim(),
      arquivo: 'videos/' + req.file.filename,
      nomeOriginal: req.file.originalname,
      mimetype: req.file.mimetype,
      categoria: categoria || undefined
    });

    var populated = await Tutorial.findById(tutorial._id).populate('categoria', 'nome');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', uploadVideo.single('video'), async function(req, res) {
  try {
    var tutorial = await Tutorial.findById(req.params.id);
    if (!tutorial) {
      return res.status(404).json({ error: 'Tutorial não encontrado' });
    }

    var titulo = req.body.titulo;
    var categoria = req.body.categoria;

    if (titulo && titulo.trim()) {
      tutorial.titulo = titulo.trim();
    }
    if (categoria !== undefined) {
      tutorial.categoria = categoria || undefined;
    }

    if (req.file) {
      var oldPath = path.join(VIDEOS_DIR, path.basename(tutorial.arquivo));
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
      tutorial.arquivo = 'videos/' + req.file.filename;
      tutorial.nomeOriginal = req.file.originalname;
      tutorial.mimetype = req.file.mimetype;
    }

    await tutorial.save();
    var populated = await Tutorial.findById(tutorial._id).populate('categoria', 'nome');
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var tutorial = await Tutorial.findByIdAndDelete(req.params.id);
    if (!tutorial) {
      return res.status(404).json({ error: 'Tutorial não encontrado' });
    }

    var filepath = path.join(VIDEOS_DIR, path.basename(tutorial.arquivo));
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
