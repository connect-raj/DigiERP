import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import LoginPage from './page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({
    resolvedTheme: 'dark',
    setTheme: vi.fn(),
  }),
}));

describe('LoginPage', () => {
  it('renders ERP login workspace, form controls, and theme toggle', () => {
    const html = renderToStaticMarkup(<LoginPage />);
    expect(html).toContain('Sign in to workspace');
    expect(html).toContain('name="username"');
    expect(html).toContain('name="password"');
    expect(html).toContain('Sign In');
    expect(html).toContain('Switch to light mode');
    expect(html).toContain('Inventory &amp; Stock Control');
    expect(html).toContain('GST Tax Invoicing');
  });
});
