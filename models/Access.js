const mongoose = require('mongoose');

const accessSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  usuario: {
    type: String,
    default: ''
  },
  senha: {
    type: String,
    default: ''
  },
  url: {
    type: String,
    default: ''
  },
  observacoes: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Access', accessSchema);
