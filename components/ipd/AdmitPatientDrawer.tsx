'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search, UserCheck } from 'lucide-react';
import Drawer from './Drawer';
import styles from './ipd.module.css';
import BedPicker, { type PickedBed } from './BedPicker';
import { bedOptions, inr, PAYMENT_METHODS, toLocalInput } from './format';
import { useIpdMutations, usePatient, usePatients, useSettings } from '@/lib/hooks/useQueries';
import { useAuth } from '@/lib/hooks/useAuth';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import type { IpdAdmission, IpdPaymentMethod, Patient } from '@/lib/providers/types';

interface Props {
  open: boolean;
  onClose: () => void;
  onAdmitted: (admission: IpdAdmission) => void;
  activeAdmissions: IpdAdmission[];
  /** Pre-selected bed label (from the bed board) or patient id (from a deep link). */
  initialBed?: string | null;
  initialPatientId?: string | null;
}


export default function AdmitPatientDrawer({ open, onClose, onAdmitted, activeAdmissions, initialBed, initialPatientId }: Props) {
  const { user } = useAuth();
  const { data: settings } = useSettings();
  const { createAdmission } = useIpdMutations();

  const [search, setSearch] = useState('');
  const [patient, setPatient] = useState<Patient | null>(null);
  const [picked, setPicked] = useState<PickedBed | null>(null);
  const [useCustom, setUseCustom] = useState(false);
  const [customBed, setCustomBed] = useState('');
  const [customRate, setCustomRate] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [doctor, setDoctor] = useState('');
  const [admittedAt, setAdmittedAt] = useState(toLocalInput());
  const [advance, setAdvance] = useState('');
  const [method, setMethod] = useState<IpdPaymentMethod>('CASH');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { data: results, isFetching } = usePatients(
    { search: search.trim(), limit: 8 },
    { enabled: open && !patient && search.trim().length >= 2 },
  );
  const { data: deepLinked } = usePatient(open && initialPatientId ? initialPatientId : '');

  const beds = useMemo(() => bedOptions(settings), [settings]);
  const occupiedBeds = useMemo(() => new Set(activeAdmissions.map((a) => a.bedOrRoom.trim().toLowerCase())), [activeAdmissions]);
  const activePatientIds = useMemo(() => new Set(activeAdmissions.map((a) => a.patientId)), [activeAdmissions]);

  // Reset the form every time the drawer opens.
  useEffect(() => {
    if (!open) return;
    setSearch('');
    setPatient(null);
    setCustomBed('');
    setCustomRate('');
    setDiagnosis('');
    setDoctor(user?.doctorName || '');
    setAdmittedAt(toLocalInput());
    setAdvance('');
    setMethod('CASH');
    setReference('');
    setErrors({});
    const preselected = initialBed ? beds.find((b) => b.label === initialBed) : undefined;
    setPicked(preselected ? { label: preselected.label, dailyRate: preselected.dailyRate } : null);
    setUseCustom(beds.length === 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && deepLinked && !patient) setPatient(deepLinked);
  }, [open, deepLinked, patient]);

  const bedLabel = useCustom ? customBed.trim() : picked?.label || '';
  const dailyRate = useCustom ? Number(customRate) || 0 : picked?.dailyRate || 0;

  const validate = () => {
    const next: Record<string, string> = {};
    if (!patient) next.patient = 'Choose the patient to admit.';
    else if (activePatientIds.has(patient.patientId)) next.patient = 'This patient is already admitted.';
    if (!bedLabel) next.bed = 'Choose a bed.';
    else if (occupiedBeds.has(bedLabel.toLowerCase())) next.bed = 'This bed is occupied.';
    if (!diagnosis.trim()) next.diagnosis = 'Enter the reason for admission.';
    if (advance && (Number.isNaN(Number(advance)) || Number(advance) < 0)) next.advance = 'Enter a valid amount.';
    if (useCustom && customRate && Number(customRate) < 0) next.bed = 'Enter a valid daily rate.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (!validate() || !patient) return;
    try {
      const admission = await createAdmission.mutateAsync({
        patientId: patient.patientId,
        bedOrRoom: bedLabel,
        dailyRoomRate: dailyRate,
        diagnosis: diagnosis.trim(),
        attendingDoctor: doctor.trim() || undefined,
        admissionDate: new Date(admittedAt).toISOString(),
        advancePaid: Number(advance) || 0,
        advanceMethod: method,
        advanceReference: reference.trim() || undefined,
      });
      toast(`${patient.name} admitted to ${bedLabel}.`, 'success');
      onAdmitted(admission);
    } catch (err) {
      toast(getErrorMessage(err, 'Could not admit the patient.'), 'error');
    }
  };

  const busy = createAdmission.isPending;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      busy={busy}
      title="Admit patient"
      subtitle="Creates the inpatient record, assigns the bed and records any advance deposit."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
            <UserCheck size={16} /> {busy ? 'Admitting…' : 'Admit patient'}
          </button>
        </>
      }
    >
      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div className="card-title" style={{ marginBottom: 10 }}>Patient</div>
        {patient ? (
          <div className="card card-sm" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{patient.name}</div>
              <div className="text-xs text-secondary">
                {[patient.age ? `${patient.age} yrs` : null, patient.gender, patient.mobile].filter(Boolean).join(' · ')}
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPatient(null)}>Change</button>
          </div>
        ) : (
          <>
            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} aria-hidden />
              <input
                className="form-input"
                style={{ paddingLeft: 32 }}
                placeholder="Search by name or mobile"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search patient"
              />
            </div>
            {search.trim().length >= 2 && (
              <div className={styles.suggestions} role="listbox">
                {isFetching && <div className={styles.suggestion}>Searching…</div>}
                {!isFetching && (results?.data || []).length === 0 && (
                  <div className={styles.suggestion}>No patients found. Register the patient first.</div>
                )}
                {(results?.data || []).map((p) => {
                  const admitted = activePatientIds.has(p.patientId);
                  return (
                    <button
                      key={p.patientId}
                      type="button"
                      className={styles.suggestion}
                      onClick={() => !admitted && setPatient(p)}
                      disabled={admitted}
                      role="option"
                      aria-selected={false}
                    >
                      <strong>{p.name}</strong>{' '}
                      <span className="text-secondary">
                        {[p.age ? `${p.age}y` : null, p.gender, p.mobile].filter(Boolean).join(' · ')}
                        {admitted ? ' · already admitted' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
        {errors.patient && <div className={styles.error}>{errors.patient}</div>}
      </div>

      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div className="flex-between" style={{ marginBottom: 10 }}>
          <div className="card-title" style={{ marginBottom: 0 }}>Bed</div>
          {beds.length > 0 && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setUseCustom((v) => !v)}>
              {useCustom ? 'Choose from rooms' : 'Use an extra bed'}
            </button>
          )}
        </div>
        {useCustom ? (
          <div className={styles.grid2}>
            <input className="form-input" placeholder="Extra cot 1" value={customBed} onChange={(e) => setCustomBed(e.target.value)} aria-label="Bed name" />
            <input className="form-input" inputMode="decimal" placeholder="Daily rate (₹)" value={customRate} onChange={(e) => setCustomRate(e.target.value)} aria-label="Daily rate" />
          </div>
        ) : (
          <BedPicker settings={settings} active={activeAdmissions} value={picked} onChange={setPicked} />
        )}
        {bedLabel && <div className={styles.help}>{bedLabel} · room charges accrue at {inr(dailyRate)} per 24 hours.</div>}
        {errors.bed && <div className={styles.error}>{errors.bed}</div>}
      </div>

      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div className="card-title" style={{ marginBottom: 10 }}>Clinical</div>
        <div className="form-group">
          <label className="form-label" htmlFor="adm-diagnosis">Reason for admission / provisional diagnosis</label>
          <textarea id="adm-diagnosis" className="form-input form-textarea" rows={2} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Dengue fever with thrombocytopenia" />
          {errors.diagnosis && <div className={styles.error}>{errors.diagnosis}</div>}
        </div>
        <div className={styles.grid2}>
          <div className="form-group">
            <label className="form-label" htmlFor="adm-doctor">Attending doctor</label>
            <input id="adm-doctor" className="form-input" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="adm-time">Admitted at</label>
            <input id="adm-time" type="datetime-local" className="form-input" value={admittedAt} max={toLocalInput()} onChange={(e) => setAdmittedAt(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="card card-sm">
        <div className="card-title" style={{ marginBottom: 10 }}>Advance deposit (optional)</div>
        <input className="form-input" inputMode="decimal" placeholder="Amount (₹)" style={{ marginBottom: 10 }} value={advance} onChange={(e) => setAdvance(e.target.value)} aria-label="Advance amount" />
        {Number(advance) > 0 && (
          <>
            <div className={styles.choiceRow} role="radiogroup" aria-label="Payment method" style={{ marginBottom: 10 }}>
              {PAYMENT_METHODS.map((m) => (
                <button key={m.value} type="button" role="radio" aria-checked={method === m.value} className={`${styles.choice} ${method === m.value ? styles.choiceOn : ''}`} onClick={() => setMethod(m.value)}>
                  {m.label}
                </button>
              ))}
            </div>
            <input className="form-input" placeholder="Reference (UPI / card no.)" value={reference} onChange={(e) => setReference(e.target.value)} aria-label="Payment reference" />
          </>
        )}
        {errors.advance && <div className={styles.error}>{errors.advance}</div>}
        <div className={styles.help}>A numbered receipt is created for the deposit.</div>
      </div>
    </Drawer>
  );
}
