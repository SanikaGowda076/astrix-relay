import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'btn-primary-gradient text-white border border-transparent shadow-sm hover:shadow',
  secondary:
    'bg-surface backdrop-blur-[12px] text-accent border border-accent/55 hover:bg-white/90 hover:border-accent shadow-sm',
  outline:
    'bg-surface backdrop-blur-[12px] text-ink border border-accent-border hover:bg-white/90 hover:border-accent shadow-sm',
  ghost:
    'bg-transparent text-ink-muted border border-transparent hover:text-ink hover:bg-white/60 active:bg-surface-muted',
  danger:
    'bg-danger text-white border border-danger hover:bg-[#a62626] active:bg-[#8d1f1f] shadow-sm',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-full gap-1.5',
  md: 'h-9 px-4 text-sm rounded-full gap-2',
  lg: 'h-10 px-5 text-sm rounded-full gap-2',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      iconLeft,
      iconRight,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(
          'inline-flex items-center justify-center font-medium transition-colors duration-100',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
          'disabled:opacity-45 disabled:pointer-events-none select-none',
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          iconLeft
        )}
        <span>{children}</span>
        {!loading && iconRight}
      </button>
    );
  },
);

Button.displayName = 'Button';
