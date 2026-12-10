'use client';

import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Banknote,
  BedDouble,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Pencil,
  Pill,
  Plus,
  QrCode,
  Receipt,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import styles from './ipd.module.css';
import DoseSelector, { DurationSelect } from '@/components/DoseSelector';
import InstructionPicker from '@/components/InstructionPicker';
import { parseDoseToWords } from '@/lib/medicationInstructions';
import { fmtDate, inr, ledgerOf, localDateKey, PAYMENT_METHODS, stayDates, stayDayOf, toLocalInput } from './format';
import {
  useIpdMutations,
  useMedicines,
  useMedicineMutations,
  useSettings,
  useSettingsMutations,
  useTemplates,
} from '@/lib/hooks/useQueries';
import { useAuth } from '@/lib/hooks/useAuth';
import UpiQrCode from '@/components/UpiQrCode';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import { getDayRounds } from '@/lib/utils/ipd';
import { getAvailableClinicServices } from '@/lib/utils/services';
import type {
  AddIpdDayLogInput,
  DischargeIpdInput,
  IpdAdmission,
  IpdLedgerLine,
  IpdPaymentMethod,
  IpdProcedureItem,
  PrescribedMedicine,
} from '@/lib/providers/types';

// ── OPD-ALIGNED PAYMENT MODAL (Centered Modal) ───────────────────────────────
export function PaymentDrawer({
  open,
  onClose,
  admission,
  initialMethod = 'CASH',
  initialType,
}: {
  open: boolean;
  onClose: () => void;
  admission: IpdAdmission;
  initialMethod?: IpdPaymentMethod;
  initialType?: 'PAYMENT' | 'REFUND';
}) {
  const [mounted, setMounted] = useState(false);
  const { data: settings } = useSettings();
  const { user } = useAuth();
  const { recordPayment } = useIpdMutations();
  const { update: updateSettings } = useSettingsMutations();
  const ledger = ledgerOf(admission, settings);

  const isRefundMode = initialType === 'REFUND' || (!initialType && ledger.balanceDue === 0 && ledger.refundDue > 0);

  const [settlementType, setSettlementType] = useState<'FULL' | 'PARTIAL' | 'UNPAID'>('FULL');
  const [customPaidAmount, setCustomPaidAmount] = useState<string>('');
  const [refundAmountInput, setRefundAmountInput] = useState<string>('');
  const [method, setMethod] = useState<IpdPaymentMethod>(initialMethod);
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      setSettlementType('FULL');
      setCustomPaidAmount(
        ledger.balanceDue > 0 ? String(Math.floor(ledger.balanceDue / 2)) : '0'
      );
      setRefundAmountInput(ledger.refundDue > 0 ? String(ledger.refundDue) : '0');
      setMethod(initialMethod);
      setReference('');
      setError('');
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open, ledger.balanceDue, ledger.refundDue, initialMethod]);

  const paidAmount = useMemo(() => {
    if (settlementType === 'FULL') return ledger.balanceDue;
    if (settlementType === 'UNPAID') return 0;
    const custom = parseFloat(customPaidAmount);
    return isNaN(custom) ? 0 : Math.min(ledger.balanceDue, Math.max(0, custom));
  }, [settlementType, ledger.balanceDue, customPaidAmount]);

  const refundAmount = useMemo(() => {
    const val = parseFloat(refundAmountInput);
    return isNaN(val) ? 0 : Math.min(ledger.refundDue, Math.max(0, val));
  }, [refundAmountInput, ledger.refundDue]);

  const projectedBalance = useMemo(() => {
    return Math.max(0, ledger.balanceDue - paidAmount);
  }, [ledger.balanceDue, paidAmount]);

  const activeUpiId = (settings?.upiId || (user as any)?.upiId || 'clinic@upi').trim();

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (isRefundMode) {
      if (refundAmount <= 0 || refundAmount > ledger.refundDue) {
        return setError(`Enter a valid refund amount between ₹1 and ${inr(ledger.refundDue)}.`);
      }
      setError('');
      try {
        await recordPayment.mutateAsync({
          id: admission.id,
          input: {
            type: 'REFUND',
            amount: refundAmount,
            method,
            reference: reference.trim() || undefined,
            note: reference.trim() || 'Excess advance deposit refunded to patient',
          },
        });
        toast(`Advance refund of ${inr(refundAmount)} recorded via ${method}!`, 'success');
        onClose();
      } catch (err) {
        toast(getErrorMessage(err, 'Could not record the refund.'), 'error');
      }
      return;
    }

    if (settlementType === 'PARTIAL' && paidAmount <= 0) {
      return setError('Please enter a valid partial amount to pay now, or choose "No Payment (Due)".');
    }
    setError('');

    if (settlementType === 'UNPAID' || paidAmount === 0) {
      toast(`Bill marked as pending due. Remaining balance: ${inr(ledger.balanceDue)}`, 'info');
      onClose();
      return;
    }

    try {
      await recordPayment.mutateAsync({
        id: admission.id,
        input: {
          amount: paidAmount,
          method,
          reference: reference.trim() || undefined,
          note: reference.trim() || undefined,
        },
      });
      toast(`Payment of ${inr(paidAmount)} recorded successfully via ${method}!`, 'success');
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not record the payment.'), 'error');
    }
  };

  const handleSaveUpiId = async (newUpiId: string) => {
    try {
      await updateSettings.mutateAsync({ upiId: newUpiId });
    } catch {
      // toast already in component
    }
  };

  if (!mounted || !open) return null;

  return createPortal(
    <AnimatePresence>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(6px)',
          padding: 16,
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !recordPayment.isPending) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          style={{
            background: 'var(--surface-solid)',
            color: 'var(--text-primary)',
            borderRadius: 16,
            maxWidth: 520,
            width: '100%',
            maxHeight: '92vh',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            border: '1px solid var(--border)',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--surface-1)',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: 'rgba(13, 148, 136, 0.12)',
                  color: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Wallet size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                  {isRefundMode ? 'Refund Excess Advance Deposit' : 'Payment Settlement & Billing'}
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Admission #{admission.admissionNumber} · {admission.patient?.name || admission.patientId} · Bed {admission.bedOrRoom}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={recordPayment.isPending}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 4,
                borderRadius: 6,
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <form onSubmit={handleSave} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Outstanding Balance / Refund Highlight Card */}
            <div
              style={{
                background: 'var(--surface-1)',
                border: '1px solid var(--border)',
                borderRadius: 12,
                padding: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                    {isRefundMode ? 'Excess Deposit Available to Return' : 'Current Balance Due'}
                  </div>
                  <div
                    style={{
                      fontSize: '1.45rem',
                      fontWeight: 800,
                      color: isRefundMode ? '#f59e0b' : ledger.balanceDue > 0 ? '#ef4444' : '#10b981',
                      marginTop: 2,
                    }}
                  >
                    {isRefundMode ? inr(ledger.refundDue) : inr(ledger.balanceDue)}
                  </div>
                </div>

                <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <div>Net Bill: <strong>{inr(ledger.netCharges)}</strong></div>
                  <div>Total Paid: <strong style={{ color: '#10b981' }}>{inr(ledger.paid)}</strong></div>
                  {ledger.refunded > 0 && (
                    <div>Refunded: <strong style={{ color: '#ef4444' }}>−{inr(ledger.refunded)}</strong></div>
                  )}
                </div>
              </div>
            </div>

            {/* Refund Mode vs Payment Mode */}
            {isRefundMode ? (
              <>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="refund-amt" style={{ fontWeight: 600 }}>
                    Amount to Return to Patient (₹)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      id="refund-amt"
                      type="number"
                      min="1"
                      max={ledger.refundDue}
                      step="any"
                      className="form-input"
                      value={refundAmountInput}
                      onChange={(e) => setRefundAmountInput(e.target.value)}
                      style={{ fontWeight: 700, fontSize: '1rem' }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setRefundAmountInput(String(ledger.refundDue))}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      Full ({inr(ledger.refundDue)})
                    </button>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    Returned deposit reduces the held advance on the bill and is never added to clinic earnings.
                  </div>
                </div>

                <div>
                  <label className="form-label" style={{ fontWeight: 600, marginBottom: 8, display: 'block' }}>
                    Refund Method
                  </label>
                  <select
                    className="form-select form-input"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as IpdPaymentMethod)}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>

            {/* Payment Mode (OPD-aligned: Cash vs UPI) */}
            <div>
              <label className="form-label" style={{ fontWeight: 600, marginBottom: 8, display: 'block' }}>
                Payment Mode
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setMethod('CASH')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '11px 16px',
                    borderRadius: 10,
                    border:
                      method === 'CASH'
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border)',
                    background:
                      method === 'CASH'
                        ? 'rgba(13, 148, 136, 0.08)'
                        : 'var(--surface-1)',
                    color:
                      method === 'CASH'
                        ? 'var(--accent)'
                        : 'var(--text-primary)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Banknote size={18} />
                  <span>Cash</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMethod('UPI')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '11px 16px',
                    borderRadius: 10,
                    border:
                      method === 'UPI'
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border)',
                    background:
                      method === 'UPI'
                        ? 'rgba(13, 148, 136, 0.08)'
                        : 'var(--surface-1)',
                    color:
                      method === 'UPI'
                        ? 'var(--accent)'
                        : 'var(--text-primary)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <QrCode size={18} />
                  <span>UPI (QR Code)</span>
                </button>
              </div>
            </div>

            {/* Live UPI QR Code if UPI selected */}
            {method === 'UPI' && (
              <div style={{ marginTop: 2 }}>
                <UpiQrCode
                  upiId={activeUpiId}
                  payeeName={user?.clinicName || user?.doctorName || 'Clinic'}
                  amount={paidAmount > 0 ? paidAmount : ledger.balanceDue}
                  note={`IPD #${admission.admissionNumber} ${admission.patient?.name || ''}`}
                  onUpiIdChange={handleSaveUpiId}
                />
              </div>
            )}

            {/* Settlement Mode (Full / Half / Unpaid) - OPD Aligned */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label className="form-label" style={{ fontWeight: 600, margin: 0 }}>
                  Payment Settlement
                </label>
                {ledger.balanceDue > 0 && (
                  <span style={{ fontSize: '0.8rem', color: '#ef4444', fontWeight: 600 }}>
                    Current Due: {inr(ledger.balanceDue)}
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 10 }}>
                <button
                  type="button"
                  onClick={() => setSettlementType('FULL')}
                  style={{
                    padding: '10px 8px',
                    borderRadius: 8,
                    border:
                      settlementType === 'FULL'
                        ? '2px solid #10b981'
                        : '1px solid var(--border)',
                    background:
                      settlementType === 'FULL'
                        ? 'rgba(16, 185, 129, 0.12)'
                        : 'var(--surface-1)',
                    color:
                      settlementType === 'FULL' ? '#10b981' : 'var(--text-primary)',
                    fontWeight: 600,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  Full Paid ({inr(ledger.balanceDue)})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettlementType('PARTIAL');
                    if (!customPaidAmount || Number(customPaidAmount) === 0) {
                      setCustomPaidAmount(String(Math.floor(ledger.balanceDue / 2)));
                    }
                  }}
                  style={{
                    padding: '10px 8px',
                    borderRadius: 8,
                    border:
                      settlementType === 'PARTIAL'
                        ? '2px solid #f59e0b'
                        : '1px solid var(--border)',
                    background:
                      settlementType === 'PARTIAL'
                        ? 'rgba(245, 158, 11, 0.12)'
                        : 'var(--surface-1)',
                    color:
                      settlementType === 'PARTIAL' ? '#f59e0b' : 'var(--text-primary)',
                    fontWeight: 600,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  Partial / Half
                </button>

                <button
                  type="button"
                  onClick={() => setSettlementType('UNPAID')}
                  style={{
                    padding: '10px 8px',
                    borderRadius: 8,
                    border:
                      settlementType === 'UNPAID'
                        ? '2px solid #ef4444'
                        : '1px solid var(--border)',
                    background:
                      settlementType === 'UNPAID'
                        ? 'rgba(239, 68, 68, 0.12)'
                        : 'var(--surface-1)',
                    color:
                      settlementType === 'UNPAID' ? '#ef4444' : 'var(--text-primary)',
                    fontWeight: 600,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  No Payment (Due)
                </button>
              </div>

              {settlementType === 'PARTIAL' && (
                <div
                  style={{
                    background: 'rgba(245, 158, 11, 0.08)',
                    padding: '12px 14px',
                    borderRadius: 8,
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Amount Paid Now:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontWeight: 700 }}>₹</span>
                      <input
                        type="number"
                        min="0"
                        max={ledger.balanceDue}
                        value={customPaidAmount}
                        onChange={(e) => setCustomPaidAmount(e.target.value)}
                        className="form-input"
                        style={{ width: 120, height: 34, fontWeight: 700 }}
                        autoFocus
                      />
                    </div>
                  </div>

                  {/* Helper quick chips */}
                  {ledger.balanceDue > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {ledger.balanceDue > 100 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setCustomPaidAmount(String(Math.round(ledger.balanceDue / 2)))}
                          style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                        >
                          50% ({inr(Math.round(ledger.balanceDue / 2))})
                        </button>
                      )}
                      {ledger.balanceDue >= 1000 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setCustomPaidAmount('1000')}
                          style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                        >
                          ₹1,000
                        </button>
                      )}
                      {ledger.balanceDue >= 2000 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setCustomPaidAmount('2000')}
                          style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                        >
                          ₹2,000
                        </button>
                      )}
                      {ledger.balanceDue >= 5000 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setCustomPaidAmount('5000')}
                          style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                        >
                          ₹5,000
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Summary of balance remaining */}
              <div
                style={{
                  marginTop: 8,
                  fontSize: '0.82rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  color: projectedBalance > 0 ? '#ef4444' : '#10b981',
                  fontWeight: 600,
                }}
              >
                <span>
                  Status:{' '}
                  {projectedBalance === 0
                    ? 'PAID IN FULL'
                    : projectedBalance < ledger.balanceDue
                    ? 'PARTIALLY PAID'
                    : 'UNPAID / OVERDUE'}
                </span>
                <span>Remaining Due: {inr(projectedBalance)}</span>
              </div>
            </div>
              </>
            )}

            {/* Reference or Notes */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="pay-ref" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {isRefundMode ? 'Refund Note / Reference (Optional)' : 'Payment Reference / Remarks (Optional)'}
              </label>
              <input
                id="pay-ref"
                className="form-input"
                placeholder={isRefundMode ? 'e.g. Returned excess deposit in cash at billing desk' : 'UPI UTR number, transaction ID, or cashier note'}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                style={{ height: 36, fontSize: '0.85rem' }}
              />
            </div>

            {error && (
              <div className={styles.error} style={{ padding: 8, borderRadius: 6, background: 'rgba(239, 68, 68, 0.1)' }}>
                {error}
              </div>
            )}

            {/* Footer Buttons */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={recordPayment.isPending}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={recordPayment.isPending}
                style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <CheckCircle2 size={16} />
                <span>
                  {recordPayment.isPending
                    ? 'Recording…'
                    : isRefundMode
                    ? `Confirm Refund (${inr(refundAmount)})`
                    : settlementType === 'UNPAID'
                    ? 'Save as Pending Due'
                    : `Confirm Payment (${inr(paidAmount)})`}
                </span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}

// ── OPD-ALIGNED ADD CARE CHARGE MODAL (Centered Modal) ────────────────────────
export function AddChargeDrawer({
  open,
  onClose,
  admission,
}: {
  open: boolean;
  onClose: () => void;
  admission: IpdAdmission;
}) {
  const [mounted, setMounted] = useState(false);
  const { data: settings } = useSettings();
  const { addDayLog, updateDayLog } = useIpdMutations();

  const [serviceName, setServiceName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [targetDateKey, setTargetDateKey] = useState('');
  const [error, setError] = useState('');

  const availableStayDates = useMemo(() => {
    const baseDates = stayDates(admission);
    const logDates = (admission.dayWiseLogs || [])
      .map((l) => (l.date || '').slice(0, 10))
      .filter(Boolean);
    const set = new Set([...baseDates, ...logDates]);
    const sorted = Array.from(set).sort();
    return sorted.map((d) => {
      const dayNum = stayDayOf(d, admission.admissionDate);
      const isToday = d === localDateKey();
      const existingLog = (admission.dayWiseLogs || []).find((l) => (l.date || '').slice(0, 10) === d);
      return {
        dateKey: d,
        dayNumber: dayNum,
        isToday,
        hasLogs: !!existingLog,
        display: `Day ${dayNum} · ${fmtDate(d)}${isToday ? ' (Today)' : ''}`,
      };
    });
  }, [admission]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      setServiceName('');
      setQuantity('1');
      setUnitPrice('');
      setError('');
      const today = localDateKey();
      const hasToday = availableStayDates.some((d) => d.dateKey === today);
      if (hasToday) {
        setTargetDateKey(today);
      } else if (availableStayDates.length > 0) {
        setTargetDateKey(availableStayDates[availableStayDates.length - 1].dateKey);
      } else {
        setTargetDateKey(today);
      }
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open, availableStayDates]);

  const total = (Number(quantity) || 1) * (Number(unitPrice) || 0);

  const availableServices = useMemo(() => {
    return getAvailableClinicServices(settings);
  }, [settings]);

  const handleSelectPredefined = (name: string, price: number) => {
    setServiceName(name);
    setUnitPrice(String(price));
    setQuantity('1');
    setError('');
  };

  const handleSaveCharge = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = serviceName.trim();
    const qty = Math.max(1, Number(quantity) || 1);
    const price = Math.max(0, Number(unitPrice) || 0);

    if (!cleanName) return setError('Please enter a service or procedure name.');
    if (price <= 0) return setError('Please enter a valid price for the service.');

    const newProcedure: IpdProcedureItem = {
      name: cleanName,
      quantity: qty,
      unitPrice: price,
      totalPrice: qty * price,
    };

    const chosenDate = targetDateKey || localDateKey();
    const dayNum = stayDayOf(chosenDate, admission.admissionDate);

    try {
      const existing = (admission.dayWiseLogs || []).find((l) => (l.date || '').slice(0, 10) === chosenDate);

      if (existing) {
        const rounds = getDayRounds(existing);
        let updatedRounds = [...rounds];

        if (updatedRounds.length > 0) {
          const lastRound = updatedRounds[updatedRounds.length - 1];
          const updatedLastRound = {
            ...lastRound,
            procedures: [...(lastRound.procedures || []), newProcedure],
            charges: (Number(lastRound.charges) || 0) + newProcedure.totalPrice,
          };
          updatedRounds[updatedRounds.length - 1] = updatedLastRound;
        } else {
          updatedRounds = [
            {
              id: `rnd_${Date.now()}`,
              time: '12:00',
              roundType: 'Hospital Service',
              procedures: [newProcedure],
              charges: newProcedure.totalPrice,
              createdAt: new Date().toISOString(),
            },
          ];
        }

        const allProcedures = updatedRounds.flatMap((r) => r.procedures || []);
        const totalCharges = updatedRounds.reduce(
          (sum, r) => sum + (Number(r.charges) || 0),
          0
        );

        await updateDayLog.mutateAsync({
          id: admission.id,
          dayNumber: existing.dayNumber,
          input: {
            date: existing.date || chosenDate,
            doctorNotes: existing.doctorNotes,
            nursingNotes: existing.nursingNotes,
            vitals: existing.vitals,
            medications: existing.medications,
            procedures: allProcedures,
            dailyCharges: totalCharges,
            dietNotes: existing.dietNotes,
            rounds: updatedRounds.map((r) => ({
              ...r,
              charges: (r.procedures || []).reduce(
                (sum, p) =>
                  sum +
                  (Number(p.totalPrice) ||
                    (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)),
                0
              ),
            })),
          },
        });
      } else {
        const payload: AddIpdDayLogInput = {
          date: chosenDate,
          procedures: [newProcedure],
          dailyCharges: newProcedure.totalPrice,
          rounds: [
            {
              id: `rnd_${Date.now()}`,
              time: '12:00',
              roundType: 'Hospital Service',
              procedures: [newProcedure],
              charges: newProcedure.totalPrice,
              createdAt: new Date().toISOString(),
            },
          ],
        };

        await addDayLog.mutateAsync({
          id: admission.id,
          input: payload,
        });
      }

      toast(`Added "${cleanName}" (${inr(newProcedure.totalPrice)}) to Day ${dayNum} (${fmtDate(chosenDate)}).`, 'success');
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not add the charge.'), 'error');
    }
  };

  const isBusy = addDayLog.isPending || updateDayLog.isPending;

  if (!mounted || !open) return null;

  return createPortal(
    <AnimatePresence>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(6px)',
          padding: 16,
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !isBusy) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          style={{
            background: 'var(--surface-solid)',
            color: 'var(--text-primary)',
            borderRadius: 16,
            maxWidth: 520,
            width: '100%',
            maxHeight: '92vh',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            border: '1px solid var(--border)',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--surface-1)',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: 'rgba(13, 148, 136, 0.12)',
                  color: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                  Add Care Service / Charge
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Admission #{admission.admissionNumber} · Bed {admission.bedOrRoom}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 4,
                borderRadius: 6,
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSaveCharge} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Day of Inpatient Stay Selection */}
            <div>
              <label className="form-label" htmlFor="care-svc-day" style={{ fontWeight: 600, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Day of Inpatient Stay <span className="text-red">*</span></span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                  {fmtDate(targetDateKey)}
                </span>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
                <select
                  id="care-svc-day"
                  className="form-select form-input"
                  value={targetDateKey}
                  onChange={(e) => setTargetDateKey(e.target.value)}
                  style={{ fontWeight: 600, height: 38 }}
                >
                  {availableStayDates.map((d) => (
                    <option key={d.dateKey} value={d.dateKey}>
                      Day {d.dayNumber} · {fmtDate(d.dateKey)} {d.isToday ? '(Today)' : ''}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  className="form-input"
                  value={targetDateKey}
                  min={(admission.admissionDate || '').slice(0, 10)}
                  onChange={(e) => setTargetDateKey(e.target.value)}
                  style={{ width: 140, height: 38, fontSize: '0.84rem' }}
                  title="Or pick any specific date"
                />
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                Select which day of stay this care service or procedure should be added to.
              </div>
            </div>

            {/* Quick Common Hospital Services Pills (OPD-aligned) */}
            <div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 8 }}>
                Quick Common Services (Click to auto-fill)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {availableServices.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => handleSelectPredefined(s.name, s.price)}
                    style={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 20,
                      padding: '4px 10px',
                      fontSize: '0.76rem',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      transition: 'all 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent)')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
                  >
                    <Plus size={12} style={{ color: 'var(--accent)' }} />
                    <span>{s.name}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                      ({inr(s.price)})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Service Name Input */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="care-svc-name" style={{ fontWeight: 600 }}>
                Service / Procedure Name
              </label>
              <input
                id="care-svc-name"
                className="form-input"
                placeholder="e.g. Saline, Wound dressing, Specialist consultation, Nebulization"
                value={serviceName}
                onChange={(e) => {
                  setServiceName(e.target.value);
                  setError('');
                }}
                autoFocus
              />
            </div>

            {/* Quantity and Unit Price */}
            <div className={styles.grid2}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="care-svc-qty" style={{ fontWeight: 600 }}>
                  Quantity
                </label>
                <input
                  id="care-svc-qty"
                  className="form-input"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="care-svc-price" style={{ fontWeight: 600 }}>
                  Unit Rate (₹)
                </label>
                <input
                  id="care-svc-price"
                  className="form-input"
                  type="number"
                  min="0"
                  placeholder="0"
                  value={unitPrice}
                  onChange={(e) => {
                    setUnitPrice(e.target.value);
                    setError('');
                  }}
                />
              </div>
            </div>

            {/* Total Preview */}
            {total > 0 && (
              <div
                style={{
                  background: 'var(--surface-1)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  Total Charge Added:
                </span>
                <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent)' }}>
                  {inr(total)}
                </span>
              </div>
            )}

            {error && (
              <div className={styles.error} style={{ padding: 8, borderRadius: 6, background: 'rgba(239, 68, 68, 0.1)' }}>
                {error}
              </div>
            )}

            {/* Footer Buttons */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={isBusy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isBusy}
                style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <CheckCircle2 size={16} />
                <span>{isBusy ? 'Adding…' : 'Add to Patient Bill'}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}

// ── OPD-ALIGNED EDIT CARE CHARGE MODAL (Centered Modal) ────────────────────────
export function EditChargeModal({
  open,
  onClose,
  admission,
  line,
}: {
  open: boolean;
  onClose: () => void;
  admission: IpdAdmission;
  line: IpdLedgerLine | null;
}) {
  const [mounted, setMounted] = useState(false);
  const { updateDayLog, addDayLog, voidCharge } = useIpdMutations();

  const [serviceName, setServiceName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [targetDateKey, setTargetDateKey] = useState('');
  const [error, setError] = useState('');

  const availableStayDates = useMemo(() => {
    const baseDates = stayDates(admission);
    const logDates = (admission.dayWiseLogs || [])
      .map((l) => (l.date || '').slice(0, 10))
      .filter(Boolean);
    const set = new Set([...baseDates, ...logDates]);
    if (line?.date) set.add((line.date || '').slice(0, 10));
    const sorted = Array.from(set).sort();
    return sorted.map((d) => {
      const dayNum = stayDayOf(d, admission.admissionDate);
      const isToday = d === localDateKey();
      return {
        dateKey: d,
        dayNumber: dayNum,
        isToday,
        display: `Day ${dayNum} · ${fmtDate(d)}${isToday ? ' (Today)' : ''}`,
      };
    });
  }, [admission, line]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open && line) {
      document.body.style.overflow = 'hidden';
      // Clean display name by removing [Day X] prefix and × Qty suffix
      const cleanRaw = line.procedureName || line.description.replace(/^\[Day \d+[^\]]*\]\s*/, '').replace(/\s*×\s*\d+$/, '');
      setServiceName(cleanRaw);
      setQuantity(String(line.quantity || 1));
      setUnitPrice(String(line.unitPrice !== undefined ? line.unitPrice : line.debit));
      setTargetDateKey((line.date || '').slice(0, 10) || localDateKey());
      setError('');
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open, line]);

  if (!mounted || !open || !line) return null;

  const total = (Number(quantity) || 1) * (Number(unitPrice) || 0);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = serviceName.trim();
    const qty = Math.max(1, Number(quantity) || 1);
    const price = Math.max(0, Number(unitPrice) || 0);

    if (!cleanName) return setError('Please enter a service or procedure name.');
    if (price <= 0) return setError('Please enter a valid rate for the service.');

    const newProcedure: IpdProcedureItem = {
      name: cleanName,
      quantity: qty,
      unitPrice: price,
      totalPrice: qty * price,
    };

    try {
      if (line.isExtraCharge) {
        if (line.extraChargeId || line.refId) {
          try {
            await voidCharge.mutateAsync({
              id: admission.id,
              chargeId: line.extraChargeId || line.refId || line.id,
              reason: 'Updated via billing module',
            });
          } catch {}
        }

        const targetLog = (admission.dayWiseLogs || []).find((l) => (l.date || '').slice(0, 10) === targetDateKey);
        if (targetLog) {
          const rounds = getDayRounds(targetLog);
          let updatedRounds = [...rounds];
          if (updatedRounds.length > 0) {
            const lastRound = updatedRounds[updatedRounds.length - 1];
            updatedRounds[updatedRounds.length - 1] = {
              ...lastRound,
              procedures: [...(lastRound.procedures || []), newProcedure],
              charges: (Number(lastRound.charges) || 0) + newProcedure.totalPrice,
            };
          } else {
            updatedRounds = [{
              id: `rnd_${Date.now()}`,
              time: '12:00',
              roundType: 'Hospital Service',
              procedures: [newProcedure],
              charges: newProcedure.totalPrice,
              createdAt: new Date().toISOString(),
            }];
          }
          const allProcs = updatedRounds.flatMap((r) => r.procedures || []);
          const totalCharges = updatedRounds.reduce((sum, r) => sum + (Number(r.charges) || 0), 0);
          await updateDayLog.mutateAsync({
            id: admission.id,
            dayNumber: targetLog.dayNumber,
            input: {
              date: targetLog.date || targetDateKey,
              doctorNotes: targetLog.doctorNotes,
              nursingNotes: targetLog.nursingNotes,
              vitals: targetLog.vitals,
              medications: targetLog.medications,
              procedures: allProcs,
              dailyCharges: totalCharges,
              dietNotes: targetLog.dietNotes,
              rounds: updatedRounds,
            },
          });
        } else {
          await addDayLog.mutateAsync({
            id: admission.id,
            input: {
              date: targetDateKey,
              procedures: [newProcedure],
              dailyCharges: newProcedure.totalPrice,
              rounds: [{
                id: `rnd_${Date.now()}`,
                time: '12:00',
                roundType: 'Hospital Service',
                procedures: [newProcedure],
                charges: newProcedure.totalPrice,
                createdAt: new Date().toISOString(),
              }],
            },
          });
        }
      } else {
        const origDayNum = line.dayNumber;
        const targetDayNum = stayDayOf(targetDateKey, admission.admissionDate);

        if (origDayNum === targetDayNum) {
          const origLog = (admission.dayWiseLogs || []).find((l) => l.dayNumber === origDayNum);
          if (!origLog) throw new Error('Original day log not found');

          const rounds = getDayRounds(origLog);
          let updatedRounds = [...rounds];
          let found = false;

          for (let ri = 0; ri < updatedRounds.length; ri++) {
            const r = updatedRounds[ri];
            if (line.roundId && r.id !== line.roundId) continue;
            const procs = [...(r.procedures || [])];
            let pi = -1;
            if (line.procedureIndex !== undefined && procs[line.procedureIndex]?.name === line.procedureName) {
              pi = line.procedureIndex;
            } else {
              pi = procs.findIndex((p) => p.name === line.procedureName);
            }
            if (pi !== -1) {
              procs[pi] = newProcedure;
              const rCharges = procs.reduce((sum, p) => sum + (Number(p.totalPrice) || (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)), 0);
              updatedRounds[ri] = { ...r, procedures: procs, charges: rCharges };
              found = true;
              break;
            }
          }

          let updatedProcedures = origLog.procedures || [];
          if (!found && updatedProcedures.length > 0) {
            const pi = line.procedureIndex !== undefined ? line.procedureIndex : updatedProcedures.findIndex((p) => p.name === line.procedureName);
            if (pi !== -1 && pi < updatedProcedures.length) {
              const copy = [...updatedProcedures];
              copy[pi] = newProcedure;
              updatedProcedures = copy;
              found = true;
            }
          }

          const allProcs = updatedRounds.length > 0 ? updatedRounds.flatMap((r) => r.procedures || []) : updatedProcedures;
          const totalCharges = updatedRounds.length > 0
            ? updatedRounds.reduce((sum, r) => sum + (Number(r.charges) || 0), 0)
            : allProcs.reduce((sum, p) => sum + (Number(p.totalPrice) || (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)), 0);

          await updateDayLog.mutateAsync({
            id: admission.id,
            dayNumber: origLog.dayNumber,
            input: {
              date: origLog.date || targetDateKey,
              doctorNotes: origLog.doctorNotes,
              nursingNotes: origLog.nursingNotes,
              vitals: origLog.vitals,
              medications: origLog.medications,
              dietNotes: origLog.dietNotes,
              procedures: allProcs,
              dailyCharges: totalCharges,
              rounds: updatedRounds,
            },
          });
        } else {
          // Moved between days
          const origLog = (admission.dayWiseLogs || []).find((l) => l.dayNumber === origDayNum);
          if (origLog) {
            const rounds = getDayRounds(origLog);
            let updatedRounds = [...rounds];
            let found = false;

            for (let ri = 0; ri < updatedRounds.length; ri++) {
              const r = updatedRounds[ri];
              if (line.roundId && r.id !== line.roundId) continue;
              const procs = [...(r.procedures || [])];
              const pi = line.procedureIndex !== undefined && procs[line.procedureIndex]?.name === line.procedureName
                ? line.procedureIndex
                : procs.findIndex((p) => p.name === line.procedureName);
              if (pi !== -1) {
                procs.splice(pi, 1);
                const rCharges = procs.reduce((sum, p) => sum + (Number(p.totalPrice) || (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)), 0);
                updatedRounds[ri] = { ...r, procedures: procs, charges: rCharges };
                found = true;
                break;
              }
            }

            let updatedProcedures = origLog.procedures || [];
            if (!found && updatedProcedures.length > 0) {
              const pi = line.procedureIndex !== undefined ? line.procedureIndex : updatedProcedures.findIndex((p) => p.name === line.procedureName);
              if (pi !== -1 && pi < updatedProcedures.length) {
                const copy = [...updatedProcedures];
                copy.splice(pi, 1);
                updatedProcedures = copy;
              }
            }

            const allProcs = updatedRounds.length > 0 ? updatedRounds.flatMap((r) => r.procedures || []) : updatedProcedures;
            const totalCharges = updatedRounds.length > 0
              ? updatedRounds.reduce((sum, r) => sum + (Number(r.charges) || 0), 0)
              : allProcs.reduce((sum, p) => sum + (Number(p.totalPrice) || (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)), 0);

            await updateDayLog.mutateAsync({
              id: admission.id,
              dayNumber: origLog.dayNumber,
              input: {
                date: origLog.date,
                doctorNotes: origLog.doctorNotes,
                nursingNotes: origLog.nursingNotes,
                vitals: origLog.vitals,
                medications: origLog.medications,
                dietNotes: origLog.dietNotes,
                procedures: allProcs,
                dailyCharges: totalCharges,
                rounds: updatedRounds,
              },
            });
          }

          // Add to target day
          const targetLog = (admission.dayWiseLogs || []).find((l) => (l.date || '').slice(0, 10) === targetDateKey);
          if (targetLog) {
            const rounds = getDayRounds(targetLog);
            let updatedRounds = [...rounds];
            if (updatedRounds.length > 0) {
              const lastRound = updatedRounds[updatedRounds.length - 1];
              updatedRounds[updatedRounds.length - 1] = {
                ...lastRound,
                procedures: [...(lastRound.procedures || []), newProcedure],
                charges: (Number(lastRound.charges) || 0) + newProcedure.totalPrice,
              };
            } else {
              updatedRounds = [{
                id: `rnd_${Date.now()}`,
                time: '12:00',
                roundType: 'Hospital Service',
                procedures: [newProcedure],
                charges: newProcedure.totalPrice,
                createdAt: new Date().toISOString(),
              }];
            }
            const allProcs = updatedRounds.flatMap((r) => r.procedures || []);
            const totalCharges = updatedRounds.reduce((sum, r) => sum + (Number(r.charges) || 0), 0);
            await updateDayLog.mutateAsync({
              id: admission.id,
              dayNumber: targetLog.dayNumber,
              input: {
                date: targetLog.date || targetDateKey,
                doctorNotes: targetLog.doctorNotes,
                nursingNotes: targetLog.nursingNotes,
                vitals: targetLog.vitals,
                medications: targetLog.medications,
                dietNotes: targetLog.dietNotes,
                procedures: allProcs,
                dailyCharges: totalCharges,
                rounds: updatedRounds,
              },
            });
          } else {
            await addDayLog.mutateAsync({
              id: admission.id,
              input: {
                date: targetDateKey,
                procedures: [newProcedure],
                dailyCharges: newProcedure.totalPrice,
                rounds: [{
                  id: `rnd_${Date.now()}`,
                  time: '12:00',
                  roundType: 'Hospital Service',
                  procedures: [newProcedure],
                  charges: newProcedure.totalPrice,
                  createdAt: new Date().toISOString(),
                }],
              },
            });
          }
        }
      }

      toast(`Updated "${cleanName}" (${inr(newProcedure.totalPrice)}) on Day ${stayDayOf(targetDateKey, admission.admissionDate)}!`, 'success');
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not update the charge.'), 'error');
    }
  };

  const isBusy = addDayLog.isPending || updateDayLog.isPending;

  return createPortal(
    <AnimatePresence>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(6px)',
          padding: 16,
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !isBusy) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          style={{
            background: 'var(--surface-solid)',
            color: 'var(--text-primary)',
            borderRadius: 16,
            maxWidth: 520,
            width: '100%',
            maxHeight: '92vh',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            border: '1px solid var(--border)',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--surface-1)',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: 'rgba(13, 148, 136, 0.12)',
                  color: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Pencil size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                  Edit Care Service / Charge
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Admission #{admission.admissionNumber} · Bed {admission.bedOrRoom}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 4,
                borderRadius: 6,
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSave} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Day of Stay Selection */}
            <div>
              <label className="form-label" htmlFor="edit-svc-day" style={{ fontWeight: 600, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Day of Inpatient Stay <span className="text-red">*</span></span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                  {fmtDate(targetDateKey)}
                </span>
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
                <select
                  id="edit-svc-day"
                  className="form-select form-input"
                  value={targetDateKey}
                  onChange={(e) => setTargetDateKey(e.target.value)}
                  style={{ fontWeight: 600, height: 38 }}
                >
                  {availableStayDates.map((d) => (
                    <option key={d.dateKey} value={d.dateKey}>
                      Day {d.dayNumber} · {fmtDate(d.dateKey)} {d.isToday ? '(Today)' : ''}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  className="form-input"
                  value={targetDateKey}
                  min={(admission.admissionDate || '').slice(0, 10)}
                  onChange={(e) => setTargetDateKey(e.target.value)}
                  style={{ width: 140, height: 38, fontSize: '0.84rem' }}
                  title="Or pick any specific date"
                />
              </div>
            </div>

            {/* Service Name Input */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="edit-svc-name" style={{ fontWeight: 600 }}>
                Service / Procedure Name
              </label>
              <input
                id="edit-svc-name"
                className="form-input"
                placeholder="e.g. Saline, Wound dressing, Specialist consultation, Nebulization"
                value={serviceName}
                onChange={(e) => {
                  setServiceName(e.target.value);
                  setError('');
                }}
                autoFocus
              />
            </div>

            {/* Quantity and Unit Price */}
            <div className={styles.grid2}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="edit-svc-qty" style={{ fontWeight: 600 }}>
                  Quantity
                </label>
                <input
                  id="edit-svc-qty"
                  className="form-input"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="edit-svc-price" style={{ fontWeight: 600 }}>
                  Unit Rate (₹)
                </label>
                <input
                  id="edit-svc-price"
                  className="form-input"
                  type="number"
                  min="0"
                  placeholder="0"
                  value={unitPrice}
                  onChange={(e) => {
                    setUnitPrice(e.target.value);
                    setError('');
                  }}
                />
              </div>
            </div>

            {/* Total Preview */}
            {total > 0 && (
              <div
                style={{
                  background: 'var(--surface-1)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  Total Charge:
                </span>
                <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent)' }}>
                  {inr(total)}
                </span>
              </div>
            )}

            {error && (
              <div className={styles.error} style={{ padding: 8, borderRadius: 6, background: 'rgba(239, 68, 68, 0.1)' }}>
                {error}
              </div>
            )}

            {/* Footer Buttons */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={isBusy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isBusy}
                style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <CheckCircle2 size={16} />
                <span>{isBusy ? 'Saving…' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}

// ── CONFIRM REMOVE CARE CHARGE MODAL ─────────────────────────────────────────
export function ConfirmDeleteChargeModal({
  open,
  onClose,
  admission,
  line,
}: {
  open: boolean;
  onClose: () => void;
  admission: IpdAdmission;
  line: IpdLedgerLine | null;
}) {
  const [mounted, setMounted] = useState(false);
  const { updateDayLog, voidCharge } = useIpdMutations();
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !open || !line) return null;

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      if (line.isExtraCharge) {
        await voidCharge.mutateAsync({
          id: admission.id,
          chargeId: line.extraChargeId || line.refId || line.id,
          reason: 'Removed from billing module',
        });
      } else {
        const origLog = (admission.dayWiseLogs || []).find((l) => l.dayNumber === line.dayNumber);
        if (origLog) {
          const rounds = getDayRounds(origLog);
          let updatedRounds = [...rounds];
          let found = false;

          for (let ri = 0; ri < updatedRounds.length; ri++) {
            const r = updatedRounds[ri];
            if (line.roundId && r.id !== line.roundId) continue;
            const procs = [...(r.procedures || [])];
            const pi = line.procedureIndex !== undefined && procs[line.procedureIndex]?.name === line.procedureName
              ? line.procedureIndex
              : procs.findIndex((p) => p.name === line.procedureName);
            if (pi !== -1) {
              procs.splice(pi, 1);
              const rCharges = procs.reduce((sum, p) => sum + (Number(p.totalPrice) || (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)), 0);
              updatedRounds[ri] = { ...r, procedures: procs, charges: rCharges };
              found = true;
              break;
            }
          }

          let updatedProcedures = origLog.procedures || [];
          if (!found && updatedProcedures.length > 0) {
            const pi = line.procedureIndex !== undefined ? line.procedureIndex : updatedProcedures.findIndex((p) => p.name === line.procedureName);
            if (pi !== -1 && pi < updatedProcedures.length) {
              const copy = [...updatedProcedures];
              copy.splice(pi, 1);
              updatedProcedures = copy;
            }
          }

          const allProcs = updatedRounds.length > 0 ? updatedRounds.flatMap((r) => r.procedures || []) : updatedProcedures;
          const totalCharges = updatedRounds.length > 0
            ? updatedRounds.reduce((sum, r) => sum + (Number(r.charges) || 0), 0)
            : allProcs.reduce((sum, p) => sum + (Number(p.totalPrice) || (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)), 0);

          await updateDayLog.mutateAsync({
            id: admission.id,
            dayNumber: origLog.dayNumber,
            input: {
              date: origLog.date,
              doctorNotes: origLog.doctorNotes,
              nursingNotes: origLog.nursingNotes,
              vitals: origLog.vitals,
              medications: origLog.medications,
              dietNotes: origLog.dietNotes,
              procedures: allProcs,
              dailyCharges: totalCharges,
              rounds: updatedRounds,
            },
          });
        }
      }

      toast(`Removed charge "${line.procedureName || line.description}" (${inr(line.debit)}).`, 'success');
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not remove the charge.'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(6px)',
          padding: 16,
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !isDeleting) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          style={{
            background: 'var(--surface-solid)',
            color: 'var(--text-primary)',
            borderRadius: 16,
            maxWidth: 440,
            width: '100%',
            overflow: 'hidden',
            border: '1px solid var(--border)',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: 'var(--red)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Trash2 size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                  Remove Charge from Bill?
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  Admission #{admission.admissionNumber} · Bed {admission.bedOrRoom}
                </div>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Are you sure you want to remove <strong style={{ color: 'var(--text-primary)' }}>{line.procedureName || line.description}</strong> ({inr(line.debit)})? This will deduct the charge from the patient&apos;s bill and recalculate the balance due.
            </p>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 10,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onClose}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleDelete}
                disabled={isDeleting}
                style={{
                  background: 'var(--red)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Trash2 size={14} />
                <span>{isDeleting ? 'Removing…' : 'Remove Charge'}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}

// ── EDIT BED / ROOM CHARGES MODAL (PER-ADMISSION / PER-BILL ONLY) ─────────────
export function EditBedChargeModal({
  open,
  onClose,
  admission,
}: {
  open: boolean;
  onClose: () => void;
  admission: IpdAdmission;
}) {
  const [mounted, setMounted] = useState(false);
  const { data: settings } = useSettings();
  const { updateBedCharge } = useIpdMutations();
  const ledger = ledgerOf(admission, settings);

  const currentDays = Math.max(1, ledger.billableDays || 1);
  const initialDailyRate = useMemo(() => {
    const segments = admission.bedHistory || [];
    const last = segments.length ? segments[segments.length - 1] : undefined;
    if (last && (last.rateOverridden || (last.customAmount !== undefined && last.customAmount !== null) || Number(last.dailyRate) > 0)) {
      return Number(last.dailyRate || 0);
    }
    return Math.round(ledger.roomCharges / currentDays);
  }, [admission.bedHistory, ledger.roomCharges, currentDays]);

  const [dailyRateInput, setDailyRateInput] = useState('');
  const [totalAmountInput, setTotalAmountInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      setDailyRateInput(String(initialDailyRate));
      setTotalAmountInput(String(ledger.roomCharges));
      setError('');
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open, initialDailyRate, ledger.roomCharges]);

  if (!mounted || !open) return null;

  const handleDailyRateChange = (val: string) => {
    setDailyRateInput(val);
    setError('');
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0) {
      setTotalAmountInput(String(Math.round(n * currentDays * 100) / 100));
    }
  };

  const handleTotalChange = (val: string) => {
    setTotalAmountInput(val);
    setError('');
    const totalNum = Number(val);
    if (Number.isFinite(totalNum) && totalNum >= 0 && currentDays > 0) {
      setDailyRateInput(String(Math.round((totalNum / currentDays) * 100) / 100));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(dailyRateInput);
    const total = Number(totalAmountInput);

    if (!Number.isFinite(rate) || rate < 0) {
      return setError('Enter a valid non-negative daily bed rate (0 or more).');
    }
    if (!Number.isFinite(total) || total < 0) {
      return setError('Enter a valid non-negative total bed charge (0 or more).');
    }

    const expectedTotal = Math.round(rate * currentDays * 100) / 100;
    const customAmount = Math.abs(total - expectedTotal) > 0.01 ? Math.round(total * 100) / 100 : null;

    try {
      await updateBedCharge.mutateAsync({
        id: admission.id,
        input: {
          dailyRate: Math.round(rate * 100) / 100,
          customAmount,
        },
      });
      toast(`Bed charge updated to ${inr(total)} for this bill`, 'success');
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to update bed charge.'), 'error');
    }
  };

  const isBusy = updateBedCharge.isPending;

  return createPortal(
    <AnimatePresence>
      <div
        className="modal-backdrop"
        onClick={() => !isBusy && onClose()}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.72)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: 480,
            background: 'var(--surface-solid)',
            border: '1px solid var(--border)',
            borderRadius: 16,
            boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--surface-2)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: 'rgba(13, 148, 136, 0.14)',
                  color: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BedDouble size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                  Edit Bed / Room Charges
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {admission.bedOrRoom} · {currentDays} {currentDays === 1 ? 'day' : 'days'} stay
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 4,
                borderRadius: 6,
              }}
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSave} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
                background: 'rgba(13, 148, 136, 0.08)',
                border: '1px solid rgba(13, 148, 136, 0.2)',
                borderRadius: 8,
                padding: '8px 12px',
              }}
            >
              Applies only to this specific admission &amp; bill (#{admission.admissionNumber}). Default ward rates in Settings remain unchanged.
            </div>

            <div className={styles.grid2}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="edit-bed-daily" style={{ fontWeight: 600 }}>
                  Rate per Day (₹)
                </label>
                <input
                  id="edit-bed-daily"
                  className="form-input"
                  type="number"
                  min="0"
                  step="any"
                  value={dailyRateInput}
                  onChange={(e) => handleDailyRateChange(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="edit-bed-total" style={{ fontWeight: 600 }}>
                  Total Bed Charge (₹)
                </label>
                <input
                  id="edit-bed-total"
                  className="form-input"
                  type="number"
                  min="0"
                  step="any"
                  value={totalAmountInput}
                  onChange={(e) => handleTotalChange(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => handleTotalChange('0')}
                style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
              >
                Waive Bed Charge (₹0)
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => handleDailyRateChange(String(initialDailyRate))}
                style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
              >
                Reset Current ({inr(initialDailyRate)}/day)
              </button>
            </div>

            {error && (
              <div className={styles.error} style={{ padding: 8, borderRadius: 6, background: 'rgba(239, 68, 68, 0.1)' }}>
                {error}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isBusy}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isBusy}
                style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <CheckCircle2 size={16} />
                <span>{isBusy ? 'Saving…' : 'Update Bed Charge'}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}

// ── UNIFIED DISCHARGE MODAL (NO CHECKLIST — DIRECT CLINICAL & BILLING SETTLEMENT) ──
export function DischargeModal({
  open,
  onClose,
  admission,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  admission: IpdAdmission;
  onSuccess?: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const { data: settings } = useSettings();
  const { user } = useAuth();
  const { discharge, applyDiscount } = useIpdMutations();
  const { update: updateSettings } = useSettingsMutations();
  const { data: inventory = [] } = useMedicines();
  const { create: createMedMut } = useMedicineMutations();
  const { data: templates = [] } = useTemplates();
  const ledger = ledgerOf(admission, settings);

  const handleSaveUpiId = async (newUpiId: string) => {
    try {
      await updateSettings.mutateAsync({ upiId: newUpiId });
    } catch {
      // toast in component
    }
  };

  // Form states
  const [dischargeAt, setDischargeAt] = useState(toLocalInput());
  const [summary, setSummary] = useState('');
  const [advice, setAdvice] = useState('');
  const [rxMeds, setRxMeds] = useState<PrescribedMedicine[]>([]);
  const [medQuery, setMedQuery] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

  // Financial verification states
  const [discountVal, setDiscountVal] = useState<string>('0');
  const [discountType, setDiscountType] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [discountPercent, setDiscountPercent] = useState<string>('0');
  const [settlementType, setSettlementType] = useState<'FULL' | 'PARTIAL' | 'UNPAID'>('FULL');
  const [customPaidAmount, setCustomPaidAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<IpdPaymentMethod>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [allowDischargeWithBalance, setAllowDischargeWithBalance] = useState(false);
  const [returnExcess, setReturnExcess] = useState(true);
  const [refundAmountInput, setRefundAmountInput] = useState<string>('');
  const [refundMethod, setRefundMethod] = useState<IpdPaymentMethod>('CASH');
  const [refundReference, setRefundReference] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Initialize summary, advice, and discharge meds from last visit when opened
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    setDischargeAt(toLocalInput());
    setError('');

    if (!summary) {
      setSummary(
        `Patient admitted with ${admission.diagnosis || 'illness'} has recovered satisfactorily. Hemodynamically stable at time of discharge.`
      );
    }
    if (!advice) {
      setAdvice(
        'Review in OPD after 5–7 days. Continue prescribed home medications. Return immediately if fever, severe pain, or warning symptoms recur.'
      );
    }

    // Prefill dischargeMedications or from last visit
    if (rxMeds.length === 0) {
      if (admission.dischargeMedications) {
        try {
          const parsed = JSON.parse(admission.dischargeMedications);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setRxMeds(parsed);
          }
        } catch {}
      } else {
        const logs = admission.dayWiseLogs || [];
        if (logs.length > 0) {
          const lastLog = logs[logs.length - 1];
          const rounds = getDayRounds(lastLog);
          const lastRound = rounds[rounds.length - 1];
          const sourceMeds = lastRound?.medications || lastLog.medications || [];

          if (sourceMeds.length > 0) {
            setRxMeds(
              sourceMeds.map((m) => ({
                name: m.name,
                dose: m.dose || '1-0-1',
                duration: '5 days',
                instructions: m.instructions || 'After Food',
              }))
            );
          }
        }
      }
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [open, admission]);

  // Financial calculations
  const grossCharges = ledger.grossCharges;
  const advancePaid = Number(admission.advancePaid || 0);
  const currentNetPaid = ledger.netPaid;

  const calculatedDiscount = useMemo(() => {
    if (discountType === 'PERCENT') {
      const pct = parseFloat(discountPercent) || 0;
      return Math.round((grossCharges * Math.min(100, Math.max(0, pct))) / 100);
    }
    return Math.min(grossCharges, parseFloat(discountVal) || 0);
  }, [discountType, discountPercent, discountVal, grossCharges]);

  const finalNetBill = Math.max(0, grossCharges - calculatedDiscount);
  const remainingDue = Math.max(0, finalNetBill - currentNetPaid);
  const excessDeposit = Math.max(0, currentNetPaid - finalNetBill);

  useEffect(() => {
    if (open) {
      setSettlementType('FULL');
      setCustomPaidAmount(remainingDue > 0 ? String(Math.floor(remainingDue / 2)) : '0');
    }
  }, [open, remainingDue]);

  useEffect(() => {
    if (open) {
      setReturnExcess(excessDeposit > 0);
      setRefundAmountInput(excessDeposit > 0 ? String(excessDeposit) : '0');
    }
  }, [open, excessDeposit]);

  const finalPayNum = useMemo(() => {
    if (remainingDue <= 0) return 0;
    if (settlementType === 'FULL') return remainingDue;
    if (settlementType === 'UNPAID') return 0;
    const custom = parseFloat(customPaidAmount);
    return isNaN(custom) ? 0 : Math.min(remainingDue, Math.max(0, custom));
  }, [remainingDue, settlementType, customPaidAmount]);

  const refundNum = useMemo(() => {
    if (!returnExcess || excessDeposit <= 0) return 0;
    const parsed = parseFloat(refundAmountInput);
    return isNaN(parsed) ? 0 : Math.min(excessDeposit, Math.max(0, parsed));
  }, [returnExcess, excessDeposit, refundAmountInput]);

  const projectedFinalDue = useMemo(() => {
    return Math.max(0, remainingDue - finalPayNum);
  }, [remainingDue, finalPayNum]);

  const activeDischargeUpiId = (settings?.upiId || (user as any)?.upiId || 'clinic@upi').trim();

  // Medicine search
  const filteredMeds = useMemo(() => {
    const q = medQuery.toLowerCase().trim();
    if (!q) return [];
    return inventory
      .filter((m) => m.name.toLowerCase().includes(q) && !rxMeds.some((existing) => existing.name.toLowerCase() === m.name.toLowerCase()))
      .slice(0, 20);
  }, [medQuery, inventory, rxMeds]);

  const handleAddMedicine = (m: { id?: number; name: string; defaultDose?: string; defaultDuration?: string }) => {
    setRxMeds((prev) => [
      ...prev,
      {
        medicineId: m.id,
        name: m.name,
        dose: m.defaultDose || '1-0-1',
        duration: m.defaultDuration || '5 days',
        instructions: 'After Food',
      },
    ]);
    setMedQuery('');
  };

  const handleAddNewMedicine = async (rawName: string) => {
    const name = rawName.trim();
    if (!name) return;
    try {
      const created = await createMedMut.mutateAsync({ name, category: 'Other', defaultDose: '1-0-1', defaultDuration: '5 days' });
      handleAddMedicine(created);
      toast(`Added "${name}" to master catalog & prescription.`, 'success');
    } catch {
      handleAddMedicine({ name, defaultDose: '1-0-1', defaultDuration: '5 days' });
    }
  };

  const patchRxMed = (i: number, p: Partial<PrescribedMedicine>) => {
    setRxMeds((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...p } : m)));
  };

  const removeRxMed = (i: number) => {
    setRxMeds((prev) => prev.filter((_, idx) => idx !== i));
  };

  const applyTemplate = (templateId: string) => {
    const t = templates.find((tpl) => String(tpl.id) === templateId);
    if (!t) return;
    if (t.medicines && t.medicines.length > 0) {
      setRxMeds((prev) => {
        const existingNames = new Set(prev.map((m) => m.name.toLowerCase().trim()));
        const newMeds = t.medicines
          .filter((m) => !existingNames.has((m.name || '').toLowerCase().trim()))
          .map((m) => ({
            medicineId: m.medicineId,
            name: m.name,
            dose: m.dose || '1-0-1',
            duration: m.duration || '5 days',
            instructions: m.instructions || 'After Food',
          }));

        if (newMeds.length === 0 && prev.length > 0) {
          toast(`All medicines from "${t.name}" are already in the prescription.`, 'info');
          return prev;
        }
        return [...prev, ...newMeds];
      });
    }
    if (t.notes && !advice) setAdvice(t.notes);
    toast(`Prescription template "${t.name}" applied!`, 'success');
  };

  // Submit discharge
  const handleConfirmDischarge = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!summary.trim()) {
      return setError('Please enter the hospital course & condition at discharge.');
    }
    if (finalPayNum < 0) {
      return setError('Please enter a valid final payment amount.');
    }
    const projectedBalance = Math.max(0, remainingDue - finalPayNum);
    if (projectedBalance > 0 && !allowDischargeWithBalance && settlementType !== 'UNPAID') {
      return setError(`There is an outstanding balance of ${inr(projectedBalance)}. Please collect payment, select "No Payment (Due)", or check "Allow discharge with remaining balance due".`);
    }

    setError('');
    setIsSubmitting(true);

    try {
      // 1. Apply discharge discount on the server ledger if changed
      if (calculatedDiscount !== Number(admission.discount || 0)) {
        await applyDiscount.mutateAsync({
          id: admission.id,
          amount: calculatedDiscount,
          reason:
            discountType === 'PERCENT'
              ? `${discountPercent}% discount at discharge`
              : 'Discount applied at discharge',
        });
      }

      // 2. Complete IPD Discharge in backend (backend issues the single consolidated Bill automatically)
      const dischargePayload: DischargeIpdInput = {
        dischargeDate: new Date(dischargeAt).toISOString(),
        dischargeSummary: summary.trim(),
        dischargeMedications: rxMeds.length > 0 ? JSON.stringify(rxMeds) : undefined,
        dischargeNotes: advice.trim() || undefined,
        finalPayment: finalPayNum > 0 ? finalPayNum : undefined,
        paymentMethod,
        paymentReference: paymentReference.trim() || undefined,
        refundAmount: refundNum > 0 ? refundNum : undefined,
        refundMethod: refundNum > 0 ? refundMethod : undefined,
        refundReference: refundNum > 0 ? refundReference.trim() || undefined : undefined,
      };

      await discharge.mutateAsync({
        id: admission.id,
        input: dischargePayload,
      });

      toast('Patient successfully discharged and final bill issued!', 'success');
      onSuccess?.();
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not complete the discharge.'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!mounted || !open) return null;

  return createPortal(
    <AnimatePresence>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(6px)',
          padding: 16,
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !isSubmitting) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          style={{
            background: 'var(--surface-solid)',
            color: 'var(--text-primary)',
            borderRadius: 16,
            maxWidth: 780,
            width: '100%',
            maxHeight: '94vh',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            border: '1px solid var(--border)',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--surface-1)',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: 'rgba(16, 185, 129, 0.12)',
                  color: 'var(--green)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CheckCircle2 size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                  Discharge Patient &amp; Final Settlement
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Admission #{admission.admissionNumber} · {admission.patient?.name || admission.patientId} · Bed {admission.bedOrRoom} ({ledger.billableDays}d stay)
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 4,
                borderRadius: 6,
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Body Form */}
          <form onSubmit={handleConfirmDischarge} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* 1. Discharge Date & Time */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="discharge-datetime" style={{ fontWeight: 600 }}>
                Discharge Date &amp; Time
              </label>
              <input
                id="discharge-datetime"
                type="datetime-local"
                className="form-input"
                value={dischargeAt}
                onChange={(e) => setDischargeAt(e.target.value)}
                style={{ maxWidth: 300 }}
              />
            </div>

            {/* 2. Clinical Discharge Summary */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="discharge-course" style={{ fontWeight: 600 }}>
                Hospital Course &amp; Condition at Discharge <span className="text-red">*</span>
              </label>
              <textarea
                id="discharge-course"
                className="form-input form-textarea"
                rows={3}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  setError('');
                }}
                placeholder="Clinical response, treatments given, symptoms resolved, afebrile/stable at discharge..."
              />
            </div>

            {/* 3. Follow-up Advice */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="discharge-followup" style={{ fontWeight: 600 }}>
                Post-Discharge Instructions &amp; Follow-Up Advice
              </label>
              <textarea
                id="discharge-followup"
                className="form-input form-textarea"
                rows={2}
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
                placeholder="Review date, dietary precautions, activity restrictions, SOS warning symptoms..."
              />
            </div>

            {/* 4. Discharge Home Medications */}
            <div style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.9rem' }}>
                  <Pill size={16} style={{ color: 'var(--accent)' }} />
                  <span>Discharge Home Medications</span>
                  {rxMeds.length > 0 && <span className="badge badge-purple">{rxMeds.length}</span>}
                </div>

                {templates.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="text-xs text-secondary">Template:</span>
                    <select
                      className="form-select form-input"
                      style={{ fontSize: '0.78rem', height: 32, padding: '2px 24px 2px 8px', width: 'auto' }}
                      value={selectedTemplateId}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val && val !== selectedTemplateId) {
                          applyTemplate(val);
                          setSelectedTemplateId(val);
                        }
                      }}
                    >
                      <option value="">Select prescription template…</option>
                      {templates.map((t) => (
                        <option key={String(t.id)} value={String(t.id)}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Medicine Search */}
              <div style={{ position: 'relative', zIndex: 60, marginBottom: 10 }}>
                <div className="search-input-wrap">
                  <span className="s-icon">
                    <Search size={15} />
                  </span>
                  <input
                    className="search-input"
                    placeholder="Search medicine to prescribe for home discharge..."
                    value={medQuery}
                    onChange={(e) => setMedQuery(e.target.value)}
                  />
                </div>

                {medQuery.trim() !== '' && (
                  <div className="search-dropdown">
                    {filteredMeds.map((m) => (
                      <div key={m.id ?? m.name} className="search-result" onClick={() => handleAddMedicine(m)}>
                        <div className="sr-name">{m.name}</div>
                        <div className="sr-meta">
                          {[m.category, parseDoseToWords(m.defaultDose).en || m.defaultDose, m.defaultDuration]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    ))}
                    <div
                      className="search-result"
                      style={{ color: 'var(--accent)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
                      onClick={() => handleAddNewMedicine(medQuery)}
                    >
                      <Plus size={15} /> Add &quot;{medQuery.trim()}&quot; to catalog &amp; prescription
                    </div>
                  </div>
                )}
              </div>

              {/* Medicines List */}
              {rxMeds.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '14px', color: 'var(--text-muted)', fontSize: '0.82rem', border: '1px dashed var(--border)', borderRadius: 8 }}>
                  No home medications prescribed yet. Search above to add medicines.
                </div>
              ) : (
                rxMeds.map((m, i) => (
                  <div key={`${m.name}-${i}`} className="med-row" style={{ marginBottom: 6 }}>
                    <div className="med-row-field">
                      <input
                        className="form-input"
                        placeholder="Medicine name"
                        value={m.name}
                        onChange={(e) => patchRxMed(i, { name: e.target.value })}
                      />
                    </div>
                    <div className="med-row-field">
                      <DoseSelector value={m.dose} onChange={(v) => patchRxMed(i, { dose: v })} />
                    </div>
                    <div className="med-row-field">
                      <DurationSelect value={m.duration} onChange={(v) => patchRxMed(i, { duration: v })} />
                    </div>
                    <div className="med-row-field">
                      <InstructionPicker
                        instructionKeys={m.instructionKeys}
                        customInstruction={m.customInstruction}
                        languages={m.instructionLangs}
                        onChange={({ instructionKeys, customInstruction, languages, formattedText }) =>
                          patchRxMed(i, { instructions: formattedText, instructionKeys, customInstruction, instructionLangs: languages })
                        }
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--red)' }}
                        onClick={() => removeRxMed(i)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* 5. Financial Settlement Card */}
            <div style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Receipt size={16} style={{ color: 'var(--accent)' }} />
                <span>Financial Settlement</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 6 }}>
                <span className="text-secondary">Gross Hospital Charges ({ledger.billableDays}d stay):</span>
                <span style={{ fontWeight: 600 }}>{inr(grossCharges)}</span>
              </div>

              {/* Discount inputs */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0', paddingTop: 6, borderTop: '1px dashed var(--border)' }}>
                <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>Discount / Concession:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ display: 'flex', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setDiscountType('FLAT')}
                      style={{
                        padding: '2px 8px',
                        fontSize: '0.72rem',
                        background: discountType === 'FLAT' ? 'var(--accent)' : 'transparent',
                        color: discountType === 'FLAT' ? '#fff' : 'var(--text-secondary)',
                        fontWeight: 600,
                        borderRadius: 0,
                      }}
                    >
                      ₹
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setDiscountType('PERCENT')}
                      style={{
                        padding: '2px 8px',
                        fontSize: '0.72rem',
                        background: discountType === 'PERCENT' ? 'var(--accent)' : 'transparent',
                        color: discountType === 'PERCENT' ? '#fff' : 'var(--text-secondary)',
                        fontWeight: 600,
                        borderRadius: 0,
                      }}
                    >
                      %
                    </button>
                  </div>

                  {discountType === 'FLAT' ? (
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      placeholder="0"
                      style={{ width: 90, height: 30, fontSize: '0.85rem', textAlign: 'right' }}
                      value={discountVal}
                      onChange={(e) => setDiscountVal(e.target.value)}
                    />
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className="form-input"
                        placeholder="0"
                        style={{ width: 65, height: 30, fontSize: '0.85rem', textAlign: 'right' }}
                        value={discountPercent}
                        onChange={(e) => setDiscountPercent(e.target.value)}
                      />
                      <span style={{ fontSize: '0.82rem' }}>%</span>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', fontWeight: 600, marginBottom: 6 }}>
                <span>Final Payable Amount:</span>
                <span style={{ color: 'var(--accent)' }}>{inr(finalNetBill)}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', color: '#10b981', marginBottom: 6 }}>
                <span>Paid So Far (Advance + Interim):</span>
                <span style={{ fontWeight: 600 }}>{inr(currentNetPaid)}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '2px solid var(--border)' }}>
                <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                  {excessDeposit > 0 ? 'Excess Deposit to Return:' : 'Remaining Balance Due:'}
                </span>
                <span style={{ fontWeight: 800, fontSize: '1.2rem', color: excessDeposit > 0 ? '#f59e0b' : remainingDue > 0 ? '#ef4444' : '#10b981' }}>
                  {excessDeposit > 0 ? inr(excessDeposit) : inr(remainingDue)}
                </span>
              </div>

              {/* Excess Advance Deposit Refund Option */}
              {excessDeposit > 0 && (
                <div
                  style={{
                    marginTop: 14,
                    padding: 14,
                    borderRadius: 10,
                    background: 'rgba(245, 158, 11, 0.08)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                      <input
                        type="checkbox"
                        checked={returnExcess}
                        onChange={(e) => {
                          setReturnExcess(e.target.checked);
                          if (e.target.checked && (!refundAmountInput || Number(refundAmountInput) === 0)) {
                            setRefundAmountInput(String(excessDeposit));
                          }
                        }}
                      />
                      <span>Return Remaining Advance Deposit to Patient</span>
                    </label>
                    <span className="badge badge-amber" style={{ fontWeight: 700 }}>
                      {inr(excessDeposit)} Overpaid
                    </span>
                  </div>

                  <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    Patient deposited <strong>{inr(currentNetPaid)}</strong> against a final bill of <strong>{inr(finalNetBill)}</strong>. Only the bill amount ({inr(finalNetBill)}) counts in Dashboard earnings; returned deposit is recorded separately on the bill.
                  </p>

                  {returnExcess && (
                    <div className={styles.grid3}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" htmlFor="dc-modal-refund-amt" style={{ fontSize: '0.78rem' }}>
                          Refund Amount (₹)
                        </label>
                        <input
                          id="dc-modal-refund-amt"
                          type="number"
                          min="0"
                          max={excessDeposit}
                          step="any"
                          className="form-input"
                          value={refundAmountInput}
                          onChange={(e) => setRefundAmountInput(e.target.value)}
                          style={{ fontWeight: 700 }}
                        />
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" htmlFor="dc-modal-refund-method" style={{ fontSize: '0.78rem' }}>
                          Refund Mode
                        </label>
                        <select
                          id="dc-modal-refund-method"
                          className="form-select form-input"
                          value={refundMethod}
                          onChange={(e) => setRefundMethod(e.target.value as IpdPaymentMethod)}
                        >
                          {PAYMENT_METHODS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" htmlFor="dc-modal-refund-ref" style={{ fontSize: '0.78rem' }}>
                          Refund Note / Ref
                        </label>
                        <input
                          id="dc-modal-refund-ref"
                          className="form-input"
                          placeholder="Cash returned / UPI ref"
                          value={refundReference}
                          onChange={(e) => setRefundReference(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Final Settlement Options if balance due */}
              {remainingDue > 0 && (
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px dashed var(--border)', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Payment Mode */}
                  <div>
                    <label className="form-label" style={{ fontWeight: 600, marginBottom: 8, display: 'block' }}>
                      Payment Mode
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('CASH')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          padding: '10px 14px',
                          borderRadius: 10,
                          border: paymentMethod === 'CASH' ? '2px solid var(--accent)' : '1px solid var(--border)',
                          background: paymentMethod === 'CASH' ? 'rgba(13, 148, 136, 0.08)' : 'var(--surface-2)',
                          color: paymentMethod === 'CASH' ? 'var(--accent)' : 'var(--text-primary)',
                          fontWeight: 600,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <Banknote size={16} />
                        <span>Cash</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('UPI')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          padding: '10px 14px',
                          borderRadius: 10,
                          border: paymentMethod === 'UPI' ? '2px solid var(--accent)' : '1px solid var(--border)',
                          background: paymentMethod === 'UPI' ? 'rgba(13, 148, 136, 0.08)' : 'var(--surface-2)',
                          color: paymentMethod === 'UPI' ? 'var(--accent)' : 'var(--text-primary)',
                          fontWeight: 600,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <QrCode size={16} />
                        <span>UPI (QR Code)</span>
                      </button>
                    </div>
                  </div>

                  {/* Live UPI QR Code if UPI selected */}
                  {paymentMethod === 'UPI' && (
                    <div style={{ marginTop: 2 }}>
                      <UpiQrCode
                        upiId={activeDischargeUpiId}
                        payeeName={user?.clinicName || user?.doctorName || 'Clinic'}
                        amount={finalPayNum > 0 ? finalPayNum : remainingDue}
                        note={`Discharge #${admission.admissionNumber} ${admission.patient?.name || ''}`}
                        onUpiIdChange={handleSaveUpiId}
                      />
                    </div>
                  )}

                  {/* Settlement Mode (Full / Half / Unpaid) - OPD Aligned */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <label className="form-label" style={{ fontWeight: 600, margin: 0 }}>
                        Payment Settlement
                      </label>
                      <span style={{ fontSize: '0.8rem', color: '#ef4444', fontWeight: 600 }}>
                        Current Due: {inr(remainingDue)}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 10 }}>
                      <button
                        type="button"
                        onClick={() => setSettlementType('FULL')}
                        style={{
                          padding: '10px 8px',
                          borderRadius: 8,
                          border:
                            settlementType === 'FULL'
                              ? '2px solid #10b981'
                              : '1px solid var(--border)',
                          background:
                            settlementType === 'FULL'
                              ? 'rgba(16, 185, 129, 0.12)'
                              : 'var(--surface-2)',
                          color:
                            settlementType === 'FULL' ? '#10b981' : 'var(--text-primary)',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                        }}
                      >
                        Full Paid ({inr(remainingDue)})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSettlementType('PARTIAL');
                          if (!customPaidAmount || Number(customPaidAmount) === 0) {
                            setCustomPaidAmount(String(Math.floor(remainingDue / 2)));
                          }
                        }}
                        style={{
                          padding: '10px 8px',
                          borderRadius: 8,
                          border:
                            settlementType === 'PARTIAL'
                              ? '2px solid #f59e0b'
                              : '1px solid var(--border)',
                          background:
                            settlementType === 'PARTIAL'
                              ? 'rgba(245, 158, 11, 0.12)'
                              : 'var(--surface-2)',
                          color:
                            settlementType === 'PARTIAL' ? '#f59e0b' : 'var(--text-primary)',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                        }}
                      >
                        Partial / Half
                      </button>

                      <button
                        type="button"
                        onClick={() => setSettlementType('UNPAID')}
                        style={{
                          padding: '10px 8px',
                          borderRadius: 8,
                          border:
                            settlementType === 'UNPAID'
                              ? '2px solid #ef4444'
                              : '1px solid var(--border)',
                          background:
                            settlementType === 'UNPAID'
                              ? 'rgba(239, 68, 68, 0.12)'
                              : 'var(--surface-2)',
                          color:
                            settlementType === 'UNPAID' ? '#ef4444' : 'var(--text-primary)',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                        }}
                      >
                        No Payment (Due)
                      </button>
                    </div>

                    {settlementType === 'PARTIAL' && (
                      <div
                        style={{
                          background: 'rgba(245, 158, 11, 0.08)',
                          padding: '12px 14px',
                          borderRadius: 8,
                          border: '1px solid rgba(245, 158, 11, 0.3)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Amount Paid Now:</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontWeight: 700 }}>₹</span>
                            <input
                              type="number"
                              min="0"
                              max={remainingDue}
                              value={customPaidAmount}
                              onChange={(e) => setCustomPaidAmount(e.target.value)}
                              className="form-input"
                              style={{ width: 120, height: 34, fontWeight: 700 }}
                              autoFocus
                            />
                          </div>
                        </div>

                        {/* Helper quick chips */}
                        {remainingDue > 0 && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {remainingDue > 100 && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => setCustomPaidAmount(String(Math.round(remainingDue / 2)))}
                                style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                              >
                                50% ({inr(Math.round(remainingDue / 2))})
                              </button>
                            )}
                            {remainingDue >= 1000 && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => setCustomPaidAmount('1000')}
                                style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                              >
                                ₹1,000
                              </button>
                            )}
                            {remainingDue >= 2000 && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => setCustomPaidAmount('2000')}
                                style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                              >
                                ₹2,000
                              </button>
                            )}
                            {remainingDue >= 5000 && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => setCustomPaidAmount('5000')}
                                style={{ fontSize: '0.74rem', padding: '2px 8px', border: '1px solid var(--border)' }}
                              >
                                ₹5,000
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Summary of balance remaining */}
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: '0.82rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        color: projectedFinalDue > 0 ? '#ef4444' : '#10b981',
                        fontWeight: 600,
                      }}
                    >
                      <span>
                        Status:{' '}
                        {projectedFinalDue === 0
                          ? 'PAID IN FULL'
                          : projectedFinalDue < remainingDue
                          ? 'PARTIALLY PAID'
                          : 'UNPAID / OVERDUE'}
                      </span>
                      <span>Remaining Due: {inr(projectedFinalDue)}</span>
                    </div>
                  </div>

                  {/* Payment Reference */}
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="discharge-ref" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Payment Reference / Note (Optional)
                    </label>
                    <input
                      id="discharge-ref"
                      className="form-input"
                      placeholder="UPI UTR number, transaction ID, or cashier note"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      style={{ height: 36, fontSize: '0.85rem' }}
                    />
                  </div>

                  {/* Allow discharge with balance checkbox */}
                  {projectedFinalDue > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: 'rgba(239, 68, 68, 0.06)', borderRadius: 8, border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                      <input
                        id="allow-due"
                        type="checkbox"
                        checked={allowDischargeWithBalance || settlementType === 'UNPAID'}
                        onChange={(e) => setAllowDischargeWithBalance(e.target.checked)}
                      />
                      <label htmlFor="allow-due" style={{ fontSize: '0.82rem', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}>
                        Allow discharge with remaining balance due ({inr(projectedFinalDue)})
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>

            {error && (
              <div className={styles.error} style={{ padding: 8, borderRadius: 6, background: 'rgba(239, 68, 68, 0.1)' }}>
                {error}
              </div>
            )}

            {/* Footer Buttons */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting}
                style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <CheckCircle2 size={16} />
                <span>{isSubmitting ? 'Discharging…' : 'Confirm & Complete Discharge'}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
