const express = require('express');
const { Article } = require('../models/Article');
const { getDBStatus } = require('../config/db');
const { runIngestion, getIngestionStatus } = require('../services/newsFetcher');
const { generateDailyBriefing } = require('../services/aiSummarizer');

const router = express.Router();

// GET /api/briefing/today - single daily AI news summary briefing
router.get('/briefing/today', async (req, res, next) => {
  try {
    if (!getDBStatus().connected) {
      return res.status(503).json({
        error: 'Database is currently unavailable. Please try again shortly.',
      });
    }

    const briefing = await generateDailyBriefing({ force: false });

    return res.status(200).json({
      briefing,
      ingestion: getIngestionStatus(),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/news?page=1&limit=12 - AI-only articles endpoint (kept for API/future use)
router.get('/news', async (req, res, next) => {
  try {
    if (!getDBStatus().connected) {
      return res.status(503).json({
        error: 'Database is currently unavailable. Please try again shortly.',
      });
    }

    const rawPage = Number(req.query.page || 1);
    const rawLimit = Number(req.query.limit || 12);

    if (!Number.isInteger(rawPage) || rawPage < 1) {
      return res.status(400).json({ error: 'Query parameter "page" must be a positive integer.' });
    }
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) {
      return res.status(400).json({ error: 'Query parameter "limit" must be between 1 and 50.' });
    }

    const filter = { category: 'AI' };
    const skip = (rawPage - 1) * rawLimit;

    const [articles, total] = await Promise.all([
      Article.find(filter)
        .sort({ publishedAt: -1 })
        .skip(skip)
        .limit(rawLimit)
        .select('title summary originalUrl source category imageUrl publishedAt isAiSummarized aiSummary')
        .lean(),
      Article.countDocuments(filter),
    ]);

    return res.status(200).json({
      articles,
      pagination: {
        page: rawPage,
        limit: rawLimit,
        total,
        totalPages: Math.ceil(total / rawLimit),
        hasMore: skip + articles.length < total,
      },
      ingestion: getIngestionStatus(),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/news/ingest - fetch AI feeds & regenerate today's briefing
router.post('/news/ingest', async (req, res, next) => {
  try {
    if (!getDBStatus().connected) {
      return res.status(503).json({
        error: 'Database is currently unavailable. Cannot run ingestion.',
      });
    }

    const result = await runIngestion();
    return res.status(result.skipped ? 409 : 200).json(result);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
