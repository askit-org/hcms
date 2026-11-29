'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Activity, LogIn, Eye, EyeOff, AlertCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePermissions, isPlatformAdminUser, ADMIN_HOME_ROUTE } from '@/lib/hooks/usePermissions';
import { useAuthMutations } from '@/lib/hooks/useQueries';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';
import { LOGOUT_REASON_KEY } from '@/lib/auth/session';
import { motion } from 'framer-motion';

import { loginSchema, validateForm } from '@/lib/validations/schemas';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { authLogin, authVerifyMfa } = useAuthMutations();
  // Two-factor step: set when the password was accepted but an authenticator code is required
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const { getFirstAllowedRoute } = usePermissions();

  // Explain automatic sign-outs (session expiry / inactivity)
  useEffect(() => {
    try {
      const reason = sessionStorage.getItem(LOGOUT_REASON_KEY);
      if (!reason) return;
      sessionStorage.removeItem(LOGOUT_REASON_KEY);
      if (reason === 'idle') {
        toast('You were signed out due to inactivity.', 'info');
      } else if (reason === 'subscription_expired') {
        toast('Your subscription has expired. Please sign in again.', 'info');
      } else {
        toast('Your session has expired. Please sign in again.', 'info');
      }
    } catch {
      // sessionStorage unavailable
    }
  }, []);

  useEffect(() => {
    const redirectAllowed = () => {
      const allowedRoute = getFirstAllowedRoute();
      router.replace(allowedRoute);
    };

    if (useAuth.persist.hasHydrated()) {
      if (isAuthenticated) {
        redirectAllowed();
      }
    } else {
      const unsub = useAuth.persist.onFinishHydration((state) => {
        if (state.isAuthenticated) {
          redirectAllowed();
        }
      });
      return () => unsub();
    }
  }, [isAuthenticated, getFirstAllowedRoute, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const { isValid, errors: validationErrors } = await validateForm(loginSchema, { email, password });
    if (!isValid) {
      setErrors(validationErrors as Record<string, string>);
      return;
    }

    setLoading(true);
    try {
      const result = await authLogin.mutateAsync({ email, password });
      if (result?.mfaRequired && result.mfaToken) {
        setMfaToken(result.mfaToken);
        setMfaCode('');
        return;
      }
      goToApp();
    } catch (err: any) {
      toast(getErrorMessage(err, 'Login failed. Please check credentials.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const goToApp = () => {
    toast('Login successful! Welcome back.', 'success');
    // Read the freshly stored user: the platform operator (AMAN) goes to the admin console
    if (isPlatformAdminUser(useAuth.getState().user)) {
      router.replace(ADMIN_HOME_ROUTE);
      return;
    }
    const allowedRoute = getFirstAllowedRoute();
    router.push(allowedRoute);
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken || mfaCode.trim().length < 6) return;
    setLoading(true);
    try {
      await authVerifyMfa.mutateAsync({ mfaToken, code: mfaCode.trim() });
      goToApp();
    } catch (err) {
      const message = getErrorMessage(err, 'Verification failed.');
      toast(message, 'error');
      // An expired challenge cannot be retried: go back to the password step
      if (/expired|sign in again/i.test(message)) {
        setMfaToken(null);
        setPassword('');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="card"
      style={{ width: '100%', maxWidth: '440px', padding: '36px' }}
    >
      <div style={{ textAlign: 'center', marginBottom: '28px' }}>
        <img
          src="/icons/logo.png"
          alt="HCMS Logo"
          width={56}
          height={56}
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            objectFit: 'contain',
            marginBottom: 12,
            boxShadow: '0 4px 16px var(--accent-glow)',
          }}
        />
        <h2 style={{ margin: '0 0 6px 0', fontSize: '1.5rem', fontWeight: 700 }}>Welcome Back</h2>
        <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.9rem' }}>Enter your credentials to access the clinic</p>
      </div>

      {mfaToken ? (
        <form noValidate onSubmit={handleMfaSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={16} /> Two-factor verification
            </label>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '0 0 10px 0' }}>
              Enter the 6-digit code from your authenticator app, or one of your recovery codes.
            </p>
            <input
              type="text"
              inputMode="text"
              autoComplete="one-time-code"
              autoFocus
              className="form-input"
              placeholder="123456"
              maxLength={16}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              disabled={loading}
              style={{ letterSpacing: '0.2em', textAlign: 'center', fontSize: '1.1rem' }}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || mfaCode.trim().length < 6}
            style={{ width: '100%', padding: '12px', fontSize: '1rem', fontWeight: 600 }}
          >
            {loading ? 'Verifying...' : <><ShieldCheck size={18} /> Verify &amp; Sign In</>}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={loading}
            onClick={() => { setMfaToken(null); setMfaCode(''); setPassword(''); }}
            style={{ width: '100%' }}
          >
            Back to sign in
          </button>
        </form>
      ) : (
      <form noValidate onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Email Address</label>
          <input
            type="email"
            className={`form-input ${errors.email ? 'has-error' : ''}`}
            style={errors.email ? { border: '2px solid var(--red)' } : {}}
            placeholder="doctor@clinic.com"
            value={email}
            onChange={(e) => { setEmail(e.target.value); if (errors.email) setErrors(prev => ({ ...prev, email: '' })); }}
            disabled={loading}
          />
          {errors.email && (
            <span style={{ color: 'var(--red)', fontSize: '0.78rem', marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              <AlertCircle size={14} color="var(--red)" /> {errors.email}
            </span>
          )}
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <label className="form-label" style={{ margin: 0 }}>Password</label>
            <Link href="/forgot-password" style={{ fontSize: '0.82rem', color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
              Forgot password?
            </Link>
          </div>
          <div style={{ position: 'relative' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              className={`form-input ${errors.password ? 'has-error' : ''}`}
              style={{ paddingRight: '40px', ...(errors.password ? { border: '2px solid var(--red)' } : {}) }}
              placeholder="••••••••"
              value={password}
              onChange={(e) => { setPassword(e.target.value); if (errors.password) setErrors(prev => ({ ...prev, password: '' })); }}
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              title={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && (
            <span style={{ color: 'var(--red)', fontSize: '0.78rem', marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              <AlertCircle size={14} color="var(--red)" /> {errors.password}
            </span>
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading}
          style={{ width: '100%', marginTop: '8px', padding: '12px', fontSize: '1rem', fontWeight: 600 }}
        >
          {loading ? 'Authenticating...' : <><LogIn size={18} /> Sign In</>}
        </button>
      </form>
      )}

      <div style={{ textAlign: 'center', marginTop: '24px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
        Don't have an account?{' '}
        <Link href="/signup" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
          Sign up here
        </Link>
      </div>
      <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '0.78rem' }}>
        <Link href="/privacy" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>Privacy notice</Link>
      </div>
    </motion.div>
  );
}
