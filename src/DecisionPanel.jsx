import React, { useEffect, useRef, useState } from 'react';
import * as api from './api.js';

const L3 = ['RELEASE', 'REJECT', 'BLOCK', 'REQUEST_INFO'];
const QA = ['QA_CONFIRM', 'QA_ESCALATE'];
const LABELS = { QA_CONFIRM: 'The AI clear was correct', QA_ESCALATE: 'The AI was wrong' };
const label = (o) => LABELS[o] || o.replace('_', ' ');
const TERMINAL = ['APPLIED', 'NOT_APPLIED', 'NO_RESPONSE'];

const STEPS = {
  PENDING_PUBLICATION: 'Saved. Sending to the orchestrator...',
  PENDING_PROCESSING: 'Sent. Waiting for the orchestrator to confirm...',
  APPLIED: 'Applied. The orchestrator confirmed this decision.',
  NOT_APPLIED: 'Not applied.',
  NO_RESPONSE: 'No answer from the orchestrator yet. The case stays locked; a late answer will still count.',
};

const REASONS = {
  STALE_VERSION: 'the payment changed after you opened it',
  WRONG_STATE: 'the payment is no longer waiting for a review',
  ROLE_NOT_ALLOWED: 'your role may not take this decision',
  DUPLICATE: 'this decision was already received',
  UNKNOWN_CASE: 'the orchestrator does not know this case',
  INVALID_DECISION: 'the orchestrator refused this decision',
};

export default function DecisionPanel({ c, etag, user, onChanged }) {
  const options = c.tier === 'QA' ? QA : L3;
  const mine = c.claimed_by === user.user_id;
  const ready = c.status === 'CLAIMED' && mine;

  const [decision, setDecision] = useState(options[0]);
  const [reason, setReason] = useState('');
  const [rfiText, setRfiText] = useState(c.case_pack?.draft_rfi || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);       // { decisionId, status, not_applied_reason }
  const key = useRef(null);                              // Idempotency-Key: kept while a retry could still be the same attempt

  const reasonOk = reason.trim().length >= 10;
  const rfiOk = decision !== 'REQUEST_INFO' || rfiText.trim().length > 0;

  // follow the decision until the orchestrator answers
  useEffect(() => {
    if (!progress || TERMINAL.includes(progress.status)) return undefined;
    const timer = setInterval(async () => {
      try {
        const d = await api.getDecision(c.case_id, progress.decisionId);
        setProgress({ decisionId: d.decision_id, status: d.status, notAppliedReason: d.not_applied_reason });
        if (TERMINAL.includes(d.status)) onChanged();
      } catch { /* keep trying: the stream and the next poll will catch up */ }
    }, 1000);
    return () => clearInterval(timer);
  }, [progress, c.case_id, onChanged]);

  async function submit(e) {
    e.preventDefault();
    if (!key.current) key.current = api.newKey();
    setBusy(true); setError('');
    try {
      const accepted = await api.submitDecision(c.case_id, { decision, reason: reason.trim(), rfiText: rfiText.trim() }, etag, key.current);
      key.current = null;                                // a new decision later gets a new key
      setProgress({ decisionId: accepted.decision_id, status: accepted.status });
    } catch (err) {
      // a network failure (no status) keeps the key, so pressing the button again is a safe retry
      if (err.status) key.current = null;
      if (err.status === 412) { setError('The payment moved on while you were reading. The case was reloaded: check what changed, then decide again.'); onChanged(); }
      else if (err.status === 429) setError('Too many decisions in a minute. Wait a little and try again.');
      else setError(err.message);
    } finally { setBusy(false); }
  }

  const finished = progress && TERMINAL.includes(progress.status);

  return (
    <form className="card decision" onSubmit={submit}>
      <h3>Your decision</h3>
      {!ready && !progress && (
        <p className="muted">
          {c.status === 'OPEN' ? 'Claim the case first.' : c.status === 'DECISION_PENDING' ? 'A decision is already waiting for the orchestrator.' : 'This case is not open for a decision.'}
        </p>
      )}

      {ready && !progress && (
        <>
          <div className="choices">
            {options.map((o) => (
              <label key={o} className={`choice ${o.toLowerCase()} ${decision === o ? 'on' : ''}`}>
                <input type="radio" name="decision" checked={decision === o} onChange={() => setDecision(o)} />
                {label(o)}
              </label>
            ))}
          </div>
          <label>Reason <small className="muted">(at least 10 characters, kept in the audit trail)</small>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {decision === 'REQUEST_INFO' && (
            <label>Message to the customer (RFI)
              <textarea rows={3} value={rfiText} onChange={(e) => setRfiText(e.target.value)} />
            </label>
          )}
          {error && <p className="error">{error}</p>}
          <button disabled={busy || !reasonOk || !rfiOk}>{busy ? 'Sending...' : `Submit: ${label(decision)}`}</button>
        </>
      )}

      {progress && (
        <div className={`progress ${progress.status.toLowerCase()}`}>
          <p><strong>{STEPS[progress.status]}</strong></p>
          {progress.status === 'NOT_APPLIED' && (
            <p>Because {REASONS[progress.notAppliedReason] || progress.notAppliedReason || 'of an unknown reason'}. The case is back with you to look at again.</p>
          )}
          {!finished && <p className="muted small">A 202 answer means saved and queued, not applied.</p>}
          {finished && <button type="button" className="ghost" onClick={() => { setProgress(null); setReason(''); onChanged(); }}>OK</button>}
        </div>
      )}
    </form>
  );
}
