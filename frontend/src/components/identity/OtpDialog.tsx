import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, KeyRound, Loader2, Lock, Phone, ShieldCheck, User } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { useOtp } from '@/hooks/useOtp';

interface OtpDialogProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  initialMobile?: string | null;
  initialName?: string | null;
  onVerified: () => Promise<void> | void;
}

const CODE_LENGTH = 6;

function formatMinutesSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatDestinationLabel(destination: string | undefined, rawMobile: string): string {
  const cleanMobile = rawMobile.trim();
  const ccMatch = cleanMobile.match(/^(\+\d{1,3})/);
  const cc = ccMatch ? ccMatch[1] : '';
  const digitsFromDest = (destination || '').replace(/\D/g, '');
  const digitsFromMobile = cleanMobile.replace(/\D/g, '');
  const last4 = digitsFromDest.slice(-4) || digitsFromMobile.slice(-4);
  if (last4.length === 4) {
    return cc ? `${cc} ******${last4}` : `******${last4}`;
  }
  return destination || cleanMobile;
}

function getFriendlyRequestError(err: unknown): string {
  if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
    return 'Please wait a moment before requesting another code.';
  }
  return "We couldn't send a verification code right now. Please check your mobile number and try again.";
}

function getFriendlyVerifyError(err: unknown): {
  message: string;
  kind: 'invalid' | 'expired' | 'locked';
} {
  if (err instanceof ApiError) {
    if (err.code === 'OTP_ATTEMPTS_EXCEEDED') {
      return {
        kind: 'locked',
        message: 'Too many incorrect attempts. Please wait a moment or request a new code.',
      };
    }
    if (err.code === 'OTP_EXPIRED') {
      return {
        kind: 'expired',
        message: 'That code has expired. Please request a new code.',
      };
    }
  }
  return {
    kind: 'invalid',
    message: 'That code is incorrect. Please try again.',
  };
}

function secondsRemaining(untilMs: number | null): number {
  if (!untilMs) return 0;
  return Math.max(0, Math.ceil((untilMs - Date.now()) / 1000));
}

interface OtpTimerRowProps {
  expiresAtMs: number | null;
  cooldownUntilMs: number | null;
  expired: boolean;
  requesting: boolean;
  onExpire: () => void;
  onResend: () => void;
}

const OtpTimerRow = React.memo(function OtpTimerRow({
  expiresAtMs,
  cooldownUntilMs,
  expired,
  requesting,
  onExpire,
  onResend,
}: OtpTimerRowProps) {
  const [expirySecs, setExpirySecs] = useState<number>(() => secondsRemaining(expiresAtMs));
  const [cooldownSecs, setCooldownSecs] = useState<number>(() => secondsRemaining(cooldownUntilMs));
  const notifiedExpireRef = useRef(false);

  useEffect(() => {
    notifiedExpireRef.current = false;
    setExpirySecs(secondsRemaining(expiresAtMs));
    setCooldownSecs(secondsRemaining(cooldownUntilMs));

    if (!expiresAtMs && !cooldownUntilMs) return;

    const tick = () => {
      const nextExp = secondsRemaining(expiresAtMs);
      const nextCooldown = secondsRemaining(cooldownUntilMs);
      setExpirySecs((prev) => (prev === nextExp ? prev : nextExp));
      setCooldownSecs((prev) => (prev === nextCooldown ? prev : nextCooldown));

      if (expiresAtMs && nextExp <= 0 && !notifiedExpireRef.current) {
        notifiedExpireRef.current = true;
        onExpire();
      }
      if (nextExp <= 0 && nextCooldown <= 0) {
        window.clearInterval(timer);
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAtMs, cooldownUntilMs, onExpire]);

  if (expired || (expiresAtMs !== null && expirySecs <= 0)) {
    return (
      <p className="text-xs font-medium text-warning">
        Code expired
      </p>
    );
  }

  return (
    <div className="text-xs text-ink-muted flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {expiresAtMs !== null && (
        <span>
          Code valid for <span className="font-medium text-ink">{formatMinutesSeconds(expirySecs)}</span>
        </span>
      )}
      <span aria-hidden="true">·</span>
      {cooldownSecs > 0 ? (
        <span>Resend in {cooldownSecs}s</span>
      ) : (
        <button
          type="button"
          disabled={requesting}
          onClick={onResend}
          className="font-medium text-accent hover:underline underline-offset-2 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-[4px]"
        >
          {requesting ? 'Sending...' : 'Resend code'}
        </button>
      )}
    </div>
  );
});

interface OtpDigitGridProps {
  digits: string[];
  disabled: boolean;
  hasError: boolean;
  shaking: boolean;
  inputRefs: React.MutableRefObject<Array<HTMLInputElement | null>>;
  onDigitChange: (index: number, value: string) => void;
  onKeyDown: (index: number, e: React.KeyboardEvent<HTMLInputElement>) => void;
  onPaste: (e: React.ClipboardEvent<HTMLInputElement>) => void;
}

const OtpDigitGrid = React.memo(function OtpDigitGrid({
  digits,
  disabled,
  hasError,
  shaking,
  inputRefs,
  onDigitChange,
  onKeyDown,
  onPaste,
}: OtpDigitGridProps) {
  return (
    <div
      className={cn(
        'grid grid-cols-6 gap-1.5 sm:gap-2',
        shaking && 'animate-[otp-shake_0.35s_ease-in-out]',
      )}
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={idx === 0 ? CODE_LENGTH : 1}
          disabled={disabled}
          aria-label={`OTP digit ${idx + 1}`}
          value={digit}
          onChange={(e) => onDigitChange(idx, e.target.value)}
          onKeyDown={(e) => onKeyDown(idx, e)}
          onPaste={onPaste}
          className={cn(
            'min-w-[44px] min-h-[44px] h-12 w-full rounded-[6px] border text-center font-mono text-lg font-semibold transition-colors',
            'focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25',
            'disabled:bg-surface-muted disabled:text-ink-subtle disabled:cursor-not-allowed',
            hasError
              ? 'border-danger bg-danger-soft/40 text-ink'
              : 'border-border-strong bg-surface text-ink',
          )}
        />
      ))}
    </div>
  );
});

export function OtpDialog({
  open,
  onClose,
  sessionId,
  initialMobile,
  initialName,
  onVerified,
}: OtpDialogProps) {
  const [mobile, setMobile] = useState(initialMobile || '+919876500001');
  const [name, setName] = useState(initialName || '');
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [lockedOut, setLockedOut] = useState(false);
  const [expiredError, setExpiredError] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verifiedTick, setVerifiedTick] = useState(false);
  const [shaking, setShaking] = useState(false);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digitsRef = useRef<string[]>(digits);
  digitsRef.current = digits;
  const verifyInFlightRef = useRef(false);
  const shakeTimerRef = useRef<number | null>(null);

  const {
    challenge,
    cooldownUntilMs,
    expiresAtMs,
    requesting,
    verifying,
    requestOtp,
    verifyOtp,
  } = useOtp(sessionId);

  const focusBox = useCallback((index: number) => {
    window.requestAnimationFrame(() => {
      inputRefs.current[index]?.focus();
      inputRefs.current[index]?.select();
    });
  }, []);

  const triggerShake = useCallback(() => {
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    setShaking(false);
    window.requestAnimationFrame(() => {
      setShaking(true);
      shakeTimerRef.current = window.setTimeout(() => setShaking(false), 380);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    if (initialMobile) setMobile(initialMobile);
    if (initialName) setName(initialName);
    setVerifiedTick(false);
    verifyInFlightRef.current = false;
    if (step === 'verify') {
      focusBox(0);
    }
  }, [open, initialMobile, initialName, step, focusBox]);

  const codeValue = digits.join('');

  const resetCodeBoxes = useCallback(() => {
    setDigits(Array(CODE_LENGTH).fill(''));
    focusBox(0);
  }, [focusBox]);

  const submitOtpCode = useCallback(
    async (codeToVerify: string) => {
      if (verifyInFlightRef.current || lockedOut || expiredError) return;
      if (codeToVerify.length !== CODE_LENGTH) {
        setLocalError('Please enter all 6 digits.');
        triggerShake();
        return;
      }

      verifyInFlightRef.current = true;
      setIsSubmitting(true);
      setLocalError(null);

      try {
        const res = await verifyOtp(codeToVerify);
        if (res.verified) {
          setVerifiedTick(true);
          await onVerified();
          onClose();
        }
      } catch (err) {
        const mapped = getFriendlyVerifyError(err);
        setLocalError(mapped.message);
        if (mapped.kind === 'locked') {
          setLockedOut(true);
        } else if (mapped.kind === 'expired') {
          setExpiredError(true);
        }
        resetCodeBoxes();
        triggerShake();
      } finally {
        verifyInFlightRef.current = false;
        setIsSubmitting(false);
      }
    },
    [
      expiredError,
      lockedOut,
      onClose,
      onVerified,
      resetCodeBoxes,
      triggerShake,
      verifyOtp,
    ],
  );

  const handleRequestOtp = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!mobile.trim()) {
        setLocalError('Please enter your mobile number.');
        return;
      }
      setLocalError(null);
      try {
        await requestOtp(mobile.trim(), name.trim() || undefined);
        setLockedOut(false);
        setExpiredError(false);
        setVerifiedTick(false);
        setDigits(Array(CODE_LENGTH).fill(''));
        setStep('verify');
        focusBox(0);
      } catch (err) {
        setLocalError(getFriendlyRequestError(err));
        if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
          setStep('verify');
        }
      }
    },
    [focusBox, mobile, name, requestOtp],
  );

  const handleDigitChange = useCallback(
    (index: number, raw: string) => {
      if (lockedOut || verifyInFlightRef.current) return;
      const onlyDigits = raw.replace(/\D/g, '');
      setLocalError(null);

      const next = [...digitsRef.current];
      if (!onlyDigits) {
        next[index] = '';
        setDigits(next);
        return;
      }

      if (onlyDigits.length > 1) {
        const clipped = onlyDigits.slice(0, CODE_LENGTH);
        for (let i = 0; i < clipped.length && index + i < CODE_LENGTH; i++) {
          next[index + i] = clipped[i];
        }
        setDigits(next);
        const joined = next.join('');
        if (joined.length === CODE_LENGTH && next.every(Boolean)) {
          void submitOtpCode(joined);
        } else {
          focusBox(Math.min(CODE_LENGTH - 1, index + clipped.length));
        }
        return;
      }

      next[index] = onlyDigits;
      setDigits(next);
      const joined = next.join('');
      if (joined.length === CODE_LENGTH && next.every(Boolean)) {
        void submitOtpCode(joined);
      } else if (index < CODE_LENGTH - 1) {
        focusBox(index + 1);
      }
    },
    [focusBox, lockedOut, submitOtpCode],
  );

  const handleKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace') {
        if (!digits[index] && index > 0) {
          e.preventDefault();
          setDigits((prev) => {
            const next = [...prev];
            next[index - 1] = '';
            return next;
          });
          focusBox(index - 1);
        }
      } else if (e.key === 'ArrowLeft' && index > 0) {
        e.preventDefault();
        focusBox(index - 1);
      } else if (e.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
        e.preventDefault();
        focusBox(index + 1);
      }
    },
    [digits, focusBox],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      if (lockedOut || verifyInFlightRef.current) return;
      const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, CODE_LENGTH);
      if (!pasted) return;
      setLocalError(null);
      const next = Array(CODE_LENGTH).fill('');
      for (let i = 0; i < pasted.length; i++) {
        next[i] = pasted[i];
      }
      setDigits(next);
      if (pasted.length === CODE_LENGTH) {
        void submitOtpCode(pasted);
      } else {
        focusBox(Math.min(CODE_LENGTH - 1, pasted.length));
      }
    },
    [focusBox, lockedOut, submitOtpCode],
  );

  const handleAutofillDemo = useCallback(
    (demoCode: string) => {
      if (verifyInFlightRef.current || lockedOut || expiredError) return;
      const clean = demoCode.replace(/\D/g, '').slice(0, CODE_LENGTH);
      if (!clean) return;
      setLocalError(null);
      const next = Array(CODE_LENGTH).fill('');
      for (let i = 0; i < clean.length; i++) {
        next[i] = clean[i];
      }
      setDigits(next);
      if (clean.length === CODE_LENGTH) {
        void submitOtpCode(clean);
      } else {
        focusBox(CODE_LENGTH - 1);
      }
    },
    [expiredError, focusBox, lockedOut, submitOtpCode],
  );

  const handleVerifyFormSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void submitOtpCode(codeValue);
    },
    [codeValue, submitOtpCode],
  );

  const handleExpire = useCallback(() => {
    setExpiredError(true);
  }, []);

  const handleResendClick = useCallback(() => {
    void handleRequestOtp();
  }, [handleRequestOtp]);

  const busyVerify = isSubmitting || verifying;
  const maskedDest = formatDestinationLabel(challenge?.destination, mobile);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Verify Patient Identity"
      subtitle="Verify your mobile number before creating your payment order."
      size="sm"
    >
      <style>{`
        @keyframes otp-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
      `}</style>

      {step === 'request' ? (
        <form onSubmit={handleRequestOtp} className="space-y-4">
          <div className="rounded-[6px] border border-accent-border bg-accent-soft p-3 flex items-start gap-2.5 text-xs text-ink">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-accent" />
            <p className="text-ink-muted leading-relaxed">
              Your temporary slot hold remains locked while you verify your mobile number.
            </p>
          </div>

          <Input
            label="Full Name"
            placeholder="e.g. Rohit Mehta"
            value={name}
            onChange={(e) => setName(e.target.value)}
            leftAddon={<User className="w-3.5 h-3.5" />}
          />

          <Input
            label="Mobile Number"
            placeholder="+919876500001"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            leftAddon={<Phone className="w-3.5 h-3.5" />}
            hint="Include country code, e.g. +919876500001"
            required
          />

          {localError && (
            <p
              role="alert"
              className="rounded-[6px] border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger"
            >
              {localError}
            </p>
          )}

          <div className="space-y-2 pt-1">
            <Button type="submit" size="lg" className="w-full" loading={requesting}>
              Send 6-Digit OTP
            </Button>
            <div className="text-center">
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-ink-muted hover:text-ink py-1 px-2"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyFormSubmit} className="space-y-4">
          <p className="text-xs text-ink-muted">
            We sent a 6-digit code to{' '}
            <span className="font-medium text-ink">{maskedDest}</span>
          </p>

          {challenge?._debug_demo_otp && (
            <div className="rounded-[6px] border border-accent-border bg-accent-soft p-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-ink min-w-0">
                <Badge tone="accent">Demo mode</Badge>
                <strong className="font-mono tracking-wider text-ink">
                  {challenge._debug_demo_otp}
                </strong>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busyVerify || lockedOut || expiredError}
                onClick={() => handleAutofillDemo(challenge._debug_demo_otp || '')}
              >
                Autofill
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-ink">
              <KeyRound className="w-3.5 h-3.5 text-accent" />
              <span>Enter 6-digit code</span>
            </label>

            <OtpDigitGrid
              digits={digits}
              disabled={lockedOut || busyVerify || verifiedTick}
              hasError={Boolean(localError)}
              shaking={shaking}
              inputRefs={inputRefs}
              onDigitChange={handleDigitChange}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
            />

            <OtpTimerRow
              expiresAtMs={expiresAtMs}
              cooldownUntilMs={cooldownUntilMs}
              expired={expiredError}
              requesting={requesting}
              onExpire={handleExpire}
              onResend={handleResendClick}
            />
          </div>

          {lockedOut && (
            <div
              role="alert"
              className="rounded-[6px] border border-danger-border bg-danger-soft p-3 flex items-start gap-2 text-xs text-danger"
            >
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{localError || 'Too many incorrect attempts. Please request a new code.'}</span>
            </div>
          )}

          {localError && !lockedOut && (
            <p role="alert" className="text-xs font-medium text-danger">
              {localError}
            </p>
          )}

          <div className="space-y-2 pt-1">
            {expiredError ? (
              <div className="space-y-2">
                <Button
                  type="button"
                  size="lg"
                  variant="primary"
                  className="w-full"
                  loading={requesting}
                  onClick={handleResendClick}
                >
                  Resend code
                </Button>
                <Button
                  type="submit"
                  size="md"
                  variant="outline"
                  className="w-full"
                  disabled
                >
                  Verify &amp; Continue
                </Button>
              </div>
            ) : (
              <Button
                type="submit"
                size="lg"
                variant="primary"
                className="w-full"
                disabled={
                  lockedOut ||
                  expiredError ||
                  busyVerify ||
                  verifiedTick ||
                  codeValue.length !== CODE_LENGTH
                }
              >
                {verifiedTick ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Verified</span>
                  </span>
                ) : busyVerify ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </span>
                ) : (
                  'Verify & Continue'
                )}
              </Button>
            )}

            <div className="flex items-center justify-between text-xs pt-0.5">
              <button
                type="button"
                disabled={busyVerify || verifiedTick}
                onClick={() => {
                  setStep('request');
                  setLockedOut(false);
                  setExpiredError(false);
                  setLocalError(null);
                }}
                className="text-ink-muted hover:text-ink py-1 disabled:opacity-45"
              >
                Change number
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-ink-muted hover:text-ink py-1"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
