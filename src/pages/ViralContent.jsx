import React, { useEffect, useState } from 'react';
import { ExternalLink, AlertTriangle } from 'lucide-react';
import { analyticsApi } from '../api/client';
import EmptyState from '../components/EmptyState';

export default function ViralContent() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.viral({ limit: 25 })
      .then(setPosts)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="card">Loading viral content...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>Viral Content Tracking</h1>
        <p>High-velocity posts and videos gaining significant public attention across platforms.</p>
      </div>

      {posts.length === 0 ? (
        <EmptyState
          title="No Viral Posts Tracked Yet"
          description="Sync social media data for your active schemes to detect high-engagement and trending discussions."
        />
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Content / Title</th>
                <th>Platform</th>
                <th>Scheme</th>
                <th>Views</th>
                <th>Engagement</th>
                <th>Viral Score</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p._id}>
                  <td style={{ maxWidth: '320px' }}>
                    <div style={{ fontWeight: 500 }}>{p.title || p.content.slice(0, 80)}</div>
                    {p.misinformationFlag?.flagged && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#b91c1c', fontSize: '0.75rem', marginTop: '4px' }}>
                        <AlertTriangle size={12} /> Flagged for verification
                      </span>
                    )}
                  </td>
                  <td style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 600 }}>{p.platform}</td>
                  <td>{p.schemeId?.name || '-'}</td>
                  <td>{(p.metrics?.views ?? 0).toLocaleString()}</td>
                  <td>
                    {(p.metrics?.likes ?? 0).toLocaleString()} likes • {p.metrics?.commentsCount ?? 0} comments
                  </td>
                  <td><strong>{p.viralScore}</strong></td>
                  <td>
                    {p.url && (
                      <a href={p.url} target="_blank" rel="noreferrer" style={{ color: '#2563eb' }}>
                        <ExternalLink size={16} />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

