import React, { useCallback, useEffect, useState } from 'react';
import * as api from './api.js';
import { money, dateTime, StatusBadge } from './format.jsx';
import DecisionPanel from './DecisionPanel.jsx';

/** The explanation is plain text: lines in capitals are section headings. */
function Explanation({ text }) {
  return (
    <div className="explain">
      {String(text).split('\n').map((line, i) => (
        /^[A-Z][A-Z0-9 ()]+$/.test(line.trim()) ? <h4 key={i}>{line}</h4> : <div key={i}>{line || '\u00a0'}</div>
      ))}
    </div>
  );
}

export default function CaseView({ caseId, user, canDecide, tick, onBack }) {
  const [view, setView] = useState(null);      // { data, etag }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      setView(await api.getCase(caseId));
      setError('');
    } catch (e) { setError(e.message); }
  }, [caseId]);

  // load, and reload whenever the live stream reports a change (the reload is also an audited "view")
  useEffect(() => { load(); }, [load, tick]);

  async function act(fn, done) {
    setBusy(true); setError(''); setNotice('');
    try {
      const r = await fn(caseId);
      setView(r);
      setNotice(done);
    } catch (e) { setError(e.message); await load(); } finally { setBusy(false); }
  }

  if (!view) return <section><button className="ghost" onClick={onBack}>Back to the list</button>{error ? <p className="error">{error}</p> : <p className="muted">Loading...</p>}</section>;

  const c = view.data;
  const pack = c.case_pack || {};
  const mine = c.claimed_by === user.user_id;
  const cleared = c.tier === 'QA';                      // released by the AI: a record to read, nothing to claim or decide
  const canClaim = !cleared && canDecide && c.status === 'OPEN';
  const canRelease = !cleared && canDecide && c.status === 'CLAIMED' && mine;
  const hasPack = Boolean(pack.summary);

  return (
    <section className="case">
      <div className="bar">
        <button className="ghost" onClick={onBack}>Back to the queue</button>
        <h2>{c.txn_ref || c.payment_id} <small>{c.format}</small></h2>
        {cleared ? <span className="pill state ai_released">AI Released{c.ai_level && ` (${c.ai_level})`}</span> : <StatusBadge status={c.status} />}
        {!cleared && c.priority === 'HIGH' && <span className="pill high">HIGH</span>}
        {!cleared && c.overdue && <span className="pill high">overdue</span>}
        {c.rfi_reply && <span className="pill reply">RFI reply received</span>}
        <span className="spacer" />
        {canClaim && <button disabled={busy} onClick={() => act(api.claim, 'You now hold this case.')}>Claim</button>}
        {canRelease && <button className="ghost" disabled={busy} onClick={() => act(api.releaseClaim, 'The case is back in the queue.')}>Release claim</button>}
      </div>

      {error && <p className="error">{error}</p>}
      {notice && <p className="ok">{notice}</p>}
      {!cleared && !canDecide && <p className="muted">Read-only: your role cannot claim or decide.</p>}
      {c.status === 'CLAIMED' && !mine && <p className="muted">Claimed by {c.claimed_by}.</p>}

      {cleared && (
        <div className="card explanation highlight">
          <h3>Why the AI released this payment</h3>
          {hasPack ? <Explanation text={pack.summary} />
            : <p className="muted">This payment was cleared before detailed explanations were recorded.</p>}
        </div>
      )}

      <div className="grid">
        <div className="card">
          <h3>Payment</h3>
          <dl>
            <dt>Amount</dt><dd>{money(c.amount)}</dd>
            <dt>Debtor</dt><dd>{c.parties?.debtor}</dd>
            <dt>Creditor</dt><dd>{c.parties?.creditor}</dd>
            <dt>Payment id</dt><dd className="mono">{c.payment_id}</dd>
            <dt>Version</dt><dd>{c.payment_version}</dd>
            {!cleared && <><dt>Due</dt><dd>{dateTime(c.due_at)}</dd></>}
            <dt>Screening</dt><dd>{c.screening_outcome || '-'}{c.alert_score != null && ` (score ${c.alert_score})`}</dd>
            <dt>Floors</dt><dd>{(c.floors || []).join(', ') || '-'}</dd>
          </dl>
        </div>

        <div className="card">
          <h3>{cleared ? 'Screening hits' : 'Why it is here'}</h3>
          {!cleared && (
            <>
              {(c.reasons || []).length === 0 && <p className="muted">No reasons recorded.</p>}
              <ul>{(c.reasons || []).map((r, i) => <li key={i}><strong>{r.code}</strong> {r.text}</li>)}</ul>
              <h3>Hits</h3>
            </>
          )}
          {(c.hits || []).length === 0 && <p className="muted">No hits.</p>}
          <ul>{(c.hits || []).map((h, i) => (
            <li key={i}><strong>{h.matched_text}</strong> <span className="muted">rule {h.rule_id}, field {h.field_path}, entry {h.watchlist_entry_id}</span></li>
          ))}</ul>
        </div>

        {!cleared && hasPack && (
          <div className="card wide explanation highlight">
            <h3>AI case pack {pack.recommendation && <span className="pill reply">{pack.recommendation}</span>}</h3>
            <Explanation text={pack.summary} />
            {(pack.cited_clauses || []).length > 0 && (
              <>
                <h4>Cited clauses</h4>
                <ul>{pack.cited_clauses.map((cl) => <li key={cl.clause_id}><strong>{cl.clause_id}</strong> {cl.text}</li>)}</ul>
              </>
            )}
            {pack.draft_rfi && <><h4>Draft RFI</h4><blockquote>{pack.draft_rfi}</blockquote></>}
            {pack.draft_notice && <><h4>Draft notice</h4><blockquote>{pack.draft_notice}</blockquote></>}
            <p className="muted small">The AI only suggests. The decision below is yours.</p>
          </div>
        )}

        {!cleared && canDecide && (
          <DecisionPanel
            key={c.case_id}
            c={c} etag={view.etag} user={user} onChanged={load}
          />
        )}

        <div className="card wide">
          <h3>Timeline</h3>
          <ul className="timeline">
            {[...(c.timeline || [])].reverse().map((t, i) => (
              <li key={i}><span className="muted">{dateTime(t.at)}</span> <strong>{t.action}</strong> {t.by && <>by {t.by}</>} {t.detail && <span className="muted">- {t.detail}</span>}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
