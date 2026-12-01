import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TrendingDown, TrendingUp, Check, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, ModuleIcon } from './ui';
import { Sparkline } from './charts';

// ===================== Logo =====================
export function Logo({ variant = 'color', className, full }: { variant?: 'color' | 'white'; className?: string; full?: boolean }) {
  const src = `${import.meta.env.BASE_URL}brand/paa-logo${full ? '-full' : ''}${variant === 'white' ? '-white' : ''}.png`;
  return <img src={src} alt="PAA" className={cn('select-none object-contain', className)} draggable={false} />;
}

// ===================== KPI card — spec §2.5 =====================
export function KpiCard({ icon, color, label, value, unit, delta, deltaGoodWhen = 'up', note, noteTone, spark, to, className }: {
  icon: LucideIcon;
  color: string;
  label: string;
  value: ReactNode;
  unit?: string;
  delta?: { value: string; dir: 'up' | 'down' | 'flat'; text?: string };
  deltaGoodWhen?: 'up' | 'down';
  note?: ReactNode;
  noteTone?: 'ok' | 'warn' | 'bad';
  spark?: number[];
  to?: string;
  className?: string;
}) {
  const good = delta && delta.dir !== 'flat' && delta.dir === deltaGoodWhen;
  const DIcon = delta?.dir === 'down' ? TrendingDown : TrendingUp;
  const body = (
    <>
      <div className="flex flex-col items-start gap-1.5 min-[420px]:flex-row min-[420px]:items-center min-[420px]:gap-2">
        <ModuleIcon icon={icon} color={color} size={32} />
        <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium leading-4 text-muted sm:text-[14px] sm:leading-5" title={label}>{label}</span>
      </div>
      <div className="mt-2 min-w-0">
        <span className="num text-display text-ink">{value}</span>
        {unit && <span className="ml-1 text-[15px] font-medium text-muted">{unit}</span>}
      </div>
      <div className="mt-1 flex min-h-6 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-caption">
          {delta && delta.dir !== 'flat' && (
            <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap font-semibold num', good ? 'text-success' : 'text-danger')}>
              <DIcon className="size-3.5" aria-hidden />
              {delta.value}
              {delta.text && <span className="font-normal text-muted">&nbsp;{delta.text}</span>}
            </span>
          )}
          {note && (
            <span className={cn('inline-flex items-center gap-0.5 font-semibold', noteTone === 'ok' ? 'text-success' : noteTone === 'warn' ? 'text-amber-600' : noteTone === 'bad' ? 'text-danger' : 'text-muted')}>
              {note}
              {noteTone === 'ok' && <Check className="size-3.5" aria-label="đạt" />}
              {(noteTone === 'warn' || noteTone === 'bad') && <TriangleAlert className="size-3.5" aria-label="cảnh báo" />}
            </span>
          )}
        </div>
        {spark && <Sparkline values={spark} color={color} width={52} height={22} />}
      </div>
    </>
  );
  const cls = cn('block p-3.5 sm:p-4', to && 'transition hover:shadow-md active:scale-[0.99]', className);
  return <Card className={cn('min-w-0', !to && cls)}>{to ? <Link to={to} className={cls}>{body}</Link> : body}</Card>;
}

// ===================== Responsive table: cards on mobile, table ≥ md =====================
export interface Column<T> {
  key: string;
  label: string;
  render: (r: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
  /** Hide from mobile card meta row */
  hideMobile?: boolean;
}

export function DataTable<T>({ rows, columns, rowKey, card, onRow, rowHref, empty, className }: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  /** Custom mobile card; defaults to first column as title + rest as key/values */
  card?: (r: T) => ReactNode;
  onRow?: (r: T) => void;
  rowHref?: (r: T) => string;
  empty?: ReactNode;
  className?: string;
}) {
  const navigate = useNavigate();
  if (!rows.length) return <>{empty}</>;
  return (
    <div className={className}>
      {/* mobile */}
      <div className="space-y-2.5 md:hidden">
        {rows.map((r) => {
          const inner = card ? card(r) : (
            <div className="p-3.5">
              <div className="font-semibold text-ink">{columns[0].render(r)}</div>
              <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                {columns.slice(1).filter((c) => !c.hideMobile).map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-caption text-muted">{c.label}</dt>
                    <dd className="num truncate text-[15px] font-medium text-ink">{c.render(r)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          );
          const href = rowHref?.(r);
          return (
            <Card key={rowKey(r)} className="overflow-hidden">
              {href ? <Link to={href} className="block active:bg-surface-2">{inner}</Link> : onRow ? <button type="button" className="block w-full text-left active:bg-surface-2" onClick={() => onRow(r)}>{inner}</button> : inner}
            </Card>
          );
        })}
      </div>
      {/* tablet / desktop */}
      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b border-line bg-surface-2/60">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('whitespace-nowrap px-4 py-3 text-[13px] font-semibold uppercase tracking-wide text-muted', c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left')}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const href = rowHref?.(r);
              return (
                <tr key={rowKey(r)} className={cn('border-b border-line/70 last:border-0', (href || onRow) && 'cursor-pointer hover:bg-surface-2')} onClick={() => (onRow ? onRow(r) : href ? navigate(href) : undefined)}>
                  {columns.map((c) => (
                    <td key={c.key} className={cn('num px-4 py-3 text-ink', c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left', c.className)}>
                      {c.render(r)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/** Grid of KPI cards: 2 cols mobile, 4 desktop. */
export function KpiGrid({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return <div className={cn('grid grid-cols-2 gap-3', cols === 3 ? 'lg:grid-cols-3' : cols === 4 ? 'lg:grid-cols-4' : '')}>{children}</div>;
}

export function AlertRow({ level, title, desc, to, action }: { level: 'cao' | 'tb' | 'thap'; title: string; desc?: string; to: string; action?: string }) {
  const color = level === 'cao' ? 'var(--danger)' : level === 'tb' ? 'var(--warning)' : 'var(--info)';
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">{title}</span>
        {desc && <span className="block truncate text-caption text-muted">{desc}</span>}
      </span>
      {action && <span className="shrink-0 text-[14px] font-semibold text-brand-600">{action}</span>}
    </Link>
  );
}
