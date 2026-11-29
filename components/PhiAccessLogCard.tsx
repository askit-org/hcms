'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { getProvider } from '@/lib/providers';
import { usePermissions } from '@/lib/hooks/usePermissions';

const RESOURCES = ['', 'PATIENT', 'VISIT', 'IPD', 'BILLING', 'QUEUE'] as const;
const PAGE_SIZE = 25;

/**
 * Read-only "who accessed patient data" log for the clinic's Super Admin. Every read or change of
 * patient, visit, IPD, billing and queue data is recorded server-side and cannot be edited.
 */
export default function PhiAccessLogCard({ staffNames }: { staffNames?: Record<string, string> }) {
  const { isSuperAdmin } = usePermissions();
  const [page, setPage] = useState(1);
  const [resource, setResource] = useState<string>('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['hcms', 'audit', 'phi-access', page, resource],
    queryFn: () => getProvider().listPhiAccess({ page, limit: PAGE_SIZE, resource: resource || undefined }),
    enabled: isSuperAdmin,
  });

  const totalPages = useMemo(() => Math.max(1, Math.ceil((data?.meta.total ?? 0) / PAGE_SIZE)), [data]);

  if (!isSuperAdmin) return null;

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-title" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <ScrollText size={16} /> Patient Data Access Log
        <select
          className="form-input"
          value={resource}
          onChange={(e) => { setResource(e.target.value); setPage(1); }}
          style={{ marginLeft: 'auto', maxWidth: 160, padding: '4px 8px' }}
          aria-label="Filter by record type"
        >
          {RESOURCES.map((r) => (
            <option key={r} value={r}>{r ? r.charAt(0) + r.slice(1).toLowerCase() : 'All records'}</option>
          ))}
        </select>
      </div>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '0 0 10px 0' }}>
        Every view or change of patient data by your staff (and by platform support, if you allowed a support session) is recorded here. Entries cannot be edited or deleted.
      </p>

      {isLoading && <div style={{ fontSize: '0.85rem' }}>Loading…</div>}
      {isError && <div style={{ fontSize: '0.85rem', color: 'var(--red)' }}>Could not load the access log.</div>}

      {data && (
        <div style={{ overflowX: 'auto' }}>
          <table className="table" style={{ width: '100%', fontSize: '0.8rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>When</th>
                <th style={{ textAlign: 'left' }}>Who</th>
                <th style={{ textAlign: 'left' }}>Action</th>
                <th style={{ textAlign: 'left' }}>Record</th>
                <th style={{ textAlign: 'left' }}>Result</th>
              </tr>
            </thead>
            <tbody>
              {data.data.length === 0 && (
                <tr><td colSpan={5} style={{ color: 'var(--text-secondary)' }}>No entries yet.</td></tr>
              )}
              {data.data.map((row) => (
                <tr key={row.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(row.createdAt).toLocaleString()}</td>
                  <td>
                    {staffNames?.[row.userId] || row.userId.slice(0, 8)}
                    {row.supportOperatorEmail && (
                      <div style={{ color: 'var(--amber, #d97706)', fontSize: '0.72rem' }}>via platform support ({row.supportOperatorEmail})</div>
                    )}
                  </td>
                  <td>{row.action}</td>
                  <td>
                    {row.resource}
                    {row.resourceId && <span style={{ color: 'var(--text-muted)' }}> · {row.resourceId.slice(0, 12)}</span>}
                  </td>
                  <td style={{ color: row.statusCode >= 400 ? 'var(--red)' : 'var(--green)' }}>
                    {row.statusCode >= 400 ? `Denied/failed (${row.statusCode})` : 'OK'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <button className="btn btn-ghost btn-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <span style={{ fontSize: '0.8rem' }}>Page {page} of {totalPages}</span>
            <button className="btn btn-ghost btn-xs" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
