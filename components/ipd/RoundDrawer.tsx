'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  ChevronDown,
  Clock,
  Copy,
  Droplets,
  FileText,
  Pill,
  Plus,
  Receipt,
  Search,
  Stethoscope,
  Syringe,
  Trash2,
  User,
} from 'lucide-react';
import Drawer from './Drawer';
import styles from './ipd.module.css';
import DoseSelector, { DurationSelect } from '@/components/DoseSelector';
import InstructionPicker from '@/components/InstructionPicker';
import { parseDoseToWords } from '@/lib/medicationInstructions';
import { dayLogForDate, inr, localDateKey, stayDayOf } from './format';
import { getDayRounds } from '@/lib/utils/ipd';
import { getAvailableClinicServices } from '@/lib/utils/services';
import {
  useIpdMutations,
  useMedicines,
  useMedicineMutations,
  useSettings,
  useTemplates,
} from '@/lib/hooks/useQueries';
import { useAuth } from '@/lib/hooks/useAuth';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import type {
  AddIpdDayLogInput,
  IpdAdmission,
  IpdDoctorRound,
  IpdInjectionFluidItem,
  IpdMedicationItem,
  IpdProcedureItem,
  IpdVitals,
  PrescribedMedicine,
} from '@/lib/providers/types';

interface Props {
  open: boolean;
  onClose: () => void;
  admission: IpdAdmission;
  /** Date (YYYY-MM-DD) preselected for the visit. */
  dateKey: string;
  /** Visit being edited; omitted when adding. */
  round?: IpdDoctorRound | null;
  onSaved?: (dateKey: string) => void;
}

const VITALS_FIELDS: Array<{ key: keyof IpdVitals; label: string; placeholder: string; unit: string }> = [
  { key: 'bp', label: 'Blood Pressure', placeholder: '120/80', unit: 'mmHg' },
  { key: 'pulse', label: 'Pulse Rate', placeholder: '72', unit: 'bpm' },
  { key: 'temp', label: 'Temperature', placeholder: '98.6', unit: '°F' },
  { key: 'spo2', label: 'SpO₂ Oxygen', placeholder: '99', unit: '%' },
  { key: 'respRate', label: 'Respiratory Rate', placeholder: '18', unit: '/min' },
  { key: 'sugar', label: 'Blood Sugar (GRBS)', placeholder: '110', unit: 'mg/dL' },
];

const ROUND_SESSION_TYPES = [
  'Morning Round',
  'Afternoon Visit',
  'Evening Round',
  'Night Call',
  'Emergency Visit',
  'Specialist Consult',
  'Routine Check',
  'Nursing Note',
];

const COMMON_INJECTIONS_AND_FLUIDS: Array<{
  kind: 'INJECTION' | 'IV_FLUID';
  name: string;
  doseOrVolume: string;
  route: 'IV' | 'IM' | 'SC' | 'IV_INFUSION';
  frequencyOrRate: string;
}> = [
  { kind: 'IV_FLUID', name: 'NS 0.9% (Normal Saline)', doseOrVolume: '500ml', route: 'IV_INFUSION', frequencyOrRate: '100 ml/hr' },
  { kind: 'IV_FLUID', name: 'RL (Ringer Lactate)', doseOrVolume: '500ml', route: 'IV_INFUSION', frequencyOrRate: '100 ml/hr' },
  { kind: 'IV_FLUID', name: 'DNS (Dextrose Normal Saline)', doseOrVolume: '500ml', route: 'IV_INFUSION', frequencyOrRate: '100 ml/hr' },
  { kind: 'IV_FLUID', name: 'D5 (5% Dextrose)', doseOrVolume: '500ml', route: 'IV_INFUSION', frequencyOrRate: '100 ml/hr' },
  { kind: 'INJECTION', name: 'Inj. Pantop (Pantoprazole)', doseOrVolume: '40mg', route: 'IV', frequencyOrRate: 'OD / BD' },
  { kind: 'INJECTION', name: 'Inj. Ondem (Ondansetron)', doseOrVolume: '4mg', route: 'IV', frequencyOrRate: 'SOS / TDS' },
  { kind: 'INJECTION', name: 'Inj. Paracetamol IV', doseOrVolume: '1g / 100ml', route: 'IV_INFUSION', frequencyOrRate: 'Over 15 min' },
  { kind: 'INJECTION', name: 'Inj. Ceftriaxone', doseOrVolume: '1g', route: 'IV', frequencyOrRate: 'BD' },
  { kind: 'INJECTION', name: 'Inj. Amikacin', doseOrVolume: '500mg', route: 'IV', frequencyOrRate: 'BD' },
];

const COMMON_CARE_SERVICES = [
  { name: 'Saline / IV Fluid (500ml)', defaultPrice: 350 },
  { name: 'IV Cannulation & Infusion Set', defaultPrice: 250 },
  { name: 'IV Injection Administration', defaultPrice: 150 },
  { name: 'IM Injection Administration', defaultPrice: 100 },
  { name: 'Wound Dressing & Bandaging', defaultPrice: 200 },
  { name: 'Nebulization Session', defaultPrice: 150 },
  { name: 'ECG (12-Lead)', defaultPrice: 300 },
  { name: 'Blood Sugar Monitoring (GRBS)', defaultPrice: 80 },
  { name: 'Daily Nursing & Vitals Care', defaultPrice: 300 },
];

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function defaultRoundType() {
  return 'Doctor Visit';
}

export default function RoundDrawer({ open, onClose, admission, dateKey, round, onSaved }: Props) {
  const { user } = useAuth();
  const { addDayLog, updateDayLog, deleteDayLog } = useIpdMutations();
  const { data: settings } = useSettings();
  const { data: inventory = [] } = useMedicines();
  const { create: createMedMut } = useMedicineMutations();
  const { data: templates = [] } = useTemplates();

  const admissionDay = localDateKey(admission.admissionDate);
  const todayKey = localDateKey();

  const initial = useMemo(() => {
    if (round) {
      return {
        date: dateKey < admissionDay ? admissionDay : dateKey,
        time: /^\d{2}:\d{2}$/.test(round.time || '') ? round.time : nowTime(),
        type: round.roundType || 'Doctor Visit',
        author: round.doctorName || admission.attendingDoctor || user?.doctorName || '',
        vitals: round.vitals || {},
        notes: round.doctorNotes || '',
        nursing: round.nursingNotes || '',
        diet: round.dietNotes || '',
        meds: (round.medications || []).map<PrescribedMedicine>((m) => ({
          medicineId: (m as any).medicineId,
          name: m.name,
          dose: m.dose || '1-0-1',
          duration: m.timing || '5 days',
          instructions: m.instructions || '',
          customInstruction: m.instructions || '',
        })),
        injections: (round.injectionsAndFluids || []).map<IpdInjectionFluidItem>((item) => ({
          id: item.id || `inj_${Math.random().toString(36).slice(2, 8)}`,
          kind: item.kind === 'IV_FLUID' ? 'IV_FLUID' : 'INJECTION',
          name: item.name || '',
          doseOrVolume: item.doseOrVolume || '',
          route: item.route || (item.kind === 'IV_FLUID' ? 'IV_INFUSION' : 'IV'),
          frequencyOrRate: item.frequencyOrRate || '',
          administeredAt: item.administeredAt || nowTime(),
          administeredBy: item.administeredBy || round.doctorName || admission.attendingDoctor || user?.doctorName || '',
          notes: item.notes || '',
        })),
        procedures: (round.procedures || []).map<IpdProcedureItem>((p) => ({
          name: p.name,
          quantity: Math.max(1, Number(p.quantity) || 1),
          unitPrice: Math.max(0, Number(p.unitPrice) || 0),
          totalPrice: (Math.max(1, Number(p.quantity) || 1)) * (Math.max(0, Number(p.unitPrice) || 0)),
        })),
      };
    }
    return {
      date: dateKey < admissionDay ? admissionDay : dateKey,
      time: dateKey === todayKey ? nowTime() : '09:30',
      type: defaultRoundType(),
      author: admission.attendingDoctor || user?.doctorName || '',
      vitals: {} as IpdVitals,
      notes: '',
      nursing: '',
      diet: '',
      meds: [] as PrescribedMedicine[],
      injections: [] as IpdInjectionFluidItem[],
      procedures: [] as IpdProcedureItem[],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, round, dateKey, admission.id]);

  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [type, setType] = useState(initial.type);
  const [author, setAuthor] = useState(initial.author);
  const [vitals, setVitals] = useState<IpdVitals>(initial.vitals);
  const [notes, setNotes] = useState(initial.notes);
  const [nursing, setNursing] = useState(initial.nursing);
  const [diet, setDiet] = useState(initial.diet);
  const [meds, setMeds] = useState<PrescribedMedicine[]>(initial.meds);
  const [injections, setInjections] = useState<IpdInjectionFluidItem[]>(initial.injections);
  const [procedures, setProcedures] = useState<IpdProcedureItem[]>(initial.procedures);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [error, setError] = useState('');

  // Re-sync form state whenever initial changes
  useEffect(() => {
    setDate(initial.date);
    setTime(initial.time);
    setType(initial.type);
    setAuthor(initial.author);
    setVitals(initial.vitals);
    setNotes(initial.notes);
    setNursing(initial.nursing);
    setDiet(initial.diet);
    setMeds(initial.meds);
    setInjections(initial.injections);
    setProcedures(initial.procedures);
    setError('');
  }, [initial]);

  // Search states for OPD-aligned Medicine picker
  const [medQuery, setMedQuery] = useState('');

  const stayDayNo = stayDayOf(date, admission.admissionDate);
  const procedureTotal = procedures.reduce((sum, p) => sum + (Number(p.totalPrice) || (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)), 0);

  // Filtered inventory medicines
  const filteredMeds = useMemo(() => {
    if (!medQuery.trim()) return [];
    const q = medQuery.toLowerCase().trim();
    return inventory
      .filter((m) => m.name.toLowerCase().includes(q) && !meds.some((existing) => existing.name.toLowerCase() === m.name.toLowerCase()))
      .slice(0, 30);
  }, [medQuery, inventory, meds]);

  // Combined care services synchronized with doctor's configured rates in Settings
  const availableServices = useMemo(() => {
    return getAvailableClinicServices(settings);
  }, [settings]);

  // Procedure custom dropdown state
  const [procDropdownOpen, setProcDropdownOpen] = useState(false);
  const [procSearchQuery, setProcSearchQuery] = useState('');
  const [procPopoverCoords, setProcPopoverCoords] = useState<React.CSSProperties>({});
  const procDropdownRef = useRef<HTMLDivElement>(null);
  const procTriggerRef = useRef<HTMLButtonElement>(null);
  const procPopoverRef = useRef<HTMLDivElement>(null);

  const updateProcPosition = useCallback(() => {
    if (!procTriggerRef.current) return;
    const rect = procTriggerRef.current.getBoundingClientRect();
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;
    const vOffsetTop = vv?.offsetTop ?? 0;
    const spaceBelow = vOffsetTop + vh - rect.bottom - 12;
    const spaceAbove = rect.top - vOffsetTop - 12;
    const openUpward = spaceBelow < 240 && spaceAbove > spaceBelow;
    const width = Math.min(rect.width, vw - 24);
    const left = Math.max(12, Math.min(rect.left, vw - width - 12));

    if (openUpward) {
      setProcPopoverCoords({
        position: 'fixed',
        bottom: `${window.innerHeight - rect.top + 4}px`,
        left: `${left}px`,
        width: `${width}px`,
        maxHeight: `${Math.max(180, Math.min(320, spaceAbove))}px`,
        zIndex: 1000080,
      });
    } else {
      setProcPopoverCoords({
        position: 'fixed',
        top: `${rect.bottom + 4}px`,
        left: `${left}px`,
        width: `${width}px`,
        maxHeight: `${Math.max(180, Math.min(320, spaceBelow))}px`,
        zIndex: 1000080,
      });
    }
  }, []);

  // Filtered standard hospital services for custom themed dropdown
  const filteredServices = useMemo(() => {
    if (!procSearchQuery.trim()) return availableServices;
    const q = procSearchQuery.trim().toLowerCase();
    return availableServices.filter((s) => s.name.toLowerCase().includes(q));
  }, [availableServices, procSearchQuery]);

  // Close dropdown on outside click or Escape, keep aligned on scroll/resize
  useEffect(() => {
    if (!procDropdownOpen) return;
    updateProcPosition();

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        procDropdownRef.current?.contains(target) ||
        procPopoverRef.current?.contains(target)
      ) {
        return;
      }
      setProcDropdownOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setProcDropdownOpen(false);
      }
    };
    const handleReposition = () => updateProcPosition();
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
  }, [procDropdownOpen, updateProcPosition]);



  // Add medicine
  const handleAddMedicine = (m: { id?: number; name: string; defaultDose?: string; defaultDuration?: string }) => {
    setMeds((prev) => [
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
      toast(`Added "${name}" to master list and prescription.`, 'success');
    } catch {
      handleAddMedicine({ name, defaultDose: '1-0-1', defaultDuration: '5 days' });
    }
  };

  const patchMed = (i: number, p: Partial<PrescribedMedicine>) => {
    setMeds((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...p } : m)));
  };

  const removeMed = (i: number) => {
    setMeds((prev) => prev.filter((_, idx) => idx !== i));
  };

  // Add procedure
  const handleAddProcedure = (name: string, price: number, qty = 1) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const cleanPrice = Math.max(0, Number(price) || 0);
    const cleanQty = Math.max(1, Number(qty) || 1);
    setProcedures((prev) => [
      ...prev,
      {
        name: cleanName,
        quantity: cleanQty,
        unitPrice: cleanPrice,
        totalPrice: cleanQty * cleanPrice,
      },
    ]);
  };

  // Add empty custom procedure row
  const handleAddCustomEmptyRow = () => {
    setProcedures((prev) => [
      ...prev,
      {
        name: '',
        quantity: 1,
        unitPrice: 0,
        totalPrice: 0,
      },
    ]);
  };

  const patchProcedure = (i: number, field: 'name' | 'quantity' | 'unitPrice', val: string) => {
    setProcedures((prev) =>
      prev.map((p, idx) => {
        if (idx !== i) return p;
        const updated = { ...p };
        if (field === 'name') updated.name = val;
        if (field === 'quantity') {
          updated.quantity = Math.max(1, Number(val) || 1);
          updated.totalPrice = updated.quantity * (Number(updated.unitPrice) || 0);
        }
        if (field === 'unitPrice') {
          updated.unitPrice = Math.max(0, Number(val) || 0);
          updated.totalPrice = (Number(updated.quantity) || 1) * updated.unitPrice;
        }
        return updated;
      })
    );
  };

  const removeProcedure = (i: number) => {
    setProcedures((prev) => prev.filter((_, idx) => idx !== i));
  };

  // Injections & IV Fluids helpers
  const previousInjectionsList = useMemo(() => {
    const allLogs = [...(admission.dayWiseLogs || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    for (const l of allLogs) {
      const roundsList = [...getDayRounds(l)].reverse();
      for (const r of roundsList) {
        if (r.id === round?.id) continue;
        if (r.injectionsAndFluids && r.injectionsAndFluids.length > 0) {
          return r.injectionsAndFluids;
        }
      }
      if (l.injectionsAndFluids && l.injectionsAndFluids.length > 0) {
        return l.injectionsAndFluids;
      }
    }
    return [];
  }, [admission.dayWiseLogs, round?.id]);

  const addInjectionFluid = (preset?: {
    kind: 'INJECTION' | 'IV_FLUID';
    name?: string;
    doseOrVolume?: string;
    route?: 'IV' | 'IM' | 'SC' | 'IV_INFUSION';
    frequencyOrRate?: string;
  }) => {
    const kind = preset?.kind || 'INJECTION';
    setInjections((prev) => [
      ...prev,
      {
        id: `inj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        name: preset?.name || '',
        doseOrVolume: preset?.doseOrVolume || (kind === 'IV_FLUID' ? '500ml' : ''),
        route: preset?.route || (kind === 'IV_FLUID' ? 'IV_INFUSION' : 'IV'),
        frequencyOrRate: preset?.frequencyOrRate || (kind === 'IV_FLUID' ? '100 ml/hr' : 'STAT'),
        administeredAt: time || nowTime(),
        administeredBy: author.trim() || undefined,
        notes: '',
      },
    ]);
  };

  const patchInjectionFluid = (idx: number, patch: Partial<IpdInjectionFluidItem>) => {
    setInjections((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (patch.kind && !patch.route) {
          next.route = patch.kind === 'IV_FLUID' ? 'IV_INFUSION' : 'IV';
        }
        return next;
      }),
    );
  };

  const removeInjectionFluid = (idx: number) => {
    setInjections((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCopyPreviousInjections = () => {
    if (previousInjectionsList.length === 0) return;
    setInjections((prev) => [
      ...prev,
      ...previousInjectionsList.map((item) => ({
        ...item,
        id: `inj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        administeredAt: time || nowTime(),
        administeredBy: author.trim() || item.administeredBy || undefined,
      })),
    ]);
    toast(`Copied ${previousInjectionsList.length} injection/fluid entry(s) from previous round`, 'info');
  };

  // Apply template
  const applyTemplate = (templateId: string) => {
    const t = templates.find((tpl) => String(tpl.id) === templateId);
    if (!t) return;
    if (t.medicines && t.medicines.length > 0) {
      setMeds((prev) => {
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
          toast(`All medicines from "${t.name}" are already added to this visit.`, 'info');
          return prev;
        }
        return [...prev, ...newMeds];
      });
    }
    if (t.notes && !notes) setNotes(t.notes);
    toast(`Applied template "${t.name}"`, 'success');
  };

  // Save visit handler
  const save = async () => {
    if (!date || date < admissionDay) {
      return setError(`Please choose a date on or after the admission date (${admissionDay}).`);
    }

    const cleanVitals = Object.fromEntries(
      Object.entries(vitals).filter(([, v]) => (v || '').toString().trim())
    ) as IpdVitals;

    const formattedMeds: IpdMedicationItem[] = meds
      .filter((m) => m.name.trim())
      .map((m) => ({
        name: m.name.trim(),
        dose: m.dose?.trim() || undefined,
        timing: m.duration?.trim() || undefined,
        instructions: (m.instructions || '').trim() || undefined,
      }));

    const formattedProcedures: IpdProcedureItem[] = procedures
      .filter((p) => p.name.trim())
      .map((p) => {
        const quantity = Math.max(1, Number(p.quantity) || 1);
        const unitPrice = Math.max(0, Number(p.unitPrice) || 0);
        return { name: p.name.trim(), quantity, unitPrice, totalPrice: quantity * unitPrice };
      });

    const formattedInjections: IpdInjectionFluidItem[] = injections
      .filter((item) => item.name.trim())
      .map((item) => ({
        id: item.id || `inj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: item.kind === 'IV_FLUID' ? 'IV_FLUID' : 'INJECTION',
        name: item.name.trim(),
        doseOrVolume: item.doseOrVolume?.trim() || undefined,
        route: item.route || (item.kind === 'IV_FLUID' ? 'IV_INFUSION' : 'IV'),
        frequencyOrRate: item.frequencyOrRate?.trim() || undefined,
        administeredAt: item.administeredAt?.trim() || undefined,
        administeredBy: item.administeredBy?.trim() || undefined,
        notes: item.notes?.trim() || undefined,
      }));

    const hasContent = Boolean(
      notes.trim() ||
        nursing.trim() ||
        diet.trim() ||
        formattedMeds.length ||
        formattedInjections.length ||
        formattedProcedures.length ||
        Object.keys(cleanVitals).length
    );

    if (!hasContent) {
      return setError('Please add clinical notes, vitals, medicines, injections/IV fluids, or procedures to record this visit.');
    }

    const roundId = round?.id && !round.id.startsWith('legacy-') ? round.id : `rnd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const roundEntry: IpdDoctorRound = {
      id: roundId,
      time: time.trim() || nowTime(),
      roundType: type,
      doctorName: author.trim() || undefined,
      doctorNotes: notes.trim() || undefined,
      nursingNotes: nursing.trim() || undefined,
      dietNotes: diet.trim() || undefined,
      vitals: Object.keys(cleanVitals).length ? cleanVitals : undefined,
      medications: formattedMeds,
      injectionsAndFluids: formattedInjections,
      medicinesAdministered: formattedMeds.map((m) => `${m.name}${m.dose ? ` (${m.dose})` : ''}`).join(', ') || undefined,
      procedures: formattedProcedures,
      charges: procedureTotal,
      createdAt: round?.createdAt || new Date().toISOString(),
    };

    const originalDate = dateKey < admissionDay ? admissionDay : dateKey;
    const isMovingDate = Boolean(round && originalDate !== date);
    const existingLog = dayLogForDate(admission, date);

    try {
      if (isMovingDate && round) {
        const oldLog = dayLogForDate(admission, originalDate);
        if (oldLog) {
          const remainingOld = getDayRounds(oldLog).filter((r) => r.id !== round.id);
          if (remainingOld.length === 0) {
            await deleteDayLog.mutateAsync({
              id: admission.id,
              dayNumber: oldLog.dayNumber,
            });
          } else {
            const oldProcedures = remainingOld.flatMap((r) => r.procedures || []);
            const oldCharges = remainingOld.reduce((sum, r) => sum + (Number(r.charges) || 0), 0);
            const latestOld = remainingOld[remainingOld.length - 1];
            await updateDayLog.mutateAsync({
              id: admission.id,
              dayNumber: oldLog.dayNumber,
              input: {
                date: oldLog.date || originalDate,
                doctorNotes: latestOld?.doctorNotes,
                nursingNotes: latestOld?.nursingNotes,
                dietNotes: latestOld?.dietNotes,
                vitals: latestOld?.vitals,
                medications: latestOld?.medications,
                injectionsAndFluids: remainingOld.flatMap((r) => r.injectionsAndFluids || []),
                medicinesAdministered: latestOld?.medicinesAdministered,
                procedures: oldProcedures,
                dailyCharges: oldCharges,
                rounds: remainingOld,
              },
            });
          }
        }
      }

      if (existingLog) {
        const currentRounds = getDayRounds(existingLog);
        const updatedRounds = round && !isMovingDate
          ? currentRounds.map((r) => (r.id === round.id ? roundEntry : r))
          : [...currentRounds, roundEntry];
        updatedRounds.sort((a, b) => (a.time || '').localeCompare(b.time || ''));

        const allProcedures = updatedRounds.flatMap((r) => r.procedures || []);
        const totalCharges = allProcedures.reduce(
          (sum, p) =>
            sum +
            (Number(p.totalPrice) ||
              (Number(p.quantity) || 1) * (Number(p.unitPrice) || 0)),
          0
        );
        const latestRound = updatedRounds[updatedRounds.length - 1];

        const payload: AddIpdDayLogInput = {
          date: existingLog.date || date,
          doctorNotes: latestRound?.doctorNotes || existingLog.doctorNotes,
          nursingNotes: latestRound?.nursingNotes || existingLog.nursingNotes,
          vitals: latestRound?.vitals || existingLog.vitals,
          medications: latestRound?.medications || existingLog.medications,
          injectionsAndFluids: updatedRounds.flatMap((r) => r.injectionsAndFluids || []),
          medicinesAdministered:
            latestRound?.medicinesAdministered || existingLog.medicinesAdministered,
          procedures: allProcedures,
          dailyCharges: totalCharges,
          dietNotes: latestRound?.dietNotes || existingLog.dietNotes,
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
        };

        await updateDayLog.mutateAsync({
          id: admission.id,
          dayNumber: existingLog.dayNumber,
          input: payload,
        });
      } else {
        const payload: AddIpdDayLogInput = {
          date,
          doctorNotes: roundEntry.doctorNotes,
          nursingNotes: roundEntry.nursingNotes,
          vitals: roundEntry.vitals,
          medications: roundEntry.medications,
          injectionsAndFluids: roundEntry.injectionsAndFluids,
          medicinesAdministered: roundEntry.medicinesAdministered,
          procedures: roundEntry.procedures,
          dailyCharges: procedureTotal,
          dietNotes: roundEntry.dietNotes,
          rounds: [{ ...roundEntry, charges: procedureTotal }],
        };

        await addDayLog.mutateAsync({
          id: admission.id,
          input: payload,
        });
      }

      toast(round ? 'Visit updated successfully.' : `Visit recorded for Day ${stayDayNo}!`, 'success');
      onSaved?.(date);
      onClose();
    } catch (err) {
      toast(getErrorMessage(err, 'Could not save the visit.'), 'error');
    }
  };

  const isBusy = addDayLog.isPending || updateDayLog.isPending || deleteDayLog.isPending;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      busy={isBusy}
      wide
      title={round ? 'Edit Doctor Visit' : 'Record Doctor Visit / Round'}
      subtitle={`${admission.patient?.name || admission.patientId} · Bed ${admission.bedOrRoom} · Day ${stayDayNo}`}
      footer={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 12, flexWrap: 'wrap' }}>
          <div>
            {procedureTotal > 0 && (
              <span style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--accent)' }}>
                Charges for this visit: {inr(procedureTotal)}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={isBusy}>
              {isBusy ? 'Saving visit…' : round ? 'Update Visit' : 'Save Visit'}
            </button>
          </div>
        </div>
      }
    >
      {/* ── CARD 1: When & Who (Date, Time, Author, Type) ── */}
      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem', marginBottom: 12 }}>
          <Calendar size={16} style={{ color: 'var(--accent)' }} />
          <span>Visit Schedule &amp; Clinician</span>
        </div>

        <div className={styles.grid3}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="visit-date">
              Visit Date <span className="text-secondary" style={{ textTransform: 'none', fontWeight: 400 }}>(min: {admissionDay})</span>
            </label>
            <input
              id="visit-date"
              type="date"
              className="form-input"
              value={date}
              min={admissionDay}
              onChange={(e) => {
                setDate(e.target.value);
                setError('');
              }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="visit-time">
              Visit Time
            </label>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                id="visit-time"
                type="time"
                className="form-input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                style={{ whiteSpace: 'nowrap' }}
                onClick={() => setTime(nowTime())}
                title="Current time"
              >
                Now
              </button>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="visit-by">
              Doctor / Nurse Name
            </label>
            <input
              id="visit-by"
              className="form-input"
              placeholder="Dr. Name or Nurse"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
          </div>
        </div>

        {/* Date Quick Shortcuts */}
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Quick Date:</span>
          {todayKey >= admissionDay && (
            <button
              type="button"
              className={`btn btn-xs ${date === todayKey ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setDate(todayKey);
                setError('');
              }}
            >
              Today ({todayKey})
            </button>
          )}
          <button
            type="button"
            className={`btn btn-xs ${date === admissionDay ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setDate(admissionDay);
              setError('');
            }}
          >
            Admission Day ({admissionDay})
          </button>
        </div>


      </div>

      {/* ── CARD 2: Vitals ── */}
      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem', marginBottom: 12 }}>
          <Stethoscope size={16} style={{ color: 'var(--accent)' }} />
          <span>Patient Bedside Vitals</span>
        </div>

        <div className="vitals-grid">
          {VITALS_FIELDS.map((v) => (
            <div key={v.key} className="vital-card" style={{ textAlign: 'left' }}>
              <div className="vital-label">
                {v.label} <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>({v.unit})</span>
              </div>
              <input
                className="form-input"
                placeholder={v.placeholder}
                value={vitals[v.key] || ''}
                aria-label={v.label}
                style={{ marginTop: 4, fontSize: '0.86rem' }}
                onChange={(e) => setVitals((prev) => ({ ...prev, [v.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── CARD 3: Clinical Notes & Observations ── */}
      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem', marginBottom: 12 }}>
          <FileText size={16} style={{ color: 'var(--accent)' }} />
          <span>Clinical Findings &amp; Orders</span>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="visit-notes">
            Doctor Clinical Notes &amp; Bedside Plan
          </label>
          <textarea
            id="visit-notes"
            className="form-input form-textarea"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Clinical condition, symptoms, progress since last visit, treatment plan..."
          />
        </div>

        <div className={styles.grid2}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="visit-nursing">
              Nursing Shift Directives / Notes
            </label>
            <textarea
              id="visit-nursing"
              className="form-input form-textarea"
              rows={2}
              value={nursing}
              onChange={(e) => setNursing(e.target.value)}
              placeholder="IV fluid rate, dressing changes, monitor vitals Q4H..."
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="visit-diet">
              Diet &amp; Nutrition Directives
            </label>
            <textarea
              id="visit-diet"
              className="form-input form-textarea"
              rows={2}
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
              placeholder="Soft diet, salt restricted, diabetic diet..."
            />
          </div>
        </div>
      </div>

      {/* ── CARD 4: Medicines Prescribed / Administered (OPD-ALIGNED) ── */}
      <div className="card card-sm" style={{ marginBottom: 16, overflow: 'visible', position: 'relative', zIndex: 40 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem' }}>
            <Pill size={16} style={{ color: 'var(--accent)' }} />
            <span>MEDICINES GIVEN / ORDERED</span>
            {meds.length > 0 && <span className="badge badge-purple">{meds.length}</span>}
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
                <option value="">Apply template…</option>
                {templates.map((t) => (
                  <option key={String(t.id)} value={String(t.id)}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* OPD Style Search input wrap */}
        <div style={{ position: 'relative', zIndex: 100, marginBottom: 12 }}>
          <div className="search-input-wrap">
            <span className="s-icon">
              <Search size={16} />
            </span>
            <input
              className="search-input"
              placeholder="Search medicine to add (e.g. Paracetamol, Pantoprazole, Ceftriaxone)..."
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
                style={{
                  color: 'var(--accent)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: 'var(--surface-3)',
                }}
                onClick={() => handleAddNewMedicine(medQuery)}
              >
                <Plus size={15} /> Add &quot;{medQuery.trim()}&quot; as new medicine
              </div>
            </div>
          )}
        </div>

        {/* Medicine Rows */}
        {meds.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '16px',
              color: 'var(--text-muted)',
              fontSize: '0.84rem',
              border: '1px dashed var(--border)',
              borderRadius: 8,
            }}
          >
            No medicines added yet. Type in the search box above to prescribe or record medications for this visit.
          </div>
        ) : (
          <>
            <div
              className="med-row-header"
              style={{
                display: 'grid',
                gridTemplateColumns: '2.2fr 1.1fr 1.1fr 2.5fr auto',
                gap: 8,
                padding: '4px 6px',
                fontSize: '0.7rem',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: 4,
              }}
            >
              <span>Medicine</span>
              <span>Dose</span>
              <span>Duration</span>
              <span>Instructions</span>
              <span />
            </div>

            {meds.map((m, i) => (
              <div key={`${m.name}-${i}`} className="med-row" style={{ marginBottom: 6 }}>
                <div className="med-row-field">
                  <input
                    className="form-input"
                    placeholder="Medicine name"
                    value={m.name}
                    onChange={(e) => patchMed(i, { name: e.target.value })}
                  />
                </div>
                <div className="med-row-field">
                  <DoseSelector value={m.dose} onChange={(v) => patchMed(i, { dose: v })} />
                </div>
                <div className="med-row-field">
                  <DurationSelect value={m.duration} onChange={(v) => patchMed(i, { duration: v })} />
                </div>
                <div className="med-row-field">
                  <InstructionPicker
                    instructionKeys={m.instructionKeys}
                    customInstruction={m.customInstruction}
                    languages={m.instructionLangs}
                    onChange={({ instructionKeys, customInstruction, languages, formattedText }) =>
                      patchMed(i, { instructions: formattedText, instructionKeys, customInstruction, instructionLangs: languages })
                    }
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--red)' }}
                    aria-label="Remove medicine"
                    onClick={() => removeMed(i)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      {/* ── CARD 4b: Injections & IV Fluids (Dedicated MAR & Infusion Section) ── */}
      <div className="card card-sm" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem' }}>
            <Syringe size={16} style={{ color: 'var(--blue, #3b82f6)' }} />
            <span>INJECTIONS &amp; IV FLUIDS</span>
            {injections.length > 0 && <span className="badge badge-blue">{injections.length}</span>}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {previousInjectionsList.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={handleCopyPreviousInjections}
                title="Copy ongoing injections & IV fluids from previous round"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid var(--border)' }}
              >
                <Copy size={12} /> Copy Previous
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() => addInjectionFluid({ kind: 'INJECTION' })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}
            >
              <Syringe size={12} /> + Add Injection
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() => addInjectionFluid({ kind: 'IV_FLUID' })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}
            >
              <Droplets size={12} /> + Add IV Fluid
            </button>
          </div>
        </div>

        {/* One-Tap Quick Presets Strip */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {COMMON_INJECTIONS_AND_FLUIDS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => addInjectionFluid(preset)}
              style={{
                fontSize: '0.74rem',
                padding: '3px 8px',
                borderRadius: 999,
                border: `1px solid ${preset.kind === 'IV_FLUID' ? 'rgba(59, 130, 246, 0.35)' : 'rgba(13, 148, 136, 0.35)'}`,
                background: preset.kind === 'IV_FLUID' ? 'rgba(59, 130, 246, 0.08)' : 'rgba(13, 148, 136, 0.08)',
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
              title={`${preset.name} (${preset.doseOrVolume} · ${preset.route} · ${preset.frequencyOrRate})`}
            >
              {preset.kind === 'IV_FLUID' ? <Droplets size={11} style={{ color: 'var(--blue, #3b82f6)' }} /> : <Syringe size={11} style={{ color: 'var(--accent)' }} />}
              <span>{preset.name.replace(/\s*\([^)]*\)/, '')}</span>
            </button>
          ))}
        </div>

        {injections.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '16px',
              color: 'var(--text-muted)',
              fontSize: '0.84rem',
              border: '1px dashed var(--border)',
              borderRadius: 8,
            }}
          >
            No injections or IV fluids logged for this visit. Tap a preset chip above or click &quot;+ Add Injection&quot; / &quot;+ Add IV Fluid&quot;.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {injections.map((item, idx) => {
              const isFluid = item.kind === 'IV_FLUID';
              return (
                <div
                  key={item.id || idx}
                  style={{
                    border: `1px solid ${isFluid ? 'rgba(59, 130, 246, 0.3)' : 'var(--border)'}`,
                    borderLeft: `3px solid ${isFluid ? 'var(--blue, #3b82f6)' : 'var(--accent)'}`,
                    background: 'var(--surface-1)',
                    borderRadius: 10,
                    padding: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      alignItems: 'center',
                    }}
                  >
                    <select
                      className="form-select form-input"
                      value={item.kind}
                      onChange={(e) => patchInjectionFluid(idx, { kind: e.target.value as 'INJECTION' | 'IV_FLUID' })}
                      style={{ height: 34, fontSize: '0.8rem', fontWeight: 600, flex: '0 0 112px' }}
                      aria-label="Injection or IV Fluid"
                    >
                      <option value="INJECTION">Injection</option>
                      <option value="IV_FLUID">IV Fluid</option>
                    </select>

                    <input
                      className="form-input"
                      placeholder={isFluid ? 'IV Fluid name (e.g. NS 0.9%, RL)' : 'Injection name (e.g. Inj. Pantop)'}
                      value={item.name}
                      onChange={(e) => patchInjectionFluid(idx, { name: e.target.value })}
                      style={{ height: 34, fontSize: '0.84rem', fontWeight: 600, flex: '2 1 180px', minWidth: 140 }}
                      autoFocus={!item.name}
                    />

                    <input
                      className="form-input"
                      placeholder={isFluid ? '500ml' : '40mg / 1g'}
                      value={item.doseOrVolume || ''}
                      onChange={(e) => patchInjectionFluid(idx, { doseOrVolume: e.target.value })}
                      style={{ height: 34, fontSize: '0.82rem', flex: '1 1 85px', minWidth: 80 }}
                      aria-label="Dose or volume"
                    />

                    <select
                      className="form-select form-input"
                      value={item.route || (isFluid ? 'IV_INFUSION' : 'IV')}
                      onChange={(e) => patchInjectionFluid(idx, { route: e.target.value as any })}
                      style={{ height: 34, fontSize: '0.8rem', flex: '0 0 100px' }}
                      aria-label="Route"
                    >
                      <option value="IV">IV</option>
                      <option value="IV_INFUSION">IV Drip</option>
                      <option value="IM">IM</option>
                      <option value="SC">SC</option>
                    </select>

                    <input
                      className="form-input"
                      placeholder={isFluid ? '100 ml/hr' : 'STAT / BD'}
                      value={item.frequencyOrRate || ''}
                      onChange={(e) => patchInjectionFluid(idx, { frequencyOrRate: e.target.value })}
                      style={{ height: 34, fontSize: '0.82rem', flex: '1 1 105px', minWidth: 95 }}
                      aria-label="Rate or frequency"
                    />

                    <input
                      type="time"
                      className="form-input"
                      value={item.administeredAt || ''}
                      onChange={(e) => patchInjectionFluid(idx, { administeredAt: e.target.value })}
                      style={{ height: 34, fontSize: '0.78rem', padding: '0 6px', flex: '0 0 108px' }}
                      aria-label="Time given"
                    />

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--red)', padding: 4, marginLeft: 'auto' }}
                      aria-label="Remove injection or fluid"
                      onClick={() => removeInjectionFluid(idx)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <input
                      className="form-input"
                      placeholder="Given by (Doctor / Nurse)"
                      value={item.administeredBy || ''}
                      onChange={(e) => patchInjectionFluid(idx, { administeredBy: e.target.value })}
                      style={{ height: 30, fontSize: '0.78rem', flex: '1 1 160px' }}
                    />
                    <input
                      className="form-input"
                      placeholder="Dilution / site / drip notes (e.g. Dilute in 100ml NS, Left hand cannula)…"
                      value={item.notes || ''}
                      onChange={(e) => patchInjectionFluid(idx, { notes: e.target.value })}
                      style={{ height: 30, fontSize: '0.78rem', flex: '2 1 220px' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── CARD 5: Procedures & Charges (OPD-ALIGNED) ── */}
      <div className="card card-sm" style={{ marginBottom: 16, overflow: 'visible', position: 'relative', zIndex: 30 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem' }}>
            <Receipt size={16} style={{ color: 'var(--primary)' }} />
            <span>PROCEDURES AND CHARGES</span>
            {procedures.length > 0 && <span className="badge badge-teal">{procedures.length}</span>}
          </div>
          {procedureTotal > 0 && (
            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--accent)' }}>
              Charges Total: {inr(procedureTotal)}
            </span>
          )}
        </div>

        <p className="text-xs text-secondary" style={{ marginBottom: 10 }}>
          Charges here are added to the patient&apos;s bill automatically. Room charges are calculated separately.
        </p>

        {/* Dropdown selector for procedures in App Theme & Dedicated Custom Entry Button */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <div ref={procDropdownRef} style={{ position: 'relative', flex: '1 1 300px' }}>
            {/* Themed Dropdown Trigger Button */}
            <button
              ref={procTriggerRef}
              type="button"
              className="form-input"
              onClick={() => {
                if (!procDropdownOpen) updateProcPosition();
                setProcDropdownOpen((prev) => !prev);
                setProcSearchQuery('');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                height: 38,
                fontSize: '0.86rem',
                cursor: 'pointer',
                textAlign: 'left',
                background: 'var(--surface-0)',
                color: 'var(--text-secondary)',
                border: procDropdownOpen ? '1px solid var(--accent)' : '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                boxShadow: procDropdownOpen ? '0 0 0 1px var(--accent)' : undefined,
                padding: '0 12px',
              }}
              aria-haspopup="listbox"
              aria-expanded={procDropdownOpen}
            >
              <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Select procedure / service to add…
              </span>
              <ChevronDown
                size={15}
                style={{
                  color: 'var(--text-muted)',
                  transition: 'transform 0.2s ease',
                  transform: procDropdownOpen ? 'rotate(180deg)' : 'none',
                  flexShrink: 0,
                }}
              />
            </button>

            {/* Custom Themed Popover Menu (Portaled above drawer & cards) */}
            {procDropdownOpen && typeof document !== 'undefined' && createPortal(
              <div
                ref={procPopoverRef}
                style={{
                  background: 'var(--surface-solid, var(--surface-card, var(--surface-1)))',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  boxShadow: '0 10px 28px rgba(0, 0, 0, 0.24), 0 0 0 1px var(--border-light)',
                  padding: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  ...procPopoverCoords,
                }}
              >
                {/* Search filter input inside dropdown */}
                <div style={{ position: 'relative', padding: '2px 4px 6px' }}>
                  <Search
                    size={13}
                    style={{ position: 'absolute', left: 12, top: 12, color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Search procedure or service…"
                    value={procSearchQuery}
                    onChange={(e) => setProcSearchQuery(e.target.value)}
                    autoFocus
                    style={{
                      height: 32,
                      fontSize: '0.8rem',
                      paddingLeft: 30,
                      background: 'var(--surface-0)',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>

                {/* Section header */}
                <div
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    color: 'var(--text-muted)',
                    padding: '4px 8px 2px',
                  }}
                >
                  Standard Hospital Services
                </div>

                {/* Services list (No other / custom option here) */}
                <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                  {filteredServices.length === 0 ? (
                    <div style={{ padding: '12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      No procedures match &quot;{procSearchQuery}&quot;
                    </div>
                  ) : (
                    filteredServices.map((s) => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() => {
                          handleAddProcedure(s.name, s.price, 1);
                          setProcDropdownOpen(false);
                          setProcSearchQuery('');
                        }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '7px 10px',
                          borderRadius: 6,
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          textAlign: 'left',
                          cursor: 'pointer',
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'var(--accent-glow)';
                          e.currentTarget.style.color = 'var(--accent-light)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'transparent';
                          e.currentTarget.style.color = 'var(--text-primary)';
                        }}
                      >
                        <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {s.name}
                        </span>
                        {s.price > 0 ? (
                          <span
                            style={{
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              color: 'var(--accent-light)',
                              background: 'var(--surface-2)',
                              padding: '2px 7px',
                              borderRadius: 4,
                              flexShrink: 0,
                            }}
                          >
                            {inr(s.price)}
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                            Custom price
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </div>,
              document.body
            )}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, height: 38 }}
            onClick={handleAddCustomEmptyRow}
          >
            <Plus size={14} /> Add Custom Entry
          </button>
        </div>

        {/* Procedures Table */}
        {procedures.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '20px 16px',
              color: 'var(--text-muted)',
              fontSize: '0.84rem',
              border: '1px dashed var(--border)',
              borderRadius: 8,
            }}
          >
            No procedures or charges added yet. Select a service from the dropdown above or click &quot;Add Custom Entry&quot; to enter details and price.
          </div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 8 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Procedure / Service</th>
                  <th style={{ width: 80, textAlign: 'center' }}>Qty</th>
                  <th style={{ width: 130, textAlign: 'right' }}>Unit Rate (₹)</th>
                  <th style={{ width: 120, textAlign: 'right' }}>Total (₹)</th>
                  <th style={{ width: 44 }} />
                </tr>
              </thead>
              <tbody>
                {procedures.map((p, idx) => (
                  <tr key={idx}>
                    <td>
                      <input
                        className="form-input"
                        placeholder="Enter procedure or service name…"
                        value={p.name}
                        onChange={(e) => patchProcedure(idx, 'name', e.target.value)}
                        style={{ height: 32, fontSize: '0.84rem' }}
                        autoFocus={!p.name}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        className="form-input"
                        type="number"
                        min="1"
                        value={p.quantity}
                        onChange={(e) => patchProcedure(idx, 'quantity', e.target.value)}
                        style={{ height: 32, fontSize: '0.84rem', textAlign: 'center' }}
                      />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        placeholder="0"
                        value={p.unitPrice || ''}
                        onChange={(e) => patchProcedure(idx, 'unitPrice', e.target.value)}
                        style={{ height: 32, fontSize: '0.84rem', textAlign: 'right' }}
                      />
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {inr(p.totalPrice || p.quantity * p.unitPrice)}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--red)', padding: 4 }}
                        aria-label="Remove procedure"
                        onClick={() => removeProcedure(idx)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {error && (
        <div className={styles.error} role="alert" style={{ marginBottom: 12, padding: 8, background: 'rgba(239, 68, 68, 0.1)', borderRadius: 6 }}>
          {error}
        </div>
      )}
    </Drawer>
  );
}
