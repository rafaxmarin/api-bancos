# Simulador Local — API Banco Mercantil

Simulador local de las APIs de **Portal de API Mercantil**, compatible con [apimercantil/api-playground](https://github.com/apimercantil/api-playground), incluyendo cifrado **AES-128-ECB** (SHA-256 primeros 16 bytes -> Base64), validación de `X-IBM-Client-ID`, generación y consumo real de claves **OTP (SCP / GetAuth)**, datos de prueba precargados, persistencia opcional en JSON local (`data/db.json`) y panel web interactivo.

## Inicio rápido

```bash
# Con Bun
bun install
bun run start

# O con Node.js
npm install
npm start
```

Luego abre el panel web en: **http://127.0.0.1:4000**

Para ejecutar la batería de pruebas automáticas:

```bash
bun run test
# o: npm test
```

## Endpoints simulados

Base URL compatible con `api-playground`:
`http://127.0.0.1:4000/mercantil-banco/sandbox/v1`

| Flujo | Método y Ruta | Descripción |
|---|---|---|
| **SCP** | `POST /mobile-payment/scp` | Genera clave OTP de 8 dígitos para Pago Móvil C2P (visible en consola y bandeja SMS) |
| **C2P** | `POST /payment/c2p` | Ejecuta `compra` (valida OTP), `vuelto` (P2P) o `anulacion` (reversa compra) |
| **Search C2P** | `POST /mobile-payment/search` | Busca transacciones C2P |
| **GetAuth** | `POST /payment/getauth` | Genera clave OTP de 8 dígitos para pagos con Tarjeta de Débito (TDD) |
| **TDD / TDC** | `POST /payment/pay` | Procesa compras con Tarjeta de Débito (`tdd`) o Crédito (`tdc`) |
| **TD Search** | `POST /payment/search` | Busca transacciones de tarjetas |
| **Transfer Search** | `POST /payment/transfer-search` | Busca transferencias bancarias |

## Datos de prueba precargados

- **Credenciales por defecto (`.env`):**
  - `MERCHANTID=123456`
  - `CLIENTID=mercantil-sim-client-id`
  - `SECRETKEY=mercantil-sim-secret-key-2026`
  - `INTEGRATORID=31`
  - `TERMINALID=abcde`
  - `PHONE_NUMBER=584141234567`
- **Clientes:**
  - `V12345678` (María Pérez) — Tel: `584142223344` — CC Bs. 50.000 / CA Bs. 4.500
  - `V87654321` (Carlos Rodríguez) — Tel: `584245556677` — CC Bs. 120
  - `V11223344` (Ana Gómez) — Tel: `584129998877` — CA Bs. 10 (para probar fondos insuficientes)
- **Tarjetas:**
  - TDD Activa: `5012345678901234` · Venc `2029/12` · CVV `123` (`V12345678`)
  - TDC Activa: `4532123456789012` · Venc `2029/10` · CVV `456` (`V12345678`, disp. Bs. 42.000)
  - TDC Límite bajo: `5412345678909999` · Venc `2029/08` · CVV `789` (`V87654321`, disp. Bs. 50)
  - TDC Vencida: `4532000000000000` · Venc `2022/01` · CVV `321` (`V11223344`, rechaza con código `2002`)
- **OTP:** Al llamar a `SCP` o `GetAuth` se genera un OTP real de 8 dígitos (expira en 5 min y es de un solo uso). Si `ALLOW_WILDCARD_OTP=true`, también se acepta `00001111` para pruebas rápidas.

## Conectar con `apimercantil/api-playground`

1. En el `.env` de cualquiera de los ejemplos de `api-playground`, coloca las mismas credenciales del `.env` de este simulador.
2. En el módulo `modules/*.js`, reemplaza `https://apimbu.mercantilbanco.com` por `http://127.0.0.1:4000`.
3. Cambia `STORAGE_MODE=memory` en `.env` si prefieres no guardar el estado en `data/db.json`.
