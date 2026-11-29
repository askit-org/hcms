'use client';

import { useState } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck, ShieldOff, KeyRound, Copy } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { getProvider } from '@/lib/providers';
import { toast } from '@/components/Toast';
import { getErrorMessage } from '@/lib/utils/error';

type Step = 'idle' | 'scan' | 'codes' | 'disable';

/** Settings card for enabling / disabling two-factor (authenticator app) sign-in. */
export default function SecurityMfaCard() {
  const user = useAuth((s) => s.user);
  const enabled = !!user?.mfaEnabled;
  const [step, setStep] = useState<Step>('idle');
  const [busy, setBusy] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  const setMfaFlag = (value: boolean) =>
    useAuth.setState((state) => (state.user ? { ...state, user: { ...state.user, mfaEnabled: value } } : state));

  const reset = () => {
    setStep('idle');
    setQrDataUrl(null);
    setSecret('');
    setCode('');
    setPassword('');
  };

  const startSetup = async () => {
    setBusy(true);
    try {
      const res = await getProvider().mfaSetup();
      setSecret(res.secret);
      setQrDataUrl(await QRCode.toDataURL(res.otpauthUrl, { width: 200, margin: 1 }));
      setStep('scan');
    } catch (err) {
      toast(getErrorMessage(err, 'Could not start two-factor setup.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmSetup = async () => {
    setBusy(true);
    try {
      const res = await getProvider().mfaEnable({ code: code.trim() });
      setRecoveryCodes(res.recoveryCodes);
      setMfaFlag(true);
      setStep('codes');
      setCode('');
      toast('Two-factor sign-in enabled.', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'That code did not match. Try the latest code from the app.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      await getProvider().mfaDisable({ currentPassword: password, code: code.trim() });
      setMfaFlag(false);
      reset();
      toast('Two-factor sign-in disabled.', 'success');
    } catch (err) {
      toast(getErrorMessage(err, 'Current password or code is incorrect.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      toast('Recovery codes copied.', 'success');
    } catch {
      toast('Copy failed — please write the codes down.', 'error');
    }
  };

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-title" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
        <ShieldCheck size={16} /> Two-Factor Sign-In
        <span
          className="badge"
          style={{ marginLeft: 'auto', background: enabled ? 'var(--accent-glow)' : 'var(--hover-btn)', color: enabled ? 'var(--accent)' : 'var(--text-secondary)' }}
        >
          {enabled ? 'Enabled' : 'Off'}
        </span>
      </div>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '0 0 12px 0' }}>
        Protect patient records with a second step at sign-in: a 6-digit code from an authenticator app
        (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).
      </p>

      {step === 'idle' && !enabled && (
        <button className="btn btn-primary" onClick={startSetup} disabled={busy}>
          <KeyRound size={16} /> {busy ? 'Starting…' : 'Set up two-factor sign-in'}
        </button>
      )}

      {step === 'idle' && enabled && (
        <button className="btn btn-ghost" onClick={() => setStep('disable')}>
          <ShieldOff size={16} /> Disable two-factor sign-in
        </button>
      )}

      {step === 'scan' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
          {qrDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrDataUrl} alt="Scan this QR code with your authenticator app" width={180} height={180} style={{ borderRadius: 8, background: '#fff' }} />
          )}
          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
            <ol style={{ margin: '0 0 12px 18px', padding: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              <li>Scan the QR code with your authenticator app.</li>
              <li>
                Can&apos;t scan? Enter this key manually:{' '}
                <code style={{ wordBreak: 'break-all' }}>{secret}</code>
              </li>
              <li>Type the 6-digit code the app shows.</li>
            </ol>
            <input
              className="form-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              style={{ maxWidth: 180, letterSpacing: '0.2em', marginBottom: 10 }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={confirmSetup} disabled={busy || code.length !== 6}>
                {busy ? 'Verifying…' : 'Verify & enable'}
              </button>
              <button className="btn btn-ghost" onClick={reset} disabled={busy}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'codes' && (
        <div>
          <p style={{ fontSize: '0.85rem', margin: '0 0 8px 0' }}>
            <strong>Save these recovery codes now.</strong> Each code works once if you lose your phone. They will not be shown again.
          </p>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
              gap: 6,
              fontFamily: 'monospace',
              marginBottom: 10,
            }}
          >
            {recoveryCodes.map((c) => (
              <code key={c}>{c}</code>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost" onClick={copyCodes}>
              <Copy size={14} /> Copy
            </button>
            <button className="btn btn-primary" onClick={() => { setRecoveryCodes([]); reset(); }}>
              I have saved them
            </button>
          </div>
        </div>
      )}

      {step === 'disable' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 320 }}>
          <input
            type="password"
            className="form-input"
            placeholder="Current password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <input
            className="form-input"
            placeholder="Authenticator or recovery code"
            autoComplete="one-time-code"
            maxLength={16}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-danger" onClick={disable} disabled={busy || !password || code.trim().length < 6}>
              {busy ? 'Disabling…' : 'Disable'}
            </button>
            <button className="btn btn-ghost" onClick={reset} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
