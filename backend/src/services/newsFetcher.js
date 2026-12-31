const Parser = require('rss-parser');
const { Article } = require('../models/Article');
const { getDBStatus } = require('../config/db');
const config = require('../config/env');
const logger = require('../utils/logger');
const { generateDailyBriefing } = require('./aiSummarizer');

const FEEDS = [
  {
    category: 'AI',
    source: 'TechCrunch AI',
    url: 'https://techcrunch.com/category/artificial-intelligence/feed/',
  },
  {
    category: 'AI',
    source: 'MIT Technology Review',
    url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed',
  },
  {
    category: 'AI',
    source: 'The Verge AI',
    url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml',
  },
  {
    category: 'AI',
    source: 'Google News AI',
    url: 'https://news.google.com/rss/search?q=artificial+intelligence+when:1d&hl=en-US&gl=US&ceid=US:en',
  },
];

const parser = new Parser({
  timeout: config.feedTimeoutMs,
  headers: {
    'User-Agent': 'AI-News-Reporter-MVP/1.0 (+https://localhost)',
  },
  customFields: {
    item: [
      ['media:thumbnail', 'mediaThumbnail'],
      ['media:content', 'mediaContent'],
    ],
  },
});

const ingestionState = {
  isRunning: false,
  lastRunAt: null,
  lastSuccessAt: null,
  lastStats: null,
  lastError: null,
};

function stripHtml(text = '') {
  return String(text)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateSummary(text, maxWords = 50) {
  const cleaned = stripHtml(text);
  if (!cleaned) return '';
  const words = cleaned.split(' ');
  if (words.length <= maxWords) return cleaned;
  return `${words.slice(0, maxWords).join(' ')}...`;
}

function normalizeUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractImageUrl(item) {
  if (item.enclosure && item.enclosure.url) {
    return normalizeUrl(item.enclosure.url);
  }
  if (item.mediaThumbnail && item.mediaThumbnail.$ && item.mediaThumbnail.$.url) {
    return normalizeUrl(item.mediaThumbnail.$.url);
  }
  if (item.mediaContent && item.mediaContent.$ && item.mediaContent.$.url) {
    return normalizeUrl(item.mediaContent.$.url);
  }
  return null;
}

function mapFeedItem(item, feed) {
  const title = stripHtml(item.title || '');
  const originalUrl = normalizeUrl(item.link || item.guid || '');
  if (!title || !originalUrl) return null;

  const summarySource = item.contentSnippet || item.content || item.summary || title;
  const summary = truncateSummary(summarySource) || title;
  const parsedDate = new Date(item.isoDate || item.pubDate || Date.now());
  const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  return {
    title,
    summary,
    originalUrl,
    source: feed.source,
    category: 'AI',
    imageUrl: extractImageUrl(item),
    publishedAt,
  };
}

async function ingestFeed(feed) {
  const parsed = await parser.parseURL(feed.url);
  const items = Array.isArray(parsed.items) ? parsed.items.slice(0, 15) : [];

  let fetched = 0;
  let inserted = 0;
  let skipped = 0;

  for (const item of items) {
    const doc = mapFeedItem(item, feed);
    if (!doc) {
      skipped += 1;
      continue;
    }
    fetched += 1;

    const result = await Article.updateOne(
      { originalUrl: doc.originalUrl },
      { $setOnInsert: doc },
      { upsert: true }
    );

    if (result.upsertedCount > 0) {
      inserted += 1;
    } else {
      skipped += 1;
    }
  }

  return { source: feed.source, category: 'AI', fetched, inserted, skipped };
}

async function runIngestion() {
  if (ingestionState.isRunning) {
    logger.warn('ingestion_skipped_already_running');
    return { skipped: true, reason: 'already_running' };
  }

  if (!getDBStatus().connected) {
    const message = 'Database is not connected; skipping ingestion run';
    ingestionState.lastError = message;
    logger.warn('ingestion_skipped_db_disconnected');
    return { skipped: true, reason: 'db_disconnected' };
  }

  ingestionState.isRunning = true;
  ingestionState.lastRunAt = new Date().toISOString();
  const startedAt = Date.now();

  const summary = {
    fetched: 0,
    inserted: 0,
    skipped: 0,
    failedFeeds: 0,
    feeds: [],
  };

  try {
    const results = await Promise.allSettled(FEEDS.map((feed) => ingestFeed(feed)));

    results.forEach((outcome, index) => {
      const feed = FEEDS[index];
      if (outcome.status === 'fulfilled') {
        summary.fetched += outcome.value.fetched;
        summary.inserted += outcome.value.inserted;
        summary.skipped += outcome.value.skipped;
        summary.feeds.push({ ...outcome.value, status: 'ok' });
      } else {
        summary.failedFeeds += 1;
        summary.feeds.push({
          source: feed.source,
          category: 'AI',
          status: 'error',
          error: outcome.reason ? outcome.reason.message : 'Unknown error',
        });
        logger.error('feed_ingestion_failed', {
          source: feed.source,
          category: 'AI',
          error: outcome.reason ? outcome.reason.message : 'Unknown error',
        });
      }
    });

    // Rebuild today's single Daily AI Briefing from the latest deduplicated AI articles
    const briefing = await generateDailyBriefing({ force: true });

    const durationMs = Date.now() - startedAt;
    ingestionState.lastStats = { ...summary, durationMs };

    if (summary.failedFeeds < FEEDS.length) {
      ingestionState.lastSuccessAt = new Date().toISOString();
      ingestionState.lastError =
        summary.failedFeeds > 0 ? `${summary.failedFeeds} feed(s) failed` : null;
    } else {
      ingestionState.lastError = 'All feeds failed';
    }

    logger.info('ingestion_completed', {
      fetched: summary.fetched,
      inserted: summary.inserted,
      skipped: summary.skipped,
      failedFeeds: summary.failedFeeds,
      durationMs,
    });

    return { skipped: false, ...summary, durationMs, briefing };
  } catch (err) {
    ingestionState.lastError = err.message;
    logger.error('ingestion_failed', { error: err.message });
    throw err;
  } finally {
    ingestionState.isRunning = false;
  }
}

function getIngestionStatus() {
  return { ...ingestionState };
}

module.exports = { runIngestion, getIngestionStatus, FEEDS };
