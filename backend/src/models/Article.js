const mongoose = require('mongoose');

const CATEGORIES = ['Technology', 'Business', 'World', 'India', 'Sports'];

const articleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 800,
    },
    originalUrl: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    source: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: CATEGORIES,
      index: true,
    },
    imageUrl: {
      type: String,
      default: null,
      trim: true,
    },
    publishedAt: {
      type: Date,
      required: true,
      index: true,
    },
    // Reserved for Phase 2 AI summarization caching so we never pay twice for the same article
    aiSummary: {
      type: String,
      default: null,
    },
    isAiSummarized: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

articleSchema.index({ category: 1, publishedAt: -1 });

const Article = mongoose.model('Article', articleSchema);

module.exports = { Article, CATEGORIES };
