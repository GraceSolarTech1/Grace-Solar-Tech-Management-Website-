'use client';

import React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StageStatus } from '@/types';

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'bg-gst-surface border border-gst-border rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
        className
      )}
    >
      {children}
    </div>
  );
}

export type BadgeTone = 'green' | 'forest' | 'warning' | 'error' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  green: 'bg-gst-accent-soft text-gst-figure border-gst-accent-border',
  forest: 'bg-gst-primary text-gst-on-primary border-gst-primary',
  warning: 'bg-[#E5A83B]/15 text-gst-warning-text border-[#E5A83B]/40',
  error: 'bg-[#C84D4D]/10 text-gst-error-text border-[#C84D4D]/30',
  neutral: 'bg-gst-canvas text-gst-ink border-gst-border',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function getStageTone(status: StageStatus): BadgeTone {
  switch (status) {
    case 'Completed':
    case 'Replaced':
    case 'Redeemed':
    case 'Not required':
    case 'Not applicable':
      return 'green';
    case 'In progress':
    case 'Scheduled':
      return 'forest';
    case 'Needs review':
      return 'error';
    case 'Pending':
    case 'Replacement pending':
    case 'Redemption pending':
      return 'warning';
    case 'Not reviewed':
    case 'Not scheduled':
    default:
      return 'neutral';
  }
}

export function Modal({
  open,
  onClose,
  title,
  maxWidth = 'max-w-2xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className={cn(
          'w-full bg-gst-surface border border-gst-border rounded-2xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden',
          maxWidth
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gst-border bg-gst-canvas">
          <h2 className="text-base font-semibold text-gst-forest">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-gst-muted hover:text-gst-ink hover:bg-gst-light transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm text-gst-ink leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg border border-gst-border bg-gst-surface hover:bg-gst-canvas text-xs font-medium text-gst-ink cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={cn(
            'px-4 py-2 rounded-lg text-xs font-medium cursor-pointer',
            danger
              ? 'bg-[#C84D4D] hover:bg-[#B03D3D] text-white'
              : 'bg-gst-primary hover:bg-gst-deep text-gst-on-primary'
          )}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl bg-gst-accent-soft text-gst-figure flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-gst-forest">{title}</h3>
      <p className="text-xs text-gst-muted max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
