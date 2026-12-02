import React, { useState } from 'react';
import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { TitheEntry } from '../types';
import {
  formatDisplayDate,
  formatPercentage,
  formatPesos,
  getDaysPending,
  getEffectiveDeliveryAmount,
  getTodayIso,
} from '../utils/titheMath';

interface TitheLedgerTableProps {
  entries: TitheEntry[];
  overdueThresholdDays: number;
  emptyTitle: string;
  emptyDescription: string;
  onDeliver: (entry: TitheEntry) => void;
  onReopen: (entry: TitheEntry) => void;
  onEdit: (entry: TitheEntry) => void;
  onDelete: (entryId: string) => void;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
  compact?: boolean;
}

export function TitheLedgerTable({
  entries,
  overdueThresholdDays,
  emptyTitle,
  emptyDescription,
  onDeliver,
  onReopen,
  onEdit,
  onDelete,
  onEmptyAction,
  emptyActionLabel,
  compact = false,
}: TitheLedgerTableProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const today = getTodayIso();

  if (entries.length === 0) {
    return (
      <div className="px-6 py-12 text-center space-y-3">
        <p className="text-base font-semibold text-slate-900">{emptyTitle}</p>
        <p className="text-sm text-slate-500 max-w-md mx-auto">{emptyDescription}</p>
        {onEmptyAction && emptyActionLabel && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onEmptyAction}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer"
            >
              {emptyActionLabel}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="py-2.5 pl-5 pr-3">Ingreso</th>
              {!compact && <th className="py-2.5 px-3 text-right">Monto</th>}
              {!compact && <th className="py-2.5 px-3 text-right">Base 10%</th>}
              <th className="py-2.5 px-3 text-right">
                {compact ? '10% / Tu %' : 'Tu % / Exacto'}
              </th>
              <th className="py-2.5 px-3 text-right">A entregar</th>
              {!compact && <th className="py-2.5 px-3">Estado</th>}
              <th className="py-2.5 pl-3 pr-5 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 text-sm">
            {entries.map((entry) => {
              const effective = getEffectiveDeliveryAmount(entry);
              const roundingDiff = effective - entry.exactTithe;
              const days = getDaysPending(entry.date, today);
              const isOverdue = entry.status === 'pending' && days >= overdueThresholdDays;
              const isConfirmingDelete = confirmDeleteId === entry.id;

              return (
                <tr
                  key={entry.id}
                  className="hover:bg-slate-50/80 transition-colors align-middle"
                >
                  <td className={`py-3.5 pl-5 pr-3 ${compact ? 'max-w-[210px]' : 'max-w-[240px]'}`}>
                    <div className="font-medium text-slate-900 truncate" title={entry.concept}>
                      {entry.concept}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5 tabular-nums">
                      {compact ? (
                        <>
                          <span className="font-mono text-slate-700">
                            {formatPesos(entry.incomeAmount)}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatDisplayDate(entry.date)}</span>
                          <span aria-hidden="true"> · </span>
                          <span
                            className={`font-semibold ${
                              entry.status === 'delivered'
                                ? 'text-emerald-800'
                                : isOverdue
                                ? 'text-red-700'
                                : 'text-amber-800'
                            }`}
                          >
                            {entry.status === 'delivered'
                              ? 'Entregado'
                              : isOverdue
                              ? `Atrasado (${days}d)`
                              : 'Pendiente'}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>{formatDisplayDate(entry.date)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{entry.category}</span>
                        </>
                      )}
                    </div>
                  </td>

                  {!compact && (
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatPesos(entry.incomeAmount)}
                    </td>
                  )}

                  {!compact && (
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div className="font-mono tabular-nums text-slate-600">
                        {formatPesos(entry.baseTenRounded)}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-400">
                        {formatPesos(entry.baseTenExact)}
                      </div>
                    </td>
                  )}

                  <td className="py-3.5 px-3 text-right whitespace-nowrap">
                    {compact ? (
                      <>
                        <div className="text-xs font-medium tabular-nums text-slate-800">
                          {formatPercentage(entry.percentage)}:{' '}
                          <span className="font-mono">{formatPesos(entry.exactTithe)}</span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-400">
                          10%: {formatPesos(entry.baseTenRounded)}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-medium tabular-nums text-slate-800">
                          {formatPercentage(entry.percentage)}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {formatPesos(entry.exactTithe)}
                        </div>
                      </>
                    )}
                  </td>

                  <td className="py-3.5 px-3 text-right whitespace-nowrap">
                    <div className="font-bold font-mono tabular-nums text-teal-900">
                      {formatPesos(effective)}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {entry.manualOverrideAmount !== null
                        ? 'Ajuste manual'
                        : roundingDiff > 0
                        ? `+${formatPesos(roundingDiff)} red.`
                        : 'Exacto'}
                    </div>
                  </td>

                  {!compact && (
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {entry.status === 'pending' ? (
                        <div>
                          <span
                            className={`text-xs font-semibold ${
                              isOverdue ? 'text-red-700' : 'text-amber-800'
                            }`}
                          >
                            {isOverdue ? 'Pendiente atrasado' : 'Pendiente'}
                          </span>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {days === 0
                              ? 'Registrado hoy'
                              : days === 1
                              ? 'Hace 1 día'
                              : `Hace ${days} días`}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="text-xs font-semibold text-emerald-800">
                            Entregado
                          </span>
                          <div className="text-xs text-slate-500">
                            {entry.deliveredAt ? formatDisplayDate(entry.deliveredAt) : ''}
                            {entry.deliveryMethod ? ` · ${entry.deliveryMethod}` : ''}
                          </div>
                        </div>
                      )}
                    </td>
                  )}

                  <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                    {isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(entry.id);
                            setConfirmDeleteId(null);
                          }}
                          aria-label={`Confirmar eliminación de '${entry.concept}'`}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 transition-colors cursor-pointer"
                        >
                          Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        {entry.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => onDeliver(entry)}
                            aria-label={`Marcar entrega de '${entry.concept}'`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Entregar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onReopen(entry)}
                            aria-label={`Devolver '${entry.concept}' a pendiente`}
                            title="Devolver a pendiente"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(entry)}
                          aria-label={`Editar '${entry.concept}'`}
                          title="Editar registro"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          aria-label={`Eliminar '${entry.concept}'`}
                          title="Eliminar registro"
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked List (no horizontal overflow at 390px) */}
      <ul className="md:hidden divide-y divide-slate-200">
        {entries.map((entry) => {
          const effective = getEffectiveDeliveryAmount(entry);
          const roundingDiff = effective - entry.exactTithe;
          const days = getDaysPending(entry.date, today);
          const isOverdue = entry.status === 'pending' && days >= overdueThresholdDays;
          const isConfirmingDelete = confirmDeleteId === entry.id;

          return (
            <li key={entry.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{entry.concept}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {formatDisplayDate(entry.date)} · {entry.category}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-bold font-mono tabular-nums text-teal-900">
                    {formatPesos(effective)}
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      entry.status === 'delivered'
                        ? 'text-emerald-800'
                        : isOverdue
                        ? 'text-red-700'
                        : 'text-amber-800'
                    }`}
                  >
                    {entry.status === 'delivered'
                      ? 'Entregado'
                      : isOverdue
                      ? `Pendiente · ${days}d`
                      : 'Pendiente'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                <div>
                  <div className="text-slate-500">Ingreso</div>
                  <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                    {formatPesos(entry.incomeAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Base 10%</div>
                  <div className="font-mono tabular-nums text-slate-700 mt-0.5">
                    {formatPesos(entry.baseTenRounded)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">
                    Exacto {formatPercentage(entry.percentage)}
                  </div>
                  <div className="font-mono tabular-nums text-slate-700 mt-0.5">
                    {formatPesos(entry.exactTithe)}
                    {roundingDiff > 0 && entry.manualOverrideAmount === null && (
                      <span className="block text-[11px] text-teal-800">
                        +{formatPesos(roundingDiff)} red.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                {isConfirmingDelete ? (
                  <div className="flex items-center gap-2 w-full justify-end">
                    <span className="text-xs text-slate-600 mr-auto">¿Eliminar registro?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(entry.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-3 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg cursor-pointer"
                    >
                      Confirmar
                    </button>
                  </div>
                ) : (
                  <>
                    {entry.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onDeliver(entry)}
                        aria-label={`Marcar entrega de '${entry.concept}'`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Marcar entregado
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onReopen(entry)}
                        aria-label={`Devolver '${entry.concept}' a pendiente`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Devolver a pendiente
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(entry)}
                      aria-label={`Editar '${entry.concept}'`}
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(entry.id)}
                      aria-label={`Eliminar '${entry.concept}'`}
                      className="p-2 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
