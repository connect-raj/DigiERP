import Link from 'next/link';
import { ArrowLeft, FileQuestion } from 'lucide-react';
import { RegistrationMark } from '@/components/ui/RegistrationMark';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="bg-background text-on-surface flex min-h-screen flex-col items-center justify-center p-6">
      <div className="bg-surface-container-low border-border w-full max-w-md rounded-2xl border p-8 text-center shadow-sm">
        <div className="mb-4 flex items-center justify-center gap-2">
          <RegistrationMark size="sm" />
          <span className="font-heading text-primary text-sm font-semibold">DigiERP</span>
        </div>
        <div className="bg-surface-container-high text-on-surface-variant mx-auto mb-4 flex size-12 items-center justify-center rounded-full">
          <FileQuestion className="size-6" aria-hidden />
        </div>
        <p className="text-accent-cyan font-mono text-xs font-semibold tracking-widest uppercase">
          404 — Not Found
        </p>
        <h1 className="font-heading text-primary mt-1.5 text-xl font-semibold">
          Page or record not found
        </h1>
        <p className="text-on-surface-variant mt-2 text-sm">
          The page you requested does not exist or may have been moved.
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
