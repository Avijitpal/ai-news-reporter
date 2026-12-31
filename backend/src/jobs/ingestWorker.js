const cron = require('node-cron');
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { runIngestion } = require('../services/newsFetcher');
const logger = require('../utils/logger');

let scheduledTask = null;

function startScheduler() {
  if (scheduledTask) return scheduledTask;

  const mins = config.ingestIntervalMinutes;
  const cronExpression =
    mins >= 60 ? `0 */${Math.max(1, Math.floor(mins / 60))} * * *` : `*/${mins} * * * *`;

  logger.info('worker_scheduler_started', {
    intervalMinutes: config.ingestIntervalMinutes,
    cronExpression,
  });

  // Trigger an initial run in the background without crashing startup if feeds fail
  runIngestion().catch((err) => {
    logger.error('initial_ingestion_error', { error: err.message });
  });

  scheduledTask = cron.schedule(cronExpression, () => {
    runIngestion().catch((err) => {
      logger.error('scheduled_ingestion_error', { error: err.message });
    });
  });

  return scheduledTask;
}

function stopScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    logger.info('worker_scheduler_stopped');
  }
}

// Allow running as a standalone worker process: `npm run worker`
if (require.main === module) {
  (async () => {
    logger.info('standalone_worker_starting');
    await connectDB();
    startScheduler();

    const shutdown = async (signal) => {
      logger.info('worker_shutdown_signal', { signal });
      stopScheduler();
      await disconnectDB();
      process.exit(0);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  })();
}

module.exports = { startScheduler, stopScheduler };
