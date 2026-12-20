'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  variant?: 'icon' | 'pill';
  className?: string;
}

export function ThemeToggle({ variant = 'icon', className }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const isDark = !mounted || resolvedTheme === 'dark';
  const nextTheme = isDark ? 'light' : 'dark';
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={() => setTheme(nextTheme)}
        aria-label={label}
        title={label}
        className={cn(
          'border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
          className
        )}
      >
        {mounted ? (
          isDark ? (
            <>
              <Sun className="text-accent-yellow size-3.5" aria-hidden />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="text-accent-cyan size-3.5" aria-hidden />
              <span>Dark</span>
            </>
          )
        ) : (
          <span className="inline-block h-3.5 w-10" aria-hidden />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme)}
      aria-label={label}
      title={label}
      className={cn(
        'border-border bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex size-8 items-center justify-center rounded-lg border transition-colors',
        className
      )}
    >
      {mounted ? (
        isDark ? (
          <Sun className="size-4" aria-hidden />
        ) : (
          <Moon className="size-4" aria-hidden />
        )
      ) : (
        <span className="size-4" aria-hidden />
      )}
    </button>
  );
}
