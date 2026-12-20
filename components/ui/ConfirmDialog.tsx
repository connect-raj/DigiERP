'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, HelpCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'destructive' | 'default';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'destructive',
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onOpenChange]);

  if (!open) return null;

  const isDestructive = variant === 'destructive';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xs"
        onClick={() => {
          if (!loading) onOpenChange(false);
        }}
      />
      <div className="bg-surface-container-low border-border relative z-10 w-full max-w-md overflow-hidden rounded-xl border p-6 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div
            className={
              isDestructive
                ? 'bg-status-error/15 text-status-error flex size-10 shrink-0 items-center justify-center rounded-full'
                : 'bg-secondary/15 text-secondary flex size-10 shrink-0 items-center justify-center rounded-full'
            }
          >
            {isDestructive ? (
              <AlertTriangle className="size-5" aria-hidden />
            ) : (
              <HelpCircle className="size-5" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id="confirm-dialog-title"
              className="font-heading text-primary text-base font-semibold"
            >
              {title}
            </h3>
            <div
              id="confirm-dialog-desc"
              className="text-on-surface-variant mt-1.5 text-sm leading-relaxed"
            >
              {description}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={isDestructive ? 'destructive' : 'default'}
            onClick={onConfirm}
            disabled={loading}
            className={
              isDestructive
                ? 'bg-status-error hover:bg-status-error/90 dark:bg-status-error dark:hover:bg-status-error/90 text-white dark:text-white'
                : undefined
            }
          >
            {loading && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
