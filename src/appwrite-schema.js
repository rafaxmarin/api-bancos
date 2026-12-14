/**
 * Esquema de colecciones/tablas, atributos e índices para Appwrite.
 */
const COLLECTIONS = {
  MERCHANTS: 'merchants',
  CUSTOMERS: 'customers',
  ACCOUNTS: 'accounts',
  CARDS: 'cards',
  OTPS: 'otps',
  C2P_TRANSACTIONS: 'c2p_transactions',
  CARD_TRANSACTIONS: 'card_transactions',
  TRANSFERS: 'transfers',
};

const SCHEMA = [
  {
    id: COLLECTIONS.MERCHANTS,
    name: 'Merchants',
    attributes: [
      { key: 'merchantId', type: 'string', size: 64, required: true },
      { key: 'integratorId', type: 'string', size: 64, required: true },
      { key: 'terminalId', type: 'string', size: 64, required: true },
      { key: 'clientId', type: 'string', size: 128, required: true },
      { key: 'name', type: 'string', size: 150, required: true },
      { key: 'rif', type: 'string', size: 32, required: true },
      { key: 'phoneNumber', type: 'string', size: 32, required: true },
      { key: 'accountNumber', type: 'string', size: 32, required: true },
      { key: 'balance', type: 'float', required: true },
      { key: 'currency', type: 'string', size: 10, required: true },
    ],
    indexes: [
      { key: 'idx_merchantId', type: 'unique', attributes: ['merchantId'] },
    ],
  },
  {
    id: COLLECTIONS.CUSTOMERS,
    name: 'Customers',
    attributes: [
      { key: 'customerId', type: 'string', size: 32, required: true },
      { key: 'name', type: 'string', size: 150, required: true },
      { key: 'phoneNumber', type: 'string', size: 32, required: true },
      { key: 'bankId', type: 'integer', required: true },
    ],
    indexes: [
      { key: 'idx_customerId', type: 'unique', attributes: ['customerId'] },
      { key: 'idx_phoneNumber', type: 'key', attributes: ['phoneNumber'] },
    ],
  },
  {
    id: COLLECTIONS.ACCOUNTS,
    name: 'Accounts',
    attributes: [
      { key: 'accountNumber', type: 'string', size: 32, required: true },
      { key: 'customerId', type: 'string', size: 32, required: true },
      { key: 'accountType', type: 'string', size: 8, required: true },
      { key: 'balance', type: 'float', required: true },
      { key: 'currency', type: 'string', size: 10, required: true },
    ],
    indexes: [
      { key: 'idx_accountNumber', type: 'unique', attributes: ['accountNumber'] },
      { key: 'idx_acc_customerId', type: 'key', attributes: ['customerId'] },
    ],
  },
  {
    id: COLLECTIONS.CARDS,
    name: 'Cards',
    attributes: [
      { key: 'cardNumber', type: 'string', size: 32, required: true },
      { key: 'type', type: 'string', size: 10, required: true },
      { key: 'customerId', type: 'string', size: 32, required: true },
      { key: 'accountType', type: 'string', size: 8, required: false },
      { key: 'expirationDate', type: 'string', size: 16, required: true },
      { key: 'cvv', type: 'string', size: 8, required: true },
      { key: 'creditLimit', type: 'float', required: false },
      { key: 'availableCredit', type: 'float', required: false },
      { key: 'status', type: 'string', size: 24, required: true },
      { key: 'label', type: 'string', size: 200, required: false },
    ],
    indexes: [
      { key: 'idx_cardNumber', type: 'unique', attributes: ['cardNumber'] },
      { key: 'idx_card_customerId', type: 'key', attributes: ['customerId'] },
    ],
  },
  {
    id: COLLECTIONS.OTPS,
    name: 'OTPs',
    attributes: [
      { key: 'channel', type: 'string', size: 16, required: true },
      { key: 'code', type: 'string', size: 16, required: true },
      { key: 'customerId', type: 'string', size: 32, required: true },
      { key: 'customerName', type: 'string', size: 150, required: false },
      { key: 'phoneNumber', type: 'string', size: 32, required: false },
      { key: 'cardNumber', type: 'string', size: 32, required: false },
      { key: 'createdAt', type: 'string', size: 32, required: true },
      { key: 'expiresAt', type: 'integer', required: true },
      { key: 'used', type: 'boolean', required: true },
      { key: 'usedAt', type: 'string', size: 32, required: false },
    ],
    indexes: [
      { key: 'idx_otp_code', type: 'key', attributes: ['code'] },
      { key: 'idx_otp_customerId', type: 'key', attributes: ['customerId'] },
    ],
  },
  {
    id: COLLECTIONS.C2P_TRANSACTIONS,
    name: 'C2P Transactions',
    attributes: [
      { key: 'payment_reference', type: 'string', size: 32, required: true },
      { key: 'related_reference', type: 'string', size: 32, required: false },
      { key: 'invoice_number', type: 'string', size: 64, required: false },
      { key: 'trx_type', type: 'string', size: 24, required: true },
      { key: 'payment_method', type: 'string', size: 16, required: true },
      { key: 'trx_status', type: 'string', size: 24, required: true },
      { key: 'currency', type: 'string', size: 10, required: true },
      { key: 'amount', type: 'float', required: true },
      { key: 'destination_bank_id', type: 'integer', required: true },
      { key: 'destination_id', type: 'string', size: 32, required: true },
      { key: 'destination_mobile_number', type: 'string', size: 32, required: true },
      { key: 'origin_mobile_number', type: 'string', size: 32, required: true },
      { key: 'processing_date', type: 'string', size: 32, required: true },
      { key: 'trx_date', type: 'string', size: 16, required: true },
      { key: 'annulled', type: 'boolean', required: true },
    ],
    indexes: [
      { key: 'idx_c2p_ref', type: 'unique', attributes: ['payment_reference'] },
      { key: 'idx_c2p_date', type: 'key', attributes: ['trx_date'] },
    ],
  },
  {
    id: COLLECTIONS.CARD_TRANSACTIONS,
    name: 'Card Transactions',
    attributes: [
      { key: 'payment_reference', type: 'string', size: 32, required: true },
      { key: 'authorization_code', type: 'string', size: 16, required: true },
      { key: 'invoice_number', type: 'string', size: 64, required: false },
      { key: 'trx_type', type: 'string', size: 24, required: true },
      { key: 'payment_method', type: 'string', size: 16, required: true },
      { key: 'trx_status', type: 'string', size: 24, required: true },
      { key: 'currency', type: 'string', size: 10, required: true },
      { key: 'amount', type: 'float', required: true },
      { key: 'customer_id', type: 'string', size: 32, required: true },
      { key: 'card_number_masked', type: 'string', size: 32, required: true },
      { key: 'processing_date', type: 'string', size: 32, required: true },
      { key: 'trx_date', type: 'string', size: 16, required: true },
    ],
    indexes: [
      { key: 'idx_card_ref', type: 'unique', attributes: ['payment_reference'] },
      { key: 'idx_card_invoice', type: 'key', attributes: ['invoice_number'] },
    ],
  },
  {
    id: COLLECTIONS.TRANSFERS,
    name: 'Transfers',
    attributes: [
      { key: 'paymentReference', type: 'string', size: 32, required: true },
      { key: 'account', type: 'string', size: 32, required: true },
      { key: 'issuerCustomerId', type: 'string', size: 32, required: true },
      { key: 'issuerBankId', type: 'integer', required: true },
      { key: 'transactionType', type: 'integer', required: true },
      { key: 'trxDate', type: 'string', size: 16, required: true },
      { key: 'amount', type: 'float', required: true },
      { key: 'currency', type: 'string', size: 10, required: true },
      { key: 'status', type: 'string', size: 24, required: true },
      { key: 'concept', type: 'string', size: 255, required: false },
    ],
    indexes: [
      { key: 'idx_transfer_ref', type: 'unique', attributes: ['paymentReference'] },
      { key: 'idx_transfer_date', type: 'key', attributes: ['trxDate'] },
    ],
  },
];

module.exports = {
  COLLECTIONS,
  SCHEMA,
};
