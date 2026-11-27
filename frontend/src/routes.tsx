import React, { Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { Landing } from '@/pages/Landing';
import { Book } from '@/pages/Book';
import { Skeleton } from '@/components/ui/Skeleton';

const ClinicPublic = React.lazy(() =>
  import('@/pages/ClinicPublic').then((m) => ({ default: m.ClinicPublic })),
);
const Confirmation = React.lazy(() =>
  import('@/pages/Confirmation').then((m) => ({ default: m.Confirmation })),
);
const MyAppointments = React.lazy(() =>
  import('@/pages/MyAppointments').then((m) => ({ default: m.MyAppointments })),
);
const Simulator = React.lazy(() =>
  import('@/pages/demo/Simulator').then((m) => ({ default: m.Simulator })),
);
const Login = React.lazy(() =>
  import('@/pages/admin/Login').then((m) => ({ default: m.Login })),
);
const Dashboard = React.lazy(() =>
  import('@/pages/admin/Dashboard').then((m) => ({ default: m.Dashboard })),
);
const Appointments = React.lazy(() =>
  import('@/pages/admin/Appointments').then((m) => ({ default: m.Appointments })),
);
const Schedules = React.lazy(() =>
  import('@/pages/admin/Schedules').then((m) => ({ default: m.Schedules })),
);
const Connectors = React.lazy(() =>
  import('@/pages/admin/Connectors').then((m) => ({ default: m.Connectors })),
);
const Jobs = React.lazy(() =>
  import('@/pages/admin/Jobs').then((m) => ({ default: m.Jobs })),
);
const AuditLog = React.lazy(() =>
  import('@/pages/admin/AuditLog').then((m) => ({ default: m.AuditLog })),
);
const RescueLoop = React.lazy(() =>
  import('@/pages/admin/RescueLoop').then((m) => ({ default: m.RescueLoop })),
);
const NotFound = React.lazy(() =>
  import('@/pages/NotFound').then((m) => ({ default: m.NotFound })),
);

function RouteFallback() {
  return (
    <div className="min-h-screen bg-canvas p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-44 w-full" />
      </div>
    </div>
  );
}

function lazyRoute(element: React.ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/clinics/:slug', element: lazyRoute(<ClinicPublic />) },
  { path: '/book/:clinicSlug', element: <Book /> },
  { path: '/confirmation/:publicId', element: lazyRoute(<Confirmation />) },
  { path: '/appointments', element: lazyRoute(<MyAppointments />) },
  { path: '/demo', element: lazyRoute(<Simulator />) },
  { path: '/admin/login', element: lazyRoute(<Login />) },
  { path: '/admin', element: lazyRoute(<Dashboard />) },
  { path: '/admin/appointments', element: lazyRoute(<Appointments />) },
  { path: '/admin/schedules', element: lazyRoute(<Schedules />) },
  { path: '/admin/connectors', element: lazyRoute(<Connectors />) },
  { path: '/admin/jobs', element: lazyRoute(<Jobs />) },
  { path: '/admin/audit-log', element: lazyRoute(<AuditLog />) },
  { path: '/admin/rescue-loop', element: lazyRoute(<RescueLoop />) },
  { path: '*', element: lazyRoute(<NotFound />) },
]);
