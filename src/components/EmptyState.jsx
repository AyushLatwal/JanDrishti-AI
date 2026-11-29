import React from 'react';
import { Inbox } from 'lucide-react';

export default function EmptyState({ title, description, action }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
      <Inbox size={36} style={{ color: '#94a3b8', margin: '0 auto 12px' }} />
      <h3 style={{ marginBottom: '6px', color: '#0f172a' }}>{title}</h3>
      <p style={{ color: '#64748b', fontSize: '0.875rem', maxWidth: '480px', margin: '0 auto 16px' }}>
        {description}
      </p>
      {action}
    </div>
  );
}

