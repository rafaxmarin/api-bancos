import { jsonResponse } from '../../src/next-helpers';
const config = require('../../src/config');

export const dynamic = 'force-dynamic';

export async function GET() {
  return jsonResponse({
    status: 'ok',
    service: 'simulador-banco-mercantil-nextjs',
    storage: config.STORAGE_MODE,
  });
}
