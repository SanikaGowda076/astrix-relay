import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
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
import type { ClinicPublicResponse } from '@/types/api';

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

  const queryClient = useQueryClient();
  const [activeClinic, setActiveClinic] = useState<string>(() => getActiveClinicId() || '');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const clinicNameById = useMemo(() => {
    const map = new Map<string, string>();
    const cached = queryClient.getQueriesData<ClinicPublicResponse>({
      queryKey: ['clinics'],
    });
    for (const [, data] of cached) {
      if (data && typeof data === 'object' && 'id' in data && 'name' in data && data.id && data.name) {
        map.set(data.id, data.name);
      }
    }
    return map;
  }, [queryClient, profile]);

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
      <div className="min-h-screen p-6 space-y-4">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const membershipEntries = Object.entries(profile?.memberships || {});

  return (
    <div className="relative min-h-screen flex text-ink">
      {/* Decorative fixed wave layers behind admin content */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <svg
          viewBox="0 0 720 340"
          preserveAspectRatio="none"
          className="absolute top-0 right-0 w-[68vw] max-w-[780px] h-64 sm:h-80"
        >
          <path
            d="M140,0 C260,120 460,80 720,190 L720,0 Z"
            fill="#7CC4D8"
            fillOpacity="0.20"
          />
          <path
            d="M310,0 C420,90 560,65 720,130 L720,0 Z"
            fill="#0E7490"
            fillOpacity="0.14"
          />
        </svg>
        <svg
          viewBox="0 0 1440 280"
          preserveAspectRatio="none"
          className="absolute bottom-0 inset-x-0 w-full h-44 sm:h-64"
        >
          <path
            d="M0,155 C260,240 520,85 840,150 C1120,205 1280,105 1440,130 L1440,280 L0,280 Z"
            fill="#7CC4D8"
            fillOpacity="0.20"
          />
          <path
            d="M0,195 C340,125 660,255 1020,175 C1210,132 1340,165 1440,195 L1440,280 L0,280 Z"
            fill="#0E7490"
            fillOpacity="0.16"
          />
        </svg>
      </div>

      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <Sidebar
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border bg-surface backdrop-blur-[12px] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-full border border-accent-border bg-surface text-ink hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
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
              <div className="flex items-center gap-1.5 rounded-[14px] glass-input px-2.5 py-1 text-xs">
                <Building2 className="w-3.5 h-3.5 text-accent shrink-0" />
                <select
                  aria-label="Active clinic"
                  title={activeClinic || undefined}
                  value={activeClinic}
                  onChange={(e) => handleClinicChange(e.target.value)}
                  className={`bg-transparent font-medium text-ink focus:outline-none max-w-[150px] sm:max-w-none ${
                    clinicNameById.has(activeClinic) ? 'text-xs' : 'font-mono text-[11px]'
                  }`}
                >
                  {membershipEntries.map(([cid, role]) => {
                    const cachedName = clinicNameById.get(cid);
                    const roleLabel = role ? role.charAt(0).toUpperCase() + role.slice(1) : role;
                    return (
                      <option key={cid} value={cid} title={cid}>
                        {cachedName ? `${cachedName} (${roleLabel})` : `${cid.slice(0, 8)}... (${role})`}
                      </option>
                    );
                  })}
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
