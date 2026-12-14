const bcrypt = require('bcrypt');
const { errorHttp } = require('../middlewares/errorHandler');

const PASSWORD_MIN = 8;
const PASSWORD_MAKS_BYTE = 72;

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) {
    throw errorHttp(400, `password wajib diisi, minimal ${PASSWORD_MIN} karakter`);
  }
  if (Buffer.byteLength(password) > PASSWORD_MAKS_BYTE) {
    throw errorHttp(400, `password maksimal ${PASSWORD_MAKS_BYTE} byte`);
  }

  return bcrypt.hash(password, 10);
}

module.exports = { hashPassword };
