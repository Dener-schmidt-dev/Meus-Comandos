const express = require('express');
const Publicacao = require('../models/Publicacao');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    var list = await Publicacao.find().sort({ dataPublicacao: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/tipos', function(req, res) {
  res.json(Publicacao.TIPOS_API);
});

function normalizePayload(body) {
  if (!body.dataPublicacao) {
    return { error: 'Data e hora da publicação são obrigatórias' };
  }
  if (!body.publicadoPor || !String(body.publicadoPor).trim()) {
    return { error: 'Nome de quem publicou é obrigatório' };
  }

  var apis = Array.isArray(body.apis) ? body.apis : [];
  if (!apis.length) {
    return { error: 'Informe ao menos uma API publicada' };
  }

  var apisNormalizadas = apis.map(function(api) {
    return {
      nome: String(api.nome || '').trim(),
      versao: String(api.versao || '').trim(),
      tipo: api.tipo
    };
  }).filter(function(api) {
    return api.nome && api.versao && Publicacao.TIPOS_API.indexOf(api.tipo) !== -1;
  });

  if (!apisNormalizadas.length) {
    return { error: 'Preencha nome, versão e tipo de ao menos uma API' };
  }

  var tarefas = Array.isArray(body.tarefas) ? body.tarefas : [];
  var tarefasNormalizadas = tarefas.map(function(t) {
    return {
      nome: String(t.nome || '').trim(),
      linkTarefa: String(t.linkTarefa || '').trim(),
      linkPR: String(t.linkPR || '').trim()
    };
  }).filter(function(t) { return t.nome; });

  return {
    data: {
      dataPublicacao: new Date(body.dataPublicacao),
      publicadoPor: String(body.publicadoPor).trim(),
      apis: apisNormalizadas,
      tarefas: tarefasNormalizadas
    }
  };
}

router.post('/', async function(req, res) {
  try {
    var normalized = normalizePayload(req.body || {});
    if (normalized.error) {
      return res.status(400).json({ error: normalized.error });
    }

    var pub = new Publicacao(normalized.data);
    await pub.save();
    res.status(201).json(pub);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    var normalized = normalizePayload(req.body || {});
    if (normalized.error) {
      return res.status(400).json({ error: normalized.error });
    }

    var pub = await Publicacao.findByIdAndUpdate(
      req.params.id,
      normalized.data,
      { new: true, runValidators: true }
    );
    if (!pub) return res.status(404).json({ error: 'Publicação não encontrada' });
    res.json(pub);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var pub = await Publicacao.findByIdAndDelete(req.params.id);
    if (!pub) return res.status(404).json({ error: 'Publicação não encontrada' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
