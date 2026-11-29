// lib/hooks/useAuth.ts
'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { UserSubscription } from '../providers/types';

export interface AuthUser {
  id: string;
  doctorName: string;
  email: string;
  degree: string;
  clinicName: string;
  address: string;
  phone: string;
  regNo: string;
  city: string;
  createdAt: string;
  role?: string;
  roleId?: string;
  roleCode?: string;
  roleName?: string;
  permissions?: import('../providers/types').ModelPermission[];
  subscription?: UserSubscription;
  tokenVersion?: number;
  /** 'AMAN' for the platform operator (no organization, role or clinic subscription); otherwise null. */
  platformRole?: import('../providers/types').PlatformRole | null;
  /** Present when an AMAN operator is currently in an audited support/impersonation session. */
  isSupportSession?: boolean;
  supportSessionBy?: { id: string; email: string; name: string } | null;
  supportReason?: string | null;
  isVerifiedDoctor?: boolean;
  /** Two-factor (authenticator app) sign-in is enabled for this account. */
  mfaEnabled?: boolean;
  verificationStatus?: string;
}

interface AuthState {
  user: AuthUser | null;
  /** In-memory only fallback for operator/CLI sessions; NEVER persisted to localStorage */
  token: string | null;
  isAuthenticated: boolean;
  sessionExpiresAt: number | null;
  login: (data: { user: AuthUser; token?: string }) => void;
  logout: () => void;
  updateSubscription: (sub: UserSubscription) => void;
}

export interface SubscriptionLockStatus {
  isLocked: boolean;
  reason: 'no_plan' | 'trial_expired' | 'premium_expired' | null;
  daysRemaining: number | null;
}

export function checkSubscriptionLock(subscription?: UserSubscription | null): SubscriptionLockStatus {
  if (!subscription || subscription.hasSelectedPlan === false) {
    return { isLocked: true, reason: 'no_plan', daysRemaining: 0 };
  }

  if (subscription.subscriptionStatus === 'expired') {
    const reason = subscription.planType === 'trial' ? 'trial_expired' : 'premium_expired';
    return { isLocked: true, reason, daysRemaining: 0 };
  }

  const endDateStr = subscription.subscriptionEndDate || subscription.trialEndDate;
  if (endDateStr) {
    const end = new Date(endDateStr).getTime();
    const diffDays = Math.ceil((end - Date.now()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) {
      const reason = subscription.planType === 'trial' ? 'trial_expired' : 'premium_expired';
      return { isLocked: true, reason, daysRemaining: 0 };
    }
    return { isLocked: false, reason: null, daysRemaining: diffDays };
  }

  if (subscription.subscriptionStatus === 'active' || subscription.subscriptionStatus === 'trialing') {
    return { isLocked: false, reason: null, daysRemaining: null };
  }

  return { isLocked: false, reason: null, daysRemaining: null };
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      sessionExpiresAt: null,
      login: (data) => {
        // Subscription state comes only from the backend — never fabricate one client-side.
        const user = { ...data.user };
        const sessionExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
        set({ user, token: data.token || null, isAuthenticated: true, sessionExpiresAt });
      },
      logout: () => {
        set({ user: null, token: null, isAuthenticated: false, sessionExpiresAt: null });
      },
      updateSubscription: (subscription) =>
        set((state) => {
          if (!state.user) return state;
          if (JSON.stringify(state.user.subscription) === JSON.stringify(subscription)) {
            return state;
          }
          return {
            user: { ...state.user, subscription },
          };
        }),
    }),
    {
      name: 'hcms-auth-storage',
      // HIPAA Storage Minimization: Exclude sensitive tokens, passwords, and PII from localStorage.
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        sessionExpiresAt: state.sessionExpiresAt,
        user: state.user
          ? {
              id: state.user.id,
              doctorName: state.user.doctorName,
              clinicName: state.user.clinicName,
              degree: state.user.degree,
              city: state.user.city,
              role: state.user.role,
              roleId: state.user.roleId,
              roleCode: state.user.roleCode,
              roleName: state.user.roleName,
              permissions: state.user.permissions,
              subscription: state.user.subscription,
              platformRole: state.user.platformRole,
              isSupportSession: state.user.isSupportSession,
              supportSessionBy: state.user.supportSessionBy,
              supportReason: state.user.supportReason,
              mfaEnabled: state.user.mfaEnabled,
            }
          : null,
      }),
    }
  )
);
