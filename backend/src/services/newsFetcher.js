const Parser = require('rss-parser');
const { Article } = require('../models/Article');
const { getDBStatus } = require('../config/db');
const config = require('../config/env');
const logger = require('../utils/logger');

const FEEDS = [
  {
    category: 'Technology',
    source: 'BBC Technology',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
  },
  {
    category: 'Business',
    source: 'BBC Business',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
  },
  {
    category: 'World',
    source: 'BBC World',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
  },
  {
    category: 'India',
    source: 'BBC India',
    url: 'https://feeds.bbci.co.uk/news/world/asia/india/rss.xml',
  },
  {
    category: 'Sports',
    source: 'BBC Sport',
    url: 'https://feeds.bbci.co.uk/sport/rss.xml',
  },
];

const parser = new Parser({
  timeout: config.feedTimeoutMs,
  headers: {
    'User-Agent': 'AI-News-Reporter-MVP/1.0',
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

function truncateSummary(text, maxWords = 60) {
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
    category: feed.category,
    imageUrl: extractImageUrl(item),
    publishedAt,
  };
}

async function ingestFeed(feed) {
  const parsed = await parser.parseURL(feed.url);
  const items = Array.isArray(parsed.items) ? parsed.items.slice(0, 20) : [];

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

  return { source: feed.source, category: feed.category, fetched, inserted, skipped };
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
          category: feed.category,
          status: 'error',
          error: outcome.reason ? outcome.reason.message : 'Unknown error',
        });
        logger.error('feed_ingestion_failed', {
          source: feed.source,
          category: feed.category,
          error: outcome.reason ? outcome.reason.message : 'Unknown error',
        });
      }
    });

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

    return { skipped: false, ...summary, durationMs };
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
