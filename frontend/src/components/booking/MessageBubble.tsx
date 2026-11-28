import React from 'react';
import { AlertOctagon, Bot, User } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatDateOnly } from '@/lib/format';
import { ToolCallTrace, type ToolTraceItem } from './ToolCallTrace';
import type { StructuredIntent } from '@/types/api';

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  safetyInterrupted?: boolean;
  requiresConsent?: boolean;
  intent?: StructuredIntent;
  traces?: ToolTraceItem[];
}

function formatServicePill(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function formatDatePill(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === 'today') return 'Today';
  if (lower === 'tomorrow') return 'Tomorrow';
  if (/^\d{4}-\d{2}-\d{2}$/.test(lower)) {
    return formatDateOnly(`${lower}T00:00:00`);
  }
  return raw;
}

function formatWindowPill(startLocal: string, endLocal?: string | null): string {
  const hour = Number(startLocal.split(':')[0]);
  if (!Number.isNaN(hour)) {
    if (hour < 12) return 'Morning';
    if (hour < 17) return 'Afternoon';
    return 'Evening';
  }
  return endLocal ? `${startLocal}–${endLocal}` : startLocal;
}

export const MessageBubble = React.memo(function MessageBubble({
  message,
}: {
  message: ChatMessageItem;
}) {
  const isUser = message.role === 'user';

  if (message.safetyInterrupted) {
    return (
      <div className="space-y-1.5">
        <div
          role="alert"
          className="rounded-[14px] border border-danger-border bg-danger-soft backdrop-blur-[12px] p-3.5 text-xs text-ink space-y-1.5"
        >
          <div className="flex items-center gap-2 font-semibold text-danger">
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <span>Safety Guard · Request Blocked &amp; Redirected</span>
          </div>
          <p className="leading-relaxed whitespace-pre-line text-ink">{message.content}</p>
        </div>
        {message.traces && message.traces.length > 0 && (
          <ToolCallTrace traces={message.traces} compact />
        )}
      </div>
    );
  }

  return (
    <div className={cn('flex gap-2.5', isUser ? 'justify-end' : 'justify-start')}>
      {!isUser && (
        <div className="h-7 w-7 rounded-full border border-accent-border bg-[#DCEEF5] text-accent flex items-center justify-center shrink-0 mt-0.5">
          <Bot className="w-3.5 h-3.5" />
        </div>
      )}

      <div className={cn('max-w-[88%]', isUser && 'flex flex-col items-end')}>
        <div
          className={cn(
            'rounded-[14px] px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed border shadow-sm',
            isUser
              ? 'btn-primary-gradient border-transparent text-white'
              : 'glass-surface text-ink',
          )}
        >
          <p className="whitespace-pre-line">{message.content}</p>

          {message.intent && (
            <div className="mt-2 pt-2 border-t border-divider flex flex-wrap gap-1.5 text-[11px]">
              {message.intent.service_query && (
                <span className="rounded-full border border-accent-border bg-[#DCEEF5] px-2 py-0.5 text-accent">
                  {formatServicePill(message.intent.service_query)}
                </span>
              )}
              {message.intent.doctor_query && (
                <span className="rounded-full border border-accent-border bg-[#DCEEF5] px-2 py-0.5 text-accent">
                  {message.intent.doctor_query}
                </span>
              )}
              {message.intent.date_preference && (
                <span className="rounded-full border border-accent-border bg-[#DCEEF5] px-2 py-0.5 text-accent">
                  {formatDatePill(message.intent.date_preference.value)}
                </span>
              )}
              {message.intent.time_window?.start_local && (
                <span className="rounded-full border border-accent-border bg-[#DCEEF5] px-2 py-0.5 text-accent">
                  {formatWindowPill(
                    message.intent.time_window.start_local,
                    message.intent.time_window.end_local,
                  )}
                </span>
              )}
              {message.intent.maximum_fee_minor && (
                <span className="rounded-full border border-accent-border bg-[#DCEEF5] px-2 py-0.5 text-accent">
                  Up to ₹{Math.round(message.intent.maximum_fee_minor / 100)}
                </span>
              )}
              {message.intent.accessibility_requirements.map((req) => (
                <span
                  key={req}
                  className="rounded-full border border-accent-border bg-[#DCEEF5] px-2 py-0.5 text-accent"
                >
                  {formatServicePill(req.replace(/_/g, ' '))}
                </span>
              ))}
            </div>
          )}
        </div>

        {!isUser && message.traces && message.traces.length > 0 && (
          <div className="w-full">
            <ToolCallTrace traces={message.traces} compact />
          </div>
        )}
      </div>

      {isUser && (
        <div className="h-7 w-7 rounded-full border border-border bg-white/80 text-ink-muted flex items-center justify-center shrink-0 mt-0.5">
          <User className="w-3.5 h-3.5" />
        </div>
      )}
    </div>
  );
});
