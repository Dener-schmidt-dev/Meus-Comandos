const crypto = require('crypto');
const User = require('../models/User');

const PBKDF2_ITERATIONS = 100000;
const PBKDF2_KEYLEN = 64;
const PBKDF2_DIGEST = 'sha512';

function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  var hash = crypto.pbkdf2Sync(
    password,
    salt,
    PBKDF2_ITERATIONS,
    PBKDF2_KEYLEN,
    PBKDF2_DIGEST
  ).toString('hex');
  return { salt: salt, hash: hash };
}

function verifyPassword(password, salt, hash) {
  var check = crypto.pbkdf2Sync(
    password,
    salt,
    PBKDF2_ITERATIONS,
    PBKDF2_KEYLEN,
    PBKDF2_DIGEST
  ).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(check, 'hex'));
}

async function ensureDefaultUser() {
  var hashed = hashPassword('Akt@8162');
  var existing = await User.findOne({ usuario: 'Dener' });

  if (existing) {
    existing.senhaHash = hashed.hash;
    existing.salt = hashed.salt;
    await existing.save();
    return existing;
  }

  return User.create({
    usuario: 'Dener',
    senhaHash: hashed.hash,
    salt: hashed.salt
  });
}

async function login(usuario, senha) {
  if (!usuario || !senha) {
    return { ok: false, error: 'Usuário e senha são obrigatórios' };
  }

  var user = await User.findOne({
    usuario: new RegExp('^' + usuario.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i')
  });

  if (!user || !verifyPassword(senha, user.salt, user.senhaHash)) {
    return { ok: false, error: 'Usuário ou senha incorretos' };
  }

  return { ok: true, usuario: user.usuario };
}

module.exports = {
  hashPassword: hashPassword,
  verifyPassword: verifyPassword,
  ensureDefaultUser: ensureDefaultUser,
  login: login
};
