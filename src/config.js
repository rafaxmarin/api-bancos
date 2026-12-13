require('dotenv').config();

module.exports = {
  PORT: Number(process.env.PORT || 4000),
  HOST: process.env.HOST || '127.0.0.1',
  MERCHANTID: String(process.env.MERCHANTID || '123456'),
  CLIENTID: process.env.CLIENTID || 'mercantil-sim-client-id',
  SECRETKEY: process.env.SECRETKEY || 'mercantil-sim-secret-key-2026',
  INTEGRATORID: String(process.env.INTEGRATORID || '31'),
  TERMINALID: process.env.TERMINALID || 'abcde',
  PHONE_NUMBER: process.env.PHONE_NUMBER || '584141234567',
  STORAGE_MODE: (process.env.STORAGE_MODE || 'json').toLowerCase(),
  ALLOW_WILDCARD_OTP: String(process.env.ALLOW_WILDCARD_OTP || 'true').toLowerCase() === 'true',
};
