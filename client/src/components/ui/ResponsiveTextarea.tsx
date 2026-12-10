import React, { useEffect, useRef } from 'react';

interface ResponsiveTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  errorText?: string;
  showCount?: boolean;
  minRows?: number;
  maxHeightPx?: number;
}

export function ResponsiveTextarea({
  label,
  helperText,
  errorText,
  showCount = false,
  minRows = 3,
  maxHeightPx = 260,
  className = '',
  value,
  maxLength,
  id,
  ...rest
}: ResponsiveTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const currentValue = typeof value === 'string' ? value : '';

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, maxHeightPx);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeightPx ? 'auto' : 'hidden';
  }, [currentValue, maxHeightPx]);

  return (
    <div className="w-full min-w-0">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5"
        >
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={id}
        rows={minRows}
        value={value}
        maxLength={maxLength}
        className={`w-full min-h-[92px] rounded-xl border border-border/60 bg-background px-3.5 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-y ${className}`}
        {...rest}
      />
      {(helperText || errorText || (showCount && maxLength)) && (
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
          <span className={errorText ? 'text-red-600 font-medium' : 'text-muted-foreground'}>
            {errorText || helperText || ''}
          </span>
          {showCount && maxLength ? (
            <span className="text-muted-foreground shrink-0">
              {currentValue.length}/{maxLength}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
