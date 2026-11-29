import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, RotateCcw, X, MessageSquare } from 'lucide-react';
import { problemsApi } from '../api/client';

const QUICK_PROMPTS = [
  'What is the most urgent public problem?',
  'Summarize top citizen complaints & evidence',
  'What immediate actions should the department take?',
];

export default function ProblemChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! Ask me anything about detected public problems, citizen complaints, or recommended departmental actions.',
    },
  ]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (open) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const sendQuestion = async (textToAsk) => {
    const q = (textToAsk ?? question).trim();
    if (!q || asking) return;

    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setQuestion('');
    setAsking(true);

    try {
      const res = await problemsApi.chat({
        question: q,
        history: messages.slice(-6),
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Unable to answer right now: ${err.message}` },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <>
      {open && (
        <div className="floating-chat-panel card">
          <div className="chart-header" style={{ paddingBottom: '10px', borderBottom: '1px solid #f1f3f5', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Bot size={18} color="#2563eb" />
              <h3>AI Problem Assistant</h3>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                onClick={() => setMessages([messages[0]])}
                title="Clear chat"
              >
                <RotateCcw size={13} />
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                onClick={() => setOpen(false)}
                title="Minimize"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={asking}
                onClick={() => sendQuestion(qp)}
                style={{
                  fontSize: '0.72rem',
                  padding: '4px 8px',
                  borderRadius: '999px',
                  border: '1px solid #e5e7eb',
                  background: '#f9fafb',
                  color: '#374151',
                  cursor: 'pointer',
                }}
              >
                {qp}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '4px' }}>
            {messages.map((m, idx) => (
              <div
                key={idx}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  background: m.role === 'user' ? '#111827' : '#f3f4f6',
                  color: m.role === 'user' ? '#ffffff' : '#111827',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  fontSize: '0.83rem',
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {m.text}
              </div>
            ))}
            {asking && (
              <div style={{ alignSelf: 'flex-start', background: '#f3f4f6', color: '#6b7280', padding: '8px 12px', borderRadius: '12px', fontSize: '0.82rem' }}>
                Analyzing real citizen problems...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            style={{ display: 'flex', gap: '8px', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #f1f3f5' }}
          >
            <input
              className="form-input"
              placeholder="Ask about detected problems..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={asking}
            />
            <button type="submit" className="btn-primary" disabled={asking || !question.trim()}>
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="floating-chat-fab"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Minimize AI Assistant' : 'Open AI Assistant'}
        title={open ? 'Minimize AI Assistant' : 'Ask AI Problem Assistant'}
      >
        {open ? <X size={22} /> : <MessageSquare size={22} />}
      </button>
    </>
  );
}

