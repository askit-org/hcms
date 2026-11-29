'use client';

import { useMemo } from 'react';
import styles from './ipd.module.css';
import { bedMatches, currentStayDay, hasTodayNote, inr } from './format';
import type { ClinicSettings, IpdAdmission } from '@/lib/providers/types';

interface Props {
  settings?: ClinicSettings | null;
  activeAdmissions: IpdAdmission[];
  onOpenAdmission: (admission: IpdAdmission) => void;
  onAdmitToBed?: (bedLabel: string) => void;
}

/** Ward view: every configured bed, its patient and whether today's notes are in. */
export default function BedBoard({ settings, activeAdmissions, onOpenAdmission, onAdmitToBed }: Props) {
  const rooms = useMemo(() => settings?.ipdRooms || [], [settings?.ipdRooms]);

  const unassigned = useMemo(
    () =>
      activeAdmissions.filter(
        (a) =>
          !rooms.some((room) =>
            (room.beds || []).some((bed) =>
              bedMatches(a.bedOrRoom, { key: '', roomName: room.name, bedNumber: bed.bedNumber, label: `${room.name} - ${bed.bedNumber}`, dailyRate: 0 }),
            ),
          ),
      ),
    [activeAdmissions, rooms],
  );

  if (rooms.length === 0 && activeAdmissions.length === 0) {
    return (
      <div className="empty-state">
        <p>No IPD rooms are configured yet. Add wards, rooms and beds under Settings to see the bed board.</p>
      </div>
    );
  }

  const renderOccupied = (adm: IpdAdmission, label: string) => {
    const attention = !hasTodayNote(adm);
    return (
      <button
        key={adm.id}
        type="button"
        className={`${styles.bed} ${attention ? styles.bedAttention : styles.bedOccupied}`}
        onClick={() => onOpenAdmission(adm)}
        title={`${adm.patient?.name || adm.patientId} · ${adm.diagnosis}`}
      >
        <span className={styles.bedNo}>{label}</span>
        <span className={styles.bedText}>{adm.patient?.name || adm.patientId}</span>
        <span className={styles.bedText}>
          Day {currentStayDay(adm)}
          {attention ? ' · notes due' : ''}
          {(adm.ledger?.balanceDue ?? adm.balanceDue) > 0 ? ` · ${inr(adm.ledger?.balanceDue ?? adm.balanceDue)}` : ''}
        </span>
      </button>
    );
  };

  return (
    <div>
      <div className={styles.legend} aria-hidden>
        <span><span className={styles.legendDot} style={{ background: 'var(--accent-glow)' }} />Occupied</span>
        <span><span className={styles.legendDot} style={{ background: 'rgba(245, 158, 11, 0.25)' }} />Today&apos;s notes due</span>
        <span><span className={styles.legendDot} style={{ borderStyle: 'dashed' }} />Free</span>
      </div>

      {rooms.map((room) => {
        const beds = room.beds || [];
        const occupiedCount = beds.filter((bed) =>
          activeAdmissions.some((a) => bedMatches(a.bedOrRoom, { key: '', roomName: room.name, bedNumber: bed.bedNumber, label: `${room.name} - ${bed.bedNumber}`, dailyRate: 0 })),
        ).length;
        return (
          <div key={room.id} className={styles.roomBlock}>
            <div className={styles.roomHead}>
              <span className={styles.roomName}>{room.name}{room.type ? ` · ${room.type}` : ''}</span>
              <span className={styles.roomMeta}>
                {occupiedCount}/{beds.length} occupied{room.dailyRate ? ` · ${inr(room.dailyRate)}/day` : ''}
              </span>
            </div>
            <div className={styles.bedGrid}>
              {beds.map((bed) => {
                const label = `${room.name} - ${bed.bedNumber}`;
                const adm = activeAdmissions.find((a) =>
                  bedMatches(a.bedOrRoom, { key: '', roomName: room.name, bedNumber: bed.bedNumber, label, dailyRate: 0 }),
                );
                if (adm) return renderOccupied(adm, bed.bedNumber);
                return (
                  <button
                    key={bed.id}
                    type="button"
                    className={`${styles.bed} ${styles.bedFree}`}
                    onClick={() => onAdmitToBed?.(label)}
                    disabled={!onAdmitToBed}
                    aria-label={`${label} is free. Admit a patient`}
                  >
                    <span className={styles.bedNo}>{bed.bedNumber}</span>
                    <span className={styles.bedText}>Free{onAdmitToBed ? ' · admit' : ''}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {unassigned.length > 0 && (
        <div className={styles.roomBlock}>
          <div className={styles.roomHead}>
            <span className={styles.roomName}>Other beds</span>
            <span className={styles.roomMeta}>Not in the configured rooms</span>
          </div>
          <div className={styles.bedGrid}>{unassigned.map((a) => renderOccupied(a, a.bedOrRoom))}</div>
        </div>
      )}
    </div>
  );
}
