import { runMercantilHandler, optionsResponse } from '../../../../../../src/next-helpers';
const { handleScp } = require('../../../../../../src/mercantil-service');

export const dynamic = 'force-dynamic';
export const OPTIONS = () => optionsResponse();
export const POST = (req) => runMercantilHandler(req, handleScp);
