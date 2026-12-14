const express = require('express');
const config = require('../config');
const { tryDecrypt } = require('../crypto');
const { getStateAsync, saveStateAsync } = require('../store');
const { todayISO, nowMercantilFormat } = require('../seed');

const router = express.Router();

function padRef(num, len = 12) {
  return String(num).padStart(len, '0');
}

function generateReference() {
  const rand = Math.floor(100000000 + Math.random() * 900000000);
  return padRef(rand, 12);
}

function generateOtp() {
  return String(Math.floor(10000000 + Math.random() * 90000000));
}

function generateAuthCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function maskCard(cardNumber) {
  const s = String(cardNumber || '');
  if (s.length < 10) return s;
  return `${s.slice(0, 6)}******${s.slice(-4)}`;
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    return '58' + digits.slice(1);
  }
  if (digits.length === 10 && digits.startsWith('4')) {
    return '58' + digits;
  }
  return digits;
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function errorResponse(res, httpStatus, code, description, merchantIdentify = null) {
  return res.status(httpStatus).json({
    processing_date: nowMercantilFormat(),
    ...(merchantIdentify ? { merchant_identify: merchantIdentify } : {}),
    error_list: [
      {
        error_code: String(code),
        description,
      },
    ],
  });
}

// Middleware de autenticación X-IBM-Client-ID
router.use((req, res, next) => {
  const clientId = req.header('X-IBM-Client-ID') || req.header('x-ibm-client-id');
  if (!clientId || clientId !== config.CLIENTID) {
    return errorResponse(
      res,
      401,
      '401',
      'X-IBM-Client-ID inválido o ausente. Verifica tus credenciales de simulador.'
    );
  }
  next();
});

function validateMerchant(body, camelCase = false) {
  const m = camelCase ? body.merchantIdentify : body.merchant_identify;
  if (!m || String(m.merchantId) !== String(config.MERCHANTID)) {
    return { ok: false, merchant: m };
  }
  return { ok: true, merchant: m };
}

function validateAndConsumeOtp(state, { channel, customerId, phoneNumber, cardNumber, code }) {
  if (!code || !/^\d{8}$/.test(String(code))) {
    return { ok: false, code: '1012', message: 'La clave OTP debe tener exactamente 8 dígitos numéricos.' };
  }

  if (config.ALLOW_WILDCARD_OTP && String(code) === '00001111') {
    return { ok: true, wildcard: true };
  }

  const now = Date.now();
  const normPhone = phoneNumber ? normalizePhone(phoneNumber) : null;

  const otpRecord = state.otps.find((o) => {
    if (o.used) return false;
    if (o.channel !== channel) return false;
    if (o.code !== String(code)) return false;
    if (o.expiresAt < now) return false;
    if (customerId && o.customerId.toUpperCase() !== String(customerId).toUpperCase()) return false;
    if (normPhone && normalizePhone(o.phoneNumber) !== normPhone) return false;
    if (cardNumber && o.cardNumber !== String(cardNumber)) return false;
    return true;
  });

  if (!otpRecord) {
    return { ok: false, code: '1013', message: 'Clave OTP inválida, expirada o ya utilizada.' };
  }

  otpRecord.used = true;
  otpRecord.usedAt = nowMercantilFormat();
  return { ok: true, otpRecord };
}

/* ============================================================================
 * 1. GET AUTH (Autenticación / OTP para pagos con Tarjeta de Débito - TDD)
 * POST /v1/payment/getauth
 * ============================================================================ */
router.post('/payment/getauth', async (req, res) => {
  try {
    const { ok, merchant } = validateMerchant(req.body);
    if (!ok) return errorResponse(res, 401, '1001', 'merchantId inválido.');

    const info = req.body.transaction_authInfo;
    if (!info || !info.customer_id || !info.card_number) {
      return errorResponse(res, 400, '1002', 'Faltan campos requeridos en transaction_authInfo (customer_id, card_number).', merchant);
    }

    const state = await getStateAsync();
    const card = state.cards.find(
      (c) =>
        c.type === 'tdd' &&
        c.cardNumber === String(info.card_number) &&
        c.customerId.toUpperCase() === String(info.customer_id).toUpperCase()
    );

    if (!card) {
      return errorResponse(res, 404, '2001', 'Tarjeta de débito no encontrada o no pertenece a la cédula indicada.', merchant);
    }

    if (card.status !== 'active') {
      return errorResponse(res, 400, '2002', `Tarjeta en estado no válido (${card.status}).`, merchant);
    }

    const customer = state.customers.find((c) => c.customerId.toUpperCase() === card.customerId.toUpperCase());
    const code = generateOtp();
    const createdAt = nowMercantilFormat();
    const expiresAt = Date.now() + 5 * 60 * 1000;

    state.otps.unshift({
      id: `otp_${Date.now()}`,
      channel: 'tdd',
      code,
      customerId: card.customerId,
      customerName: customer ? customer.name : card.customerId,
      phoneNumber: customer ? customer.phoneNumber : '',
      cardNumber: card.cardNumber,
      createdAt,
      expiresAt,
      used: false,
    });
    state.otps = state.otps.slice(0, 50);
    await saveStateAsync(state);

    console.log(`\n[SMS SIMULADO - TDD GetAuth] Cliente: ${card.customerId} | Tarjeta: ${maskCard(card.cardNumber)} | OTP: ${code}\n`);

    return res.json({
      processing_date: createdAt,
      merchant_identify: merchant,
      authentication_info: {
        trx_status: 'approved',
        payment_method: 'tdd',
        twofactor_type: 'clavetemporal',
        twofactor_label: 'Clave temporal (8 dígitos)',
        twofactor_field_type: 'numeric',
        twofactor_length: 8,
      },
      simulator_hint: {
        message: 'OTP generado y enviado a la bandeja SMS del simulador (expira en 5 minutos).',
        otp_code: code,
      },
    });
  } catch (err) {
    return errorResponse(res, 500, '5000', err.message);
  }
});

/* ============================================================================
 * 2 & 3. BOTÓN DE PAGOS CON TARJETAS (TDD y TDC)
 * POST /v1/payment/pay
 * ============================================================================ */
router.post('/payment/pay', async (req, res) => {
  try {
    const { ok, merchant } = validateMerchant(req.body);
    if (!ok) return errorResponse(res, 401, '1001', 'merchantId inválido.');

    const trx = req.body.transaction;
    if (!trx || !trx.payment_method || !trx.card_number || !trx.customer_id || !trx.amount) {
      return errorResponse(res, 400, '1002', 'Faltan campos requeridos en transaction.', merchant);
    }

    const amount = round2(trx.amount);
    if (Number.isNaN(amount) || amount <= 0) {
      return errorResponse(res, 400, '1003', 'El monto debe ser un número mayor a cero.', merchant);
    }

    const cvvRes = tryDecrypt(trx.cvv, config.SECRETKEY);
    if (!cvvRes.ok || !cvvRes.value) {
      return errorResponse(res, 400, '1004', 'No se pudo descifrar el CVV. Verifica el cifrado AES-128-ECB y la SECRETKEY.', merchant);
    }

    const state = await getStateAsync();
    const method = String(trx.payment_method).toLowerCase();
    const card = state.cards.find(
      (c) =>
        c.type === method &&
        c.cardNumber === String(trx.card_number) &&
        c.customerId.toUpperCase() === String(trx.customer_id).toUpperCase()
    );

    if (!card) {
      return errorResponse(res, 404, '2001', 'Tarjeta no encontrada o no coincide con la cédula del cliente.', merchant);
    }

    if (card.status !== 'active') {
      return errorResponse(res, 400, '2002', `Transacción rechazada: tarjeta en estado "${card.status}".`, merchant);
    }

    if (String(trx.expiration_date) !== String(card.expirationDate)) {
      return errorResponse(res, 400, '2003', 'Fecha de vencimiento incorrecta.', merchant);
    }

    if (String(cvvRes.value) !== String(card.cvv)) {
      return errorResponse(res, 400, '2004', 'CVV inválido.', merchant);
    }

    if (method === 'tdd') {
      const otpDec = tryDecrypt(trx.twofactor_auth, config.SECRETKEY);
      if (!otpDec.ok || !otpDec.value) {
        return errorResponse(res, 400, '1005', 'No se pudo descifrar twofactor_auth (OTP).', merchant);
      }

      const otpCheck = validateAndConsumeOtp(state, {
        channel: 'tdd',
        customerId: card.customerId,
        cardNumber: card.cardNumber,
        code: otpDec.value,
      });
      if (!otpCheck.ok) {
        return errorResponse(res, 400, otpCheck.code, otpCheck.message, merchant);
      }

      const customer = state.customers.find((c) => c.customerId.toUpperCase() === card.customerId.toUpperCase());
      const accType = String(trx.account_type || card.accountType || 'CC').toUpperCase();
      const account = customer && customer.accounts.find((a) => a.accountType === accType);

      if (!account) {
        return errorResponse(res, 404, '2005', `El cliente no posee cuenta de tipo ${accType}.`, merchant);
      }

      if (account.balance < amount) {
        return errorResponse(res, 400, '2006', `Fondos insuficientes. Saldo disponible: Bs. ${account.balance.toFixed(2)}.`, merchant);
      }

      account.balance = round2(account.balance - amount);
      state.merchant.balance = round2(state.merchant.balance + amount);
    } else if (method === 'tdc') {
      if (card.availableCredit < amount) {
        return errorResponse(
          res,
          400,
          '2007',
          `Límite de crédito insuficiente. Disponible: Bs. ${card.availableCredit.toFixed(2)}.`,
          merchant
        );
      }
      card.availableCredit = round2(card.availableCredit - amount);
      state.merchant.balance = round2(state.merchant.balance + amount);
    } else {
      return errorResponse(res, 400, '1006', `payment_method no soportado: ${method}. Usa "tdd" o "tdc".`, merchant);
    }

    const now = nowMercantilFormat();
    const record = {
      payment_reference: generateReference(),
      authorization_code: generateAuthCode(),
      invoice_number: String(trx.invoice_number || ''),
      trx_type: trx.trx_type || 'compra',
      payment_method: method,
      trx_status: 'approved',
      currency: trx.currency || 'ves',
      amount,
      customer_id: card.customerId,
      card_number_masked: maskCard(card.cardNumber),
      processing_date: now,
      trx_date: todayISO(),
    };

    state.cardTransactions.unshift(record);
    await saveStateAsync(state);

    return res.json({
      processing_date: now,
      merchant_identify: merchant,
      transaction_response: record,
    });
  } catch (err) {
    return errorResponse(res, 500, '5000', err.message);
  }
});

/* ============================================================================
 * 4. BÚSQUEDA DE PAGOS CON TARJETAS (td-search)
 * POST /v1/payment/search
 * ============================================================================ */
router.post('/payment/search', async (req, res) => {
  try {
    const { ok, merchant } = validateMerchant(req.body);
    if (!ok) return errorResponse(res, 401, '1001', 'merchantId inválido.');

    const search = req.body.search_by || {};
    const state = await getStateAsync();

    const targetDate = search.procesing_date || search.processing_date || '';
    const results = state.cardTransactions.filter((t) => {
      if (search.payment_reference && String(t.payment_reference) !== String(search.payment_reference)) return false;
      if (search.invoice_number && String(t.invoice_number) !== String(search.invoice_number)) return false;
      if (targetDate && !String(t.processing_date).startsWith(String(targetDate)) && t.trx_date !== targetDate) return false;
      return true;
    });

    if (results.length === 0) {
      return errorResponse(res, 404, '3001', 'No se encontraron transacciones con tarjetas para los criterios indicados.', merchant);
    }

    return res.json({
      processing_date: nowMercantilFormat(),
      merchant_identify: merchant,
      transaction_list: results,
    });
  } catch (err) {
    return errorResponse(res, 500, '5000', err.message);
  }
});

/* ============================================================================
 * 5. SOLICITUD DE CLAVE DE PAGO C2P (SCP)
 * POST /v1/mobile-payment/scp
 * ============================================================================ */
router.post('/mobile-payment/scp', async (req, res) => {
  try {
    const { ok, merchant } = validateMerchant(req.body);
    if (!ok) return errorResponse(res, 401, '1001', 'merchantId inválido.');

    const info = req.body.transaction_scpInfo;
    if (!info || !info.destination_id || !info.destination_mobile_number) {
      return errorResponse(res, 400, '1002', 'Faltan destination_id o destination_mobile_number en transaction_scpInfo.', merchant);
    }

    const idDec = tryDecrypt(info.destination_id, config.SECRETKEY);
    const phoneDec = tryDecrypt(info.destination_mobile_number, config.SECRETKEY);
    if (!idDec.ok || !phoneDec.ok) {
      return errorResponse(res, 400, '1004', 'Error descifrando destination_id o destination_mobile_number (AES-128-ECB).', merchant);
    }

    const state = await getStateAsync();
    const normPhone = normalizePhone(phoneDec.value);
    const customer = state.customers.find(
      (c) =>
        c.customerId.toUpperCase() === idDec.value.toUpperCase() &&
        normalizePhone(c.phoneNumber) === normPhone
    );

    if (!customer) {
      return errorResponse(
        res,
        404,
        '4001',
        `Cliente no afiliado a Pago Móvil (${idDec.value} / ${phoneDec.value}).`,
        merchant
      );
    }

    const code = generateOtp();
    const createdAt = nowMercantilFormat();
    const expiresAt = Date.now() + 5 * 60 * 1000;

    state.otps.unshift({
      id: `otp_${Date.now()}`,
      channel: 'c2p',
      code,
      customerId: customer.customerId,
      customerName: customer.name,
      phoneNumber: customer.phoneNumber,
      cardNumber: null,
      createdAt,
      expiresAt,
      used: false,
    });
    state.otps = state.otps.slice(0, 50);
    await saveStateAsync(state);

    console.log(`\n[SMS SIMULADO - C2P SCP] Cliente: ${customer.name} (${customer.customerId}) | Tel: ${customer.phoneNumber} | Clave C2P: ${code}\n`);

    return res.json({
      processing_date: createdAt,
      merchant_identify: merchant,
      transaction_scp_response: {
        trx_status: 'approved',
        status: 'approved',
        message: 'Clave de pago C2P generada y enviada al teléfono del cliente.',
      },
      simulator_hint: {
        message: 'OTP C2P generado y visible en la bandeja SMS del simulador (expira en 5 minutos).',
        otp_code: code,
      },
    });
  } catch (err) {
    return errorResponse(res, 500, '5000', err.message);
  }
});

/* ============================================================================
 * 6. BOTÓN DE PAGOS MÓVILES C2P (compra, vuelto, anulacion)
 * POST /v1/payment/c2p
 * ============================================================================ */
router.post('/payment/c2p', async (req, res) => {
  try {
    const { ok, merchant } = validateMerchant(req.body);
    if (!ok) return errorResponse(res, 401, '1001', 'merchantId inválido.');

    const trx = req.body.transaction_c2p;
    if (!trx || !trx.trx_type || !trx.destination_id || !trx.destination_mobile_number) {
      return errorResponse(res, 400, '1002', 'Faltan campos requeridos en transaction_c2p.', merchant);
    }

    const idDec = tryDecrypt(trx.destination_id, config.SECRETKEY);
    const destPhoneDec = tryDecrypt(trx.destination_mobile_number, config.SECRETKEY);
    const origPhoneDec = tryDecrypt(trx.origin_mobile_number, config.SECRETKEY);
    if (!idDec.ok || !destPhoneDec.ok || !origPhoneDec.ok) {
      return errorResponse(res, 400, '1004', 'Error descifrando los campos de transaction_c2p (AES-128-ECB).', merchant);
    }

    const amount = round2(trx.amount);
    if (Number.isNaN(amount) || amount <= 0) {
      return errorResponse(res, 400, '1003', 'El monto debe ser un número mayor a cero.', merchant);
    }

    const state = await getStateAsync();
    const normDestPhone = normalizePhone(destPhoneDec.value);
    const customer = state.customers.find(
      (c) =>
        c.customerId.toUpperCase() === idDec.value.toUpperCase() &&
        normalizePhone(c.phoneNumber) === normDestPhone
    );

    if (!customer) {
      return errorResponse(res, 404, '4001', 'Cliente no encontrado o no afiliado a Pago Móvil.', merchant);
    }

    const primaryAccount = customer.accounts[0];
    const trxType = String(trx.trx_type).toLowerCase();
    const now = nowMercantilFormat();

    if (trxType === 'compra') {
      const otpDec = tryDecrypt(trx.twofactor_auth, config.SECRETKEY);
      if (!otpDec.ok || !otpDec.value) {
        return errorResponse(res, 400, '1005', 'Falta o no se pudo descifrar twofactor_auth (clave C2P).', merchant);
      }

      const otpCheck = validateAndConsumeOtp(state, {
        channel: 'c2p',
        customerId: customer.customerId,
        phoneNumber: customer.phoneNumber,
        code: otpDec.value,
      });
      if (!otpCheck.ok) {
        return errorResponse(res, 400, otpCheck.code, otpCheck.message, merchant);
      }

      if (primaryAccount.balance < amount) {
        return errorResponse(
          res,
          400,
          '4002',
          `Fondos insuficientes en cuenta del cliente. Disponible: Bs. ${primaryAccount.balance.toFixed(2)}.`,
          merchant
        );
      }

      primaryAccount.balance = round2(primaryAccount.balance - amount);
      state.merchant.balance = round2(state.merchant.balance + amount);
    } else if (trxType === 'vuelto') {
      if (state.merchant.balance < amount) {
        return errorResponse(
          res,
          400,
          '4003',
          `Fondos insuficientes en cuenta del comercio. Disponible: Bs. ${state.merchant.balance.toFixed(2)}.`,
          merchant
        );
      }
      state.merchant.balance = round2(state.merchant.balance - amount);
      primaryAccount.balance = round2(primaryAccount.balance + amount);
    } else if (trxType === 'anulacion') {
      if (!trx.payment_reference) {
        return errorResponse(res, 400, '4004', 'Para una anulación debes indicar payment_reference.', merchant);
      }
      const original = state.c2pTransactions.find(
        (t) => t.payment_reference === String(trx.payment_reference) && t.trx_type === 'compra'
      );
      if (!original) {
        return errorResponse(res, 404, '4005', 'Transacción C2P original no encontrada para anulación.', merchant);
      }
      if (original.annulled) {
        return errorResponse(res, 400, '4006', 'Esta transacción C2P ya fue anulada previamente.', merchant);
      }
      if (round2(original.amount) !== amount) {
        return errorResponse(
          res,
          400,
          '4007',
          `El monto de anulación (${amount}) no coincide con la compra original (${original.amount}).`,
          merchant
        );
      }
      if (state.merchant.balance < amount) {
        return errorResponse(res, 400, '4003', 'El comercio no tiene fondos suficientes para reversar la compra.', merchant);
      }

      original.annulled = true;
      state.merchant.balance = round2(state.merchant.balance - amount);
      primaryAccount.balance = round2(primaryAccount.balance + amount);
    } else {
      return errorResponse(res, 400, '1006', `trx_type inválido: ${trxType}. Usa compra, vuelto o anulacion.`, merchant);
    }

    const record = {
      payment_reference: generateReference(),
      related_reference: trxType === 'anulacion' ? String(trx.payment_reference) : undefined,
      invoice_number: String(trx.invoice_number || ''),
      trx_type: trxType,
      payment_method: trx.payment_method || (trxType === 'vuelto' ? 'p2p' : 'c2p'),
      trx_status: 'approved',
      currency: trx.currency || 'ves',
      amount,
      destination_bank_id: Number(trx.destination_bank_id || 105),
      destination_id: customer.customerId,
      destination_mobile_number: customer.phoneNumber,
      origin_mobile_number: normalizePhone(origPhoneDec.value || config.PHONE_NUMBER),
      processing_date: now,
      trx_date: todayISO(),
      annulled: false,
    };

    state.c2pTransactions.unshift(record);
    await saveStateAsync(state);

    return res.json({
      processing_date: now,
      merchant_identify: merchant,
      transaction_c2p_response: record,
    });
  } catch (err) {
    return errorResponse(res, 500, '5000', err.message);
  }
});

/* ============================================================================
 * 7. BÚSQUEDA DE PAGOS MÓVILES C2P (search-c2p)
 * POST /v1/mobile-payment/search
 * ============================================================================ */
router.post('/mobile-payment/search', async (req, res) => {
  try {
    const { ok, merchant } = validateMerchant(req.body);
    if (!ok) return errorResponse(res, 401, '1001', 'merchantId inválido.');

    const search = req.body.search_by || {};
    const destDec = tryDecrypt(search.destination_mobile_number, config.SECRETKEY);
    const origDec = tryDecrypt(search.origin_mobile_number, config.SECRETKEY);
    if (!destDec.ok || !origDec.ok) {
      return errorResponse(res, 400, '1004', 'Error descifrando los números telefónicos en search_by.', merchant);
    }

    const state = await getStateAsync();
    const normDest = destDec.value ? normalizePhone(destDec.value) : '';
    const normOrig = origDec.value ? normalizePhone(origDec.value) : '';

    const results = state.c2pTransactions.filter((t) => {
      if (search.payment_reference && String(t.payment_reference) !== String(search.payment_reference)) return false;
      if (search.trx_date && t.trx_date !== String(search.trx_date)) return false;
      if (search.amount !== undefined && search.amount !== '' && round2(t.amount) !== round2(search.amount)) return false;
      if (normDest && normalizePhone(t.destination_mobile_number) !== normDest) return false;
      if (normOrig && normalizePhone(t.origin_mobile_number) !== normOrig) return false;
      return true;
    });

    if (results.length === 0) {
      return errorResponse(res, 404, '3001', 'No se encontraron pagos móviles C2P para los criterios indicados.', merchant);
    }

    return res.json({
      processing_date: nowMercantilFormat(),
      merchant_identify: merchant,
      transaction_list: results,
    });
  } catch (err) {
    return errorResponse(res, 500, '5000', err.message);
  }
});

/* ============================================================================
 * 8. BÚSQUEDA DE TRANSFERENCIAS (transfer-search)
 * POST /v1/payment/transfer-search
 * ============================================================================ */
router.post('/payment/transfer-search', async (req, res) => {
  try {
    const { ok, merchant } = validateMerchant(req.body, true);
    if (!ok) return errorResponse(res, 401, '1001', 'merchantId inválido.');

    const search = req.body.transferSearchBy || {};
    const accDec = tryDecrypt(search.account, config.SECRETKEY);
    const idDec = tryDecrypt(search.issuerCustomerId, config.SECRETKEY);
    if (!accDec.ok || !idDec.ok) {
      return errorResponse(res, 400, '1004', 'Error descifrando account o issuerCustomerId en transferSearchBy.', merchant);
    }

    const state = await getStateAsync();
    const results = state.transfers.filter((t) => {
      if (search.paymentReference && String(t.paymentReference) !== String(search.paymentReference)) return false;
      if (accDec.value && String(t.account) !== String(accDec.value)) return false;
      if (idDec.value && String(t.issuerCustomerId).toUpperCase() !== String(idDec.value).toUpperCase()) return false;
      if (search.issuerBankId && Number(t.issuerBankId) !== Number(search.issuerBankId)) return false;
      if (search.trxDate && String(t.trxDate) !== String(search.trxDate)) return false;
      if (search.amount !== undefined && search.amount !== '' && round2(t.amount) !== round2(search.amount)) return false;
      return true;
    });

    if (results.length === 0) {
      return errorResponse(res, 404, '3001', 'No se encontraron transferencias para los criterios indicados.', merchant);
    }

    return res.json({
      processingDate: nowMercantilFormat(),
      merchantIdentify: merchant,
      transferSearchList: results,
    });
  } catch (err) {
    return errorResponse(res, 500, '5000', err.message);
  }
});

module.exports = router;
