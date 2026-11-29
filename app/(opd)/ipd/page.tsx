'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Bed,
  BedDouble,
  CheckCircle2,
  ClipboardList,
  IndianRupee,
  LayoutGrid,
  List,
  Plus,
  Search,
  Settings,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import PageTransition from '@/components/PageTransition';
import LoadingScreen from '@/components/LoadingScreen';
import ErrorState from '@/components/ErrorState';
import BedBoard from '@/components/ipd/BedBoard';
import AdmitPatientDrawer from '@/components/ipd/AdmitPatientDrawer';
import styles from '@/components/ipd/ipd.module.css';
import {
  bedOptions,
  currentStayDay,
  fmtDate,
  hasTodayNote,
  inr,
  ledgerOf,
  localDateKey,
  patientLine,
} from '@/components/ipd/format';
import { useIpdAdmissions, useSettings } from '@/lib/hooks/useQueries';
import { usePermissions } from '@/lib/hooks/usePermissions';
import type { IpdAdmission } from '@/lib/providers/types';

type View = 'board' | 'list';
type StatusFilter = 'ADMITTED' | 'DISCHARGED' | 'ALL';
type BedStatusFilter = 'ALL' | 'OCCUPIED' | 'AVAILABLE' | 'NOTES_DUE';

function IpdCensus() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = usePermissions();
  const canAdmit = hasPermission('IPD', 'canCreate');

  const [view, setView] = useState<View>('board');
  const [status, setStatus] = useState<StatusFilter>('ADMITTED');
  const [bedFilter, setBedFilter] = useState<BedStatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [admitOpen, setAdmitOpen] = useState(!!params.get('admit'));
  const [admitBed, setAdmitBed] = useState<string | null>(null);

  const { data: settings } = useSettings();
  // Occupancy always comes from the active list, independent of the table filter.
  const active = useIpdAdmissions({ status: 'ADMITTED' });
  const listing = useIpdAdmissions({ status, search: search.trim() || undefined });

  const activeAdmissions = useMemo(() => active.data || [], [active.data]);
  const totalBeds = bedOptions(settings).length;
  const occupiedBeds = activeAdmissions.length;
  const freeBeds = Math.max(0, totalBeds - occupiedBeds);
  const occupancyPct = totalBeds > 0 ? Math.round((Math.min(occupiedBeds, totalBeds) / totalBeds) * 100) : 0;

  const kpis = useMemo(() => {
    const today = localDateKey();
    return {
      admitted: occupiedBeds,
      admittedToday: activeAdmissions.filter((a) => localDateKey(a.admissionDate) === today).length,
      notesDue: activeAdmissions.filter((a) => !hasTodayNote(a)).length,
      outstanding: activeAdmissions.reduce((sum, a) => sum + ledgerOf(a).balanceDue, 0),
    };
  }, [activeAdmissions, occupiedBeds]);

  const open = (adm: IpdAdmission) => router.push(`/ipd/${adm.id}`);

  if (active.isLoading) return <LoadingScreen message="Loading inpatient census…" />;
  if (active.isError) return <ErrorState message="Could not load inpatients." onRetry={() => active.refetch()} />;

  const rows = listing.data || [];

  return (
    <PageTransition>
      {/* ─── Top Header Banner ─── */}
      <div className="page-header" style={{ marginBottom: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">Inpatients</h1>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 9px',
                borderRadius: 999,
                fontSize: '0.74rem',
                fontWeight: 600,
                background: 'var(--accent-glow)',
                color: 'var(--accent-light)',
                border: '1px solid rgba(13, 148, 136, 0.25)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--accent-light)',
                  boxShadow: '0 0 8px var(--accent-light)',
                }}
              />
              Live Ward Census
            </span>
          </div>
          <p className="page-subtitle">Real-time bed occupancy, bedside rounds, and inpatient clinical records</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Link
            href="/settings?tab=ipd"
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            title="Configure hospital wards, rooms, and daily room rates"
          >
            <Settings size={14} /> Wards &amp; Beds
          </Link>
          {canAdmit && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setAdmitBed(null);
                setAdmitOpen(true);
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <UserPlus size={16} /> Admit Patient
            </button>
          )}
        </div>
      </div>

      {/* ─── Elevated Interactive KPI Grid ─── */}
      <div className={styles.kpiGrid}>
        {/* Card 1: Bed Occupancy */}
        <div
          className={styles.kpi}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            setView('board');
            setBedFilter('ALL');
          }}
          title="Click to view all beds on the census board"
        >
          <div className={styles.kpiHeader}>
            <span
              className={styles.kpiTag}
              style={{ background: 'var(--accent-glow)', color: 'var(--accent-light)' }}
            >
              BED OCCUPANCY
            </span>
            <div
              className={styles.kpiIconWrap}
              style={{ background: 'var(--accent-glow)', color: 'var(--accent-light)' }}
            >
              <BedDouble size={18} />
            </div>
          </div>
          <div>
            <div className={styles.kpiValue}>
              <span>{totalBeds ? `${Math.min(occupiedBeds, totalBeds)} / ${totalBeds}` : occupiedBeds}</span>
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: occupancyPct >= 90 ? 'var(--red)' : 'var(--accent-light)',
                }}
              >
                ({occupancyPct}%)
              </span>
            </div>
            <div className={styles.kpiLabel}>Total Inpatient Beds</div>
            <div className={styles.kpiProgressTrack}>
              <div
                className={styles.kpiProgressBar}
                style={{
                  width: `${occupancyPct}%`,
                  background:
                    occupancyPct >= 90 ? 'var(--red)' : occupancyPct > 50 ? 'var(--amber)' : 'var(--accent)',
                }}
              />
            </div>
            <div className={styles.kpiSub}>
              {totalBeds ? `${freeBeds} vacant bed${freeBeds === 1 ? '' : 's'} available` : 'No wards configured'}
            </div>
          </div>
        </div>

        {/* Card 2: Admitted Today */}
        <div
          className={styles.kpi}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            setView('list');
            setStatus('ADMITTED');
          }}
          title="Click to view all currently admitted inpatients"
        >
          <div className={styles.kpiHeader}>
            <span
              className={styles.kpiTag}
              style={{ background: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6' }}
            >
              ACTIVE CENSUS
            </span>
            <div
              className={styles.kpiIconWrap}
              style={{ background: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6' }}
            >
              <Users size={18} />
            </div>
          </div>
          <div>
            <div className={styles.kpiValue} style={{ color: '#3b82f6' }}>
              {kpis.admittedToday}
            </div>
            <div className={styles.kpiLabel}>Admitted Today</div>
            <div className={styles.kpiSub}>
              {kpis.admitted} active inpatient{kpis.admitted === 1 ? '' : 's'} in ward
            </div>
          </div>
        </div>

        {/* Card 3: Rounds & Notes Due */}
        <div
          className={`${styles.kpi} ${kpis.notesDue ? styles.kpiWarn : ''}`}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            setView('board');
            setBedFilter(kpis.notesDue > 0 ? 'NOTES_DUE' : 'ALL');
          }}
          title="Click to filter beds requiring clinical progress rounds today"
        >
          <div className={styles.kpiHeader}>
            <span
              className={styles.kpiTag}
              style={{
                background: kpis.notesDue > 0 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.14)',
                color: kpis.notesDue > 0 ? '#f59e0b' : '#10b981',
              }}
            >
              CLINICAL ROUNDS
            </span>
            <div
              className={styles.kpiIconWrap}
              style={{
                background: kpis.notesDue > 0 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.14)',
                color: kpis.notesDue > 0 ? '#f59e0b' : '#10b981',
              }}
            >
              <ClipboardList size={18} />
            </div>
          </div>
          <div>
            <div
              className={styles.kpiValue}
              style={{ color: kpis.notesDue > 0 ? 'var(--amber)' : 'var(--green)' }}
            >
              {kpis.notesDue > 0 ? `${kpis.notesDue} Due` : 'Charted ✓'}
            </div>
            <div className={styles.kpiLabel}>Today&apos;s Bedside Rounds</div>
            <div className={styles.kpiSub}>
              {kpis.notesDue > 0 ? `${kpis.notesDue} patient(s) await round notes` : 'All inpatient rounds completed'}
            </div>
          </div>
        </div>

        {/* Card 4: Outstanding Revenue */}
        <div className={styles.kpi}>
          <div className={styles.kpiHeader}>
            <span
              className={styles.kpiTag}
              style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}
            >
              INPATIENT DUES
            </span>
            <div
              className={styles.kpiIconWrap}
              style={{ background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}
            >
              <IndianRupee size={18} />
            </div>
          </div>
          <div>
            <div className={styles.kpiValue} style={{ color: kpis.outstanding > 0 ? '#ef4444' : 'var(--green)' }}>
              {inr(kpis.outstanding)}
            </div>
            <div className={styles.kpiLabel}>Outstanding Balance</div>
            <div className={styles.kpiSub}>Balance dues across all active stays</div>
          </div>
        </div>
      </div>

      {/* ─── Main Content Canvas (Card) ─── */}
      <div className="card" style={{ padding: '18px 20px' }}>
        {/* Unified Sleek Toolbar */}
        <div className={styles.toolbar}>
          {/* View Toggle */}
          <div className={styles.segmented} role="group" aria-label="View layout">
            <button
              type="button"
              aria-pressed={view === 'board'}
              onClick={() => setView('board')}
              title="Interactive graphical bed board"
            >
              <LayoutGrid size={15} /> Bed Board
            </button>
            <button
              type="button"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
              title="Tabular admissions list"
            >
              <List size={15} /> Inpatient List
            </button>
          </div>

          {/* Board View Quick Status Filters */}
          {view === 'board' && (
            <div className={styles.filterPills} role="group" aria-label="Filter beds">
              <button
                type="button"
                className={`${styles.filterPill} ${bedFilter === 'ALL' ? styles.filterPillActive : ''}`}
                onClick={() => setBedFilter('ALL')}
              >
                All Beds ({totalBeds})
              </button>
              <button
                type="button"
                className={`${styles.filterPill} ${bedFilter === 'OCCUPIED' ? styles.filterPillActive : ''}`}
                onClick={() => setBedFilter('OCCUPIED')}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: 'var(--red, #ef4444)',
                    boxShadow: '0 0 6px rgba(239, 68, 68, 0.6)',
                    display: 'inline-block',
                  }}
                />
                Occupied ({occupiedBeds})
              </button>
              <button
                type="button"
                className={`${styles.filterPill} ${bedFilter === 'AVAILABLE' ? styles.filterPillActive : ''}`}
                onClick={() => setBedFilter('AVAILABLE')}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: 'var(--green, #10b981)',
                    boxShadow: '0 0 6px rgba(16, 185, 129, 0.6)',
                    display: 'inline-block',
                  }}
                />
                Available ({freeBeds})
              </button>
              {kpis.notesDue > 0 && (
                <button
                  type="button"
                  className={`${styles.filterPill} ${bedFilter === 'NOTES_DUE' ? styles.filterPillActive : ''}`}
                  onClick={() => setBedFilter('NOTES_DUE')}
                  style={{ borderColor: bedFilter === 'NOTES_DUE' ? 'var(--amber)' : undefined }}
                >
                  <AlertCircle size={12} style={{ color: 'var(--amber)' }} />
                  <span style={{ color: 'var(--amber)' }}>Rounds Due ({kpis.notesDue})</span>
                </button>
              )}
            </div>
          )}

          {/* List View Status Switcher */}
          {view === 'list' && (
            <div className={styles.segmented} role="group" aria-label="Status filter">
              {(['ADMITTED', 'DISCHARGED', 'ALL'] as StatusFilter[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={status === s}
                  onClick={() => setStatus(s)}
                >
                  {s === 'ADMITTED' ? 'Active Inpatients' : s === 'DISCHARGED' ? 'Discharged' : 'All Admissions'}
                </button>
              ))}
            </div>
          )}

          <div className={styles.toolbarSpacer} />

          {/* Search Box */}
          <div style={{ position: 'relative', minWidth: 240 }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }}
              aria-hidden
            />
            <input
              className="form-input"
              style={{ paddingLeft: 30, fontSize: '0.84rem' }}
              placeholder={
                view === 'board'
                  ? 'Search bed, ward, or patient…'
                  : 'Search name, IPD no, bed, doctor…'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search admissions"
            />
          </div>
        </div>

        {/* ─── View 1: Elevated Interactive Bed Board ─── */}
        {view === 'board' ? (
          <BedBoard
            settings={settings}
            activeAdmissions={activeAdmissions}
            onOpenAdmission={open}
            onAdmitToBed={
              canAdmit
                ? (label) => {
                    setAdmitBed(label);
                    setAdmitOpen(true);
                  }
                : undefined
            }
            statusFilter={bedFilter}
            searchQuery={search}
          />
        ) : listing.isLoading ? (
          <div className="text-sm text-secondary" style={{ padding: '24px 0', textAlign: 'center' }}>
            Loading inpatient records…
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state" style={{ padding: '36px 0', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 12 }}>
              {search
                ? 'No admissions match your search query.'
                : status === 'ADMITTED'
                ? 'No patients are currently admitted in the ward.'
                : 'No inpatient admissions found.'}
            </p>
            {canAdmit && status !== 'DISCHARGED' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setAdmitOpen(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <UserPlus size={14} /> Admit Patient
              </button>
            )}
          </div>
        ) : (
          /* ─── View 2: Refined Tabular List ─── */
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient &amp; Admission</th>
                  <th>Bed &amp; Ward</th>
                  <th>Stay Timeline</th>
                  <th>Clinical Diagnosis</th>
                  <th>Attending Doctor</th>
                  <th className={styles.ledgerNum}>Outstanding</th>
                  <th>Clinical Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((adm) => {
                  const ledger = ledgerOf(adm, settings);
                  const discharged = adm.status === 'DISCHARGED';
                  return (
                    <tr
                      key={adm.id}
                      onClick={() => open(adm)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') open(adm);
                      }}
                      tabIndex={0}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                          {patientLine(adm)}
                        </div>
                        <div className="text-xs text-muted" style={{ fontFamily: 'monospace' }}>
                          {adm.admissionNumber}
                        </div>
                      </td>
                      <td>
                        <span
                          className="badge badge-teal"
                          style={{ fontSize: '0.74rem', fontWeight: 700 }}
                        >
                          <Bed size={11} style={{ marginRight: 4 }} />
                          {adm.bedOrRoom}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{fmtDate(adm.admissionDate)}</div>
                        <div className="text-xs text-secondary">
                          {discharged
                            ? `Discharged ${fmtDate(adm.dischargeDate)} · ${ledger.billableDays}d`
                            : `Day ${currentStayDay(adm)} of stay`}
                        </div>
                      </td>
                      <td className="truncate" style={{ maxWidth: 220 }}>
                        <span
                          style={{
                            background: 'var(--surface-2)',
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontSize: '0.76rem',
                          }}
                        >
                          {adm.diagnosis || 'General Care'}
                        </span>
                      </td>
                      <td>{adm.attendingDoctor || '—'}</td>
                      <td
                        className={styles.ledgerNum}
                        style={{
                          fontWeight: 700,
                          color: ledger.balanceDue > 0 ? 'var(--red)' : 'var(--green)',
                        }}
                      >
                        {ledger.balanceDue > 0 ? `${inr(ledger.balanceDue)} due` : 'Paid ✓'}
                      </td>
                      <td>
                        {discharged ? (
                          <span
                            className={`badge ${ledger.balanceDue > 0 ? 'badge-amber' : 'badge-blue'}`}
                            style={{ fontSize: '0.74rem' }}
                          >
                            {ledger.balanceDue > 0 ? 'Discharged · dues' : 'Discharged'}
                          </span>
                        ) : hasTodayNote(adm) ? (
                          <span
                            className="badge badge-green"
                            style={{
                              fontSize: '0.74rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <CheckCircle2 size={11} /> Charted Today
                          </span>
                        ) : (
                          <span
                            className="badge badge-amber"
                            style={{
                              fontSize: '0.74rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <AlertCircle size={11} /> Round Due
                          </span>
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
        onAdmitted={(adm) => {
          setAdmitOpen(false);
          router.push(`/ipd/${adm.id}`);
        }}
      />
    </PageTransition>
  );
}

export default function IpdPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Loading inpatient census…" />}>
      <IpdCensus />
    </Suspense>
  );
}
