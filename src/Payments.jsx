import React, { useCallback, useEffect, useState } from 'react';
import * as api from './api.js';
import { money, dateTime } from './format.jsx';

const PAGE_SIZE = 15;
const REFRESH_MS = 10000;
const MAX_REFERENCES = 3;

const TABS = [
  ['', 'All'],
  ['AUTO_RELEASED', 'Auto Released'],
  ['AI_RELEASED', 'AI Released'],
  ['PENDING_L3', 'Pending L3 Approval'],
  ['L3_RELEASED', 'L3 Approval Released'],
];

const STATUS = {
  AUTO_RELEASED: 'Auto Released',
  AI_RELEASED: 'AI Released',
  PENDING_L3: 'Pending L3 Approval',
  L3_RELEASED: 'L3 Approval Released',
  REJECTED_OR_BLOCKED: 'Rejected / Blocked',
  IN_PROGRESS: 'In progress',
};

function releasedBy(p) {
  if (p.category === 'AUTO_RELEASED') return 'Screening';
  if (p.category === 'AI_RELEASED') return `AI ${p.ai_level}`;
  if (p.category === 'L3_RELEASED') return 'L3 officer';
  return '-';
}

export default function Payments({ view, onView, tick, onOpen }) {
  const { category, page, search } = view;
  const [q, setQ] = useState(search.trim());            // what is sent to the service (after a short pause in typing)
  const [result, setResult] = useState({ items: [], total: 0, counts: {} });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setResult(await api.listPayments({ category, q, page, size: PAGE_SIZE }));
      setError('');
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [category, q, page]);

  useEffect(() => {
    if (search.trim() === q) return undefined;
    const timer = setTimeout(() => { setQ(search.trim()); onView({ page: 0 }); }, 350);
    return () => clearTimeout(timer);
  }, [search, q, onView]);

  // reload on a filter change, on a live case event, and every few seconds (screening releases send no event to the browser)
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => {
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  return (
    <section>
      <div className="bar">
        <h2>Payments</h2>
        <span className="spacer" />
        <input type="text" className="search" aria-label="Search payments" placeholder="Search reference, party, payment id or OFAC / UN number"
               value={search} onChange={(e) => onView({ search: e.target.value })} maxLength={100} />
      </div>

      <div className="tabs" role="tablist">
        {TABS.map(([key, name]) => (
          <button key={name} role="tab" aria-selected={category === key} className={`tab ${category === key ? 'on' : ''}`}
                  onClick={() => onView({ category: key, page: 0 })}>
            {name} <b>{result.counts?.[key || 'ALL'] ?? ''}</b>
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!error && !loading && result.items.length === 0 && <p className="muted empty">No payments here.</p>}

      {result.items.length > 0 && (
        <table className="cases">
          <thead>
            <tr><th>Reference</th><th>Parties</th><th>Amount</th><th>Status</th><th>Released by</th><th>Updated</th></tr>
          </thead>
          <tbody>
            {result.items.map((p) => (
              <tr key={p.payment_id} onClick={() => p.case_id && onOpen(p.case_id)} className={p.case_id ? '' : 'plain'}
                  title={p.case_id ? 'Open the details' : 'Released by screening: nothing matched'}>
                <td><strong>{p.txn_ref || p.payment_id}</strong><div className="muted small">{p.format}</div>
                  {p.list_references?.length > 0 && (
                    <div>{p.list_references.slice(0, MAX_REFERENCES).map((r) => <span key={r} className="pill listref">{r}</span>)}
                      {p.list_references.length > MAX_REFERENCES && <span className="muted small">+{p.list_references.length - MAX_REFERENCES}</span>}
                    </div>
                  )}
                </td>
                <td>{p.parties?.debtor || '-'}{p.parties?.creditor && <div className="muted small">to {p.parties.creditor}</div>}</td>
                <td className="num">{money(p.amount)}</td>
                <td><span className={`pill state ${p.category.toLowerCase()}`}>{STATUS[p.category] || p.category}</span></td>
                <td>{releasedBy(p)}</td>
                <td>{dateTime(p.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {pages > 1 && (
        <div className="pager">
          <button className="ghost" disabled={page === 0} onClick={() => onView({ page: page - 1 })}>Previous</button>
          <span>Page {page + 1} of {pages}</span>
          <button className="ghost" disabled={page + 1 >= pages} onClick={() => onView({ page: page + 1 })}>Next</button>
        </div>
      )}
    </section>
  );
}
