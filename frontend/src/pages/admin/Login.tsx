import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Lock, Mail, ShieldCheck } from 'lucide-react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useStaffLoginMutation } from '@/hooks/useAdmin';
import { setStaffAuth } from '@/lib/auth';

export function Login() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const loginMutation = useStaffLoginMutation();

  const [email, setEmail] = useState('admin@smilecare.com');
  const [password, setPassword] = useState('SmileCareAdmin2026!');
  const [showDemoCreds, setShowDemoCreds] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await loginMutation.mutateAsync({ email, password });
      setStaffAuth(res.access_token, {
        staff_id: res.staff_id,
        email: res.email,
        memberships: res.memberships,
      });
      pushToast({ title: 'Signed in to Clinic Operations', tone: 'success' });
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password');
    }
  };

  return (
    <PublicLayout pageTitle="Staff Sign In">
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-[12px] border border-border bg-surface p-6 space-y-5 shadow-card">
          <div className="space-y-1.5">
            <div className="h-9 w-9 rounded-[6px] border border-accent-border bg-accent-soft text-accent flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h1 className="font-serif text-xl font-semibold text-ink">Clinic Staff Sign In</h1>
            <p className="text-xs text-ink-muted">
              Role-scoped JWT authentication bound to your verified clinic memberships.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              type="email"
              label="Staff Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftAddon={<Mail className="w-3.5 h-3.5" />}
              required
            />

            <Input
              type="password"
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftAddon={<Lock className="w-3.5 h-3.5" />}
              required
            />

            {error && (
              <p
                role="alert"
                className="rounded-[6px] border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger"
              >
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" size="lg" loading={loginMutation.isPending}>
              Sign In
            </Button>
          </form>

          <div className="rounded-[6px] border border-border bg-canvas text-xs">
            <button
              type="button"
              aria-expanded={showDemoCreds}
              onClick={() => setShowDemoCreds((prev) => !prev)}
              className="w-full px-3 py-2.5 flex items-center justify-between text-left font-medium text-ink hover:bg-surface-muted/60 rounded-[6px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span>Demo credentials</span>
              {showDemoCreds ? (
                <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-ink-muted" />
              )}
            </button>
            {showDemoCreds && (
              <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setEmail('admin@smilecare.com');
                    setPassword('SmileCareAdmin2026!');
                  }}
                  className="w-full text-left rounded-[6px] border border-border bg-surface px-2.5 py-1.5 hover:border-border-strong transition-colors"
                >
                  <span className="font-medium text-ink">SmileCare Owner:</span>{' '}
                  <span className="font-mono text-ink-muted">admin@smilecare.com</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('admin@harbourclinic.com');
                    setPassword('HarbourAdmin2026!');
                  }}
                  className="w-full text-left rounded-[6px] border border-border bg-surface px-2.5 py-1.5 hover:border-border-strong transition-colors"
                >
                  <span className="font-medium text-ink">Harbour Admin:</span>{' '}
                  <span className="font-mono text-ink-muted">admin@harbourclinic.com</span>
                </button>
              </div>
            )}
          </div>

          <div className="text-center text-xs">
            <Link to="/" className="text-ink-muted hover:text-ink underline underline-offset-4">
              Return to clinic directory
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
