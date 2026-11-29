'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, UserX } from 'lucide-react';
import { getProvider } from '@/lib/providers';
import { getQueryClient } from '@/lib/queryClient';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import ConfirmModal from '@/components/ConfirmModal';

/**
 * Data-subject rights for a patient (Super Admin only):
 *  - Export: download everything held about the patient as JSON (access / portability)
 *  - Erase: permanently remove identifying data, keeping de-identified clinical/financial records
 */
export default function PatientPrivacyActions({ patientId, patientName }: { patientId: string; patientName: string }) {
  const router = useRouter();
  const { isSuperAdmin } = usePermissions();
  const [exporting, setExporting] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [erasing, setErasing] = useState(false);

  if (!isSuperAdmin) return null;

  const exportData = async () => {
    setExporting(true);
    try {
      const data = await getProvider().exportPatientData(patientId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `patient-${patientId}-export.json`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Patient data exported.', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Export failed.'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const erase = async () => {
    setErasing(true);
    try {
      await getProvider().erasePatient(patientId);
      getQueryClient().removeQueries();
      toast('Patient identifying data erased.', 'success');
      setEraseOpen(false);
      router.push('/patients');
    } catch (err) {
      toast(getErrorMessage(err, 'Erase failed.'), 'error');
    } finally {
      setErasing(false);
    }
  };

  return (
    <>
      <button className="btn btn-secondary btn-sm" onClick={exportData} disabled={exporting} title="Export all patient data (JSON)">
        <Download size={14} />
      </button>
      <button className="btn btn-ghost btn-sm" onClick={() => { setConfirmText(''); setEraseOpen(true); }} title="Erase patient identifying data">
        <UserX size={14} />
      </button>
      <ConfirmModal
        isOpen={eraseOpen}
        onClose={() => setEraseOpen(false)}
        onConfirm={() => { if (confirmText === 'ERASE') void erase(); }}
        title="Permanently erase patient data"
        description={`This removes ${patientName}'s name, phone number, address, date of birth, ABHA number and other identifying details for good. De-identified visit and billing records are kept. This cannot be undone. Type ERASE to confirm.`}
        confirmText="Erase permanently"
        variant="danger"
        isLoading={erasing}
      >
        <input
          className="form-input"
          placeholder="ERASE"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value.trim().toUpperCase())}
          style={{ marginTop: 10 }}
        />
      </ConfirmModal>
    </>
  );
}
