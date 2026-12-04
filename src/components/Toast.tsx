import React from 'react';
import { RotateCcw, X } from 'lucide-react';

export interface ToastData {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  actionBusy?: boolean;
}

interface ToastProps {
  toast: ToastData | null;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="paper-card fixed bottom-5 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-40 w-[calc(100%-2rem)] max-w-sm rounded-xl px-4 py-3 flex items-center justify-between gap-3"
    >
      <span className="text-sm font-medium text-[#1E1B24] leading-snug">{toast.message}</span>

      <div className="flex items-center gap-1.5 shrink-0">
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            disabled={toast.actionBusy}
            onClick={toast.onAction}
            className="paper-btn min-h-[36px] px-3 py-1 rounded-lg bg-[#DDD2FF] hover:bg-[#D0C1FF] text-[#1E1B24] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#231F2A] whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{toast.actionLabel}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#524C5E] hover:text-[#1E1B24] hover:bg-[#EFEAE0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#231F2A] transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
