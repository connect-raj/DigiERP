'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LowStockProduct } from '../../_lib/dashboard-types';
import EmptyState from './EmptyState';

interface LowStockAlertsProps {
  data: LowStockProduct[];
}

type ViewMode = 'list' | 'line';

const VIEW_LABEL: Record<ViewMode, string> = {
  list: 'List',
  line: 'By Product Line',
};

function groupByLine(data: LowStockProduct[]) {
  const groups = new Map<string, { lineName: string; items: LowStockProduct[] }>();

  for (const product of data) {
    const existing = groups.get(product.lineId);
    if (existing) {
      existing.items.push(product);
    } else {
      groups.set(product.lineId, {
        lineName: product.lineName,
        items: [product],
      });
    }
  }

  return [...groups.entries()]
    .map(([lineId, group]) => ({ lineId, ...group }))
    .sort((a, b) => a.lineName.localeCompare(b.lineName));
}

function LowStockRow({ product, onClick }: { product: LowStockProduct; onClick: () => void }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <button
        onClick={onClick}
        className="text-on-surface hover:text-accent-cyan truncate text-left text-sm font-medium transition-colors"
      >
        {product.productName}
      </button>
      <span className="bg-status-error/10 text-status-error shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums">
        {product.currentStock} / {product.lowerStockLimit}
      </span>
    </li>
  );
}

export default function LowStockAlerts({ data }: LowStockAlertsProps) {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>('list');
  const goToProduct = (productId: string) => router.push(`/products/${productId}`);

  if (data.length === 0) {
    return <EmptyState icon="task_alt" message="All products are above their stock limit." />;
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="border-border bg-surface-container inline-flex w-fit overflow-hidden rounded-lg border p-0.5">
        {(['list', 'line'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setView(mode)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              view === mode
                ? 'bg-surface-container-low text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {VIEW_LABEL[mode]}
          </button>
        ))}
      </div>

      {view === 'list' ? (
        <ul className="divide-border divide-y">
          {data.map((product) => (
            <LowStockRow
              key={product.productId}
              product={product}
              onClick={() => goToProduct(product.productId)}
            />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-4">
          {groupByLine(data).map((group) => (
            <div key={group.lineId}>
              <p className="text-on-surface-variant mb-1.5 text-[10px] font-semibold tracking-wider uppercase">
                {group.lineName}
              </p>
              <ul className="divide-border divide-y">
                {group.items.map((product) => (
                  <LowStockRow
                    key={product.productId}
                    product={product}
                    onClick={() => goToProduct(product.productId)}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
