const { Client, Databases, Query } = require('node-appwrite');
const config = require('./config');
const { COLLECTIONS } = require('./appwrite-schema');
const { createSeedData } = require('./seed');

let cachedDb = null;

function getDb() {
  if (cachedDb) return cachedDb;
  if (!config.APPWRITE_PROJECT_ID || !config.APPWRITE_API_KEY) {
    throw new Error('Faltan APPWRITE_PROJECT_ID o APPWRITE_API_KEY para usar STORAGE_MODE=appwrite.');
  }
  const client = new Client()
    .setEndpoint(config.APPWRITE_ENDPOINT)
    .setProject(config.APPWRITE_PROJECT_ID)
    .setKey(config.APPWRITE_API_KEY);

  cachedDb = new Databases(client);
  return cachedDb;
}

function stripMeta(doc) {
  const out = {};
  for (const [k, v] of Object.entries(doc)) {
    if (!k.startsWith('$') && v !== null && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

async function listAll(collectionId) {
  const db = getDb();
  const res = await db.listDocuments(config.APPWRITE_DATABASE_ID, collectionId, [
    Query.limit(100),
    Query.orderDesc('$createdAt'),
  ]);
  return (res.documents || []).map(stripMeta);
}

async function loadStateFromAppwrite() {
  const results = {};
  const collections = [
    ['merchants', COLLECTIONS.MERCHANTS],
    ['customersRaw', COLLECTIONS.CUSTOMERS],
    ['accountsRaw', COLLECTIONS.ACCOUNTS],
    ['cards', COLLECTIONS.CARDS],
    ['otps', COLLECTIONS.OTPS],
    ['c2pTransactions', COLLECTIONS.C2P_TRANSACTIONS],
    ['cardTransactions', COLLECTIONS.CARD_TRANSACTIONS],
    ['transfers', COLLECTIONS.TRANSFERS],
  ];

  await runWithConcurrency(
    collections.map(([key, colId]) => async () => {
      results[key] = await listAll(colId);
    }),
    3
  );

  const {
    merchants = [],
    customersRaw = [],
    accountsRaw = [],
    cards = [],
    otps = [],
    c2pTransactions = [],
    cardTransactions = [],
    transfers = [],
  } = results;

  const seed = createSeedData();
  const merchant = merchants[0] || seed.merchant;

  const customers = customersRaw.map((c) => ({
    ...c,
    accounts: accountsRaw
      .filter((a) => a.customerId === c.customerId)
      .map(({ customerId, ...acc }) => acc),
  }));

  return {
    merchant,
    customers: customers.length ? customers : seed.customers,
    cards: cards.length ? cards : seed.cards,
    otps,
    c2pTransactions,
    cardTransactions,
    transfers,
  };
}

function cleanDoc(obj, allowedKeys) {
  const doc = {};
  for (const k of allowedKeys) {
    if (obj[k] !== undefined && obj[k] !== null) {
      doc[k] = obj[k];
    }
  }
  return doc;
}

async function runWithConcurrency(taskFns, concurrency = 4) {
  let idx = 0;
  async function worker() {
    while (idx < taskFns.length) {
      const current = idx++;
      await taskFns[current]();
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, taskFns.length) }, () => worker());
  await Promise.all(workers);
}

async function saveStateToAppwrite(state) {
  const db = getDb();
  const dbId = config.APPWRITE_DATABASE_ID;
  const tasks = [];

  // Merchant
  tasks.push(() =>
    db.upsertDocument(
      dbId,
      COLLECTIONS.MERCHANTS,
      `merchant_${state.merchant.merchantId}`,
      cleanDoc(state.merchant, [
        'merchantId', 'integratorId', 'terminalId', 'clientId',
        'name', 'rif', 'phoneNumber', 'accountNumber', 'balance', 'currency',
      ])
    )
  );

  // Customers & Accounts
  for (const c of state.customers) {
    tasks.push(() =>
      db.upsertDocument(
        dbId,
        COLLECTIONS.CUSTOMERS,
        `cust_${c.customerId}`,
        cleanDoc(c, ['customerId', 'name', 'phoneNumber', 'bankId'])
      )
    );
    for (const acc of c.accounts || []) {
      tasks.push(() =>
        db.upsertDocument(
          dbId,
          COLLECTIONS.ACCOUNTS,
          `acc_${acc.accountNumber}`,
          cleanDoc({ ...acc, customerId: c.customerId }, [
            'accountNumber', 'customerId', 'accountType', 'balance', 'currency',
          ])
        )
      );
    }
  }

  // Cards
  for (const card of state.cards) {
    tasks.push(() =>
      db.upsertDocument(
        dbId,
        COLLECTIONS.CARDS,
        `card_${card.cardNumber}`,
        cleanDoc(card, [
          'cardNumber', 'type', 'customerId', 'accountType', 'expirationDate',
          'cvv', 'creditLimit', 'availableCredit', 'status', 'label',
        ])
      )
    );
  }

  // OTPs (últimos 20)
  for (const otp of (state.otps || []).slice(0, 20)) {
    const docId = String(otp.id || `otp_${otp.code}_${otp.customerId}`).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 36);
    tasks.push(() =>
      db.upsertDocument(
        dbId,
        COLLECTIONS.OTPS,
        docId,
        cleanDoc(otp, [
          'channel', 'code', 'customerId', 'customerName', 'phoneNumber',
          'cardNumber', 'createdAt', 'expiresAt', 'used', 'usedAt',
        ])
      )
    );
  }

  // C2P Transactions (últimas 30)
  for (const t of (state.c2pTransactions || []).slice(0, 30)) {
    tasks.push(() =>
      db.upsertDocument(
        dbId,
        COLLECTIONS.C2P_TRANSACTIONS,
        `c2p_${t.payment_reference}`.slice(0, 36),
        cleanDoc(t, [
          'payment_reference', 'related_reference', 'invoice_number', 'trx_type',
          'payment_method', 'trx_status', 'currency', 'amount', 'destination_bank_id',
          'destination_id', 'destination_mobile_number', 'origin_mobile_number',
          'processing_date', 'trx_date', 'annulled',
        ])
      )
    );
  }

  // Card Transactions (últimas 30)
  for (const t of (state.cardTransactions || []).slice(0, 30)) {
    tasks.push(() =>
      db.upsertDocument(
        dbId,
        COLLECTIONS.CARD_TRANSACTIONS,
        `cardtrx_${t.payment_reference}`.slice(0, 36),
        cleanDoc(t, [
          'payment_reference', 'authorization_code', 'invoice_number', 'trx_type',
          'payment_method', 'trx_status', 'currency', 'amount', 'customer_id',
          'card_number_masked', 'processing_date', 'trx_date',
        ])
      )
    );
  }

  // Transfers (últimas 30)
  for (const t of (state.transfers || []).slice(0, 30)) {
    tasks.push(() =>
      db.upsertDocument(
        dbId,
        COLLECTIONS.TRANSFERS,
        `trx_${t.paymentReference}`.slice(0, 36),
        cleanDoc(t, [
          'paymentReference', 'account', 'issuerCustomerId', 'issuerBankId',
          'transactionType', 'trxDate', 'amount', 'currency', 'status', 'concept',
        ])
      )
    );
  }

  await runWithConcurrency(tasks, 4);
}

async function clearCollection(collectionId) {
  const db = getDb();
  const res = await db.listDocuments(config.APPWRITE_DATABASE_ID, collectionId, [Query.limit(100)]);
  await Promise.all(
    (res.documents || []).map((d) => db.deleteDocument(config.APPWRITE_DATABASE_ID, collectionId, d.$id))
  );
}

async function resetAppwriteState() {
  await Promise.all([
    clearCollection(COLLECTIONS.OTPS),
    clearCollection(COLLECTIONS.C2P_TRANSACTIONS),
    clearCollection(COLLECTIONS.CARD_TRANSACTIONS),
    clearCollection(COLLECTIONS.TRANSFERS),
  ]);
  const seed = createSeedData();
  await saveStateToAppwrite(seed);
  return seed;
}

module.exports = {
  loadStateFromAppwrite,
  saveStateToAppwrite,
  resetAppwriteState,
};
