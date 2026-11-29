'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BedDouble, ClipboardList, IndianRupee, LayoutGrid, List, Plus, Search, UserPlus, Users } from 'lucide-react';
import PageTransition from '@/components/PageTransition';
import LoadingScreen from '@/components/LoadingScreen';
import ErrorState from '@/components/ErrorState';
import BedBoard from '@/components/ipd/BedBoard';
import AdmitPatientDrawer from '@/components/ipd/AdmitPatientDrawer';
import styles from '@/components/ipd/ipd.module.css';
import { bedOptions, currentStayDay, fmtDate, hasTodayNote, inr, ledgerOf, localDateKey, patientLine } from '@/components/ipd/format';
import { useIpdAdmissions, useSettings } from '@/lib/hooks/useQueries';
import { usePermissions } from '@/lib/hooks/usePermissions';
import type { IpdAdmission } from '@/lib/providers/types';

type View = 'board' | 'list';
type StatusFilter = 'ADMITTED' | 'DISCHARGED' | 'ALL';

function IpdCensus() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = usePermissions();
  const canAdmit = hasPermission('IPD', 'canCreate');

  const [view, setView] = useState<View>('board');
  const [status, setStatus] = useState<StatusFilter>('ADMITTED');
  const [search, setSearch] = useState('');
  const [admitOpen, setAdmitOpen] = useState(!!params.get('admit'));
  const [admitBed, setAdmitBed] = useState<string | null>(null);

  const { data: settings } = useSettings();
  // Occupancy always comes from the active list, independent of the table filter.
  const active = useIpdAdmissions({ status: 'ADMITTED' });
  const listing = useIpdAdmissions({ status, search: search.trim() || undefined });

  const activeAdmissions = useMemo(() => active.data || [], [active.data]);
  const totalBeds = bedOptions(settings).length;

  const kpis = useMemo(() => {
    const today = localDateKey();
    return {
      admitted: activeAdmissions.length,
      admittedToday: activeAdmissions.filter((a) => localDateKey(a.admissionDate) === today).length,
      notesDue: activeAdmissions.filter((a) => !hasTodayNote(a)).length,
      outstanding: activeAdmissions.reduce((sum, a) => sum + ledgerOf(a).balanceDue, 0),
    };
  }, [activeAdmissions]);

  const open = (adm: IpdAdmission) => router.push(`/ipd/${adm.id}`);

  if (active.isLoading) return <LoadingScreen message="Loading inpatients…" />;
  if (active.isError) return <ErrorState message="Could not load inpatients." onRetry={() => active.refetch()} />;

  const rows = listing.data || [];

  return (
    <PageTransition>
      <div className="page-header">
        <div>
          <h1 className="page-title">Inpatients</h1>
          <p className="page-subtitle">Ward census, bed occupancy and admissions</p>
        </div>
        {canAdmit && (
          <button type="button" className="btn btn-primary" onClick={() => { setAdmitBed(null); setAdmitOpen(true); }}>
            <UserPlus size={16} /> Admit patient
          </button>
        )}
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}><BedDouble size={14} /> Occupied beds</div>
          <div className={styles.kpiValue}>{totalBeds ? `${Math.min(kpis.admitted, totalBeds)} / ${totalBeds}` : kpis.admitted}</div>
          <div className={styles.kpiSub}>{totalBeds ? `${Math.max(0, totalBeds - kpis.admitted)} free` : 'No rooms configured'}</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}><Users size={14} /> Admitted today</div>
          <div className={styles.kpiValue}>{kpis.admittedToday}</div>
          <div className={styles.kpiSub}>{kpis.admitted} inpatients in total</div>
        </div>
        <div className={`${styles.kpi} ${kpis.notesDue ? styles.kpiWarn : ''}`}>
          <div className={styles.kpiLabel}><ClipboardList size={14} /> Today&apos;s notes due</div>
          <div className={styles.kpiValue}>{kpis.notesDue}</div>
          <div className={styles.kpiSub}>Patients without a round today</div>
        </div>
        <div className={styles.kpi}>
          <div className={styles.kpiLabel}><IndianRupee size={14} /> Outstanding</div>
          <div className={styles.kpiValue}>{inr(kpis.outstanding)}</div>
          <div className={styles.kpiSub}>Balance due across inpatients</div>
        </div>
      </div>

      <div className="card">
        <div className={styles.toolbar}>
          <div className={styles.segmented} role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')}><LayoutGrid size={14} /> Bed board</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={14} /> List</button>
          </div>
          {view === 'list' && (
            <div className={styles.segmented} role="group" aria-label="Status">
              {(['ADMITTED', 'DISCHARGED', 'ALL'] as StatusFilter[]).map((s) => (
                <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>
                  {s === 'ADMITTED' ? 'Admitted' : s === 'DISCHARGED' ? 'Discharged' : 'All'}
                </button>
              ))}
            </div>
          )}
          <div className={styles.toolbarSpacer} />
          {view === 'list' && (
            <div style={{ position: 'relative', minWidth: 220 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} aria-hidden />
              <input
                className="form-input"
                style={{ paddingLeft: 30 }}
                placeholder="Name, mobile, IPD no or bed"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search admissions"
              />
            </div>
          )}
        </div>

        {view === 'board' ? (
          <BedBoard
            settings={settings}
            activeAdmissions={activeAdmissions}
            onOpenAdmission={open}
            onAdmitToBed={canAdmit ? (label) => { setAdmitBed(label); setAdmitOpen(true); } : undefined}
          />
        ) : listing.isLoading ? (
          <div className="text-sm text-secondary">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <p>{search ? 'No admissions match your search.' : status === 'ADMITTED' ? 'No patients are admitted right now.' : 'No admissions yet.'}</p>
            {canAdmit && status !== 'DISCHARGED' && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdmitOpen(true)}><Plus size={14} /> Admit patient</button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Bed</th>
                  <th>Admitted</th>
                  <th>Diagnosis</th>
                  <th>Doctor</th>
                  <th className={styles.ledgerNum}>Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((adm) => {
                  const ledger = ledgerOf(adm);
                  const discharged = adm.status === 'DISCHARGED';
                  return (
                    <tr
                      key={adm.id}
                      onClick={() => open(adm)}
                      onKeyDown={(e) => { if (e.key === 'Enter') open(adm); }}
                      tabIndex={0}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <div style={{ fontWeight: 600 }}>{patientLine(adm)}</div>
                        <div className="text-xs text-secondary">{adm.admissionNumber}</div>
                      </td>
                      <td>{adm.bedOrRoom}</td>
                      <td>
                        {fmtDate(adm.admissionDate)}
                        <div className="text-xs text-secondary">
                          {discharged ? `Discharged ${fmtDate(adm.dischargeDate)} · ${ledger.billableDays}d` : `Day ${currentStayDay(adm)}`}
                        </div>
                      </td>
                      <td className="truncate" style={{ maxWidth: 220 }}>{adm.diagnosis}</td>
                      <td>{adm.attendingDoctor || '—'}</td>
                      <td className={styles.ledgerNum} style={{ color: ledger.balanceDue > 0 ? 'var(--amber)' : undefined }}>
                        {inr(ledger.balanceDue)}
                      </td>
                      <td>
                        {discharged ? (
                          <span className={`badge ${ledger.balanceDue > 0 ? 'badge-amber' : 'badge-blue'}`}>
                            {ledger.balanceDue > 0 ? 'Discharged · dues' : 'Discharged'}
                          </span>
                        ) : hasTodayNote(adm) ? (
                          <span className="badge badge-green">Charted today</span>
                        ) : (
                          <span className="badge badge-amber">Notes due</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AdmitPatientDrawer
        open={admitOpen}
        onClose={() => setAdmitOpen(false)}
        activeAdmissions={activeAdmissions}
        initialBed={admitBed}
        initialPatientId={params.get('admit')}
        onAdmitted={(adm) => { setAdmitOpen(false); router.push(`/ipd/${adm.id}`); }}
      />
    </PageTransition>
  );
}

export default function IpdPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Loading inpatients…" />}>
      <IpdCensus />
    </Suspense>
  );
}
