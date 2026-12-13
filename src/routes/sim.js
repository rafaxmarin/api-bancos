const express = require('express');
const config = require('../config');
const { encrypt, decrypt } = require('../crypto');
const { getState, saveState, resetState } = require('../store');
const { todayISO } = require('../seed');

const router = express.Router();

router.get('/state', (req, res) => {
  const state = getState();
  res.json({
    config: {
      baseUrl: `http://${config.HOST}:${config.PORT}/mercantil-banco/sandbox/v1`,
      merchantId: config.MERCHANTID,
      clientId: config.CLIENTID,
      secretKey: config.SECRETKEY,
      integratorId: config.INTEGRATORID,
      terminalId: config.TERMINALID,
      phoneNumber: config.PHONE_NUMBER,
      storageMode: config.STORAGE_MODE,
      allowWildcardOtp: config.ALLOW_WILDCARD_OTP,
    },
    state,
  });
});

router.post('/reset', (req, res) => {
  const state = resetState();
  res.json({ ok: true, message: 'Datos del simulador restablecidos al estado inicial.', state });
});

router.post('/encrypt', (req, res) => {
  const { text, secretKey } = req.body || {};
  if (text === undefined) return res.status(400).json({ error: 'Falta el campo text.' });
  const encrypted = encrypt(String(text), secretKey || config.SECRETKEY);
  res.json({ plaintext: String(text), encrypted });
});

router.post('/decrypt', (req, res) => {
  const { text, secretKey } = req.body || {};
  if (text === undefined) return res.status(400).json({ error: 'Falta el campo text.' });
  try {
    const plaintext = decrypt(String(text), secretKey || config.SECRETKEY);
    res.json({ encrypted: String(text), plaintext });
  } catch (err) {
    res.status(400).json({ error: 'No se pudo descifrar el valor.', detail: err.message });
  }
});

router.post('/transfers', (req, res) => {
  const { paymentReference, issuerCustomerId, issuerBankId, amount, concept } = req.body || {};
  const state = getState();
  const transfer = {
    paymentReference: String(paymentReference || Math.floor(100000000000 + Math.random() * 899999999999)),
    account: state.merchant.accountNumber,
    issuerCustomerId: String(issuerCustomerId || 'V12345678'),
    issuerBankId: Number(issuerBankId || 105),
    transactionType: 1,
    trxDate: todayISO(),
    amount: Number(amount || 100),
    currency: 'ves',
    status: 'approved',
    concept: concept || 'Transferencia simulada manualmente',
  };
  state.transfers.unshift(transfer);
  state.merchant.balance = Math.round((state.merchant.balance + transfer.amount) * 100) / 100;
  saveState();
  res.json({ ok: true, transfer });
});

module.exports = router;
