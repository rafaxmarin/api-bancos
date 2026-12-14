import { jsonResponse, optionsResponse } from '../../../src/next-helpers';
const config = require('../../../src/config');
const { encrypt, decrypt } = require('../../../src/crypto');
const { getStateAsync, saveStateAsync, resetStateAsync } = require('../../../src/store');
const { todayISO, nowMercantilFormat } = require('../../../src/seed');

export const dynamic = 'force-dynamic';
export const OPTIONS = () => optionsResponse();

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function genRef(len = 12) {
  const min = Math.pow(10, Math.min(len - 1, 11));
  const max = Math.pow(10, Math.min(len, 12)) - 1;
  return String(Math.floor(min + Math.random() * (max - min))).padStart(len, '0');
}

function maskCard(num) {
  const s = String(num || '');
  return s.length < 10 ? s : `${s.slice(0, 6)}******${s.slice(-4)}`;
}

export async function GET(req, context) {
  const params = await context.params;
  if (params.action !== 'state') {
    return jsonResponse({ error: 'Acción GET no soportada' }, 404);
  }
  try {
    const state = await getStateAsync();
    const proto = req.headers.get('x-forwarded-proto') || 'http';
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || `${config.HOST}:${config.PORT}`;
    return jsonResponse({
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
    return jsonResponse({ error: err.message }, 500);
  }
}

export async function POST(req, context) {
  const params = await context.params;
  let body = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    if (params.action === 'reset') {
      const state = await resetStateAsync();
      return jsonResponse({ ok: true, message: 'Datos del simulador restablecidos al estado inicial.', state });
    }

    if (params.action === 'encrypt') {
      if (body.text === undefined) return jsonResponse({ error: 'Falta el campo text.' }, 400);
      return jsonResponse({
        plaintext: String(body.text),
        encrypted: encrypt(String(body.text), body.secretKey || config.SECRETKEY),
      });
    }

    if (params.action === 'decrypt') {
      if (body.text === undefined) return jsonResponse({ error: 'Falta el campo text.' }, 400);
      try {
        return jsonResponse({
          encrypted: String(body.text),
          plaintext: decrypt(String(body.text), body.secretKey || config.SECRETKEY),
        });
      } catch (err) {
        return jsonResponse({ error: 'No se pudo descifrar el valor.', detail: err.message }, 400);
      }
    }

    // Agregar o fijar saldo a una cuenta de usuario, al comercio o a una TDC
    if (params.action === 'topup') {
      const state = await getStateAsync();
      const amount = round2(body.amount);
      if (Number.isNaN(amount) || amount < 0) {
        return jsonResponse({ ok: false, error: 'El monto debe ser un número válido (>= 0).' }, 400);
      }
      const mode = body.mode === 'set' ? 'set' : 'add';
      const target = body.target || 'account';

      if (target === 'merchant') {
        state.merchant.balance = mode === 'set' ? amount : round2(state.merchant.balance + amount);
        await saveStateAsync(state);
        return jsonResponse({ ok: true, balance: state.merchant.balance, message: 'Saldo del comercio actualizado.' });
      }

      if (target === 'card') {
        const card = state.cards.find((c) => c.cardNumber === String(body.cardNumber) && c.type === 'tdc');
        if (!card) return jsonResponse({ ok: false, error: 'Tarjeta TDC no encontrada.' }, 404);
        card.availableCredit = mode === 'set' ? amount : round2((card.availableCredit || 0) + amount);
        if (card.availableCredit > (card.creditLimit || 0)) {
          card.creditLimit = card.availableCredit;
        }
        await saveStateAsync(state);
        return jsonResponse({ ok: true, availableCredit: card.availableCredit, message: 'Crédito disponible actualizado.' });
      }

      const customer = state.customers.find(
        (c) => c.customerId.toUpperCase() === String(body.customerId || '').toUpperCase()
      );
      if (!customer) return jsonResponse({ ok: false, error: 'Cliente no encontrado.' }, 404);

      const acc =
        customer.accounts.find((a) => a.accountNumber === String(body.accountNumber)) ||
        customer.accounts[0];
      if (!acc) return jsonResponse({ ok: false, error: 'Cuenta no encontrada.' }, 404);

      acc.balance = mode === 'set' ? amount : round2(acc.balance + amount);
      await saveStateAsync(state);
      return jsonResponse({
        ok: true,
        customerId: customer.customerId,
        accountNumber: acc.accountNumber,
        balance: acc.balance,
        message: `Saldo de ${customer.name} (${acc.accountType}) actualizado a Bs. ${acc.balance.toFixed(2)}.`,
      });
    }

    // Crear un nuevo usuario simulado con su cuenta inicial
    if (params.action === 'customers') {
      const state = await getStateAsync();
      const customerId = String(body.customerId || '').trim().toUpperCase();
      const name = String(body.name || '').trim();
      const phoneNumber = String(body.phoneNumber || '').replace(/\D/g, '');
      const bankId = Number(body.bankId || 105);
      const accountType = String(body.accountType || 'CC').toUpperCase();
      const initialBalance = round2(body.balance || 0);

      if (!customerId || !name || !phoneNumber) {
        return jsonResponse({ ok: false, error: 'Debes indicar cédula (ej. V12345678), nombre y teléfono.' }, 400);
      }

      if (state.customers.some((c) => c.customerId.toUpperCase() === customerId)) {
        return jsonResponse({ ok: false, error: `Ya existe un usuario con cédula ${customerId}.` }, 409);
      }

      const accountNumber = `0105${String(Math.floor(1000000000000000 + Math.random() * 8999999999999999)).slice(0, 16)}`;
      const newCustomer = {
        customerId,
        name,
        phoneNumber,
        bankId,
        accounts: [
          {
            accountNumber,
            accountType: accountType === 'CA' ? 'CA' : 'CC',
            balance: Number.isNaN(initialBalance) ? 0 : initialBalance,
            currency: 'ves',
          },
        ],
      };

      state.customers.push(newCustomer);
      await saveStateAsync(state);
      return jsonResponse({ ok: true, customer: newCustomer, message: `Usuario ${name} creado con éxito.` });
    }

    // Crear una transacción ficticia (c2p, transfer o card) desde el panel
    if (params.action === 'fake-transaction') {
      const state = await getStateAsync();
      const kind = String(body.kind || 'c2p').toLowerCase();
      const amount = round2(body.amount);
      const updateBalances = body.updateBalances !== false;
      const trxDate = String(body.trxDate || todayISO()).trim() || todayISO();
      const now = nowMercantilFormat();

      if (Number.isNaN(amount) || amount <= 0) {
        return jsonResponse({ ok: false, error: 'El monto debe ser mayor a cero.' }, 400);
      }

      if (kind === 'c2p') {
        const customer = state.customers.find(
          (c) => c.customerId.toUpperCase() === String(body.customerId || '').toUpperCase()
        );
        if (!customer) return jsonResponse({ ok: false, error: 'Cliente no encontrado.' }, 404);

        const trxType = body.trxType === 'vuelto' ? 'vuelto' : 'compra';
        const acc = customer.accounts[0];
        if (updateBalances && acc) {
          if (trxType === 'compra') {
            if (acc.balance < amount) {
              return jsonResponse(
                { ok: false, error: `Fondos insuficientes para ${customer.name} (disponible Bs. ${acc.balance.toFixed(2)}). Agrégale saldo primero o desmarca "Actualizar saldos".` },
                400
              );
            }
            acc.balance = round2(acc.balance - amount);
            state.merchant.balance = round2(state.merchant.balance + amount);
          } else {
            state.merchant.balance = round2(state.merchant.balance - amount);
            acc.balance = round2(acc.balance + amount);
          }
        }

        const ref = String(body.paymentReference || '').trim() || genRef(12);
        const record = {
          payment_reference: ref,
          invoice_number: String(body.invoiceNumber || '').trim() || String(Math.floor(100000 + Math.random() * 899999)),
          trx_type: trxType,
          payment_method: trxType === 'vuelto' ? 'p2p' : 'c2p',
          trx_status: 'approved',
          currency: 'ves',
          amount,
          destination_bank_id: Number(body.bankId || customer.bankId || 105),
          destination_id: customer.customerId,
          destination_mobile_number: customer.phoneNumber,
          origin_mobile_number: config.PHONE_NUMBER,
          processing_date: now,
          trx_date: trxDate,
          annulled: false,
        };

        state.c2pTransactions.unshift(record);
        await saveStateAsync(state);
        return jsonResponse({ ok: true, kind: 'c2p', reference: ref, transaction: record });
      }

      if (kind === 'transfer') {
        const customerId = String(body.customerId || 'V12345678').trim().toUpperCase();
        const customer = state.customers.find((c) => c.customerId.toUpperCase() === customerId);
        if (updateBalances) {
          if (customer && customer.accounts[0]) {
            if (customer.accounts[0].balance < amount) {
              return jsonResponse(
                { ok: false, error: `Fondos insuficientes para ${customer.name} (disponible Bs. ${customer.accounts[0].balance.toFixed(2)}). Agrégale saldo primero o desmarca "Actualizar saldos".` },
                400
              );
            }
            customer.accounts[0].balance = round2(customer.accounts[0].balance - amount);
          }
          state.merchant.balance = round2(state.merchant.balance + amount);
        }

        const ref = String(body.paymentReference || '').trim() || genRef(12);
        const transfer = {
          paymentReference: ref,
          account: state.merchant.accountNumber,
          issuerCustomerId: customerId,
          issuerBankId: Number(body.bankId || 105),
          transactionType: 1,
          trxDate,
          amount,
          currency: 'ves',
          status: 'approved',
          concept: String(body.concept || '').trim() || `Transferencia ficticia por Bs. ${amount.toFixed(2)}`,
        };

        state.transfers.unshift(transfer);
        await saveStateAsync(state);
        return jsonResponse({ ok: true, kind: 'transfer', reference: ref, transaction: transfer });
      }

      if (kind === 'card') {
        const card = state.cards.find((c) => c.cardNumber === String(body.cardNumber));
        if (!card) return jsonResponse({ ok: false, error: 'Tarjeta no encontrada.' }, 404);

        if (updateBalances) {
          if (card.type === 'tdd') {
            const owner = state.customers.find((c) => c.customerId === card.customerId);
            const acc = owner?.accounts?.find((a) => a.accountType === (card.accountType || 'CC')) || owner?.accounts?.[0];
            if (acc) {
              if (acc.balance < amount) {
                return jsonResponse(
                  { ok: false, error: `Fondos insuficientes en cuenta ${acc.accountType} (disponible Bs. ${acc.balance.toFixed(2)}).` },
                  400
                );
              }
              acc.balance = round2(acc.balance - amount);
            }
          } else if (card.type === 'tdc') {
            if ((card.availableCredit || 0) < amount) {
              return jsonResponse(
                { ok: false, error: `Crédito insuficiente en TDC (disponible Bs. ${Number(card.availableCredit || 0).toFixed(2)}).` },
                400
              );
            }
            card.availableCredit = round2(card.availableCredit - amount);
          }
          state.merchant.balance = round2(state.merchant.balance + amount);
        }

        const ref = String(body.paymentReference || '').trim() || genRef(12);
        const record = {
          payment_reference: ref,
          authorization_code: String(Math.floor(100000 + Math.random() * 899999)),
          invoice_number: String(body.invoiceNumber || '').trim() || String(Math.floor(100000 + Math.random() * 899999)),
          trx_type: 'compra',
          payment_method: card.type,
          trx_status: 'approved',
          currency: 'ves',
          amount,
          customer_id: card.customerId,
          card_number_masked: maskCard(card.cardNumber),
          processing_date: now,
          trx_date: trxDate,
        };

        state.cardTransactions.unshift(record);
        await saveStateAsync(state);
        return jsonResponse({ ok: true, kind: 'card', reference: ref, transaction: record });
      }

      return jsonResponse({ ok: false, error: `Tipo de transacción no soportado: ${kind}` }, 400);
    }

    if (params.action === 'transfers') {
      const state = await getStateAsync();
      const parsedAmount = round2(body.amount || 100);
      const customerId = String(body.issuerCustomerId || 'V12345678');

      const customer = state.customers.find((c) => c.customerId.toUpperCase() === customerId.toUpperCase());
      if (customer && customer.accounts[0]) {
        if (customer.accounts[0].balance < parsedAmount) {
          return jsonResponse(
            {
              ok: false,
              error: `Fondos insuficientes para ${customer.name}. Disponible: Bs. ${customer.accounts[0].balance.toFixed(2)}`,
            },
            400
          );
        }
        customer.accounts[0].balance = round2(customer.accounts[0].balance - parsedAmount);
      }

      const transfer = {
        paymentReference: String(body.paymentReference || genRef(12)),
        account: state.merchant.accountNumber,
        issuerCustomerId: customerId,
        issuerBankId: Number(body.issuerBankId || 105),
        transactionType: 1,
        trxDate: todayISO(),
        amount: parsedAmount,
        currency: 'ves',
        status: 'approved',
        concept: body.concept || 'Transferencia simulada',
      };
      state.transfers.unshift(transfer);
      state.merchant.balance = round2(state.merchant.balance + parsedAmount);
      await saveStateAsync(state);
      return jsonResponse({
        ok: true,
        transfer,
        customerBalance: customer && customer.accounts[0] ? customer.accounts[0].balance : null,
        merchantBalance: state.merchant.balance,
      });
    }

    return jsonResponse({ error: `Acción /sim/${params.action} no encontrada.` }, 404);
  } catch (err) {
    return jsonResponse({ error: err.message }, 500);
  }
}
