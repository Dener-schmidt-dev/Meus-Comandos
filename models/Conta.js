const mongoose = require('mongoose');

const pagamentoSchema = new mongoose.Schema({
  mes: { type: Number, required: true, min: 1, max: 12 },
  ano: { type: Number, required: true },
  valor: { type: Number, required: true, min: 0 },
  pago: { type: Boolean, default: false },
  pagoEm: { type: Date, default: null }
}, { _id: false });

const contaSchema = new mongoose.Schema({
  nome: {
    type: String,
    required: true,
    trim: true
  },
  valorTotal: {
    type: Number,
    default: 0,
    min: 0
  },
  valorMensalPadrao: {
    type: Number,
    default: 0,
    min: 0
  },
  recorrente: {
    type: Boolean,
    default: false
  },
  encerrada: {
    type: Boolean,
    default: false
  },
  cor: {
    type: String,
    default: '#3b82f6'
  },
  pagamentos: {
    type: [pagamentoSchema],
    default: []
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Conta', contaSchema);
