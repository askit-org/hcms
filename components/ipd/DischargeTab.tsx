'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Pill,
  Plus,
  Printer,
  Receipt,
  Search,
  Sparkles,
  Stethoscope,
  Trash2,
  Wallet,
} from 'lucide-react';
import styles from './ipd.module.css';
import DoseSelector, { DurationSelect } from '@/components/DoseSelector';
import InstructionPicker from '@/components/InstructionPicker';
import { parseDoseToWords } from '@/lib/medicationInstructions';
import { fmtDate, fmtDateTime, inr, ledgerOf, PAYMENT_METHODS, toLocalInput } from './format';
import { getDayRounds } from '@/lib/utils/ipd';
import {
  useIpdMutations,
  useMedicines,
  useMedicineMutations,
  useSettings,
  useTemplates,
} from '@/lib/hooks/useQueries';
import ConfirmModal from '@/components/ConfirmModal';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import type {
  DischargeIpdInput,
  IpdAdmission,
  IpdPaymentMethod,
  PrescribedMedicine,
} from '@/lib/providers/types';

interface Props {
  admission: IpdAdmission;
  canEdit: boolean;
  onGoToBilling: () => void;
}

export default function DischargeTab({ admission, canEdit, onGoToBilling }: Props) {
  const { data: settings } = useSettings();
  const ledger = ledgerOf(admission, settings);
  const isDischarged = admission.status === 'DISCHARGED';

  const { discharge, applyDiscount } = useIpdMutations();
  const { data: inventory = [] } = useMedicines();
  const { create: createMedMut } = useMedicineMutations();
  const { data: templates = [] } = useTemplates();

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
  const [finalPaymentAmount, setFinalPaymentAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<IpdPaymentMethod>('CASH');
  const [paymentReference, setPaymentReference] = useState('');
  const [allowDischargeWithBalance, setAllowDischargeWithBalance] = useState(false);
  const [returnExcess, setReturnExcess] = useState(true);
  const [refundAmountInput, setRefundAmountInput] = useState<string>('');
  const [refundMethod, setRefundMethod] = useState<IpdPaymentMethod>('CASH');
  const [refundReference, setRefundReference] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  // Initialize summary, advice, and discharge meds from last visit if active
  useEffect(() => {
    if (isDischarged) return;

    if (!summary) {
      setSummary(`Patient admitted with ${admission.diagnosis || 'illness'} has recovered satisfactorily. Hemodynamically stable at time of discharge.`);
    }
    if (!advice) {
      setAdvice('Review in OPD after 5–7 days. Continue prescribed home medications. Return immediately if fever, severe pain, or warning symptoms recur.');
    }

    // Try parsing existing dischargeMedications or prefill from last visit
    if (admission.dischargeMedications) {
      try {
        const parsed = JSON.parse(admission.dischargeMedications);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRxMeds(parsed);
          return;
        }
      } catch {}
    }

    // Prefill from last visit if rxMeds is empty
    if (rxMeds.length === 0) {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admission.id, isDischarged]);

  // Financial recalculation for discharge
  const grossCharges = ledger.grossCharges;
  const advancePaid = Number(admission.advancePaid || 0);

  const calculatedDiscount = useMemo(() => {
    if (discountType === 'PERCENT') {
      const pct = parseFloat(discountPercent) || 0;
      return Math.round((grossCharges * Math.min(100, Math.max(0, pct))) / 100);
    }
    return Math.min(grossCharges, parseFloat(discountVal) || 0);
  }, [discountType, discountPercent, discountVal, grossCharges]);

  const netPayable = Math.max(0, grossCharges - calculatedDiscount);
  const currentNetPaid = ledger.netPaid;
  const balanceBeforeFinalPay = Math.max(0, netPayable - currentNetPaid);
  const excessDeposit = Math.max(0, currentNetPaid - netPayable);

  // Default final payment amount to the balance
  useEffect(() => {
    if (balanceBeforeFinalPay > 0 && !finalPaymentAmount) {
      setFinalPaymentAmount(String(balanceBeforeFinalPay));
    }
  }, [balanceBeforeFinalPay, finalPaymentAmount]);

  useEffect(() => {
    setReturnExcess(excessDeposit > 0);
    setRefundAmountInput(excessDeposit > 0 ? String(excessDeposit) : '0');
  }, [excessDeposit]);

  const finalPayNum = Number(finalPaymentAmount) || 0;
  const remainingDue = Math.max(0, balanceBeforeFinalPay - finalPayNum);
  const refundNum = useMemo(() => {
    if (!returnExcess || excessDeposit <= 0) return 0;
    const parsed = parseFloat(refundAmountInput);
    return isNaN(parsed) ? 0 : Math.min(excessDeposit, Math.max(0, parsed));
  }, [returnExcess, excessDeposit, refundAmountInput]);

  // Prerequisite step checks
  const totalRounds = useMemo(() => {
    return (admission.dayWiseLogs || []).reduce((acc, l) => acc + getDayRounds(l).length, 0);
  }, [admission.dayWiseLogs]);

  const step1ClinicalCareDone = totalRounds > 0;
  const step2SummaryDone = summary.trim().length > 10;
  const step3Settled = remainingDue === 0 || allowDischargeWithBalance;

  // Medicine search
  const filteredMeds = useMemo(() => {
    if (!medQuery.trim()) return [];
    const q = medQuery.toLowerCase().trim();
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
  const handleConfirmDischarge = async () => {
    setConfirmOpen(false);
    setError('');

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

      // 2. Discharge IPD Admission in backend (backend issues single authoritative final Bill)
      const validMeds = rxMeds.filter((m) => m.name.trim());
      const medsJson = validMeds.length > 0 ? JSON.stringify(validMeds) : undefined;

      const dischargePayload: DischargeIpdInput = {
        dischargeDate: new Date(dischargeAt).toISOString(),
        dischargeSummary: summary.trim() || undefined,
        dischargeMedications: medsJson,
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
    } catch (e) {
      toast(getErrorMessage(e, 'Could not complete the discharge.'), 'error');
    }
  };

  const handleValidateAndOpenConfirm = () => {
    if (!summary.trim()) {
      return setError('Please enter the clinical course and condition at discharge.');
    }
    if (finalPayNum < 0) {
      return setError('Please enter a valid final payment amount.');
    }
    if (remainingDue > 0 && !allowDischargeWithBalance) {
      return setError(`There is an outstanding balance of ${inr(remainingDue)}. Please collect the payment or check "Discharge with remaining balance" to proceed.`);
    }
    setError('');
    setConfirmOpen(true);
  };

  // ── RENDER ALREADY DISCHARGED READ-ONLY VIEW ─────────────────────────────────
  if (isDischarged) {
    let parsedMeds: PrescribedMedicine[] = [];
    if (admission.dischargeMedications) {
      try {
        const p = JSON.parse(admission.dischargeMedications);
        if (Array.isArray(p)) parsedMeds = p;
      } catch {}
    }

    return (
      <div>
        {/* Banner card */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: 'var(--green)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                  Patient Discharged on {fmtDateTime(admission.dischargeDate)}
                </div>
                <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                  {ledger.billableDays} days stay · Total Charges: {inr(ledger.grossCharges)} ·{' '}
                  {ledger.balanceDue > 0 ? (
                    <span style={{ color: 'var(--amber)', fontWeight: 700 }}>{inr(ledger.balanceDue)} Outstanding Balance</span>
                  ) : (
                    <span style={{ color: 'var(--green)', fontWeight: 700 }}>Fully Settled</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn btn-secondary btn-sm" href={`/ipd/${admission.id}/print?view=summary`}>
                <FileText size={14} /> Discharge Summary
              </Link>
              <Link className="btn btn-secondary btn-sm" href={`/ipd/${admission.id}/print?view=bill`}>
                <Printer size={14} /> Final Bill
              </Link>
              <Link className="btn btn-primary btn-sm" href={`/ipd/${admission.id}/print?view=both`}>
                <Printer size={14} /> Print Both
              </Link>
            </div>
          </div>
        </div>

        {/* Discharge Details Card */}
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card-title" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileText size={16} style={{ color: 'var(--accent)' }} />
            <span>Course in Hospital &amp; Condition at Discharge</span>
          </div>
          <p style={{ whiteSpace: 'pre-wrap', margin: '0 0 16px 0', fontSize: '0.9rem', lineHeight: 1.5 }}>
            {admission.dischargeSummary || 'Patient recovered satisfactorily and discharged in stable condition.'}
          </p>

          {parsedMeds.length > 0 && (
            <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <div className="card-title" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Pill size={16} style={{ color: 'var(--accent)' }} />
                <span>Discharge Home Medications Prescribed ({parsedMeds.length})</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Medicine</th>
                      <th>Dose</th>
                      <th>Duration</th>
                      <th>Instructions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedMeds.map((m, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600 }}>{m.name}</td>
                        <td>{m.dose || '—'}</td>
                        <td>{m.duration || '—'}</td>
                        <td>{m.instructions || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {admission.dischargeNotes && (
            <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <div className="card-title" style={{ marginBottom: 6 }}>
                Post-Discharge Advice &amp; Follow-Up Instructions
              </div>
              <p style={{ whiteSpace: 'pre-wrap', margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {admission.dischargeNotes}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── RENDER ACTIVE DISCHARGE VERIFICATION WORKFLOW ────────────────────────────
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--text-primary)' }}>
          Guided Patient Discharge &amp; Settlement Checklist
        </h2>
        <p className="text-xs text-secondary" style={{ margin: 0 }}>
          Verify that clinical care is documented, discharge summary is prepared, and financial charges are reconciled before discharging.
        </p>
      </div>

      {/* ── Clinical Summary & Home Medications ── */}
      <div className={styles.step}>
        <div className="form-group">
          <label className="form-label" htmlFor="dc-summary">
            Hospital Course &amp; Condition at Discharge <span className="text-red">*</span>
          </label>
          <textarea
            id="dc-summary"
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

        <div className="form-group">
          <label className="form-label" htmlFor="dc-advice">
            Post-Discharge Instructions &amp; Follow-Up Advice
          </label>
          <textarea
            id="dc-advice"
            className="form-input form-textarea"
            rows={2}
            value={advice}
            onChange={(e) => setAdvice(e.target.value)}
            placeholder="Review date, dietary precautions, activity restrictions, SOS warning symptoms..."
          />
        </div>

        {/* Discharge Home Medications Picker (OPD-aligned) */}
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
            <span className="form-label" style={{ marginBottom: 0 }}>
              Discharge Home Medications ({rxMeds.length})
            </span>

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

          {/* Search box */}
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

          {/* Medicines list */}
          {rxMeds.map((m, i) => (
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
          ))}
        </div>
      </div>

      {/* ── Billing & Financial Settlement Verification ── */}
      <div className={styles.step}>
        <div className={styles.stepHead}>
          <span className={`${styles.stepNum} ${step3Settled ? styles.stepDone : ''}`}>
            {step3Settled ? '✓' : '₹'}
          </span>
          <div style={{ flex: 1 }}>
            <span className={styles.stepTitle}>Billing &amp; Financial Settlement</span>
            <div className="text-xs text-secondary">
              Reconcile bed care charges, clinical care procedures, and collect final settlement
            </div>
          </div>
          {remainingDue === 0 ? (
            <span className="badge badge-green">Fully Settled</span>
          ) : allowDischargeWithBalance ? (
            <span className="badge badge-blue">Pending Approved</span>
          ) : (
            <span className="badge badge-amber">{inr(remainingDue)} Due</span>
          )}
        </div>

        {/* Financial Breakdown Card */}
        <div style={{ background: 'var(--surface-1)', borderRadius: 10, padding: 14, marginBottom: 14 }}>
          <div className={styles.totalRow}>
            <span>Room / Bed Charges ({ledger.billableDays}d @ {inr(ledger.roomCharges / Math.max(1, ledger.billableDays))}/day)</span>
            <span style={{ fontWeight: 600 }}>{inr(ledger.roomCharges)}</span>
          </div>
          <div className={styles.totalRow}>
            <span>Clinical Procedures &amp; Care Services ({ledger.lines.filter((l) => l.kind === 'CHARGE').length} items)</span>
            <span style={{ fontWeight: 600 }}>{inr(ledger.serviceCharges + ledger.otherCharges)}</span>
          </div>
          <div className={styles.totalRow} style={{ borderTop: '1px solid var(--border-light)', paddingTop: 6, marginTop: 4 }}>
            <span style={{ fontWeight: 700 }}>Gross Hospital Charges</span>
            <span style={{ fontWeight: 700, fontSize: '0.96rem' }}>{inr(grossCharges)}</span>
          </div>

          {/* Discount Inputs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Discount:</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                className="form-input"
                type="number"
                min="0"
                style={{ width: 110, height: 32, fontSize: '0.82rem' }}
                placeholder="Amount (₹)"
                value={discountVal}
                onChange={(e) => setDiscountVal(e.target.value)}
              />
            </div>
            {calculatedDiscount > 0 && (
              <span style={{ color: 'var(--purple)', fontSize: '0.82rem', fontWeight: 600 }}>
                − {inr(calculatedDiscount)} applied
              </span>
            )}
          </div>

          <div className={styles.totalRow}>
            <span>Advance Deposit Already Paid</span>
            <span style={{ color: 'var(--green)', fontWeight: 600 }}>− {inr(advancePaid)}</span>
          </div>

          {currentNetPaid > advancePaid && (
            <div className={styles.totalRow}>
              <span>Other Payments Received</span>
              <span style={{ color: 'var(--green)', fontWeight: 600 }}>− {inr(currentNetPaid - advancePaid)}</span>
            </div>
          )}

          <div className={`${styles.totalRow} ${styles.totalStrong}`}>
            <span>{excessDeposit > 0 ? 'Excess Deposit to Return' : 'Balance Due for Discharge'}</span>
            <span style={{ color: excessDeposit > 0 ? 'var(--amber)' : balanceBeforeFinalPay > 0 ? 'var(--amber)' : 'var(--green)', fontSize: '1.2rem', fontWeight: 800 }}>
              {excessDeposit > 0 ? inr(excessDeposit) : inr(balanceBeforeFinalPay)}
            </span>
          </div>
        </div>

        {/* Excess Advance Deposit Refund Section */}
        {excessDeposit > 0 && (
          <div style={{ border: '1px solid rgba(245, 158, 11, 0.35)', borderRadius: 8, padding: 14, background: 'rgba(245, 158, 11, 0.07)', marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer' }}>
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
                <span>Return Excess Advance Deposit to Patient</span>
              </label>
              <span className="badge badge-amber">{inr(excessDeposit)} Overpaid</span>
            </div>

            <p style={{ margin: '0 0 10px 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Advance &amp; payments received ({inr(currentNetPaid)}) exceed final bill ({inr(netPayable)}). Returned amount is noted on the bill and does not inflate Dashboard earnings.
            </p>

            {returnExcess && (
              <div className={styles.grid3}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="dc-refund-amt">
                    Refund Amount (₹)
                  </label>
                  <input
                    id="dc-refund-amt"
                    className="form-input"
                    type="number"
                    min="0"
                    max={excessDeposit}
                    step="any"
                    value={refundAmountInput}
                    onChange={(e) => setRefundAmountInput(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="dc-refund-method">
                    Refund Method
                  </label>
                  <select
                    id="dc-refund-method"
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
                  <label className="form-label" htmlFor="dc-refund-ref">
                    Refund Note / Reference
                  </label>
                  <input
                    id="dc-refund-ref"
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

        {/* Payment Collection Inputs if Balance Due */}
        {balanceBeforeFinalPay > 0 && (
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 14, background: 'var(--surface-solid)', marginBottom: 10 }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Wallet size={16} style={{ color: 'var(--accent)' }} />
              <span>Collect Final Discharge Payment</span>
            </div>

            <div className={styles.grid3}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="final-pay">
                  Amount to Collect (₹)
                </label>
                <input
                  id="final-pay"
                  className="form-input"
                  type="number"
                  min="0"
                  value={finalPaymentAmount}
                  onChange={(e) => {
                    setFinalPaymentAmount(e.target.value);
                    setError('');
                  }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="final-method">
                  Payment Method
                </label>
                <select
                  id="final-method"
                  className="form-select form-input"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as IpdPaymentMethod)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="final-ref">
                  Reference # (UPI/Card)
                </label>
                <input
                  id="final-ref"
                  className="form-input"
                  placeholder="Optional reference"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                />
              </div>
            </div>

            {remainingDue > 0 && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-light)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer', color: 'var(--amber)' }}>
                  <input
                    type="checkbox"
                    checked={allowDischargeWithBalance}
                    onChange={(e) => setAllowDischargeWithBalance(e.target.checked)}
                  />
                  <span>
                    Discharge with remaining balance of <strong>{inr(remainingDue)}</strong> (allow patient to settle later)
                  </span>
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── STEP 4: Discharge Date & Confirm Execution ── */}
      <div className="card" style={{ background: 'var(--surface-solid)', marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="discharge-datetime">
                Discharge Date &amp; Time
              </label>
              <input
                id="discharge-datetime"
                type="datetime-local"
                className="form-input"
                value={dischargeAt}
                min={toLocalInput(admission.admissionDate)}
                max={toLocalInput()}
                onChange={(e) => setDischargeAt(e.target.value)}
                style={{ width: 220 }}
              />
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            {error && (
              <div className={styles.error} style={{ marginBottom: 8 }}>
                {error}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary"
              style={{ fontWeight: 700 }}
              disabled={discharge.isPending}
              onClick={handleValidateAndOpenConfirm}
            >
              <CheckCircle2 size={16} />
              {discharge.isPending ? 'Completing discharge…' : 'Complete Discharge & Finalize Bill'}
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmDischarge}
        title="Complete Patient Discharge?"
        description={
          refundNum > 0
            ? `This will discharge ${admission.patient?.name || admission.patientId}, free Bed ${admission.bedOrRoom}, issue the final bill of ${inr(netPayable)}, and record an excess advance refund of ${inr(refundNum)} via ${refundMethod}.`
            : `This will discharge ${admission.patient?.name || admission.patientId}, free Bed ${admission.bedOrRoom}, finalize the stay duration, and generate the official final bill with ${inr(finalPayNum)} payment collected.`
        }
        confirmText="Confirm & Finalize Discharge"
        variant="warning"
        isLoading={discharge.isPending}
      />
    </div>
  );
}
