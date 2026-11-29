'use client';

import { useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import DoseSelector, { DurationSelect } from '@/components/DoseSelector';
import InstructionPicker from '@/components/InstructionPicker';
import { parseDoseToWords } from '@/lib/medicationInstructions';
import { useMedicineMutations, useMedicines } from '@/lib/hooks/useQueries';
import { toast } from '@/components/Toast';
import type { PrescribedMedicine } from '@/lib/providers/types';

export interface RoundMedicine extends PrescribedMedicine {
  /** Stored duration (kept in the round's `timing` field). */
  duration: string;
}

/**
 * Medicine entry used by IPD rounds and discharge: the same inventory search, dose selector,
 * duration select and instruction picker as the OPD prescription, so staff learn one flow.
 */
export default function MedicineSearch({
  value,
  onChange,
  emptyText = 'Search and add medicines above',
}: {
  value: RoundMedicine[];
  onChange: (next: RoundMedicine[]) => void;
  emptyText?: string;
}) {
  const { data: inventory = [] } = useMedicines();
  const { create } = useMedicineMutations();
  const [query, setQuery] = useState('');

  const matches = inventory
    .filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()) && !value.some((v) => v.name === m.name))
    .slice(0, 50);

  const add = (m: { id?: number; name: string; defaultDose?: string; defaultDuration?: string }) => {
    onChange([...value, { medicineId: m.id, name: m.name, dose: m.defaultDose || '1-0-1', duration: m.defaultDuration || '5 days', instructions: '' }]);
    setQuery('');
  };

  const addNew = async () => {
    const name = query.trim();
    if (!name) return;
    try {
      const created = await create.mutateAsync({ name, category: 'Other', defaultDose: '1-0-1', defaultDuration: '5 days' });
      add(created);
      toast(`Added "${name}" to the medicine list.`, 'success');
    } catch {
      add({ name, defaultDose: '1-0-1', defaultDuration: '5 days' });
    }
  };

  const patch = (i: number, p: Partial<RoundMedicine>) => onChange(value.map((m, idx) => (idx === i ? { ...m, ...p } : m)));

  return (
    <div>
      <div style={{ position: 'relative', zIndex: 20, marginBottom: 12 }}>
        <div className="search-input-wrap">
          <span className="s-icon"><Search /></span>
          <input className="search-input" placeholder="Search medicine to add…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search medicine" />
        </div>
        {query.trim() !== '' && (
          <div className="search-dropdown">
            {matches.map((m) => (
              <div key={m.id ?? m.name} className="search-result" onClick={() => add(m)}>
                <div className="sr-name">{m.name}</div>
                <div className="sr-meta">{[m.category, parseDoseToWords(m.defaultDose).en || m.defaultDose, m.defaultDuration].filter(Boolean).join(' · ')}</div>
              </div>
            ))}
            <div
              className="search-result"
              style={{ color: 'var(--accent)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={addNew}
            >
              <Plus size={15} /> Add &quot;{query.trim()}&quot; as new medicine
            </div>
          </div>
        )}
      </div>

      {value.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)', fontSize: '0.84rem', border: '1px dashed var(--border)', borderRadius: 8 }}>
          {emptyText}
        </div>
      ) : (
        <>
          <div className="med-row-header" style={{ display: 'grid', gridTemplateColumns: '2.2fr 1.1fr 1.1fr 2.5fr auto', gap: 8, padding: '4px 6px', fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 4 }}>
            <span>Medicine</span><span>Dose</span><span>Duration</span><span>Instructions</span><span />
          </div>
          {value.map((m, i) => (
            <div key={`${m.name}-${i}`} className="med-row">
              <div className="med-row-field">
                <input className="form-input" placeholder="Medicine name" value={m.name} onChange={(e) => patch(i, { name: e.target.value })} aria-label="Medicine name" />
              </div>
              <div className="med-row-field">
                <DoseSelector value={m.dose} onChange={(v) => patch(i, { dose: v })} />
              </div>
              <div className="med-row-field">
                <DurationSelect value={m.duration} onChange={(v) => patch(i, { duration: v })} />
              </div>
              <div className="med-row-field">
                <InstructionPicker
                  instructionKeys={m.instructionKeys}
                  customInstruction={m.customInstruction}
                  languages={m.instructionLangs}
                  onChange={({ instructionKeys, customInstruction, languages, formattedText }) =>
                    patch(i, { instructions: formattedText, instructionKeys, customInstruction, instructionLangs: languages })
                  }
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--red)' }} aria-label="Remove medicine" onClick={() => onChange(value.filter((_, idx) => idx !== i))}>
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
