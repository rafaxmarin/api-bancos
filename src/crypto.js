const crypto = require('crypto');

function deriveKey(secretKey) {
  const hash = crypto.createHash('sha256').update(String(secretKey)).digest('hex');
  const firstHalf = hash.slice(0, hash.length / 2); // 32 hex chars = 16 bytes (AES-128)
  return Buffer.from(firstHalf, 'hex');
}

/**
 * Cifra un texto plano con AES-128-ECB (mismo algoritmo de apimercantil/api-playground).
 */
function encrypt(message, secretKey) {
  const keyHex = deriveKey(secretKey);
  const cipher = crypto.createCipheriv('aes-128-ecb', keyHex, null);
  let ciphertext = cipher.update(String(message), 'utf8', 'base64');
  ciphertext += cipher.final('base64');
  return ciphertext;
}

/**
 * Descifra un valor en Base64 cifrado con AES-128-ECB.
 */
function decrypt(ciphertext, secretKey) {
  const keyHex = deriveKey(secretKey);
  const decipher = crypto.createDecipheriv('aes-128-ecb', keyHex, null);
  let plaintext = decipher.update(String(ciphertext), 'base64', 'utf8');
  plaintext += decipher.final('utf8');
  return plaintext;
}

function tryDecrypt(value, secretKey) {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: '' };
  }
  try {
    return { ok: true, value: decrypt(value, secretKey) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  encrypt,
  decrypt,
  tryDecrypt,
};
