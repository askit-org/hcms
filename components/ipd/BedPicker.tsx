'use client';

import { useMemo } from 'react';
import styles from './ipd.module.css';
import { bedMatches, inr } from './format';
import type { ClinicSettings, IpdAdmission } from '@/lib/providers/types';

export interface PickedBed {
  label: string;
  dailyRate: number;
}

interface Props {
  settings?: ClinicSettings | null;
  /** Active admissions (to mark beds occupied). */
  active: IpdAdmission[];
  /** Admission being moved: its current bed is shown as "current" and not selectable. */
  currentAdmissionId?: string;
  value: PickedBed | null;
  onChange: (bed: PickedBed) => void;
}

/** Clickable bed grid grouped by room, in the app theme (replaces native dropdowns). */
export default function BedPicker({ settings, active, currentAdmissionId, value, onChange }: Props) {
  const rooms = useMemo(() => settings?.ipdRooms || [], [settings?.ipdRooms]);

  if (rooms.length === 0) {
    return <p className={styles.help}>No IPD rooms are set up yet. Add wards and beds under Settings, or type a bed below.</p>;
  }

  return (
    <div className={styles.bedPicker} role="radiogroup" aria-label="Bed">
      {rooms.map((room) => (
        <div key={room.id}>
          <div className={styles.pickRoom}>
            <span>{room.name}{room.type ? ` · ${room.type}` : ''}</span>
            <span>{room.dailyRate ? `${inr(room.dailyRate)}/day` : ''}</span>
          </div>
          <div className={styles.pickGrid}>
            {(room.beds || []).map((bed) => {
              const label = `${room.name} - ${bed.bedNumber}`;
              const option = { key: '', roomName: room.name, bedNumber: bed.bedNumber, label, dailyRate: Number(room.dailyRate) || 0 };
              const holder = active.find((a) => bedMatches(a.bedOrRoom, option));
              const isCurrent = !!holder && holder.id === currentAdmissionId;
              const taken = !!holder && !isCurrent;
              const selected = value?.label === label;
              return (
                <button
                  key={bed.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={taken || isCurrent}
                  className={`${styles.pickBed} ${selected ? styles.pickBedOn : ''}`}
                  style={{
                    borderColor: taken ? 'rgba(239, 68, 68, 0.35)' : !isCurrent ? 'rgba(16, 185, 129, 0.25)' : undefined,
                    background: taken ? 'rgba(239, 68, 68, 0.06)' : undefined,
                  }}
                  onClick={() => onChange({ label, dailyRate: option.dailyRate })}
                  title={taken ? `Occupied by ${holder?.patient?.name || 'another patient'}` : label}
                >
                  <span className={styles.pickBedNo} style={{ color: taken ? 'var(--red, #ef4444)' : undefined }}>
                    {bed.bedNumber}
                  </span>
                  <span
                    className={styles.pickBedSub}
                    style={{
                      color: taken ? 'var(--red, #ef4444)' : !isCurrent ? 'var(--green, #10b981)' : undefined,
                      fontWeight: 600,
                    }}
                  >
                    {isCurrent ? 'Current bed' : taken ? 'Occupied' : 'Available'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
