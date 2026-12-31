import React, { useCallback, useEffect, useState } from 'react';
import BriefingCard from './components/BriefingCard.jsx';
import { fetchTodayBriefing, triggerIngestion } from './services/api.js';

function formatLastUpdated(isoString) {
  if (!isoString) return 'Not synced yet';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [briefing, setBriefing] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadBriefing = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchTodayBriefing();
      setBriefing(data.briefing || null);
      setLastUpdated(data.briefing?.generatedAt || data.ingestion?.lastSuccessAt || null);
    } catch (err) {
      setError(err.message || 'Unable to load today’s AI briefing.');
      setBriefing(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBriefing();
  }, [loadBriefing]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setNotice('');
    setError('');
    try {
      const result = await triggerIngestion();
      if (result.skipped) {
        setNotice('A sync is already running. Showing the latest briefing.');
      } else {
        setNotice(
          `Updated summary from ${result.fetched} AI stories (${result.inserted} new, ${result.skipped} duplicates skipped).`
        );
        if (result.briefing) {
          setBriefing(result.briefing);
          setLastUpdated(result.briefing.generatedAt || new Date().toISOString());
          return;
        }
      }
      await loadBriefing();
    } catch (err) {
      setError(err.message || 'Failed to refresh the AI briefing.');
    } finally {
      setRefreshing(false);
    }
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
              <p className="brand-subtitle">
                Daily AI Summary · Updated {formatLastUpdated(lastUpdated)}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="refresh-btn"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            {refreshing ? 'Refreshing...' : 'Refresh Summary'}
          </button>
        </div>
      </header>

      <main className="container main-content">
        {notice && <div className="banner banner-info">{notice}</div>}

        {error && (
          <div className="banner banner-error" role="alert">
            <strong>Could not load briefing:</strong> {error}
          </div>
        )}

        {loading ? (
          <div className="briefing-card skeleton-wrap" aria-busy="true">
            <div className="skeleton skeleton-line short" />
            <div className="skeleton skeleton-line title" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line medium" />
            <div className="skeleton-divider" />
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton-row">
                <div className="skeleton skeleton-line" />
                <div className="skeleton skeleton-line medium" />
              </div>
            ))}
          </div>
        ) : briefing ? (
          <BriefingCard briefing={briefing} />
        ) : (
          <div className="empty-state">
            <h2>No AI briefing ready yet</h2>
            <p>
              {error
                ? 'Verify the backend server and MongoDB connection, then try again.'
                : 'Click "Refresh Summary" to fetch the latest AI headlines and build today’s briefing.'}
            </p>
            <button
              type="button"
              className="refresh-btn"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              {refreshing ? 'Refreshing...' : 'Generate Today’s Summary'}
            </button>
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="container">
          <p>AI News Reporter — One focused daily briefing with full source attribution.</p>
        </div>
      </footer>
    </div>
  );
}
