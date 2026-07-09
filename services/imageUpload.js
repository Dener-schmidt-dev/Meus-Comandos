const fs = require('fs');
const path = require('path');
const https = require('https');

function httpsRequest(options, body, timeoutMs) {
  timeoutMs = timeoutMs || 60000;
  return new Promise(function(resolve, reject) {
    var req = https.request(options, function(res) {
      var chunks = [];
      res.on('data', function(c) { chunks.push(c); });
      res.on('end', function() {
        resolve({
          statusCode: res.statusCode,
          body: Buffer.concat(chunks).toString('utf8').trim()
        });
      });
    });
    req.setTimeout(timeoutMs, function() {
      req.destroy(new Error('Timeout ao enviar imagem'));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function delay(ms) {
  return new Promise(function(resolve) { setTimeout(resolve, ms); });
}

async function withRetry(fn, attempts) {
  attempts = attempts || 2;
  var lastErr;
  for (var i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) await delay(1500);
    }
  }
  throw lastErr;
}

function buildMultipartBody(boundary, fields, fileField, filePath, mimeType) {
  var parts = [];
  Object.keys(fields).forEach(function(name) {
    parts.push(
      '--' + boundary + '\r\n' +
      'Content-Disposition: form-data; name="' + name + '"\r\n\r\n' +
      fields[name] + '\r\n'
    );
  });
  var filename = path.basename(filePath);
  var head = parts.join('') +
    '--' + boundary + '\r\n' +
    'Content-Disposition: form-data; name="' + fileField + '"; filename="' + filename + '"\r\n' +
    'Content-Type: ' + mimeType + '\r\n\r\n';
  var tail = '\r\n--' + boundary + '--\r\n';
  return Buffer.concat([
    Buffer.from(head, 'utf8'),
    fs.readFileSync(filePath),
    Buffer.from(tail, 'utf8')
  ]);
}

function uploadToCatbox(filePath) {
  var boundary = '----McForm' + Date.now();
  var body = buildMultipartBody(
    boundary,
    { reqtype: 'fileupload' },
    'fileToUpload',
    filePath,
    'image/png'
  );

  return httpsRequest({
    hostname: 'catbox.moe',
    path: '/user/api.php',
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/form-data; boundary=' + boundary,
      'Content-Length': body.length
    }
  }, body).then(function(res) {
    if (res.statusCode >= 400 || !res.body || res.body.indexOf('http') !== 0) {
      throw new Error('catbox: ' + (res.body || res.statusCode));
    }
    return res.body.trim();
  });
}

function uploadTo0x0(filePath) {
  var boundary = '----Mc0x0' + Date.now();
  var body = buildMultipartBody(boundary, {}, 'file', filePath, 'image/png');

  return httpsRequest({
    hostname: '0x0.st',
    path: '/',
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/form-data; boundary=' + boundary,
      'Content-Length': body.length
    }
  }, body).then(function(res) {
    var url = res.body.trim();
    if (res.statusCode >= 400 || url.indexOf('http') !== 0) {
      throw new Error('0x0.st: ' + (url || res.statusCode));
    }
    return url;
  });
}

function uploadToLitterbox(filePath) {
  var boundary = '----McLit' + Date.now();
  var body = buildMultipartBody(
    boundary,
    { reqtype: 'fileupload', time: '72h' },
    'fileToUpload',
    filePath,
    'image/png'
  );

  return httpsRequest({
    hostname: 'litterbox.catbox.moe',
    path: '/resources/internals/api.php',
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/form-data; boundary=' + boundary,
      'Content-Length': body.length
    }
  }, body).then(function(res) {
    if (res.statusCode >= 400 || !res.body || res.body.indexOf('http') !== 0) {
      throw new Error('litterbox: ' + (res.body || res.statusCode));
    }
    return res.body.trim();
  });
}

function uploadToTransferSh(filePath) {
  var filename = path.basename(filePath);
  var body = fs.readFileSync(filePath);

  return httpsRequest({
    hostname: 'transfer.sh',
    path: '/' + encodeURIComponent(filename),
    method: 'PUT',
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': body.length
    }
  }, body).then(function(res) {
    var url = res.body.trim();
    if (res.statusCode >= 400 || url.indexOf('http') !== 0) {
      throw new Error('transfer.sh: ' + (url || res.statusCode));
    }
    return url;
  });
}

async function uploadToGoogleDrive(filePath) {
  var googleAuth = require('./googleAuth');
  if (!googleAuth.isConnected()) {
    throw new Error('Google Drive não conectado');
  }
  var googleDrive = require('./googleDrive');
  var filename = 'resumo-whatsapp-' + Date.now() + '.png';
  var uploaded = await googleDrive.uploadPublicImage(filePath, filename);
  if (!uploaded.publicUrl) {
    throw new Error('Drive: URL pública indisponível');
  }
  return uploaded.publicUrl;
}

async function uploadImagePublic(filePath) {
  var providers = [
    function() { return withRetry(function() { return uploadToLitterbox(filePath); }); },
    function() { return withRetry(function() { return uploadToCatbox(filePath); }); },
    function() { return withRetry(function() { return uploadToTransferSh(filePath); }); },
    function() { return uploadToGoogleDrive(filePath); },
    function() { return uploadTo0x0(filePath); }
  ];
  var errors = [];

  for (var i = 0; i < providers.length; i++) {
    try {
      var url = await providers[i]();
      console.log('[Upload imagem] OK via provedor ' + (i + 1) + ': ' + url);
      return url;
    } catch (err) {
      errors.push(err.message);
      console.warn('[Upload imagem] Falhou:', err.message);
    }
  }

  throw new Error('Não foi possível hospedar a imagem (' + errors.join(' | ') + ')');
}

module.exports = {
  uploadToCatbox: uploadToCatbox,
  uploadImagePublic: uploadImagePublic
};
