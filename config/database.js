const mongoose = require('mongoose');

mongoose.set('strictQuery', false);

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/meus-comandos';

function connectDatabase() {
  return mongoose.connect(MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
  });
}

module.exports = { connectDatabase, MONGODB_URI };
