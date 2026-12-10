'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Banknote,
  BedDouble,
  CheckCircle2,
  CreditCard,
  FileText,
  IndianRupee,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Share2,
  Stethoscope,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import styles from './ipd.module.css';
import {
  PaymentDrawer,
  AddChargeDrawer,
  DischargeModal,
  EditBedChargeModal,
  EditChargeModal,
  ConfirmDeleteChargeModal,
} from './BillingDrawers';
import { fmtDate, fmtDateTime, inr, ledgerOf } from './format';
import { useIpdMutations, useSettings } from '@/lib/hooks/useQueries';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import { useAuth } from '@/lib/hooks/useAuth';
import type { IpdAdmission, IpdLedgerLine, PrescribedMedicine } from '@/lib/providers/types';

interface Props {
  admission: IpdAdmission;
  canEdit: boolean;
}

export default function BillingTab({ admission, canEdit }: Props) {
  const { user } = useAuth();
  const { data: settings } = useSettings();
  const { updatePrintOptions } = useIpdMutations();
  const ledger = ledgerOf(admission, settings);
  const discharged = admission.status === 'DISCHARGED';
  const editable = canEdit && !discharged;
  const hideBedChargesOnPrint = Boolean(admission.hideBedChargesOnPrint);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentInitialMethod, setPaymentInitialMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [paymentInitialType, setPaymentInitialType] = useState<'PAYMENT' | 'REFUND' | undefined>(undefined);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [dischargeOpen, setDischargeOpen] = useState(false);
  const [editBedOpen, setEditBedOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<IpdLedgerLine | null>(null);
  const [deletingLine, setDeletingLine] = useState<IpdLedgerLine | null>(null);

  const handleToggleHideBed = async (checked: boolean) => {
    try {
      await updatePrintOptions.mutateAsync({ id: admission.id, hideBedChargesOnPrint: checked });
      toast(
        checked
          ? 'Bed charges hidden on print & preview (visible only to doctor)'
          : 'Bed charges will be shown on print & preview',
        'info',
      );
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to update print visibility'), 'error');
    }
  };

  // Compute procedures count across all rounds
  const procedureItems = useMemo(() => {
    return (admission.dayWiseLogs || []).flatMap((log) =>
      (log.rounds || []).flatMap((r) => r.procedures || [])
    );
  }, [admission.dayWiseLogs]);

  // Parsed discharge medications
  const parsedDischargeMeds = useMemo<PrescribedMedicine[]>(() => {
    if (!admission.dischargeMedications) return [];
    try {
      const p = JSON.parse(admission.dischargeMedications);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }, [admission.dischargeMedications]);

  // Payment Status
  const paymentStatus = useMemo<'PAID' | 'PARTIAL' | 'UNPAID'>(() => {
    if (ledger.balanceDue === 0 && ledger.netPaid > 0) return 'PAID';
    if (ledger.netPaid > 0 && ledger.balanceDue > 0) return 'PARTIAL';
    return 'UNPAID';
  }, [ledger.balanceDue, ledger.netPaid]);

  const patientName = admission.patient?.name || admission.patientId;
  const roomDailyRate = Math.round(ledger.roomCharges / Math.max(1, ledger.billableDays));

  // WhatsApp Bill Share (Identical to OPD handleWhatsAppShare)
  const handleWhatsAppShare = () => {
    const clinicName = user?.clinicName || 'Clinic Hospital';
    const doctorName = user?.doctorName || admission.attendingDoctor || 'Attending Physician';
    
    // Procedure summary lines
    const procLines = procedureItems.slice(0, 8).map(
      (p) => `• ${p.name} (Qty: ${p.quantity || 1}): ₹${p.totalPrice || (p.quantity || 1) * (p.unitPrice || 0)}`
    );
    const procText = procLines.length > 0 ? procLines.join('\n') + '\n' : '';
    const extraProcs = procedureItems.length > 8 ? `• ... +${procedureItems.length - 8} more procedures\n` : '';

    const disc = ledger.discount || 0;
    const discountText = disc > 0 ? `• Discount Given: -₹${disc}\n` : '';
    const refundText = ledger.refunded > 0 ? `*Advance Refunded:* -₹${ledger.refunded}\n` : '';
    const refundDueText = ledger.refundDue > 0 ? `*Excess Deposit to Return:* ₹${ledger.refundDue}\n` : '';

    const bedLineText = hideBedChargesOnPrint
      ? ''
      : `• Room / Bed Care (${ledger.billableDays}d @ ₹${roomDailyRate}/day): ₹${ledger.roomCharges}\n`;
    const effectiveGross = hideBedChargesOnPrint ? Math.max(0, ledger.grossCharges - ledger.roomCharges) : ledger.grossCharges;
    const effectiveNet = Math.max(0, effectiveGross - disc);
    const effectiveBalance = Math.max(0, effectiveNet - ledger.netPaid);

    const message = `*INVOICE / BILL - ${clinicName}*\nDr. ${doctorName}\n----------------------------------\n*Admission No:* #${admission.admissionNumber}\n*Date:* ${new Date().toLocaleDateString('en-IN')}\n*Patient:* ${patientName}\n*Bed / Ward:* ${admission.bedOrRoom} (${ledger.billableDays} days stay)\n\n*Charges:*\n${bedLineText}${procText}${extraProcs}----------------------------------\n• Subtotal: ₹${effectiveGross}\n${discountText}*Final Payable Amount:* ₹${effectiveNet}\n*Total Received (Advance + Payments):* ₹${ledger.paid}\n${refundText}*Net Paid Against Bill:* ₹${ledger.netPaid}\n${refundDueText}*Balance Due:* ₹${effectiveBalance}\n*Status:* ${paymentStatus === 'PAID' ? 'Fully Settled' : paymentStatus === 'PARTIAL' ? 'Partially Paid' : 'Pending Payment'}\n----------------------------------\nThank you for choosing ${clinicName}!`;

    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ── DISCHARGE SUMMARY & CASE SHEET DETAILS (DISPLAYED WHEN DISCHARGED) ── */}
      {discharged && (
        <div className="card" style={{ padding: 18, background: 'var(--surface-solid)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'rgba(16, 185, 129, 0.12)',
                  color: 'var(--green)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                  Patient Discharged on {fmtDateTime(admission.dischargeDate)}
                </div>
                <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                  Length of Stay: <strong>{ledger.billableDays} days</strong> · Total Charges: <strong>{inr(ledger.grossCharges)}</strong> ·{' '}
                  {ledger.balanceDue > 0 ? (
                    <span style={{ color: '#ef4444', fontWeight: 700 }}>{inr(ledger.balanceDue)} Balance Remaining</span>
                  ) : (
                    <span style={{ color: '#10b981', fontWeight: 700 }}>Fully Settled</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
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

          {/* Hospital Course & Condition */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
              Hospital Course &amp; Condition at Discharge
            </div>
            <div style={{ background: 'var(--surface-1)', borderRadius: 8, padding: '10px 14px', fontSize: '0.88rem', lineHeight: 1.5 }}>
              {admission.dischargeSummary || 'Patient recovered satisfactorily and discharged in stable condition.'}
            </div>
          </div>

          {/* Post-Discharge Instructions */}
          {admission.dischargeNotes && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
                Post-Discharge Instructions &amp; Follow-Up Advice
              </div>
              <div style={{ background: 'var(--surface-1)', borderRadius: 8, padding: '10px 14px', fontSize: '0.88rem', lineHeight: 1.5 }}>
                {admission.dischargeNotes}
              </div>
            </div>
          )}

          {/* Home Prescriptions */}
          {parsedDischargeMeds.length > 0 && (
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                Discharge Home Medications Prescribed ({parsedDischargeMeds.length})
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8 }}>
                {parsedDischargeMeds.map((med, idx) => (
                  <div key={idx} style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)' }}>{med.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {med.dose} · {med.duration} {med.instructions ? `· ${med.instructions}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── BILLING & SETTLEMENT HEADER CARD ── */}
      <div
        className="card"
        style={{
          padding: '16px 20px',
          background: 'var(--surface-solid)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 260 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 12,
              background: 'rgba(13, 148, 136, 0.12)',
              color: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Receipt size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {discharged ? 'Final Inpatient Settlement' : 'Billing & Discharge Settlement'}
              </h3>
              <span className="badge badge-purple" style={{ fontSize: '0.74rem' }}>
                #{admission.admissionNumber}
              </span>
              <span
                className={`badge ${
                  paymentStatus === 'PAID'
                    ? 'badge-green'
                    : paymentStatus === 'PARTIAL'
                    ? 'badge-amber'
                    : 'badge-red'
                }`}
                style={{ fontSize: '0.74rem' }}
              >
                {paymentStatus === 'PAID'
                  ? 'PAID'
                  : paymentStatus === 'PARTIAL'
                  ? 'PARTIAL DUE'
                  : 'UNPAID'}
              </span>
              {discharged ? (
                <span className="badge badge-blue" style={{ fontSize: '0.74rem' }}>
                  Discharged
                </span>
              ) : (
                <span className="badge badge-teal" style={{ fontSize: '0.74rem' }}>
                  Running Interim
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 3 }}>
              Patient: <strong style={{ color: 'var(--text-primary)' }}>{patientName}</strong> · Bed:{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{admission.bedOrRoom}</strong> · Stay:{' '}
              <strong>{ledger.billableDays} days</strong>
            </div>
          </div>
        </div>

        {/* Action Buttons: Unified Billing & Discharge toolbar */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {editable && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setPaymentInitialType('PAYMENT');
                  setPaymentInitialMethod('CASH');
                  setPaymentOpen(true);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
              >
                <Wallet size={15} /> Record Payment
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setPaymentInitialType('PAYMENT');
                  setPaymentInitialMethod('UPI');
                  setPaymentOpen(true);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
              >
                <QrCode size={15} /> UPI QR Code
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setChargeOpen(true)}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
              >
                <Plus size={15} /> Add Care Charge
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setDischargeOpen(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 700,
                  background: 'var(--accent)',
                  borderColor: 'var(--accent)',
                }}
              >
                <CheckCircle2 size={15} /> Discharge Patient
              </button>
            </>
          )}

          {canEdit && discharged && ledger.balanceDue > 0 && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setPaymentInitialType('PAYMENT');
                  setPaymentInitialMethod('CASH');
                  setPaymentOpen(true);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
              >
                <Wallet size={15} /> Collect Due ({inr(ledger.balanceDue)})
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setPaymentInitialType('PAYMENT');
                  setPaymentInitialMethod('UPI');
                  setPaymentOpen(true);
                }}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
              >
                <QrCode size={15} /> UPI QR Code
              </button>
            </>
          )}

          {canEdit && ledger.refundDue > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setPaymentInitialType('REFUND');
                setPaymentInitialMethod('CASH');
                setPaymentOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 700,
                borderColor: 'var(--amber)',
                color: 'var(--amber)',
              }}
            >
              <Wallet size={15} /> Refund Advance ({inr(ledger.refundDue)})
            </button>
          )}

          <Link
            href={`/ipd/${admission.id}/print?view=bill`}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={15} /> Print Bill
          </Link>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleWhatsAppShare}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: '#25D366',
              color: '#ffffff',
              border: 'none',
              fontWeight: 600,
            }}
          >
            <Share2 size={15} /> WhatsApp Bill
          </button>
        </div>
      </div>

      {/* ── OPD-ALIGNED FINANCIAL BREAKDOWN SUMMARY CARD ── */}
      <div
        className="card"
        style={{
          background: 'var(--surface-1)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: 18,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.88rem', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span>Room / Bed Charges ({ledger.billableDays}d @ {inr(roomDailyRate)}/day):</span>
            {hideBedChargesOnPrint && (
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  color: 'var(--amber)',
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  padding: '1px 6px',
                  borderRadius: 5,
                }}
              >
                Doctor Only · Hidden on Print
              </span>
            )}
          </span>
          <span style={{ fontWeight: 600 }}>{inr(ledger.roomCharges)}</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.88rem' }}>
          <span style={{ color: 'var(--text-secondary)' }}>
            Treatments &amp; Clinical Procedures ({procedureItems.length} items logged):
          </span>
          <span style={{ fontWeight: 600 }}>{inr(ledger.serviceCharges + ledger.otherCharges)}</span>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginBottom: 8,
            fontSize: '0.9rem',
            fontWeight: 600,
            paddingTop: 8,
            borderTop: '1px dashed var(--border)',
          }}
        >
          <span style={{ color: 'var(--text-secondary)' }}>Subtotal (Before Discount):</span>
          <span>{inr(ledger.grossCharges)}</span>
        </div>

        {ledger.discount > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 8,
              fontSize: '0.88rem',
              color: 'var(--purple)',
            }}
          >
            <span>Discount / Concession:</span>
            <span style={{ fontWeight: 600 }}>− {inr(ledger.discount)}</span>
          </div>
        )}

        {/* Final Payable Amount */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 10,
            borderTop: '2px solid var(--border)',
            marginBottom: 10,
          }}
        >
          <div>
            <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
              Final Payable Amount:
            </span>
            {ledger.discount > 0 && (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                (Subtotal {inr(ledger.grossCharges)} − {inr(ledger.discount)} discount)
              </div>
            )}
          </div>
          <span style={{ fontWeight: 800, fontSize: '1.3rem', color: 'var(--accent)' }}>
            {inr(ledger.netCharges)}
          </span>
        </div>

        {/* Paid / Advance / Refund vs Balance Remaining */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 12,
            paddingTop: 10,
            borderTop: '1px dashed var(--border)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                {ledger.refunded > 0 ? 'Net Retained (Paid − Refund):' : 'Amount Paid & Advance:'}
              </span>
              <span style={{ fontWeight: 700, color: '#10b981', fontSize: '1.05rem' }}>
                {inr(ledger.netPaid)}
              </span>
            </div>
            {ledger.refunded > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: '#ef4444' }}>
                <span>Received {inr(ledger.paid)} · Advance Refunded:</span>
                <span style={{ fontWeight: 600 }}>− {inr(ledger.refunded)}</span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.86rem' }}>
              {ledger.refundDue > 0 ? 'Excess Deposit to Return:' : 'Balance Remaining:'}
            </span>
            <span
              style={{
                fontWeight: 800,
                fontSize: '1.15rem',
                color: ledger.refundDue > 0 ? '#f59e0b' : ledger.balanceDue > 0 ? '#ef4444' : '#10b981',
              }}
            >
              {ledger.refundDue > 0
                ? `${inr(ledger.refundDue)} (Refund Due)`
                : `${inr(ledger.balanceDue)}${ledger.balanceDue > 0 ? ' (Pending Due)' : ' (Settled)'}`}
            </span>
          </div>
        </div>
      </div>

      {/* ── ITEMIZED BILL STATEMENT TABLE CARD ── */}
      <div className="card">
        <div className="flex-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <div
              style={{
                fontWeight: 700,
                fontSize: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: 'var(--text-primary)',
              }}
            >
              <Receipt size={17} style={{ color: 'var(--accent)' }} />
              <span>Itemized Charges Statement</span>
            </div>
            <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
              Detailed breakdown of room stay, bedside visits, nursing, and clinical procedures.
            </div>
          </div>

          {canEdit && (
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.76rem',
                color: hideBedChargesOnPrint ? 'var(--amber)' : 'var(--text-secondary)',
                cursor: updatePrintOptions.isPending ? 'wait' : 'pointer',
                userSelect: 'none',
                background: hideBedChargesOnPrint ? 'rgba(245, 158, 11, 0.12)' : 'var(--surface-1)',
                padding: '5px 10px',
                borderRadius: 6,
                border: `1px solid ${hideBedChargesOnPrint ? 'var(--amber)' : 'var(--border)'}`,
                transition: 'all 0.15s ease',
              }}
              title="If checked, Bed / Room charges remain visible to the doctor here but are hidden from the printed bill, preview & WhatsApp"
            >
              <input
                type="checkbox"
                checked={hideBedChargesOnPrint}
                disabled={updatePrintOptions.isPending}
                onChange={(e) => handleToggleHideBed(e.target.checked)}
                style={{ cursor: 'pointer', accentColor: 'var(--accent)' }}
              />
              <span>Hide Bed Charges on Print &amp; Preview</span>
            </label>
          )}
        </div>

        {/* Ledger Table */}
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 130 }}>Date</th>
                <th>Item / Service Description</th>
                <th style={{ width: 130 }}>Category</th>
                <th className={styles.ledgerNum} style={{ width: 130 }}>Charges (₹)</th>
                <th className={styles.ledgerNum} style={{ width: 130 }}>Payments (₹)</th>
                <th style={{ width: 80, textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {ledger.lines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-secondary" style={{ textAlign: 'center', padding: 24 }}>
                    No charges or payments recorded yet.
                  </td>
                </tr>
              ) : (
                ledger.lines.map((line) => {
                  const isPayment = line.kind === 'PAYMENT' || line.category === 'ADVANCE';
                  const isRefund = line.kind === 'REFUND';
                  const isRoom = line.kind === 'ROOM';
                  const isCharge = line.kind === 'CHARGE';

                  return (
                    <tr key={line.id}>
                      <td style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                        {line.date ? (isPayment || isRefund ? fmtDateTime(line.date) : fmtDate(line.date)) : '—'}
                      </td>
                      <td style={{ fontWeight: isRoom ? 600 : 400, color: 'var(--text-primary)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span>{line.description}</span>
                          {isRoom && hideBedChargesOnPrint && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                color: 'var(--amber)',
                                background: 'rgba(245, 158, 11, 0.12)',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                padding: '1px 6px',
                                borderRadius: 5,
                              }}
                            >
                              Doctor Only · Hidden on Print
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            isPayment
                              ? 'badge-green'
                              : isRefund
                              ? 'badge-red'
                              : isRoom
                              ? 'badge-teal'
                              : 'badge-blue'
                          }`}
                          style={{ fontSize: '0.74rem' }}
                        >
                          {line.category || line.kind}
                        </span>
                      </td>
                      <td className={styles.ledgerNum} style={{ fontWeight: line.debit ? 600 : 400 }}>
                        {line.debit ? inr(line.debit) : '—'}
                      </td>
                      <td
                        className={styles.ledgerNum}
                        style={{
                          color: line.credit ? 'var(--green)' : undefined,
                          fontWeight: line.credit ? 700 : 400,
                        }}
                      >
                        {line.credit ? inr(line.credit) : '—'}
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {isRoom && canEdit ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            title="Edit bed charges for this specific bill"
                            onClick={() => setEditBedOpen(true)}
                            style={{ padding: '3px 6px', color: 'var(--text-secondary)' }}
                          >
                            <Pencil size={13} />
                          </button>
                        ) : isCharge && canEdit ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              title="Edit service / charge"
                              onClick={() => setEditingLine(line)}
                              style={{ padding: '3px 6px', color: 'var(--text-secondary)' }}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              title="Remove charge from bill"
                              onClick={() => setDeletingLine(line)}
                              style={{ padding: '3px 6px', color: 'var(--red)' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {ledger.lines.length > 0 && (
              <tfoot>
                <tr style={{ background: 'var(--surface-1)', fontWeight: 600 }}>
                  <td colSpan={3} style={{ textAlign: 'right', padding: '10px 14px' }}>
                    Gross Charges:
                  </td>
                  <td className={styles.ledgerNum} style={{ fontWeight: 700, padding: '10px 14px' }}>
                    {inr(ledger.grossCharges)}
                  </td>
                  <td className={styles.ledgerNum} style={{ fontWeight: 700, color: 'var(--green)', padding: '10px 14px' }}>
                    {inr(ledger.netPaid)}
                  </td>
                  <td />
                </tr>

                {ledger.discount > 0 && (
                  <tr style={{ color: 'var(--purple)', fontSize: '0.86rem' }}>
                    <td colSpan={3} style={{ textAlign: 'right', padding: '6px 14px' }}>
                      Discount Applied:
                    </td>
                    <td className={styles.ledgerNum} style={{ padding: '6px 14px' }}>
                      − {inr(ledger.discount)}
                    </td>
                    <td />
                    <td />
                  </tr>
                )}

                <tr style={{ background: 'var(--surface-2)', borderTop: '2px solid var(--border)' }}>
                  <td colSpan={3} style={{ textAlign: 'right', fontWeight: 800, fontSize: '0.96rem', padding: '12px 14px' }}>
                    Balance Due:
                  </td>
                  <td
                    colSpan={2}
                    className={styles.ledgerNum}
                    style={{
                      fontWeight: 800,
                      fontSize: '1.2rem',
                      color: ledger.balanceDue > 0 ? '#ef4444' : '#10b981',
                      padding: '12px 14px',
                    }}
                  >
                    {inr(ledger.balanceDue)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ── PAYMENT RECEIPTS & TRANSACTION HISTORY CARD (OPD-ALIGNED) ── */}
      {(Number(admission.advancePaid || 0) > 0 || (admission.payments && admission.payments.length > 0)) && (() => {
        const paymentsList = admission.payments || [];
        const hasAdvanceRow = paymentsList.some((p) => !p.voidedAt && p.type === 'ADVANCE');
        const showSyntheticAdvance = Number(admission.advancePaid || 0) > 0 && !hasAdvanceRow;
        const totalRows = paymentsList.length + (showSyntheticAdvance ? 1 : 0);

        return (
          <div className="card">
            <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Wallet size={16} style={{ color: 'var(--accent)' }} />
              <span>Payment Receipts &amp; Refund History</span>
              <span className="badge badge-teal">{totalRows}</span>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 160 }}>Date &amp; Time</th>
                    <th>Receipt / Reference</th>
                    <th style={{ width: 170 }}>Type &amp; Method</th>
                    <th className={styles.ledgerNum} style={{ width: 140 }}>Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {showSyntheticAdvance && (
                    <tr>
                      <td style={{ fontSize: '0.82rem' }}>{fmtDateTime(admission.admissionDate)}</td>
                      <td style={{ fontWeight: 600 }}>Initial Admission Advance Deposit</td>
                      <td>
                        <span className="badge badge-green" style={{ fontSize: '0.74rem' }}>
                          ADVANCE
                        </span>
                      </td>
                      <td className={styles.ledgerNum} style={{ fontWeight: 700, color: 'var(--green)' }}>
                        +{inr(admission.advancePaid)}
                      </td>
                    </tr>
                  )}
                  {paymentsList.map((p, idx) => {
                    const isRefund = p.type === 'REFUND';
                    const isAdvance = p.type === 'ADVANCE';
                    return (
                      <tr key={p.id || idx} style={p.voidedAt ? { opacity: 0.5, textDecoration: 'line-through' } : undefined}>
                        <td style={{ fontSize: '0.82rem' }}>{fmtDateTime(p.receivedAt)}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {p.note || (isAdvance ? 'Advance deposit at admission' : isRefund ? 'Excess advance refund' : p.receiptNumber || `Payment #${idx + 1}`)}
                          </div>
                          <div className="text-xs text-muted">
                            {p.receiptNumber ? `Receipt #${p.receiptNumber}` : ''}
                            {p.reference ? `${p.receiptNumber ? ' · ' : ''}Ref: ${p.reference}` : ''}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              isRefund ? 'badge-red' : p.method === 'UPI' ? 'badge-purple' : 'badge-green'
                            }`}
                            style={{ fontSize: '0.74rem' }}
                          >
                            {isRefund ? `REFUND · ${p.method}` : isAdvance ? `ADVANCE · ${p.method}` : p.method}
                          </span>
                        </td>
                        <td
                          className={styles.ledgerNum}
                          style={{ fontWeight: 700, color: isRefund ? '#ef4444' : 'var(--green)' }}
                        >
                          {isRefund ? `− ${inr(p.amount)}` : `+ ${inr(p.amount)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ── MODALS (CENTERED OPD-ALIGNED) ── */}
      <PaymentDrawer
        open={paymentOpen}
        onClose={() => {
          setPaymentOpen(false);
          setPaymentInitialType(undefined);
        }}
        admission={admission}
        initialMethod={paymentInitialMethod}
        initialType={paymentInitialType}
      />

      <AddChargeDrawer
        open={chargeOpen}
        onClose={() => setChargeOpen(false)}
        admission={admission}
      />

      <DischargeModal
        open={dischargeOpen}
        onClose={() => setDischargeOpen(false)}
        admission={admission}
      />

      <EditBedChargeModal
        open={editBedOpen}
        onClose={() => setEditBedOpen(false)}
        admission={admission}
      />

      <EditChargeModal
        open={!!editingLine}
        line={editingLine}
        onClose={() => setEditingLine(null)}
        admission={admission}
      />

      <ConfirmDeleteChargeModal
        open={!!deletingLine}
        line={deletingLine}
        onClose={() => setDeletingLine(null)}
        admission={admission}
      />
    </div>
  );
}
