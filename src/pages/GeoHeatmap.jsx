import React, { useEffect, useState } from 'react';
import { MapPin, RefreshCw } from 'lucide-react';
import IndiaMap from '@svg-maps/india';
import { analyticsApi, schemesApi } from '../api/client';
import EmptyState from '../components/EmptyState';

const NAME_ALIASES = {
  'Jammu and Kashmir': 'Jammu & Kashmir',
};

function getHeatColors(intensity, hasData) {
  if (!hasData) return { fill: '#eef0f3', stroke: '#ffffff', hover: '#e2e5ea' };
  if (intensity >= 70) return { fill: '#dc2626', stroke: '#ffffff', hover: '#b91c1c' };
  if (intensity >= 45) return { fill: '#f97316', stroke: '#ffffff', hover: '#ea580c' };
  if (intensity >= 20) return { fill: '#facc15', stroke: '#ffffff', hover: '#eab308' };
  return { fill: '#4ade80', stroke: '#ffffff', hover: '#22c55e' };
}

export default function GeoHeatmap() {
  const [data, setData] = useState({ regions: [], unlocatedCount: 0 });
  const [schemes, setSchemes] = useState([]);
  const [schemeId, setSchemeId] = useState('');
  const [selectedState, setSelectedState] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState('');

  const loadHeatmap = async () => {
    setLoading(true);
    try {
      const [hm, sList] = await Promise.all([
        analyticsApi.heatmap(schemeId ? { schemeId } : {}),
        schemesApi.list(),
      ]);
      setData(hm);
      setSchemes(sList);
      if (hm.regions.length > 0 && !selectedState) {
        setSelectedState(hm.regions[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadHeatmap(); }, [schemeId]);

  const handleScan = async () => {
    setScanning(true);
    setScanMsg('');
    try {
      const res = await analyticsApi.scanRegions();
      setScanMsg(`Region scan complete: tagged ${res.updatedPosts} posts and ${res.updatedComments} comments with Indian states.`);
      await loadHeatmap();
    } finally {
      setScanning(false);
    }
  };

  const regionMap = new Map(data.regions.map((r) => [r.state, r]));
  const getRegionInfo = (svgName) => regionMap.get(NAME_ALIASES[svgName] || svgName);

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>Geographic Problem Heatmap</h1>
          <p>Interactive India state choropleth driven by real regional mentions in citizen comments and posts.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <select className="pill-control" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
            <option value="">All Schemes</option>
            {schemes.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
          <button className="btn-primary" onClick={handleScan} disabled={scanning}>
            <RefreshCw size={15} />
            {scanning ? 'Scanning...' : 'Scan Existing Data'}
          </button>
        </div>
      </div>

      {scanMsg && (
        <div className="card" style={{ marginBottom: '16px', background: '#f0fdf4', borderColor: '#bbf7d0', fontSize: '0.85rem' }}>
          {scanMsg}
        </div>
      )}

      {loading ? (
        <div className="card">Loading geographic problem heatmap...</div>
      ) : (
        <>
          <div className="charts-grid" style={{ gridTemplateColumns: '1.35fr 1fr' }}>
            <div className="card" style={{ position: 'relative' }}>
              <div className="chart-header">
                <h3>India State Problem Map</h3>
                <div style={{ display: 'flex', gap: '10px', fontSize: '0.73rem', color: '#6b7280', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#eef0f3', border: '1px solid #d1d5db' }} /> No data</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#4ade80' }} /> Low</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#facc15' }} /> Moderate</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#f97316' }} /> High</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#dc2626' }} /> Critical</span>
                </div>
              </div>

              {hovered && (
                <div
                  style={{
                    position: 'absolute',
                    top: '64px',
                    right: '20px',
                    background: '#111827',
                    color: '#ffffff',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    fontSize: '0.78rem',
                    pointerEvents: 'none',
                    zIndex: 5,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                  }}
                >
                  <div style={{ fontWeight: 700 }}>{hovered.name}</div>
                  <div>
                    {hovered.info
                      ? `${hovered.info.mentions} mentions • Intensity ${hovered.info.problemIntensity}/100`
                      : 'No regional mentions yet'}
                  </div>
                </div>
              )}

              <div style={{ maxWidth: '460px', margin: '0 auto' }}>
                <svg
                  viewBox={IndiaMap.viewBox}
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                  aria-label="India Problem Heatmap"
                >
                  {IndiaMap.locations.map((loc) => {
                    const info = getRegionInfo(loc.name);
                    const displayName = NAME_ALIASES[loc.name] || loc.name;
                    const colors = getHeatColors(info?.problemIntensity || 0, Boolean(info));
                    const isSelected = selectedState?.state === displayName;
                    const isHovered = hovered?.name === displayName;

                    return (
                      <path
                        key={loc.id}
                        d={loc.path}
                        fill={isHovered ? colors.hover : colors.fill}
                        stroke={isSelected ? '#111827' : colors.stroke}
                        strokeWidth={isSelected ? 2 : 0.9}
                        style={{ cursor: 'pointer', transition: 'fill 0.15s ease' }}
                        onMouseEnter={() => setHovered({ name: displayName, info })}
                        onMouseLeave={() => setHovered(null)}
                        onClick={() =>
                          setSelectedState(
                            info || {
                              state: displayName,
                              mentions: 0,
                              negative: 0,
                              positive: 0,
                              neutral: 0,
                              complaints: 0,
                              problemIntensity: 0,
                              topTopics: [],
                            }
                          )
                        }
                      />
                    );
                  })}
                </svg>
              </div>

              <p style={{ fontSize: '0.76rem', color: '#6b7280', marginTop: '8px', textAlign: 'center' }}>
                {data.regions.length} states detected • {data.unlocatedCount} mentions did not specify a state/city.
              </p>
            </div>

            <div className="card">
              <div className="chart-header">
                <h3>State Inspector</h3>
                <MapPin size={16} color="#6b7280" />
              </div>

              {selectedState ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <h2 style={{ fontSize: '1.25rem', marginBottom: '4px' }}>{selectedState.state}</h2>
                    <span className={`kpi-pill ${selectedState.problemIntensity >= 45 ? 'down' : selectedState.mentions > 0 ? 'up' : 'neutral'}`}>
                      Intensity Score: {selectedState.problemIntensity}/100
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div className="sentiment-item">
                      <div className="kpi-title">Total Mentions</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{selectedState.mentions}</div>
                    </div>
                    <div className="sentiment-item">
                      <div className="kpi-title">Negative / Complaints</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#dc2626' }}>
                        {selectedState.negative + (selectedState.complaints || 0)}
                      </div>
                    </div>
                    <div className="sentiment-item">
                      <div className="kpi-title">Positive</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#16a34a' }}>{selectedState.positive}</div>
                    </div>
                    <div className="sentiment-item">
                      <div className="kpi-title">Neutral</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{selectedState.neutral}</div>
                    </div>
                  </div>

                  {selectedState.topTopics?.length > 0 && (
                    <div>
                      <div className="kpi-title">Top Discussed Issues</div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {selectedState.topTopics.map((t) => (
                          <span key={t} className="status-badge paused">{t}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p style={{ color: '#6b7280', fontSize: '0.85rem' }}>Click any state on the India map to inspect regional metrics.</p>
              )}
            </div>
          </div>

          {data.regions.length === 0 ? (
            <EmptyState
              title="No State Mentions Found Yet"
              description="Click 'Scan Existing Data' above to tag synced posts/comments that mention Indian states or cities, or sync additional schemes."
            />
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>State / UT</th>
                    <th>Mentions</th>
                    <th>Negative</th>
                    <th>Complaints</th>
                    <th>Positive</th>
                    <th>Problem Intensity</th>
                    <th>Top Issues</th>
                  </tr>
                </thead>
                <tbody>
                  {data.regions.map((r) => (
                    <tr key={r.state} onClick={() => setSelectedState(r)} style={{ cursor: 'pointer' }}>
                      <td style={{ fontWeight: 600 }}>{r.state}</td>
                      <td>{r.mentions}</td>
                      <td style={{ color: '#dc2626' }}>{r.negative}</td>
                      <td>{r.complaints}</td>
                      <td style={{ color: '#16a34a' }}>{r.positive}</td>
                      <td><strong>{r.problemIntensity}/100</strong></td>
                      <td style={{ color: '#6b7280', fontSize: '0.8rem' }}>{r.topTopics.join(', ') || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
