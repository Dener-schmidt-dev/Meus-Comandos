const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const googleAuth = require('./googleAuth');
const settingsStore = require('./settingsStore');
const { UPLOADS_DIR } = require('../config/upload');

const DOCS_FOLDER_NAME = 'Meus Comandos Docs';
const TEMPLATE_DIR = path.join(__dirname, '..', 'documentos');

function findTemplatePath() {
  if (!fs.existsSync(TEMPLATE_DIR)) return null;
  var files = fs.readdirSync(TEMPLATE_DIR).filter(function(f) {
    return f.toLowerCase().endsWith('.docx') && f.indexOf('CUSTOM') >= 0;
  });
  if (!files.length) return null;
  return path.join(TEMPLATE_DIR, files[0]);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeTextForDocx(str) {
  return String(str || '')
    .replace(/\0/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F]/g, '');
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function htmlToPlainText(html) {
  var s = String(html || '');

  s = s.replace(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi, function(_, src) {
    return '\n{{IMG:' + src + '}}\n';
  });

  s = s.replace(/<(div|p|h[1-6]|li|tr|blockquote|section|article)[^>]*>/gi, '\n');
  s = s.replace(/<\/(div|p|h[1-6]|li|tr|blockquote|section|article)>/gi, '\n');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/td>/gi, '\t');
  s = s.replace(/<\/th>/gi, '\t');
  s = s.replace(/<(ul|ol)[^>]*>/gi, '\n');
  s = s.replace(/<\/(ul|ol)>/gi, '\n');
  s = s.replace(/<li[^>]*>/gi, '\n• ');
  s = s.replace(/<\/li>/gi, '');

  s = s.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, function(_, __, text) {
    return text.trim() ? text.trim() : '';
  });

  s = s.replace(/<[^>]+>/g, '');
  s = decodeHtmlEntities(s);
  s = s.replace(/\r/g, '');
  s = s.replace(/[ \t]+\n/g, '\n');
  s = s.replace(/\n[ \t]+/g, '\n');
  s = s.replace(/[^\S\n]{2,}/g, ' ');
  s = s.replace(/\n{3,}/g, '\n\n');

  return sanitizeTextForDocx(s.trim());
}

function normalizeHtmlForExport(html) {
  var s = String(html || '');
  s = s.replace(/<div([^>]*)>/gi, '<p$1>');
  s = s.replace(/<\/div>/gi, '</p>');
  s = s.replace(/<p[^>]*>\s*<\/p>/gi, '');
  s = s.replace(/(<br\s*\/?>\s*){2,}/gi, '</p><p>');
  return s;
}

const MARKER_OQUEFOIFEITO = '⟦MC_OQUE⟧';
const MARKER_FLUXO = '⟦MC_FLUXO⟧';

function hexColorToWord(color) {
  if (!color) return null;
  var c = String(color).replace('#', '').trim().toLowerCase();
  if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  if (!/^[0-9a-f]{6}$/.test(c)) return null;
  return c;
}

function rgbToHex(rgb) {
  var m = String(rgb).match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
  if (!m) return null;
  return [m[1], m[2], m[3]].map(function(n) {
    var h = parseInt(n, 10).toString(16);
    return h.length === 1 ? '0' + h : h;
  }).join('');
}

function extractColorFromStyle(style) {
  if (!style) return null;
  var m = style.match(/(?:^|;)\s*color:\s*([^;]+)/i);
  if (!m) return null;
  var v = m[1].trim();
  if (v.indexOf('#') === 0) return hexColorToWord(v);
  if (v.indexOf('rgb') === 0) return rgbToHex(v);
  return hexColorToWord(v);
}

function runPrXml(styles) {
  var parts = [];
  if (styles.bold) parts.push('<w:b/>');
  if (styles.italic) parts.push('<w:i/>');
  if (styles.underline) parts.push('<w:u w:val="single"/>');
  if (styles.color) parts.push('<w:color w:val="' + styles.color + '"/>');
  if (!parts.length) return '';
  return '<w:rPr>' + parts.join('') + '</w:rPr>';
}

function textRun(text, styles) {
  if (!text && text !== ' ') return '';
  return '<w:r>' + runPrXml(styles || {}) +
    '<w:t xml:space="preserve">' + escapeXml(text) + '</w:t></w:r>';
}

function paragraphXml(runs, extraPr) {
  var pr = '<w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/>' +
    (extraPr || '') + '</w:pPr>';
  if (!runs) return '<w:p>' + pr + '<w:r><w:t xml:space="preserve"></w:t></w:r></w:p>';
  return '<w:p>' + pr + runs + '</w:p>';
}

function imageMarkerPara(src) {
  return '<w:p><w:r><w:t>{{IMG:' + escapeXml(resolveImagePath(src)) + '}}</w:t></w:r></w:p>';
}

function inlineHtmlToRuns(html, inherited) {
  inherited = inherited || {};
  var runsXml = '';

  function walk(fragment, styles) {
    var pos = 0;
    while (pos < fragment.length) {
      var tagStart = fragment.indexOf('<', pos);
      if (tagStart < 0) {
        var text = decodeHtmlEntities(fragment.slice(pos).replace(/\n/g, ' '));
        if (text) runsXml += textRun(text, styles);
        break;
      }
      if (tagStart > pos) {
        var text2 = decodeHtmlEntities(fragment.slice(pos, tagStart).replace(/\n/g, ' '));
        if (text2) runsXml += textRun(text2, styles);
      }
      var tagEnd = fragment.indexOf('>', tagStart);
      if (tagEnd < 0) break;
      var tagContent = fragment.slice(tagStart + 1, tagEnd).trim();
      if (tagContent[0] === '/') {
        pos = tagEnd + 1;
        continue;
      }
      if (/^br\s*\/?$/i.test(tagContent)) {
        runsXml += '<w:r><w:br/></w:r>';
        pos = tagEnd + 1;
        continue;
      }
      var tagName = tagContent.split(/\s/)[0].toLowerCase();
      var selfClose = /\/\s*$/.test(tagContent) || tagName === 'br';
      if (selfClose) {
        pos = tagEnd + 1;
        continue;
      }
      var closeTag = '</' + tagName + '>';
      var closeIdx = fragment.toLowerCase().indexOf(closeTag, tagEnd + 1);
      if (closeIdx < 0) {
        pos = tagEnd + 1;
        continue;
      }
      var inner = fragment.slice(tagEnd + 1, closeIdx);
      var newStyles = Object.assign({}, styles);
      if (tagName === 'b' || tagName === 'strong') newStyles.bold = true;
      if (tagName === 'i' || tagName === 'em') newStyles.italic = true;
      if (tagName === 'u') newStyles.underline = true;
      if (tagName === 'span' || tagName === 'p' || tagName === 'div') {
        var styleM = tagContent.match(/style=["']([^"']*)["']/i);
        var col = extractColorFromStyle(styleM ? styleM[1] : '');
        if (col) newStyles.color = col;
      }
      if (tagName === 'font') {
        var colorM = tagContent.match(/color=["']([^"']*)["']/i);
        if (colorM) newStyles.color = hexColorToWord(colorM[1]) || rgbToHex(colorM[1]);
      }
      walk(inner, newStyles);
      pos = closeIdx + closeTag.length;
    }
  }

  walk(String(html || ''), inherited);
  return runsXml;
}

function htmlToWordParagraphs(html) {
  if (!html || !String(html).trim()) return '';

  html = normalizeHtmlForExport(html);
  var segments = [];
  var imgRe = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  var last = 0;
  var imgMatch;

  while ((imgMatch = imgRe.exec(html)) !== null) {
    if (imgMatch.index > last) segments.push({ type: 'html', content: html.slice(last, imgMatch.index) });
    segments.push({ type: 'img', src: imgMatch[1] });
    last = imgMatch.index + imgMatch[0].length;
  }
  segments.push({ type: 'html', content: html.slice(last) });

  var result = [];
  segments.forEach(function(seg) {
    if (seg.type === 'img') {
      result.push(imageMarkerPara(seg.src));
      return;
    }

    var h = seg.content;
    if (!h.trim()) return;

    h = h.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, function(_, inner) {
      return '<p>• ' + inner + '</p>';
    });
    h = h.replace(/<br\s*\/?>/gi, '<br/>');
    var blockRe = /<(p|li|div|h[1-6])[^>]*>([\s\S]*?)<\/\1>/gi;
    var bm;
    var found = false;

    while ((bm = blockRe.exec(h)) !== null) {
      found = true;
      var tag = bm[1].toLowerCase();
      var inner = bm[2].replace(/<br\s*\/?>/gi, '\n');
      var styles = { bold: tag.indexOf('h') === 0 };
      if (tag === 'li') inner = '• ' + inner;
      var runs = inlineHtmlToRuns(inner, styles);
      if (runs) result.push(paragraphXml(runs));
    }

    if (!found) {
      var plain = h.replace(/<br\s*\/?>/gi, '\n');
      plain.split('\n').forEach(function(line) {
        var stripped = line.replace(/<[^>]+>/g, '');
        if (!stripped.trim() && !line.match(/<[^>]+>/)) return;
        var runs2 = inlineHtmlToRuns(line, {});
        if (runs2) result.push(paragraphXml(runs2));
      });
    }
  });

  return result.join('');
}

function buildFluxoWordXml(passos) {
  if (!passos || !passos.length) {
    return paragraphXml(textRun('Adicione os passos do fluxo de teste.', { color: '666666' }));
  }

  var paras = [];
  passos.forEach(function(p, idx) {
    var header = 'Passo ' + (idx + 1) + ': ' + (p.emoji ? p.emoji + ' ' : '') + (p.titulo || '');
    if (p.tipo) header += ' [' + p.tipo + ']';
    paras.push(paragraphXml(textRun(header, { bold: true, color: '1c4587' })));

    var descXml = htmlToWordParagraphs(p.descricaoHtml || '');
    if (descXml) paras.push(descXml);

    if (p.imagem) paras.push(imageMarkerPara(p.imagem));

    if (idx < passos.length - 1) {
      paras.push(paragraphXml(textRun('────────────────────────────', { color: 'aaaaaa' })));
    }
  });

  return paras.join('');
}

function replaceMarkerWithXml(docXml, marker, replacementXml) {
  var idx = docXml.indexOf(marker);
  if (idx < 0) return docXml;
  var bounds = findParagraphBounds(docXml, idx);
  if (!bounds) return docXml.replace(marker, '');
  return docXml.slice(0, bounds.start) + replacementXml + docXml.slice(bounds.end);
}

function applyRichFormatting(buffer, data) {
  try {
    var zip = new PizZip(buffer);
    var docFile = zip.file('word/document.xml');
    if (!docFile) return buffer;

    var docXml = docFile.asText();
    var oqueXml = htmlToWordParagraphs(normalizeHtmlForExport(data.descricaoHtml || '')) ||
      paragraphXml(textRun('', {}));
    var fluxoXml = buildFluxoWordXml(data.passos || []);

    docXml = replaceMarkerWithXml(docXml, MARKER_OQUEFOIFEITO, oqueXml);
    docXml = replaceMarkerWithXml(docXml, MARKER_FLUXO, fluxoXml);

    zip.file('word/document.xml', docXml);
    return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch (err) {
    console.warn('[Customizacao DOCX] Formatação rica não aplicada:', err.message);
    return buffer;
  }
}

function buildResumo(data) {
  var text = htmlToPlainText(data.descricaoHtml || '');
  if (!text) return 'Customização documentada em ' + new Date().toLocaleDateString('pt-BR');
  var first = text.split('\n').filter(function(l) { return l.trim(); })[0] || text;
  return first.length > 280 ? first.slice(0, 277) + '...' : first;
}

function buildFluxoText(passos) {
  if (!passos || !passos.length) return 'Adicione os passos do fluxo de teste.';
  var lines = [];
  passos.forEach(function(p, idx) {
    var emoji = p.emoji ? p.emoji + ' ' : '';
    var tipo = p.tipo ? ' [' + p.tipo + ']' : '';
    lines.push('Passo ' + (idx + 1) + ': ' + emoji + (p.titulo || '') + tipo);
    lines.push('');
    var desc = htmlToPlainText(p.descricaoHtml || '');
    if (desc) lines.push(desc);
    if (p.imagem) {
      lines.push('');
      lines.push('{{IMG:' + resolveImagePath(p.imagem) + '}}');
    }
    if (idx < passos.length - 1) {
      lines.push('');
      lines.push('────────────────────────────');
      lines.push('');
    }
  });
  return lines.join('\n').trim();
}

function resolveImagePath(src) {
  if (!src) return '';
  if (src.indexOf('/uploads/') === 0) return src;
  if (src.indexOf('http') === 0) return src;
  return '/uploads/' + String(src).replace(/^\/+/, '');
}

function resolveImageFile(src) {
  if (!src) return null;
  var p = resolveImagePath(src);
  if (p.indexOf('/uploads/') === 0) {
    return path.join(UPLOADS_DIR, p.replace(/^\/uploads\//, ''));
  }
  var localMatch = String(src).match(/\/uploads\/(.+)$/);
  if (localMatch) {
    return path.join(UPLOADS_DIR, localMatch[1]);
  }
  return null;
}

function buildMultipartBody(metadata, fileBuffer, boundary) {
  var metaJson = JSON.stringify(metadata);
  return Buffer.concat([
    Buffer.from(
      '--' + boundary + '\r\n' +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      metaJson + '\r\n'
    ),
    Buffer.from(
      '--' + boundary + '\r\n' +
      'Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n'
    ),
    fileBuffer,
    Buffer.from('\r\n--' + boundary + '--\r\n')
  ]);
}

async function verifyFolder(token, folderId) {
  if (!folderId) return false;
  try {
    var info = await googleAuth.googleApiRequest(token, {
      hostname: 'www.googleapis.com',
      path: '/drive/v3/files/' + encodeURIComponent(folderId) + '?fields=id,trashed',
      method: 'GET'
    });
    return info && info.id && info.trashed !== true;
  } catch (err) {
    return false;
  }
}

function fixTemplateXml(xml) {
  return xml
    .replace(/\{Titulo(?![\}])/g, '{Titulo}')
    .replace(/\{Resumo(?![\}])/g, '{Resumo}')
    .replace(/\{OQUEFOIFEITO(?![\}])/g, '{OQUEFOIFEITO}')
    .replace(/\{FLUXO(?![\}])/g, '{FLUXO}');
}

function loadTemplateZip() {
  var templatePath = findTemplatePath();
  if (!templatePath) {
    throw new Error('Template não encontrado em documentos/. Coloque o arquivo CUSTOMIZAÇÃO _ {Titulo}.docx');
  }
  var content = fs.readFileSync(templatePath, 'binary');
  var zip = new PizZip(content);
  var docFile = zip.file('word/document.xml');
  if (docFile) {
    zip.file('word/document.xml', fixTemplateXml(docFile.asText()));
  }
  return zip;
}

function renderDocx(data) {
  var zip = loadTemplateZip();
  var doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{', end: '}' }
  });

  doc.render({
    Titulo: String(data.titulo || '').trim(),
    Resumo: buildResumo(data),
    OQUEFOIFEITO: MARKER_OQUEFOIFEITO,
    FLUXO: MARKER_FLUXO
  });

  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function nextRelId(relsXml) {
  var ids = relsXml.match(/Id="rId(\d+)"/g) || [];
  var max = 0;
  ids.forEach(function(item) {
    var n = parseInt(item.replace(/\D/g, ''), 10);
    if (n > max) max = n;
  });
  return 'rId' + (max + 1);
}

function nextMediaName(zip) {
  var n = 1;
  while (zip.file('word/media/image' + n + '.png') ||
         zip.file('word/media/image' + n + '.jpg') ||
         zip.file('word/media/image' + n + '.jpeg')) {
    n++;
  }
  return 'image' + n;
}

function isParagraphOpenTag(xml, index) {
  if (xml.indexOf('<w:p', index) !== index) return false;
  var next = xml.charAt(index + 4);
  return next === '>' || next === ' ' || next === '\t' || next === '\r' || next === '\n';
}

function findNextParagraphOpen(xml, from) {
  var i = from;
  while (i < xml.length) {
    var pos = xml.indexOf('<w:p', i);
    if (pos < 0) return -1;
    if (isParagraphOpenTag(xml, pos)) return pos;
    i = pos + 4;
  }
  return -1;
}

function findParagraphBounds(xml, pos) {
  var pStart = pos;
  while (pStart >= 0) {
    pStart = xml.lastIndexOf('<w:p', pStart);
    if (pStart < 0) return null;
    if (isParagraphOpenTag(xml, pStart)) break;
    pStart--;
  }
  if (pStart < 0) return null;

  var tagEnd = xml.indexOf('>', pStart);
  if (tagEnd < 0) return null;

  var depth = 1;
  var i = tagEnd + 1;
  while (i < xml.length && depth > 0) {
    var nextOpen = findNextParagraphOpen(xml, i);
    var nextClose = xml.indexOf('</w:p>', i);
    if (nextClose < 0) return null;
    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth++;
      i = nextOpen + 4;
    } else {
      depth--;
      if (depth === 0) return { start: pStart, end: nextClose + 6 };
      i = nextClose + 6;
    }
  }
  return null;
}

function imageDrawingXml(relId, docPrId, cx, cy) {
  return '<w:r><w:drawing>' +
    '<wp:inline distT="0" distB="0" distL="0" distR="0">' +
      '<wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
      '<wp:docPr id="' + docPrId + '" name="Imagem"/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
        '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
          '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
            '<pic:nvPicPr><pic:cNvPr id="' + docPrId + '" name="Imagem"/><pic:cNvPicPr/></pic:nvPicPr>' +
            '<pic:blipFill><a:blip r:embed="' + relId + '"/>' +
            '<a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
            '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
            '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
          '</pic:pic>' +
        '</a:graphicData>' +
      '</a:graphic>' +
    '</wp:inline>' +
  '</w:drawing></w:r>';
}

function embedImagesInDocx(buffer) {
  try {
    var zip = new PizZip(buffer);
    var docFile = zip.file('word/document.xml');
    var relsFile = zip.file('word/_rels/document.xml.rels');
    if (!docFile || !relsFile) return buffer;

    var docXml = docFile.asText();
    var relsXml = relsFile.asText();
    var imgRegex = /\{\{IMG:([^}]+)\}\}/g;
    var match;
    var docPrId = 100;

    while ((match = imgRegex.exec(docXml)) !== null) {
      var full = match[0];
      var src = match[1];
      var idx = docXml.indexOf(full);
      if (idx < 0) continue;

      var bounds = findParagraphBounds(docXml, idx);
      if (!bounds) {
        docXml = docXml.replace(full, escapeXml('[Imagem]'));
        imgRegex.lastIndex = 0;
        continue;
      }

      var filePath = resolveImageFile(src);
      if (!filePath || !fs.existsSync(filePath)) {
        docXml = docXml.slice(0, bounds.start) +
          '<w:p><w:r><w:t>' + escapeXml('[Imagem: ' + src + ']') + '</w:t></w:r></w:p>' +
          docXml.slice(bounds.end);
        imgRegex.lastIndex = 0;
        continue;
      }

      var ext = path.extname(filePath).toLowerCase() || '.png';
      var mediaName = nextMediaName(zip) + ext;
      var relId = nextRelId(relsXml);
      docPrId++;

      zip.file('word/media/' + mediaName, fs.readFileSync(filePath));
      relsXml = relsXml.replace('</Relationships>',
        '<Relationship Id="' + relId + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + mediaName + '"/></Relationships>'
      );

      var para = '<w:p><w:pPr><w:spacing w:after="120"/></w:pPr>' +
        imageDrawingXml(relId, docPrId, 5486400, 3200400) + '</w:p>';
      docXml = docXml.slice(0, bounds.start) + para + docXml.slice(bounds.end);
      imgRegex.lastIndex = 0;
    }

    zip.file('word/document.xml', docXml);
    zip.file('word/_rels/document.xml.rels', relsXml);
    return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch (err) {
    console.warn('[Customizacao DOCX] Imagens não embutidas:', err.message);
    return buffer;
  }
}

function generateDocxBuffer(data, options) {
  options = options || {};
  var rendered = renderDocx(data);
  rendered = applyRichFormatting(rendered, data);
  if (options.embedImages === false) return rendered;
  return embedImagesInDocx(rendered);
}

function sanitizeFilename(name) {
  return String(name || 'customizacao')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

async function ensureDocsFolder(token) {
  var settings = settingsStore.getSettings();
  var folderId = settings.googleDocs && settings.googleDocs.exportFolderId;

  if (folderId && await verifyFolder(token, folderId)) {
    return folderId;
  }

  if (folderId) {
    settingsStore.setDocsExportFolderId(null);
  }

  var querystring = require('querystring');
  var q = querystring.stringify({
    q: "mimeType='application/vnd.google-apps.folder' and name='" + DOCS_FOLDER_NAME.replace(/'/g, "\\'") + "' and trashed=false",
    fields: 'files(id,name)',
    pageSize: '1'
  });
  var list = await googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files?' + q,
    method: 'GET'
  });
  if (list.files && list.files.length) {
    settingsStore.setDocsExportFolderId(list.files[0].id);
    return list.files[0].id;
  }

  var meta = JSON.stringify({ name: DOCS_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' });
  var created = await googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(meta) }
  }, meta);
  settingsStore.setDocsExportFolderId(created.id);
  return created.id;
}

async function driveUploadRawDocx(token, buffer, docxName, folderId) {
  var boundary = 'mc_docx_' + Date.now();
  var metadata = { name: docxName };
  if (folderId) metadata.parents = [folderId];

  var body = buildMultipartBody(metadata, buffer, boundary);

  return googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/upload/drive/v3/files?uploadType=multipart&fields=id,name',
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/related; boundary=' + boundary,
      'Content-Length': body.length
    }
  }, body);
}

async function driveConvertToGoogleDoc(token, sourceFileId, docTitle) {
  var copyBody = JSON.stringify({
    name: docTitle,
    mimeType: 'application/vnd.google-apps.document'
  });

  return googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files/' + encodeURIComponent(sourceFileId) + '/copy?fields=id,name,webViewLink',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(copyBody)
    }
  }, copyBody);
}

async function driveDeleteFile(token, fileId) {
  try {
    await googleAuth.googleApiRequest(token, {
      hostname: 'www.googleapis.com',
      path: '/drive/v3/files/' + encodeURIComponent(fileId),
      method: 'DELETE'
    });
  } catch (err) {
    console.warn('[Customizacao DOCX] Não foi possível remover DOCX temporário:', err.message);
  }
}

async function uploadDocxAsGoogleDoc(buffer, title) {
  if (!googleAuth.isConnected()) {
    throw new Error('Google não conectado — configure em Configurações → Conectar');
  }
  if (!googleAuth.hasScope('drive')) {
    throw new Error('Escopo Google Drive não concedido — reconecte a conta Google');
  }

  var token = await googleAuth.getValidAccessToken();
  var folderId = await ensureDocsFolder(token);
  var safeTitle = sanitizeFilename(title);
  var docxName = safeTitle.endsWith('.docx') ? safeTitle : safeTitle + '.docx';

  async function uploadAndConvert(parentFolderId) {
    var uploaded = await driveUploadRawDocx(token, buffer, docxName, parentFolderId);
    try {
      var converted = await driveConvertToGoogleDoc(token, uploaded.id, safeTitle);
      await driveDeleteFile(token, uploaded.id);
      return {
        documentId: converted.id,
        title: converted.name || safeTitle,
        url: converted.webViewLink || ('https://docs.google.com/document/d/' + converted.id + '/edit')
      };
    } catch (convertErr) {
      await driveDeleteFile(token, uploaded.id);
      throw convertErr;
    }
  }

  try {
    return await uploadAndConvert(folderId);
  } catch (err) {
    var msg = err.message || '';
    if (parentFolderRetry(msg) && folderId) {
      try {
        return await uploadAndConvert(null);
      } catch (retryErr) {
        throw new Error('Falha ao enviar para Google Drive: ' + (retryErr.message || msg));
      }
    }
    throw new Error('Falha ao enviar para Google Drive: ' + msg);
  }
}

function parentFolderRetry(msg) {
  return msg.indexOf('Bad Request') >= 0 ||
    msg.indexOf('notFound') >= 0 ||
    msg.indexOf('404') >= 0 ||
    msg.indexOf('File not found') >= 0;
}

async function exportToGoogleDoc(data) {
  var titulo = String(data.titulo || '').trim();
  var docTitle = 'CUSTOMIZAÇÃO _ ' + titulo;
  var safeTitle = sanitizeFilename(docTitle);

  try {
    return await uploadDocxAsGoogleDoc(generateDocxBuffer(data), safeTitle);
  } catch (err) {
    var msg = err.message || '';
    if (msg.indexOf('Bad Request') >= 0 || msg.indexOf('cannotConvert') >= 0) {
      console.warn('[Customizacao DOCX] Retry Google export sem embutir imagens:', msg);
      return uploadDocxAsGoogleDoc(generateDocxBuffer(data, { embedImages: false }), safeTitle);
    }
    throw err;
  }
}

module.exports = {
  generateDocxBuffer: generateDocxBuffer,
  exportToGoogleDoc: exportToGoogleDoc,
  htmlToPlainText: htmlToPlainText,
  normalizeHtmlForExport: normalizeHtmlForExport,
  buildResumo: buildResumo,
  buildFluxoText: buildFluxoText,
  findTemplatePath: findTemplatePath
};
