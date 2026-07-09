const express = require('express');
const baseDownloadService = require('../services/baseDownload');

const router = express.Router();

router.post('/execute', async function(req, res) {
  try {
    var sistema = (req.body.sistema || '').toLowerCase();
    var email = req.body.email;
    var result = await baseDownloadService.prepareDownload(sistema, email);

    await baseDownloadService.executeInTerminal(result.comando);

    res.json({
      ok: true,
      message: 'Comando enviado ao terminal',
      data: result
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var sistema = (req.body.sistema || '').toLowerCase();
    var email = req.body.email;
    var result = await baseDownloadService.prepareDownload(sistema, email);

    res.json({
      ok: true,
      message: 'Comando gerado com sucesso',
      data: result
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/preview', async function(req, res) {
  try {
    var sistema = (req.body.sistema || '').toLowerCase();
    var email = req.body.email;
    var result = await baseDownloadService.prepareDownload(sistema, email);
    res.json({ ok: true, data: result });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
