'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { useAuthMutations, useSubscription, useSettings, useSettingsMutations } from '@/lib/hooks/useQueries';
import { FileText, Trash2, AlertTriangle, User, Edit2, Save, X, CreditCard, Sparkles, ShieldCheck, Clock, RefreshCw, Receipt, QrCode, Banknote, Plus } from 'lucide-react';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import PageTransition from '@/components/PageTransition';
import SettingsTemplates from '@/components/SettingsTemplates';
import SettingsOptions from '@/components/SettingsOptions';
import SettingsIpdRooms from '@/components/SettingsIpdRooms';
import PaymentModal from '@/components/PaymentModal';
import SecurityMfaCard from '@/components/SecurityMfaCard';
import type { UpdateUserInput } from '@/lib/providers/types';
import { clearAppLocalStorage, clearCacheStorage, clearLocalDatabase } from '@/lib/auth/session';

export default function SettingsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { updateUser } = useAuthMutations();
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    doctorName: '',
    email: '',
    degree: '',
    clinicName: '',
    address: '',
    phone: '',
    regNo: '',
    city: ''
  });
  const [currentPassword, setCurrentPassword] = useState('');

  const emailChanged =
    !!user && formData.email.trim().toLowerCase() !== (user.email || '').trim().toLowerCase();

  useEffect(() => {
    if (user) {
      setFormData({
        doctorName: user.doctorName || '',
        email: user.email || '',
        degree: user.degree || '',
        clinicName: user.clinicName || '',
        address: user.address || '',
        phone: user.phone || '',
        regNo: user.regNo || '',
        city: user.city || ''
      });
    }
  }, [user]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const cancelEditing = () => {
    setIsEditing(false);
    setCurrentPassword('');
    if (user) {
      setFormData({
        doctorName: user.doctorName || '',
        email: user.email || '',
        degree: user.degree || '',
        clinicName: user.clinicName || '',
        address: user.address || '',
        phone: user.phone || '',
        regNo: user.regNo || '',
        city: user.city || ''
      });
    }
  };

  const clearDeviceData = async () => {
    const confirmed = window.confirm(
      'Clear data on this device?\n\nThis removes cached pages, offline data and saved preferences from this browser only. ' +
      'Your clinic and patient records on the server are NOT affected, and you will stay signed in.'
    );
    if (!confirmed) return;
    await Promise.all([clearCacheStorage(), clearLocalDatabase()]);
    clearAppLocalStorage({ keepAuth: true });
    toast('Data on this device cleared. Reloading…', 'info');
    setTimeout(() => window.location.reload(), 1200);
  };

  const { data: clinicSettings } = useSettings();
  const { update: updateSettings } = useSettingsMutations();
  const [billingForm, setBillingForm] = useState({
    consultationFee: 500,
    followUpFee: 300,
    upiId: '',
    serviceRates: {
      ivInjection: 150,
      imInjection: 100,
      saline: 350,
      dressing: 200,
      nebulization: 150,
      ecg: 300,
      suture: 500,
      grbs: 80,
      cannulation: 250,
      nursingCare: 300,
    },
    customServices: [] as Array<{ id: string; name: string; defaultPrice: number; category?: string }>,
  });
  const [newCustomName, setNewCustomName] = useState('');
  const [newCustomPrice, setNewCustomPrice] = useState('');
  const [isSavingAll, setIsSavingAll] = useState(false);

  // Compute pristine baseline for billing
  const initialBilling = useMemo(() => {
    if (!clinicSettings) return null;
    const rates = (clinicSettings as any).serviceRates || {};
    return {
      consultationFee: clinicSettings.consultationFee !== undefined ? Number(clinicSettings.consultationFee) : 500,
      followUpFee: (clinicSettings as any).followUpFee !== undefined ? Number((clinicSettings as any).followUpFee) : 300,
      upiId: (clinicSettings.upiId || '').trim(),
      serviceRates: {
        ivInjection: rates.ivInjection ?? 150,
        imInjection: rates.imInjection ?? 100,
        saline: rates.saline ?? 350,
        dressing: rates.dressing ?? 200,
        nebulization: rates.nebulization ?? 150,
        ecg: rates.ecg ?? 300,
        suture: rates.suture ?? 500,
        grbs: rates.grbs ?? 80,
        cannulation: rates.cannulation ?? 250,
        nursingCare: rates.nursingCare ?? 300,
      },
      customServices: ((clinicSettings as any).customServices || []).map((cs: any, i: number) => ({
        id: cs.id || `cs-${i}`,
        name: cs.name || '',
        defaultPrice: Number(cs.defaultPrice ?? cs.price) || 0,
        category: cs.category,
      })),
    };
  }, [clinicSettings]);

  // Track if billing or procedure rates are dirty (including uncommitted custom procedure draft)
  const isBillingDirty = useMemo(() => {
    if (newCustomName.trim().length > 0) return true;
    if (!initialBilling) return false;
    if (Number(billingForm.consultationFee) !== Number(initialBilling.consultationFee)) return true;
    if (Number(billingForm.followUpFee) !== Number(initialBilling.followUpFee)) return true;
    if ((billingForm.upiId || '').trim() !== (initialBilling.upiId || '').trim()) return true;

    const srA = billingForm.serviceRates || {};
    const srB = initialBilling.serviceRates || {};
    const keys: (keyof typeof billingForm.serviceRates)[] = [
      'ivInjection', 'imInjection', 'saline', 'dressing', 'nebulization',
      'ecg', 'suture', 'grbs', 'cannulation', 'nursingCare'
    ];
    for (const k of keys) {
      if (Number(srA[k] ?? 0) !== Number(srB[k] ?? 0)) return true;
    }

    const csA = billingForm.customServices || [];
    const csB = initialBilling.customServices || [];
    if (csA.length !== csB.length) return true;
    for (let i = 0; i < csA.length; i++) {
      if (csA[i].name !== csB[i].name) return true;
      if (Number(csA[i].defaultPrice) !== Number(csB[i].defaultPrice)) return true;
    }

    return false;
  }, [billingForm, initialBilling, newCustomName]);

  const lastBillingSyncRef = useRef<string>('__INIT__');
  // Sync loaded settings into state when initial load or clean server update arrives
  useEffect(() => {
    if (!initialBilling) return;
    const incomingStr = JSON.stringify(initialBilling);
    if (incomingStr !== lastBillingSyncRef.current) {
      if (lastBillingSyncRef.current === '__INIT__' || !isBillingDirty) {
        setBillingForm(initialBilling);
      }
      lastBillingSyncRef.current = incomingStr;
    }
  }, [initialBilling, isBillingDirty]);

  // Track if user profile is dirty
  const isProfileDirty = useMemo(() => {
    if (!isEditing || !user) return false;
    return (
      (formData.doctorName || '').trim() !== (user.doctorName || '').trim() ||
      (formData.email || '').trim().toLowerCase() !== (user.email || '').trim().toLowerCase() ||
      (formData.degree || '').trim() !== (user.degree || '').trim() ||
      (formData.clinicName || '').trim() !== (user.clinicName || '').trim() ||
      (formData.address || '').trim() !== (user.address || '').trim() ||
      (formData.phone || '').trim() !== (user.phone || '').trim() ||
      (formData.regNo || '').trim() !== (user.regNo || '').trim() ||
      (formData.city || '').trim() !== (user.city || '').trim()
    );
  }, [isEditing, formData, user]);

  // Track if IPD rooms/beds are dirty
  const [isRoomsDirty, setIsRoomsDirty] = useState(false);
  const saveRoomsFnRef = useRef<(() => Promise<void>) | null>(null);
  const discardRoomsFnRef = useRef<(() => void) | null>(null);

  const handleRoomsDirtyChange = useCallback((dirty: boolean, saveFn: () => Promise<void>, discardFn?: () => void) => {
    setIsRoomsDirty(dirty);
    saveRoomsFnRef.current = saveFn;
    discardRoomsFnRef.current = discardFn || null;
  }, []);

  // Global dirty flag
  const isAnyDirty = isBillingDirty || isProfileDirty || isRoomsDirty;

  // Real-time refs to avoid closure race conditions
  const isDirtyRef = useRef(false);
  isDirtyRef.current = isAnyDirty;

  const isBillingDirtyRef = useRef(false);
  isBillingDirtyRef.current = isBillingDirty;

  const isProfileDirtyRef = useRef(false);
  isProfileDirtyRef.current = isProfileDirty;

  const isRoomsDirtyRef = useRef(false);
  isRoomsDirtyRef.current = isRoomsDirty;

  const billingFormRef = useRef(billingForm);
  billingFormRef.current = billingForm;

  const newCustomNameRef = useRef(newCustomName);
  newCustomNameRef.current = newCustomName;

  const newCustomPriceRef = useRef(newCustomPrice);
  newCustomPriceRef.current = newCustomPrice;

  const formDataRef = useRef(formData);
  formDataRef.current = formData;

  const emailChangedRef = useRef(emailChanged);
  emailChangedRef.current = emailChanged;

  const currentPasswordRef = useRef(currentPassword);
  currentPasswordRef.current = currentPassword;

  // Add custom service to list (persisted when clicking Save Changes)
  const handleAddCustomService = () => {
    const name = newCustomName.trim();
    const price = parseFloat(newCustomPrice) || 0;
    if (!name) {
      toast('Please enter a procedure / service name', 'error');
      return;
    }
    const newService = {
      id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      defaultPrice: Math.max(0, price),
    };
    setBillingForm(b => ({
      ...b,
      customServices: [...b.customServices, newService],
    }));
    setNewCustomName('');
    setNewCustomPrice('');
  };

  // Update an existing custom service inline
  const handleUpdateCustomService = (idx: number, patch: { name?: string; defaultPrice?: number }) => {
    setBillingForm(b => ({
      ...b,
      customServices: b.customServices.map((cs, i) => (i === idx ? { ...cs, ...patch } : cs)),
    }));
  };

  // Remove custom service from list
  const handleRemoveCustomService = (idx: number) => {
    setBillingForm(b => ({
      ...b,
      customServices: b.customServices.filter((_, i) => i !== idx),
    }));
  };

  // Single Unified Save Handler (Profile + Billing/Procedures + IPD Wards & Beds)
  const saveAllDirtySettings = async (): Promise<boolean> => {
    if (!isDirtyRef.current) return true;
    setIsSavingAll(true);
    let ok = true;

    if (isBillingDirtyRef.current) {
      try {
        const draftName = newCustomNameRef.current.trim();
        const draftPrice = Math.max(0, parseFloat(newCustomPriceRef.current) || 0);
        const listWithDraft = [
          ...(billingFormRef.current.customServices || []),
          ...(draftName
            ? [{ id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: draftName, defaultPrice: draftPrice }]
            : []),
        ];
        const sanitizedCustomServices = listWithDraft
          .filter((cs) => (cs.name || '').trim().length > 0)
          .map((cs, idx) => ({
            id: cs.id || `cs-${Date.now()}-${idx}`,
            name: (cs.name || '').trim(),
            defaultPrice: Math.max(0, Number(cs.defaultPrice ?? (cs as any).price) || 0),
            ...(cs.category ? { category: cs.category } : {}),
          }));

        const saved = await updateSettings.mutateAsync({
          consultationFee: Number(billingFormRef.current.consultationFee) || 0,
          followUpFee: Number(billingFormRef.current.followUpFee) || 0,
          upiId: (billingFormRef.current.upiId || '').trim() || undefined,
          serviceRates: billingFormRef.current.serviceRates,
          customServices: sanitizedCustomServices,
        });

        // Reflect saved response immediately so nothing flickers or reverts
        const nextRates = (saved as any)?.serviceRates || billingFormRef.current.serviceRates;
        const nextCustom = Array.isArray((saved as any)?.customServices)
          ? (saved as any).customServices
          : sanitizedCustomServices;
        const nextBilling = {
          consultationFee: saved?.consultationFee !== undefined ? Number(saved.consultationFee) : billingFormRef.current.consultationFee,
          followUpFee: (saved as any)?.followUpFee !== undefined ? Number((saved as any).followUpFee) : billingFormRef.current.followUpFee,
          upiId: (saved?.upiId ?? billingFormRef.current.upiId ?? '').trim(),
          serviceRates: { ...billingFormRef.current.serviceRates, ...nextRates },
          customServices: nextCustom.map((cs: any, i: number) => ({
            id: cs.id || `cs-${i}`,
            name: cs.name || '',
            defaultPrice: Number(cs.defaultPrice ?? cs.price) || 0,
            category: cs.category,
          })),
        };
        lastBillingSyncRef.current = JSON.stringify(nextBilling);
        setBillingForm(nextBilling);
        setNewCustomName('');
        setNewCustomPrice('');
      } catch (err: any) {
        toast(getErrorMessage(err, 'Failed to save billing & procedure settings'), 'error');
        ok = false;
      }
    }

    if (isProfileDirtyRef.current) {
      if (emailChangedRef.current && !currentPasswordRef.current) {
        toast('Current password is required to change email before saving.', 'error');
        ok = false;
      } else {
        const { email, ...profile } = formDataRef.current;
        const payload: UpdateUserInput = emailChangedRef.current
          ? { ...profile, email: email.trim(), currentPassword: currentPasswordRef.current }
          : profile;
        try {
          await updateUser.mutateAsync(payload);
          setIsEditing(false);
          setCurrentPassword('');
        } catch (err: any) {
          toast(getErrorMessage(err, 'Failed to update user profile'), 'error');
          ok = false;
        }
      }
    }

    if (isRoomsDirtyRef.current && saveRoomsFnRef.current) {
      try {
        await saveRoomsFnRef.current();
      } catch {
        ok = false;
      }
    }

    setIsSavingAll(false);
    if (ok) {
      toast('Settings saved successfully!', 'success');
    }
    return ok;
  };

  // Discard all unsaved modifications
  const handleDiscardChanges = () => {
    if (initialBilling) {
      setBillingForm(initialBilling);
    }
    setNewCustomName('');
    setNewCustomPrice('');
    if (user) {
      setFormData({
        doctorName: user.doctorName || '',
        email: user.email || '',
        degree: user.degree || '',
        clinicName: user.clinicName || '',
        address: user.address || '',
        phone: user.phone || '',
        regNo: user.regNo || '',
        city: user.city || ''
      });
      setIsEditing(false);
      setCurrentPassword('');
    }
    discardRoomsFnRef.current?.();
    setIsRoomsDirty(false);
    isDirtyRef.current = false;
    toast('Unsaved changes discarded', 'info');
  };

  // Browser tab/window close warning (prompts user to save, NO auto-save)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirtyRef.current) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes in Settings. Do you want to leave without saving?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // Navigation interceptor & modal state
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [pendingNavUrl, setPendingNavUrl] = useState<string | null>(null);
  const [isSavingAndLeaving, setIsSavingAndLeaving] = useState(false);

  const handleProceedNavigation = (targetUrl: string | null) => {
    setShowUnsavedModal(false);
    isDirtyRef.current = false;
    if (!targetUrl) return;

    if (targetUrl === 'BACK') {
      window.history.back();
    } else {
      router.push(targetUrl);
    }
  };

  const handleModalSaveAndContinue = async () => {
    setIsSavingAndLeaving(true);
    try {
      const success = await saveAllDirtySettings();
      if (success) {
        const target = pendingNavUrl;
        setPendingNavUrl(null);
        handleProceedNavigation(target);
      }
    } finally {
      setIsSavingAndLeaving(false);
    }
  };

  const handleModalDiscardAndContinue = () => {
    handleDiscardChanges();
    const target = pendingNavUrl;
    setPendingNavUrl(null);
    handleProceedNavigation(target);
  };

  const handleModalCancel = () => {
    setShowUnsavedModal(false);
    setPendingNavUrl(null);
  };

  // Intercept internal link clicks when dirty
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (!isDirtyRef.current) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest('a');
      if (!anchor) return;

      if (anchor.closest('.unsaved-modal-container') || anchor.closest('.unsaved-floating-bar')) return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
      if (anchor.target === '_blank') return;

      try {
        const url = new URL(anchor.href, window.location.href);
        if (url.origin === window.location.origin && url.pathname === window.location.pathname && url.search === window.location.search) {
          return;
        }

        e.preventDefault();
        e.stopPropagation();

        setPendingNavUrl(anchor.href);
        setShowUnsavedModal(true);
      } catch {
        // ignore
      }
    };

    document.addEventListener('click', handleDocumentClick, true);
    return () => {
      document.removeEventListener('click', handleDocumentClick, true);
    };
  }, []);

  // Intercept browser back/forward buttons
  useEffect(() => {
    if (isAnyDirty) {
      window.history.pushState({ unsavedGuard: true }, '', window.location.href);
    }

    const handlePopState = () => {
      if (isDirtyRef.current) {
        window.history.pushState({ unsavedGuard: true }, '', window.location.href);
        setPendingNavUrl('BACK');
        setShowUnsavedModal(true);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isAnyDirty]);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const { refetch: checkStatusApi, isFetching: isCheckingStatus } = useSubscription();
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const handleCheckSubscriptionStatus = async () => {
    try {
      const res = await checkStatusApi();
      const updatedSub = res.data;
      setLastCheckedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

      if (updatedSub) {
        if (updatedSub.planType === 'premium' && updatedSub.subscriptionStatus === 'active') {
          toast('API Check Success: Premium subscription is Active!', 'success');
        } else if (updatedSub.planType === 'trial' && updatedSub.subscriptionStatus === 'trialing') {
          let days = '15';
          if (updatedSub.trialEndDate) {
            const diff = Math.max(0, Math.ceil((new Date(updatedSub.trialEndDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
            days = `${diff}`;
          }
          toast(`API Check Success: Free Trial Active (${days} days remaining)`, 'info');
        } else if (updatedSub.subscriptionStatus === 'expired') {
          toast('API Check Notice: Subscription has Expired. Please upgrade to continue.', 'error');
        } else {
          toast(`API Check Status: ${updatedSub.subscriptionStatus}`, 'info');
        }
      }
    } catch (err: any) {
      toast(getErrorMessage(err, 'Failed to fetch subscription status from API'), 'error');
    }
  };

  if (!user) return null;

  const sub = user.subscription;
  let trialDaysLeft: number | null = null;
  let premiumDaysLeft: number | null = null;
  const endDateStr = sub?.subscriptionEndDate || sub?.trialEndDate;
  if (endDateStr) {
    const end = new Date(endDateStr).getTime();
    const now = new Date().getTime();
    const diff = Math.max(0, Math.ceil((end - now) / (1000 * 60 * 60 * 24)));
    if (sub?.planType === 'trial') trialDaysLeft = diff;
    if (sub?.planType === 'premium') premiumDaysLeft = diff;
  }

  return (
    <PageTransition className="page-transition" style={{ maxWidth: 780 }}>
      <div
        className="page-header"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: 'var(--background)',
          paddingTop: 10,
          paddingBottom: 12,
          marginBottom: 16,
          borderBottom: isAnyDirty ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid var(--border-light)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span>Settings</span>
            {isAnyDirty && (
              <span
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 9px',
                  borderRadius: 999,
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: 'var(--amber, #f59e0b)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  fontWeight: 600,
                }}
              >
                ● Unsaved changes
              </span>
            )}
          </div>
          <div className="page-subtitle">Your profile, billing rates, procedures, and ward settings</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isAnyDirty && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleDiscardChanges}
              disabled={isSavingAll}
              style={{ color: 'var(--text-muted)' }}
            >
              Discard
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={saveAllDirtySettings}
            disabled={!isAnyDirty || isSavingAll}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontWeight: 600,
              opacity: !isAnyDirty ? 0.55 : 1,
            }}
          >
            <Save size={14} />
            {isSavingAll ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Plan & Subscription Card */}
      <div className="card" style={{ marginBottom: 16, border: '1px solid rgba(13, 148, 136, 0.25)', background: 'linear-gradient(135deg, var(--accent-glow), transparent)' }}>
        <div className="card-title" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)', fontWeight: 700 }}>
            <CreditCard size={18} color="var(--accent)" /> Plan & Subscription Status
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCheckSubscriptionStatus}
              disabled={isCheckingStatus}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <RefreshCw size={14} className={isCheckingStatus ? 'spin' : ''} />
              {isCheckingStatus ? 'Checking API…' : 'Check Status (API)'}
            </button>

            {sub?.planType !== 'premium' || sub?.subscriptionStatus !== 'active' ? (
              <button 
                className="btn btn-primary btn-sm" 
                onClick={() => setShowPaymentModal(true)}
                style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-light))', border: 'none', boxShadow: '0 4px 12px var(--accent-glow)' }}
              >
                <Sparkles size={14} /> Upgrade to Premium
              </button>
            ) : null}
          </div>
        </div>

        <div className="form-grid form-grid-3" style={{ gap: 16 }}>
          <div style={{ background: 'var(--surface-1)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Current Plan</div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
              {sub?.planType === 'premium' ? (
                <span style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <ShieldCheck size={16} /> Premium Plan
                </span>
              ) : sub?.planType === 'trial' ? (
                <span style={{ color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={16} /> 15-Day Trial
                </span>
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>No Active Plan</span>
              )}
            </div>
          </div>

          <div style={{ background: 'var(--surface-1)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Status / Validity</div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-primary)', marginTop: 2 }}>
              {sub?.subscriptionStatus === 'expired' ? (
                <span style={{ color: '#ef4444' }}>Subscription Expired</span>
              ) : sub?.planType === 'trial' ? (
                <span>{trialDaysLeft !== null ? `${trialDaysLeft} Days Remaining` : 'Trial Active'}</span>
              ) : sub?.planType === 'premium' ? (
                <span style={{ color: '#10b981' }}>
                  {premiumDaysLeft !== null ? `${premiumDaysLeft} Days Left (Monthly)` : 'Active Monthly Plan'}
                </span>
              ) : (
                <span style={{ color: '#ef4444' }}>Plan Selection Required</span>
              )}
            </div>
          </div>

          <div style={{ background: 'var(--surface-1)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Payment Ref</div>
            <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-primary)', marginTop: 2 }}>
              {sub?.paidAmount ? (
                <span>₹{sub.paidAmount} • {sub.paymentRef || 'Ref Verified'}</span>
              ) : sub?.planType === 'trial' ? (
                <span>15-Day Trial</span>
              ) : (
                <span>—</span>
              )}
            </div>
          </div>
        </div>

        {lastCheckedAt && (
          <div style={{ marginTop: 12, fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>Last checked via API at {lastCheckedAt}</span>
          </div>
        )}
      </div>

      {/* Account Info Profile (Editable) */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <User size={16} /> Account Information
            </div>
            {isProfileDirty && (
              <span
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: 'var(--amber, #f59e0b)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  fontWeight: 600,
                }}
              >
                ● Unsaved
              </span>
            )}
          </div>
          {!isEditing ? (
            <button className="btn btn-secondary btn-sm" onClick={() => setIsEditing(true)}>
              <Edit2 size={14} /> Edit Profile
            </button>
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={cancelEditing}>
              <X size={14} /> Cancel Edit
            </button>
          )}
        </div>

        {isEditing ? (
          <div className="form-grid form-grid-2">
            <div>
              <label className="form-label">Doctor Name</label>
              <input className="form-input" value={formData.doctorName} onChange={e => setFormData(f => ({ ...f, doctorName: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Email</label>
              <input className="form-input" type="email" value={formData.email} onChange={e => setFormData(f => ({ ...f, email: e.target.value }))} />
            </div>
            {emailChanged && (
              <div>
                <label className="form-label">Current Password <span className="required">*</span></label>
                <input
                  className="form-input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Required to change your email"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="form-label">Degree / Specialization</label>
              <select className="form-select" value={formData.degree} onChange={e => setFormData(f => ({ ...f, degree: e.target.value }))}>
                <option value="">Select Degree</option>
                <option value="MBBS">MBBS - Bachelor of Medicine & Bachelor of Surgery</option>
                <option value="MBBS, MD (General Medicine)">MBBS, MD (General Medicine)</option>
                <option value="MBBS, MS (General Surgery)">MBBS, MS (General Surgery)</option>
                <option value="BAMS">BAMS - Bachelor of Ayurvedic Medicine & Surgery</option>
                <option value="BHMS">BHMS - Bachelor of Homeopathic Medicine & Surgery</option>
                <option value="BUMS">BUMS - Bachelor of Unani Medicine & Surgery</option>
                <option value="BDS">BDS - Bachelor of Dental Surgery</option>
                <option value="MDS">MDS - Master of Dental Surgery</option>
                <option value="MBBS, DNB">MBBS, DNB</option>
                <option value="MBBS, DGO">MBBS, DGO (Obstetrics & Gynecology)</option>
                <option value="MBBS, DCH">MBBS, DCH (Pediatrics)</option>
                <option value="MBBS, DM (Cardiology)">MBBS, DM (Cardiology)</option>
                <option value="MBBS, MCh">MBBS, MCh (Super Specialty)</option>
              </select>
            </div>
            <div>
              <label className="form-label">Clinic Name</label>
              <input className="form-input" value={formData.clinicName} onChange={e => setFormData(f => ({ ...f, clinicName: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Address</label>
              <input className="form-input" value={formData.address} onChange={e => setFormData(f => ({ ...f, address: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Phone</label>
              <input className="form-input" value={formData.phone} onChange={e => setFormData(f => ({ ...f, phone: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Registration No.</label>
              <input className="form-input" value={formData.regNo} onChange={e => setFormData(f => ({ ...f, regNo: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">City</label>
              <input className="form-input" value={formData.city} onChange={e => setFormData(f => ({ ...f, city: e.target.value }))} />
            </div>
          </div>
        ) : (
          <div className="form-grid form-grid-2">
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Doctor Name</div>
              <div style={{ fontWeight: 500 }}>{user.doctorName || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Email</div>
              <div style={{ fontWeight: 500 }}>{user.email || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Degree</div>
              <div style={{ fontWeight: 500 }}>{user.degree || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Clinic Name</div>
              <div style={{ fontWeight: 500 }}>{user.clinicName || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Registration No</div>
              <div style={{ fontWeight: 500 }}>{user.regNo || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>City / Phone</div>
              <div style={{ fontWeight: 500 }}>{[user.city, user.phone].filter(Boolean).join(' · ') || '—'}</div>
            </div>
          </div>
        )}
      </div>

      {/* Two-factor sign-in */}
      <SecurityMfaCard />

      {/* Prescription Preview */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <FileText size={16} /> Prescription Header Preview
        </div>
        <div style={{ background: 'linear-gradient(135deg, #0d9488, #14b8a6)', color: '#fff', borderRadius: 8, padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{user.doctorName}</div>
              <div style={{ opacity: 0.85, fontSize: '0.82rem', marginTop: 2 }}>{user.degree}</div>
              <div style={{ opacity: 0.85, fontSize: '0.82rem', marginTop: 4 }}>{user.clinicName}</div>
            </div>
            <div style={{ textAlign: 'right', opacity: 0.85, fontSize: '0.78rem' }}>
              {user.address && <div>{user.address}</div>}
              {user.phone && <div>📞 {user.phone}</div>}
              {user.regNo && <div>Reg: {user.regNo}</div>}
            </div>
          </div>
        </div>
      </div>

      {/* Billing & UPI Payment Settings */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Receipt size={16} /> OPD Billing & UPI Settings
            </div>
            {isBillingDirty && (
              <span
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: 'var(--amber, #f59e0b)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  fontWeight: 600,
                }}
              >
                ● Unsaved
              </span>
            )}
          </div>
        </div>

        <div className="form-grid form-grid-3" style={{ marginBottom: 16 }}>
          <div>
            <label className="form-label" style={{ fontWeight: 600 }}>Default Consultation Fee (₹)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>₹</span>
              <input
                type="number"
                min="0"
                step="50"
                className="form-input"
                placeholder="500"
                value={billingForm.consultationFee}
                onChange={e => setBillingForm(b => ({ ...b, consultationFee: Math.max(0, parseFloat(e.target.value) || 0) }))}
              />
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Auto-populates for standard doctor OPD visits.
            </div>
          </div>

          <div>
            <label className="form-label" style={{ fontWeight: 600 }}>Default Follow-up Fee (₹)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>₹</span>
              <input
                type="number"
                min="0"
                step="50"
                className="form-input"
                placeholder="300"
                value={billingForm.followUpFee}
                onChange={e => setBillingForm(b => ({ ...b, followUpFee: Math.max(0, parseFloat(e.target.value) || 0) }))}
              />
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Fee for returning follow-up patients.
            </div>
          </div>

          <div>
            <label className="form-label" style={{ fontWeight: 600 }}>Clinic UPI ID (QR Code)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <QrCode size={16} style={{ color: 'var(--accent)' }} />
              <input
                type="text"
                className="form-input"
                placeholder="e.g. clinic@okhdfcbank"
                value={billingForm.upiId}
                onChange={e => setBillingForm(b => ({ ...b, upiId: e.target.value }))}
              />
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
              For dynamic GooglePay / PhonePe / Paytm QR codes.
            </div>
          </div>
        </div>

        {/* Standard Procedure Charges */}
        <div style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: 4 }}>Default Service & Procedure Rates</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 12 }}>
            Configured rates auto-populate when adding treatments during billing, but remain editable per bill.
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>IV Injection (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.ivInjection}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, ivInjection: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>IM Injection (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.imInjection}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, imInjection: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>IV Fluid / Saline (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.saline}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, saline: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>Nebulization (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.nebulization}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, nebulization: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>Wound Dressing (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.dressing}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, dressing: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>ECG (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.ecg}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, ecg: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>Suture / Stitching (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.suture}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, suture: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>Blood Sugar (GRBS) (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.grbs}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, grbs: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>IV Cannulation Set (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.cannulation}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, cannulation: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.78rem' }}>Daily Nursing Care (₹)</label>
              <input
                type="number"
                className="form-input"
                value={billingForm.serviceRates.nursingCare}
                onChange={e => setBillingForm(b => ({ ...b, serviceRates: { ...b.serviceRates, nursingCare: parseFloat(e.target.value) || 0 } }))}
              />
            </div>
          </div>
        </div>

        {/* Custom Procedures & Services */}
        <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: 4 }}>Custom Clinic Procedures</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 10 }}>
            Add any other procedures specific to your clinic (e.g. Ear Syringing, Catheterization, Cannulation).
          </div>

          {billingForm.customServices.length > 0 && (
            <div style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {billingForm.customServices.map((cs, idx) => (
                <div
                  key={cs.id || idx}
                  style={{
                    background: 'var(--surface-1)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '6px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <input
                    type="text"
                    className="form-input"
                    value={cs.name}
                    onChange={e => handleUpdateCustomService(idx, { name: e.target.value })}
                    placeholder="Procedure name"
                    style={{ flex: '2 1 180px', height: 32, fontSize: '0.84rem', fontWeight: 600 }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 100px' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem', fontWeight: 700 }}>₹</span>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={cs.defaultPrice ?? (cs as any).price ?? 0}
                      onChange={e => handleUpdateCustomService(idx, { defaultPrice: Math.max(0, parseFloat(e.target.value) || 0) })}
                      style={{ height: 32, fontSize: '0.84rem', fontWeight: 700, color: 'var(--primary)' }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomService(idx)}
                    className="btn btn-ghost btn-xs"
                    style={{ color: 'var(--red, #ef4444)', padding: 4 }}
                    title="Remove procedure"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, maxWidth: 540, flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="New procedure name (e.g. Ear Syringing)"
              className="form-input"
              value={newCustomName}
              onChange={e => setNewCustomName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomService();
                }
              }}
              style={{ flex: '2 1 200px', height: 36, fontSize: '0.84rem' }}
            />
            <input
              type="number"
              min="0"
              placeholder="Price (₹)"
              className="form-input"
              value={newCustomPrice}
              onChange={e => setNewCustomPrice(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomService();
                }
              }}
              style={{ flex: '1 1 100px', height: 36, fontSize: '0.84rem' }}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleAddCustomService}
              disabled={!newCustomName.trim()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 36 }}
            >
              <Plus size={14} /> Add to List
            </button>
          </div>
        </div>
      </div>

      {/* Hospital Inpatient (IPD) Wards & Beds */}
      <SettingsIpdRooms hideSaveButtons onDirtyChange={handleRoomsDirtyChange} />

      {/* Prescription Templates */}
      <SettingsTemplates />

      {/* Local device data */}
      <div className="card" style={{ marginTop: 16, marginBottom: 16, border: '1px solid rgba(239, 68, 68, 0.25)' }}>
        <div className="card-title" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
          <AlertTriangle size={16} color="var(--red)" /> Data on This Device
        </div>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '0 0 12px 0', lineHeight: 1.5 }}>
          Removes cached pages, offline data and saved preferences stored in this browser. Records stored on the server are not affected.
        </p>
        <button className="btn btn-danger btn-sm" onClick={clearDeviceData}>
          <Trash2 size={14} /> Clear data on this device
        </button>
      </div>

      <PaymentModal 
        isOpen={showPaymentModal} 
        onClose={() => setShowPaymentModal(false)} 
        onSuccess={() => {
          setShowPaymentModal(false);
          router.replace('/dashboard');
          router.refresh();
        }}
      />

      {/* Unsaved Changes Confirmation Modal */}
      {mounted && showUnsavedModal && createPortal(
        <div
          className="modal-overlay unsaved-modal-container"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 1000050,
            background: 'rgba(10, 15, 30, 0.85)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={handleModalCancel}
        >
          <div
            className="modal"
            style={{
              maxWidth: 480,
              width: '100%',
              padding: '24px 28px',
              borderRadius: 16,
              background: 'var(--surface-solid, #182235)',
              border: '1px solid var(--border)',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.55)',
              position: 'relative',
              zIndex: 1000060,
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: 'var(--amber, #f59e0b)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Unsaved Changes
                </h3>
                <p style={{ margin: '6px 0 0 0', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  You have made changes in Settings that haven't been saved yet. Do you want to save them before leaving?
                </p>
              </div>
            </div>

            {/* Changed sections summary */}
            <div
              style={{
                background: 'var(--surface-1, #1e293b)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: '10px 14px',
                marginBottom: 20,
                fontSize: '0.82rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>Unsaved changes in:</div>
              {isBillingDirty && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--amber, #f59e0b)' }}>
                  <span>●</span> OPD Billing, Procedures or UPI settings
                </div>
              )}
              {isProfileDirty && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--amber, #f59e0b)' }}>
                  <span>●</span> Doctor Account / Clinic Profile
                </div>
              )}
              {isRoomsDirty && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--amber, #f59e0b)' }}>
                  <span>●</span> Hospital IPD Wards & Beds configuration
                </div>
              )}
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  padding: '10px 16px',
                  fontWeight: 600,
                  fontSize: '0.92rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
                onClick={handleModalSaveAndContinue}
                disabled={isSavingAndLeaving}
              >
                <Save size={16} />
                {isSavingAndLeaving ? 'Saving Settings...' : 'Save Changes & Continue'}
              </button>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1, justifyContent: 'center', fontSize: '0.86rem' }}
                  onClick={handleModalCancel}
                  disabled={isSavingAndLeaving}
                >
                  Stay on Settings
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ flex: 1, justifyContent: 'center', fontSize: '0.86rem', color: 'var(--red, #ef4444)' }}
                  onClick={handleModalDiscardAndContinue}
                  disabled={isSavingAndLeaving}
                >
                  Discard Changes
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </PageTransition>
  );
}
