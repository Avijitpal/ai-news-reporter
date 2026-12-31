const mongoose = require('mongoose');
const config = require('./env');
const logger = require('../utils/logger');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

mongoose.connection.on('connected', () => {
  logger.info('mongodb_connected');
});

mongoose.connection.on('disconnected', () => {
  logger.warn('mongodb_disconnected');
});

mongoose.connection.on('error', (err) => {
  logger.error('mongodb_error', { error: err.message });
});

async function connectDB() {
  try {
    await mongoose.connect(config.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return true;
  } catch (err) {
    logger.error('mongodb_initial_connect_failed', { error: err.message });
    return false;
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

function getDBStatus() {
  const state = mongoose.connection.readyState;
  return {
    state: READY_STATES[state] || 'unknown',
    connected: state === 1,
  };
}

module.exports = { connectDB, disconnectDB, getDBStatus };
