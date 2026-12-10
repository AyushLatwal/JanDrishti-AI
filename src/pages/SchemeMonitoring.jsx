import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { schemesApi, ingestionApi } from '../api/client';
import EmptyState from '../components/EmptyState';

export default function SchemeMonitoring() {
  const [schemes, setSchemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [syncingId, setSyncingId] = useState(null);
  const [syncReport, setSyncReport] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', department: '', keywords: '', hashtags: '' });

  const loadSchemes = async () => {
    try {
      const data = await schemesApi.list();
      setSchemes(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadSchemes(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await schemesApi.create({
        name: form.name,
        department: form.department,
        keywords: form.keywords.split(',').map((s) => s.trim()).filter(Boolean),
        hashtags: form.hashtags.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setForm({ name: '', department: '', keywords: '', hashtags: '' });
      setShowForm(false);
      await loadSchemes();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSync = async (schemeId) => {
    setSyncingId(schemeId);
    setSyncReport(null);
    setError('');
    try {
      const res = await ingestionApi.sync({ schemeId });
      setSyncReport(res);
      await loadSchemes();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async (scheme) => {
    if (!window.confirm(`Delete "${scheme.name}" and ALL its posts, comments, problems, and insights from the database?`)) {
      return;
    }
    setError('');
    try {
      await schemesApi.remove(scheme._id);
      await loadSchemes();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1>Scheme Monitoring</h1>
          <p>Manage government schemes and sync live public discussions from social APIs.</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
          <Plus size={16} /> {showForm ? 'Cancel' : 'Add Scheme'}
        </button>
      </div>

      {error && <div className="card" style={{ color: '#ef4444', marginBottom: '16px' }}>{error}</div>}

      {syncReport && (
        <div className="card" style={{ marginBottom: '16px', background: '#f0fdf4', borderColor: '#bbf7d0' }}>
          <strong style={{ display: 'block', marginBottom: '8px' }}>Sync Completed</strong>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.875rem' }}>
            {syncReport.results.map((r) => (
              <span key={r.platform}>
                <strong>{r.platform.toUpperCase()}:</strong> {r.status} ({r.postsFetched ?? 0} posts, {r.commentsFetched ?? 0} comments)
                {r.error ? ` — ${r.error}` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {showForm && (
        <form className="card" onSubmit={handleCreate} style={{ marginBottom: '20px', display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <input className="form-input" required placeholder="Scheme Name (e.g. PM-KISAN)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="form-input" required placeholder="Department (e.g. Agriculture)" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          <input className="form-input" placeholder="Keywords (comma-separated)" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} />
          <input className="form-input" placeholder="Hashtags (comma-separated)" value={form.hashtags} onChange={(e) => setForm({ ...form, hashtags: e.target.value })} />
          <button type="submit" className="btn-primary">Save Scheme</button>
        </form>
      )}

      {loading ? (
        <div className="card">Loading schemes...</div>
      ) : schemes.length === 0 ? (
        <EmptyState
          title="No Schemes Added Yet"
          description="Click 'Add Scheme' above to start monitoring a government initiative."
        />
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Scheme Name</th>
                <th>Department</th>
                <th>Status</th>
                <th>Mentions</th>
                <th>Positive Sentiment</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {schemes.map((scheme) => (
                <tr key={scheme._id}>
                  <td style={{ fontWeight: 500 }}>{scheme.name}</td>
                  <td style={{ color: '#64748b' }}>{scheme.department}</td>
                  <td><span className={`status-badge ${scheme.status.toLowerCase()}`}>{scheme.status}</span></td>
                  <td>{scheme.mentions ?? 0}</td>
                  <td>{scheme.sentimentScore !== null ? `${scheme.sentimentScore}/100` : 'Unprocessed'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <button
                        className="btn-primary"
                        style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                        disabled={syncingId === scheme._id}
                        onClick={() => handleSync(scheme._id)}
                      >
                        <RefreshCw size={14} />
                        {syncingId === scheme._id ? 'Syncing...' : 'Sync APIs'}
                      </button>
                      <button
                        className="btn-secondary"
                        style={{ padding: '6px 10px', color: '#dc2626' }}
                        onClick={() => handleDelete(scheme)}
                        title="Delete scheme and all its data"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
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

