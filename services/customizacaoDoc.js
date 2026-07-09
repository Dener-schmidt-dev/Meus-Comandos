const customizacaoDocx = require('./customizacaoDocx');

const APP_URL = 'http://localhost:3000';

const STEP_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
  '#a855f7', '#ec4899', '#14b8a6', '#f97316'
];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function imageUrl(path) {
  if (!path) return '';
  if (path.indexOf('http') === 0 || path.indexOf('data:') === 0 || path.indexOf('/uploads/') === 0) {
    return path;
  }
  return '/uploads/' + String(path).replace(/^\/+/, '');
}

function buildPreviewHtml(data) {
  var titulo = String(data.titulo || 'Título da customização').trim();
  var passos = data.passos || [];
  var descricao = data.descricaoHtml || '<p class="cust-muted">Descreva o que foi customizado...</p>';
  var resumo = customizacaoDocx.buildResumo(data);

  var passosHtml = passos.length
    ? passos.map(function(p, idx) {
        var cor = p.cor || STEP_COLORS[idx % STEP_COLORS.length];
        var imgHtml = p.imagem
          ? '<figure class="cust-flow-img"><img src="' + imageUrl(p.imagem) + '" alt="Passo ' + (idx + 1) + '"></figure>'
          : '';
        return '<article class="cust-flow-step" style="--step-color:' + cor + '">' +
          '<div class="cust-flow-num">' + (idx + 1) + '</div>' +
          '<div class="cust-flow-body">' +
            '<h3>' + (p.emoji ? p.emoji + ' ' : '') + escapeHtml(p.titulo || 'Passo ' + (idx + 1)) + '</h3>' +
            '<div class="cust-flow-desc">' + (p.descricaoHtml || '') + '</div>' +
            imgHtml +
          '</div>' +
        '</article>';
      }).join('')
    : '<p class="cust-muted">Adicione passos do fluxo na etapa 3...</p>';

  return '<div class="cust-doc cust-doc-template">' +
    '<header class="cust-doc-header">' +
      '<h1 class="cust-doc-title-main">CUSTOMIZAÇÃO <span class="cust-doc-pipe">|</span> ' + escapeHtml(titulo) + '</h1>' +
    '</header>' +
    '<section class="cust-doc-section">' +
      '<h2 class="cust-section-heading"><span class="cust-section-num">1</span> Resumo</h2>' +
      '<div class="cust-doc-content cust-resumo">' + escapeHtml(resumo) + '</div>' +
    '</section>' +
    '<section class="cust-doc-section">' +
      '<h2 class="cust-section-heading"><span class="cust-section-num">2</span> O que foi feito na customização</h2>' +
      '<div class="cust-doc-content">' + descricao + '</div>' +
    '</section>' +
    '<section class="cust-doc-section">' +
      '<h2 class="cust-section-heading"><span class="cust-section-num">3</span> Fluxo para testar</h2>' +
      '<div class="cust-flow-list">' + passosHtml + '</div>' +
    '</section>' +
  '</div>';
}

async function exportToGoogleDoc(data) {
  return customizacaoDocx.exportToGoogleDoc(data);
}

function generateDocxBuffer(data) {
  return customizacaoDocx.generateDocxBuffer(data);
}

module.exports = {
  exportToGoogleDoc: exportToGoogleDoc,
  buildPreviewHtml: buildPreviewHtml,
  generateDocxBuffer: generateDocxBuffer,
  STEP_COLORS: STEP_COLORS
};
