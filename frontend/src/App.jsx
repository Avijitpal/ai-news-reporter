import React, { useCallback, useEffect, useState } from 'react';
import CategoryBar from './components/CategoryBar.jsx';
import NewsCard from './components/NewsCard.jsx';
import { fetchCategories, fetchNews, triggerIngestion } from './services/api.js';

const DEFAULT_CATEGORIES = ['Technology', 'Business', 'World', 'India', 'Sports'];
const PAGE_SIZE = 12;

function formatLastUpdated(isoString) {
  if (!isoString) return 'Not synced yet';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [counts, setCounts] = useState({});
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [articles, setArticles] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, hasMore: false, total: 0 });
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCategories = useCallback(async () => {
    try {
      const data = await fetchCategories();
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
      setCounts(data.counts || {});
    } catch {
      // Non-fatal: keep default category list
    }
  }, []);

  const loadArticles = useCallback(async (category, page = 1, append = false) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setError('');
    }

    try {
      const data = await fetchNews({ category, page, limit: PAGE_SIZE });
      setArticles((prev) => (append ? [...prev, ...(data.articles || [])] : data.articles || []));
      setPagination(data.pagination || { page, hasMore: false, total: 0 });
      setLastUpdated(data.ingestion?.lastSuccessAt || null);
    } catch (err) {
      setError(err.message || 'Unable to load news right now.');
      if (!append) setArticles([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    loadArticles(selectedCategory, 1, false);
  }, [selectedCategory, loadArticles]);

  const handleCategoryChange = (category) => {
    if (category === selectedCategory) return;
    setNotice('');
    setSelectedCategory(category);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setNotice('');
    setError('');
    try {
      const result = await triggerIngestion();
      if (result.skipped) {
        setNotice('A news sync is already in progress. Showing latest saved stories.');
      } else {
        setNotice(
          `Synced ${result.fetched} stories (${result.inserted} new, ${result.skipped} duplicates skipped).`
        );
      }
      await Promise.all([loadCategories(), loadArticles(selectedCategory, 1, false)]);
    } catch (err) {
      setError(err.message || 'Failed to refresh news feed.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleLoadMore = () => {
    if (loadingMore || !pagination.hasMore) return;
    loadArticles(selectedCategory, pagination.page + 1, true);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              AI
            </span>
            <div>
              <h1 className="brand-title">AI News Reporter</h1>
              <p className="brand-subtitle">Short news cards · Updated {formatLastUpdated(lastUpdated)}</p>
            </div>
          </div>

          <button
            type="button"
            className="refresh-btn"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            {refreshing ? 'Syncing...' : 'Refresh News'}
          </button>
        </div>
      </header>

      <CategoryBar
        categories={categories}
        counts={counts}
        selected={selectedCategory}
        onSelect={handleCategoryChange}
      />

      <main className="container main-content">
        {notice && <div className="banner banner-info">{notice}</div>}

        {error && (
          <div className="banner banner-error" role="alert">
            <strong>Could not load news:</strong> {error}
          </div>
        )}

        {loading ? (
          <div className="cards-stack" aria-busy="true">
            {[1, 2, 3].map((item) => (
              <div key={item} className="news-card skeleton-card">
                <div className="skeleton skeleton-media" />
                <div className="card-body">
                  <div className="skeleton skeleton-line short" />
                  <div className="skeleton skeleton-line title" />
                  <div className="skeleton skeleton-line" />
                  <div className="skeleton skeleton-line medium" />
                </div>
              </div>
            ))}
          </div>
        ) : articles.length === 0 ? (
          <div className="empty-state">
            <h2>No stories yet</h2>
            <p>
              {error
                ? 'Verify the backend server and MongoDB connection, then try again.'
                : 'Click "Refresh News" above to fetch the latest headlines from RSS feeds.'}
            </p>
            <button type="button" className="refresh-btn" onClick={handleRefresh} disabled={refreshing}>
              {refreshing ? 'Syncing...' : 'Fetch Latest News'}
            </button>
          </div>
        ) : (
          <>
            <div className="cards-stack">
              {articles.map((article) => (
                <NewsCard key={article._id || article.originalUrl} article={article} />
              ))}
            </div>

            {pagination.hasMore && (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="load-more-btn"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Loading more...' : 'Load more stories'}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="site-footer">
        <div className="container">
          <p>
            Headlines and summaries link directly to their original publishers for full context and
            attribution.
          </p>
        </div>
      </footer>
    </div>
  );
}
