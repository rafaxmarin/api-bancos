import { runMercantilHandler, optionsResponse, jsonResponse } from '../../../src/next-helpers';
const service = require('../../../src/mercantil-service');

export const dynamic = 'force-dynamic';
export const OPTIONS = () => optionsResponse();

const ROUTES = {
  'payment/getauth': service.handleGetAuth,
  'payment/pay': service.handleCardPay,
  'payment/search': service.handleCardSearch,
  'mobile-payment/scp': service.handleScp,
  'payment/c2p': service.handleC2p,
  'mobile-payment/search': service.handleC2pSearch,
  'payment/transfer-search': service.handleTransferSearch,
};

export async function POST(req, context) {
  const params = await context.params;
  const key = (params.slug || []).join('/');
  const handler = ROUTES[key];
  if (!handler) {
    return jsonResponse({ error: `Ruta /v1/${key} no encontrada.` }, 404);
  }
  return runMercantilHandler(req, handler);
}
