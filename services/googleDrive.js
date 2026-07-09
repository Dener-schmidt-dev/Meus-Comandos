const fs = require('fs');
const path = require('path');
const https = require('https');
const querystring = require('querystring');
const settingsStore = require('./settingsStore');
const googleAuth = require('./googleAuth');

const FOLDER_NAME = 'Meus Comandos Backups';
const MAX_DRIVE_BACKUPS = 3;

async function ensureBackupFolder(accessToken) {
  var creds = settingsStore.getGoogleCredentials();
  if (creds.folderId) {
    return creds.folderId;
  }

  var q = querystring.stringify({
    q: "mimeType='application/vnd.google-apps.folder' and name='" + FOLDER_NAME.replace(/'/g, "\\'") + "' and trashed=false",
    fields: 'files(id,name)',
    pageSize: '1'
  });

  var list = await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files?' + q,
    method: 'GET'
  });

  if (list.files && list.files.length) {
    settingsStore.setGoogleFolderId(list.files[0].id);
    return list.files[0].id;
  }

  var meta = JSON.stringify({
    name: FOLDER_NAME,
    mimeType: 'application/vnd.google-apps.folder'
  });

  var created = await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(meta)
    }
  }, meta);

  settingsStore.setGoogleFolderId(created.id);
  return created.id;
}

function buildMultipartBody(metadata, filePath, boundary, mimeType) {
  var fileContent = fs.readFileSync(filePath);
  var contentType = mimeType || 'application/octet-stream';
  var preamble = '--' + boundary + '\r\n' +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) + '\r\n' +
    '--' + boundary + '\r\n' +
    'Content-Type: ' + contentType + '\r\n\r\n';
  var closing = '\r\n--' + boundary + '--\r\n';
  return Buffer.concat([
    Buffer.from(preamble, 'utf8'),
    fileContent,
    Buffer.from(closing, 'utf8')
  ]);
}

async function uploadFileToFolder(filepath, filename, mimeType) {
  var accessToken = await googleAuth.getValidAccessToken();
  var folderId = await ensureBackupFolder(accessToken);
  var boundary = 'mc_backup_' + Date.now();
  var metadata = {
    name: filename,
    parents: [folderId]
  };
  var body = buildMultipartBody(metadata, filepath, boundary, mimeType);

  var uploaded = await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,modifiedTime,size',
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/related; boundary=' + boundary,
      'Content-Length': body.length
    }
  }, body);

  return uploaded;
}

async function cleanOldDriveFiles(accessToken, folderId, namePrefix, extension, maxKeep) {
  var q = querystring.stringify({
    q: "'" + folderId + "' in parents and name contains '" + namePrefix + "' and trashed=false",
    fields: 'files(id,name,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '100'
  });

  var list = await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files?' + q,
    method: 'GET'
  });

  var files = (list.files || []).filter(function(f) {
    return f.name && f.name.indexOf(namePrefix) === 0 && (!extension || f.name.endsWith(extension));
  });

  if (files.length <= maxKeep) return;

  var toDelete = files.slice(maxKeep);
  for (var i = 0; i < toDelete.length; i++) {
    await googleAuth.googleApiRequest(accessToken, {
      hostname: 'www.googleapis.com',
      path: '/drive/v3/files/' + toDelete[i].id,
      method: 'DELETE'
    });
  }
}

async function cleanOldDriveBackups(accessToken, folderId) {
  await cleanOldDriveFiles(accessToken, folderId, 'backup_', '.json', MAX_DRIVE_BACKUPS);
  await cleanOldDriveFiles(accessToken, folderId, 'uploads_', '.zip', MAX_DRIVE_BACKUPS);
}

async function uploadBackupFile(filepath, filename) {
  var accessToken = await googleAuth.getValidAccessToken();
  var uploaded = await uploadFileToFolder(filepath, filename, 'application/json');
  await cleanOldDriveBackups(accessToken, await ensureBackupFolder(accessToken));
  return uploaded;
}

async function findDriveFileByName(filename) {
  var accessToken = await googleAuth.getValidAccessToken();
  var folderId = await ensureBackupFolder(accessToken);
  var q = querystring.stringify({
    q: "'" + folderId + "' in parents and name='" + filename.replace(/'/g, "\\'") + "' and trashed=false",
    fields: 'files(id,name,modifiedTime,size)',
    pageSize: '1'
  });

  var list = await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files?' + q,
    method: 'GET'
  });

  return list.files && list.files.length ? list.files[0] : null;
}

async function downloadDriveFileToPath(fileId, destPath) {
  var accessToken = await googleAuth.getValidAccessToken();
  var buffer = await new Promise(function(resolve, reject) {
    var req = https.request({
      hostname: 'www.googleapis.com',
      path: '/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + accessToken }
    }, function(res) {
      var chunks = [];
      res.on('data', function(chunk) { chunks.push(chunk); });
      res.on('end', function() {
        var buf = Buffer.concat(chunks);
        if (res.statusCode >= 400) {
          reject(new Error(buf.toString('utf8') || ('HTTP ' + res.statusCode)));
          return;
        }
        resolve(buf);
      });
    });
    req.on('error', reject);
    req.end();
  });

  fs.writeFileSync(destPath, buffer);
  return destPath;
}

async function uploadUploadsZipIfEnabled(filepath, filename) {
  var creds = settingsStore.getGoogleCredentials();
  if (!creds.includeUploadsOnBackup || !creds.uploadOnBackup || !googleAuth.isConnected()) {
    return {
      skipped: true,
      reason: !creds.includeUploadsOnBackup ? 'uploads_disabled' : (!creds.uploadOnBackup ? 'disabled' : 'not_connected')
    };
  }

  try {
    var uploaded = await uploadFileToFolder(filepath, filename, 'application/zip');
    var accessToken = await googleAuth.getValidAccessToken();
    await cleanOldDriveBackups(accessToken, await ensureBackupFolder(accessToken));
    return {
      skipped: false,
      fileId: uploaded.id,
      name: uploaded.name,
      webViewLink: uploaded.webViewLink
    };
  } catch (err) {
    return { skipped: false, error: err.message };
  }
}

async function downloadUploadsZipByName(zipFilename, destPath) {
  if (!googleAuth.isConnected()) {
    throw new Error('Google não conectado');
  }
  var file = await findDriveFileByName(zipFilename);
  if (!file) {
    throw new Error('ZIP de uploads não encontrado no Drive: ' + zipFilename);
  }
  await downloadDriveFileToPath(file.id, destPath);
  return { fileId: file.id, name: file.name, size: file.size };
}

async function uploadPublicImage(filepath, filename) {
  var accessToken = await googleAuth.getValidAccessToken();
  var uploaded = await uploadFileToFolder(filepath, filename || path.basename(filepath), 'image/png');
  var permBody = JSON.stringify({ role: 'reader', type: 'anyone' });
  await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files/' + uploaded.id + '/permissions',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(permBody)
    }
  }, permBody);

  return {
    fileId: uploaded.id,
    name: uploaded.name,
    publicUrl: 'https://drive.google.com/uc?export=view&id=' + uploaded.id,
    webViewLink: uploaded.webViewLink
  };
}

async function uploadIfEnabled(filepath, filename) {
  var creds = settingsStore.getGoogleCredentials();
  if (!creds.uploadOnBackup || !googleAuth.isConnected()) {
    return { skipped: true, reason: !creds.uploadOnBackup ? 'disabled' : 'not_connected' };
  }

  try {
    var uploaded = await uploadBackupFile(filepath, filename);
    return {
      skipped: false,
      fileId: uploaded.id,
      name: uploaded.name,
      webViewLink: uploaded.webViewLink
    };
  } catch (err) {
    return { skipped: false, error: err.message };
  }
}

function getStatus() {
  var creds = settingsStore.getGoogleCredentials();
  var conn = googleAuth.getConnectionStatus();
  return {
    configured: true,
    connected: conn.connected,
    email: conn.email,
    uploadOnBackup: creds.uploadOnBackup,
    includeUploadsOnBackup: creds.includeUploadsOnBackup,
    folderId: creds.folderId,
    redirectUri: conn.redirectUri
  };
}

module.exports = {
  getAuthUrl: googleAuth.getAuthUrl,
  exchangeCode: googleAuth.exchangeCode,
  uploadIfEnabled: uploadIfEnabled,
  uploadPublicImage: uploadPublicImage,
  uploadUploadsZipIfEnabled: uploadUploadsZipIfEnabled,
  downloadUploadsZipByName: downloadUploadsZipByName,
  findDriveFileByName: findDriveFileByName,
  getStatus: getStatus,
  disconnect: googleAuth.disconnect,
  getRedirectUri: googleAuth.getRedirectUri,
  REDIRECT_PATH: googleAuth.REDIRECT_PATH
};
