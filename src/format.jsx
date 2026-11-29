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

export function StatusBadge({ status }) {
  return <span className={`badge ${String(status).toLowerCase()}`}>{String(status).replace('_', ' ')}</span>;
}
