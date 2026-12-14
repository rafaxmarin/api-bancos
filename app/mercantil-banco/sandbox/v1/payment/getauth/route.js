import { runMercantilHandler, optionsResponse } from '../../../../../../src/next-helpers';
const { handleGetAuth } = require('../../../../../../src/mercantil-service');

export const dynamic = 'force-dynamic';
export const OPTIONS = () => optionsResponse();
export const POST = (req) => runMercantilHandler(req, handleGetAuth);
