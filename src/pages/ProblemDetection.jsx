import React, { useEffect, useState } from 'react';
import { ShieldAlert, Sparkles, CheckCircle2, Quote } from 'lucide-react';
import { problemsApi, schemesApi } from '../api/client';
import EmptyState from '../components/EmptyState';

const SEVERITY_COLORS = {
  critical: { bg: '#fee2e2', text: '#991b1b', border: '#dc2626' },
  high: { bg: '#ffedd5', text: '#9a3412', border: '#ea580c' },
  medium: { bg: '#fef3c7', text: '#92400e', border: '#d97706' },
  low: { bg: '#e0f2fe', text: '#075985', border: '#0284c7' },
};

export default function ProblemDetection() {
  const [problems, setProblems] = useState([]);
  const [schemes, setSchemes] = useState([]);
  const [schemeId, setSchemeId] = useState('');
  const [loading, setLoading] = useState(true);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [pList, sList] = await Promise.all([
        problemsApi.list(schemeId ? { schemeId } : {}),
        schemesApi.list(),
      ]);
      setProblems(pList);
      setSchemes(sList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [schemeId]);

  const handleDetect = async () => {
    setDetecting(true);
    setError('');
    try {
      const created = await problemsApi.detect(schemeId ? { schemeId } : {});
      setProblems((prev) => [...created, ...prev]);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetecting(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      const updated = await problemsApi.updateStatus(id, status);
      setProblems((prev) => prev.map((p) => (p._id === id ? { ...p, status: updated.status } : p)));
    } catch (err) {
      setError(err.message);
    }
  };

  const criticalCount = problems.filter((p) => p.severity === 'critical' || p.severity === 'high').length;
  const openCount = problems.filter((p) => p.status !== 'resolved').length;
  const resolvedCount = problems.filter((p) => p.status === 'resolved').length;

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>AI Public Problem Detection</h1>
          <p>Automatically clusters citizen complaints, questions, and negative feedback into actionable issues.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <select
            className="pill-control"
            value={schemeId}
            onChange={(e) => setSchemeId(e.target.value)}
          >
            <option value="">All Schemes</option>
            {schemes.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
          <button className="generate-btn" onClick={handleDetect} disabled={detecting}>
            <Sparkles size={16} />
            {detecting ? 'Scanning Feedback...' : 'Detect Problems with AI'}
          </button>
        </div>
      </div>

      <div className="kpi-grid-4" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="card">
          <div className="kpi-card-top">
            <span className="kpi-label">Detected Problems</span>
            <span className="kpi-pill neutral">Total</span>
          </div>
          <div className="kpi-big-value">{problems.length}</div>
          <div className="kpi-sub">Clustered from real citizen feedback</div>
        </div>
        <div className="card">
          <div className="kpi-card-top">
            <span className="kpi-label">Critical / High Severity</span>
            <span className="kpi-pill down">Urgent</span>
          </div>
          <div className="kpi-big-value">{criticalCount}</div>
          <div className="kpi-sub">{openCount} unresolved issues</div>
        </div>
        <div className="card">
          <div className="kpi-card-top">
            <span className="kpi-label">Resolved Issues</span>
            <span className="kpi-pill up">Closed</span>
          </div>
          <div className="kpi-big-value">{resolvedCount}</div>
          <div className="kpi-sub">Departmental action completed</div>
        </div>
      </div>

      {error && <div className="card" style={{ color: '#dc2626', marginBottom: '16px' }}>{error}</div>}

      {loading ? (
        <div className="card">Loading detected public problems...</div>
      ) : problems.length === 0 ? (
        <EmptyState
          title="No Public Problems Detected Yet"
          description="Click 'Detect Problems with AI' to scan real citizen complaints and negative comments in MongoDB and cluster recurring issues."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {problems.map((p) => {
            const sev = SEVERITY_COLORS[p.severity] || SEVERITY_COLORS.medium;
            return (
              <div key={p._id} className="card" style={{ borderLeft: `4px solid ${sev.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
                      <span style={{ background: sev.bg, color: sev.text, fontSize: '0.72rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', textTransform: 'uppercase' }}>
                        <ShieldAlert size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} />
                        {p.severity}
                      </span>
                      <span className="status-badge paused">{p.category.replace(/_/g, ' ')}</span>
                      <span style={{ fontSize: '0.78rem', color: '#6b7280' }}>
                        ~{p.mentionCount} citizen mentions {p.schemeId?.name ? `• ${p.schemeId.name}` : ''}
                      </span>
                    </div>
                    <h3 style={{ fontSize: '1.05rem', marginBottom: '6px' }}>{p.title}</h3>
                  </div>

                  <select
                    className="form-input"
                    style={{ width: 'auto', padding: '6px 10px', fontWeight: 600 }}
                    value={p.status}
                    onChange={(e) => handleStatusChange(p._id, e.target.value)}
                  >
                    <option value="detected">Detected</option>
                    <option value="acknowledged">Acknowledged</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>

                <p style={{ fontSize: '0.875rem', color: '#4b5563', lineHeight: 1.55, marginBottom: '12px' }}>
                  {p.summary}
                </p>

                {p.sampleEvidence?.length > 0 && (
                  <div style={{ background: '#f9fafb', border: '1px solid #f1f3f5', borderRadius: '10px', padding: '12px', marginBottom: '12px' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#6b7280', marginBottom: '6px', textTransform: 'uppercase' }}>
                      Real Citizen Evidence
                    </div>
                    {p.sampleEvidence.map((quote, idx) => (
                      <div key={idx} style={{ fontSize: '0.82rem', color: '#374151', display: 'flex', gap: '6px', marginTop: idx > 0 ? '6px' : 0 }}>
                        <Quote size={13} style={{ flexShrink: 0, marginTop: '3px', color: '#9ca3af' }} />
                        <span>"{quote}"</span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ fontSize: '0.85rem', color: '#2563eb', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={16} />
                  Recommended Action: {p.recommendedAction}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

