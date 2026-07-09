const express = require('express');
const customizacaoDoc = require('../services/customizacaoDoc');
const { uploadImage } = require('../config/upload');

const router = express.Router();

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

router.post('/preview', function(req, res) {
  try {
    res.json({ html: customizacaoDoc.buildPreviewHtml(req.body || {}) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/export/docx', function(req, res) {
  try {
    var data = req.body || {};
    if (!data.titulo || !String(data.titulo).trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }
    var titulo = String(data.titulo).trim();
    var buffer = customizacaoDoc.generateDocxBuffer(data);
    var filename = 'CUSTOMIZAÇÃO _ ' + titulo.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) + '.docx';

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/export/google-doc', async function(req, res) {
  try {
    var data = req.body || {};
    if (!data.titulo || !String(data.titulo).trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }
    var result = await customizacaoDoc.exportToGoogleDoc(data);
    res.json({
      success: true,
      title: result.title,
      url: result.url,
      documentId: result.documentId
    });
  } catch (err) {
    console.error('[Customizacao] Google Doc export failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
