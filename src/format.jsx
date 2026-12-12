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

const NAME_KIND = { PRIMARY: 'primary name', ALIAS: 'alias', ORIGINAL_SCRIPT: 'original script', WEAK_ALIAS: 'weak alias' };

/** "OFAC 2674" / "UN QDi.001"; null for a hit that is not on a listed party (and for cases from the earlier test list). */
export function listReference(hit) {
  return hit.list_source && hit.list_reference ? `${hit.list_source} ${hit.list_reference}` : null;
}

export function Hit({ hit }) {
  const reference = listReference(hit);
  const alias = hit.listed_name && hit.listed_name !== hit.list_primary_name;
  return (
    <li>
      <strong>{hit.matched_text}</strong>{' '}
      {reference && <span className="pill listref">{reference}</span>}
      {reference && (
        <div>
          Listed as <strong>{hit.list_primary_name || hit.listed_name}</strong>
          {alias && <> (matched {NAME_KIND[hit.listed_name_kind] || 'name'}: {hit.listed_name})</>}
          {hit.programs?.length > 0 && <>, programs {hit.programs.join(', ')}</>}
        </div>
      )}
      <div className="muted small">
        rule {hit.rule_id}, field {hit.field_path}
        {hit.similarity != null && `, similarity ${Number(hit.similarity).toFixed(2)}`}
        {!reference && hit.watchlist_entry_id && `, entry ${hit.watchlist_entry_id}`}
      </div>
    </li>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge ${String(status).toLowerCase()}`}>{String(status).replace('_', ' ')}</span>;
}
