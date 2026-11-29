import React from 'react';

export function money(amount) {
  if (!amount) return '-';
  const n = Number(amount.value);
  const text = Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : amount.value;
  return `${text} ${amount.currency || ''}`;
}

export function dateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

/** Where a QA case stands: waiting for a human, the AI clear was right, or the officer says the AI was wrong. */
export function ValidationPill({ c }) {
  if (c.tier !== 'QA') return <span className="muted">-</span>;
  const outcome = c.qa_outcome || 'PENDING';
  const text = { PENDING: 'Needs validation', CONFIRMED: 'AI was right', ESCALATED: 'AI was wrong' }[outcome] || outcome;
  return <span className={`pill val ${outcome.toLowerCase()}`}>{text}</span>;
}

export const tierText = (c) => (c.tier === 'QA' ? `AI cleared${c.ai_level ? ` (${c.ai_level})` : ''}` : c.tier);

export function StatusBadge({ status }) {
  return <span className={`badge ${String(status).toLowerCase()}`}>{String(status).replace('_', ' ')}</span>;
}
