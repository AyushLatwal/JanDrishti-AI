import React, { useEffect, useState } from 'react';
import { analyticsApi, integrationsApi } from '../api/client';
import EmptyState from '../components/EmptyState';

const PLATFORM_META = {
  youtube: { label: 'YouTube', color: '#FF0000' },
  x: { label: 'X (Twitter)', color: '#0f172a' },
  facebook: { label: 'Facebook', color: '#1877F2' },
  instagram: { label: 'Instagram', color: '#E4405F' },
};

export default function PlatformAnalytics() {
  const [platforms, setPlatforms] = useState([]);
  const [status, setStatus] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([analyticsApi.platforms(), integrationsApi.status()])
      .then(([platData, statusData]) => {
        setPlatforms(platData);
        setStatus(statusData);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="card">Loading platform analytics...</div>;

  const dataMap = new Map(platforms.map((p) => [p.platform, p]));

  return (
    <div>
      <div className="page-header">
        <h1>Platform Analytics</h1>
        <p>Live post volume, engagement, and API connector status across social networks.</p>
      </div>

      <div className="platform-grid">
        {Object.entries(PLATFORM_META).map(([key, meta]) => {
          const stats = dataMap.get(key);
          const configured = status[key]?.configured;
          return (
            <div key={key} className="platform-card card">
              <h3 style={{ color: meta.color, marginBottom: '6px' }}>{meta.label}</h3>
              <span className={`status-badge ${configured ? 'active' : 'monitoring'}`}>
                {configured ? 'API Connected' : 'API Not Configured'}
              </span>
              <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: '18px' }}>
                <div>
                  <p className="kpi-title">Posts</p>
                  <p style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>{stats?.posts ?? 0}</p>
                </div>
                <div>
                  <p className="kpi-title">Engagement</p>
                  <p style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>{(stats?.engagement ?? 0).toLocaleString()}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {platforms.length === 0 && (
        <div style={{ marginTop: '24px' }}>
          <EmptyState
            title="No Platform Metrics Yet"
            description="Configure your social media API keys in the backend .env and sync a scheme to see live platform breakdowns."
          />
        </div>
      )}
    </div>
  );
}

