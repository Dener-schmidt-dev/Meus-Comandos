const mongoose = require('mongoose');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const MONGO_BIN = process.env.MONGO_BIN || 'C:\\mongo\\bin';
const BASESISTEMA_DB = process.env.BASESISTEMA_DB || 'BaseSistemaWL';

const URI_TEMPLATES = {
  esaas_admin: 'mongodb+srv://admin:N%40odevo1$@wl{DBSERVER}.esaas.com.br/{ID}?readPreference=secondaryPreferred&ssl=false',
  esaas_readonly: 'mongodb+srv://readonly:zT%25eE3M%21LH21%23%24CJ5or0@wl{DBSERVER}.esaas.com.br/{ID}?readPreference=secondaryPreferred&ssl=false',
  vendaerp: 'mongodb+srv://readonly:zT%25eE3M%21LH21%23%24CJ5or0@wl{DBSERVER}.aprendaerp.com.br/{ID}?readPreference=secondaryPreferred&ssl=false'
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDbServer(user) {
  if (user.dbserver != null && user.dbserver !== '') {
    return parseInt(user.dbserver, 10);
  }
  if (user.DbServer != null && user.DbServer !== '') {
    return parseInt(user.DbServer, 10);
  }
  if (user.DbServerRegion) {
    var region = String(user.DbServerRegion);
    var patterns = [
      /Infoco(\d+)/i,
      /Info-(\d+)/i,
      /Info(\d+)/i,
      /wl(\d+)/i
    ];
    for (var i = 0; i < patterns.length; i++) {
      var match = region.match(patterns[i]);
      if (match) return parseInt(match[1], 10);
    }
  }
  return null;
}

function getBaseId(user) {
  return user.id || user.Id || user.BaseId || user.baseId || user._id;
}

function buildUri(sistema, dbserver, baseId) {
  var template;

  if (sistema === 'vendaerp') {
    template = URI_TEMPLATES.vendaerp;
  } else if (dbserver === 1 || dbserver >= 5) {
    template = URI_TEMPLATES.esaas_admin;
  } else {
    template = URI_TEMPLATES.esaas_readonly;
  }

  return template
    .replace('{DBSERVER}', String(dbserver))
    .replace('{ID}', String(baseId));
}

function buildCommand(sistema, dbserver, baseId) {
  var uri = buildUri(sistema, dbserver, baseId);
  return 'mongodump.exe --uri "' + uri + '" --archive | mongorestore.exe --host localhost --port 27017 --archive --drop';
}

function escapeForBatch(cmd) {
  return String(cmd).replace(/%/g, '%%');
}

async function findUserByEmail(email) {
  var conn = mongoose.connection;
  var db = conn.useDb(BASESISTEMA_DB, { useCache: true });
  var collection = db.collection('ASPNETUsers');
  var pattern = new RegExp('^' + escapeRegex(String(email).trim()) + '$', 'i');

  var user = await collection.findOne({
    $or: [
      { Email: pattern },
      { Username: pattern }
    ]
  });

  if (!user) {
    var err = new Error('E-mail não encontrado em ASPNETUsers');
    err.status = 404;
    throw err;
  }

  return user;
}

async function prepareDownload(sistema, email) {
  if (sistema !== 'esaas' && sistema !== 'vendaerp') {
    var invalidErr = new Error('Sistema inválido. Use esaas ou vendaerp.');
    invalidErr.status = 400;
    throw invalidErr;
  }

  if (!email || !String(email).trim()) {
    var emailErr = new Error('Informe o e-mail do parceiro/cliente');
    emailErr.status = 400;
    throw emailErr;
  }

  var user = await findUserByEmail(email);
  var dbserver = parseDbServer(user);
  var baseId = getBaseId(user);

  if (!dbserver || isNaN(dbserver)) {
    var dbErr = new Error('Não foi possível identificar o dbserver para este e-mail (DbServerRegion ausente ou inválido)');
    dbErr.status = 422;
    throw dbErr;
  }

  if (!baseId) {
    var idErr = new Error('Não foi possível identificar o ID da base para este e-mail');
    idErr.status = 422;
    throw idErr;
  }

  var comando = buildCommand(sistema, dbserver, baseId);

  return {
    sistema: sistema,
    email: user.Email || email,
    dbserver: dbserver,
    baseId: String(baseId),
    dbServerRegion: user.DbServerRegion || null,
    comando: comando
  };
}

function executeInTerminal(comando, options) {
  options = options || {};
  var terminalTitle = options.title || 'Baixar Base';
  var filePrefix = options.filePrefix || 'base-download';
  var bannerLine = options.banner || 'Baixar Base do parceiro/cliente';

  return new Promise(function(resolve, reject) {
    var logsDir = path.join(__dirname, '..', 'logs');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }

    var stamp = Date.now();
    var batFile = path.join(logsDir, filePrefix + '-' + stamp + '.bat');
    var txtFile = path.join(logsDir, filePrefix + '-' + stamp + '.txt');

    var batContent = [
      '@echo off',
      'cd /d "' + MONGO_BIN + '"',
      'title Meus Comandos - ' + terminalTitle,
      'echo ============================================================',
      'echo  MEUS COMANDOS - ' + bannerLine,
      'echo ============================================================',
      'echo.',
      'echo Comando executado:',
      'echo.',
      'type "' + txtFile + '"',
      'echo.',
      'echo ============================================================',
      'echo  Aguarde... o prompt so volta quando terminar.',
      'echo ============================================================',
      'echo.',
      escapeForBatch(comando),
      'echo.',
      'echo ============================================================',
      'echo  FINALIZADO - veja o resumo acima',
      'echo ============================================================'
    ].join('\r\n');

    try {
      fs.writeFileSync(txtFile, comando + '\r\n', 'utf8');
      fs.writeFileSync(batFile, batContent, 'utf8');
    } catch (err) {
      reject(new Error('Falha ao criar script de download: ' + err.message));
      return;
    }

    var child = spawn('cmd.exe', [
      '/c', 'start', '/D', MONGO_BIN, 'cmd.exe', '/k', batFile
    ], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });

    child.on('error', function(err) {
      reject(new Error('Falha ao abrir o terminal: ' + err.message));
    });

    child.unref();
    resolve({ started: true, mongoBin: MONGO_BIN, batFile: batFile });
  });
}

module.exports = {
  prepareDownload: prepareDownload,
  executeInTerminal: executeInTerminal,
  buildCommand: buildCommand,
  parseDbServer: parseDbServer,
  findUserByEmail: findUserByEmail,
  getBaseId: getBaseId
};
