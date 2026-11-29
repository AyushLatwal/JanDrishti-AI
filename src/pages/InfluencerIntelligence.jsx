import React, { useEffect, useState } from 'react';
import { RefreshCw, ExternalLink } from 'lucide-react';
import { creatorsApi, schemesApi } from '../api/client';
import EmptyState from '../components/EmptyState';

export default function InfluencerIntelligence() {
  const [creators, setCreators] = useState([]);
  const [schemes, setSchemes] = useState([]);
  const [schemeId, setSchemeId] = useState('');
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);

  const loadCreators = async (selectedScheme = schemeId) => {
    setLoading(true);
    try {
      const [cData, sData] = await Promise.all([
        creatorsApi.list({ limit: 50, ...(selectedScheme ? { schemeId: selectedScheme } : {}) }),
        schemesApi.list(),
      ]);
      setCreators(cData);
      setSchemes(sData);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadCreators(schemeId); }, [schemeId]);

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await creatorsApi.recalculate(schemeId ? { schemeId } : {});
      await loadCreators(schemeId);
    } finally {
      setRecalculating(false);
    }
  };

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>Influencer & Public Voice Intelligence</h1>
          <p>Ranked strictly by coverage, engagement, and consistency on your monitored schemes.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <select
            className="pill-control"
            value={schemeId}
            onChange={(e) => setSchemeId(e.target.value)}
          >
            <option value="">All Added Schemes</option>
            {schemes.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
          <button className="btn-primary" onClick={handleRecalculate} disabled={recalculating}>
            <RefreshCw size={16} />
            {recalculating ? 'Recalculating...' : 'Recalculate Scores'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card">Loading creator intelligence...</div>
      ) : creators.length === 0 ? (
        <EmptyState
          title="No Creators Found for Selected Schemes"
          description="Add a scheme in Scheme Monitoring and sync YouTube/X data to discover and rank creators covering your schemes."
        />
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Creator</th>
                <th>Platform</th>
                <th>Covered Schemes</th>
                <th>Followers</th>
                <th>Scheme Posts</th>
                <th>Avg Views</th>
                <th>Avg Engagement</th>
                <th>Consistency</th>
              </tr>
            </thead>
            <tbody>
              {creators.map((c, idx) => (
                <tr key={c._id}>
                  <td style={{ fontWeight: 700, color: idx < 3 ? '#2563eb' : '#6b7280' }}>#{idx + 1}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {c.handle || c.externalChannelId}
                      {c.profileUrl && (
                        <a href={c.profileUrl} target="_blank" rel="noreferrer" style={{ marginLeft: '6px', color: '#2563eb' }}>
                          <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
                        </a>
                      )}
                    </div>
                  </td>
                  <td style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 600 }}>{c.platform}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {(c.schemeIds || []).map((s) => (
                        <span key={s._id} className="status-badge active">{s.name}</span>
                      ))}
                    </div>
                  </td>
                  <td>{(c.followersCount ?? 0).toLocaleString()}</td>
                  <td><strong>{c.postCount}</strong></td>
                  <td>{(c.avgViews ?? 0).toLocaleString()}</td>
                  <td>{c.avgEngagementRate}%</td>
                  <td>{c.consistencyScore}/100</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
