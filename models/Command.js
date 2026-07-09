const mongoose = require('mongoose');

const commandSchema = new mongoose.Schema({
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  comando: {
    type: String,
    required: true
  },
  categoria: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: true
  },
  sistema: {
    type: String,
    enum: ['VendaERP', 'eSaaS'],
    required: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Command', commandSchema);
