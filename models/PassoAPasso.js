const mongoose = require('mongoose');

const blocoSchema = new mongoose.Schema({
  tipo: {
    type: String,
    enum: ['texto', 'codigo', 'link', 'imagem', 'icone'],
    required: true
  },
  conteudo: {
    type: String,
    default: ''
  },
  label: {
    type: String,
    default: ''
  }
}, { _id: true });

const passoSchema = new mongoose.Schema({
  ordem: {
    type: Number,
    required: true
  },
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  blocos: [blocoSchema]
}, { _id: true });

const passoAPassoSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  categoria: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'GuiaCategoria'
  },
  passos: [passoSchema]
}, {
  timestamps: true
});

module.exports = mongoose.model('PassoAPasso', passoAPassoSchema);
