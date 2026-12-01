import { forwardRef, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Minus, Plus, Lock, type LucideIcon } from 'lucide-react';
import { cn, haptic } from '@/lib/utils';
import { num } from '@/lib/format';

// ===================== Button =====================
type BtnVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'warning';
type BtnSize = 'sm' | 'md' | 'lg';

const BTN_VARIANT: Record<BtnVariant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-700 shadow-sm dark:text-black',
  secondary: 'bg-brand-100 text-brand-700 hover:brightness-95 dark:text-brand-600',
  outline: 'border border-line bg-surface text-ink hover:bg-surface-2',
  ghost: 'text-ink-2 hover:bg-surface-2',
  danger: 'bg-danger text-white hover:brightness-95',
  success: 'bg-success text-white hover:brightness-95',
  warning: 'bg-warning text-black hover:brightness-95',
};
const BTN_SIZE: Record<BtnSize, string> = {
  sm: 'h-10 px-3 text-[15px] gap-1.5',
  md: 'h-12 px-4 text-body gap-2',
  lg: 'h-14 px-5 text-[17px] gap-2',
};

/** Only plain text gets the ellipsis wrapper — icons/elements render as-is. */
function isTextual(c: unknown): boolean {
  if (typeof c === 'string' || typeof c === 'number') return true;
  return Array.isArray(c) && c.length > 0 && c.every((x) => typeof x === 'string' || typeof x === 'number' || x == null || x === false);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: BtnSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon: Icon, iconRight: IconR, block, className, children, onClick, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      onClick={(e) => {
        haptic(8);
        onClick?.(e);
      }}
      className={cn(
        'inline-flex min-w-0 items-center justify-center rounded-[12px] font-semibold transition select-none whitespace-nowrap',
        'disabled:opacity-45 disabled:saturate-50',
        BTN_VARIANT[variant],
        BTN_SIZE[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {Icon && <Icon className="size-5 shrink-0" aria-hidden />}
      {isTextual(children) ? <span className="min-w-0 truncate">{children}</span> : children}
      {IconR && <IconR className="size-5 shrink-0" aria-hidden />}
    </button>
  );
});

export function IconButton({ icon: Icon, label, className, badge, ...rest }: { icon: LucideIcon; label: string; badge?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={cn('relative inline-flex size-12 shrink-0 items-center justify-center rounded-full transition hover:bg-black/5 active:bg-black/10', className)} {...rest}>
      <Icon className="size-6" aria-hidden />
      {!!badge && (
        <span className="absolute right-1.5 top-1.5 grid min-w-5 h-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white ring-2 ring-[var(--brand-700)] num">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );
}

// ===================== Card / Section =====================
export function Card({ className, children, as: As = 'div', ...rest }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'article' } & Record<string, unknown>) {
  return (
    <As className={cn('min-w-0 rounded-[16px] border border-line shadow-card', !/(^|\s)bg-/.test(className ?? '') && 'bg-surface', className)} {...rest}>
      {children}
    </As>
  );
}

export function Section({ title, icon: Icon, action, children, className, count }: { title: ReactNode; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string; count?: number }) {
  return (
    <section className={cn('min-w-0 space-y-3', className)}>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h2 className="flex shrink-0 items-center gap-2 whitespace-nowrap text-h2 text-ink">
          {Icon && <Icon className="size-5 text-ink-2" aria-hidden />}
          {title}
          {count != null && <span className="text-muted font-medium num">({count})</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function SeeAll({ to, label = 'Xem' }: { to: string; label?: string }) {
  return (
    <Link to={to} className="inline-flex h-10 items-center gap-0.5 rounded-lg px-2 text-[15px] font-semibold text-brand-600 hover:bg-brand-50">
      {label}
      <ChevronRight className="size-4" aria-hidden />
    </Link>
  );
}

// ===================== Badges =====================
export type Tone = 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'purple' | 'orange' | 'brand';
const TONE: Record<Tone, string> = {
  gray: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300',
  green: 'bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300',
  yellow: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  purple: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  orange: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300',
  brand: 'bg-brand-100 text-brand-700 dark:text-brand-600',
};

export function Badge({ tone = 'gray', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-caption font-semibold', TONE[tone], className)}>
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}

/** Status badge — spec §2.5 / §7.6 */
export type DocStatus = 'nhap' | 'cho_xac_nhan' | 'da_xac_nhan' | 'cho_duyet' | 'da_duyet' | 'tu_choi' | 'da_huy' | 'khoa' | 'da_ghi' | 'da_kiem' | 'da_mua';
const STATUS: Record<DocStatus, [string, Tone]> = {
  nhap: ['Nháp', 'gray'],
  cho_xac_nhan: ['Chờ xác nhận', 'blue'],
  da_xac_nhan: ['Đã xác nhận', 'green'],
  cho_duyet: ['Chờ duyệt', 'yellow'],
  da_duyet: ['Đã duyệt', 'green'],
  tu_choi: ['Từ chối', 'red'],
  da_huy: ['Đã hủy', 'gray'],
  khoa: ['Khóa', 'red'],
  da_ghi: ['Đã ghi sổ', 'blue'],
  da_kiem: ['Đã kiểm', 'green'],
  da_mua: ['Đã mua', 'green'],
};
export function StatusBadge({ status, className }: { status: DocStatus; className?: string }) {
  const [label, tone] = STATUS[status];
  return (
    <Badge tone={tone} icon={status === 'khoa' ? Lock : undefined} className={className}>
      {label}
    </Badge>
  );
}

// ===================== Chips =====================
export function Chip({ active, onClick, icon: Icon, children, className, tone, disabled, count }: { active?: boolean; onClick?: () => void; icon?: LucideIcon; children: ReactNode; className?: string; tone?: string; disabled?: boolean; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={() => {
        haptic(6);
        onClick?.();
      }}
      style={active && tone ? { background: tone, borderColor: tone, color: '#fff' } : undefined}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[15px] font-medium transition disabled:opacity-40',
        active ? 'border-brand-600 bg-brand-100 text-brand-700 dark:text-brand-600 font-semibold' : 'border-line bg-surface text-ink-2 hover:bg-surface-2',
        className,
      )}
    >
      {Icon && <Icon className="size-[18px]" aria-hidden />}
      {children}
      {count != null && <span className={cn('num rounded-full px-1.5 text-caption', active ? 'bg-white/60 dark:bg-black/30' : 'bg-surface-2')}>{count}</span>}
    </button>
  );
}

export function ChipGroup<T extends string>({ options, value, onChange, scroll, className }: { options: { value: T; label: ReactNode; icon?: LucideIcon; count?: number }[]; value: T | null; onChange: (v: T) => void; scroll?: boolean; className?: string }) {
  return (
    <div role="group" className={cn('flex gap-2', scroll ? '-mx-4 overflow-x-auto px-4 pb-1 scrollbar-none' : 'flex-wrap', className)}>
      {options.map((o) => (
        <Chip key={o.value} active={value === o.value} onClick={() => onChange(o.value)} icon={o.icon} count={o.count}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

export function MultiChips<T extends string>({ options, value, onChange, className }: { options: { value: T; label: ReactNode; icon?: LucideIcon }[]; value: T[]; onChange: (v: T[]) => void; className?: string }) {
  return (
    <div role="group" className={cn('flex flex-wrap gap-2', className)}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <Chip key={o.value} active={on} icon={o.icon} onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}>
            {o.label}
          </Chip>
        );
      })}
    </div>
  );
}

/** Big icon tile chooser (C07 "chip lớn có icon", H07 categories). */
export function TileChoice<T extends string>({ options, value, onChange, cols = 3 }: { options: { value: T; label: string; icon: LucideIcon; color?: string }[]; value: T | null; onChange: (v: T) => void; cols?: 2 | 3 | 4 | 5 }) {
  const grid = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-3 sm:grid-cols-5' }[cols];
  return (
    <div className={cn('grid gap-2', grid)}>
      {options.map((o) => {
        const on = value === o.value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => {
              haptic(6);
              onChange(o.value);
            }}
            className={cn('flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 p-2 text-center text-[14px] font-semibold leading-tight transition', on ? 'border-brand-600 bg-brand-50' : 'border-line bg-surface hover:bg-surface-2')}
          >
            <span className="grid size-10 place-items-center rounded-full" style={{ background: `${o.color ?? '#166534'}1F`, color: o.color ?? '#166534' }}>
              <Icon className="size-[22px]" aria-hidden />
            </span>
            <span className="text-ink">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ===================== Segmented / Tabs =====================
export function Segmented<T extends string>({ options, value, onChange, className, size = 'md' }: { options: { value: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; className?: string; size?: 'md' | 'lg' }) {
  return (
    <div role="tablist" className={cn('flex rounded-[14px] bg-surface-2 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-2 font-semibold transition', size === 'lg' ? 'h-12 text-[17px]' : 'h-10 text-[15px]', value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
        >
          {o.label}
          {o.count != null && <span className="num text-caption text-muted">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 scrollbar-none md:mx-0 md:px-0', className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          type="button"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn('relative flex h-12 shrink-0 items-center gap-1.5 px-3 text-[15px] font-semibold transition', value === t.value ? 'text-brand-600' : 'text-muted hover:text-ink')}
        >
          {t.label}
          {t.count != null && <span className={cn('num rounded-full px-1.5 text-caption', value === t.value ? 'bg-brand-100' : 'bg-surface-2')}>{t.count}</span>}
          {value === t.value && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-brand-600" />}
        </button>
      ))}
    </div>
  );
}

// ===================== Stepper — spec §2.5 =====================
export function Stepper({ value, onChange, step = 1, min = 0, max, unit, decimals = 0, state, label, size = 'md', className }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; unit?: string; decimals?: number; state?: 'ok' | 'warn' | 'bad'; label?: string; size?: 'md' | 'lg'; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min, Math.round(v * 10 ** decimals) / 10 ** decimals));
  const ring = state === 'bad' ? 'border-danger ring-2 ring-danger/20' : state === 'warn' ? 'border-warning ring-2 ring-warning/25' : 'border-line';
  const h = size === 'lg' ? 'h-14' : 'h-12';
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <button type="button" aria-label={`Giảm ${label ?? ''}`} onClick={() => { haptic(6); onChange(clamp(value - step)); }} className={cn('grid shrink-0 place-items-center rounded-[12px] border border-line bg-surface-2 text-ink active:scale-95', h, size === 'lg' ? 'w-14' : 'w-12')}>
        <Minus className="size-5" />
      </button>
      <div className={cn('flex min-w-0 flex-1 items-center rounded-[12px] border bg-surface px-3', ring, h)}>
        <input
          aria-label={label}
          inputMode={decimals ? 'decimal' : 'numeric'}
          className="num w-full min-w-0 bg-transparent text-center text-[20px] font-bold text-ink outline-none"
          value={draft ?? num(value, decimals, decimals)}
          onFocus={(e) => { setDraft(String(value).replace('.', ',')); requestAnimationFrame(() => e.target.select()); }}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d,.-]/g, ''))}
          onBlur={() => {
            if (draft != null) {
              const v = Number(draft.replace(/\./g, '').replace(',', '.'));
              if (Number.isFinite(v)) onChange(clamp(v));
            }
            setDraft(null);
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        {unit && <span className="shrink-0 pl-1 text-[15px] font-medium text-muted">{unit}</span>}
      </div>
      <button type="button" aria-label={`Tăng ${label ?? ''}`} onClick={() => { haptic(6); onChange(clamp(value + step)); }} className={cn('grid shrink-0 place-items-center rounded-[12px] border border-line bg-surface-2 text-ink active:scale-95', h, size === 'lg' ? 'w-14' : 'w-12')}>
        <Plus className="size-5" />
      </button>
    </div>
  );
}

// ===================== Toggle =====================
export function Toggle({ checked, onChange, label, disabled, id }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean; id?: string }) {
  // 60×48 hit area (spec §1.2: ≥ 48 px for gloved hands), visual track 52×32.
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => { haptic(6); onChange(!checked); }}
      className="group inline-flex h-12 w-[60px] shrink-0 items-center justify-center disabled:opacity-40"
    >
      <span className={cn('relative inline-flex h-8 w-[52px] items-center rounded-full transition', checked ? 'bg-brand-600' : 'bg-gray-300 dark:bg-white/20')}>
        <span className={cn('inline-block size-6 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[24px]' : 'translate-x-1')} />
      </span>
    </button>
  );
}

export function ToggleRow({ label, hint, checked, onChange, disabled, changed }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; changed?: boolean }) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center gap-3 py-1.5">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="flex items-center gap-1.5 text-body text-ink">
          {label}
          {changed && <span className="size-2 rounded-full bg-accent" title="Đã chỉnh riêng" />}
        </span>
        {hint && <span className="block text-caption text-muted">{hint}</span>}
      </label>
      <Toggle id={id} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

// ===================== Progress =====================
export function Progress({ value, tone = 'brand', className, label, height = 8 }: { value: number; tone?: 'brand' | 'warn' | 'bad' | 'info' | 'ok' | string; className?: string; label?: string; height?: number }) {
  const color = { brand: 'var(--brand-600)', warn: 'var(--warning)', bad: 'var(--danger)', info: 'var(--info)', ok: 'var(--success)' }[tone] ?? tone;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} className={cn('w-full overflow-hidden rounded-full bg-surface-2', className)} style={{ height }}>
      <div className="h-full rounded-full transition-[width]" style={{ width: `${v * 100}%`, background: color }} />
    </div>
  );
}

// ===================== Module icon =====================
export function ModuleIcon({ icon: Icon, color, size = 40, className }: { icon: LucideIcon; color: string; size?: number; className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full', className)} style={{ width: size, height: size, background: `${color}1F`, color }}>
      <Icon style={{ width: size * 0.52, height: size * 0.52 }} aria-hidden />
    </span>
  );
}

// ===================== List item — spec §2.5 =====================
export function ListItem({ icon, iconColor = '#166534', leading, title, subtitle, meta, right, to, onClick, chevron = true, className, danger }: { icon?: LucideIcon; iconColor?: string; leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; meta?: ReactNode; right?: ReactNode; to?: string; onClick?: () => void; chevron?: boolean; className?: string; danger?: boolean }) {
  const body = (
    <>
      {leading ?? (icon && <ModuleIcon icon={icon} color={iconColor} />)}
      <div className="min-w-0 flex-1">
        <div className={cn('line-clamp-2 break-words text-body font-semibold', danger ? 'text-danger' : 'text-ink')}>{title}</div>
        {subtitle && <div className="line-clamp-2 text-[14px] leading-5 text-muted">{subtitle}</div>}
        {meta && <div className="mt-1 flex flex-wrap items-center gap-1.5">{meta}</div>}
      </div>
      {right && <div className="shrink-0 text-right">{right}</div>}
      {(to || onClick) && chevron && <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />}
    </>
  );
  const cls = cn('flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left', (to || onClick) && 'transition hover:bg-surface-2 active:bg-surface-2', className);
  if (to) return <Link to={to} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

export function ListCard({ children, className }: { children: ReactNode; className?: string }) {
  return <Card className={cn('divide-y divide-line overflow-hidden', className)}>{children}</Card>;
}

// ===================== Avatar =====================
export function Avatar({ name, color = '#166534', size = 40, className, ring, photo }: { name: string; color?: string; size?: number; className?: string; ring?: boolean; photo?: string }) {
  return photo ? (
    <img src={photo} alt="" aria-hidden loading="lazy" className={cn('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-white', className)} style={{ width: size, height: size, background: color }} />
  ) : (
    <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full font-bold text-white', ring && 'ring-2 ring-white', className)} style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

// ===================== Empty state =====================
export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-3 grid size-20 place-items-center rounded-full bg-brand-50 text-brand-600">
        <Icon className="size-9" aria-hidden />
      </span>
      <p className="text-h2 text-ink">{title}</p>
      {text && <p className="mt-1 max-w-xs text-[15px] text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ===================== Form fields =====================
export function Field({ label, hint, error, required, children, className, htmlFor, aside }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; required?: boolean; children: ReactNode; className?: string; htmlFor?: string; aside?: ReactNode }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[15px] font-semibold text-ink-2">
          {label}
          {required && <span className="ml-0.5 text-danger">*</span>}
        </label>
        {aside}
      </div>
      {children}
      {error ? <p className="text-caption font-medium text-danger">{error}</p> : hint ? <p className="text-caption text-muted">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { state?: 'warn' | 'bad'; suffix?: ReactNode; prefixIcon?: LucideIcon }>(function Input({ className, state, suffix, prefixIcon: P, ...rest }, ref) {
  return (
    <div className={cn('flex h-12 items-center gap-2 rounded-[12px] border bg-surface px-3 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-600/20', state === 'bad' ? 'border-danger' : state === 'warn' ? 'border-warning' : 'border-line', className)}>
      {P && <P className="size-5 shrink-0 text-muted" aria-hidden />}
      <input ref={ref} className="h-full w-full min-w-0 bg-transparent text-body text-ink outline-none placeholder:text-muted/70" {...rest} />
      {suffix && <span className="shrink-0 text-[15px] text-muted">{suffix}</span>}
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn('min-h-[96px] w-full rounded-[12px] border border-line bg-surface p-3 text-body text-ink outline-none placeholder:text-muted/70 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20', className)} {...rest} />;
});

export function Select({ value, onChange, options, className, label }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string; label?: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={cn('h-12 w-full rounded-[12px] border border-line bg-surface px-3 text-body text-ink outline-none focus:border-brand-600', className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function Checkbox({ checked, onChange, label, className }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-h-12 cursor-pointer items-center gap-3', className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-6 shrink-0 rounded-md accent-[var(--brand-600)]" />
      <span className="text-body text-ink">{label}</span>
    </label>
  );
}

// ===================== Misc =====================
export function Callout({ tone = 'info', icon: Icon, title, children, className, action }: { tone?: 'info' | 'warn' | 'bad' | 'ok'; icon?: LucideIcon; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode }) {
  const s = {
    info: 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200',
    warn: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
    bad: 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200',
    ok: 'border-green-200 bg-green-50 text-green-900 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-200',
  }[tone];
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-[14px] border p-3.5', s, className)}>
      {Icon && <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />}
      <div className="min-w-0 flex-1 text-[15px] leading-[22px]">
        {title && <div className="font-semibold">{title}</div>}
        {children}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, sub, tone, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'ok' | 'warn' | 'bad'; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-caption text-muted">{label}</div>
      <div className={cn('num truncate text-[20px] font-bold leading-7', tone === 'bad' ? 'text-danger' : tone === 'warn' ? 'text-amber-600' : tone === 'ok' ? 'text-success' : 'text-ink')}>{value}</div>
      {sub && <div className="text-caption text-muted">{sub}</div>}
    </div>
  );
}

export function KV({ k, v, className }: { k: ReactNode; v: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2.5', className)}>
      <dt className="text-[15px] text-muted">{k}</dt>
      <dd className="num text-right text-[15px] font-semibold text-ink">{v}</dd>
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn('border-line', className)} />;
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn('inline-block size-2.5 shrink-0 rounded-full', className)} style={{ background: color }} />;
}

/** Group tag — stage group colours (§6.C.0). */
export function GroupTag({ code, label, color, tint, className }: { code: string; label?: string; color: string; tint: string; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-caption font-bold', className)} style={{ background: tint, color }}>
      {label ?? code}
    </span>
  );
}
