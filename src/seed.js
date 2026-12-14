const config = require('./config');

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function nowMercantilFormat() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function createSeedData() {
  const today = todayISO();
  const now = nowMercantilFormat();

  return {
    merchant: {
      merchantId: config.MERCHANTID,
      integratorId: config.INTEGRATORID,
      terminalId: config.TERMINALID,
      clientId: config.CLIENTID,
      name: 'Comercio Demo Mercantil C.A.',
      rif: 'J123456789',
      phoneNumber: config.PHONE_NUMBER,
      accountNumber: '01050011223344556677',
      balance: 25000.0,
      currency: 'ves',
    },
    customers: [
      {
        customerId: 'V12345678',
        name: 'María Pérez',
        phoneNumber: '584142223344',
        bankId: 105,
        accounts: [
          { accountNumber: '01050001000011112222', accountType: 'CC', balance: 50000.0, currency: 'ves' },
          { accountNumber: '01050001000011113333', accountType: 'CA', balance: 4500.0, currency: 'ves' },
        ],
      },
      {
        customerId: 'V87654321',
        name: 'Carlos Rodríguez',
        phoneNumber: '584245556677',
        bankId: 105,
        accounts: [
          { accountNumber: '01050002000044445555', accountType: 'CC', balance: 120.0, currency: 'ves' },
        ],
      },
      {
        customerId: 'V11223344',
        name: 'Ana Gómez (Saldo bajo)',
        phoneNumber: '584129998877',
        bankId: 105,
        accounts: [
          { accountNumber: '01050003000077778888', accountType: 'CA', balance: 10.0, currency: 'ves' },
        ],
      },
      {
        customerId: 'V20304050',
        name: 'Luis Martínez',
        phoneNumber: '584147778899',
        bankId: 105,
        accounts: [
          { accountNumber: '01050004000099990000', accountType: 'CC', balance: 200000.0, currency: 'ves' },
        ],
      },
    ],
    cards: [
      {
        cardNumber: '5012345678901234',
        type: 'tdd',
        customerId: 'V12345678',
        accountType: 'CC',
        expirationDate: '2029/12',
        cvv: '123',
        status: 'active',
        label: 'TDD Activa (María Pérez - CC Bs. 50.000)',
      },
      {
        cardNumber: '5012345678905678',
        type: 'tdd',
        customerId: 'V20304050',
        accountType: 'CC',
        expirationDate: '2030/12',
        cvv: '456',
        status: 'active',
        label: 'TDD Activa (Luis Martínez - CC Bs. 200.000)',
      },
      {
        cardNumber: '4532123456789012',
        type: 'tdc',
        customerId: 'V12345678',
        expirationDate: '2029/10',
        cvv: '456',
        creditLimit: 50000.0,
        availableCredit: 42000.0,
        status: 'active',
        label: 'TDC Visa Activa (María Pérez - Disp. Bs. 42.000)',
      },
      {
        cardNumber: '5412345678909999',
        type: 'tdc',
        customerId: 'V87654321',
        expirationDate: '2029/08',
        cvv: '789',
        creditLimit: 500.0,
        availableCredit: 50.0,
        status: 'active',
        label: 'TDC MasterCard Límite Bajo (Disp. Bs. 50)',
      },
      {
        cardNumber: '4532000000000000',
        type: 'tdc',
        customerId: 'V11223344',
        expirationDate: '2022/01',
        cvv: '321',
        creditLimit: 10000.0,
        availableCredit: 10000.0,
        status: 'expired',
        label: 'TDC Vencida (para probar rechazos)',
      },
    ],
    otps: [],
    c2pTransactions: [
      {
        payment_reference: '000010000001',
        invoice_number: '100001',
        trx_type: 'compra',
        payment_method: 'c2p',
        trx_status: 'approved',
        currency: 'ves',
        amount: 250.0,
        destination_bank_id: 105,
        destination_id: 'V12345678',
        destination_mobile_number: '584142223344',
        origin_mobile_number: config.PHONE_NUMBER,
        processing_date: now,
        trx_date: today,
        annulled: false,
      },
    ],
    cardTransactions: [
      {
        payment_reference: '000020000001',
        authorization_code: '654321',
        invoice_number: '200001',
        trx_type: 'compra',
        payment_method: 'tdc',
        trx_status: 'approved',
        currency: 'ves',
        amount: 1200.0,
        customer_id: 'V12345678',
        card_number_masked: '453212******9012',
        processing_date: now,
        trx_date: today,
      },
    ],
    transfers: [
      {
        paymentReference: '987654321001',
        account: '01050011223344556677',
        issuerCustomerId: 'V12345678',
        issuerBankId: 105,
        transactionType: 1,
        trxDate: today,
        amount: 3500.0,
        currency: 'ves',
        status: 'approved',
        concept: 'Pago de factura #3001',
      },
      {
        paymentReference: '987654321002',
        account: '01050011223344556677',
        issuerCustomerId: 'V87654321',
        issuerBankId: 134,
        transactionType: 1,
        trxDate: today,
        amount: 850.5,
        currency: 'ves',
        status: 'approved',
        concept: 'Transferencia interbancaria demo',
      },
    ],
  };
}

module.exports = {
  createSeedData,
  todayISO,
  nowMercantilFormat,
};
