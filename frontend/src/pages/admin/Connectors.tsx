import { useMemo, useState } from 'react';
import { Activity, ArrowUpDown, Plug } from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge, statusTone } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { useAuditEventsQuery, useTestConnectorMutation } from '@/hooks/useAdmin';
import { getActiveClinicId } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import type { ConnectorTestResponse } from '@/types/api';

interface ConnectorRow {
  id: string;
  name: string;
  connectorType: 'google_calendar' | 'mock_clinic';
  authMode: string;
  status: string;
  lastCheckedAt: string | null;
}

type SortKey = 'name' | 'connectorType' | 'status';

export function Connectors() {
  const { pushToast } = useToast();
  const clinicId = getActiveClinicId() || '';
  const auditQuery = useAuditEventsQuery(clinicId);
  const testMutation = useTestConnectorMutation();

  const [connectorId, setConnectorId] = useState('');
  const [lastResult, setLastResult] = useState<ConnectorTestResponse | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);

  const connectorRows: ConnectorRow[] = useMemo(() => {
    const events = auditQuery.data || [];
    const clinicFail = events.some((e) =>
      (e.details || '').toLowerCase().includes('connector') ||
      e.event_type.includes('UNCERTAIN'),
    );

    const rows: ConnectorRow[] = [
      {
        id: 'mock_clinic_adapter',
        name: 'Mock Clinic REST EMR',
        connectorType: 'mock_clinic',
        authMode: 'API Key (MOCK_CLINIC_API_KEY)',
        status: lastResult ? lastResult.status.toUpperCase() : clinicFail ? 'UNCERTAIN' : 'CONFIGURED',
        lastCheckedAt: lastResult ? new Date().toISOString() : null,
      },
      {
        id: 'google_calendar_oauth',
        name: 'Google Calendar OAuth2',
        connectorType: 'google_calendar',
        authMode: 'Encrypted Fernet Token',
        status: 'STANDBY',
        lastCheckedAt: null,
      },
    ];

    rows.sort((a, b) => {
      const cmp = a[sortKey].localeCompare(b[sortKey]);
      return sortAsc ? cmp : -cmp;
    });
    return rows;
  }, [auditQuery.data, lastResult, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleTest = async () => {
    if (!connectorId.trim()) {
      pushToast({ title: 'Enter a connector configuration UUID', tone: 'warning' });
      return;
    }
    const res = await testMutation.mutateAsync(connectorId.trim());
    setLastResult(res);
    pushToast({ title: `Connector status: ${res.status}`, tone: 'success' });
  };

  return (
    <AdminLayout
      title="Clinic Connectors"
      subtitle="Google Calendar & Mock Clinic EMR connection status and health verification"
    >
      <div className="space-y-5">
        <div className="rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Plug className="w-4 h-4 text-accent" />
              <div>
                <h2 className="font-serif text-base font-semibold text-ink">
                  Connector Health Probe
                </h2>
                <p className="text-xs text-ink-muted">
                  Run <code className="font-mono">POST /admin/connectors/&#123;connector_id&#125;/test</code>{' '}
                  to verify live adapter health.
                </p>
              </div>
            </div>
            <Badge tone="neutral">Fernet Encrypted at Rest</Badge>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 items-end max-w-xl">
            <Input
              label="Connector Configuration ID"
              placeholder="Connector UUID from connector_configurations"
              value={connectorId}
              onChange={(e) => setConnectorId(e.target.value)}
              className="font-mono"
            />
            <Button
              loading={testMutation.isPending}
              onClick={handleTest}
              iconLeft={<Activity className="w-3.5 h-3.5" />}
              className="shrink-0"
            >
              Test Connection
            </Button>
          </div>
        </div>

        <div className="rounded-[8px] border border-border bg-surface overflow-x-auto">
          {auditQuery.isLoading ? (
            <div className="p-4 space-y-2.5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : connectorRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              No connectors configured for this clinic.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-canvas text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Connector</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('connectorType')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Adapter Type</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">Credential Mode</th>
                  <th className="px-4 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Status</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">Last Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {connectorRows.map((row) => (
                  <tr key={row.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-medium text-ink">{row.name}</td>
                    <td className="px-4 py-3 font-mono text-ink-muted">{row.connectorType}</td>
                    <td className="px-4 py-3 text-ink-muted">{row.authMode}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(row.status)} dot>
                        {row.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-ink-subtle">
                      {row.lastCheckedAt ? formatDateTime(row.lastCheckedAt) : 'Not tested'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
