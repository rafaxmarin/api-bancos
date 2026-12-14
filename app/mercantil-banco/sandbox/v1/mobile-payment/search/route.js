import { runMercantilHandler, optionsResponse } from '../../../../../../src/next-helpers';
const { handleC2pSearch } = require('../../../../../../src/mercantil-service');

export const dynamic = 'force-dynamic';
export const OPTIONS = () => optionsResponse();
export const POST = (req) => runMercantilHandler(req, handleC2pSearch);
