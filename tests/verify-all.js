const assert = require('assert');
const config = require('../src/config');
const { encrypt } = require('../src/crypto');
const { createApp } = require('../src/server');
const { resetState } = require('../src/store');

const merchantIdentify = {
  integratorId: config.INTEGRATORID,
  merchantId: config.MERCHANTID,
  terminalId: config.TERMINALID,
};

const clientIdentify = {
  ipaddress: '127.0.0.1',
  browser_agent: 'TestSuite/1.0',
  mobile: { manufacturer: 'Test' },
};

async function post(baseUrl, path, body, clientId = config.CLIENTID) {
  const res = await fetch(`${baseUrl}/mercantil-banco/sandbox/v1${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(clientId ? { 'X-IBM-Client-ID': clientId } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function run() {
  const externalBase = process.env.TEST_BASE_URL;
  let server = null;
  let baseUrl = externalBase;

  if (!externalBase) {
    resetState();
    const app = createApp();
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;
  } else {
    await fetch(`${baseUrl}/sim/reset`, { method: 'POST' });
  }
  let passed = 0;

  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      console.error(`  [FAIL] ${name}:`, err.message);
      if (server) server.close();
      process.exit(1);
    }
  }

  console.log('\nEjecutando pruebas del Simulador Banco Mercantil...\n');

  await test('Auth: rechaza petición sin X-IBM-Client-ID válido', async () => {
    const r = await post(baseUrl, '/mobile-payment/scp', {}, 'wrong-id');
    assert.strictEqual(r.status, 401);
    assert.ok(r.json.error_list);
  });

  let c2pOtp = '';
  await test('1. SCP (/mobile-payment/scp): genera OTP de 8 dígitos para cliente válido', async () => {
    const r = await post(baseUrl, '/mobile-payment/scp', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction_scpInfo: {
        destination_id: encrypt('V12345678', config.SECRETKEY),
        destination_mobile_number: encrypt('584142223344', config.SECRETKEY),
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transaction_scp_response.status, 'approved');
    c2pOtp = r.json.simulator_hint.otp_code;
    assert.match(c2pOtp, /^\d{8}$/);
  });

  let c2pRef = '';
  await test('2. C2P Compra (/payment/c2p): aprueba compra usando OTP generado por SCP', async () => {
    const r = await post(baseUrl, '/payment/c2p', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction_c2p: {
        amount: 200,
        currency: 'ves',
        destination_bank_id: 105,
        destination_id: encrypt('V12345678', config.SECRETKEY),
        destination_mobile_number: encrypt('584142223344', config.SECRETKEY),
        origin_mobile_number: encrypt(config.PHONE_NUMBER, config.SECRETKEY),
        payment_reference: '',
        trx_type: 'compra',
        payment_method: 'c2p',
        invoice_number: '9001',
        twofactor_auth: encrypt(c2pOtp, config.SECRETKEY),
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transaction_c2p_response.trx_status, 'approved');
    c2pRef = r.json.transaction_c2p_response.payment_reference;
    assert.ok(c2pRef);
  });

  await test('2b. C2P Compra: rechaza reutilizar el mismo OTP ya consumido', async () => {
    const r = await post(baseUrl, '/payment/c2p', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction_c2p: {
        amount: 50,
        currency: 'ves',
        destination_bank_id: 105,
        destination_id: encrypt('V12345678', config.SECRETKEY),
        destination_mobile_number: encrypt('584142223344', config.SECRETKEY),
        origin_mobile_number: encrypt(config.PHONE_NUMBER, config.SECRETKEY),
        payment_reference: '',
        trx_type: 'compra',
        payment_method: 'c2p',
        invoice_number: '9002',
        twofactor_auth: encrypt(c2pOtp, config.SECRETKEY),
      },
    });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.json.error_list[0].error_code, '1013');
  });

  await test('3. Search C2P (/mobile-payment/search): encuentra la compra por referencia', async () => {
    const r = await post(baseUrl, '/mobile-payment/search', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      search_by: {
        amount: 200,
        currency: 'ves',
        destination_mobile_number: encrypt('584142223344', config.SECRETKEY),
        origin_mobile_number: encrypt(config.PHONE_NUMBER, config.SECRETKEY),
        payment_reference: c2pRef,
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transaction_list.length, 1);
    assert.strictEqual(r.json.transaction_list[0].payment_reference, c2pRef);
  });

  await test('4. C2P Anulación (/payment/c2p): reversa la compra y actualiza saldos', async () => {
    const r = await post(baseUrl, '/payment/c2p', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction_c2p: {
        amount: 200,
        currency: 'ves',
        destination_bank_id: 105,
        destination_id: encrypt('V12345678', config.SECRETKEY),
        destination_mobile_number: encrypt('584142223344', config.SECRETKEY),
        origin_mobile_number: encrypt(config.PHONE_NUMBER, config.SECRETKEY),
        payment_reference: c2pRef,
        trx_type: 'anulacion',
        payment_method: 'c2p',
        invoice_number: '9001',
        twofactor_auth: '',
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transaction_c2p_response.trx_type, 'anulacion');
  });

  await test('5. C2P Vuelto (/payment/c2p): envía vuelto P2P sin OTP', async () => {
    const r = await post(baseUrl, '/payment/c2p', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction_c2p: {
        amount: 35.5,
        currency: 'ves',
        destination_bank_id: 105,
        destination_id: encrypt('V87654321', config.SECRETKEY),
        destination_mobile_number: encrypt('584245556677', config.SECRETKEY),
        origin_mobile_number: encrypt(config.PHONE_NUMBER, config.SECRETKEY),
        payment_reference: '',
        trx_type: 'vuelto',
        payment_method: 'p2p',
        invoice_number: '9003',
        twofactor_auth: '',
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transaction_c2p_response.trx_type, 'vuelto');
  });

  let tddOtp = '';
  await test('6. GetAuth (/payment/getauth): genera OTP para pago con TDD', async () => {
    const r = await post(baseUrl, '/payment/getauth', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction_authInfo: {
        trx_type: 'solaut',
        payment_method: 'tdd',
        customer_id: 'V12345678',
        card_number: '5012345678901234',
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.authentication_info.trx_status, 'approved');
    tddOtp = r.json.simulator_hint.otp_code;
    assert.match(tddOtp, /^\d{8}$/);
  });

  let tddRef = '';
  await test('7. Pago TDD (/payment/pay): aprueba pago con TDD usando OTP de GetAuth', async () => {
    const r = await post(baseUrl, '/payment/pay', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction: {
        trx_type: 'compra',
        payment_method: 'tdd',
        card_number: '5012345678901234',
        customer_id: 'V12345678',
        account_type: 'CC',
        invoice_number: '8001',
        twofactor_auth: encrypt(tddOtp, config.SECRETKEY),
        expiration_date: '2029/12',
        cvv: encrypt('123', config.SECRETKEY),
        currency: 'ves',
        amount: 500,
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transaction_response.trx_status, 'approved');
    tddRef = r.json.transaction_response.payment_reference;
  });

  await test('8. Pago TDC (/payment/pay): aprueba pago con TDC activa y rechaza TDC vencida', async () => {
    const okRes = await post(baseUrl, '/payment/pay', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction: {
        trx_type: 'compra',
        payment_method: 'tdc',
        customer_id: 'V12345678',
        card_number: '4532123456789012',
        expiration_date: '2029/10',
        cvv: encrypt('456', config.SECRETKEY),
        currency: 'ves',
        amount: 750,
        invoice_number: '8002',
      },
    });
    assert.strictEqual(okRes.status, 200);

    const expRes = await post(baseUrl, '/payment/pay', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      transaction: {
        trx_type: 'compra',
        payment_method: 'tdc',
        customer_id: 'V11223344',
        card_number: '4532000000000000',
        expiration_date: '2022/01',
        cvv: encrypt('321', config.SECRETKEY),
        currency: 'ves',
        amount: 100,
        invoice_number: '8003',
      },
    });
    assert.strictEqual(expRes.status, 400);
    assert.strictEqual(expRes.json.error_list[0].error_code, '2002');
  });

  await test('9. TD Search (/payment/search): encuentra pago TDD por referencia', async () => {
    const r = await post(baseUrl, '/payment/search', {
      merchant_identify: merchantIdentify,
      client_identify: clientIdentify,
      search_by: {
        search_criteria: 'unique',
        payment_reference: tddRef,
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transaction_list[0].payment_reference, tddRef);
  });

  await test('10. Transfer Search (/payment/transfer-search): encuentra transferencia precargada', async () => {
    const r = await post(baseUrl, '/payment/transfer-search', {
      merchantIdentify,
      clientIdentify: {
        ipAddress: '127.0.0.1',
        browserAgent: 'TestSuite/1.0',
        mobile: { manufacturer: 'Test' },
      },
      transferSearchBy: {
        account: encrypt('01050011223344556677', config.SECRETKEY),
        issuerCustomerId: encrypt('V12345678', config.SECRETKEY),
        issuerBankId: 105,
        transactionType: 1,
        paymentReference: '987654321001',
        amount: 3500,
      },
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.transferSearchList.length, 1);
    assert.strictEqual(r.json.transferSearchList[0].paymentReference, '987654321001');
  });

  if (server) {
    resetState();
    server.close();
  } else {
    await fetch(`${baseUrl}/sim/reset`, { method: 'POST' });
  }
  console.log(`\nTodas las pruebas pasaron correctamente (${passed}/${passed}).\n`);
}

run();
