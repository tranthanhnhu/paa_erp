import { useState, type ReactNode } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
  BarChart, Bar, PieChart, Pie, Cell, type TooltipProps,
} from 'recharts';
import { Table2, ChartColumn } from 'lucide-react';
import { useApp } from '@/store/app';
import { num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Card } from './ui';

// Validated categorical palette (dataviz reference, fixed order — never cycled).
const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

export function useChartTheme() {
  const dark = useApp((s) => s.theme === 'dark');
  return {
    series: dark ? SERIES_DARK : SERIES_LIGHT,
    grid: dark ? '#2a322c' : '#eceef0',
    axis: dark ? '#9ca3af' : '#6b7280',
    text: dark ? '#f3f4f6' : '#111827',
    surface: dark ? '#151a16' : '#ffffff',
    norm: dark ? '#d1d5db' : '#374151',
  };
}

export interface SeriesDef {
  key: string;
  label: string;
  /** index into the fixed categorical order */
  slot: number;
}

function ChartTooltip({ active, payload, label, unit, digits = 0 }: TooltipProps<number, string> & { unit?: string; digits?: number }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[12px] border border-line bg-surface px-3 py-2 text-[13px] shadow-lg">
      <div className="mb-1 font-semibold text-ink">{label}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2 text-ink-2">
          <span className="size-2.5 rounded-full" style={{ background: p.color }} />
          <span className="flex-1">{p.name}</span>
          <span className="num font-semibold text-ink">{num(Number(p.value), digits)}{unit ? ` ${unit}` : ''}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          {i.dashed ? <span className="w-4 border-t-2 border-dashed" style={{ borderColor: i.color }} /> : <span className="size-2.5 rounded-full" style={{ background: i.color }} />}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Card wrapper with a chart ⇄ table toggle (a11y: table view always available). */
export function ChartCard<T extends Record<string, unknown>>({ title, subtitle, children, rows, columns, legend, className, action }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode; rows?: T[]; columns?: { key: keyof T & string; label: string; fmt?: (v: unknown, r: T) => ReactNode }[]; legend?: ReactNode; className?: string; action?: ReactNode }) {
  const [table, setTable] = useState(false);
  return (
    <Card className={cn('p-4', className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[17px] font-semibold text-ink">{title}</h3>
          {subtitle && <p className="text-caption text-muted">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          {action}
          {rows && columns && (
            <button type="button" onClick={() => setTable(!table)} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2" aria-label={table ? 'Xem biểu đồ' : 'Xem dạng bảng'} title={table ? 'Xem biểu đồ' : 'Xem dạng bảng'}>
              {table ? <ChartColumn className="size-5" /> : <Table2 className="size-5" />}
            </button>
          )}
        </div>
      </div>
      {legend && !table && <div className="mb-2">{legend}</div>}
      {table && rows && columns ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-[14px]">
            <thead className="sticky top-0 bg-surface">
              <tr>{columns.map((c) => <th key={c.key} className="border-b border-line py-2 pr-3 text-left font-semibold text-muted">{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-line/60">
                  {columns.map((c) => <td key={c.key} className="num py-2 pr-3 text-ink">{c.fmt ? c.fmt(r[c.key], r) : typeof r[c.key] === 'number' ? num(r[c.key] as number, 2) : String(r[c.key] ?? '')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </Card>
  );
}

export function LineTrend({ data, xKey, series, norm, height = 220, unit, digits = 2, yDomain, curve = 'monotone' }: { data: Record<string, unknown>[]; xKey: string; series: SeriesDef[]; norm?: { value?: number; key?: string; label: string }; height?: number; unit?: string; digits?: number; yDomain?: [number | string, number | string]; curve?: 'monotone' | 'linear' }) {
  const t = useChartTheme();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={t.grid} vertical={false} />
          <XAxis dataKey={xKey} tick={{ fill: t.axis, fontSize: 12 }} tickLine={false} axisLine={{ stroke: t.grid }} interval="preserveStartEnd" />
          <YAxis allowDecimals={digits > 0} tick={{ fill: t.axis, fontSize: 12 }} tickLine={false} axisLine={false} width={44} domain={yDomain ?? ['auto', 'auto']} tickFormatter={(v) => num(v, digits)} />
          <Tooltip content={<ChartTooltip unit={unit} digits={digits} />} cursor={{ stroke: t.axis, strokeDasharray: '3 3' }} />
          {norm?.value != null && <ReferenceLine y={norm.value} stroke={t.norm} strokeDasharray="6 4" strokeWidth={1.5} />}
          {norm?.key && <Line type="monotone" dataKey={norm.key} name={norm.label} stroke={t.norm} strokeDasharray="6 4" strokeWidth={1.5} dot={false} activeDot={false} />}
          {series.map((s) => (
            <Line key={s.key} type={curve} dataKey={s.key} name={s.label} stroke={t.series[s.slot]} strokeWidth={curve === 'linear' ? 2.5 : 2} dot={{ r: 3, strokeWidth: 2, fill: t.surface }} activeDot={{ r: 5, stroke: t.surface, strokeWidth: 2 }} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Bars({ data, xKey, series, stacked, height = 220, unit, digits = 0, norm, horizontal, yFmt }: { data: Record<string, unknown>[]; xKey: string; series: SeriesDef[]; stacked?: boolean; height?: number; unit?: string; digits?: number; norm?: number; horizontal?: boolean; yFmt?: (v: number) => string }) {
  const t = useChartTheme();
  const fmt = yFmt ?? ((v: number) => num(v, digits));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, left: horizontal ? 8 : -4, bottom: 0 }} barGap={2} barCategoryGap="28%">
          <CartesianGrid stroke={t.grid} vertical={horizontal} horizontal={!horizontal} />
          {horizontal
            ? [<XAxis key="x" type="number" allowDecimals={digits > 0} tick={{ fill: t.axis, fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={fmt} />,
              <YAxis key="y" type="category" dataKey={xKey} tick={{ fill: t.axis, fontSize: 12 }} tickLine={false} axisLine={false} width={56} />]
            : [<XAxis key="x" dataKey={xKey} tick={{ fill: t.axis, fontSize: 12 }} tickLine={false} axisLine={{ stroke: t.grid }} />,
              <YAxis key="y" allowDecimals={digits > 0} tick={{ fill: t.axis, fontSize: 12 }} tickLine={false} axisLine={false} width={48} tickFormatter={fmt} />]}
          <Tooltip content={<ChartTooltip unit={unit} digits={digits} />} cursor={{ fill: t.grid, opacity: 0.5 }} />
          {norm != null && (horizontal ? <ReferenceLine x={norm} stroke={t.norm} strokeDasharray="6 4" /> : <ReferenceLine y={norm} stroke={t.norm} strokeDasharray="6 4" />)}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stackId={stacked ? 'a' : undefined}
              fill={t.series[s.slot]}
              stroke={t.surface}
              strokeWidth={stacked ? 1 : 0}
              radius={stacked ? (i === series.length - 1 ? (horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0) : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
              maxBarSize={36}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ data, height = 200, center, unit }: { data: { label: string; value: number; slot: number }[]; height?: number; center?: ReactNode; unit?: string }) {
  const t = useChartTheme();
  return (
    <div className="relative w-full" style={{ height }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="92%" paddingAngle={1.5} stroke={t.surface} strokeWidth={2} isAnimationActive={false}>
            {data.map((d) => <Cell key={d.label} fill={t.series[d.slot]} />)}
          </Pie>
          <Tooltip content={<ChartTooltip unit={unit} />} />
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>}
    </div>
  );
}

/** Mini sparkline for KPI cards (no axes, no hover — decorative trend). */
export function Sparkline({ values, color = 'var(--brand-600)', width = 72, height = 24 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (width - 4) + 2},${height - 2 - ((v - min) / span) * (height - 4)}`);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0">
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1].split(',')[0]} cy={pts[pts.length - 1].split(',')[1]} r={2.5} fill={color} />
    </svg>
  );
}
