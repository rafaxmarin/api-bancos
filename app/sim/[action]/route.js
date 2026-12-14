import { jsonResponse, optionsResponse } from '../../../src/next-helpers';
const config = require('../../../src/config');
const { encrypt, decrypt } = require('../../../src/crypto');
const { getStateAsync, saveStateAsync, resetStateAsync } = require('../../../src/store');
const { todayISO } = require('../../../src/seed');

export const dynamic = 'force-dynamic';
export const OPTIONS = () => optionsResponse();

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

    if (params.action === 'transfers') {
      const state = await getStateAsync();
      const parsedAmount = Math.round((Number(body.amount || 100) + Number.EPSILON) * 100) / 100;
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
        customer.accounts[0].balance = Math.round((customer.accounts[0].balance - parsedAmount + Number.EPSILON) * 100) / 100;
      }

      const transfer = {
        paymentReference: String(body.paymentReference || Math.floor(100000000000 + Math.random() * 899999999999)),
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
      state.merchant.balance = Math.round((state.merchant.balance + parsedAmount + Number.EPSILON) * 100) / 100;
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
