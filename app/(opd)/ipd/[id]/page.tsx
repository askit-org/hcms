'use client';

import { Suspense, use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRightLeft,
  Bed,
  CheckCircle2,
  Printer,
  Receipt,
  Stethoscope,
  User,
} from 'lucide-react';
import PageTransition from '@/components/PageTransition';
import LoadingScreen from '@/components/LoadingScreen';
import ErrorState from '@/components/ErrorState';
import styles from '@/components/ipd/ipd.module.css';
import VisitsTab from '@/components/ipd/VisitsTab';
import BillingTab from '@/components/ipd/BillingTab';
import { TransferBedForm } from '@/components/ipd/AdmissionDetails';
import { currentStayDay, fmtDate, initials, inr, ledgerOf } from '@/components/ipd/format';
import { useIpdAdmission, useSettings } from '@/lib/hooks/useQueries';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { getDayRounds } from '@/lib/utils/ipd';

type TabKey = 'visits' | 'billing';

interface TabItem {
  key: TabKey;
  label: string;
  icon: typeof Stethoscope;
}

const TABS: TabItem[] = [
  { key: 'visits', label: 'Doctor Visits & Rounds', icon: Stethoscope },
  { key: 'billing', label: 'Billing & Discharge', icon: Receipt },
];

function Workspace({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('IPD', 'canUpdate');
  const { data: admission, isLoading, isError, refetch } = useIpdAdmission(id);
  const { data: settings } = useSettings();

  const tabParam = searchParams.get('tab');
  const requestedTab: TabKey | null = tabParam === 'discharge' ? 'billing' : (tabParam as TabKey | null);
  const [tab, setTab] = useState<TabKey>(
    requestedTab && TABS.some((t) => t.key === requestedTab)
      ? requestedTab
      : 'visits'
  );
  const [showTransfer, setShowTransfer] = useState(false);

  if (isLoading) return <LoadingScreen message="Loading inpatient clinical case sheet…" />;
  if (isError || !admission) {
    return (
      <ErrorState
        title="Admission record not found"
        message="It may have been deleted, or you may not have access to this IPD ward."
        onRetry={() => (isError ? refetch() : router.push('/ipd'))}
      />
    );
  }

  const ledger = ledgerOf(admission, settings);
  const patient = admission.patient;
  const isDischarged = admission.status === 'DISCHARGED';
  const stayDays = currentStayDay(admission);

  const totalVisitsCount = (admission.dayWiseLogs || []).reduce(
    (acc, log) => acc + getDayRounds(log).length,
    0
  );

  return (
    <PageTransition>
      {/* Top back navigation */}
      <div style={{ marginBottom: 12 }}>
        <Link href="/ipd" className="btn btn-ghost btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={15} /> Back to IPD Wards
        </Link>
      </div>

      {/* ── Patient & Inpatient Header Banner ── */}
      <header className={styles.banner}>
        <div className={styles.avatar} aria-hidden>
          {initials(patient?.name)}
        </div>

        <div className={styles.bannerMain}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Link
              href={`/patients/${admission.patientId}`}
              style={{
                fontSize: '1.2rem',
                fontWeight: 800,
                color: 'var(--text-primary)',
                textDecoration: 'none',
              }}
              title="View patient profile"
            >
              {patient?.name || admission.patientId}
            </Link>

            {patient && (
              <span className="text-secondary" style={{ fontSize: '0.86rem' }}>
                ({[patient.age ? `${patient.age}y` : null, patient.gender].filter(Boolean).join(' / ') || 'Patient'})
              </span>
            )}

            {/* Bed Badge with Quick Bed Transfer Action */}
            <span
              style={{
                background: 'rgba(13, 148, 136, 0.12)',
                color: 'var(--accent)',
                padding: '3px 8px',
                borderRadius: 6,
                fontSize: '0.8rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Bed size={13} /> Bed: {admission.bedOrRoom}
              {canEdit && !isDischarged && (
                <button
                  type="button"
                  style={{
                    background: 'rgba(13, 148, 136, 0.16)',
                    border: '1px solid rgba(13, 148, 136, 0.35)',
                    borderRadius: 4,
                    color: 'var(--accent)',
                    cursor: 'pointer',
                    padding: '1px 6px',
                    marginLeft: 2,
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                  onClick={() => setShowTransfer(true)}
                  title="Transfer patient to another bed or room"
                >
                  <ArrowRightLeft size={11} />
                  <span>Change Bed</span>
                </button>
              )}
            </span>

            {/* Status Badge */}
            <span
              className={`badge ${isDischarged ? 'badge-blue' : 'badge-green'}`}
              style={{ fontSize: '0.78rem', fontWeight: 700 }}
            >
              {isDischarged
                ? `⚪ Discharged after ${stayDays} days`
                : `🟢 Admitted · Day ${stayDays}`}
            </span>
          </div>

          <div className={styles.bannerMeta} style={{ marginTop: 6 }}>
            <span>IPD #{admission.admissionNumber}</span>
            <span>
              Admitted: <strong>{fmtDate(admission.admissionDate)}</strong>
            </span>
            {admission.dischargeDate && (
              <span>
                Discharged: <strong>{fmtDate(admission.dischargeDate)}</strong>
              </span>
            )}
            {admission.attendingDoctor && (
              <span>
                Doctor: <strong>{admission.attendingDoctor}</strong>
              </span>
            )}
            {admission.diagnosis && (
              <span>
                Diagnosis: <strong>{admission.diagnosis}</strong>
              </span>
            )}
          </div>

          {(patient?.permanentConditions || []).length > 0 && (
            <div className={styles.bannerTags}>
              {patient!.permanentConditions!.map((c) => (
                <span key={c} className="badge badge-red" style={{ fontSize: '0.72rem' }}>
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Right Financial Overview & Print Button */}
        <div className={styles.bannerMoney}>
          <div className={styles.bannerMoneyLabel}>
            {isDischarged ? 'Final Balance Due' : 'Current Balance Due'}
          </div>
          <div
            className={styles.bannerMoneyValue}
            style={{
              color: ledger.balanceDue > 0 ? 'var(--amber)' : 'var(--green)',
            }}
          >
            {ledger.balanceDue > 0 ? inr(ledger.balanceDue) : 'Settled'}
          </div>
          <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
            Charges: {inr(ledger.grossCharges)} · Paid: {inr(ledger.netPaid)}
          </div>
          <Link
            href={`/ipd/${admission.id}/print`}
            className="btn btn-secondary btn-sm"
            style={{ marginTop: 8, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={14} /> Print Case Sheet
          </Link>
        </div>
      </header>

      {/* ── 2-Tab Architecture: Visits & Billing/Discharge ── */}
      <div className={styles.tabBar} role="tablist" aria-label="Admission sections">
        {TABS.map((t) => {
          const Icon = t.icon;
          const isSelected = tab === t.key;
          let countBadge: string | null = null;

          if (t.key === 'visits') {
            countBadge = `${totalVisitsCount} ${totalVisitsCount === 1 ? 'visit' : 'visits'}`;
          } else if (t.key === 'billing') {
            countBadge = isDischarged
              ? (ledger.balanceDue > 0 ? `${inr(ledger.balanceDue)} due` : 'Discharged')
              : (ledger.balanceDue > 0 ? `${inr(ledger.balanceDue)} due` : 'Running Bill');
          }

          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`ipd-tab-${t.key}`}
              aria-selected={isSelected}
              aria-controls={`ipd-panel-${t.key}`}
              className={styles.tab}
              onClick={() => setTab(t.key)}
            >
              <Icon size={16} />
              <span>{t.label}</span>
              {countBadge && (
                <span
                  className={`badge ${
                    isSelected ? 'badge-teal' : 'badge-ghost'
                  }`}
                  style={{ fontSize: '0.72rem', marginLeft: 4 }}
                >
                  {countBadge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Tab Panels ── */}
      <div role="tabpanel" id={`ipd-panel-${tab}`} aria-labelledby={`ipd-tab-${tab}`}>
        {tab === 'visits' && (
          <VisitsTab
            admission={admission}
            canEdit={canEdit}
            autoAdd={searchParams.get('addRound') === '1'}
          />
        )}

        {tab === 'billing' && (
          <BillingTab
            admission={admission}
            canEdit={canEdit}
          />
        )}
      </div>

      {/* Bed Transfer Drawer */}
      {showTransfer && (
        <TransferBedForm
          onClose={() => setShowTransfer(false)}
          admission={admission}
        />
      )}
    </PageTransition>
  );
}

export default function AdmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense fallback={<LoadingScreen message="Loading inpatient clinical case sheet…" />}>
      <Workspace id={id} />
    </Suspense>
  );
}
