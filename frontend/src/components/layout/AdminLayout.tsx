import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, ExternalLink, LogOut, Menu } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  clearStaffAuth,
  getActiveClinicId,
  getStaffProfile,
  getStaffToken,
  setActiveClinicId,
} from '@/lib/auth';
import { useStaffLogoutMutation, useStaffMeQuery } from '@/hooks/useAdmin';

interface AdminLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export function AdminLayout({ children, title, subtitle }: AdminLayoutProps) {
  const navigate = useNavigate();
  const hasToken = Boolean(getStaffToken());
  const meQuery = useStaffMeQuery(hasToken);
  const logoutMutation = useStaffLogoutMutation();

  const storedProfile = getStaffProfile();
  const profile = meQuery.data || storedProfile;

  const [activeClinic, setActiveClinic] = useState<string>(() => getActiveClinicId() || '');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    document.title = `${title} — Astrix Admin`;
  }, [title]);

  useEffect(() => {
    if (!hasToken) {
      navigate('/admin/login', { replace: true });
      return;
    }
    if (meQuery.isError) {
      clearStaffAuth();
      navigate('/admin/login', { replace: true });
    }
  }, [hasToken, meQuery.isError, navigate]);

  useEffect(() => {
    if (!profile) return;
    const ids = Object.keys(profile.memberships || {});
    if (ids.length > 0 && (!activeClinic || !profile.memberships[activeClinic])) {
      setActiveClinic(ids[0]);
      setActiveClinicId(ids[0]);
    }
  }, [profile, activeClinic]);

  const handleClinicChange = (clinicId: string) => {
    setActiveClinic(clinicId);
    setActiveClinicId(clinicId);
    window.dispatchEvent(new CustomEvent('astrix:clinic-changed', { detail: clinicId }));
  };

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch {
      // stateless logout fallback
    }
    clearStaffAuth();
    navigate('/admin/login');
  };

  if (!hasToken || (meQuery.isLoading && !storedProfile)) {
    return (
      <div className="min-h-screen bg-canvas p-6 space-y-4">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const membershipEntries = Object.entries(profile?.memberships || {});

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[6px] focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <Sidebar
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border bg-surface px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-[6px] border border-border-strong bg-surface text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif text-base font-semibold text-ink truncate">{title}</h1>
              {subtitle && (
                <p className="text-[11px] text-ink-muted truncate hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {membershipEntries.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-[6px] border border-border bg-canvas px-2 py-1 text-xs">
                <Building2 className="w-3.5 h-3.5 text-accent shrink-0" />
                <select
                  aria-label="Active clinic"
                  value={activeClinic}
                  onChange={(e) => handleClinicChange(e.target.value)}
                  className="bg-transparent font-medium text-ink focus:outline-none font-mono text-[11px] max-w-[110px] sm:max-w-none"
                >
                  {membershipEntries.map(([cid, role]) => (
                    <option key={cid} value={cid}>
                      {cid.slice(0, 8)}... ({role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <span>Public</span>
              <ExternalLink className="w-3 h-3" />
            </Link>

            <span className="hidden md:inline text-xs font-medium text-ink">
              {profile?.email || 'Staff'}
            </span>

            <Button
              variant="ghost"
              size="sm"
              loading={logoutMutation.isPending}
              onClick={handleLogout}
              iconLeft={<LogOut className="w-3.5 h-3.5" />}
            >
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </header>

        <main id="admin-main" className="flex-1 p-4 sm:p-6 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
