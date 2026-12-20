'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Dashboard route error:', error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="bg-surface-container-low border-border w-full max-w-md rounded-2xl border p-6 text-center shadow-sm">
        <div className="bg-status-error/15 text-status-error mx-auto mb-4 flex size-12 items-center justify-center rounded-full">
          <AlertTriangle className="size-6" aria-hidden />
        </div>
        <h2 className="font-heading text-primary text-lg font-semibold">Something went wrong</h2>
        <p className="text-on-surface-variant mt-1.5 text-sm">
          An unexpected error occurred while rendering this module. You can retry or return to the
          dashboard.
        </p>
        {error.digest && (
          <p className="text-on-surface-variant/70 mt-2 font-mono text-[11px]">
            Ref: {error.digest}
          </p>
        )}
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button type="button" onClick={reset}>
            <RotateCcw className="size-4" aria-hidden />
            Try Again
          </Button>
          <Button asChild variant="outline">
            <Link href="/">
              <Home className="size-4" aria-hidden />
              Dashboard
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
