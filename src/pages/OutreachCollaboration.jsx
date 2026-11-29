import React, { useEffect, useState } from 'react';
import { Plus, Send } from 'lucide-react';
import { outreachApi, schemesApi, creatorsApi } from '../api/client';
import EmptyState from '../components/EmptyState';

export default function OutreachCollaboration() {
  const [campaigns, setCampaigns] = useState([]);
  const [schemes, setSchemes] = useState([]);
  const [creators, setCreators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    schemeId: '',
    creatorId: '',
    title: '',
    verifiedBrief: '',
    recipientEmail: '',
    status: 'draft',
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cList, sList, crList] = await Promise.all([
        outreachApi.list(),
        schemesApi.list(),
        creatorsApi.list({ limit: 50 }),
      ]);
      setCampaigns(cList);
      setSchemes(sList);
      setCreators(crList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await outreachApi.create(form);
      setForm({ schemeId: '', creatorId: '', title: '', verifiedBrief: '', recipientEmail: '', status: 'draft' });
      setShowForm(false);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await outreachApi.update(id, { status });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1>Government Outreach & Collaboration</h1>
          <p>Initiate transparent awareness collaborations and share verified scheme briefs with creators.</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
          <Plus size={16} /> {showForm ? 'Cancel' : 'New Collaboration'}
        </button>
      </div>

      {error && <div className="card" style={{ color: '#ef4444', marginBottom: '16px' }}>{error}</div>}

      {showForm && (
        <form className="card" onSubmit={handleCreate} style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <select className="form-input" required value={form.schemeId} onChange={(e) => setForm({ ...form, schemeId: e.target.value })}>
              <option value="">Select Scheme...</option>
              {schemes.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <select className="form-input" required value={form.creatorId} onChange={(e) => setForm({ ...form, creatorId: e.target.value })}>
              <option value="">Select Creator...</option>
              {creators.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.platform})</option>)}
            </select>
            <input className="form-input" required placeholder="Campaign Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <input className="form-input" type="email" placeholder="Creator Email (optional)" value={form.recipientEmail} onChange={(e) => setForm({ ...form, recipientEmail: e.target.value })} />
          </div>
          <textarea
            className="form-input"
            required
            rows={3}
            placeholder="Verified scheme information brief (eligibility, official portal links, key facts)..."
            value={form.verifiedBrief}
            onChange={(e) => setForm({ ...form, verifiedBrief: e.target.value })}
          />
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="submit" className="btn-primary" onClick={() => setForm((f) => ({ ...f, status: 'sent' }))}>
              <Send size={14} /> Create & Send Invitation
            </button>
            <button type="submit" className="btn-secondary" onClick={() => setForm((f) => ({ ...f, status: 'draft' }))}>
              Save as Draft
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="card">Loading outreach campaigns...</div>
      ) : campaigns.length === 0 ? (
        <EmptyState
          title="No Outreach Campaigns Yet"
          description="Discover relevant creators in Influencer Intelligence and initiate a verified awareness collaboration."
        />
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Scheme</th>
                <th>Creator</th>
                <th>Status</th>
                <th>Update Status</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c._id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{c.title}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{c.verifiedBrief.slice(0, 90)}...</div>
                  </td>
                  <td>{c.schemeId?.name || '-'}</td>
                  <td>{c.creatorId?.name || '-'} ({c.creatorId?.platform})</td>
                  <td><span className="status-badge active">{c.status}</span></td>
                  <td>
                    <select
                      className="form-input"
                      style={{ width: 'auto', padding: '4px 8px' }}
                      value={c.status}
                      onChange={(e) => handleStatusChange(c._id, e.target.value)}
                    >
                      <option value="draft">Draft</option>
                      <option value="sent">Sent</option>
                      <option value="accepted">Accepted</option>
                      <option value="declined">Declined</option>
                      <option value="completed">Completed</option>
                    </select>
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

