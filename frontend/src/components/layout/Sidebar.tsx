import { NavLink } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  LayoutDashboard,
  LifeBuoy,
  Plug,
  ScrollText,
  ServerCog,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/appointments', label: 'Appointments', icon: CalendarDays },
  { to: '/admin/schedules', label: 'Schedules', icon: Clock },
  { to: '/admin/rescue-loop', label: 'Rescue Loop', icon: LifeBuoy },
  { to: '/admin/connectors', label: 'Connectors', icon: Plug },
  { to: '/admin/jobs', label: 'Jobs', icon: ServerCog },
  { to: '/admin/audit-log', label: 'Audit Log', icon: ScrollText },
];

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-surface backdrop-blur-[12px]">
      <div className="h-14 px-4 border-b border-divider flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-7 w-7 rounded-[10px] btn-primary-gradient text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-serif text-sm font-semibold text-ink leading-none truncate">
              Astrix Admin
            </p>
            <p className="text-[11px] text-ink-subtle mt-0.5 truncate">Clinic Operations</p>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden p-1 rounded-[14px] text-ink-muted hover:text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav aria-label="Admin navigation" className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-[14px] px-2.5 py-2 text-xs font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isActive
                    ? 'bg-accent-soft text-accent border border-accent-border'
                    : 'text-ink-muted hover:text-ink hover:bg-white/60 border border-transparent',
                )
              }
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-divider">
        <div className="rounded-[14px] border border-border bg-white/55 p-2.5 text-[11px] text-ink-muted space-y-1">
          <p className="font-medium text-ink">Your clinic&apos;s data only</p>
          <p className="leading-relaxed">
            You only see data for the clinic you are signed in to.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="relative z-10 hidden lg:flex w-60 shrink-0 border-r border-border flex-col">
        {navContent}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-ink/40"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile?.();
          }}
        >
          <aside className="w-64 max-w-[80vw] h-full border-r border-border bg-surface">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
