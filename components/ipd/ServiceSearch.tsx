'use client';

import { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { inr } from './format';
import { useSettings } from '@/lib/hooks/useQueries';

export interface ChargeRow {
  name: string;
  quantity: string;
  unitPrice: string;
}

/** Procedure / service picker backed by the clinic's configured rates (same look as medicine search). */
export default function ServiceSearch({ value, onChange }: { value: ChargeRow[]; onChange: (next: ChargeRow[]) => void }) {
  const { data: settings } = useSettings();
  const [query, setQuery] = useState('');

  const services = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of settings?.customServices || []) map.set(s.name, Number(s.defaultPrice) || 0);
    for (const [name, price] of Object.entries(settings?.serviceRates || {})) if (!map.has(name)) map.set(name, Number(price) || 0);
    return [...map.entries()].map(([name, price]) => ({ name, price }));
  }, [settings]);

  const matches = services.filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 30);
  const add = (name: string, price: number) => {
    onChange([...value, { name, quantity: '1', unitPrice: price ? String(price) : '' }]);
    setQuery('');
  };
  const patch = (i: number, p: Partial<ChargeRow>) => onChange(value.map((r, idx) => (idx === i ? { ...r, ...p } : r)));
  const total = value.reduce((sum, r) => sum + (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0), 0);

  return (
    <div>
      <div style={{ position: 'relative', zIndex: 10, marginBottom: 12 }}>
        <div className="search-input-wrap">
          <span className="s-icon"><Search /></span>
          <input className="search-input" placeholder="Search procedure or service to add…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search procedure" />
        </div>
        {query.trim() !== '' && (
          <div className="search-dropdown">
            {matches.map((s) => (
              <div key={s.name} className="search-result" onClick={() => add(s.name, s.price)}>
                <div className="sr-name">{s.name}</div>
                <div className="sr-meta">{s.price ? inr(s.price) : 'No rate set'}</div>
              </div>
            ))}
            <div className="search-result" style={{ color: 'var(--accent)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => add(query.trim(), 0)}>
              <Plus size={15} /> Add &quot;{query.trim()}&quot; as a custom charge
            </div>
          </div>
        )}
      </div>

      {value.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)', fontSize: '0.84rem', border: '1px dashed var(--border)', borderRadius: 8 }}>
          Search and add procedures or services above
        </div>
      ) : (
        <>
          {value.map((r, i) => (
            <div key={`${r.name}-${i}`} className="med-row" style={{ gridTemplateColumns: 'minmax(0, 2.4fr) minmax(70px, 0.7fr) minmax(90px, 1fr) auto', alignItems: 'center' }}>
              <input className="form-input" value={r.name} onChange={(e) => patch(i, { name: e.target.value })} aria-label="Procedure" />
              <input className="form-input" inputMode="numeric" placeholder="Qty" value={r.quantity} onChange={(e) => patch(i, { quantity: e.target.value })} aria-label="Quantity" />
              <input className="form-input" inputMode="decimal" placeholder="Price ₹" value={r.unitPrice} onChange={(e) => patch(i, { unitPrice: e.target.value })} aria-label="Unit price" />
              <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--red)' }} aria-label="Remove" onClick={() => onChange(value.filter((_, idx) => idx !== i))}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <div style={{ textAlign: 'right', fontSize: '0.84rem', fontWeight: 600 }}>Charges total: {inr(total)}</div>
        </>
      )}
    </div>
  );
}
