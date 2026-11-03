import React, { useState } from 'react';
import * as api from './api.js';

// The seeded reviewers of the service (seed/reviewers.json). Dev login only: it needs REVIEW_DEV_AUTH=true.
const USERS = [
  ['alice', 'Alice Fernandes - L3 officer'],
  ['bob', 'Bob Menon - L3 officer'],
  ['viewer1', 'Vera Iyer - read-only viewer'],
  ['analyst1', 'Anil Rao - analyst (no access to this desk)'],
];

export default function Login({ onToken }) {
  const [userId, setUserId] = useState('alice');
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(fn) {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <h1>Sanctions Review Desk</h1>
      <p className="muted">Synthetic data only. Developer sign-in.</p>
      <label>Reviewer
        <select value={userId} onChange={(e) => setUserId(e.target.value)}>
          {USERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <button disabled={busy} onClick={() => run(async () => onToken((await api.devToken(userId)).access_token))}>Sign in</button>
      <details>
        <summary>Use a JWT instead</summary>
        <textarea rows={4} placeholder="eyJ..." value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <button className="ghost" disabled={busy || !pasted.trim()} onClick={() => run(() => onToken(pasted.trim()))}>Use this token</button>
      </details>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
