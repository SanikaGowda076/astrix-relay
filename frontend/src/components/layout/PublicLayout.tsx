import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Header } from './Header';

interface PublicLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
}

export function PublicLayout({ children, pageTitle }: PublicLayoutProps) {
  useEffect(() => {
    document.title = pageTitle
      ? `${pageTitle} — Astrix Relay`
      : 'Astrix Relay — Clinic Appointment Booking';
  }, [pageTitle]);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[6px] focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>
      <Header />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-border bg-surface py-5">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-ink-muted">
          <p>
            Astrix Relay — Clinic scheduling with 15-minute slot holds, OTP verification, and
            calendar sync.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/clinics/smilecare-dental"
              className="hover:text-ink underline-offset-4 hover:underline"
            >
              SmileCare Dental
            </Link>
            <Link
              to="/clinics/harbour-family"
              className="hover:text-ink underline-offset-4 hover:underline"
            >
              Harbour Family Clinic
            </Link>
            <Link to="/demo" className="hover:text-ink underline-offset-4 hover:underline">
              Live Demo
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
