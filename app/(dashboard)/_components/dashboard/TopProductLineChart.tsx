'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import type { TooltipContentProps } from 'recharts';
import type { TopLinePoint } from '../../_lib/dashboard-types';

interface TopProductLineChartProps {
  data: TopLinePoint[];
}

function formatInr(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatCompactInr(value: number) {
  return new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function ProductLineTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const value = payload[0]?.value;
  if (typeof value !== 'number') return null;

  return (
    <div className="bg-popover border-border rounded-lg border px-3 py-2 shadow-lg">
      <p className="text-on-surface-variant mb-1 text-[11px]">{label}</p>
      <div className="flex items-center gap-2">
        <span className="bg-accent-cyan h-[2px] w-3 shrink-0" />
        <span className="text-on-surface font-mono text-sm font-semibold tabular-nums">
          {formatInr(value)}
        </span>
      </div>
    </div>
  );
}

export default function TopProductLineChart({ data }: TopProductLineChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex h-[260px] flex-col items-center justify-center gap-2">
        <span className="material-symbols-outlined text-on-surface-variant text-[32px]">
          bar_chart
        </span>
        <p className="text-body-md text-on-surface-variant">
          No product line sales in this period.
        </p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 8, right: 24, left: 0, bottom: 0 }}
        barCategoryGap={8}
      >
        <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
        <XAxis
          type="number"
          tickFormatter={formatCompactInr}
          tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="lineName"
          tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={110}
        />
        <Tooltip
          content={ProductLineTooltip}
          cursor={{ fill: 'var(--surface-container-high)', opacity: 0.5 }}
        />
        <Bar dataKey="amount" fill="var(--chart-line)" radius={[0, 4, 4, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  );
}
