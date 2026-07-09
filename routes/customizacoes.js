const express = require('express');
const fs = require('fs');
const path = require('path');
const CustomizacaoBoard = require('../models/CustomizacaoBoard');
const { uploadVideo, uploadDoc, VIDEOS_DIR, DOCS_DIR } = require('../config/upload');

const router = express.Router();
const STATUS = CustomizacaoBoard.STATUS;
const STATUS_INDEX = { a_fazer: 0, fazendo: 1, testando: 2, validada: 3 };

function pushHistorico(item, novoStatus, anterior) {
  var obs = '';
  if (anterior && STATUS_INDEX[novoStatus] < STATUS_INDEX[anterior]) {
    obs = 'Retorno de ' + labelStatus(anterior) + ' para ' + labelStatus(novoStatus);
  }
  item.historicoStatus.push({
    status: novoStatus,
    anterior: anterior || null,
    data: new Date(),
    observacao: obs
  });
}

function labelStatus(s) {
  var map = {
    a_fazer: 'A Fazer',
    fazendo: 'Fazendo',
    testando: 'Testando',
    validada: 'Validada'
  };
  return map[s] || s;
}

function normalizeLinksPR(links) {
  if (!Array.isArray(links)) return [];
  return links.map(function(l) {
    return {
      url: String(l.url || '').trim(),
      titulo: String(l.titulo || '').trim()
    };
  }).filter(function(l) { return l.url; });
}

router.get('/', async function(req, res) {
  try {
    var list = await CustomizacaoBoard.find().sort({ updatedAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async function(req, res) {
  try {
    var item = await CustomizacaoBoard.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Customização não encontrada' });
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    var body = req.body || {};
    var titulo = String(body.titulo || '').trim();
    if (!titulo) return res.status(400).json({ error: 'Título é obrigatório' });

    var status = body.status && STATUS.indexOf(body.status) !== -1 ? body.status : 'a_fazer';
    var item = new CustomizacaoBoard({
      titulo: titulo,
      descricao: String(body.descricao || '').trim(),
      status: status,
      linkTarefa: String(body.linkTarefa || '').trim(),
      linksPR: normalizeLinksPR(body.linksPR),
      emailParceiro: String(body.emailParceiro || '').trim(),
      prioridade: ['alta', 'media', 'baixa'].indexOf(body.prioridade) !== -1 ? body.prioridade : 'media'
    });
    pushHistorico(item, status, null);
    await item.save();
    res.status(201).json(item);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    var item = await CustomizacaoBoard.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Customização não encontrada' });

    var body = req.body || {};
    if (body.titulo != null) {
      var titulo = String(body.titulo).trim();
      if (!titulo) return res.status(400).json({ error: 'Título é obrigatório' });
      item.titulo = titulo;
    }
    if (body.descricao != null) item.descricao = String(body.descricao).trim();
    if (body.linkTarefa != null) item.linkTarefa = String(body.linkTarefa).trim();
    if (body.linksPR != null) item.linksPR = normalizeLinksPR(body.linksPR);
    if (body.emailParceiro != null) item.emailParceiro = String(body.emailParceiro).trim();
    if (body.prioridade != null && ['alta', 'media', 'baixa'].indexOf(body.prioridade) !== -1) {
      item.prioridade = body.prioridade;
    }
    if (body.documentoGoogleUrl != null) {
      item.documentoGoogleUrl = String(body.documentoGoogleUrl).trim();
    }

    await item.save();
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.patch('/:id/status', async function(req, res) {
  try {
    var item = await CustomizacaoBoard.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Customização não encontrada' });

    var novoStatus = req.body && req.body.status;
    if (!novoStatus || STATUS.indexOf(novoStatus) === -1) {
      return res.status(400).json({ error: 'Status inválido' });
    }
    if (item.status === novoStatus) return res.json(item);

    var anterior = item.status;
    item.status = novoStatus;
    pushHistorico(item, novoStatus, anterior);
    await item.save();
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/comentarios', async function(req, res) {
  try {
    var item = await CustomizacaoBoard.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Customização não encontrada' });

    var texto = String((req.body && req.body.texto) || '').trim();
    if (!texto) return res.status(400).json({ error: 'Comentário vazio' });

    item.comentarios.push({
      texto: texto,
      autor: String((req.body && req.body.autor) || '').trim()
    });
    await item.save();
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/documento', uploadDoc.single('documento'), async function(req, res) {
  try {
    var item = await CustomizacaoBoard.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Customização não encontrada' });
    if (!req.file) return res.status(400).json({ error: 'Arquivo do documento é obrigatório' });

    if (item.documentoArquivo) {
      var oldPath = path.join(DOCS_DIR, path.basename(item.documentoArquivo));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    item.documentoArquivo = 'docs/' + req.file.filename;
    item.documentoNome = req.file.originalname;
    await item.save();
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/video', uploadVideo.single('video'), async function(req, res) {
  try {
    var item = await CustomizacaoBoard.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Customização não encontrada' });
    if (!req.file) return res.status(400).json({ error: 'Arquivo de vídeo é obrigatório' });

    if (item.videoArquivo) {
      var oldPath = path.join(VIDEOS_DIR, path.basename(item.videoArquivo));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    item.videoArquivo = 'videos/' + req.file.filename;
    item.videoNome = req.file.originalname;
    await item.save();
    res.json(item);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    var item = await CustomizacaoBoard.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ error: 'Customização não encontrada' });

    if (item.documentoArquivo) {
      var docPath = path.join(DOCS_DIR, path.basename(item.documentoArquivo));
      if (fs.existsSync(docPath)) fs.unlinkSync(docPath);
    }
    if (item.videoArquivo) {
      var vidPath = path.join(VIDEOS_DIR, path.basename(item.videoArquivo));
      if (fs.existsSync(vidPath)) fs.unlinkSync(vidPath);
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
