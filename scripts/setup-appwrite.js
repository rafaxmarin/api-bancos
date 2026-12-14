#!/usr/bin/env node
require('dotenv').config();
const { Client, Databases } = require('node-appwrite');
const { SCHEMA, COLLECTIONS } = require('../src/appwrite-schema');
const { createSeedData } = require('../src/seed');

const ENDPOINT = process.env.APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1';
const PROJECT_ID = process.env.APPWRITE_PROJECT_ID;
const API_KEY = process.env.APPWRITE_API_KEY;
let DATABASE_ID = process.env.APPWRITE_DATABASE_ID || 'cuentas_prueba';
const DATABASE_NAME = process.env.APPWRITE_DATABASE_NAME || 'cuentas_prueba';

const NO_SEED = process.argv.includes('--no-seed');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function getDatabasesClient() {
  if (!PROJECT_ID || !API_KEY) {
    console.error('\n[ERROR] Faltan variables en .env:');
    console.error('  APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1');
    console.error('  APPWRITE_PROJECT_ID=tu_project_id');
    console.error('  APPWRITE_API_KEY=tu_api_key_con_permisos_databases');
    console.error('  APPWRITE_DATABASE_ID=tu_database_id\n');
    process.exit(1);
  }

  const client = new Client()
    .setEndpoint(ENDPOINT)
    .setProject(PROJECT_ID)
    .setKey(API_KEY);

  return new Databases(client);
}

async function ensureDatabase(databases) {
  try {
    await databases.get(DATABASE_ID);
    console.log(`[OK] Base de datos existente por ID: ${DATABASE_ID}`);
    return;
  } catch (err) {
    if (err.code !== 404) throw err;
  }

  // Buscar por nombre en las bases de datos existentes
  const list = await databases.list();
  const byName = (list.databases || []).find(
    (d) => d.$id === DATABASE_ID || d.name.toLowerCase() === DATABASE_NAME.toLowerCase() || d.name.toLowerCase() === DATABASE_ID.toLowerCase()
  );

  if (byName) {
    DATABASE_ID = byName.$id;
    console.log(`[OK] Base de datos encontrada por nombre "${byName.name}" -> ID real: ${DATABASE_ID}`);
    return;
  }

  await databases.create(DATABASE_ID, DATABASE_NAME);
  console.log(`[CREATED] Base de datos creada: ${DATABASE_ID} (${DATABASE_NAME})`);
}

async function ensureCollection(databases, col) {
  try {
    await databases.getCollection(DATABASE_ID, col.id);
    console.log(`\n[OK] Colección existente: ${col.id}`);
  } catch (err) {
    if (err.code === 404) {
      await databases.createCollection(DATABASE_ID, col.id, col.name);
      console.log(`\n[CREATED] Colección creada: ${col.id} (${col.name})`);
    } else {
      throw err;
    }
  }
}

async function ensureAttribute(databases, collectionId, attr) {
  try {
    if (attr.type === 'string') {
      await databases.createStringAttribute(
        DATABASE_ID,
        collectionId,
        attr.key,
        attr.size || 255,
        Boolean(attr.required)
      );
    } else if (attr.type === 'float') {
      await databases.createFloatAttribute(
        DATABASE_ID,
        collectionId,
        attr.key,
        Boolean(attr.required)
      );
    } else if (attr.type === 'integer') {
      await databases.createIntegerAttribute(
        DATABASE_ID,
        collectionId,
        attr.key,
        Boolean(attr.required)
      );
    } else if (attr.type === 'boolean') {
      await databases.createBooleanAttribute(
        DATABASE_ID,
        collectionId,
        attr.key,
        Boolean(attr.required)
      );
    } else {
      throw new Error(`Tipo de atributo no soportado: ${attr.type}`);
    }
    console.log(`  + Atributo creado: ${attr.key} (${attr.type})`);
  } catch (err) {
    if (err.code === 409) {
      console.log(`  = Atributo ya existe: ${attr.key}`);
    } else {
      throw err;
    }
  }
}

async function waitForAttributesAvailable(databases, collectionId, expectedKeys) {
  const maxAttempts = 40;
  for (let i = 0; i < maxAttempts; i++) {
    const res = await databases.listAttributes(DATABASE_ID, collectionId);
    const attrs = res.attributes || [];
    const pending = expectedKeys.filter((k) => {
      const found = attrs.find((a) => a.key === k);
      return !found || found.status !== 'available';
    });

    const failed = attrs.find((a) => a.status === 'failed');
    if (failed) {
      throw new Error(`El atributo "${failed.key}" en "${collectionId}" falló al crearse: ${failed.error || 'error desconocido'}`);
    }

    if (pending.length === 0) {
      return;
    }
    await sleep(1000);
  }
  throw new Error(`Tiempo de espera agotado esperando atributos en ${collectionId}`);
}

async function ensureIndex(databases, collectionId, idx) {
  try {
    await databases.createIndex(
      DATABASE_ID,
      collectionId,
      idx.key,
      idx.type,
      idx.attributes
    );
    console.log(`  + Índice creado: ${idx.key} (${idx.type} sobre [${idx.attributes.join(', ')}])`);
  } catch (err) {
    if (err.code === 409) {
      console.log(`  = Índice ya existe: ${idx.key}`);
    } else {
      throw err;
    }
  }
}

async function seedDatabase(databases) {
  console.log('\n==============================================================');
  console.log('  Cargando datos iniciales (seed) en Appwrite...');
  console.log('==============================================================');

  const seed = createSeedData();

  // 1. Merchant
  await databases.upsertDocument(
    DATABASE_ID,
    COLLECTIONS.MERCHANTS,
    `merchant_${seed.merchant.merchantId}`,
    seed.merchant
  );
  console.log(`  [SEED] Merchant: ${seed.merchant.name} (Bs. ${seed.merchant.balance})`);

  // 2. Customers & Accounts
  for (const c of seed.customers) {
    const { accounts, ...customerDoc } = c;
    await databases.upsertDocument(
      DATABASE_ID,
      COLLECTIONS.CUSTOMERS,
      `cust_${c.customerId}`,
      customerDoc
    );
    for (const acc of accounts) {
      await databases.upsertDocument(
        DATABASE_ID,
        COLLECTIONS.ACCOUNTS,
        `acc_${acc.accountNumber}`,
        { ...acc, customerId: c.customerId }
      );
    }
  }
  console.log(`  [SEED] Clientes: ${seed.customers.length} y sus cuentas CC/CA`);

  // 3. Cards
  for (const card of seed.cards) {
    await databases.upsertDocument(
      DATABASE_ID,
      COLLECTIONS.CARDS,
      `card_${card.cardNumber}`,
      card
    );
  }
  console.log(`  [SEED] Tarjetas: ${seed.cards.length}`);

  // 4. C2P Transactions
  for (const t of seed.c2pTransactions) {
    const doc = { ...t };
    if (doc.related_reference === undefined) delete doc.related_reference;
    await databases.upsertDocument(
      DATABASE_ID,
      COLLECTIONS.C2P_TRANSACTIONS,
      `c2p_${t.payment_reference}`,
      doc
    );
  }
  console.log(`  [SEED] Transacciones C2P: ${seed.c2pTransactions.length}`);

  // 5. Card Transactions
  for (const t of seed.cardTransactions) {
    await databases.upsertDocument(
      DATABASE_ID,
      COLLECTIONS.CARD_TRANSACTIONS,
      `cardtrx_${t.payment_reference}`,
      t
    );
  }
  console.log(`  [SEED] Transacciones de tarjetas: ${seed.cardTransactions.length}`);

  // 6. Transfers
  for (const t of seed.transfers) {
    await databases.upsertDocument(
      DATABASE_ID,
      COLLECTIONS.TRANSFERS,
      `trx_${t.paymentReference}`,
      t
    );
  }
  console.log(`  [SEED] Transferencias: ${seed.transfers.length}`);
}

async function main() {
  const databases = getDatabasesClient();

  console.log('==============================================================');
  console.log('  Configuración de Tablas/Colecciones en Appwrite');
  console.log('==============================================================');
  console.log(`  Endpoint : ${ENDPOINT}`);
  console.log(`  Project  : ${PROJECT_ID}`);
  console.log(`  Database : ${DATABASE_ID}`);

  await ensureDatabase(databases);

  for (const col of SCHEMA) {
    await ensureCollection(databases, col);
    for (const attr of col.attributes) {
      await ensureAttribute(databases, col.id, attr);
    }
    console.log(`  ... esperando a que los atributos de ${col.id} estén disponibles`);
    await waitForAttributesAvailable(
      databases,
      col.id,
      col.attributes.map((a) => a.key)
    );
    for (const idx of col.indexes || []) {
      await ensureIndex(databases, col.id, idx);
    }
  }

  if (!NO_SEED) {
    await seedDatabase(databases);
  } else {
    console.log('\n[INFO] --no-seed activado, se omitió la carga de datos de prueba.');
  }

  console.log('\n[LISTO] Todas las colecciones, atributos, índices y datos quedaron creados en Appwrite.\n');
}

main().catch((err) => {
  console.error('\n[ERROR] Falló la configuración de Appwrite:', err.message || err);
  if (err.response) {
    console.error('Detalle:', err.response);
  }
  process.exit(1);
});
