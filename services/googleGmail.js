const settingsStore = require('./settingsStore');
const googleAuth = require('./googleAuth');

function log(msg) {
  console.log('[Google Gmail] ' + msg);
}

function warn(msg) {
  console.warn('[Google Gmail] ' + msg);
}

function hasGmailScope() {
  return googleAuth.hasScope('gmail');
}

function encodeSubject(subject) {
  return '=?UTF-8?B?' + Buffer.from(subject, 'utf8').toString('base64') + '?=';
}

function toBase64Url(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function buildRawEmail(opts) {
  var from = opts.from;
  var to = opts.to;
  var subject = encodeSubject(opts.subject || 'Meus Comandos');
  var body = opts.html || opts.text || '';
  var contentType = opts.html ? 'text/html' : 'text/plain';

  var lines = [
    'From: ' + from,
    'To: ' + to,
    'Subject: ' + subject,
    'MIME-Version: 1.0',
    'Content-Type: ' + contentType + '; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(body, 'utf8').toString('base64')
  ];
  return lines.join('\r\n');
}

async function resolveUserEmail() {
  var tokens = settingsStore.getTokens();
  if (tokens && tokens.email) return tokens.email;

  var accessToken = await googleAuth.getValidAccessToken();
  var email = await googleAuth.fetchUserEmail(accessToken);

  if (tokens && email) {
    tokens.email = email;
    settingsStore.saveTokens(tokens);
  }

  if (!email) {
    throw new Error('E-mail da conta Google não disponível');
  }

  return email;
}

async function sendEmail(opts) {
  if (!googleAuth.isConnected()) {
    throw new Error('Google não conectado');
  }
  if (!hasGmailScope()) {
    throw new Error('Escopo Gmail não concedido — reconecte a conta Google');
  }

  var fromEmail = await resolveUserEmail();
  if (!fromEmail) {
    throw new Error('E-mail da conta Google não disponível');
  }

  var toEmail = opts.to || fromEmail;
  var raw = buildRawEmail({
    from: fromEmail,
    to: toEmail,
    subject: opts.subject,
    html: opts.html,
    text: opts.text
  });

  var payload = JSON.stringify({ raw: toBase64Url(raw) });
  var token = await googleAuth.getValidAccessToken();

  var result = await googleAuth.googleApiRequest(token, {
    hostname: 'gmail.googleapis.com',
    path: '/gmail/v1/users/me/messages/send',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    }
  }, payload);

  log('E-mail enviado para ' + toEmail + ' — ' + (opts.subject || ''));
  return result;
}

function getStatus() {
  var settings = settingsStore.getSettings();
  var gmail = settings.googleGmail || {};
  return {
    connected: googleAuth.isConnected(),
    hasScope: hasGmailScope(),
    enabled: gmail.enabled !== false,
    notifyAgendamentos: gmail.notifyAgendamentos !== false,
    notifyBackup: gmail.notifyBackup !== false,
    weeklyDigest: gmail.weeklyDigest !== false,
    digestDay: typeof gmail.digestDay === 'number' ? gmail.digestDay : 0,
    digestHour: typeof gmail.digestHour === 'number' ? gmail.digestHour : 8,
    email: settingsStore.getTokens() && settingsStore.getTokens().email ? settingsStore.getTokens().email : '',
    needsReconnect: googleAuth.isConnected() && !hasGmailScope()
  };
}

module.exports = {
  sendEmail: sendEmail,
  getStatus: getStatus,
  hasGmailScope: hasGmailScope,
  resolveUserEmail: resolveUserEmail,
  log: log,
  warn: warn
};
