import React, { useCallback, useEffect, useState } from 'react';
import * as api from './api.js';
import { money, dateTime, StatusBadge, ValidationPill, tierText } from './format.jsx';

const PAGE_SIZE = 15;

export default function Queue({ user, tick, onOpen }) {
  const [filters, setFilters] = useState({ status: 'OPEN', tier: '', mine: false, aiLevel: '', qaOutcome: '' });
  const [search, setSearch] = useState('');            // what is typed
  const [q, setQ] = useState('');                      // what is sent to the service (after a short pause in typing)
  const [page, setPage] = useState(0);
  const [result, setResult] = useState({ items: [], total: 0 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);       // AI-cleared monitoring numbers

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.listCases({
        status: filters.status, tier: filters.tier, assignee: filters.mine ? user.user_id : '', q, page, size: PAGE_SIZE,
        aiLevel: filters.aiLevel, qaOutcome: filters.qaOutcome,
      });
      setResult(r); setError('');
      api.aiClearedSummary().then(setSummary).catch(() => setSummary(null));
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [filters, q, page, user.user_id]);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(0); setQ(search.trim()); }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // reload when the filters change, and whenever the live stream says something changed
  useEffect(() => { load(); }, [load, tick]);

  const set = (patch) => { setPage(0); setFilters((f) => ({ ...f, ...patch })); };
  // show the AI-cleared cases, whatever their status (the payment is already released, so "OPEN" would hide validated ones)
  const showCleared = (qaOutcome, aiLevel = '') => set({ tier: 'QA', status: '', qaOutcome, aiLevel });
  const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  return (
    <section>
      <div className="bar">
        <h2>Review queue <small>{result.total} case{result.total === 1 ? '' : 's'}</small></h2>
        <span className="spacer" />
        <label>Search
          <input type="text" className="search" placeholder="Payment id, reference, party, case id" value={search}
                 onChange={(e) => setSearch(e.target.value)} maxLength={100} />
        </label>
        <label>Status
          <select value={filters.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="">All</option>
            {['OPEN', 'CLAIMED', 'DECISION_PENDING', 'RFI_WAITING', 'CLOSED'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>Tier
          <select value={filters.tier} onChange={(e) => set({ tier: e.target.value })}>
            <option value="">All</option><option value="L3">L3 (held payments)</option><option value="QA">AI cleared (released)</option>
          </select>
        </label>
        <label>AI level
          <select value={filters.aiLevel} onChange={(e) => set({ aiLevel: e.target.value })}>
            <option value="">All</option><option value="L1">L1 (score only)</option><option value="L2">L2 (after reasoning)</option>
          </select>
        </label>
        <label>Validation
          <select value={filters.qaOutcome} onChange={(e) => set({ qaOutcome: e.target.value })}>
            <option value="">All</option><option value="PENDING">Needs validation</option>
            <option value="CONFIRMED">AI was right</option><option value="ESCALATED">AI was wrong</option>
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={filters.mine} onChange={(e) => set({ mine: e.target.checked })} /> Mine only</label>
        <button className="ghost" onClick={load} disabled={loading}>Refresh</button>
      </div>

      {summary && summary.total.all > 0 && (
        <div className="strip" aria-label="Payments released by the AI">
          <strong>Released by the AI</strong>
          <button className="stat" onClick={() => showCleared('')}><b>{summary.total.all}</b> in total</button>
          <button className="stat warn" onClick={() => showCleared('PENDING')}><b>{summary.total.pending}</b> need validation</button>
          <button className="stat ok" onClick={() => showCleared('CONFIRMED')}><b>{summary.total.confirmed}</b> AI was right</button>
          <button className="stat bad" onClick={() => showCleared('ESCALATED')}><b>{summary.total.escalated}</b> AI was wrong</button>
          <span className="muted small">
            {['L1', 'L2'].map((lvl) => {
              const n = summary.by_level?.[lvl];
              return n ? <button key={lvl} className="linklike" onClick={() => showCleared('', lvl)}>{lvl}: {n.all} ({n.pending} pending)</button> : null;
            })}
          </span>
        </div>
      )}

      {error && <p className="error">{error}</p>}
      {!error && result.items.length === 0 && !loading && <p className="muted empty">{q ? `No case matches "${q}" with these filters.` : 'No cases match. New ones appear here by themselves.'}</p>}

      {result.items.length > 0 && (
        <table className="cases">
          <thead>
            <tr><th /><th>Payment</th><th>Parties</th><th>Amount</th><th>Floors</th><th>Tier</th><th>Validation</th><th>Status</th><th>Claimed by</th><th>Due</th></tr>
          </thead>
          <tbody>
            {result.items.map((c) => (
              <tr key={c.case_id} onClick={() => onOpen(c.case_id)} className={c.overdue ? 'overdue' : ''}>
                <td>{c.priority === 'HIGH' && <span className="pill high">HIGH</span>}{c.rfi_reply && <span className="pill reply">RFI reply</span>}</td>
                <td><strong>{c.txn_ref || c.payment_id}</strong><div className="muted small">{c.format}</div></td>
                <td>{c.parties?.debtor}<div className="muted small">to {c.parties?.creditor}</div></td>
                <td className="num">{money(c.amount)}</td>
                <td>{(c.floors || []).join(', ')}</td>
                <td>{tierText(c)}</td>
                <td><ValidationPill c={c} /></td>
                <td><StatusBadge status={c.status} /></td>
                <td>{c.claimed_by || <span className="muted">-</span>}</td>
                <td>{dateTime(c.due_at)}{c.overdue && <span className="pill high">overdue</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {pages > 1 && (
        <div className="pager">
          <button className="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} of {pages}</span>
          <button className="ghost" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
