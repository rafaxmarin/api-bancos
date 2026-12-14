import { NextResponse } from 'next/server';

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-IBM-Client-ID',
};

export function jsonResponse(data, status = 200) {
  return NextResponse.json(data, { status, headers: CORS_HEADERS });
}

export function optionsResponse() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function runMercantilHandler(request, handlerFn) {
  try {
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const clientId = request.headers.get('x-ibm-client-id');
    const result = await handlerFn(body, clientId);
    return jsonResponse(result.body, result.status);
  } catch (err) {
    return jsonResponse(
      {
        error_list: [{ error_code: '5000', description: err.message || 'Error interno del simulador' }],
      },
      500
    );
  }
}
