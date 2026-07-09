const querystring = require('querystring');
const settingsStore = require('./settingsStore');
const googleAuth = require('./googleAuth');

const EXPORT_FOLDER_NAME = 'Meus Comandos Export';

function log(msg) {
  console.log('[Google Sheets] ' + msg);
}

function warn(msg) {
  console.warn('[Google Sheets] ' + msg);
}

function hasSheetsScope() {
  return googleAuth.hasScope('spreadsheets');
}

function todaySuffix() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

async function sheetsRequest(path, method, body) {
  var token = await googleAuth.getValidAccessToken();
  var payload = body ? JSON.stringify(body) : null;
  return googleAuth.googleApiRequest(token, {
    hostname: 'sheets.googleapis.com',
    path: path,
    method: method,
    headers: payload ? {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    } : undefined
  }, payload);
}

async function ensureExportFolder(accessToken) {
  var settings = settingsStore.getSettings();
  if (settings.googleSheets && settings.googleSheets.exportFolderId) {
    return settings.googleSheets.exportFolderId;
  }

  var q = querystring.stringify({
    q: "mimeType='application/vnd.google-apps.folder' and name='" + EXPORT_FOLDER_NAME.replace(/'/g, "\\'") + "' and trashed=false",
    fields: 'files(id,name)',
    pageSize: '1'
  });

  var list = await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files?' + q,
    method: 'GET'
  });

  if (list.files && list.files.length) {
    settingsStore.setExportFolderId(list.files[0].id);
    return list.files[0].id;
  }

  var meta = JSON.stringify({
    name: EXPORT_FOLDER_NAME,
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

  settingsStore.setExportFolderId(created.id);
  log('Pasta criada: ' + EXPORT_FOLDER_NAME);
  return created.id;
}

function escapeSheetTitle(title) {
  return String(title).replace(/'/g, "''");
}

async function createSpreadsheet(title, sheetDefs) {
  if (!googleAuth.isConnected()) {
    throw new Error('Google não conectado — configure em Configurações → Conectar');
  }
  if (!hasSheetsScope()) {
    throw new Error('Escopo Sheets não concedido — reconecte a conta Google');
  }

  var createBody = {
    properties: { title: title },
    sheets: sheetDefs.map(function(s, i) {
      return {
        properties: {
          title: s.title || ('Aba' + (i + 1)),
          index: i
        }
      };
    })
  };

  var created = await sheetsRequest('/v4/spreadsheets', 'POST', createBody);
  var spreadsheetId = created.spreadsheetId;
  var spreadsheetUrl = created.spreadsheetUrl;

  var token = await googleAuth.getValidAccessToken();
  var folderId = await ensureExportFolder(token);

  await googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files/' + encodeURIComponent(spreadsheetId) +
      '?addParents=' + encodeURIComponent(folderId) + '&fields=id',
    method: 'PATCH'
  });

  var valueData = [];
  var formatRequests = [];

  for (var i = 0; i < sheetDefs.length; i++) {
    var sheetMeta = created.sheets[i];
    var sheetTitle = sheetMeta.properties.title;
    var rows = sheetDefs[i].rows || [];
    if (rows.length) {
      valueData.push({
        range: '\'' + escapeSheetTitle(sheetTitle) + '\'!A1',
        values: rows
      });
    }
    formatRequests.push({
      repeatCell: {
        range: {
          sheetId: sheetMeta.properties.sheetId,
          startRowIndex: 0,
          endRowIndex: 1
        },
        cell: {
          userEnteredFormat: {
            textFormat: { bold: true },
            backgroundColor: { red: 0.85, green: 0.91, blue: 1 }
          }
        },
        fields: 'userEnteredFormat(textFormat,backgroundColor)'
      }
    });
  }

  if (valueData.length) {
    await sheetsRequest(
      '/v4/spreadsheets/' + encodeURIComponent(spreadsheetId) + '/values:batchUpdate',
      'POST',
      { valueInputOption: 'RAW', data: valueData }
    );
  }

  if (formatRequests.length) {
    await sheetsRequest(
      '/v4/spreadsheets/' + encodeURIComponent(spreadsheetId) + ':batchUpdate',
      'POST',
      { requests: formatRequests }
    );
  }

  log('Planilha criada: ' + title);
  return {
    spreadsheetId: spreadsheetId,
    url: spreadsheetUrl,
    title: title
  };
}

function getStatus() {
  return {
    connected: googleAuth.isConnected(),
    hasScope: hasSheetsScope(),
    needsReconnect: googleAuth.isConnected() && !hasSheetsScope(),
    exportFolderId: (settingsStore.getSettings().googleSheets || {}).exportFolderId || null
  };
}

module.exports = {
  createSpreadsheet: createSpreadsheet,
  hasSheetsScope: hasSheetsScope,
  todaySuffix: todaySuffix,
  getStatus: getStatus,
  log: log,
  warn: warn
};
