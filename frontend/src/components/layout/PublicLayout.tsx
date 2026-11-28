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
    <div className="relative min-h-screen flex flex-col text-ink">
      {/* Decorative fixed wave layers behind all content */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Top-right corner layered wave */}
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

        {/* Bottom layered teal/sky waves */}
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
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>
      <Header />
      <main id="main-content" className="relative z-10 flex-1">
        {children}
      </main>
      <footer className="relative z-10 border-t border-white/15 bg-footer-gradient py-5 text-[#DCEEF5]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <p>
            Astrix Relay — Clinic scheduling with 15-minute slot holds, OTP verification, and
            calendar sync.
          </p>
          <div className="flex flex-wrap items-center gap-4 text-white">
            <Link
              to="/clinics/smilecare-dental"
              className="hover:text-[#DCEEF5] underline-offset-4 hover:underline"
            >
              SmileCare Dental
            </Link>
            <Link
              to="/clinics/harbour-family"
              className="hover:text-[#DCEEF5] underline-offset-4 hover:underline"
            >
              Harbour Family Clinic
            </Link>
            <Link to="/demo" className="hover:text-[#DCEEF5] underline-offset-4 hover:underline">
              Live Demo
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
