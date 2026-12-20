import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConfirmDialog } from './ConfirmDialog';
import { Combobox } from './Combobox';
import { ListToolbar } from './ListToolbar';

describe('UI interactive primitives (SSR)', () => {
  it('renders ConfirmDialog only when open is true', () => {
    const closedHtml = renderToStaticMarkup(
      <ConfirmDialog
        open={false}
        onOpenChange={vi.fn()}
        title="Delete?"
        description="Are you sure?"
        onConfirm={vi.fn()}
      />
    );
    expect(closedHtml).toBe('');

    const openHtml = renderToStaticMarkup(
      <ConfirmDialog
        open
        onOpenChange={vi.fn()}
        title="Void payment?"
        description="Balances will revert."
        confirmLabel="Void Payment"
        onConfirm={vi.fn()}
      />
    );
    expect(openHtml).toContain('role="alertdialog"');
    expect(openHtml).toContain('Void payment?');
    expect(openHtml).toContain('Void Payment');
  });

  it('renders Combobox with selected option label and clear button when resetValue is set', () => {
    const html = renderToStaticMarkup(
      <Combobox
        options={[
          { value: 'c1', label: 'Acme Prints' },
          { value: 'c2', label: 'Beta Press' },
        ]}
        value="c1"
        onValueChange={vi.fn()}
        resetValue="ALL"
        resetLabel="All Customers"
      />
    );
    expect(html).toContain('Acme Prints');
    expect(html).toContain('aria-label="Clear selection"');
  });

  it('renders ListToolbar active filter chips and Clear all button', () => {
    const html = renderToStaticMarkup(
      <ListToolbar
        search=""
        onSearchChange={vi.fn()}
        activeFilters={[
          { key: 'status', label: 'Status: UNPAID', onClear: vi.fn() },
          { key: 'customer', label: 'Customer: Acme', onClear: vi.fn() },
        ]}
        onClearAll={vi.fn()}
      />
    );
    expect(html).toContain('Status: UNPAID');
    expect(html).toContain('Customer: Acme');
    expect(html).toContain('Clear all');
  });
});
