const mongoose = require('mongoose');

const guiaCategoriaSchema = new mongoose.Schema({
  nome: {
    type: String,
    required: true,
    trim: true,
    unique: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('GuiaCategoria', guiaCategoriaSchema);
