const mongoose = require('mongoose');

const diagramaSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  descricao: {
    type: String,
    default: '',
    trim: true
  },
  categoria: {
    type: String,
    default: '',
    trim: true
  },
  dados: {
    type: mongoose.Schema.Types.Mixed,
    default: function() {
      return { nodes: [], edges: [], viewport: { x: 0, y: 0, scale: 1 } };
    }
  },
  thumbnail: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Diagrama', diagramaSchema);
