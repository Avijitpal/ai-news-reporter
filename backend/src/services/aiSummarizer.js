const { Article } = require('../models/Article');
const { DailyBriefing } = require('../models/DailyBriefing');
const config = require('../config/env');
const logger = require('../utils/logger');

const MAX_HIGHLIGHTS = 6;

function getTodayDateKey() {
  return new Date().toISOString().slice(0, 10);
}

function shortenText(text = '', maxWords = 28) {
  const cleaned = String(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const words = cleaned.split(' ');
  if (words.length <= maxWords) return cleaned;
  return `${words.slice(0, maxWords).join(' ')}...`;
}

/**
 * Clean, deterministic digest built from deduplicated AI RSS articles.
 * Used when no AI API key is configured (and as a safe fallback if an AI API fails).
 */
function buildStructuredDigest(articles, dateKey) {
  const uniqueSources = [...new Set(articles.map((a) => a.source))];

  // Prefer articles that have a distinct summary rather than just repeating the headline
  const hasRealSummary = (a) => {
    const cleanTitle = a.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanSummary = a.summary.toLowerCase().replace(/[^a-z0-9]/g, '');
    return cleanSummary && cleanSummary !== cleanTitle && !cleanSummary.startsWith(cleanTitle.slice(0, 35));
  };
  const rankedArticles = [
    ...articles.filter(hasRealSummary),
    ...articles.filter((a) => !hasRealSummary(a)),
  ];

  // Pick diverse highlights across sources first so the briefing isn't dominated by one publisher
  const picked = [];
  const seenSources = new Set();
  for (const article of rankedArticles) {
    if (picked.length >= MAX_HIGHLIGHTS) break;
    if (!seenSources.has(article.source)) {
      picked.push(article);
      seenSources.add(article.source);
    }
  }
  for (const article of rankedArticles) {
    if (picked.length >= MAX_HIGHLIGHTS) break;
    if (!picked.some((p) => p.originalUrl === article.originalUrl)) {
      picked.push(article);
    }
  }

  const highlights = picked.map((article) => ({
    headline: article.title,
    summary: shortenText(article.summary, 30),
    source: article.source,
    originalUrl: article.originalUrl,
    publishedAt: article.publishedAt,
  }));

  const readableDate = new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const leadHeadline = highlights[0] ? highlights[0].headline : 'Latest updates in AI';
  const overview =
    `Today's briefing (${readableDate}) distills ${highlights.length} top AI stories ` +
    `from ${uniqueSources.length} source${uniqueSources.length === 1 ? '' : 's'} ` +
    `(${uniqueSources.join(', ')}). Leading the news: ${leadHeadline}.`;

  return {
    dateKey,
    title: `Daily AI News Briefing — ${readableDate}`,
    overview,
    highlights,
    articleCount: articles.length,
    sources: uniqueSources,
    generatedBy: 'rss_digest',
    generatedAt: new Date(),
  };
}

/**
 * Plug-in point for Phase 2 AI API (e.g., Gemini free tier or OpenAI).
 * Add AI_API_KEY in backend/.env and implement the HTTP call with timeout + fallback here.
 */
async function generateWithAiProvider(articles, dateKey) {
  // Intentionally falls back to the structured digest until an AI provider is wired up
  logger.info('ai_provider_not_wired_using_digest', {
    dateKey,
    hasApiKey: Boolean(config.aiApiKey),
  });
  return buildStructuredDigest(articles, dateKey);
}

async function generateDailyBriefing({ force = false } = {}) {
  const dateKey = getTodayDateKey();

  if (!force) {
    const existing = await DailyBriefing.findOne({ dateKey }).lean();
    if (existing && existing.highlights && existing.highlights.length > 0) {
      return existing;
    }
  }

  const recentArticles = await Article.find({ category: 'AI' })
    .sort({ publishedAt: -1 })
    .limit(50)
    .lean();

  if (recentArticles.length === 0) {
    return null;
  }

  let briefingData;
  if (config.aiApiKey) {
    try {
      briefingData = await generateWithAiProvider(recentArticles, dateKey);
    } catch (err) {
      logger.error('ai_briefing_failed_falling_back', { error: err.message });
      briefingData = buildStructuredDigest(recentArticles, dateKey);
    }
  } else {
    briefingData = buildStructuredDigest(recentArticles, dateKey);
  }

  const saved = await DailyBriefing.findOneAndUpdate(
    { dateKey },
    { $set: briefingData },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  logger.info('daily_briefing_updated', {
    dateKey,
    generatedBy: saved.generatedBy,
    highlightCount: saved.highlights.length,
    sourceCount: saved.sources.length,
  });

  return saved;
}

module.exports = { generateDailyBriefing, getTodayDateKey };
