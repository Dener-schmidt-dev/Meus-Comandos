const baseDownload = require('./baseDownload');

const VENDAERP_READONLY_URI =
  'mongodb+srv://readonly:zT%25eE3M%21LH21%23%24CJ5or0@wl{DBSERVER}.aprendaerp.com.br/{ID}?readPreference=secondaryPreferred&ssl=false';

const HOMOLOG = {
  host: process.env.HOMOLOG_MONGO_HOST || '10.10.10.160',
  port: process.env.HOMOLOG_MONGO_PORT || '27017',
  user: process.env.HOMOLOG_MONGO_USER || 'admin',
  password: process.env.HOMOLOG_MONGO_PASSWORD || 'EaXnFdc1b9C7od4uTzqaPQXJl6RLBPqns1gbh1ya',
  authDb: process.env.HOMOLOG_MONGO_AUTH_DB || 'admin'
};

function isValidEmail(email) {
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(String(email || '').trim());
}

function buildHomologCommand(dbserver, baseId) {
  var uri = VENDAERP_READONLY_URI
    .replace('{DBSERVER}', String(dbserver))
    .replace('{ID}', String(baseId));

  var restore =
    'mongorestore.exe --host ' + HOMOLOG.host +
    ' --port ' + HOMOLOG.port +
    ' -u "' + HOMOLOG.user + '"' +
    ' -p "' + HOMOLOG.password + '"' +
    ' --authenticationDatabase "' + HOMOLOG.authDb + '"' +
    ' --archive --drop';

  return 'mongodump.exe --uri "' + uri + '" --archive | ' + restore;
}

async function prepareHomologacao(email) {
  if (!isValidEmail(email)) {
    var formatErr = new Error('Informe um e-mail válido');
    formatErr.status = 400;
    throw formatErr;
  }

  var user = await baseDownload.findUserByEmail(email);
  var dbserver = baseDownload.parseDbServer(user);
  var baseId = baseDownload.getBaseId(user);

  if (!dbserver || isNaN(dbserver)) {
    var dbErr = new Error('Não foi possível identificar o servidor (DbServerRegion ausente ou inválido)');
    dbErr.status = 422;
    throw dbErr;
  }

  if (!baseId) {
    var idErr = new Error('Não foi possível identificar o _id da base para este e-mail');
    idErr.status = 422;
    throw idErr;
  }

  var comando = buildHomologCommand(dbserver, baseId);

  return {
    email: user.Email || email,
    dbserver: dbserver,
    baseId: String(baseId),
    dbServerRegion: user.DbServerRegion || null,
    comando: comando,
    destino: HOMOLOG.host + ':' + HOMOLOG.port
  };
}

async function executeHomologacao(email) {
  var result = await prepareHomologacao(email);

  await baseDownload.executeInTerminal(result.comando, {
    title: 'Subir Base Homologacao VENDA ERP',
    filePrefix: 'homologacao-base',
    banner: 'Subir Base Homologacao VENDA ERP'
  });

  return result;
}

module.exports = {
  prepareHomologacao: prepareHomologacao,
  executeHomologacao: executeHomologacao,
  buildHomologCommand: buildHomologCommand,
  isValidEmail: isValidEmail
};
