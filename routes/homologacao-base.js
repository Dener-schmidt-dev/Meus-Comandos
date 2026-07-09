const express = require('express');
const homologacaoService = require('../services/homologacaoBase');

const router = express.Router();

router.post('/preview', async function(req, res) {
  try {
    var email = req.body.email;
    var result = await homologacaoService.prepareHomologacao(email);
    res.json({ ok: true, data: result });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/execute', async function(req, res) {
  try {
    var email = req.body.email;
    var result = await homologacaoService.executeHomologacao(email);
    res.json({
      ok: true,
      message: 'Comando enviado ao terminal',
      data: result
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
