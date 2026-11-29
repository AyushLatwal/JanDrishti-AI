import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Layers } from 'lucide-react';
import {
  LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
} from 'recharts';
import { analyticsApi, schemesApi, creatorsApi } from '../api/client';
import EmptyState from '../components/EmptyState';

export default function Overview() {
  const [days, setDays] = useState(30);
  const [schemeId, setSchemeId] = useState('');
  const [schemes, setSchemes] = useState([]);
  const [kpi, setKpi] = useState(null);
  const [trends, setTrends] = useState([]);
  const [creators, setCreators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    schemesApi.list().then(setSchemes).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = schemeId ? { schemeId } : {};

    Promise.all([
      analyticsApi.overview(params),
      analyticsApi.trends({ days, ...params }),
      creatorsApi.list({ limit: 4, ...params }),
    ])
      .then(([kpiData, trendData, creatorData]) => {
        if (!active) return;
        setKpi(kpiData);
        setTrends(trendData);
        setCreators(creatorData);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => { active = false; };
  }, [days, schemeId]);

  if (error) return <div className="card" style={{ color: '#dc2626' }}>Error: {error}</div>;

  const counts = kpi?.sentiment?.counts || { positive: 0, negative: 0, neutral: 0, classified: 0 };
  const pieData = [
    { name: 'Positive', value: counts.positive, pct: kpi?.sentiment?.positivePct ?? 0, color: '#16a34a' },
    { name: 'Neutral', value: counts.neutral, pct: kpi?.sentiment?.neutralPct ?? 0, color: '#eab308' },
    { name: 'Negative', value: counts.negative, pct: kpi?.sentiment?.negativePct ?? 0, color: '#3b82f6' },
  ];

  const kpiCards = [
    {
      label: 'Total Engagements',
      value: (kpi?.totalEngagements ?? 0).toLocaleString(),
      badge: `${kpi?.activeSchemes ?? 0} schemes`,
      tone: 'up',
      sub: `Across last ${days} days`,
    },
    {
      label: 'Total Mentions',
      value: (kpi?.totalMentions ?? 0).toLocaleString(),
      badge: `${counts.classified} classified`,
      tone: 'up',
      sub: 'Posts & citizen comments',
    },
    {
      label: 'Positive Sentiment',
      value: `${kpi?.sentiment?.positivePct ?? 0}%`,
      badge: `${counts.positive} mentions`,
      tone: 'up',
      sub: 'Supportive public feedback',
    },
    {
      label: 'Negative Sentiment',
      value: `${kpi?.sentiment?.negativePct ?? 0}%`,
      badge: `${counts.negative} mentions`,
      tone: 'down',
      sub: 'Complaints & concerns',
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginBottom: '18px', flexWrap: 'wrap' }}>
        <label className="pill-control">
          <Calendar size={14} color="#6b7280" />
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            style={{ border: 'none', background: 'transparent', fontSize: '0.825rem', fontWeight: 500, outline: 'none', cursor: 'pointer' }}
          >
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </label>

        <label className="pill-control">
          <Layers size={14} color="#6b7280" />
          <select
            value={schemeId}
            onChange={(e) => setSchemeId(e.target.value)}
            style={{ border: 'none', background: 'transparent', fontSize: '0.825rem', fontWeight: 500, outline: 'none', cursor: 'pointer' }}
          >
            <option value="">All Schemes</option>
            {schemes.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="kpi-grid-4">
        {kpiCards.map((c) => (
          <div key={c.label} className="card">
            <div className="kpi-card-top">
              <span className="kpi-label">{c.label}</span>
              <span className={`kpi-pill ${c.tone}`}>{c.badge}</span>
            </div>
            <div className="kpi-big-value">{loading ? '...' : c.value}</div>
            <div className="kpi-sub">{c.sub}</div>
          </div>
        ))}
      </div>

      {!loading && (kpi?.totalMentions ?? 0) === 0 ? (
        <EmptyState
          title="No Social Media Data Synced Yet"
          description="Add a government scheme in Scheme Monitoring and trigger a real API sync to populate live analytics."
          action={
            <Link to="/schemes" className="btn-primary" style={{ textDecoration: 'none' }}>
              Go to Scheme Monitoring
            </Link>
          }
        />
      ) : (
        <>
          <div className="charts-grid">
            <div className="card">
              <div className="chart-header">
                <h3>Sentiment over time</h3>
                <div style={{ display: 'flex', gap: '14px', fontSize: '0.78rem', color: '#6b7280' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16a34a' }} /> Positive
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#dc2626' }} /> Negative
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#94a3b8' }} /> Neutral
                  </span>
                </div>
              </div>
              <div className="chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trends}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f3f5" />
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#9ca3af' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#9ca3af' }} />
                    <RechartsTooltip
                      contentStyle={{ borderRadius: '10px', border: '1px solid #eaecf0', boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}
                    />
                    <Line type="monotone" dataKey="positive" stroke="#16a34a" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="negative" stroke="#dc2626" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="neutral" stroke="#94a3b8" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="chart-header">
                <h3>Sentiment by share</h3>
              </div>
              <div style={{ position: 'relative', height: '200px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      innerRadius={62}
                      outerRadius={82}
                      paddingAngle={4}
                      cornerRadius={6}
                      dataKey="value"
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <span style={{ fontSize: '1.45rem', fontWeight: 700, color: '#111827' }}>
                    {(kpi?.totalMentions ?? 0).toLocaleString()}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>Total mentions</span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: '8px', fontSize: '0.8rem' }}>
                {pieData.map((item) => (
                  <div key={item.name} style={{ textAlign: 'center' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#6b7280' }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: item.color }} />
                      {item.name}
                    </div>
                    <div style={{ fontWeight: 700, color: '#111827', marginTop: '2px' }}>{item.pct}%</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bottom-grid">
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="chart-header" style={{ padding: '18px 20px 10px', marginBottom: 0 }}>
                <h3>Top Creators</h3>
                <Link to="/influencers" style={{ fontSize: '0.8rem', color: '#2563eb', textDecoration: 'none', fontWeight: 500 }}>
                  View all
                </Link>
              </div>
              <div className="table-scroll">
                <table>
                <thead>
                  <tr>
                    <th>Creator</th>
                    <th>Platform</th>
                    <th>Followers</th>
                    <th>Avg Views</th>
                  </tr>
                </thead>
                <tbody>
                  {creators.length === 0 ? (
                    <tr><td colSpan={4} style={{ color: '#6b7280', textAlign: 'center' }}>No creators synced yet.</td></tr>
                  ) : (
                    creators.map((c) => (
                      <tr key={c._id}>
                        <td style={{ fontWeight: 500 }}>{c.name}</td>
                        <td style={{ textTransform: 'uppercase', fontSize: '0.75rem', color: '#6b7280' }}>{c.platform}</td>
                        <td>{(c.followersCount ?? 0).toLocaleString()}</td>
                        <td>{(c.avgViews ?? 0).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                </table>
              </div>
            </div>

            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="chart-header" style={{ padding: '18px 20px 10px', marginBottom: 0 }}>
                <h3>Top Monitored Schemes</h3>
                <Link to="/schemes" style={{ fontSize: '0.8rem', color: '#2563eb', textDecoration: 'none', fontWeight: 500 }}>
                  Manage
                </Link>
              </div>
              <div className="table-scroll">
                <table>
                <thead>
                  <tr>
                    <th>Scheme</th>
                    <th>Department</th>
                    <th>Mentions</th>
                    <th>Sentiment</th>
                  </tr>
                </thead>
                <tbody>
                  {schemes.slice(0, 4).map((s) => (
                    <tr key={s._id}>
                      <td style={{ fontWeight: 500 }}>{s.name}</td>
                      <td style={{ color: '#6b7280' }}>{s.department}</td>
                      <td>{s.mentions ?? 0}</td>
                      <td>{s.sentimentScore !== null ? `${s.sentimentScore}/100` : 'Pending'}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
