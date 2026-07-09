const mongoose = require('mongoose');

const STATUS = ['a_fazer', 'fazendo', 'testando', 'validada'];

const comentarioSchema = new mongoose.Schema({
  texto: { type: String, required: true, trim: true },
  autor: { type: String, default: '', trim: true }
}, { timestamps: true });

const linkPRSchema = new mongoose.Schema({
  url: { type: String, required: true, trim: true },
  titulo: { type: String, default: '', trim: true }
}, { _id: true });

const historicoSchema = new mongoose.Schema({
  status: { type: String, enum: STATUS, required: true },
  anterior: { type: String, default: null },
  data: { type: Date, default: Date.now },
  observacao: { type: String, default: '', trim: true }
}, { _id: true });

const customizacaoBoardSchema = new mongoose.Schema({
  titulo: { type: String, required: true, trim: true },
  descricao: { type: String, default: '', trim: true },
  status: { type: String, enum: STATUS, default: 'a_fazer' },
  linkTarefa: { type: String, default: '', trim: true },
  linksPR: { type: [linkPRSchema], default: [] },
  emailParceiro: { type: String, default: '', trim: true },
  comentarios: { type: [comentarioSchema], default: [] },
  historicoStatus: { type: [historicoSchema], default: [] },
  documentoArquivo: { type: String, default: '' },
  documentoNome: { type: String, default: '' },
  documentoGoogleUrl: { type: String, default: '' },
  videoArquivo: { type: String, default: '' },
  videoNome: { type: String, default: '' },
  prioridade: { type: String, enum: ['alta', 'media', 'baixa'], default: 'media' }
}, {
  timestamps: true
});

customizacaoBoardSchema.statics.STATUS = STATUS;

module.exports = mongoose.model('CustomizacaoBoard', customizacaoBoardSchema);
