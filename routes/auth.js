const express = require('express');
const authService = require('../services/auth');

const router = express.Router();

router.post('/login', async function(req, res) {
  try {
    var result = await authService.login(req.body.usuario, req.body.senha);
    if (!result.ok) {
      return res.status(401).json({ error: result.error });
    }
    res.json({ usuario: result.usuario });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
