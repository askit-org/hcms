'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, ExternalLink, Trash2 } from 'lucide-react';
import styles from './ipd.module.css';
import Drawer from './Drawer';
import BedPicker, { type PickedBed } from './BedPicker';
import { fmtDateTime, inr, toLocalInput } from './format';
import { getDayRounds } from '@/lib/utils/ipd';
import { useIpdAdmissions, useIpdMutations, useSettings } from '@/lib/hooks/useQueries';
import ConfirmModal from '@/components/ConfirmModal';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import type { IpdAdmission } from '@/lib/providers/types';

export function TransferBedForm({ onClose, admission }: { onClose: () => void; admission: IpdAdmission }) {
  const { data: settings } = useSettings();
  const { data: active = [] } = useIpdAdmissions({ status: 'ADMITTED' });
  const { transferBed } = useIpdMutations();
  const hasRooms = (settings?.ipdRooms || []).some((r) => (r.beds || []).length > 0);

  const [picked, setPicked] = useState<PickedBed | null>(null);
  const [custom, setCustom] = useState(!hasRooms);
  const [customBed, setCustomBed] = useState('');
  const [customRate, setCustomRate] = useState('');
  const [at, setAt] = useState(toLocalInput());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const bedLabel = custom ? customBed.trim() : picked?.label || '';
  const dailyRate = custom ? Number(customRate) || 0 : picked?.dailyRate ?? 0;

  const save = async () => {
    if (!bedLabel) return setError('Choose the new bed.');
    try {
      await transferBed.mutateAsync({
        id: admission.id,
        input: { bedOrRoom: bedLabel, dailyRate, transferredAt: new Date(at).toISOString(), note: note.trim() || undefined },
      });
      toast(`Moved to ${bedLabel}.`, 'success');
      onClose();
    } catch (e) {
      toast(getErrorMessage(e, 'Could not transfer the bed.'), 'error');
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      busy={transferBed.isPending}
      title="Transfer bed"
      subtitle={`Currently in ${admission.bedOrRoom}. Room charges switch to the new bed's rate from the transfer time.`}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={transferBed.isPending}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={transferBed.isPending}>{transferBed.isPending ? 'Moving…' : 'Transfer patient'}</button>
        </>
      }
    >
      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div className="flex-between" style={{ marginBottom: 10 }}>
          <div className="card-title" style={{ marginBottom: 0 }}>New bed</div>
          {hasRooms && <button type="button" className="btn btn-ghost btn-xs" onClick={() => setCustom((v) => !v)}>{custom ? 'Choose from rooms' : 'Use an extra bed'}</button>}
        </div>
        {custom ? (
          <div className={styles.grid2}>
            <input className="form-input" placeholder="Extra cot 2" value={customBed} onChange={(e) => { setCustomBed(e.target.value); setError(''); }} aria-label="Bed name" />
            <input className="form-input" inputMode="decimal" placeholder="Daily rate (₹)" value={customRate} onChange={(e) => setCustomRate(e.target.value)} aria-label="Daily rate" />
          </div>
        ) : (
          <BedPicker settings={settings} active={active} currentAdmissionId={admission.id} value={picked} onChange={(b) => { setPicked(b); setError(''); }} />
        )}
        {bedLabel && <div className={styles.help}>{bedLabel} · {inr(dailyRate)} per 24 hours from the transfer time.</div>}
      </div>
      <div className="card card-sm">
        <div className={styles.grid2}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="tx-at">Moved at</label>
            <input id="tx-at" type="datetime-local" className="form-input" value={at} min={toLocalInput(admission.admissionDate)} max={toLocalInput()} onChange={(e) => setAt(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="tx-note">Reason</label>
            <input id="tx-note" className="form-input" placeholder="Shifted to ICU" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
      </div>
      {error && <div className={styles.error} role="alert">{error}</div>}
    </Drawer>
  );
}

interface Props {
  admission: IpdAdmission;
  canEdit: boolean;
  canDelete: boolean;
}

/** Everything about the admission itself (patient, bed, bed history, latest vitals), shown on demand above the steps. */
export default function AdmissionDetails({ admission, canEdit, canDelete }: Props) {
  const router = useRouter();
  const { deleteAdmission } = useIpdMutations();
  const [transferOpen, setTransferOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const p = admission.patient;
  const open = admission.status === 'ADMITTED';

  const latest = useMemo(() => {
    const logs = [...(admission.dayWiseLogs || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    for (const log of logs) {
      const rounds = getDayRounds(log).filter((r) => r.vitals && Object.values(r.vitals).some(Boolean));
      if (rounds.length) return { date: log.date, round: rounds[rounds.length - 1] };
    }
    return null;
  }, [admission.dayWiseLogs]);

  const history = admission.bedHistory?.length
    ? admission.bedHistory
    : [{ bedOrRoom: admission.bedOrRoom, dailyRate: 0, from: admission.admissionDate, to: admission.dischargeDate || null }];

  const remove = async () => {
    try {
      await deleteAdmission.mutateAsync(admission.id);
      toast('Admission deleted.', 'success');
      router.push('/ipd');
    } catch (e) {
      toast(getErrorMessage(e, 'Could not delete the admission.'), 'error');
    } finally {
      setConfirmDelete(false);
    }
  };

  const fact = (label: string, value: React.ReactNode) => (
    <div className={styles.fact}><span className={styles.factLabel}>{label}</span><span style={{ textAlign: 'right' }}>{value}</span></div>
  );

  const v = latest?.round.vitals;

  return (
    <div className={styles.detailsGrid}>
      <div>
        <div className={styles.sectionTitle}>Admission</div>
        <div className={styles.facts}>
          {fact('IPD number', admission.admissionNumber)}
          {fact('Admitted', fmtDateTime(admission.admissionDate))}
          {!open && fact('Discharged', fmtDateTime(admission.dischargeDate))}
          {fact('Doctor', admission.attendingDoctor || '—')}
          {fact('Reason', admission.diagnosis)}
        </div>
      </div>

      <div>
        <div className={`${styles.sectionTitle} flex-between`}>
          <span>Patient</span>
          {p && <Link href={`/patients/${encodeURIComponent(p.patientId)}`} className="btn btn-ghost btn-xs"><ExternalLink size={12} /> Profile</Link>}
        </div>
        <div className={styles.facts}>
          {fact('Mobile', p?.mobile || '—')}
          {p?.guardianName && fact(p.relation ? `Guardian (${p.relation})` : 'Guardian', p.guardianName)}
          {p?.abhaNumber && fact('ABHA', p.abhaNumber)}
          {p?.address && fact('Address', p.address)}
        </div>
        {(p?.permanentConditions || []).length > 0 && (
          <div className={styles.chips}>{(p?.permanentConditions || []).map((c) => <span key={c} className="badge badge-red">{c}</span>)}</div>
        )}
      </div>

      <div>
        <div className={styles.sectionTitle}>Latest vitals</div>
        {v ? (
          <>
            <div className={styles.chips} style={{ marginTop: 0 }}>
              {v.bp && <span className="badge badge-teal">BP {v.bp}</span>}
              {v.pulse && <span className="badge badge-teal">Pulse {v.pulse}</span>}
              {v.temp && <span className="badge badge-teal">Temp {v.temp}°F</span>}
              {v.spo2 && <span className="badge badge-teal">SpO₂ {v.spo2}%</span>}
              {v.respRate && <span className="badge badge-teal">RR {v.respRate}</span>}
              {v.sugar && <span className="badge badge-teal">Sugar {v.sugar}</span>}
            </div>
            <div className={styles.help}>Recorded {latest?.date.slice(0, 10)}{latest?.round.time && /^\d{2}:\d{2}$/.test(latest.round.time) ? ` at ${latest.round.time}` : ''}</div>
          </>
        ) : (
          <p className="text-sm text-secondary" style={{ margin: 0 }}>No vitals recorded yet.</p>
        )}
      </div>

      <div style={{ gridColumn: '1 / -1' }}>
        <div className={`${styles.sectionTitle} flex-between`}>
          <span>Bed history</span>
          {canEdit && open && <button type="button" className="btn btn-secondary btn-xs" onClick={() => setTransferOpen(true)}><ArrowLeftRight size={12} /> Transfer bed</button>}
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Bed</th><th>From</th><th>To</th><th className={styles.ledgerNum}>Rate / day</th></tr></thead>
            <tbody>
              {history.map((h, i) => (
                <tr key={`${h.bedOrRoom}-${i}`}>
                  <td>{h.bedOrRoom}</td>
                  <td>{fmtDateTime(h.from)}</td>
                  <td>{h.to ? fmtDateTime(h.to) : <span className="badge badge-green">Current</span>}</td>
                  <td className={styles.ledgerNum}>{h.dailyRate ? inr(h.dailyRate) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {canDelete && (
        <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--red)' }} onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} /> Delete admission (created by mistake)
          </button>
        </div>
      )}

      {transferOpen && <TransferBedForm onClose={() => setTransferOpen(false)} admission={admission} />}
      <ConfirmModal
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Delete this admission?"
        description={`${admission.admissionNumber} for ${p?.name || admission.patientId} will be removed together with its visits and final bill, and the bed is freed.`}
        confirmText="Delete admission"
        variant="danger"
        isLoading={deleteAdmission.isPending}
      />
    </div>
  );
}
