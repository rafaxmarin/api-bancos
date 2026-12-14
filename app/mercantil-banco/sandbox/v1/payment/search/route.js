import { runMercantilHandler, optionsResponse } from '../../../../../../src/next-helpers';
const { handleCardSearch } = require('../../../../../../src/mercantil-service');

export const dynamic = 'force-dynamic';
export const OPTIONS = () => optionsResponse();
export const POST = (req) => runMercantilHandler(req, handleCardSearch);
