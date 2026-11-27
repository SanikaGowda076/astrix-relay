import { Link } from 'react-router-dom';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Button } from '@/components/ui/Button';

export function NotFound() {
  return (
    <PublicLayout pageTitle="Page Not Found">
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <p className="font-mono text-xs font-semibold text-accent">404</p>
        <h1 className="font-serif text-2xl font-semibold text-ink">Page not found</h1>
        <p className="text-sm text-ink-muted">
          Check the address or return to the clinic directory to book or manage an appointment.
        </p>
        <div className="pt-1">
          <Link to="/">
            <Button>Back to Clinics</Button>
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
