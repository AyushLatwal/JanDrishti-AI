import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogOut, CheckCircle, AlertCircle, Link2, Trash2 } from 'lucide-react';
import { integrationsApi, ingestionApi } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [status, setStatus] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sData, aData, lData] = await Promise.all([
        integrationsApi.status(),
        integrationsApi.accounts(),
        ingestionApi.logs(),
      ]);
      setStatus(sData);
      setAccounts(aData);
      setLogs(lData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('connected') === 'meta') {
      setBanner(`Successfully connected ${params.get('count') || ''} Facebook/Instagram account(s)!`);
    } else if (params.get('meta_error')) {
      setError(params.get('meta_error'));
    }
    loadAll();
  }, [location.search]);

  const handleConnectMeta = async () => {
    setConnecting(true);
    setError('');
    try {
      const data = await integrationsApi.metaAuthUrl();
      window.location.href = data.url;
    } catch (err) {
      setError(err.message);
      setConnecting(false);
    }
  };

  const handleDisconnect = async (id) => {
    try {
      await integrationsApi.disconnectAccount(id);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1>Settings & API Integrations</h1>
          <p>Connect official Government Facebook Pages & Instagram accounts, and monitor API status.</p>
        </div>
        {user && (
          <button className="btn-secondary" onClick={logout}>
            <LogOut size={16} /> Sign Out
          </button>
        )}
      </div>

      {banner && (
        <div className="card" style={{ marginBottom: '16px', background: '#f0fdf4', borderColor: '#bbf7d0', color: '#166534' }}>
          {banner}
        </div>
      )}
      {error && (
        <div className="card" style={{ marginBottom: '16px', background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c' }}>
          {error}
        </div>
      )}

      {user && (
        <div className="card" style={{ marginBottom: '20px' }}>
          <h3 style={{ marginBottom: '8px' }}>Authenticated Officer</h3>
          <p style={{ fontSize: '0.875rem', color: '#4b5563' }}>
            <strong>{user.name}</strong> • {user.email} • {user.department} ({user.role})
          </p>
        </div>
      )}

      <div className="card" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h3 style={{ marginBottom: '4px' }}>Connected Government Accounts (Facebook & Instagram)</h3>
            <p style={{ fontSize: '0.83rem', color: '#6b7280' }}>
              Authorize any Department Facebook Page and its linked Instagram Business account to monitor posts & citizen comments.
            </p>
          </div>
          <button
            className="btn-primary"
            style={{ backgroundColor: '#1877F2' }}
            onClick={handleConnectMeta}
            disabled={connecting}
          >
            <Link2 size={16} />
            {connecting ? 'Redirecting to Meta...' : 'Continue with Facebook & Instagram'}
          </button>
        </div>

        {accounts.length === 0 ? (
          <p style={{ fontSize: '0.84rem', color: '#6b7280' }}>
            {status?.metaOAuth?.configured ? (
              "No OAuth accounts connected yet. Click 'Continue with Facebook & Instagram' above to authorize a Department Page."
            ) : (
              <>
                No OAuth accounts connected yet. (To enable the button above, set <code>META_APP_ID</code> and{' '}
                <code>META_APP_SECRET</code> in <code>backend/.env</code> and add{' '}
                <code>http://localhost:5000/api/v1/integrations/meta/callback</code> to Valid OAuth Redirect URIs in your Meta App.)
              </>
            )}
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            {accounts.map((acc) => (
              <div key={acc._id} className="sentiment-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span className="status-badge active" style={{ textTransform: 'uppercase', marginBottom: '6px' }}>
                    {acc.platform}
                  </span>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{acc.name}</div>
                  <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                    ID: {acc.accountId} {acc.username ? `• @${acc.username}` : ''}
                  </div>
                </div>
                <button
                  className="btn-secondary"
                  style={{ padding: '6px 10px', color: '#dc2626' }}
                  onClick={() => handleDisconnect(acc._id)}
                  title="Disconnect account"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="card">Loading integration status...</div>
      ) : (
        <>
          <div className="platform-grid" style={{ marginBottom: '24px' }}>
            {status &&
              Object.entries(status).map(([key, val]) => (
                <div key={key} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <p className="kpi-title" style={{ marginBottom: '4px' }}>{key}</p>
                    <p style={{ fontSize: '0.85rem', color: val.configured ? '#065f46' : '#92400e', fontWeight: 600 }}>
                      {val.configured ? 'Configured' : 'Missing Credentials'}
                    </p>
                  </div>
                  {val.configured ? <CheckCircle color="#10b981" size={20} /> : <AlertCircle color="#f59e0b" size={20} />}
                </div>
              ))}
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Scheme</th>
                  <th>Platform</th>
                  <th>Status</th>
                  <th>Posts / Comments</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>
                      No ingestion runs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l._id}>
                      <td>{new Date(l.startedAt).toLocaleString()}</td>
                      <td>{l.schemeId?.name || '-'}</td>
                      <td style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 600 }}>{l.platform}</td>
                      <td><span className="status-badge monitoring">{l.status}</span></td>
                      <td>{l.postsFetched} / {l.commentsFetched}</td>
                      <td style={{ color: '#64748b', fontSize: '0.8rem' }}>{l.errorMessage || 'OK'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
