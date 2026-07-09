const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { UPLOADS_DIR } = require('../config/upload');

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const RESUMOS_DIR = path.join(UPLOADS_DIR, 'resumos');

function ensureDir() {
  if (!fs.existsSync(RESUMOS_DIR)) {
    fs.mkdirSync(RESUMOS_DIR, { recursive: true });
  }
}

function formatMoney(n) {
  return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildRow(nome, valor, opts) {
  opts = opts || {};
  var badges = opts.badges || '';
  var cor = opts.cor || '#64748b';
  return '<div class="row">' +
    '<div class="dot" style="background:' + escapeHtml(cor) + '"></div>' +
    '<div class="row-body">' +
      '<div class="row-top">' +
        '<span class="nome">' + escapeHtml(nome) + '</span>' +
        badges +
      '</div>' +
      '<div class="valor">' + formatMoney(valor) + '</div>' +
    '</div>' +
  '</div>';
}

function buildHtml(data) {
  var mesNome = MESES[(data.mes || 1) - 1] || '';
  var itens = data.itens || [];
  var parts = [];

  if (itens.length) {
    parts.push('<div class="section-label">Contas do mês</div>');
    itens.forEach(function(item) {
      var status = item.pago
        ? '<span class="badge ok">Pago</span>'
        : '<span class="badge pend">A pagar</span>';
      var tipo = item.recorrente ? '<span class="badge rec">Recorrente</span>' : '';
      parts.push(buildRow(item.nome, item.valor, {
        cor: item.cor || '#3b82f6',
        badges: status + tipo
      }));
    });
  }

  var imposto = Number(data.imposto) || 0;
  var contabilidade = Number(data.contabilidade) || 0;
  if (imposto > 0 || contabilidade > 0) {
    parts.push('<div class="section-label">Despesas fixas</div>');
    if (imposto > 0) {
      parts.push(buildRow('Imposto mensal', imposto, {
        cor: '#ef4444',
        badges: '<span class="badge fix">Fixo</span>'
      }));
    }
    if (contabilidade > 0) {
      parts.push(buildRow('Contabilidade mensal', contabilidade, {
        cor: '#f59e0b',
        badges: '<span class="badge fix">Fixo</span>'
      }));
    }
  }

  var rows = parts.join('');
  if (!rows) {
    rows = '<p class="empty">Nenhuma despesa registrada neste mês.</p>';
  }

  var sobraCls = (data.sobraEstimada || 0) >= 0 ? 'pos' : 'neg';
  var comp = data.comparativo || {};
  var dicaTom = comp.tom || 'neutro';
  var dicaHtml = comp.dica
    ? '<div class="insight insight-' + escapeHtml(dicaTom) + '">' +
        '<span class="insight-icon">' + (dicaTom === 'positivo' ? '✓' : dicaTom === 'alerta' ? '!' : 'i') + '</span>' +
        '<p>' + escapeHtml(comp.dica) + '</p>' +
      '</div>'
    : '';

  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">' +
    '<style>' +
    '*{box-sizing:border-box;margin:0;padding:0}' +
    'body{font-family:Segoe UI,system-ui,sans-serif;background:#0b0d12;color:#e8eaef;width:720px;padding:28px}' +
    '.card{background:linear-gradient(145deg,#12151e,#0f1219);border:1px solid #2a3144;border-radius:20px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.45)}' +
    '.head{padding:24px 28px 18px;background:linear-gradient(90deg,rgba(79,140,255,.18),transparent);border-bottom:1px solid #252b3d}' +
    '.kicker{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#8b93a8;margin-bottom:6px}' +
    'h1{font-size:26px;font-weight:700;color:#fff}' +
    '.sub{font-size:13px;color:#9aa3b8;margin-top:4px}' +
    '.rows{padding:16px 20px 8px}' +
    '.section-label{font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#6b7280;margin:12px 0 8px;padding-left:4px}' +
    '.section-label:first-child{margin-top:0}' +
    '.row{display:flex;gap:12px;align-items:flex-start;padding:12px 10px;border-radius:12px;background:rgba(255,255,255,.02);margin-bottom:8px;border:1px solid rgba(255,255,255,.04)}' +
    '.dot{width:10px;height:10px;border-radius:50%;margin-top:6px;flex-shrink:0}' +
    '.row-body{flex:1;min-width:0}' +
    '.row-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px}' +
    '.nome{font-size:15px;font-weight:600;color:#f3f4f6}' +
    '.valor{font-size:18px;font-weight:700;color:#4f8cff}' +
    '.badge{font-size:10px;font-weight:600;padding:3px 8px;border-radius:99px;text-transform:uppercase;letter-spacing:.04em}' +
    '.badge.ok{background:rgba(16,185,129,.15);color:#6ee7b7}' +
    '.badge.pend{background:rgba(245,158,11,.15);color:#fcd34d}' +
    '.badge.rec{background:rgba(168,85,247,.15);color:#d8b4fe}' +
    '.badge.fix{background:rgba(100,116,139,.2);color:#94a3b8}' +
    '.insight{display:flex;gap:12px;align-items:flex-start;margin:4px 20px 12px;padding:14px 16px;border-radius:12px;border:1px solid rgba(255,255,255,.06)}' +
    '.insight-icon{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;flex-shrink:0}' +
    '.insight p{font-size:13px;line-height:1.45;color:#d1d5db}' +
    '.insight-positivo{background:rgba(16,185,129,.08);border-color:rgba(16,185,129,.25)}' +
    '.insight-positivo .insight-icon{background:rgba(16,185,129,.2);color:#6ee7b7}' +
    '.insight-alerta{background:rgba(245,158,11,.08);border-color:rgba(245,158,11,.25)}' +
    '.insight-alerta .insight-icon{background:rgba(245,158,11,.2);color:#fcd34d}' +
    '.insight-neutro{background:rgba(79,140,255,.08);border-color:rgba(79,140,255,.2)}' +
    '.insight-neutro .insight-icon{background:rgba(79,140,255,.2);color:#93c5fd}' +
    '.footer{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:16px 20px 22px;border-top:1px solid #252b3d;background:rgba(0,0,0,.15)}' +
    '.stat{padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05)}' +
    '.stat label{display:block;font-size:10px;color:#8b93a8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px}' +
    '.stat strong{font-size:16px;color:#fff}' +
    '.stat.wide{grid-column:1/-1}' +
    '.stat.' + sobraCls + ' strong{color:' + ((data.sobraEstimada || 0) >= 0 ? '#6ee7b7' : '#fca5a5') + '}' +
    '.empty{color:#8b93a8;font-size:14px;padding:20px;text-align:center}' +
    '</style></head><body><div class="card">' +
    '<div class="head"><div class="kicker">Meus Comandos · Finanças</div>' +
    '<h1>Resumo Financeiro</h1>' +
    '<div class="sub">' + mesNome + ' de ' + data.ano + '</div></div>' +
    '<div class="rows">' + rows + '</div>' +
    dicaHtml +
    '<div class="footer">' +
      '<div class="stat"><label>Receita</label><strong>' + formatMoney(data.receita) + '</strong></div>' +
      '<div class="stat"><label>A pagar</label><strong>' + formatMoney(data.totalPendente) + '</strong></div>' +
      '<div class="stat"><label>Já pagas</label><strong>' + formatMoney(data.totalPago) + '</strong></div>' +
      '<div class="stat"><label>Imposto + contab.</label><strong>' + formatMoney(data.despesasFixas) + '</strong></div>' +
      '<div class="stat wide ' + sobraCls + '"><label>Sobra estimada do mês</label><strong>' + formatMoney(data.sobraEstimada) + '</strong></div>' +
    '</div></div></body></html>';
}

function findEdge() {
  var paths = [
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];
  for (var i = 0; i < paths.length; i++) {
    if (fs.existsSync(paths[i])) return paths[i];
  }
  return null;
}

function htmlToPng(htmlPath, pngPath) {
  var browser = findEdge();
  if (!browser) return false;
  var fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  try {
    execFileSync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=760,1400',
      '--screenshot=' + pngPath,
      fileUrl
    ], { timeout: 45000, stdio: 'pipe' });
    return fs.existsSync(pngPath) && fs.statSync(pngPath).size > 1000;
  } catch (err) {
    console.warn('[Resumo imagem] Screenshot:', err.message);
    return false;
  }
}

function isValidPngFile(pngPath) {
  try {
    if (!fs.existsSync(pngPath)) return false;
    var stat = fs.statSync(pngPath);
    if (stat.size < 5000) return false;
    var head = fs.readFileSync(pngPath).slice(0, 8);
    return head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4E && head[3] === 0x47;
  } catch (err) {
    return false;
  }
}

async function generate(data, opts) {
  opts = opts || {};
  ensureDir();
  var stamp = Date.now();
  var basename = 'resumo-' + (data.ano || '') + '-' + String(data.mes || '').padStart(2, '0') + '-' + stamp;
  var htmlPath = path.join(RESUMOS_DIR, basename + '.html');
  var pngPath = path.join(RESUMOS_DIR, basename + '.png');

  fs.writeFileSync(htmlPath, buildHtml(data), 'utf8');
  var ok = htmlToPng(htmlPath, pngPath);
  if (!ok || !isValidPngFile(pngPath)) {
    throw new Error('Não foi possível gerar a imagem do resumo no servidor.');
  }

  return { htmlPath: htmlPath, pngPath: pngPath, basename: basename };
}

function getResumoTitle(data) {
  var mesNome = MESES[(data.mes || 1) - 1] || '';
  return 'Resumo Financeiro — ' + mesNome + '/' + data.ano;
}

module.exports = {
  generate: generate,
  buildHtml: buildHtml,
  getResumoTitle: getResumoTitle,
  RESUMOS_DIR: RESUMOS_DIR
};
