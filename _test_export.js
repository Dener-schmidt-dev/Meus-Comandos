const docx = require('./services/customizacaoDocx');
const data = {
  titulo: 'Valor Unitário com IPI na Impressão de Pedidos, Orçamentos e PDV',
  descricaoHtml: '<p>Produto Valor Unitário com IPI</p><p>Tag: ##ValorUnitarioComIPI##</p>',
  passos: [
    { titulo: 'Configuração da Funcionalidade', descricaoHtml: '<p>Produto</p><p>Acesse o menu</p>', emoji: '1', cor: '#10b981', imagem: '' },
    { titulo: 'Utilização da Tag', descricaoHtml: '<table><tr><td>545454564579339</td><td>R$ 6,00</td></tr></table>', emoji: '2', cor: '#3b82f6', imagem: '' }
  ]
};
docx.exportToGoogleDoc(data).then(function(r) {
  console.log('OK', r.url);
}).catch(function(e) {
  console.error('ERR', e.message);
});
