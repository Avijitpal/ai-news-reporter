const mongoose = require('mongoose');
const config = require('./env');
const logger = require('../utils/logger');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const INITIAL_RETRY_MS = 5000;
const MAX_RETRY_MS = 30000;

let retryTimer = null;
let retryAttempt = 0;
let isShuttingDown = false;

mongoose.connection.on('connected', () => {
  retryAttempt = 0;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  logger.info('mongodb_connected');
});

mongoose.connection.on('disconnected', () => {
  logger.warn('mongodb_disconnected');
});

mongoose.connection.on('error', (err) => {
  logger.error('mongodb_error', { error: err.message });
});

function scheduleReconnect() {
  if (isShuttingDown || retryTimer || mongoose.connection.readyState === 1) {
    return;
  }

  retryAttempt += 1;
  const delayMs = Math.min(INITIAL_RETRY_MS * 2 ** (retryAttempt - 1), MAX_RETRY_MS);

  logger.warn('mongodb_retry_scheduled', {
    attempt: retryAttempt,
    retryInMs: delayMs,
  });

  retryTimer = setTimeout(() => {
    retryTimer = null;
    connectDB();
  }, delayMs);
}

async function connectDB() {
  if (isShuttingDown) return false;

  try {
    await mongoose.connect(config.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return true;
  } catch (err) {
    logger.error('mongodb_connect_failed', {
      attempt: retryAttempt + 1,
      error: err.message,
    });
    scheduleReconnect();
    return false;
  }
}

async function disconnectDB() {
  isShuttingDown = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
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