const querystring = require('querystring');
const settingsStore = require('./settingsStore');
const googleAuth = require('./googleAuth');

const DOCS_FOLDER_NAME = 'Meus Comandos Docs';
const APP_URL = 'http://localhost:3000';

function log(msg) {
  console.log('[Google Docs] ' + msg);
}

function warn(msg) {
  console.warn('[Google Docs] ' + msg);
}

function hasDocsScope() {
  return googleAuth.hasScope('documents');
}

function todaySuffix() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

function sanitizeFilename(name) {
  return String(name || 'documento')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

async function docsRequest(path, method, body) {
  var token = await googleAuth.getValidAccessToken();
  var payload = body ? JSON.stringify(body) : null;
  return googleAuth.googleApiRequest(token, {
    hostname: 'docs.googleapis.com',
    path: path,
    method: method,
    headers: payload ? {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    } : undefined
  }, payload);
}

async function ensureDocsFolder(accessToken) {
  var settings = settingsStore.getSettings();
  if (settings.googleDocs && settings.googleDocs.exportFolderId) {
    return settings.googleDocs.exportFolderId;
  }

  var q = querystring.stringify({
    q: "mimeType='application/vnd.google-apps.folder' and name='" + DOCS_FOLDER_NAME.replace(/'/g, "\\'") + "' and trashed=false",
    fields: 'files(id,name)',
    pageSize: '1'
  });

  var list = await googleAuth.googleApiRequest(accessToken, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files?' + q,
    method: 'GET'
  });

  if (list.files && list.files.length) {
    settingsStore.setDocsExportFolderId(list.files[0].id);
    return list.files[0].id;
  }

  var meta = JSON.stringify({
    name: DOCS_FOLDER_NAME,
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

  settingsStore.setDocsExportFolderId(created.id);
  log('Pasta criada: ' + DOCS_FOLDER_NAME);
  return created.id;
}

function DocumentBuilder() {
  this.index = 1;
  this.requests = [];
}

DocumentBuilder.prototype._insert = function(text) {
  if (!text) return;
  this.requests.push({
    insertText: {
      location: { index: this.index },
      text: text
    }
  });
  this.index += text.length;
};

DocumentBuilder.prototype._paragraphStyle = function(start, end, namedStyleType) {
  if (end <= start) return;
  this.requests.push({
    updateParagraphStyle: {
      range: { startIndex: start, endIndex: end },
      paragraphStyle: { namedStyleType: namedStyleType },
      fields: 'namedStyleType'
    }
  });
};

DocumentBuilder.prototype._textStyle = function(start, end, textStyle, fields) {
  if (end <= start) return;
  this.requests.push({
    updateTextStyle: {
      range: { startIndex: start, endIndex: end },
      textStyle: textStyle,
      fields: fields
    }
  });
};

DocumentBuilder.prototype.blank = function() {
  this._insert('\n');
};

DocumentBuilder.prototype.heading1 = function(text) {
  var start = this.index;
  this._insert(String(text || '') + '\n');
  this._paragraphStyle(start, this.index - 1, 'HEADING_1');
};

DocumentBuilder.prototype.heading2 = function(text) {
  var start = this.index;
  this._insert(String(text || '') + '\n');
  this._paragraphStyle(start, this.index - 1, 'HEADING_2');
};

DocumentBuilder.prototype.normal = function(text) {
  var start = this.index;
  this._insert(String(text || '') + '\n');
  this._paragraphStyle(start, this.index - 1, 'NORMAL_TEXT');
};

DocumentBuilder.prototype.italic = function(text) {
  var start = this.index;
  this._insert(String(text || '') + '\n');
  this._textStyle(start, this.index - 1, { italic: true }, 'italic');
};

DocumentBuilder.prototype.codeLine = function(text) {
  var start = this.index;
  this._insert(String(text || '') + '\n');
  this._textStyle(start, this.index - 1, {
    weightedFontFamily: { fontFamily: 'Courier New' },
    fontSize: { magnitude: 10, unit: 'PT' }
  }, 'weightedFontFamily,fontSize');
};

DocumentBuilder.prototype.codeBlock = function(text) {
  var lines = String(text || '').split('\n');
  for (var i = 0; i < lines.length; i++) {
    this.codeLine(lines[i]);
  }
  this.blank();
};

DocumentBuilder.prototype.link = function(label, url) {
  if (!url) {
    this.normal(label || '');
    return;
  }
  var start = this.index;
  var display = (label && label.trim()) ? label.trim() : url;
  this._insert(display + '\n');
  var end = this.index - 1;
  this._textStyle(start, end, { link: { url: url } }, 'link');
};

DocumentBuilder.prototype.getRequests = function() {
  return this.requests;
};

function buildPassoAPassoContent(passo) {
  var builder = new DocumentBuilder();
  builder.heading1(passo.titulo || 'Passo a passo');

  if (passo.categoria && passo.categoria.nome) {
    builder.italic('Categoria: ' + passo.categoria.nome);
  }

  builder.blank();
  var passos = passo.passos || [];
  passos.sort(function(a, b) { return (a.ordem || 0) - (b.ordem || 0); });

  passos.forEach(function(p, idx) {
    builder.heading2('Passo ' + (idx + 1) + ': ' + (p.titulo || ''));
    (p.blocos || []).forEach(function(bloco) {
      var tipo = bloco.tipo || 'texto';
      var conteudo = bloco.conteudo || '';
      if (tipo === 'codigo') {
        builder.codeBlock(conteudo);
      } else if (tipo === 'link') {
        builder.link(bloco.label || conteudo, conteudo);
      } else if (tipo === 'imagem') {
        var imgUrl = conteudo.indexOf('http') === 0 ? conteudo : APP_URL + '/uploads/' + conteudo.replace(/^\/+/, '');
        builder.link('Imagem: ' + (bloco.label || pathBasename(conteudo)), imgUrl);
      } else if (tipo === 'icone') {
        builder.normal(conteudo);
      } else {
        String(conteudo).split('\n').forEach(function(line) {
          builder.normal(line);
        });
      }
    });
    builder.blank();
  });

  builder.blank();
  builder.italic('Gerado em Meus Comandos — ' + new Date().toLocaleString('pt-BR'));
  return builder;
}

function pathBasename(p) {
  if (!p) return 'imagem';
  var parts = String(p).split(/[/\\]/);
  return parts[parts.length - 1] || 'imagem';
}

function buildRunbookContent(groups, options) {
  var builder = new DocumentBuilder();
  var titulo = options && options.titulo ? options.titulo : 'Runbook de Comandos';
  builder.heading1(titulo);
  builder.italic('Gerado em Meus Comandos — ' + new Date().toLocaleString('pt-BR'));
  builder.blank();

  groups.forEach(function(group) {
    builder.heading2(group.categoria || 'Sem categoria');
    group.comandos.forEach(function(cmd) {
      builder.normal(cmd.titulo || 'Comando');
      builder.codeBlock(cmd.comando || '');
      builder.italic('Sistema: ' + (cmd.sistema || ''));
      builder.blank();
    });
  });

  return builder;
}

async function createDocument(title, builder) {
  if (!googleAuth.isConnected()) {
    throw new Error('Google não conectado — configure em Configurações → Conectar');
  }
  if (!hasDocsScope()) {
    throw new Error('Escopo Google Docs não concedido — reconecte a conta Google');
  }

  var created = await docsRequest('/v1/documents', 'POST', { title: title });
  var documentId = created.documentId;

  var requests = builder.getRequests();
  if (requests.length) {
    await docsRequest('/v1/documents/' + encodeURIComponent(documentId) + ':batchUpdate', 'POST', {
      requests: requests
    });
  }

  var token = await googleAuth.getValidAccessToken();
  var folderId = await ensureDocsFolder(token);
  await googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files/' + encodeURIComponent(documentId) +
      '?addParents=' + encodeURIComponent(folderId) + '&fields=id,webViewLink',
    method: 'PATCH'
  });

  var url = 'https://docs.google.com/document/d/' + documentId + '/edit';
  log('Documento criado: ' + title);
  return {
    documentId: documentId,
    title: title,
    url: url
  };
}

async function exportPassoAPasso(passo) {
  var title = sanitizeFilename(passo.titulo) + '-' + todaySuffix();
  var builder = buildPassoAPassoContent(passo);
  return createDocument(title, builder);
}

async function exportRunbook(groups, options) {
  var suffix = todaySuffix();
  var title = (options && options.filename)
    ? options.filename
    : 'runbook-comandos-' + suffix;
  var builder = buildRunbookContent(groups, options);
  return createDocument(title, builder);
}

function getStatus() {
  return {
    connected: googleAuth.isConnected(),
    hasScope: hasDocsScope(),
    needsReconnect: googleAuth.isConnected() && !hasDocsScope(),
    exportFolderId: (settingsStore.getSettings().googleDocs || {}).exportFolderId || null
  };
}

module.exports = {
  exportPassoAPasso: exportPassoAPasso,
  exportRunbook: exportRunbook,
  createDocument: createDocument,
  getStatus: getStatus,
  hasDocsScope: hasDocsScope,
  todaySuffix: todaySuffix,
  sanitizeFilename: sanitizeFilename,
  DocumentBuilder: DocumentBuilder
};
