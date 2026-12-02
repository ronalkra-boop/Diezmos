import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import type { AppSettings, TitheEntry } from '../types';
import {
  IncomeCalculatorForm,
  type IncomeFormSubmission,
} from './IncomeCalculatorForm';

interface EntryModalProps {
  title: string;
  settings: AppSettings;
  initialEntry?: TitheEntry | null;
  onSubmit: (data: IncomeFormSubmission) => void;
  onClose: () => void;
}

export function EntryModal({
  title,
  settings,
  initialEntry = null,
  onSubmit,
  onClose,
}: EntryModalProps) {
  const modalId = useId();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${modalId}-title`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id={`${modalId}-title`} className="text-base font-semibold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[80vh] overflow-y-auto">
          <IncomeCalculatorForm
            settings={settings}
            initialEntry={initialEntry}
            onSubmit={onSubmit}
            onCancel={onClose}
          />
        </div>
      </div>
    </div>
  );
}
