import { type ReactNode } from 'react';
import { cn } from '../utils/cn';

interface BtnProps {
  children: ReactNode;
  onClick?: () => void;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Btn({ children, onClick, title, active, disabled, className }: BtnProps) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 min-w-7 items-center justify-center gap-1.5 px-1.5 text-[11px] whitespace-nowrap text-ink select-none',
        'coarse:h-11 coarse:min-w-11 coarse:gap-2 coarse:px-2.5 coarse:text-xs',
        'hover:bg-hover disabled:opacity-30 disabled:hover:bg-transparent',
        active && 'bg-ink text-paper hover:bg-ink',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Sep() {
  return <span className="mx-1 h-4 w-px shrink-0 bg-line" />;
}

interface SegProps<T extends string> {
  value: T | undefined;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
}

export function Seg<T extends string>({ value, options, onChange }: SegProps<T>) {
  return (
    <div className="flex w-full border border-line">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 min-w-0 flex-1 truncate px-1 text-[11px] select-none',
            'coarse:h-11 coarse:text-xs',
            i > 0 && 'border-l border-line',
            value === o.value ? 'bg-ink text-paper' : 'text-ink hover:bg-hover',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Section({
  label,
  children,
  right,
}: {
  label: string;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <section className="border-b border-line p-3">
      <div className="mb-2 flex items-center justify-between text-[10px] tracking-[0.16em] text-mute uppercase">
        <span>{label}</span>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-block min-w-5 border border-line px-1 py-px text-center text-[10px] leading-4 text-mute">
      {children}
    </kbd>
  );
}
