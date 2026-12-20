import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DashboardSkeleton,
  DetailPageSkeleton,
  FormPageSkeleton,
  LedgerSkeleton,
  MediaGridSkeleton,
  Skeleton,
  StatStripSkeleton,
  TableCardSkeleton,
  TableRowsSkeleton,
} from './Skeleton';

describe('ERP Skeleton components', () => {
  it('renders base Skeleton with aria-hidden and animate-pulse', () => {
    const html = renderToStaticMarkup(<Skeleton className="h-4 w-24" />);
    expect(html).toContain('data-slot="skeleton"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('animate-pulse');
  });

  it('renders TableRowsSkeleton with requested row and cell counts', () => {
    const html = renderToStaticMarkup(
      <table>
        <tbody>
          <TableRowsSkeleton rows={3} cols={4} />
        </tbody>
      </table>
    );
    expect(html.match(/data-slot="table-row-skeleton"/g)).toHaveLength(3);
    expect(html.match(/<td /g)).toHaveLength(12);
  });

  it('renders TableCardSkeleton with optional stat strip and toolbar', () => {
    const html = renderToStaticMarkup(<TableCardSkeleton rows={5} cols={4} statCount={3} />);
    expect(html).toContain('data-slot="table-card-skeleton"');
    expect(html).toContain('data-slot="stat-strip-skeleton"');
    expect(html.match(/data-slot="table-row-skeleton"/g)).toHaveLength(5);
  });

  it('renders DetailPageSkeleton, FormPageSkeleton, MediaGridSkeleton, LedgerSkeleton, and DashboardSkeleton', () => {
    const detailHtml = renderToStaticMarkup(
      <DetailPageSkeleton kpiCount={2} cards={2} showTable />
    );
    expect(detailHtml).toContain('data-slot="detail-page-skeleton"');
    expect(detailHtml).toContain('data-slot="stat-strip-skeleton"');

    const formHtml = renderToStaticMarkup(<FormPageSkeleton sections={2} fieldsPerSection={3} />);
    expect(formHtml).toContain('data-slot="form-page-skeleton"');

    const mediaHtml = renderToStaticMarkup(<MediaGridSkeleton count={6} />);
    expect(mediaHtml).toContain('data-slot="media-grid-skeleton"');
    expect(mediaHtml.match(/data-slot="skeleton"/g)).toHaveLength(6);

    const ledgerHtml = renderToStaticMarkup(<LedgerSkeleton rows={4} />);
    expect(ledgerHtml).toContain('data-slot="ledger-skeleton"');
    expect(ledgerHtml.match(/data-slot="table-row-skeleton"/g)).toHaveLength(4);

    const dashHtml = renderToStaticMarkup(<DashboardSkeleton />);
    expect(dashHtml).toContain('data-slot="dashboard-skeleton"');

    const stripHtml = renderToStaticMarkup(<StatStripSkeleton count={4} />);
    expect(stripHtml).toContain('data-slot="stat-strip-skeleton"');
  });
});
