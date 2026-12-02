import React, { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import type { DeliveryMethod, TitheEntry } from '../types';
import {
  formatPercentage,
  formatPesos,
  getEffectiveDeliveryAmount,
  getTodayIso,
} from '../utils/titheMath';

const DELIVERY_METHODS: DeliveryMethod[] = [
  'Sobre en iglesia',
  'Transferencia',
  'Efectivo',
  'Otro',
];

interface DeliveryModalProps {
  entries: TitheEntry[];
  churchName: string;
  onConfirm: (payload: {
    entryIds: string[];
    deliveredAt: string;
    deliveryMethod: DeliveryMethod;
    note: string;
  }) => void;
  onClose: () => void;
}

export function DeliveryModal({
  entries,
  churchName,
  onConfirm,
  onClose,
}: DeliveryModalProps) {
  const formId = useId();
  const [deliveredAt, setDeliveredAt] = useState(getTodayIso());
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('Sobre en iglesia');
  const [note, setNote] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const totalToDeliver = entries.reduce(
    (acc, item) => acc + getEffectiveDeliveryAmount(item),
    0
  );
  const totalExact = entries.reduce((acc, item) => acc + item.exactTithe, 0);
  const isBatch = entries.length > 1;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({
      entryIds: entries.map((item) => item.id),
      deliveredAt: deliveredAt || getTodayIso(),
      deliveryMethod,
      note: note.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${formId}-title`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id={`${formId}-title`} className="text-base font-semibold text-slate-900">
            {isBatch
              ? `Registrar entrega de ${entries.length} diezmos`
              : 'Registrar entrega de diezmo'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de entrega"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="text-xs text-slate-500">
              Total redondeado a entregar en {churchName || 'la iglesia'}
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-teal-900">
              {formatPesos(totalToDeliver)}
            </div>
            <div className="text-xs text-slate-600 tabular-nums">
              Exacto acumulado: {formatPesos(totalExact)}
              {totalToDeliver > totalExact && (
                <span className="text-teal-800">
                  {' '}
                  · +{formatPesos(totalToDeliver - totalExact)} por redondeo
                </span>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-1 max-h-32 overflow-y-auto">
              {entries.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs text-slate-700"
                >
                  <span className="truncate">
                    {item.concept} ({formatPercentage(item.percentage)})
                  </span>
                  <span className="font-mono tabular-nums font-medium shrink-0">
                    {formatPesos(getEffectiveDeliveryAmount(item))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${formId}-date`}
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Fecha de entrega
              </label>
              <input
                id={`${formId}-date`}
                type="date"
                value={deliveredAt}
                onChange={(e) => setDeliveredAt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-method`}
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Medio de entrega
              </label>
              <select
                id={`${formId}-method`}
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {DELIVERY_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor={`${formId}-note`}
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Nota de entrega (opcional)
            </label>
            <input
              id={`${formId}-note`}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Culto dominical 10:00 a. m."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Confirmar entrega
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
