const mongoose = require('mongoose');

const TIPOS_API = ['Sistema', 'Painel', 'Central de Ajuda', 'Assinador', 'Outros'];

const apiPublicadaSchema = new mongoose.Schema({
  nome: { type: String, required: true, trim: true },
  versao: { type: String, required: true, trim: true },
  tipo: { type: String, enum: TIPOS_API, required: true }
}, { _id: false });

const tarefaPublicacaoSchema = new mongoose.Schema({
  nome: { type: String, required: true, trim: true },
  linkTarefa: { type: String, default: '', trim: true },
  linkPR: { type: String, default: '', trim: true }
}, { _id: false });

const publicacaoSchema = new mongoose.Schema({
  dataPublicacao: { type: Date, required: true },
  publicadoPor: { type: String, required: true, trim: true },
  apis: {
    type: [apiPublicadaSchema],
    default: [],
    validate: {
      validator: function(v) { return Array.isArray(v) && v.length > 0; },
      message: 'Informe ao menos uma API publicada'
    }
  },
  tarefas: { type: [tarefaPublicacaoSchema], default: [] }
}, {
  timestamps: true
});

publicacaoSchema.statics.TIPOS_API = TIPOS_API;

module.exports = mongoose.model('Publicacao', publicacaoSchema);
