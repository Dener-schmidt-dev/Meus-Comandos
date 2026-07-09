const fs = require('fs');
const path = require('path');
const Category = require('../models/Category');
const Command = require('../models/Command');
const Access = require('../models/Access');
const Agendamento = require('../models/Agendamento');
const AgendamentoRecorrente = require('../models/AgendamentoRecorrente');
const Tutorial = require('../models/Tutorial');
const PassoAPasso = require('../models/PassoAPasso');
const GuiaCategoria = require('../models/GuiaCategoria');
const TarefaTipo = require('../models/TarefaTipo');
const Tarefa = require('../models/Tarefa');
const Diagrama = require('../models/Diagrama');
const Conta = require('../models/Conta');
const Publicacao = require('../models/Publicacao');
const googleDrive = require('./googleDrive');
const emailNotifications = require('./emailNotifications');
const uploadsZip = require('./uploadsZip');
const settingsStore = require('./settingsStore');
const { UPLOADS_DIR } = require('../config/upload');

const BACKUP_DIR = path.join(__dirname, '..', 'backups');
const DOCUMENTOS_DIR = path.join(__dirname, '..', 'documentos');
const MAX_BACKUPS = 3;
const STARTUP_BACKUP_MIN_HOURS = 6;

function collectDocumentosTemplates() {
  if (!fs.existsSync(DOCUMENTOS_DIR)) return [];
  return fs.readdirSync(DOCUMENTOS_DIR)
    .filter(function(f) { return f.toLowerCase().endsWith('.docx'); })
    .map(function(f) {
      return {
        filename: f,
        data: fs.readFileSync(path.join(DOCUMENTOS_DIR, f)).toString('base64')
      };
    });
}

function restoreDocumentosTemplates(templates) {
  if (!templates || !templates.length) return { restored: 0 };
  if (!fs.existsSync(DOCUMENTOS_DIR)) {
    fs.mkdirSync(DOCUMENTOS_DIR, { recursive: true });
  }
  templates.forEach(function(t) {
    if (!t || !t.filename || !t.data) return;
    fs.writeFileSync(path.join(DOCUMENTOS_DIR, t.filename), Buffer.from(t.data, 'base64'));
  });
  return { restored: templates.length };
}

function restoreSettingsFromBackup(data) {
  if (!data || !data.settings) return { skipped: true };
  fs.writeFileSync(settingsStore.SETTINGS_FILE, JSON.stringify(data.settings, null, 2), 'utf8');
  if (data.googleTokens) {
    settingsStore.saveTokens(data.googleTokens);
  }
  return { restored: true, hasTokens: !!data.googleTokens };
}

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return y + '-' + m + '-' + d + '_' + h + '-' + min;
}

async function createBackup() {
  ensureBackupDir();

  const [categories, commands, accesses, agendamentos, agendamentosRecorrentes, tutorials, passosAPasso, guiaCategorias, tarefaTipos, tarefas, diagramas, contas, publicacoes] = await Promise.all([
    Category.find().lean(),
    Command.find().lean(),
    Access.find().lean(),
    Agendamento.find().lean(),
    AgendamentoRecorrente.find().lean(),
    Tutorial.find().lean(),
    PassoAPasso.find().lean(),
    GuiaCategoria.find().lean(),
    TarefaTipo.find().lean(),
    Tarefa.find().lean(),
    Diagrama.find().lean(),
    Conta.find().lean(),
    Publicacao.find().lean()
  ]);

  const documentosTemplates = collectDocumentosTemplates();

  const backup = {
    createdAt: new Date().toISOString(),
    version: 9,
    data: {
      categories,
      commands,
      accesses,
      agendamentos,
      agendamentosRecorrentes,
      guiaCategorias,
      tutorials,
      passosAPasso,
      tarefaTipos,
      tarefas,
      diagramas,
      contas,
      publicacoes,
      settings: settingsStore.getSettings(),
      googleTokens: settingsStore.getTokens(),
      documentosTemplates: documentosTemplates
    }
  };

  const filename = 'backup_' + formatDate(new Date()) + '.json';
  const filepath = path.join(BACKUP_DIR, filename);
  const dateSuffix = filename.replace(/^backup_/, '').replace(/\.json$/, '');

  fs.writeFileSync(filepath, JSON.stringify(backup, null, 2), 'utf8');
  cleanOldBackups();

  var drive = await googleDrive.uploadIfEnabled(filepath, filename);

  var uploadsResult = { skipped: true, reason: 'disabled' };
  var creds = settingsStore.getGoogleCredentials();
  if (creds.includeUploadsOnBackup) {
    try {
      uploadsResult = await createUploadsZipBackup(dateSuffix);
      if (!uploadsResult.skipped && uploadsResult.zipPath) {
        uploadsResult.drive = await googleDrive.uploadUploadsZipIfEnabled(
          uploadsResult.zipPath,
          uploadsResult.zipFilename
        );
      }
    } catch (err) {
      uploadsResult = { skipped: false, error: err.message };
      console.warn('[Backup] Uploads ZIP:', err.message);
    }
  }

  var result = { filename: filename, filepath: filepath, drive: drive, uploads: uploadsResult, counts: {
    categories: categories.length,
    commands: commands.length,
    accesses: accesses.length,
    agendamentos: agendamentos.length,
    agendamentosRecorrentes: agendamentosRecorrentes.length,
    tutorials: tutorials.length,
    passosAPasso: passosAPasso.length,
    guiaCategorias: guiaCategorias.length,
    tarefaTipos: tarefaTipos.length,
    tarefas: tarefas.length,
    diagramas: diagramas.length,
    contas: contas.length,
    publicacoes: publicacoes.length,
    documentosTemplates: documentosTemplates.length
  }};

  emailNotifications.notifyBackupSuccess(result).catch(function(err) {
    console.warn('[Google Gmail]', err.message);
  });

  return result;
}

async function createUploadsZipBackup(dateSuffix) {
  if (uploadsZip.isEmptyUploads()) {
    return { skipped: true, reason: 'empty' };
  }

  var zipFilename = 'uploads_' + dateSuffix + '.zip';
  var zipPath = path.join(BACKUP_DIR, zipFilename);
  var zipped = await uploadsZip.createZip(UPLOADS_DIR, zipPath);
  if (zipped.skipped) return zipped;

  cleanOldUploadsZips();
  return {
    skipped: false,
    zipFilename: zipFilename,
    zipPath: zipPath,
    size: zipped.size
  };
}

function cleanOldUploadsZips() {
  ensureBackupDir();
  var files = fs.readdirSync(BACKUP_DIR)
    .filter(function(f) { return f.startsWith('uploads_') && f.endsWith('.zip'); })
    .map(function(f) {
      return {
        name: f,
        path: path.join(BACKUP_DIR, f),
        time: fs.statSync(path.join(BACKUP_DIR, f)).mtime.getTime()
      };
    })
    .sort(function(a, b) { return b.time - a.time; });

  if (files.length > MAX_BACKUPS) {
    files.slice(MAX_BACKUPS).forEach(function(file) {
      fs.unlinkSync(file.path);
    });
  }
}

function cleanOldBackups() {
  ensureBackupDir();
  const files = fs.readdirSync(BACKUP_DIR)
    .filter(function(f) { return f.startsWith('backup_') && f.endsWith('.json'); })
    .map(function(f) {
      return {
        name: f,
        path: path.join(BACKUP_DIR, f),
        time: fs.statSync(path.join(BACKUP_DIR, f)).mtime.getTime()
      };
    })
    .sort(function(a, b) { return b.time - a.time; });

  if (files.length > MAX_BACKUPS) {
    files.slice(MAX_BACKUPS).forEach(function(file) {
      fs.unlinkSync(file.path);
    });
  }

  return Math.min(files.length, MAX_BACKUPS);
}

function shouldCreateStartupBackup() {
  var backups = listBackups();
  if (!backups.length) return true;
  var last = new Date(backups[0].createdAt);
  var hours = (Date.now() - last.getTime()) / (1000 * 60 * 60);
  return hours >= STARTUP_BACKUP_MIN_HOURS;
}

function listBackups() {
  ensureBackupDir();
  return fs.readdirSync(BACKUP_DIR)
    .filter(function(f) { return f.startsWith('backup_') && f.endsWith('.json'); })
    .map(function(f) {
      const stat = fs.statSync(path.join(BACKUP_DIR, f));
      var zipName = uploadsZip.uploadsZipNameFromBackupJson(f);
      var zipPath = zipName ? path.join(BACKUP_DIR, zipName) : null;
      var hasUploadsZip = !!(zipPath && fs.existsSync(zipPath));
      var uploadsZipSize = hasUploadsZip ? fs.statSync(zipPath).size : 0;
      return {
        filename: f,
        size: stat.size,
        createdAt: stat.mtime,
        hasUploadsZip: hasUploadsZip,
        uploadsZipFilename: hasUploadsZip ? zipName : null,
        uploadsZipSize: uploadsZipSize
      };
    })
    .sort(function(a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
}

function getUploadsInfo() {
  return uploadsZip.getUploadsInfo();
}

async function restoreUploadsForBackup(backupFilename, options) {
  options = options || {};
  var zipName = uploadsZip.uploadsZipNameFromBackupJson(backupFilename);
  if (!zipName) {
    throw new Error('Nome de backup inválido');
  }

  var localZip = path.join(BACKUP_DIR, zipName);
  var tempZip = null;

  try {
    if (fs.existsSync(localZip)) {
      uploadsZip.extractZip(localZip, UPLOADS_DIR);
      return { source: 'local', zipFilename: zipName };
    }

    if (options.fromDrive !== false && googleDrive.findDriveFileByName) {
      tempZip = path.join(BACKUP_DIR, '_temp_' + zipName);
      await googleDrive.downloadUploadsZipByName(zipName, tempZip);
      uploadsZip.extractZip(tempZip, UPLOADS_DIR);
      return { source: 'drive', zipFilename: zipName };
    }

    throw new Error('ZIP de uploads não encontrado localmente nem no Drive');
  } finally {
    if (tempZip && fs.existsSync(tempZip)) {
      try { fs.unlinkSync(tempZip); } catch (e) {}
    }
  }
}

async function restoreBackup(filename, options) {
  options = options || {};
  const filepath = path.join(BACKUP_DIR, filename);

  if (!fs.existsSync(filepath)) {
    throw new Error('Backup não encontrado');
  }

  const backup = JSON.parse(fs.readFileSync(filepath, 'utf8'));
  const data = backup.data;

  await Promise.all([
    Category.deleteMany({}),
    Command.deleteMany({}),
    Access.deleteMany({}),
    Agendamento.deleteMany({}),
    AgendamentoRecorrente.deleteMany({}),
    Tutorial.deleteMany({}),
    PassoAPasso.deleteMany({}),
    GuiaCategoria.deleteMany({}),
    TarefaTipo.deleteMany({}),
    Tarefa.deleteMany({}),
    Diagrama.deleteMany({}),
    Conta.deleteMany({}),
    Publicacao.deleteMany({})
  ]);

  if (data.categories && data.categories.length) {
    await Category.insertMany(data.categories.map(function(c) {
      return { _id: c._id, nome: c.nome, createdAt: c.createdAt, updatedAt: c.updatedAt };
    }));
  }

  if (data.commands && data.commands.length) {
    await Command.insertMany(data.commands.map(function(c) {
      return {
        _id: c._id,
        titulo: c.titulo,
        comando: c.comando,
        categoria: c.categoria,
        sistema: c.sistema,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt
      };
    }));
  }

  if (data.accesses && data.accesses.length) {
    await Access.insertMany(data.accesses.map(function(a) {
      return {
        _id: a._id,
        titulo: a.titulo,
        usuario: a.usuario,
        senha: a.senha,
        url: a.url,
        observacoes: a.observacoes,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt
      };
    }));
  }

  if (data.agendamentos && data.agendamentos.length) {
    await Agendamento.insertMany(data.agendamentos.map(function(a) {
      return {
        _id: a._id,
        titulo: a.titulo,
        dataHora: a.dataHora,
        descricao: a.descricao,
        tipo: a.tipo || 'outro',
        origem: a.origem || 'local',
        googleEventId: a.googleEventId || null,
        googleUpdated: a.googleUpdated || null,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt
      };
    }));
  }

  if (data.agendamentosRecorrentes && data.agendamentosRecorrentes.length) {
    await AgendamentoRecorrente.insertMany(data.agendamentosRecorrentes.map(function(a) {
      return {
        _id: a._id,
        titulo: a.titulo,
        descricao: a.descricao,
        hora: a.hora,
        diasSemana: a.diasSemana,
        dataInicio: a.dataInicio,
        dataFim: a.dataFim,
        ativo: a.ativo !== false,
        tipo: a.tipo || 'outro',
        googleEventId: a.googleEventId || null,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt
      };
    }));
  }

  if (data.guiaCategorias && data.guiaCategorias.length) {
    await GuiaCategoria.insertMany(data.guiaCategorias.map(function(c) {
      return { _id: c._id, nome: c.nome, createdAt: c.createdAt, updatedAt: c.updatedAt };
    }));
  }

  if (data.tutorials && data.tutorials.length) {
    await Tutorial.insertMany(data.tutorials.map(function(t) {
      return {
        _id: t._id,
        titulo: t.titulo,
        arquivo: t.arquivo,
        nomeOriginal: t.nomeOriginal,
        mimetype: t.mimetype,
        categoria: t.categoria,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt
      };
    }));
  }

  if (data.passosAPasso && data.passosAPasso.length) {
    await PassoAPasso.insertMany(data.passosAPasso.map(function(p) {
      return {
        _id: p._id,
        titulo: p.titulo,
        categoria: p.categoria,
        passos: p.passos,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      };
    }));
  }

  if (data.tarefaTipos && data.tarefaTipos.length) {
    await TarefaTipo.insertMany(data.tarefaTipos.map(function(t) {
      return {
        _id: t._id,
        nome: t.nome,
        cor: t.cor,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt
      };
    }));
  }

  if (data.tarefas && data.tarefas.length) {
    await Tarefa.insertMany(data.tarefas.map(function(t) {
      return {
        _id: t._id,
        titulo: t.titulo,
        descricao: t.descricao,
        tipo: t.tipo,
        data: t.data,
        status: t.status || (t.concluida ? 'concluido' : 'a_fazer'),
        prioridade: t.prioridade || 'media',
        concluida: t.concluida,
        concluidaEm: t.concluidaEm,
        origem: t.origem || 'local',
        googleTaskId: t.googleTaskId || null,
        googleTaskListId: t.googleTaskListId || null,
        googleUpdated: t.googleUpdated || null,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt
      };
    }));
  }

  if (data.diagramas && data.diagramas.length) {
    await Diagrama.insertMany(data.diagramas.map(function(d) {
      return {
        _id: d._id,
        titulo: d.titulo,
        descricao: d.descricao,
        categoria: d.categoria,
        dados: d.dados,
        thumbnail: d.thumbnail,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt
      };
    }));
  }

  if (data.contas && data.contas.length) {
    await Conta.insertMany(data.contas.map(function(c) {
      return {
        _id: c._id,
        nome: c.nome,
        valorTotal: c.valorTotal,
        valorMensalPadrao: c.valorMensalPadrao,
        recorrente: !!c.recorrente,
        encerrada: !!c.encerrada,
        cor: c.cor,
        pagamentos: c.pagamentos || [],
        createdAt: c.createdAt,
        updatedAt: c.updatedAt
      };
    }));
  }

  if (data.publicacoes && data.publicacoes.length) {
    await Publicacao.insertMany(data.publicacoes.map(function(p) {
      return {
        _id: p._id,
        dataPublicacao: p.dataPublicacao,
        publicadoPor: p.publicadoPor,
        apis: p.apis || [],
        tarefas: p.tarefas || [],
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      };
    }));
  }

  var settingsRestored = null;
  if (options.restoreSettings !== false && data.settings) {
    settingsRestored = restoreSettingsFromBackup(data);
  }

  var documentosRestored = null;
  if (options.restoreSettings !== false && data.documentosTemplates && data.documentosTemplates.length) {
    documentosRestored = restoreDocumentosTemplates(data.documentosTemplates);
  }

  var uploadsRestored = null;
  if (options.restoreUploads) {
    try {
      uploadsRestored = await restoreUploadsForBackup(filename, {
        fromDrive: options.fromDrive !== false
      });
    } catch (err) {
      uploadsRestored = { error: err.message };
    }
  }

  return {
    categories: (data.categories || []).length,
    commands: (data.commands || []).length,
    accesses: (data.accesses || []).length,
    agendamentos: (data.agendamentos || []).length,
    agendamentosRecorrentes: (data.agendamentosRecorrentes || []).length,
    guiaCategorias: (data.guiaCategorias || []).length,
    tutorials: (data.tutorials || []).length,
    passosAPasso: (data.passosAPasso || []).length,
    tarefaTipos: (data.tarefaTipos || []).length,
    tarefas: (data.tarefas || []).length,
    diagramas: (data.diagramas || []).length,
    contas: (data.contas || []).length,
    publicacoes: (data.publicacoes || []).length,
    settings: settingsRestored,
    documentos: documentosRestored,
    uploads: uploadsRestored
  };
}

module.exports = {
  createBackup,
  listBackups,
  restoreBackup,
  restoreUploadsForBackup,
  getUploadsInfo,
  createUploadsZipBackup,
  cleanOldBackups,
  shouldCreateStartupBackup,
  BACKUP_DIR,
  MAX_BACKUPS
};

ensureBackupDir();
cleanOldBackups();
