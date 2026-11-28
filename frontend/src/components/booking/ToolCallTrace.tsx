import { useState } from 'react';
import { ChevronDown, ChevronRight, Terminal } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface ToolTraceItem {
  id: string;
  toolName: string;
  summary: string;
  status: 'ok' | 'warning' | 'blocked';
  timestamp: string;
  payload?: Record<string, unknown>;
}

export function ToolCallTrace({
  traces,
  compact = false,
}: {
  traces: ToolTraceItem[];
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  if (traces.length === 0) return null;

  return (
    <div
      className={cn(
        'rounded-[14px] border border-divider bg-white/55 text-[11px]',
        compact ? 'px-2.5 py-1.5 mt-1.5' : 'px-3 py-2',
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-2 text-left text-ink-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-[14px]"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Terminal className="w-3 h-3 text-ink-subtle shrink-0" />
          <span className="font-medium">How the assistant worked</span>
        </span>
        <span className="inline-flex items-center gap-1 shrink-0 text-ink-subtle">
          <span>{expanded ? 'Hide' : 'Details'}</span>
          {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        </span>
      </button>

      {expanded && (
        <div className="mt-2 pt-2 border-t border-divider space-y-2">
          {traces.map((trace) => (
            <div key={trace.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-ink">{trace.toolName}</span>
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase',
                    trace.status === 'ok'
                      ? 'border-success-border bg-success-soft text-success'
                      : trace.status === 'warning'
                        ? 'border-warning-border bg-warning-soft text-warning'
                        : 'border-danger-border bg-danger-soft text-danger',
                  )}
                >
                  {trace.status}
                </span>
              </div>
              <p className="text-ink-muted">{trace.summary}</p>
              {trace.payload && (
                <pre className="overflow-x-auto rounded-[14px] border border-divider bg-white/80 p-2 font-mono text-[10px] text-ink">
                  {JSON.stringify(trace.payload, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
