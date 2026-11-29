import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { sentimentApi } from '../api/client';
import EmptyState from '../components/EmptyState';

export default function PublicSentiment() {
  const [topics, setTopics] = useState([]);
  const [comments, setComments] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [message, setMessage] = useState('');

  const loadData = async (sentiment = filter) => {
    setLoading(true);
    try {
      const [topicData, commentData] = await Promise.all([
        sentimentApi.topics(),
        sentimentApi.comments({ ...(sentiment ? { sentiment } : {}), limit: 100 }),
      ]);
      setTopics(topicData);
      setComments(commentData);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [filter]);

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setMessage('');
    try {
      const res = await sentimentApi.analyze({});
      if (res.processedPosts === 0 && res.processedComments === 0 && (res.removedIrrelevantComments ?? 0) === 0) {
        setMessage('All synced posts and comments are already classified. Sync a scheme to analyze new data.');
      } else {
        setMessage(
          `Analyzed ${res.processedPosts} posts and ${res.processedComments} relevant comments (removed ${res.removedIrrelevantComments ?? 0} unnecessary comments).`
        );
      }
      await loadData();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>Public Sentiment Explorer</h1>
          <p>Real citizen comments, extracted topics, and AI-classified sentiment.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <select className="form-input" style={{ width: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All Sentiments</option>
            <option value="positive">Positive</option>
            <option value="negative">Negative</option>
            <option value="neutral">Neutral</option>
          </select>
          <button className="generate-btn" onClick={handleAnalyze} disabled={analyzing}>
            <Sparkles size={16} />
            {analyzing ? 'Analyzing...' : 'Run AI Sentiment'}
          </button>
        </div>
      </div>

      {message && <div className="card" style={{ marginBottom: '16px' }}>{message}</div>}

      {loading ? (
        <div className="card">Loading sentiment data...</div>
      ) : topics.length === 0 && comments.length === 0 ? (
        <EmptyState
          title="No Citizen Comments Synced Yet"
          description="Sync a scheme from YouTube or Facebook to collect real citizen comments and classify their sentiment."
        />
      ) : (
        <div className="charts-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className="card">
            <h3>Top Discussion Topics</h3>
            <div className="sentiment-list">
              {topics.length === 0 ? (
                <p style={{ color: '#64748b', fontSize: '0.875rem' }}>Run AI Sentiment to extract discussion topics.</p>
              ) : (
                topics.map((t) => (
                  <div key={t.topic} className="sentiment-item">
                    <p className="sentiment-topic">{t.topic}</p>
                    <p style={{ fontSize: '0.825rem', color: '#64748b' }}>
                      {t.count} mentions • +{t.positive} / -{t.negative} / ~{t.neutral}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card">
            <h3>Live Citizen Comments</h3>
            <div className="sentiment-list">
              {comments.map((c) => {
                const border =
                  c.sentiment?.label === 'positive' ? '#10b981' :
                    c.sentiment?.label === 'negative' ? '#ef4444' : '#94a3b8';
                return (
                  <div key={c._id} className="sentiment-item" style={{ borderLeft: `4px solid ${border}` }}>
                    <p style={{ fontSize: '0.875rem' }}>{c.text}</p>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '8px', display: 'block' }}>
                      {c.platform.toUpperCase()} • {c.schemeId?.name || 'Scheme'} • {c.sentiment?.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

