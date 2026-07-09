const express = require('express');
const Command = require('../models/Command');
const Category = require('../models/Category');
const googleDocs = require('../services/googleDocs');

const router = express.Router();

router.get('/', async function(req, res) {
  try {
    const filter = {};
    const { categoria, busca, sistema } = req.query;

    if (categoria) {
      filter.categoria = categoria;
    }

    if (sistema) {
      filter.sistema = sistema;
    }

    if (busca) {
      filter.$or = [
        { titulo: { $regex: busca, $options: 'i' } },
        { comando: { $regex: busca, $options: 'i' } }
      ];
    }

    const commands = await Command.find(filter)
      .populate('categoria', 'nome')
      .sort({ titulo: 1 });

    res.json(commands);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/export/runbook', async function(req, res) {
  try {
    var filter = {};
    var categoriaId = req.query.categoria || (req.body && req.body.categoria);
    var cat = null;

    if (categoriaId) {
      filter.categoria = categoriaId;
      cat = await Category.findById(categoriaId);
    }

    var commands = await Command.find(filter)
      .populate('categoria', 'nome')
      .sort({ titulo: 1 });

    if (!commands.length) {
      return res.status(400).json({ error: 'Nenhum comando encontrado para o runbook' });
    }

    var groupsMap = {};
    commands.forEach(function(cmd) {
      var catName = (cmd.categoria && cmd.categoria.nome) ? cmd.categoria.nome : 'Sem categoria';
      if (!groupsMap[catName]) {
        groupsMap[catName] = { categoria: catName, comandos: [] };
      }
      groupsMap[catName].comandos.push({
        titulo: cmd.titulo,
        comando: cmd.comando,
        sistema: cmd.sistema
      });
    });

    var groups = Object.keys(groupsMap).sort().map(function(key) {
      return groupsMap[key];
    });

    var categoriaLabel = cat ? googleDocs.sanitizeFilename(cat.nome) : 'todas';
    var titulo = cat ? ('Runbook — ' + cat.nome) : 'Runbook de Comandos';

    var result = await googleDocs.exportRunbook(groups, {
      titulo: titulo,
      filename: 'runbook-' + categoriaLabel + '-' + googleDocs.todaySuffix()
    });

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async function(req, res) {
  try {
    const { titulo, comando, categoria, sistema } = req.body;
    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }
    if (!comando || !comando.trim()) {
      return res.status(400).json({ error: 'Comando é obrigatório' });
    }
    if (!categoria) {
      return res.status(400).json({ error: 'Categoria é obrigatória' });
    }
    if (!sistema || !['VendaERP', 'eSaaS'].includes(sistema)) {
      return res.status(400).json({ error: 'Sistema é obrigatório (VendaERP ou eSaaS)' });
    }

    const command = await Command.create({
      titulo: titulo.trim(),
      comando: comando.trim(),
      categoria,
      sistema
    });

    const populated = await Command.findById(command._id).populate('categoria', 'nome');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async function(req, res) {
  try {
    const { titulo, comando, categoria, sistema } = req.body;
    const command = await Command.findByIdAndUpdate(
      req.params.id,
      {
        titulo: titulo ? titulo.trim() : undefined,
        comando: comando ? comando.trim() : undefined,
        categoria,
        sistema
      },
      { new: true, runValidators: true }
    ).populate('categoria', 'nome');

    if (!command) {
      return res.status(404).json({ error: 'Comando não encontrado' });
    }
    res.json(command);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async function(req, res) {
  try {
    const command = await Command.findByIdAndDelete(req.params.id);
    if (!command) {
      return res.status(404).json({ error: 'Comando não encontrado' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
