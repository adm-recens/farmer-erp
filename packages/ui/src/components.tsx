import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ButtonHTMLAttributes,
  CSSProperties,
  InputHTMLAttributes,
  ReactNode,
} from 'react';
import { Link, NavLink } from 'react-router-dom';
import type { NavItem } from './types.js';

const overlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  padding: 'var(--space-4)',
  background: 'var(--color-overlay)',
};

const dialogSurfaceStyle: CSSProperties = {
  width: '100%',
  maxWidth: '480px',
  boxSizing: 'border-box',
  padding: 'var(--space-4)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  boxShadow: 'var(--shadow-lg)',
};

const buttonBaseStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--space-2)',
  boxSizing: 'border-box',
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-4)',
  borderRadius: 'var(--radius)',
  border: '1px solid transparent',
  fontSize: '1rem',
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const buttonVariantStyles: Record<'primary' | 'secondary' | 'danger', CSSProperties> = {
  primary: {
    background: 'var(--color-primary-bg)',
    color: 'var(--color-primary-contrast)',
  },
  secondary: {
    background: 'var(--color-surface)',
    color: 'var(--color-text)',
    border: '1px solid var(--color-border)',
  },
  danger: {
    background: 'var(--color-danger-button)',
    color: 'var(--color-primary-contrast)',
  },
};

export function AppBar({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 'var(--space-3)',
        padding: 0,
        background: 'var(--color-surface)',
        color: 'var(--color-text)',
        borderBottom: '1px solid var(--color-border)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 'var(--app-content-max)',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-3)',
          padding: 'calc(var(--space-3) + env(safe-area-inset-top)) var(--app-gutter) var(--space-3)',
          boxSizing: 'border-box',
        }}
      >
        <h1 style={{ margin: 0, fontSize: '1.125rem', lineHeight: 1.3 }}>{title}</h1>
        {action ? <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>{action}</div> : null}
      </div>
    </header>
  );
}

function NavIcon({ name }: { name: string }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (name === 'home') {
    return (
      <svg {...common}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
        <path d="M9 21v-7h6v7" />
      </svg>
    );
  }
  if (name === 'receipt') {
    return (
      <svg {...common}>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
        <path d="M9 7h6M9 11h6M9 15h4" />
      </svg>
    );
  }
  if (name === 'users') {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
        <path d="M16 5.5a3 3 0 0 1 0 5.8" />
        <path d="M18 14.5c2.3.6 4 2.7 4 5.5" />
      </svg>
    );
  }
  if (name === 'settings') {
    return (
      <svg {...common}>
        <path d="M4 7h4M12 7h8" />
        <circle cx="10" cy="7" r="2" />
        <path d="M4 12h8M16 12h4" />
        <circle cx="14" cy="12" r="2" />
        <path d="M4 17h2M10 17h10" />
        <circle cx="8" cy="17" r="2" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const sorted = [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <nav
      className="safe-bottom"
      style={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 0,
        width: '100%',
        maxWidth: 'var(--app-nav-max)',
        zIndex: 30,
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'space-around',
        gap: 'var(--space-1)',
        borderTop: '1px solid var(--color-border)',
        background: 'var(--color-surface)',
        boxShadow: 'var(--shadow-nav)',
      }}
    >
      {sorted.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          style={({ isActive }) => ({
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            minHeight: '56px',
            padding: '6px var(--space-1)',
            textDecoration: 'none',
            fontSize: '0.6875rem',
            fontWeight: 600,
            color: isActive ? 'var(--color-primary)' : 'var(--color-muted)',
          })}
        >
          <NavIcon name={item.icon} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  children,
  ...rest
}: {
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const { style, className, ...buttonProps } = rest;

  return (
    <button
      type="button"
      {...buttonProps}
      className={['farmer-btn', className].filter(Boolean).join(' ')}
      disabled={disabled || loading}
      aria-busy={loading}
      style={{
        ...buttonBaseStyle,
        ...buttonVariantStyles[variant],
        ...(disabled || loading ? { opacity: 0.6, cursor: 'not-allowed' } : {}),
        ...style,
      }}
    >
      {loading ? (
        <>
          {children}
          {'…'}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
}) {
  return (
    <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 0 }}>
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          position: 'absolute',
          left: '12px',
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--color-muted)',
          pointerEvents: 'none',
        }}
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        className="input"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={{ paddingLeft: '38px' }}
      />
    </div>
  );
}

export function Field({
  label,
  error,
  children,
  htmlFor,
}: {
  label: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0 }}>
      <label
        htmlFor={htmlFor}
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', fontWeight: 600, minWidth: 0 }}
      >
        <span>{label}</span>
        {children}
      </label>
      {error ? (
        <p role="alert" style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-danger)' }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const NumericInput = forwardRef<
  HTMLInputElement,
  { value: string; onChange: (v: string) => void } & Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'type'
  >
>(function NumericInput({ value, onChange, style, className, ...rest }, ref) {
  return (
    <input
      ref={ref}
      {...rest}
      type="text"
      inputMode="decimal"
      pattern="[0-9]*[.,]?[0-9]*"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={['input', className].filter(Boolean).join(' ')}
      style={{ fontVariantNumeric: 'tabular-nums', ...style }}
    />
  );
});

export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{ ...dialogSurfaceStyle, display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
          <h2 style={{ margin: 0, fontSize: '1.0625rem' }}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              minWidth: '44px',
              minHeight: '44px',
              border: 'none',
              background: 'transparent',
              color: 'var(--color-muted)',
              fontSize: '1.5rem',
              cursor: 'pointer',
            }}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Banner({ tone, children }: { tone: 'warning' | 'error' | 'info'; children: ReactNode }) {
  const tones: Record<'warning' | 'error' | 'info', CSSProperties> = {
    warning: { background: 'var(--color-warning-bg)', color: 'var(--color-warning)' },
    error: { background: 'var(--color-danger-bg)', color: 'var(--color-danger)' },
    info: { background: 'var(--color-surface)', color: 'var(--color-text)' },
  };

  return (
    <div
      role="status"
      data-tone={tone}
      style={{
        padding: 'var(--space-3)',
        borderRadius: 'var(--radius)',
        border: '1px solid var(--color-border)',
        fontSize: '0.9375rem',
        ...tones[tone],
      }}
    >
      {children}
    </div>
  );
}

export function Progress({
  value,
  max,
  label = 'Progress',
}: {
  value: number;
  max: number;
  label?: string;
}) {
  const safeMax = Math.max(0, max);
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const percent = safeMax > 0 ? (clamped / safeMax) * 100 : 0;

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      aria-label={label}
      style={{
        width: '100%',
        height: '8px',
        borderRadius: '999px',
        background: 'var(--color-border)',
        overflow: 'hidden',
      }}
    >
      <div
        className="progress-fill"
        style={{
          width: `${percent}%`,
          height: '100%',
          background: 'var(--color-primary)',
        }}
      />
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          style={{
            height: '12px',
            width: index === lines - 1 ? '60%' : '100%',
            borderRadius: '6px',
            background: 'var(--color-border)',
          }}
        />
      ))}
    </div>
  );
}

export function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-3)',
        padding: 'var(--space-5) var(--space-4)',
        textAlign: 'center',
        color: 'var(--color-muted)',
      }}
    >
      <p style={{ margin: 0, fontWeight: 600 }}>{title}</p>
      {action}
    </div>
  );
}

interface ToastContextValue {
  show: (message: string) => void;
}

interface ToastItem {
  id: number;
  message: string;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(0);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const show = useCallback((message: string) => {
    nextIdRef.current += 1;
    const id = nextIdRef.current;
    setToasts((current) => [...current, { id, message }]);
    const timer: ReturnType<typeof setTimeout> = setTimeout(() => {
      timersRef.current.delete(timer);
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 3500);
    timersRef.current.add(timer);
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        style={{
          position: 'fixed',
          left: 'var(--space-4)',
          right: 'var(--space-4)',
          bottom: 'calc(84px + var(--space-2) + env(safe-area-inset-bottom))',
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
          pointerEvents: 'none',
        }}
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            style={{
              pointerEvents: 'auto',
              padding: 'var(--space-3)',
              borderRadius: 'var(--radius)',
              background: 'var(--color-inverted-bg)',
              color: 'var(--color-inverted-text)',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): { show: (message: string) => void } {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'danger',
  onConfirm,
  onCancel,
  loading = false,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  if (!open) return null;

  return (
    <div style={{ ...overlayStyle, alignItems: 'center' }}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        style={{ ...dialogSurfaceStyle, display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
      >
        <h2 style={{ margin: 0, fontSize: '1.0625rem' }}>{title}</h2>
        <p style={{ margin: 0, color: 'var(--color-muted)' }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ImagePreview({
  src,
  alt,
  width = 88,
  height = 112,
  fluid = false,
  previewSrc,
  fullSrc,
  lazy = false,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  fluid?: boolean;
  previewSrc?: string;
  fullSrc?: string;
  lazy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [canHover] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: hover)').matches
      : true,
  );

  if (failed) {
    return (
      <div
        role="img"
        aria-label={`${alt} unavailable`}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: fluid ? '100%' : width,
          height: fluid ? 'auto' : height,
          aspectRatio: fluid ? '3 / 4' : undefined,
          padding: 'var(--space-1)',
          boxSizing: 'border-box',
          border: '1px dashed var(--color-border)',
          borderRadius: 'var(--radius)',
          background: 'var(--color-bg)',
          color: 'var(--color-muted)',
          fontSize: '0.75rem',
          textAlign: 'center',
        }}
      >
        Image unavailable
      </div>
    );
  }

  function showHover(): void {
    if (!canHover || open) return;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(360, window.innerWidth - 32);
    const left =
      rect.right + 12 + width <= window.innerWidth
        ? rect.right + 12
        : Math.max(16, rect.left - width - 12);
    const top = Math.max(16, Math.min(rect.top, window.innerHeight - 420));
    setPosition({ top, left, width });
    setHover(true);
  }

  function hideHover(): void {
    setHover(false);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        title="Hover or tap to enlarge"
        onClick={() => {
          setHover(false);
          setOpen(true);
        }}
        onMouseEnter={showHover}
        onMouseLeave={hideHover}
        onFocus={showHover}
        onBlur={hideHover}
        aria-label={`Open image: ${alt}`}
        style={{
          padding: 0,
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius)',
          background: 'var(--color-surface)',
          cursor: 'pointer',
          overflow: 'hidden',
          width: fluid ? '100%' : undefined,
          display: 'block',
        }}
      >
        <img
          src={src}
          alt={alt}
          loading={lazy ? 'lazy' : undefined}
          decoding="async"
          onError={() => setFailed(true)}
          style={{
            display: 'block',
            width: fluid ? '100%' : width,
            height: fluid ? 'auto' : height,
            aspectRatio: fluid ? '3 / 4' : undefined,
            objectFit: 'cover',
          }}
        />
      </button>

      {hover && position && !open ? (
        <div
          data-testid="image-hover-preview"
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: position.top,
            left: position.left,
            width: position.width,
            zIndex: 2000,
            padding: 'var(--space-2)',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface)',
            boxShadow: 'var(--shadow-lg)',
            pointerEvents: 'none',
          }}
        >
          <img
            src={previewSrc ?? src}
            alt=""
            decoding="async"
            style={{
              display: 'block',
              width: '100%',
              maxHeight: '70vh',
              objectFit: 'contain',
              borderRadius: 'calc(var(--radius) - 4px)',
            }}
          />
          <span
            style={{
              display: 'block',
              marginTop: 'var(--space-1)',
              fontSize: '0.75rem',
              color: 'var(--color-muted)',
            }}
          >
            Original receipt
          </span>
        </div>
      ) : null}

      {open ? (
        <div
          onClick={() => setOpen(false)}
          style={{
            ...overlayStyle,
            alignItems: 'center',
            background: 'var(--color-scrim)',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            onClick={(e) => e.stopPropagation()}
            style={{ position: 'relative', maxWidth: '100%', maxHeight: '100%' }}
          >
            <img
              src={fullSrc ?? src}
              alt={alt}
              decoding="async"
              onError={() => {
                setOpen(false);
                setFailed(true);
              }}
              style={{
                display: 'block',
                maxWidth: '100%',
                maxHeight: '85vh',
                borderRadius: 'var(--radius)',
              }}
            />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              style={{
                position: 'absolute',
                top: 'var(--space-2)',
                right: 'var(--space-2)',
                minWidth: '44px',
                minHeight: '44px',
                border: 'none',
                borderRadius: 'var(--radius)',
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                fontSize: '1.5rem',
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div
      data-page-header
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 'var(--space-3)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
        <span
          style={{
            fontSize: 'var(--font-size-xl)',
            fontWeight: 'var(--font-weight-bold)',
            lineHeight: 'var(--line-height-tight)',
            letterSpacing: '-0.01em',
          }}
        >
          {title}
        </span>
        {subtitle ? (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-muted)' }}>
            {subtitle}
          </span>
        ) : null}
      </div>
      {action ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>{action}</div>
      ) : null}
    </div>
  );
}

export function Section({
  title,
  action,
  ariaLabel,
  testId,
  flat = false,
  children,
}: {
  title?: string;
  action?: ReactNode;
  ariaLabel?: string;
  testId?: string;
  flat?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={ariaLabel ?? title}
      data-testid={testId}
      data-flat={flat ? 'true' : undefined}
      style={
        flat
          ? {
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
              paddingTop: 'var(--space-3)',
              borderTop: '1px solid var(--color-border)',
            }
          : {
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
              padding: 'var(--space-4)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--color-surface)',
              boxShadow: 'var(--shadow-sm)',
            }
      }
    >
      {title || action ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          {title ? (
            <h2 style={{ margin: 0, fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)' }}>
              {title}
            </h2>
          ) : null}
          {action ? <div style={{ display: 'flex', gap: 'var(--space-2)' }}>{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function SegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{
        display: 'inline-flex',
        gap: 2,
        padding: 2,
        borderRadius: 'var(--radius-pill)',
        border: '1px solid var(--color-border)',
        background: 'var(--color-surface-subtle)',
      }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            style={{
              minHeight: '44px',
              padding: '0 var(--space-3)',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid transparent',
              background: active ? 'var(--color-primary-bg)' : 'transparent',
              color: active ? 'var(--color-primary-contrast)' : 'var(--color-muted)',
              fontSize: 'var(--font-size-sm)',
              fontWeight: 'var(--font-weight-semibold)',
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled ? 0.6 : 1,
              fontFamily: 'inherit',
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function StatusChip({ status, label }: { status: string; label?: string }) {
  const confirmed = status === 'confirmed';
  return (
    <span
      data-status={status}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 10px',
        borderRadius: 'var(--radius-pill)',
        fontSize: 'var(--font-size-xs)',
        fontWeight: 'var(--font-weight-semibold)',
        letterSpacing: '0.02em',
        textTransform: 'capitalize',
        background: confirmed ? 'var(--color-chip-bg)' : 'var(--color-surface-subtle)',
        color: confirmed ? 'var(--color-chip-text)' : 'var(--color-muted)',
        border: confirmed ? '1px solid transparent' : '1px solid var(--color-border)',
      }}
    >
      {label ?? status}
    </span>
  );
}

export function Money({
  value,
  strong = false,
  className,
}: {
  value: string;
  strong?: boolean;
  className?: string;
}) {
  return (
    <span
      className={['tnum', className].filter(Boolean).join(' ')}
      style={{ fontWeight: strong ? 'var(--font-weight-bold)' : 'var(--font-weight-medium)' }}
    >
      {value}
    </span>
  );
}

export function StatRow({
  label,
  value,
  highlight = false,
  testId,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 'var(--space-2)',
        fontSize: 'var(--font-size-md)',
      }}
    >
      <span style={{ color: 'var(--color-muted)' }}>{label}</span>
      <span
        className="tnum"
        style={{
          fontWeight: 'var(--font-weight-semibold)',
          textAlign: 'right',
          overflowWrap: 'anywhere',
          color: highlight ? 'var(--color-danger)' : 'var(--color-text)',
        }}
      >
        {value}
      </span>
    </div>
  );
}

export function ListRow({
  children,
  to,
  onClick,
  ariaLabel,
}: {
  children: ReactNode;
  to?: string;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const style: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 'var(--space-1)',
    padding: 'var(--space-3) var(--space-4)',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius)',
    background: 'var(--color-surface)',
    color: 'inherit',
    textDecoration: 'none',
    boxShadow: 'var(--shadow-sm)',
  };
  if (to) {
    return (
      <Link to={to} aria-label={ariaLabel} style={style}>
        {children}
      </Link>
    );
  }
  return (
    <div onClick={onClick} aria-label={ariaLabel} style={style}>
      {children}
    </div>
  );
}

export function ActionBar({
  children,
  sticky = false,
}: {
  children: ReactNode;
  sticky?: boolean;
}) {
  return (
    <div
      style={{
        position: sticky ? 'sticky' : 'static',
        bottom: sticky ? 'calc(84px + env(safe-area-inset-bottom))' : undefined,
        zIndex: sticky ? 20 : undefined,
        display: 'flex',
        gap: 'var(--space-2)',
        padding: 'var(--space-2)',
        borderTop: sticky ? '1px solid var(--color-border)' : undefined,
        background: sticky ? 'var(--color-surface)' : undefined,
        boxShadow: sticky ? 'var(--shadow-md)' : undefined,
      }}
    >
      {children}
    </div>
  );
}

export function Switch({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  id,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 'var(--space-3)',
        minHeight: '44px',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span
          id={id ? `${id}-label` : undefined}
          style={{
            fontSize: 'var(--font-size-md)',
            fontWeight: 'var(--font-weight-semibold)',
            color: 'var(--color-text)',
          }}
        >
          {label}
        </span>
        {description ? (
          <span
            id={id ? `${id}-description` : undefined}
            style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-muted)' }}
          >
            {description}
          </span>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={id ? undefined : label}
        aria-labelledby={id ? `${id}-label` : undefined}
        aria-describedby={id && description ? `${id}-description` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        style={{
          position: 'relative',
          flex: '0 0 auto',
          width: '48px',
          height: '44px',
          padding: 0,
          border: 0,
          background: 'transparent',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          fontFamily: 'inherit',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '8px',
            left: 0,
            width: '48px',
            height: '28px',
            boxSizing: 'border-box',
            borderRadius: 'var(--radius-pill)',
            border: checked
              ? '1px solid var(--color-primary-bg)'
              : '1px solid var(--color-border)',
            background: checked ? 'var(--color-primary-bg)' : 'var(--color-surface-subtle)',
            transition: 'background 120ms ease',
          }}
        />
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '11px',
            left: checked ? '23px' : '3px',
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            background: 'var(--color-primary-contrast)',
            boxShadow: 'var(--shadow-sm)',
            transition: 'left 120ms ease',
          }}
        />
      </button>
    </div>
  );
}

export function SettingRow({
  label,
  description,
  htmlFor,
  control,
  stacked = false,
}: {
  label: string;
  description?: string;
  htmlFor?: string;
  control: ReactNode;
  stacked?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: stacked ? 'column' : 'row',
        alignItems: stacked ? 'stretch' : 'center',
        justifyContent: 'space-between',
        gap: stacked ? 'var(--space-2)' : 'var(--space-4)',
        padding: 'var(--space-3) 0',
        borderBottom: '1px solid var(--color-border)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        {htmlFor ? (
          <label
            htmlFor={htmlFor}
            style={{
              fontSize: 'var(--font-size-md)',
              fontWeight: 'var(--font-weight-semibold)',
              color: 'var(--color-text)',
            }}
          >
            {label}
          </label>
        ) : (
          <span
            style={{
              fontSize: 'var(--font-size-md)',
              fontWeight: 'var(--font-weight-semibold)',
              color: 'var(--color-text)',
            }}
          >
            {label}
          </span>
        )}
        {description ? (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-muted)' }}>
            {description}
          </span>
        ) : null}
      </div>
      <div
        style={{
          flexShrink: 0,
          minWidth: stacked ? 0 : '160px',
          width: stacked ? '100%' : undefined,
          display: 'flex',
          justifyContent: stacked ? 'flex-start' : 'flex-end',
        }}
      >
        {control}
      </div>
    </div>
  );
}

