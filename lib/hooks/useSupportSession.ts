'use client';

import { useAuth } from './useAuth';
import { getQueryClient } from '../queryClient';
import { logout } from '../auth/session';
import { toast } from '@/components/Toast';
import type { ImpersonateResponse } from '../providers/types';

/** Legacy key: older builds kept the operator's token here. Cleared, never written. */
const OPERATOR_BACKUP_KEY = 'hcms_operator_backup_auth';

export function useSupportSession() {
  const { user, login } = useAuth();

  const isImpersonating = Boolean(user?.isSupportSession);

  const startSupportSession = (response: ImpersonateResponse) => {
    try {
      // The operator's own session is replaced by the support session (the server sets the
      // support token as the HttpOnly cookie). No operator credentials are stored in the browser.
      try {
        sessionStorage.removeItem(OPERATOR_BACKUP_KEY);
      } catch {
        // ignore
      }
      try {
        getQueryClient().clear();
      } catch {
        // ignore
      }

      login({
        token: response.data.token,
        user: response.data.user,
      });

      toast(`Support session started for ${response.data.user.doctorName}`, 'info');
      window.location.href = '/dashboard';
    } catch (err) {
      console.error('Failed to start support session:', err);
      toast('Failed to enter support session.', 'error');
    }
  };

  /**
   * Ends the support session by revoking its token server-side and signing out completely.
   * The operator signs in again to return to the platform console, so a support token can never
   * linger in the browser after the session ends.
   */
  const exitSupportSession = () => {
    toast('Support session ended. Sign in again to return to the Platform Console.', 'success');
    void logout('manual');
  };

  return {
    isImpersonating,
    supportSessionUser: user,
    supportSessionBy: user?.supportSessionBy,
    supportReason: user?.supportReason,
    startSupportSession,
    exitSupportSession,
  };
}
