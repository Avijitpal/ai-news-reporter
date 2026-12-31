const express = require('express');
const cors = require('cors');
const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const logger = require('./utils/logger');
const healthRouter = require('./routes/health');
const newsRouter = require('./routes/news');
const { startScheduler, stopScheduler } = require('./jobs/ingestWorker');

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
  })
);
app.use(express.json());

// Structured request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('http_request', {
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
    });
  });
  next();
});

app.use('/health', healthRouter);
app.use('/api', newsRouter);

// 404 handler (Express 5 compatible)
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Centralized error handler
app.use((err, req, res, next) => {
  logger.error('unhandled_error', { error: err.message, path: req.originalUrl });
  const status = err.message === 'Origin not allowed by CORS' ? 403 : 500;
  res.status(status).json({
    error: status === 403 ? err.message : 'Internal server error',
  });
});

async function startServer() {
  const dbConnected = await connectDB();

  const server = app.listen(config.port, () => {
    logger.info('server_started', {
      port: config.port,
      env: config.nodeEnv,
      dbConnected,
      embeddedWorker: config.enableEmbeddedWorker,
    });
  });

  if (config.enableEmbeddedWorker) {
    startScheduler();
  }

  const shutdown = (signal) => {
    logger.info('shutdown_signal_received', { signal });
    stopScheduler();
    server.close(async () => {
      await disconnectDB();
      logger.info('server_stopped');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
