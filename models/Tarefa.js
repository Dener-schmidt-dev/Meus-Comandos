const mongoose = require('mongoose');

const tarefaSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  descricao: {
    type: String,
    default: ''
  },
  tipo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TarefaTipo',
    required: true
  },
  data: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['a_fazer', 'em_andamento', 'concluido'],
    default: 'a_fazer'
  },
  prioridade: {
    type: String,
    enum: ['alta', 'media', 'baixa'],
    default: 'media'
  },
  concluida: {
    type: Boolean,
    default: false
  },
  concluidaEm: {
    type: Date,
    default: null
  },
  origem: {
    type: String,
    enum: ['local', 'google'],
    default: 'local'
  },
  googleTaskId: {
    type: String,
    default: null
  },
  googleTaskListId: {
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

module.exports = mongoose.model('Tarefa', tarefaSchema);
