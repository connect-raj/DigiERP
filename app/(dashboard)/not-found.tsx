import Link from 'next/link';
import { ArrowLeft, FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DashboardNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="bg-surface-container-low border-border w-full max-w-md rounded-2xl border p-8 text-center shadow-sm">
        <div className="bg-surface-container-high text-on-surface-variant mx-auto mb-4 flex size-12 items-center justify-center rounded-full">
          <FileQuestion className="size-6" aria-hidden />
        </div>
        <p className="text-accent-cyan font-mono text-xs font-semibold tracking-widest uppercase">
          404 — Not Found
        </p>
        <h1 className="font-heading text-primary mt-1.5 text-xl font-semibold">
          Module or record not found
        </h1>
        <p className="text-on-surface-variant mt-2 text-sm">
          Verify the URL or return to the operations dashboard.
        </p>
        <div className="mt-6 flex justify-center">
          <Button asChild>
            <Link href="/">
              <ArrowLeft className="size-4" aria-hidden />
              Return to Dashboard
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
