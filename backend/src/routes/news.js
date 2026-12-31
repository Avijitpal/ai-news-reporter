const express = require('express');
const { Article, CATEGORIES } = require('../models/Article');
const { getDBStatus } = require('../config/db');
const { runIngestion, getIngestionStatus } = require('../services/newsFetcher');

const router = express.Router();

// GET /api/categories
router.get('/categories', async (req, res, next) => {
  try {
    if (!getDBStatus().connected) {
      return res.status(200).json({
        categories: CATEGORIES,
        counts: {},
      });
    }

    const aggregated = await Article.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);

    const counts = {};
    for (const row of aggregated) {
      counts[row._id] = row.count;
    }

    return res.status(200).json({ categories: CATEGORIES, counts });
  } catch (err) {
    return next(err);
  }
});

// GET /api/news?category=Technology&page=1&limit=12
router.get('/news', async (req, res, next) => {
  try {
    if (!getDBStatus().connected) {
      return res.status(503).json({
        error: 'Database is currently unavailable. Please try again shortly.',
      });
    }

    const { category } = req.query;
    const rawPage = Number(req.query.page || 1);
    const rawLimit = Number(req.query.limit || 12);

    if (!Number.isInteger(rawPage) || rawPage < 1) {
      return res.status(400).json({ error: 'Query parameter "page" must be a positive integer.' });
    }
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) {
      return res.status(400).json({ error: 'Query parameter "limit" must be between 1 and 50.' });
    }

    const filter = {};
    if (category && category !== 'All') {
      const matched = CATEGORIES.find((c) => c.toLowerCase() === String(category).toLowerCase());
      if (!matched) {
        return res.status(400).json({
          error: `Invalid category. Allowed values: All, ${CATEGORIES.join(', ')}`,
        });
      }
      filter.category = matched;
    }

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

// POST /api/news/ingest - manual refresh endpoint for MVP testing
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
