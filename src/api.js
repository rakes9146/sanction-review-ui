// Everything the UI knows about the review service lives here: one small function per REST endpoint.
const BASE = '/api/v1/review';
let token = null;

export function setToken(t) { token = t; }
export function getToken() { return token; }

/** A problem+json answer from the service, as an Error the screens can show. */
export class ApiError extends Error {
  constructor(status, title, detail) {
    super(detail || title || `HTTP ${status}`);
    this.status = status;
    this.title = title;
  }
}

function safeJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

async function call(path, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? safeJson(text) : null;
  if (!res.ok) throw new ApiError(res.status, json?.title, json?.detail);
  return { data: json, etag: res.headers.get('ETag') };
}

export const devToken = (userId) => call('/dev/token', { method: 'POST', body: { user_id: userId } }).then((r) => r.data);
export const me = () => call(`${BASE}/me`).then((r) => r.data);

export function listCases({ status, tier, assignee, q, aiLevel, qaOutcome, page = 0, size = 20 }) {
  const p = new URLSearchParams({ page, size });
  if (aiLevel) p.set('ai_level', aiLevel);
  if (qaOutcome) p.set('qa_outcome', qaOutcome);
  if (status) p.set('status', status);
  if (tier) p.set('tier', tier);
  if (assignee) p.set('assignee', assignee);
  if (q) p.set('q', q);
  return call(`${BASE}/cases?${p}`).then((r) => r.data);
}

/** Payments the AI released, counted by AI level and validation outcome: { total, by_level: { L1, L2 } } each { all, pending, confirmed, escalated }. */
export const aiClearedSummary = () => call(`${BASE}/ai-cleared/summary`).then((r) => r.data);

/** Returns { data, etag } - keep the etag, it goes back as If-Match when deciding. */
export const getCase = (id) => call(`${BASE}/cases/${id}`);
export const claim = (id) => call(`${BASE}/cases/${id}/claim`, { method: 'POST' });
export const releaseClaim = (id) => call(`${BASE}/cases/${id}/release-claim`, { method: 'POST' });

export function submitDecision(id, { decision, reason, rfiText }, etag, idempotencyKey) {
  const body = { decision, reason };
  if (decision === 'REQUEST_INFO') body.rfi_text = rfiText;
  return call(`${BASE}/cases/${id}/decisions`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey, 'If-Match': etag },
    body,
  }).then((r) => r.data);
}

export const getDecision = (caseId, decisionId) => call(`${BASE}/cases/${caseId}/decisions/${decisionId}`).then((r) => r.data);

/** Live "something changed" events. The browser cannot set headers on EventSource, hence ?access_token=. */
export function openStream(onEvent) {
  const es = new EventSource(`${BASE}/stream?access_token=${encodeURIComponent(token)}`);
  ['case.created', 'case.updated', 'decision.progress'].forEach((name) =>
    es.addEventListener(name, (e) => onEvent(name, safeJson(e.data) || {})));
  return () => es.close();
}

export function newKey() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
