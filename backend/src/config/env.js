require('dotenv').config();

const parseOrigins = (value) =>
  (value || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/ai_news_reporter',
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  ingestIntervalMinutes: Math.max(5, Number(process.env.INGEST_INTERVAL_MINUTES) || 30),
  enableEmbeddedWorker: process.env.ENABLE_EMBEDDED_WORKER !== 'false',
  feedTimeoutMs: 8000,
  aiApiKey: process.env.AI_API_KEY || '',
};

module.exports = config;
