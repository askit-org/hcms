import type {
  ClinicSettings,
  IpdAdmission,
  IpdChargeCategory,
  IpdDayLog,
  IpdLedger,
  IpdLedgerLine,
  IpdPaymentMethod,
} from '@/lib/providers/types';
import { getBedDailyRate, getDayRounds } from '@/lib/utils/ipd';

const inrFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export function inr(value: number | string | null | undefined): string {
  const n = Number(value);
  return inrFormatter.format(Number.isFinite(n) ? n : 0).replace(/\.00$/, '');
}

export function fmtDate(value?: string | Date | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtShortDate(value?: string | Date | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function fmtDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Local calendar date (YYYY-MM-DD) of a timestamp. */
export function localDateKey(value: string | Date = new Date()): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const d = new Date(value);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(value: string | Date = new Date()): string {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "Day N of stay" for a calendar date, counting the admission date as day 1. */
export function stayDayOf(dateKey: string, admissionDate: string): number {
  const start = new Date(`${localDateKey(admissionDate)}T00:00:00`);
  const day = new Date(`${dateKey}T00:00:00`);
  return Math.floor((day.getTime() - start.getTime()) / 86_400_000) + 1;
}

/** Calendar dates of the stay, from admission to discharge (or today for active stays). */
export function stayDates(admission: IpdAdmission, extraDate?: string): string[] {
  const isDischarged = admission.status === 'DISCHARGED';
  const admissionDay = localDateKey(admission.admissionDate);
  const today = localDateKey();

  let endDay: string;
  if (isDischarged) {
    if (admission.dischargeDate) {
      endDay = localDateKey(admission.dischargeDate);
    } else {
      const logs = admission.dayWiseLogs || [];
      const lastLog = logs[logs.length - 1];
      endDay = lastLog?.date ? localDateKey(lastLog.date) : admissionDay;
    }
  } else {
    endDay = today >= admissionDay ? today : admissionDay;
  }

  // Ensure endDay is never before admissionDay
  if (endDay < admissionDay) endDay = admissionDay;

  // extraDate only extends if it's within valid range
  if (extraDate && extraDate >= admissionDay) {
    if (!isDischarged) {
      if (extraDate > endDay) endDay = extraDate;
    } else if (admission.dischargeDate) {
      const maxDisc = localDateKey(admission.dischargeDate);
      if (extraDate <= maxDisc && extraDate > endDay) endDay = extraDate;
    }
  }

  const start = new Date(`${admissionDay}T00:00:00`);
  const end = new Date(`${endDay}T00:00:00`);
  const dates: string[] = [];

  for (let t = start.getTime(); t <= end.getTime() && dates.length < 365; t += 86_400_000) {
    dates.push(localDateKey(new Date(t)));
  }
  return dates;
}

export function currentStayDay(admission: IpdAdmission): number {
  if (admission.status === 'DISCHARGED') {
    if (admission.dischargeDate) {
      return stayDayOf(localDateKey(admission.dischargeDate), admission.admissionDate);
    }
    const logs = admission.dayWiseLogs || [];
    const lastLog = logs[logs.length - 1];
    if (lastLog?.date) {
      return stayDayOf(localDateKey(lastLog.date), admission.admissionDate);
    }
    return 1;
  }
  return stayDayOf(localDateKey(new Date()), admission.admissionDate);
}

export function initials(name?: string | null): string {
  return (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function ledgerOf(admission: IpdAdmission, settings?: ClinicSettings | null): IpdLedger {
  const isDischarged = admission.status === 'DISCHARGED';

  // Calculate billable days
  const start = new Date(admission.admissionDate).getTime();
  let end: number;
  if (isDischarged) {
    if (admission.dischargeDate) {
      end = new Date(admission.dischargeDate).getTime();
    } else {
      const logs = admission.dayWiseLogs || [];
      const lastLog = logs[logs.length - 1];
      end = lastLog?.date ? new Date(lastLog.date).getTime() : start;
    }
  } else {
    end = Date.now();
  }
  const billableDays = Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));

  // Calculate bed daily rate & custom total if overridden for this admission
  const segments = admission.bedHistory || [];
  const lastSeg = segments.length ? segments[segments.length - 1] : undefined;
  const hasExplicitRate = Boolean(
    lastSeg &&
      (lastSeg.rateOverridden ||
        (lastSeg.customAmount !== undefined && lastSeg.customAmount !== null) ||
        Number(lastSeg.dailyRate) > 0),
  );
  const dailyBedRate = hasExplicitRate
    ? Number(lastSeg!.dailyRate || 0)
    : getBedDailyRate(admission.bedOrRoom, settings?.ipdRooms);
  const hasCustomAmount = lastSeg?.customAmount !== undefined && lastSeg?.customAmount !== null;
  const roomCharges = hasCustomAmount ? Number(lastSeg!.customAmount) : billableDays * dailyBedRate;

  // Collect itemized lines
  const lines: IpdLedgerLine[] = [];

  // 1. Bed / Room care line
  lines.push({
    id: 'room-charges',
    date: admission.admissionDate,
    kind: 'ROOM',
    category: 'ROOM',
    description:
      hasCustomAmount && roomCharges !== billableDays * dailyBedRate
        ? `Bed / Room Care: ${admission.bedOrRoom} (${billableDays} ${billableDays === 1 ? 'day' : 'days'} · custom ${inr(roomCharges)})`
        : `Bed / Room Care: ${admission.bedOrRoom} (${billableDays} ${billableDays === 1 ? 'day' : 'days'} @ ${inr(dailyBedRate)}/day)`,
    quantity: billableDays,
    unitPrice: billableDays > 0 ? Math.round((roomCharges / billableDays) * 100) / 100 : dailyBedRate,
    debit: roomCharges,
    credit: 0,
  });

  // 2. Procedure / service charges from all day-wise logs
  let serviceCharges = 0;
  const sortedLogs = [...(admission.dayWiseLogs || [])].sort((a, b) => a.dayNumber - b.dayNumber);

  for (const log of sortedLogs) {
    const rounds = getDayRounds(log);
    if (rounds.length > 0) {
      for (const r of rounds) {
        (r.procedures || []).forEach((p, pIndex) => {
          const qty = Number(p.quantity) || 1;
          const unit = p.unitPrice !== undefined ? Number(p.unitPrice) : Number(p.totalPrice || 0) / qty;
          const total = qty * unit;
          serviceCharges += total;
          lines.push({
            id: `proc-${log.dayNumber}-${r.id}-${p.name}-${pIndex}`,
            refId: r.id,
            date: log.date,
            kind: 'CHARGE',
            category: 'PROCEDURE',
            description: `[Day ${log.dayNumber}${r.time ? ` · ${r.time}` : ''}] ${p.name}${qty > 1 ? ` × ${qty}` : ''}`,
            debit: total,
            credit: 0,
            quantity: qty,
            unitPrice: unit,
            dayNumber: log.dayNumber,
            roundId: r.id,
            procedureName: p.name,
            procedureIndex: pIndex,
            isProcedure: true,
          });
        });
      }
    } else if (log.procedures && log.procedures.length > 0) {
      log.procedures.forEach((p, pIndex) => {
        const qty = Number(p.quantity) || 1;
        const unit = p.unitPrice !== undefined ? Number(p.unitPrice) : Number(p.totalPrice || 0) / qty;
        const total = qty * unit;
        serviceCharges += total;
        lines.push({
          id: `proc-${log.dayNumber}-${p.name}-${pIndex}`,
          date: log.date,
          kind: 'CHARGE',
          category: 'PROCEDURE',
          description: `[Day ${log.dayNumber}] ${p.name}${qty > 1 ? ` × ${qty}` : ''}`,
          debit: total,
          credit: 0,
          quantity: qty,
          unitPrice: unit,
          dayNumber: log.dayNumber,
          procedureName: p.name,
          procedureIndex: pIndex,
          isProcedure: true,
        });
      });
    } else if (Number(log.dailyCharges) > 0) {
      const total = Number(log.dailyCharges);
      serviceCharges += total;
      lines.push({
        id: `charges-day-${log.dayNumber}`,
        date: log.date,
        kind: 'CHARGE',
        category: 'PROCEDURE',
        description: `[Day ${log.dayNumber}] Care & treatment charges`,
        debit: total,
        credit: 0,
        dayNumber: log.dayNumber,
        isProcedure: true,
      });
    }
  }

  // 3. Extra charges if present
  let otherCharges = 0;
  for (const c of admission.extraCharges || []) {
    if (!c.voidedAt) {
      const amt = Number(c.amount || c.unitPrice) || 0;
      otherCharges += amt;
      lines.push({
        id: c.id,
        refId: c.id,
        date: c.date,
        kind: 'CHARGE',
        category: c.category,
        description: c.description + (c.quantity > 1 ? ` × ${c.quantity}` : ''),
        debit: amt,
        credit: 0,
        quantity: c.quantity || 1,
        unitPrice: c.unitPrice || amt,
        isExtraCharge: true,
        extraChargeId: c.id,
      });
    }
  }

  // 4. Advance deposit & recorded payments (avoid double-counting when payments[] already holds ADVANCE)
  const rawPayments = admission.payments || [];
  const hasAdvanceEntry = rawPayments.some((p) => !p.voidedAt && p.type === 'ADVANCE');
  const advance = Number(admission.advancePaid || 0);
  let paidIn = 0;
  let refundedTotal = 0;

  if (advance > 0 && !hasAdvanceEntry) {
    paidIn += advance;
    lines.push({
      id: 'adv-deposit',
      date: admission.admissionDate,
      kind: 'PAYMENT',
      category: 'ADVANCE',
      description: 'Advance deposit received at admission',
      debit: 0,
      credit: advance,
    });
  }

  // 5. Recorded payments & refunds
  for (const pay of rawPayments) {
    if (!pay.voidedAt) {
      const amt = Number(pay.amount) || 0;
      if (pay.type === 'REFUND') {
        refundedTotal += amt;
        lines.push({
          id: pay.id,
          refId: pay.id,
          date: pay.receivedAt,
          kind: 'REFUND',
          category: 'REFUND',
          description: `Refund (${pay.method})${pay.receiptNumber ? ` · #${pay.receiptNumber}` : ''}${pay.note ? ` · ${pay.note}` : ''}`,
          debit: amt,
          credit: 0,
        });
      } else {
        paidIn += amt;
        lines.push({
          id: pay.id,
          refId: pay.id,
          date: pay.receivedAt,
          kind: 'PAYMENT',
          category: pay.type || 'PAYMENT',
          description: `${pay.type === 'ADVANCE' ? 'Advance deposit' : 'Payment'} (${pay.method})${pay.receiptNumber ? ` · #${pay.receiptNumber}` : ''}${pay.reference ? ` · Ref: ${pay.reference}` : ''}`,
          debit: 0,
          credit: amt,
        });
      }
    }
  }

  // Legacy v1 fallback when there are no payment objects
  if (rawPayments.length === 0 && advance === 0 && Number(admission.totalPaid || 0) > 0) {
    paidIn = Number(admission.totalPaid || 0);
  }

  // Totals calculations
  const isLegacyV1 = (admission.ledgerVersion ?? 2) < 2 && rawPayments.length === 0 && !(admission.bedHistory?.length);
  const grossCharges = isLegacyV1 && Number(admission.cumulativeCharges || 0) > 0
    ? Number(admission.cumulativeCharges)
    : roomCharges + serviceCharges + otherCharges;
  const discount = Math.min(Number(admission.discount || 0), grossCharges);
  const netCharges = Math.max(0, grossCharges - discount);
  const netPaid = Math.max(0, paidIn - refundedTotal);
  const balanceDue = Math.max(0, netCharges - netPaid);
  const refundDue = Math.max(0, netPaid - netCharges);

  return {
    version: admission.ledgerVersion ?? 2,
    isLegacy: isLegacyV1,
    lines,
    billableDays,
    roomCharges,
    serviceCharges,
    otherCharges,
    grossCharges,
    discount,
    netCharges,
    paid: paidIn,
    refunded: refundedTotal,
    netPaid,
    balanceDue,
    refundDue,
    asOf: new Date().toISOString(),
  };
}

export const PAYMENT_METHODS: Array<{ value: IpdPaymentMethod; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK', label: 'Bank transfer' },
  { value: 'INSURANCE', label: 'Insurance / TPA' },
  { value: 'OTHER', label: 'Other' },
];

export const CHARGE_CATEGORIES: Array<{ value: IpdChargeCategory; label: string }> = [
  { value: 'PROCEDURE', label: 'Procedure' },
  { value: 'LAB', label: 'Lab / investigation' },
  { value: 'PHARMACY', label: 'Pharmacy' },
  { value: 'CONSUMABLE', label: 'Consumables' },
  { value: 'NURSING', label: 'Nursing' },
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'OTHER', label: 'Other' },
];

export const ROUND_TYPES = ['Morning round', 'Afternoon round', 'Evening round', 'Night round', 'Emergency visit', 'Nursing note'];

export interface BedOption {
  key: string;
  roomName: string;
  bedNumber: string;
  label: string;
  dailyRate: number;
  roomType?: string;
}

/** Flattens the clinic's IPD room settings into selectable beds. */
export function bedOptions(settings?: ClinicSettings | null): BedOption[] {
  return (settings?.ipdRooms || []).flatMap((room) =>
    (room.beds || []).map((bed) => ({
      key: `${room.id}:${bed.id}`,
      roomName: room.name,
      bedNumber: bed.bedNumber,
      label: `${room.name} - ${bed.bedNumber}`,
      dailyRate: Number(room.dailyRate) || 0,
      roomType: room.type,
    })),
  );
}

/** Whether a stored bed string refers to this configured bed (exact label, or bed number). */
export function bedMatches(bedOrRoom: string, option: BedOption): boolean {
  const value = (bedOrRoom || '').trim().toLowerCase();
  return value === option.label.toLowerCase() || value === option.bedNumber.trim().toLowerCase();
}

export function dayLogForDate(admission: IpdAdmission, dateKey: string): IpdDayLog | undefined {
  return (admission.dayWiseLogs || []).find((l) => (l.date ? localDateKey(l.date) === dateKey : false));
}

export function hasTodayNote(admission: IpdAdmission): boolean {
  if (admission.status !== 'ADMITTED') return true;
  const log = dayLogForDate(admission, localDateKey());
  return !!log && ((log.rounds?.length ?? 0) > 0 || !!log.doctorNotes || !!log.nursingNotes);
}

export function patientLine(admission: IpdAdmission): string {
  const p = admission.patient;
  if (!p) return admission.patientId;
  const sex = (p.gender || '').charAt(0).toUpperCase();
  return [p.name, [p.age ? `${p.age}` : null, sex || null].filter(Boolean).join('')].filter(Boolean).join(' · ');
}
