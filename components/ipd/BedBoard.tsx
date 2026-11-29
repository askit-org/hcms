'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Bed,
  BedDouble,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DoorOpen,
  IndianRupee,
  Plus,
  Settings,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import styles from './ipd.module.css';
import { bedMatches, currentStayDay, hasTodayNote, initials, inr, patientLine } from './format';
import type { ClinicSettings, IpdAdmission } from '@/lib/providers/types';

interface Props {
  settings?: ClinicSettings | null;
  activeAdmissions: IpdAdmission[];
  onOpenAdmission: (admission: IpdAdmission) => void;
  onAdmitToBed?: (bedLabel: string) => void;
  statusFilter?: 'ALL' | 'OCCUPIED' | 'AVAILABLE' | 'NOTES_DUE';
  searchQuery?: string;
}

/** Ward view: interactive hospital bed census board with live status, rates & clinical rounds */
export default function BedBoard({
  settings,
  activeAdmissions,
  onOpenAdmission,
  onAdmitToBed,
  statusFilter = 'ALL',
  searchQuery = '',
}: Props) {
  const rooms = useMemo(() => settings?.ipdRooms || [], [settings?.ipdRooms]);

  // Unassigned active admissions not matching any configured room bed
  const unassigned = useMemo(
    () =>
      activeAdmissions.filter(
        (a) =>
          !rooms.some((room) =>
            (room.beds || []).some((bed) =>
              bedMatches(a.bedOrRoom, {
                key: '',
                roomName: room.name,
                bedNumber: bed.bedNumber,
                label: `${room.name} - ${bed.bedNumber}`,
                dailyRate: 0,
              }),
            ),
          ),
      ),
    [activeAdmissions, rooms],
  );

  const query = searchQuery.trim().toLowerCase();

  // If no rooms configured yet
  if (rooms.length === 0 && activeAdmissions.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '48px 24px', textAlign: 'center' }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: 'var(--accent-glow)',
            color: 'var(--accent-light)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16,
          }}
        >
          <BedDouble size={28} />
        </div>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 6 }}>No IPD Wards Configured</h3>
        <p style={{ maxWidth: 460, margin: '0 auto 16px', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Add your hospital wards, rooms, daily room rates, and bed numbers under Settings to unlock the live interactive bed census board.
        </p>
        <Link href="/settings?tab=ipd" className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Settings size={14} /> Configure Wards &amp; Beds
        </Link>
      </div>
    );
  }

  // Render an occupied bed unit
  const renderOccupiedCard = (adm: IpdAdmission, label: string) => {
    const notesDue = !hasTodayNote(adm);
    const stayDay = currentStayDay(adm);
    const balance = adm.ledger?.balanceDue ?? adm.balanceDue ?? 0;
    const patientName = adm.patient?.name || adm.patientId;
    const patientInit = initials(patientName);
    const ageSex = [
      adm.patient?.age ? `${adm.patient.age}y` : null,
      adm.patient?.gender ? (adm.patient.gender === 'MALE' ? 'M' : adm.patient.gender === 'FEMALE' ? 'F' : adm.patient.gender) : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div
        key={adm.id}
        role="button"
        tabIndex={0}
        className={`${styles.bedUnit} ${notesDue ? styles.bedUnitAttention : styles.bedUnitOccupied}`}
        onClick={() => onOpenAdmission(adm)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenAdmission(adm);
          }
        }}
        title={`Click to open clinical case sheet for ${patientName}`}
      >
        {/* Unit Header */}
        <div className={styles.bedUnitHead}>
          <div className={styles.bedNumberBadge}>
            <Bed size={13} style={{ color: notesDue ? 'var(--amber, #f59e0b)' : 'var(--red, #ef4444)' }} />
            <span>{label}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span
              className={`${styles.bedStatusPill} ${notesDue ? styles.pillAttention : styles.pillOccupied}`}
            >
              {notesDue ? (
                <>
                  <AlertCircle size={10} /> Round Due
                </>
              ) : (
                <>
                  <CheckCircle2 size={10} /> Occupied
                </>
              )}
            </span>
            <span
              className={styles.bedStatusPill}
              style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}
            >
              Day {stayDay}
            </span>
          </div>
        </div>

        {/* Unit Body */}
        <div className={styles.bedUnitBody}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: notesDue ? 'rgba(245, 158, 11, 0.18)' : 'rgba(239, 68, 68, 0.18)',
                color: notesDue ? 'var(--amber, #f59e0b)' : 'var(--red, #ef4444)',
                fontWeight: 700,
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {patientInit}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className={styles.bedPatientName}>{patientName}</div>
              <div className={styles.bedPatientMeta}>
                {ageSex ? `${ageSex} · ` : ''}
                {adm.admissionNumber}
              </div>
            </div>
          </div>

          {adm.diagnosis && (
            <div style={{ marginTop: 8 }}>
              <span className={styles.bedDiagnosisTag} title={adm.diagnosis}>
                {adm.diagnosis}
              </span>
            </div>
          )}
        </div>

        {/* Unit Footer */}
        <div className={styles.bedUnitFoot}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, overflow: 'hidden' }}>
            <User size={11} style={{ flexShrink: 0 }} />
            <span className="truncate" style={{ maxWidth: 110 }}>
              {adm.attendingDoctor || 'Attending Doctor'}
            </span>
          </div>

          <div>
            {balance > 0 ? (
              <span style={{ fontWeight: 700, color: 'var(--red)', fontSize: '0.74rem' }}>
                {inr(balance)} due
              </span>
            ) : (
              <span style={{ color: 'var(--green)', fontWeight: 600, fontSize: '0.72rem' }}>
                Paid in full ✓
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Render a free bed unit
  const renderFreeCard = (bedNumber: string, label: string, dailyRate: number) => {
    return (
      <div
        key={label}
        className={`${styles.bedUnit} ${styles.bedUnitFree}`}
        onClick={() => onAdmitToBed?.(label)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onAdmitToBed?.(label);
          }
        }}
        title={`Admit a patient to ${label}`}
      >
        {/* Unit Header */}
        <div className={styles.bedUnitHead}>
          <div className={styles.bedNumberBadge}>
            <Bed size={13} style={{ color: 'var(--green, #10b981)' }} />
            <span>{bedNumber}</span>
          </div>
          <span className={`${styles.bedStatusPill} ${styles.pillFree}`}>
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--green, #10b981)',
                boxShadow: '0 0 6px rgba(16, 185, 129, 0.6)',
                display: 'inline-block',
              }}
            />
            Available
          </span>
        </div>

        {/* Unit Body */}
        <div className={styles.bedUnitBody}>
          <div className={styles.bedFreeIllustration}>
            <BedDouble size={22} style={{ opacity: 0.65, color: 'var(--green, #10b981)' }} />
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Available Bed</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {dailyRate > 0 ? `${inr(dailyRate)} / day` : 'Ready for admission'}
            </div>
          </div>
        </div>

        {/* Unit Footer / Direct Admit Trigger */}
        <div style={{ padding: '8px 12px', background: 'rgba(0, 0, 0, 0.04)' }}>
          <button
            type="button"
            className={styles.bedAdmitActionBtn}
            onClick={(e) => {
              e.stopPropagation();
              onAdmitToBed?.(label);
            }}
          >
            <UserPlus size={13} />
            <span>Admit Patient</span>
          </button>
        </div>
      </div>
    );
  };

  // Filter check helper
  const matchesFilterAndSearch = (
    bedNumber: string,
    label: string,
    roomName: string,
    adm?: IpdAdmission,
  ): boolean => {
    // 1. Status Filter
    if (statusFilter === 'OCCUPIED' && !adm) return false;
    if (statusFilter === 'AVAILABLE' && adm) return false;
    if (statusFilter === 'NOTES_DUE' && (!adm || hasTodayNote(adm))) return false;

    // 2. Search Query
    if (query) {
      const matchBed = bedNumber.toLowerCase().includes(query) || label.toLowerCase().includes(query);
      const matchRoom = roomName.toLowerCase().includes(query);
      if (matchBed || matchRoom) return true;

      if (adm) {
        const matchPatient = (adm.patient?.name || '').toLowerCase().includes(query);
        const matchIpdNo = (adm.admissionNumber || '').toLowerCase().includes(query);
        const matchDiag = (adm.diagnosis || '').toLowerCase().includes(query);
        const matchDoc = (adm.attendingDoctor || '').toLowerCase().includes(query);
        return matchPatient || matchIpdNo || matchDiag || matchDoc;
      }
      return false;
    }

    return true;
  };

  let totalVisibleBeds = 0;

  return (
    <div>
      {/* ─── Clear Bed Status Visual Legend ─── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          flexWrap: 'wrap',
          fontSize: '0.78rem',
          color: 'var(--text-secondary)',
          marginBottom: 16,
          padding: '8px 14px',
          background: 'var(--surface-1)',
          borderRadius: 8,
          border: '1px solid var(--border)',
          width: 'fit-content',
        }}
      >
        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Bed Status:</span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef4444', boxShadow: '0 0 6px rgba(239, 68, 68, 0.6)' }} />
          <span style={{ color: '#ef4444', fontWeight: 600 }}>Occupied (Red)</span>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#f59e0b', boxShadow: '0 0 6px rgba(245, 158, 11, 0.6)' }} />
          <span style={{ color: '#f59e0b', fontWeight: 600 }}>Round Due Today (Yellow)</span>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px rgba(16, 185, 129, 0.6)' }} />
          <span style={{ color: '#10b981', fontWeight: 600 }}>Available (Green)</span>
        </div>
      </div>

      {/* ─── Ward Cards ─── */}
      {rooms.map((room) => {
        const beds = room.beds || [];
        const dailyRate = Number(room.dailyRate) || 0;

        // Calculate occupancy metrics for the ward
        const occupiedBedsList = beds.filter((b) =>
          activeAdmissions.some((a) =>
            bedMatches(a.bedOrRoom, {
              key: '',
              roomName: room.name,
              bedNumber: b.bedNumber,
              label: `${room.name} - ${b.bedNumber}`,
              dailyRate,
            }),
          ),
        );
        const occupiedCount = occupiedBedsList.length;
        const totalBedsInWard = beds.length;
        const occupancyPct = totalBedsInWard > 0 ? Math.round((occupiedCount / totalBedsInWard) * 100) : 0;

        // Filter the beds for display
        const visibleBeds = beds.filter((b) => {
          const label = `${room.name} - ${b.bedNumber}`;
          const adm = activeAdmissions.find((a) =>
            bedMatches(a.bedOrRoom, {
              key: '',
              roomName: room.name,
              bedNumber: b.bedNumber,
              label,
              dailyRate,
            }),
          );
          return matchesFilterAndSearch(b.bedNumber, label, room.name, adm);
        });

        totalVisibleBeds += visibleBeds.length;

        // If filtering and this room has no matching beds, don't show the card
        if (visibleBeds.length === 0 && (statusFilter !== 'ALL' || query)) {
          return null;
        }

        return (
          <div key={room.id} className={styles.wardCard}>
            {/* Ward Header Banner */}
            <div className={styles.wardHeader}>
              <div className={styles.wardHeaderMain}>
                <div className={styles.wardIcon}>
                  <Building2 size={18} />
                </div>
                <div>
                  <div className={styles.wardTitle}>
                    <span>{room.name}</span>
                    {room.type && <span className={styles.wardBadge}>{room.type}</span>}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    Inpatient Care Ward · {totalBedsInWard} Bed{totalBedsInWard === 1 ? '' : 's'} Total
                  </div>
                </div>
              </div>

              <div className={styles.wardMetaWrap}>
                {dailyRate > 0 && (
                  <div className={styles.wardRateChip} title="Standard daily room rate">
                    <IndianRupee size={12} />
                    <span>{inr(dailyRate)} / day</span>
                  </div>
                )}

                <div className={styles.wardOccupancyChip}>
                  <span>
                    {occupiedCount} / {totalBedsInWard} Occupied
                  </span>
                  <div className={styles.wardMiniBarTrack} title={`${occupancyPct}% Occupied`}>
                    <div
                      className={styles.wardMiniBarFill}
                      style={{
                        width: `${occupancyPct}%`,
                        background: occupancyPct >= 90 ? 'var(--red)' : occupancyPct > 50 ? 'var(--amber)' : 'var(--accent)',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{occupancyPct}%</span>
                </div>
              </div>
            </div>

            {/* Beds Grid */}
            <div className={styles.wardBedGrid}>
              {visibleBeds.map((bed) => {
                const label = `${room.name} - ${bed.bedNumber}`;
                const adm = activeAdmissions.find((a) =>
                  bedMatches(a.bedOrRoom, {
                    key: '',
                    roomName: room.name,
                    bedNumber: bed.bedNumber,
                    label,
                    dailyRate,
                  }),
                );

                if (adm) {
                  return renderOccupiedCard(adm, bed.bedNumber);
                }
                return renderFreeCard(bed.bedNumber, label, dailyRate);
              })}
            </div>
          </div>
        );
      })}

      {/* ─── Unassigned Inpatients (if any) ─── */}
      {unassigned.length > 0 && (
        <div className={styles.wardCard} style={{ borderColor: 'rgba(245, 158, 11, 0.3)' }}>
          <div className={styles.wardHeader} style={{ background: 'rgba(245, 158, 11, 0.08)' }}>
            <div className={styles.wardHeaderMain}>
              <div
                className={styles.wardIcon}
                style={{ background: 'rgba(245, 158, 11, 0.2)', color: 'var(--amber)' }}
              >
                <AlertCircle size={18} />
              </div>
              <div>
                <div className={styles.wardTitle} style={{ color: 'var(--amber)' }}>
                  <span>Other / Unassigned Beds</span>
                  <span className={styles.wardBadge} style={{ background: 'rgba(245, 158, 11, 0.2)', color: 'var(--amber)' }}>
                    Action Needed
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Patients admitted to bed labels not configured in ward settings
                </div>
              </div>
            </div>

            <div className={styles.wardMetaWrap}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--amber)' }}>
                {unassigned.length} Active Inpatient{unassigned.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          <div className={styles.wardBedGrid}>
            {unassigned
              .filter((adm) => matchesFilterAndSearch(adm.bedOrRoom, adm.bedOrRoom, 'Other', adm))
              .map((adm) => renderOccupiedCard(adm, adm.bedOrRoom))}
          </div>
        </div>
      )}

      {/* No matching beds empty filter state */}
      {totalVisibleBeds === 0 && (rooms.length > 0 || unassigned.length > 0) && (
        <div className="empty-state" style={{ padding: '36px 18px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 8 }}>
            No beds match your current filter{query ? ` for "${query}"` : ''}.
          </p>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Try switching filters to &quot;All Beds&quot; or clearing your search term.
          </span>
        </div>
      )}
    </div>
  );
}
