import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { CalendarCheck2, FlaskConical, Lock, Menu, ShieldCheck, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80',
      isActive
        ? 'bg-white/20 text-white border border-white/35 backdrop-blur-sm'
        : 'text-white/85 hover:text-white hover:bg-white/10 border border-transparent',
    );

  return (
    <header className="sticky top-0 z-30 border-b border-white/15 bg-header-gradient text-white shadow-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 shrink-0"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/15 text-white border border-white/25 backdrop-blur-sm">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="font-serif text-base font-semibold tracking-tight text-white">
            Astrix Relay
          </span>
        </Link>

        {/* Desktop nav */}
        <nav aria-label="Primary navigation" className="hidden sm:flex items-center gap-1.5">
          <NavLink to="/clinics/smilecare-dental" className={navLinkClass}>
            Clinics
          </NavLink>
          <NavLink to="/book/smilecare-dental" className={navLinkClass}>
            Book
          </NavLink>
          <NavLink to="/appointments" className={navLinkClass}>
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck2 className="h-3.5 w-3.5" />
              <span>My Appointments</span>
            </span>
          </NavLink>
          <NavLink to="/demo" className={navLinkClass}>
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Demo</span>
            </span>
          </NavLink>
          <NavLink
            to="/admin/login"
            className={({ isActive }) =>
              cn(
                'ml-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80',
                isActive
                  ? 'border-white bg-white/25 text-white'
                  : 'border-white/55 bg-transparent text-white hover:bg-white/15',
              )
            }
          >
            <Lock className="h-3 w-3" />
            <span>Staff</span>
          </NavLink>
        </nav>

        {/* Mobile 375px toggle */}
        <div className="flex sm:hidden items-center gap-1.5">
          <Link
            to="/book/smilecare-dental"
            className="rounded-full bg-white/20 border border-white/30 px-3 py-1.5 text-xs font-medium text-white"
          >
            Book
          </Link>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-full border border-white/50 bg-transparent text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden border-t border-white/15 bg-header-gradient px-4 py-3 flex flex-col gap-1.5"
        >
          <NavLink
            to="/clinics/smilecare-dental"
            onClick={() => setMobileOpen(false)}
            className={navLinkClass}
          >
            Clinics
          </NavLink>
          <NavLink
            to="/book/smilecare-dental"
            onClick={() => setMobileOpen(false)}
            className={navLinkClass}
          >
            Book Appointment
          </NavLink>
          <NavLink
            to="/appointments"
            onClick={() => setMobileOpen(false)}
            className={navLinkClass}
          >
            My Appointments
          </NavLink>
          <NavLink
            to="/demo"
            onClick={() => setMobileOpen(false)}
            className={navLinkClass}
          >
            Live Demo Simulator
          </NavLink>
          <NavLink
            to="/admin/login"
            onClick={() => setMobileOpen(false)}
            className={navLinkClass}
          >
            Staff Sign In
          </NavLink>
        </nav>
      )}
    </header>
  );
}
