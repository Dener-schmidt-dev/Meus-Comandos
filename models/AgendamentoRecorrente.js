const mongoose = require('mongoose');

const agendamentoRecorrenteSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  descricao: {
    type: String,
    default: ''
  },
  hora: {
    type: String,
    required: true,
    trim: true
  },
  diasSemana: {
    type: [Number],
    required: true,
    validate: {
      validator: function(v) {
        return Array.isArray(v) && v.length > 0 && v.every(function(d) {
          return d >= 0 && d <= 6;
        });
      },
      message: 'Informe ao menos um dia da semana (0=Dom … 6=Sáb)'
    }
  },
  dataInicio: {
    type: Date,
    default: Date.now
  },
  dataFim: {
    type: Date,
    default: null
  },
  ativo: {
    type: Boolean,
    default: true
  },
  tipo: {
    type: String,
    enum: ['daily', 'publicacao', 'reuniao', 'outro', 'backup', 'desenvolvimento', 'planejamento', 'rotina'],
    default: 'outro'
  },
  googleEventId: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('AgendamentoRecorrente', agendamentoRecorrenteSchema);
