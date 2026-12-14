const express = require('express');
const config = require('../config');
const { encrypt, decrypt } = require('../crypto');
const { getStateAsync, saveStateAsync, resetStateAsync } = require('../store');
const { todayISO } = require('../seed');

const router = express.Router();

router.get('/state', async (req, res) => {
  try {
    const state = await getStateAsync();
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host') || `${config.HOST}:${config.PORT}`;
    res.json({
      config: {
        baseUrl: `${proto}://${host}/mercantil-banco/sandbox/v1`,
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
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/reset', async (req, res) => {
  try {
    const state = await resetStateAsync();
    res.json({ ok: true, message: 'Datos del simulador restablecidos al estado inicial.', state });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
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

router.post('/transfers', async (req, res) => {
  try {
    const { paymentReference, issuerCustomerId, issuerBankId, amount, concept } = req.body || {};
    const state = await getStateAsync();
    const parsedAmount = Math.round((Number(amount || 100) + Number.EPSILON) * 100) / 100;
    const customerId = String(issuerCustomerId || 'V12345678');

    const customer = state.customers.find((c) => c.customerId.toUpperCase() === customerId.toUpperCase());
    if (customer && customer.accounts[0]) {
      if (customer.accounts[0].balance < parsedAmount) {
        return res.status(400).json({
          ok: false,
          error: `Fondos insuficientes para ${customer.name}. Disponible: Bs. ${customer.accounts[0].balance.toFixed(2)}`,
        });
      }
      customer.accounts[0].balance = Math.round((customer.accounts[0].balance - parsedAmount + Number.EPSILON) * 100) / 100;
    }

    const transfer = {
      paymentReference: String(paymentReference || Math.floor(100000000000 + Math.random() * 899999999999)),
      account: state.merchant.accountNumber,
      issuerCustomerId: customerId,
      issuerBankId: Number(issuerBankId || 105),
      transactionType: 1,
      trxDate: todayISO(),
      amount: parsedAmount,
      currency: 'ves',
      status: 'approved',
      concept: concept || 'Transferencia simulada',
    };
    state.transfers.unshift(transfer);
    state.merchant.balance = Math.round((state.merchant.balance + parsedAmount + Number.EPSILON) * 100) / 100;
    await saveStateAsync(state);
    res.json({
      ok: true,
      transfer,
      customerBalance: customer && customer.accounts[0] ? customer.accounts[0].balance : null,
      merchantBalance: state.merchant.balance,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
