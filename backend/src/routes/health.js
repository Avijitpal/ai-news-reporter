const express = require('express');
const { getDBStatus } = require('../config/db');
const { getIngestionStatus } = require('../services/newsFetcher');

const router = express.Router();

// Liveness probe: is the Node.js process alive?
router.get('/live', (req, res) => {
  res.status(200).json({
    status: 'alive',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Readiness probe: is the app ready to serve traffic (DB connected)?
router.get('/ready', (req, res) => {
  const db = getDBStatus();
  const statusCode = db.connected ? 200 : 503;

  res.status(statusCode).json({
    status: db.connected ? 'ready' : 'not_ready',
    database: db,
    timestamp: new Date().toISOString(),
  });
});

// Overall health overview
router.get('/', (req, res) => {
  const db = getDBStatus();
  const statusCode = db.connected ? 200 : 503;

  res.status(statusCode).json({
    status: db.connected ? 'ok' : 'degraded',
    uptimeSeconds: Math.floor(process.uptime()),
    database: db,
    ingestion: getIngestionStatus(),
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
