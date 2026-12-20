'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  PackageCheck,
  Receipt,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { RegistrationMark } from '@/components/ui/RegistrationMark';
import { sanitizeReturnTo } from '@/lib/safe-redirect';

const CAPABILITIES = [
  {
    icon: PackageCheck,
    title: 'Inventory & Stock Control',
    description: 'Real-time SKU tracking, colour sets, and low-stock alerts.',
  },
  {
    icon: Truck,
    title: 'Dispatch & Challans',
    description: 'Seamless challan generation, freight tracking, and billing queues.',
  },
  {
    icon: Receipt,
    title: 'GST Tax Invoicing',
    description: 'Automated CGST/SGST/IGST computation and PDF tax invoices.',
  },
  {
    icon: BookOpen,
    title: 'Ledgers & Receivables',
    description: 'Customer running balances, credit limits, and payment allocation.',
  },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<{
    username?: string;
    password?: string;
  }>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setValidationErrors({});

    const errors: typeof validationErrors = {};
    if (!username.trim()) {
      errors.username = 'Username is required';
    }
    if (!password) {
      errors.password = 'Password is required';
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setApiError(
          data.error?.message || data.error || 'Invalid username or password. Please try again.'
        );
        setIsSubmitting(false);
      } else {
        const from = new URLSearchParams(window.location.search).get('from');
        const destination = sanitizeReturnTo(from, window.location.origin);
        router.push(destination);
      }
    } catch {
      setApiError('Network error. Unable to contact authentication server.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-background text-on-surface flex min-h-screen w-full flex-col lg:flex-row">
      {/* Left Brand & ERP Overview Panel (Desktop) */}
      <aside className="dark relative hidden flex-col justify-between overflow-hidden border-r border-white/10 bg-[#0a0b0d] p-10 text-[#e5e7eb] lg:flex lg:w-[46%] xl:w-[44%]">
        {/* Subtle technical grid pattern */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        {/* Subtle CMYK ambient glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#22d3ee]/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-[#ec4899]/10 blur-3xl"
        />

        {/* Brand mark */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#16181d]">
            <RegistrationMark size="sm" />
          </div>
          <div>
            <span className="font-heading text-lg font-semibold tracking-tight text-white">
              DigiERP
            </span>
            <p className="text-[11px] font-medium tracking-widest text-[#9ba1ac] uppercase">
              InkStream Distribution
            </p>
          </div>
        </div>

        {/* Center value statement + module grid */}
        <div className="relative z-10 my-auto py-10">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-[#22d3ee]">
            <span className="size-1.5 rounded-full bg-[#22d3ee]" aria-hidden />
            Enterprise Resource Planning
          </div>
          <h1 className="font-heading text-3xl leading-tight font-semibold tracking-tight text-white xl:text-4xl">
            Unified Operations for Print &amp; Ink Distribution.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#9ba1ac]">
            Manage procurement, inventory, dispatch challans, GST billing, and customer ledgers from
            one precision workspace.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-white/10 bg-[#131519]/90 p-4 backdrop-blur-sm"
                >
                  <div className="mb-2 flex items-center gap-2 text-[#22d3ee]">
                    <Icon className="size-4" aria-hidden />
                    <h2 className="text-xs font-semibold text-white">{item.title}</h2>
                  </div>
                  <p className="text-xs leading-relaxed text-[#9ba1ac]">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-[#9ba1ac]">
          <span>© 2026 DigiERP Systems</span>
          <span className="flex items-center gap-2 font-mono text-[11px]">
            <span className="size-2 rounded-full bg-[#34d399]" aria-hidden />
            Operations Ready
          </span>
        </div>
      </aside>

      {/* Right Sign-In Workspace */}
      <div className="flex flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between px-6 py-4 sm:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="border-border bg-surface-container-low flex h-9 w-9 items-center justify-center rounded-lg border">
              <RegistrationMark size="sm" />
            </div>
            <div>
              <span className="font-heading text-primary text-base font-semibold tracking-tight">
                DigiERP
              </span>
              <p className="text-on-surface-variant text-[10px] font-medium tracking-widest uppercase">
                InkStream
              </p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle variant="pill" />
          </div>
        </header>

        {/* Form Container */}
        <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
          <div className="w-full max-w-[400px]">
            <div className="bg-surface-container-low border-border rounded-2xl border p-6 shadow-sm sm:p-8">
              <div className="mb-6">
                <h2 className="font-heading text-primary text-2xl font-semibold tracking-tight">
                  Sign in to workspace
                </h2>
                <p className="text-on-surface-variant mt-1.5 text-sm">
                  Enter your credentials to access the ERP dashboard.
                </p>
              </div>

              {apiError && (
                <div
                  role="alert"
                  className="border-status-error/30 bg-status-error/10 text-status-error mb-5 flex items-start gap-2.5 rounded-lg border p-3 text-sm"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{apiError}</span>
                </div>
              )}

              <form className="space-y-4" onSubmit={handleSubmit} noValidate>
                {/* Username */}
                <div>
                  <label
                    htmlFor="username"
                    className="text-on-surface mb-1.5 block text-xs font-medium"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <User
                      className="text-on-surface-variant pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                      aria-hidden
                    />
                    <input
                      id="username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      placeholder="Enter your username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(validationErrors.username) || undefined}
                      className="bg-surface-container border-border text-on-surface placeholder:text-on-surface-variant/70 focus:border-ring focus:ring-ring/20 aria-invalid:border-status-error h-10 w-full rounded-lg border pr-3 pl-9 text-sm transition-colors focus:ring-2 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  {validationErrors.username && (
                    <p className="text-status-error mt-1 flex items-center gap-1 text-xs">
                      <AlertCircle className="size-3.5" aria-hidden />
                      {validationErrors.username}
                    </p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="password"
                    className="text-on-surface mb-1.5 block text-xs font-medium"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="text-on-surface-variant pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                      aria-hidden
                    />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(validationErrors.password) || undefined}
                      className="bg-surface-container border-border text-on-surface placeholder:text-on-surface-variant/70 focus:border-ring focus:ring-ring/20 aria-invalid:border-status-error h-10 w-full rounded-lg border pr-10 pl-9 text-sm transition-colors focus:ring-2 focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      disabled={isSubmitting}
                      className="text-on-surface-variant hover:text-on-surface absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden />
                      ) : (
                        <Eye className="size-4" aria-hidden />
                      )}
                    </button>
                  </div>
                  {validationErrors.password && (
                    <p className="text-status-error mt-1 flex items-center gap-1 text-xs">
                      <AlertCircle className="size-3.5" aria-hidden />
                      {validationErrors.password}
                    </p>
                  )}
                </div>

                {/* Remember me */}
                <div className="flex items-center justify-between pt-0.5">
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      disabled={isSubmitting}
                      className="border-border bg-surface-container accent-secondary size-4 rounded border"
                    />
                    <span className="text-on-surface-variant">Keep me signed in</span>
                  </label>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-primary text-on-primary hover:bg-primary/90 mt-2 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-all active:scale-[0.99] disabled:cursor-wait disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="size-4" aria-hidden />
                    </>
                  )}
                </button>
              </form>

              <div className="border-border mt-6 flex items-center justify-center gap-2 border-t pt-5">
                <ShieldCheck className="text-status-success size-4" aria-hidden />
                <span className="text-on-surface-variant text-xs font-medium">
                  Encrypted session authentication
                </span>
              </div>
            </div>

            <p className="text-on-surface-variant/70 mt-6 text-center text-xs lg:hidden">
              © 2026 DigiERP Systems
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
