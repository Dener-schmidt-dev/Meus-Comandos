const mongoose = require('mongoose');

const tutorialSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  arquivo: {
    type: String,
    required: true
  },
  nomeOriginal: {
    type: String,
    default: ''
  },
  mimetype: {
    type: String,
    default: ''
  },
  categoria: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'GuiaCategoria'
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Tutorial', tutorialSchema);
