const mongoose = require('mongoose');

const highlightSchema = new mongoose.Schema(
  {
    headline: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    source: { type: String, required: true, trim: true },
    originalUrl: { type: String, required: true, trim: true },
    publishedAt: { type: Date, required: true },
  },
  { _id: false }
);

const dailyBriefingSchema = new mongoose.Schema(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true,
      trim: true, // YYYY-MM-DD (UTC)
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    overview: {
      type: String,
      required: true,
      trim: true,
    },
    highlights: {
      type: [highlightSchema],
      default: [],
    },
    articleCount: {
      type: Number,
      default: 0,
    },
    sources: {
      type: [String],
      default: [],
    },
    // 'rss_digest' when built without an AI key; 'ai' once a provider is plugged in
    generatedBy: {
      type: String,
      enum: ['rss_digest', 'ai'],
      default: 'rss_digest',
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

const DailyBriefing = mongoose.model('DailyBriefing', dailyBriefingSchema);

module.exports = { DailyBriefing };
