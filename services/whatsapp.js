const https = require('https');
const querystring = require('querystring');
const settingsStore = require('./settingsStore');

const MAX_TEXT_LENGTH = 1500;

function log(msg) {
  console.log('[WhatsApp] ' + msg);
}

function warn(msg) {
  console.warn('[WhatsApp] ' + msg);
}

function getSettings() {
  return settingsStore.getSettings().whatsapp || {};
}

function normalizePhone(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 10 && digits.length <= 11 && digits.indexOf('55') !== 0) {
    digits = '55' + digits;
  }
  return digits;
}

function isConfigured() {
  var s = getSettings();
  return !!(s.enabled !== false && normalizePhone(s.phone) && String(s.apiKey || '').trim());
}

function parseApiResponse(statusCode, text) {
  var body = String(text || '').trim();
  if (!body) {
    if (statusCode >= 400) throw new Error('CallMeBot HTTP ' + statusCode);
    return body;
  }

  var lower = body.toLowerCase();
  if (lower.indexOf('apikey is invalid') >= 0) {
    throw new Error('API key inválida — ative de novo no WhatsApp (+34 684 770 005) com: I allow callmebot to send me messages');
  }
  if (lower.indexOf('this bot is full') >= 0) {
    throw new Error('Bot antigo lotado — use o número +34 684 770 005 e gere uma nova API key');
  }
  if (lower.indexOf('not activated') >= 0 || lower.indexOf('not authorised') >= 0) {
    throw new Error('Número não ativado no CallMeBot — envie a mensagem de ativação ao bot novo');
  }
  if (statusCode >= 400) {
    throw new Error(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || ('HTTP ' + statusCode));
  }
  if (/color:\s*red|class="error"|<b>error/i.test(body)) {
    throw new Error(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200));
  }
  return body;
}

function httpsGet(url) {
  return new Promise(function(resolve, reject) {
    https.get(url, function(res) {
      var chunks = [];
      res.on('data', function(chunk) { chunks.push(chunk); });
      res.on('end', function() {
        var text = Buffer.concat(chunks).toString('utf8');
        try {
          resolve(parseApiResponse(res.statusCode, text));
        } catch (err) {
          reject(err);
        }
      });
    }).on('error', reject);
  });
}

function delay(ms) {
  return new Promise(function(resolve) { setTimeout(resolve, ms); });
}

function isTransientNetworkError(err) {
  var msg = String((err && err.message) || err || '');
  return /ECONNRESET|ETIMEDOUT|ECONNREFUSED|socket hang up|EAI_AGAIN/i.test(msg);
}

async function httpsGetWithRetry(url, maxAttempts) {
  maxAttempts = maxAttempts || 3;
  var lastErr;
  for (var attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await httpsGet(url);
    } catch (err) {
      lastErr = err;
      if (!isTransientNetworkError(err) || attempt === maxAttempts - 1) throw err;
      await delay(1200 * (attempt + 1));
    }
  }
  throw lastErr;
}

async function sendMessage(text, opts) {
  opts = opts || {};
  var s = getSettings();
  if (!opts.force && s.enabled === false) {
    throw new Error('Notificações por WhatsApp desativadas');
  }

  var phone = normalizePhone(s.phone);
  var apiKey = String(s.apiKey || '').trim();
  if (!phone) throw new Error('Configure o número do WhatsApp');
  if (!apiKey) throw new Error('Configure a API key do CallMeBot');

  var body = String(text || '').trim();
  if (!body) throw new Error('Mensagem vazia');
  if (body.length > MAX_TEXT_LENGTH) {
    body = body.slice(0, MAX_TEXT_LENGTH - 3) + '...';
  }

  var qs = querystring.stringify({
    phone: phone,
    text: body,
    apikey: apiKey
  });

  await httpsGetWithRetry('https://api.callmebot.com/whatsapp.php?' + qs);
  log('Mensagem enviada para +' + phone);
}

async function sendImageMessage(caption, imageUrl, opts) {
  opts = opts || {};
  var s = getSettings();
  if (!opts.force && s.enabled === false) {
    throw new Error('Notificações por WhatsApp desativadas');
  }

  var phone = normalizePhone(s.phone);
  var apiKey = String(s.apiKey || '').trim();
  var textmebotKey = String(s.textmebotApiKey || '').trim();
  if (!phone) throw new Error('Configure o número do WhatsApp');

  var title = String(caption || '').trim() || 'Resumo Financeiro';
  if (!imageUrl) throw new Error('URL da imagem inválida');

  if (textmebotKey) {
    var recipient = phone.indexOf('+') === 0 ? phone : '+' + phone;
    var tqs = querystring.stringify({
      recipient: recipient,
      apikey: textmebotKey,
      text: title,
      file: imageUrl
    });
    await httpsGetWithRetry('https://api.textmebot.com/send.php?' + tqs);
    log('Imagem enviada via TextMeBot para ' + recipient);
    return;
  }

  if (!apiKey) {
    throw new Error('Configure a API key do TextMeBot (imagens) ou CallMeBot em Configurações');
  }

  await sendMessage(title + '\n\n📎 ' + imageUrl, opts);
  log('TextMeBot não configurado — enviado link da imagem via CallMeBot');
}

function getStatus() {
  var s = getSettings();
  var phone = normalizePhone(s.phone);
  return {
    enabled: s.enabled !== false,
    configured: !!(phone && String(s.apiKey || '').trim()),
    phone: s.phone || '',
    phoneNormalized: phone,
    hasApiKey: !!String(s.apiKey || '').trim(),
    deliveryDelayMinutes: typeof s.deliveryDelayMinutes === 'number'
      ? s.deliveryDelayMinutes
      : (parseInt(s.deliveryDelayMinutes, 10) || 5),
    notifyAgendamentos: s.notifyAgendamentos !== false,
    notifyBackup: s.notifyBackup !== false,
    weeklyDigest: s.weeklyDigest !== false,
    digestDay: typeof s.digestDay === 'number' ? s.digestDay : 0,
    digestHour: typeof s.digestHour === 'number' ? s.digestHour : 8,
    lastDigestAt: s.lastDigestAt || null,
    textmebotConfigured: !!String(s.textmebotApiKey || '').trim()
  };
}

module.exports = {
  sendMessage: sendMessage,
  sendImageMessage: sendImageMessage,
  getStatus: getStatus,
  isConfigured: isConfigured,
  normalizePhone: normalizePhone,
  log: log,
  warn: warn
};
