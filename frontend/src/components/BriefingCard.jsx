import React from 'react';

function formatRelativeTime(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function BriefingCard({ briefing }) {
  const isAi = briefing.generatedBy === 'ai';

  return (
    <article className="briefing-card">
      <header className="briefing-header">
        <div className="badge-row">
          <span className={`mode-badge ${isAi ? 'mode-ai' : 'mode-digest'}`}>
            {isAi ? 'AI Summary' : 'RSS Digest (AI Plug-in Ready)'}
          </span>
          <span className="meta-text">
            {briefing.highlights.length} highlights · {briefing.sources.length} source
            {briefing.sources.length === 1 ? '' : 's'}
          </span>
        </div>

        <h2 className="briefing-title">{briefing.title}</h2>
        <p className="briefing-overview">{briefing.overview}</p>
      </header>

      <section className="highlights-section" aria-label="Key AI highlights">
        <h3 className="section-label">Key Highlights</h3>
        <ol className="highlights-list">
          {briefing.highlights.map((item, idx) => (
            <li key={item.originalUrl} className="highlight-item">
              <div className="highlight-index" aria-hidden="true">
                {idx + 1}
              </div>
              <div className="highlight-content">
                <h4 className="highlight-headline">{item.headline}</h4>
                <p className="highlight-summary">{item.summary}</p>
                <div className="highlight-meta">
                  <span className="source-tag">{item.source}</span>
                  <span className="meta-dot">•</span>
                  <time dateTime={item.publishedAt}>{formatRelativeTime(item.publishedAt)}</time>
                  <span className="meta-dot">•</span>
                  <a
                    href={item.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="source-link"
                  >
                    Read source →
                  </a>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <footer className="briefing-footer">
        <p>
          Sources analyzed: <strong>{briefing.sources.join(', ')}</strong> ({briefing.articleCount}{' '}
          recent AI articles checked).{' '}
          {isAi
            ? 'Summaries are AI-generated — verify details with the original source links.'
            : 'Built automatically from RSS feeds. Add an AI_API_KEY in backend/.env to enable AI-written summaries.'}
        </p>
      </footer>
    </article>
  );
}
