import React from 'react';
import { cn } from '@/lib/cn';

export interface TabOption {
  id: string;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  tabs: TabOption[];
  activeId: string;
  onChange: (id: string) => void;
  variant?: 'segmented' | 'underline';
  className?: string;
}

export function Tabs({
  tabs,
  activeId,
  onChange,
  variant = 'segmented',
  className,
}: TabsProps) {
  if (variant === 'underline') {
    return (
      <div
        className={cn('flex items-center gap-5 border-b border-border', className)}
        role="tablist"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={tab.disabled}
              onClick={() => onChange(tab.id)}
              className={cn(
                'relative -mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 pt-1 text-xs font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:rounded-[4px]',
                'disabled:opacity-45 disabled:pointer-events-none',
                active
                  ? 'border-accent text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink',
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={cn(
                    'rounded-[6px] px-1.5 py-0.5 text-[10px] font-medium border',
                    active
                      ? 'bg-accent-soft text-accent border-accent-border'
                      : 'bg-surface-muted text-ink-muted border-border',
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 rounded-[8px] bg-surface-muted p-1 border border-border',
        className,
      )}
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={tab.disabled}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              'disabled:opacity-45 disabled:pointer-events-none',
              active
                ? 'bg-surface text-ink border border-border-strong'
                : 'border border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={cn(
                  'rounded-[4px] px-1.5 py-0.5 text-[10px] leading-none',
                  active ? 'bg-accent-soft text-accent' : 'bg-border/60 text-ink-muted',
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
