const mongoose = require('mongoose');

const tarefaTipoSchema = new mongoose.Schema({
  nome: {
    type: String,
    required: true,
    trim: true,
    unique: true
  },
  cor: {
    type: Number,
    default: 0,
    min: 0,
    max: 7
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('TarefaTipo', tarefaTipoSchema);
