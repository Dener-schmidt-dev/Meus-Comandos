const express = require('express');
const Diagrama = require('../models/Diagrama');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    var filter = {};
    if (req.query.categoria) {
      filter.categoria = req.query.categoria;
    }
    var items = await Diagrama.find(filter)
      .select('-dados')
      .sort({ updatedAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async function(req, res) {
  try {
    var item = await Diagrama.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Diagrama não encontrado' });
    }
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var titulo = req.body.titulo;
    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }

    var item = await Diagrama.create({
      titulo: titulo.trim(),
      descricao: (req.body.descricao || '').trim(),
      categoria: (req.body.categoria || '').trim(),
      dados: req.body.dados || undefined,
      thumbnail: req.body.thumbnail || ''
    });

    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    var update = {};
    if (req.body.titulo !== undefined) update.titulo = String(req.body.titulo).trim();
    if (req.body.descricao !== undefined) update.descricao = String(req.body.descricao).trim();
    if (req.body.categoria !== undefined) update.categoria = String(req.body.categoria).trim();
    if (req.body.dados !== undefined) update.dados = req.body.dados;
    if (req.body.thumbnail !== undefined) update.thumbnail = req.body.thumbnail;

    var item = await Diagrama.findByIdAndUpdate(req.params.id, update, {
      new: true,
      runValidators: true
    });

    if (!item) {
      return res.status(404).json({ error: 'Diagrama não encontrado' });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/enviar-whatsapp', async function(req, res) {
  try {
    var item = await Diagrama.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Diagrama não encontrado' });
    }

    var whatsapp = require('../services/whatsapp');
    var imageUpload = require('../services/imageUpload');
    var fs = require('fs');
    var path = require('path');
    var { UPLOADS_DIR } = require('../config/upload');

    if (!whatsapp.isConfigured()) {
      return res.status(400).json({ error: 'WhatsApp não configurado. Vá em Configurações → Conectar.' });
    }

    var pngBase64 = req.body && req.body.pngBase64;
    if (!pngBase64) {
      return res.status(400).json({ error: 'Imagem do diagrama não enviada' });
    }

    var dir = path.join(UPLOADS_DIR, 'diagramas');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    var pngPath = path.join(dir, 'diagrama-' + item._id + '-' + Date.now() + '.png');
    var raw = String(pngBase64).replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(pngPath, Buffer.from(raw, 'base64'));

    var imageUrl = await imageUpload.uploadImagePublic(pngPath);
    var title = (item.titulo || 'Diagrama').trim();
    await whatsapp.sendImageMessage(title, imageUrl);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/duplicate', async function(req, res) {
  try {
    var original = await Diagrama.findById(req.params.id);
    if (!original) {
      return res.status(404).json({ error: 'Diagrama não encontrado' });
    }

    var copy = await Diagrama.create({
      titulo: original.titulo + ' (cópia)',
      descricao: original.descricao,
      categoria: original.categoria,
      dados: original.dados,
      thumbnail: original.thumbnail
    });

    res.status(201).json(copy);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var item = await Diagrama.findByIdAndDelete(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Diagrama não encontrado' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
