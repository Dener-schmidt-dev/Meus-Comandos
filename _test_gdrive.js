const fs = require('fs');
const os = require('os');
const path = require('path');
const docx = require('./services/customizacaoDocx');
const googleAuth = require('./services/googleAuth');

async function uploadTwoStep(buffer, title, folderId) {
  var token = await googleAuth.getValidAccessToken();
  var tmpPath = path.join(os.tmpdir(), 'mc_custom_' + Date.now() + '.docx');
  fs.writeFileSync(tmpPath, buffer);

  var boundary = 'mc_docx_' + Date.now();
  var metadata = { name: title + '.docx', parents: folderId ? [folderId] : undefined };
  if (!metadata.parents) delete metadata.parents;

  var fileContent = fs.readFileSync(tmpPath);
  var preamble = '--' + boundary + '\r\n' +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) + '\r\n' +
    '--' + boundary + '\r\n' +
    'Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n';
  var closing = '\r\n--' + boundary + '--\r\n';
  var body = Buffer.concat([Buffer.from(preamble, 'utf8'), fileContent, Buffer.from(closing, 'utf8')]);

  var uploaded = await googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/upload/drive/v3/files?uploadType=multipart&fields=id,name',
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/related; boundary=' + boundary,
      'Content-Length': body.length
    }
  }, body);

  console.log('Step1 uploaded docx id:', uploaded.id);

  var copied = await googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: '/drive/v3/files/' + encodeURIComponent(uploaded.id) + '/copy?fields=id,webViewLink,name',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(JSON.stringify({ name: title, mimeType: 'application/vnd.google-apps.document' })) }
  }, JSON.stringify({ name: title, mimeType: 'application/vnd.google-apps.document' }));

  console.log('Step2 copy:', copied.webViewLink);
  fs.unlinkSync(tmpPath);
  return copied;
}

var data = {
  titulo: 'Valor Unitário com IPI na Impressão de Pedidos, Orçamentos e PDV',
  descricaoHtml: '<p>Produto Valor Unitário com IPI (Preço de Custo + IPI unitário da compra)</p><p>##ValorUnitarioComIPI##</p>',
  passos: [
    { titulo: 'Configuração da Funcionalidade', descricaoHtml: '<p>Produto</p><p>Acesse o menu</p>', emoji: '1️⃣', cor: '#10b981', imagem: '' },
    { titulo: 'Utilização da Tag', descricaoHtml: '<table><tr><td>545454564579339</td><td>R$ 6,00</td></tr></table>', emoji: '⚙️', cor: '#3b82f6', imagem: '' }
  ]
};

var buf = docx.generateDocxBuffer(data);
uploadTwoStep(buf, 'CUSTOMIZAÇÃO _ Teste two step', null)
  .then(function(r) { console.log('OK', r.webViewLink); })
  .catch(function(e) { console.error('ERR', e.message); });
