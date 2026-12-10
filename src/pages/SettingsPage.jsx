import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogOut, CheckCircle, AlertCircle, Link2, Trash2, Activity, ExternalLink, Plus } from 'lucide-react';
import { integrationsApi, ingestionApi } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [status, setStatus] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [geminiStats, setGeminiStats] = useState(null);
  const [geminiKeys, setGeminiKeys] = useState([]);
  const [newKeyForm, setNewKeyForm] = useState({ label: '', apiKey: '' });
  const [addingKey, setAddingKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sData, aData, lData, gData, kData] = await Promise.all([
        integrationsApi.status(),
        integrationsApi.accounts(),
        ingestionApi.logs(),
        integrationsApi.geminiUsage().catch(() => null),
        integrationsApi.geminiKeys().catch(() => []),
      ]);
      setStatus(sData);
      setAccounts(aData);
      setLogs(lData);
      setGeminiStats(gData);
      setGeminiKeys(kData);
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

  const handleTestGemini = async (keyId = null) => {
    setTestingGemini(true);
    setGeminiTestResult(null);
    try {
      const res = await integrationsApi.testGemini(keyId);
      setGeminiTestResult(res);
      await loadAll();
    } catch (err) {
      setGeminiTestResult({ ok: false, message: err.message });
    } finally {
      setTestingGemini(false);
    }
  };

  const handleAddGeminiKey = async (e) => {
    e.preventDefault();
    setAddingKey(true);
    setError('');
    try {
      await integrationsApi.addGeminiKey(newKeyForm);
      setNewKeyForm({ label: '', apiKey: '' });
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingKey(false);
    }
  };

  const handleDeleteGeminiKey = async (id) => {
    try {
      await integrationsApi.deleteGeminiKey(id);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResetUsage = async () => {
    try {
      await integrationsApi.resetGeminiUsage();
      setGeminiTestResult(null);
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

      <div className="card" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h3 style={{ marginBottom: '4px' }}>Gemini API Usage & Live Health</h3>
            <p style={{ fontSize: '0.83rem', color: '#6b7280' }}>
              Tracks MIRA's daily Gemini requests ({geminiStats?.date || 'today'}) and tests whether your key has active quota.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href="https://ai.dev/rate-limit"
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              Google Quota Dashboard <ExternalLink size={14} />
            </a>
            <button type="button" className="btn-secondary" onClick={handleResetUsage}>
              Reset Counter
            </button>
            <button className="btn-primary" onClick={() => handleTestGemini()} disabled={testingGemini}>
              <Activity size={15} />
              {testingGemini ? 'Testing Key...' : 'Test Active Key'}
            </button>
          </div>
        </div>

        {geminiTestResult && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              marginBottom: '14px',
              fontSize: '0.84rem',
              background: geminiTestResult.ok ? '#f0fdf4' : '#fef2f2',
              color: geminiTestResult.ok ? '#166534' : '#991b1b',
              border: `1px solid ${geminiTestResult.ok ? '#bbf7d0' : '#fecaca'}`,
            }}
          >
            <strong>{geminiTestResult.ok ? 'Key Active' : 'Quota / Error'}:</strong> {geminiTestResult.message}
            {geminiTestResult.latencyMs ? ` (${geminiTestResult.latencyMs}ms)` : ''}
            {geminiTestResult.retryAfter ? ` • Retry in ${geminiTestResult.retryAfter}` : ''}
          </div>
        )}

        {geminiStats && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
            <div className="sentiment-item">
              <div className="kpi-title">Active Model</div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{geminiStats.activeModel}</div>
            </div>
            <div className="sentiment-item">
              <div className="kpi-title">Requests Today</div>
              <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{geminiStats.totals?.requestsCount ?? 0}</div>
            </div>
            <div className="sentiment-item">
              <div className="kpi-title">Succeeded Today</div>
              <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#16a34a' }}>{geminiStats.totals?.successCount ?? 0}</div>
            </div>
            <div className="sentiment-item">
              <div className="kpi-title">Quota Errors Today</div>
              <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#dc2626' }}>{geminiStats.totals?.quotaErrorCount ?? 0}</div>
            </div>
          </div>
        )}

        {geminiStats?.models?.length > 0 && (
          <div style={{ marginTop: '12px', fontSize: '0.8rem', color: '#4b5563', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {geminiStats.models.map((m) => (
              <div key={m.model} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '6px 10px', background: '#f9fafb', borderRadius: '8px' }}>
                <span><strong>{m.model}</strong> ({m.requestsCount} reqs, {m.successCount} ok, {m.quotaErrorCount} quota errors)</span>
                <span className={`status-badge ${m.lastStatus === 'ok' ? 'active' : 'monitoring'}`}>
                  {m.lastStatus}{m.retryAfter ? ` • retry in ${m.retryAfter}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: '18px', paddingTop: '16px', borderTop: '1px solid #f1f3f5' }}>
          <h4 style={{ fontSize: '0.9rem', marginBottom: '6px' }}>Gemini API Key Pool (Auto-Rotation Across Accounts)</h4>
          <p style={{ fontSize: '0.8rem', color: '#6b7280', marginBottom: '12px' }}>
            Add Gemini API keys from any Google account. When one key hits its daily limit, MIRA automatically rotates to the next active key without redeploying.
          </p>

          <form onSubmit={handleAddGeminiKey} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '12px' }}>
            <input
              className="form-input"
              required
              placeholder="Label (e.g. Account 2)"
              value={newKeyForm.label}
              onChange={(e) => setNewKeyForm({ ...newKeyForm, label: e.target.value })}
            />
            <input
              className="form-input"
              type="password"
              required
              placeholder="Paste Gemini API Key (AIza...)"
              value={newKeyForm.apiKey}
              onChange={(e) => setNewKeyForm({ ...newKeyForm, apiKey: e.target.value })}
            />
            <button type="submit" className="btn-primary" disabled={addingKey}>
              <Plus size={15} /> {addingKey ? 'Adding...' : 'Add Key'}
            </button>
          </form>

          {geminiKeys.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {geminiKeys.map((k) => (
                <div key={k._id} className="sentiment-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                      {k.label} <span style={{ color: '#6b7280', fontWeight: 400 }}>({k.maskedKey})</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#6b7280' }}>
                      Today: {k.requestsToday} reqs ({k.successToday} ok) • Status: <strong>{k.lastStatus}</strong>
                      {k.retryAfter ? ` • retry in ${k.retryAfter}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                      disabled={testingGemini}
                      onClick={() => handleTestGemini(k._id)}
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '5px 8px', color: '#dc2626' }}
                      onClick={() => handleDeleteGeminiKey(k._id)}
                      title="Remove key"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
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
