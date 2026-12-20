import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeToggle } from './ThemeToggle';
import { RegistrationMark } from './ui/RegistrationMark';

const setThemeMock = vi.fn();
let currentResolvedTheme = 'dark';

vi.mock('next-themes', () => ({
  useTheme: () => ({
    resolvedTheme: currentResolvedTheme,
    setTheme: setThemeMock,
  }),
}));

describe('ThemeToggle & RegistrationMark', () => {
  beforeEach(() => {
    setThemeMock.mockClear();
    currentResolvedTheme = 'dark';
  });

  it('renders accessible icon toggle button without hydration mismatch', () => {
    const html = renderToStaticMarkup(<ThemeToggle variant="icon" />);
    expect(html).toContain('aria-label="Switch to light mode"');
    expect(html).toContain('type="button"');
  });

  it('renders accessible pill toggle button', () => {
    currentResolvedTheme = 'light';
    const html = renderToStaticMarkup(<ThemeToggle variant="pill" />);
    expect(html).toContain('aria-label="Switch to light mode"');
    expect(html).toContain('type="button"');
  });

  it('renders RegistrationMark with adaptive light/dark blend classes', () => {
    const html = renderToStaticMarkup(<RegistrationMark size="sm" />);
    expect(html).toContain('mix-blend-multiply');
    expect(html).toContain('dark:mix-blend-screen');
  });
});
