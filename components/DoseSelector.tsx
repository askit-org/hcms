'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Sunrise,
  Sun,
  Moon,
  Clock,
  ChevronDown,
  Zap,
  Calendar,
  Sparkles,
  Check,
  CheckCircle2,
  Droplets,
  RotateCcw,
  Edit3,
} from 'lucide-react';
import { parseDoseToWords } from '@/lib/medicationInstructions';

interface DoseSelectorProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
}

const CYCLE_VALUES = ['0', '1', '1/2', '2'];

export const DURATION_OPTIONS = [
  '1 day',
  '2 days',
  '3 days',
  '4 days',
  '5 days',
  '6 days',
  '7 days',
  '10 days',
  '14 days',
  '15 days',
  '21 days',
  '30 days',
  '45 days',
  '60 days',
  '90 days',
];

export function DoseDisplay({ dose }: { dose: string }) {
  if (!dose) return null;
  const words = parseDoseToWords(dose);
  const displayWords = words.en || dose;

  return (
    <span
      style={{
        fontWeight: 600,
        color: 'var(--accent-light)',
        fontSize: '0.82rem',
      }}
    >
      {displayWords}
    </span>
  );
}

export function DurationSelect({
  value,
  onChange,
  className = 'form-select',
  style,
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const normalizedValue =
    value && !value.includes('day') && !isNaN(Number(value))
      ? `${value} ${Number(value) === 1 ? 'day' : 'days'}`
      : value;

  const isCustom = Boolean(
    normalizedValue && !DURATION_OPTIONS.includes(normalizedValue)
  );

  return (
    <select
      className={className}
      style={{
        fontSize: '0.78rem',
        height: '38px',
        cursor: 'pointer',
        width: '100%',
        ...style,
      }}
      value={normalizedValue || '5 days'}
      onChange={(e) => onChange(e.target.value)}
    >
      {DURATION_OPTIONS.map((dur) => (
        <option key={dur} value={dur}>
          {dur}
        </option>
      ))}
      {isCustom && <option value={normalizedValue}>{normalizedValue}</option>}
    </select>
  );
}

const COMMON_DOSAGE_TYPES = [
  'drops',
  'ml',
  'sachet',
  'tablet',
  'capsule',
  'puff',
  'tsp',
  'mg',
  'L',
];

function splitAmountAndType(str: string): { amount: string; dosageType: string } {
  if (!str) return { amount: '', dosageType: '' };
  const trimmed = str.trim();
  const match = trimmed.match(/^([\d./]+)\s*(.*)$/);
  if (match) {
    return {
      amount: match[1].trim(),
      dosageType: match[2].trim(),
    };
  }
  return {
    amount: '',
    dosageType: trimmed,
  };
}

function extractDosageComponents(val: string) {
  if (!val || !val.trim()) {
    return { amount: '', dosageType: '', pattern: '0-0-0', isSpecial: false };
  }

  const trimmed = val.trim();

  // Pattern like "2 drops (1-0-1)" or "5 ml (1-1-1)"
  const bracketMatch = trimmed.match(/^(.*?)\s*\(([0-1\/2.]+\-[0-1\/2.]+\-[0-1\/2.]+)\)$/);
  if (bracketMatch) {
    const { amount, dosageType } = splitAmountAndType(bracketMatch[1]);
    return { amount, dosageType, pattern: bracketMatch[2].trim(), isSpecial: false };
  }

  // Pure slot pattern like "1-0-1"
  if (/^[0-1\/2.]+\-[0-1\/2.]+\-[0-1\/2.]+$/.test(trimmed)) {
    return { amount: '', dosageType: '', pattern: trimmed, isSpecial: false };
  }

  // Without brackets e.g. "2 drops 1-0-1"
  const spaceMatch = trimmed.match(/^(.*?)\s+([0-1\/2.]+\-[0-1\/2.]+\-[0-1\/2.]+)$/);
  if (spaceMatch) {
    const { amount, dosageType } = splitAmountAndType(spaceMatch[1]);
    return { amount, dosageType, pattern: spaceMatch[2].trim(), isSpecial: false };
  }

  // Check known special presets
  const isSpecialPreset = [
    'as needed',
    'sos',
    'apply 2x daily',
    '1 per week',
    '2 per week',
    '1 per month',
    'stat',
  ].some((p) => trimmed.toLowerCase().includes(p));

  if (isSpecialPreset) {
    return { amount: '', dosageType: '', pattern: '0-0-0', isSpecial: true };
  }

  // Just amount/unit e.g. "2 drops" or "5 ml"
  const { amount, dosageType } = splitAmountAndType(trimmed);
  return { amount, dosageType, pattern: '0-0-0', isSpecial: false };
}

function buildDosageString(amount: string, dosageType: string, pattern: string): string {
  const parts = [amount.trim(), dosageType.trim()].filter(Boolean);
  const unit = parts.join(' ');

  const hasPattern = Boolean(pattern && pattern !== '0-0-0' && pattern !== '0');

  if (hasPattern) {
    if (unit) {
      return `${unit} (${pattern})`;
    }
    return pattern;
  }

  return unit;
}

export default function DoseSelector({
  value,
  onChange,
  placeholder = 'Select Dosage',
  className = 'form-input',
  style,
}: DoseSelectorProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { amount: parsedAmount, dosageType: parsedType, pattern: currentPattern, isSpecial } = extractDosageComponents(value);

  const [amount, setAmount] = useState(parsedAmount);
  const [dosageType, setDosageType] = useState(parsedType);

  useEffect(() => {
    setAmount(parsedAmount);
    setDosageType(parsedType);
  }, [parsedAmount, parsedType]);

  const parts = currentPattern && currentPattern.includes('-') ? currentPattern.split('-') : ['0', '0', '0'];
  const morningVal = parts[0] || '0';
  const afternoonVal = parts[1] || '0';
  const nightVal = parts[2] || '0';

  const doseWords = parseDoseToWords(value);
  const displayText = doseWords.en || value;

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;
    const vOffsetTop = vv?.offsetTop ?? 0;
    const popoverWidth = Math.min(340, vw - 24);
    const spaceBelow = vOffsetTop + vh - rect.bottom - 12;
    const spaceAbove = rect.top - vOffsetTop - 12;
    const openUpward = spaceBelow < 340 && spaceAbove > spaceBelow;
    const left = Math.max(12, Math.min(rect.left, vw - popoverWidth - 12));

    if (openUpward) {
      setPopoverCoords({
        position: 'fixed',
        bottom: `${window.innerHeight - rect.top + 6}px`,
        left: `${left}px`,
        width: `${popoverWidth}px`,
        maxHeight: `${Math.max(200, Math.min(480, spaceAbove))}px`,
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        zIndex: 1000080,
      });
    } else {
      setPopoverCoords({
        position: 'fixed',
        top: `${rect.bottom + 6}px`,
        left: `${left}px`,
        width: `${popoverWidth}px`,
        maxHeight: `${Math.max(200, Math.min(500, spaceBelow))}px`,
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        zIndex: 1000080,
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    const handleReposition = () => updatePosition();
    const vv = window.visualViewport;

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    vv?.addEventListener('resize', handleReposition);
    vv?.addEventListener('scroll', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('scroll', handleReposition);
    };
  }, [open, updatePosition]);

  const cycleValue = (currentVal: string): string => {
    const idx = CYCLE_VALUES.indexOf(currentVal);
    if (idx === -1) return '1';
    return CYCLE_VALUES[(idx + 1) % CYCLE_VALUES.length];
  };

  const handleAmountChange = (newAmount: string) => {
    setAmount(newAmount);
    const nextVal = buildDosageString(newAmount, dosageType, currentPattern);
    onChange(nextVal);
  };

  const handleTypeChange = (newType: string) => {
    setDosageType(newType);
    const nextVal = buildDosageString(amount, newType, currentPattern);
    onChange(nextVal);
  };

  const handleSelectQuickType = (selectedType: string) => {
    // If already selected, clicking it again can keep or toggle; setting it is standard
    setDosageType(selectedType);
    const nextVal = buildDosageString(amount, selectedType, currentPattern);
    onChange(nextVal);
  };

  const handleToggleSlot = (slotIndex: number) => {
    let p = [...parts];
    if (p.length < 3) p = ['0', '0', '0'];
    const current = p[slotIndex] || '0';
    p[slotIndex] = cycleValue(current);
    const newPattern = p.join('-');
    const nextVal = buildDosageString(amount, dosageType, newPattern);
    onChange(nextVal);
  };

  const handleApplySpecialPreset = (val: string) => {
    setAmount('');
    setDosageType('');
    onChange(val);
  };

  const handleClear = () => {
    setAmount('');
    setDosageType('');
    onChange('');
  };

  const getSlotBadgeText = (val: string) => {
    if (!val || val === '0') return 'Off';
    if (val === '1') return '1 Dose';
    if (val === '1/2' || val === '0.5') return '1/2 Dose';
    if (val === '2') return '2 Doses';
    return `${val} Dose`;
  };

  const specialPresets = [
    { label: 'As needed (SOS)', value: 'As needed (SOS)', icon: <Zap size={14} />, badge: 'SOS' },
    { label: 'Apply 2x daily', value: 'Apply 2x daily', icon: <Sparkles size={14} />, badge: 'Topical' },
    { label: '1 per week (Weekly)', value: '1 per week', icon: <Calendar size={14} />, badge: 'Weekly' },
    { label: '2 per week (Twice weekly)', value: '2 per week', icon: <Calendar size={14} />, badge: 'Weekly' },
    { label: '1 per month (Monthly)', value: '1 per month', icon: <Calendar size={14} />, badge: 'Monthly' },
    { label: 'STAT (Immediately)', value: 'STAT', icon: <Zap size={14} />, badge: 'Urgent' },
  ];

  const hasDosageUnit = Boolean(amount || dosageType);

  return (
    <div
      style={{ position: 'relative', width: '100%', ...style }}
      ref={containerRef}
    >
      {/* Field Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        className={className}
        onClick={() => {
          if (!open) updatePosition();
          setOpen((prev) => !prev);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          textAlign: 'left',
          cursor: 'pointer',
          background: 'var(--surface-1)',
          border: open ? '1px solid var(--accent)' : '1px solid var(--border)',
          borderRadius: '8px',
          padding: '6px 10px',
          color: value && value !== '0-0-0' ? 'var(--text-primary)' : 'var(--text-muted)',
          fontSize: '0.78rem',
          fontWeight: value && value !== '0-0-0' ? 600 : 400,
          minHeight: '38px',
          boxShadow: open ? '0 0 0 3px var(--accent-glow)' : 'none',
          transition: 'all 0.15s ease',
        }}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            minWidth: 0,
            flex: 1,
            overflow: 'hidden',
          }}
        >
          {hasDosageUnit ? (
            <Droplets size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          ) : isSpecial ? (
            <Zap size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          ) : (
            <Clock size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          )}
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {displayText || placeholder}
          </span>
        </span>
        <ChevronDown
          size={13}
          style={{
            color: 'var(--text-muted)',
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
            flexShrink: 0,
            marginLeft: 4,
          }}
        />
      </button>

      {/* Main Glassmorphic Popover Card (Portaled above cards & drawers) */}
      {mounted && open && createPortal(
        <div
          ref={popoverRef}
          className="dose-popover-card"
          style={{
            background: 'var(--surface-solid)',
            border: '1px solid var(--border)',
            borderRadius: '14px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: 'var(--modal-shadow), 0 20px 50px rgba(0,0,0,0.6)',
            boxSizing: 'border-box',
            color: 'var(--text-primary)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            ...popoverCoords,
          }}
        >
          {/* SECTION 1 (TOP): Daily Slots Frequency Grid */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                1. Daily Slots Frequency
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {[
                { label: 'MORNING', icon: <Sunrise size={16} />, val: morningVal, slot: 0 },
                { label: 'AFTERNOON', icon: <Sun size={16} />, val: afternoonVal, slot: 1 },
                { label: 'NIGHT', icon: <Moon size={16} />, val: nightVal, slot: 2 },
              ].map((d) => {
                const active = !isSpecial && d.val !== '0' && d.val !== '';
                return (
                  <div
                    key={d.label}
                    onClick={() => handleToggleSlot(d.slot)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      padding: '8px 4px',
                      borderRadius: '10px',
                      border: active ? '1px solid var(--accent)' : '1px solid var(--border)',
                      background: active ? 'var(--accent-glow)' : 'var(--surface-2)',
                      color: active ? 'var(--accent-light)' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      userSelect: 'none',
                    }}
                  >
                    <div style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}>{d.icon}</div>
                    <div style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.4px', textTransform: 'uppercase' }}>
                      {d.label}
                    </div>
                    <div
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '6px',
                        background: active ? 'var(--accent)' : 'var(--surface-3)',
                        color: active ? '#ffffff' : 'var(--text-primary)',
                      }}
                    >
                      {active ? getSlotBadgeText(d.val) : 'Off'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SOS & Special Types */}
          <div>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>
              SOS & Special Types
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
              {specialPresets.map((preset) => {
                const isSelected = value === preset.value;
                return (
                  <div
                    key={preset.value}
                    onClick={() => handleApplySpecialPreset(preset.value)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      border: isSelected ? '1px solid var(--accent)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--accent)' : 'var(--surface-2)',
                      color: isSelected ? '#ffffff' : 'var(--text-primary)',
                      fontSize: '0.72rem',
                      fontWeight: isSelected ? 600 : 500,
                      cursor: 'pointer',
                      transition: 'all 0.12s ease',
                      userSelect: 'none',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ color: isSelected ? '#ffffff' : 'var(--accent)', display: 'inline-flex' }}>
                        {preset.icon}
                      </span>
                      <span>{preset.label}</span>
                    </div>
                    {isSelected && <CheckCircle2 size={13} style={{ color: '#ffffff' }} />}
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border)' }} />

          {/* SECTION 2: Dosage Measure & Type Inputs */}
          <div>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
              2. Dosage Measure & Type
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 8, marginBottom: 8 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Amount
                </label>
                <input
                  type="text"
                  value={amount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder="e.g. 2, 5, 1"
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    height: '32px',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Type of dosage
                </label>
                <input
                  type="text"
                  value={dosageType}
                  onChange={(e) => handleTypeChange(e.target.value)}
                  placeholder="e.g. drops, mL, sachet"
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    height: '32px',
                  }}
                />
              </div>
            </div>

            {/* Quick unit suggestion chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {COMMON_DOSAGE_TYPES.map((t) => {
                const isSelected = dosageType.toLowerCase() === t.toLowerCase();
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleSelectQuickType(t)}
                    style={{
                      padding: '3px 7px',
                      borderRadius: '5px',
                      fontSize: '0.68rem',
                      fontWeight: isSelected ? 700 : 500,
                      border: isSelected ? '1px solid var(--accent)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--accent)' : 'var(--surface-2)',
                      color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border)' }} />

          {/* Action Footer (Selected Dosage preview removed) */}
          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              style={{ flex: 1, fontSize: '0.72rem' }}
              onClick={handleClear}
            >
              <RotateCcw size={12} /> Clear / Reset
            </button>
            <button
              type="button"
              className="btn btn-primary btn-xs"
              style={{ flex: 2, fontSize: '0.72rem' }}
              onClick={() => setOpen(false)}
            >
              <Check size={12} /> Done
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
