const fs = require('fs');
const path = require('path');
const config = require('./config');
const { createSeedData } = require('./seed');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

let state = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadState() {
  if (config.STORAGE_MODE === 'memory') {
    state = createSeedData();
    return state;
  }

  ensureDir();
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      state = JSON.parse(raw);
      return state;
    } catch (err) {
      console.warn('[Store] Error leyendo data/db.json, regenerando seed:', err.message);
    }
  }

  state = createSeedData();
  saveState();
  return state;
}

function saveState() {
  if (config.STORAGE_MODE === 'memory') return;
  ensureDir();
  fs.writeFileSync(DB_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function getState() {
  if (!state) loadState();
  return state;
}

function resetState() {
  state = createSeedData();
  saveState();
  return state;
}

module.exports = {
  getState,
  saveState,
  resetState,
  DB_PATH,
};
