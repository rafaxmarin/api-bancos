const path = require('path');
const express = require('express');
const config = require('./config');
const mercantilRoutes = require('./routes/mercantil');
const simRoutes = require('./routes/sim');
const { getState } = require('./store');

function createApp() {
  const app = express();

  app.use(express.json());
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, X-IBM-Client-ID');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // Panel web del simulador
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Endpoints de administración/utilidades del simulador
  app.use('/sim', simRoutes);

  // Endpoints compatibles 100% con apimercantil/api-playground
  app.use('/mercantil-banco/sandbox/v1', mercantilRoutes);
  // Alias corto por comodidad
  app.use('/v1', mercantilRoutes);

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'simulador-banco-mercantil', storage: config.STORAGE_MODE });
  });

  return app;
}

if (require.main === module) {
  getState();
  const app = createApp();
  app.listen(config.PORT, config.HOST, () => {
    console.log('==============================================================');
    console.log('  Simulador Local - API Banco Mercantil');
    console.log('==============================================================');
    console.log(`  Panel Web : http://${config.HOST}:${config.PORT}`);
    console.log(`  Base API  : http://${config.HOST}:${config.PORT}/mercantil-banco/sandbox/v1`);
    console.log(`  Persistencia: ${config.STORAGE_MODE} ${config.STORAGE_MODE === 'json' ? '(data/db.json)' : '(RAM)'}`);
    console.log(`  Client ID : ${config.CLIENTID}`);
    console.log(`  Merchant  : ${config.MERCHANTID}`);
    console.log('==============================================================');
  });
}

module.exports = { createApp };
