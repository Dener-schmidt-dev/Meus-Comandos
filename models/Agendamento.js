const mongoose = require('mongoose');

const agendamentoSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  dataHora: {
    type: Date,
    required: true
  },
  descricao: {
    type: String,
    default: ''
  },
  tipo: {
    type: String,
    enum: ['daily', 'publicacao', 'reuniao', 'outro', 'backup', 'desenvolvimento', 'planejamento', 'rotina'],
    default: 'outro'
  },
  origem: {
    type: String,
    enum: ['local', 'google'],
    default: 'local'
  },
  googleEventId: {
    type: String,
    default: null
  },
  googleUpdated: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Agendamento', agendamentoSchema);
