import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { AppSettings, TitheEntry } from '../types';
import {
  MONEY_LOCATION_TAGS,
  formatPesos,
  getEffectiveDeliveryAmount,
  parseEntryNotes,
} from '../utils/titheMath';
import { TitheLedgerTable } from './TitheLedgerTable';

interface PendingViewProps {
  pendingEntries: TitheEntry[];
  settings: AppSettings;
  onDeliverSingle: (entry: TitheEntry) => void;
  onDeliverAll: () => void;
  onEdit: (entry: TitheEntry) => void;
  onDelete: (entryId: string) => void;
  onNewIncome: () => void;
}

export function PendingView({
  pendingEntries,
  settings,
  onDeliverSingle,
  onDeliverAll,
  onEdit,
  onDelete,
  onNewIncome,
}: PendingViewProps) {
  const totalToDeliver = pendingEntries.reduce(
    (sum, item) => sum + getEffectiveDeliveryAmount(item),
    0
  );
  const totalExact = pendingEntries.reduce((sum, item) => sum + item.exactTithe, 0);
  const roundingBonus = Math.max(0, totalToDeliver - totalExact);

  const locationTotals = MONEY_LOCATION_TAGS.map((tag) => {
    const amount = pendingEntries.reduce((sum, item) => {
      const { locationTag } = parseEntryNotes(item.notes);
      return locationTag === tag ? sum + getEffectiveDeliveryAmount(item) : sum;
    }, 0);
    return { tag, amount };
  }).filter((item) => item.amount > 0);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-slate-600">
              Total listo para entregar en {settings.churchName || 'la iglesia'}
            </p>
            <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-teal-900">
              {formatPesos(totalToDeliver)}
            </div>
            <p className="text-sm md:text-xs text-slate-500 tabular-nums">
              {pendingEntries.length === 0
                ? 'No hay ingresos pendientes de entrega.'
                : `${pendingEntries.length} ${
                    pendingEntries.length === 1 ? 'ingreso pendiente' : 'ingresos pendientes'
                  } · Exacto: ${formatPesos(totalExact)}${
                    roundingBonus > 0 ? ` · +${formatPesos(roundingBonus)} por redondeo` : ''
                  }`}
            </p>
            {locationTotals.length > 0 && (
              <p className="text-sm md:text-xs text-slate-600 tabular-nums">
                Ubicación:{' '}
                {locationTotals.map((item, idx) => (
                  <React.Fragment key={item.tag}>
                    {idx > 0 && <span aria-hidden="true"> · </span>}
                    <span className="font-medium text-teal-800">{item.tag}</span>{' '}
                    <strong className="font-mono text-slate-900">
                      {formatPesos(item.amount)}
                    </strong>
                  </React.Fragment>
                ))}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {pendingEntries.length > 0 ? (
              <button
                type="button"
                onClick={onDeliverAll}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                Registrar entrega de todos
              </button>
            ) : (
              <button
                type="button"
                onClick={onNewIncome}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Registrar nuevo ingreso
              </button>
            )}
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cola de diezmos pendientes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cada ingreso permanece aquí como recordatorio hasta que confirmes su entrega.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
            {pendingEntries.length} pendientes
          </span>
        </div>

        <TitheLedgerTable
          entries={pendingEntries}
          overdueThresholdDays={settings.overdueThresholdDays}
          emptyTitle="Estás al día con tus diezmos"
          emptyDescription="Todos los ingresos registrados ya fueron entregados. Cuando registres un nuevo ingreso aparecerá aquí automáticamente."
          emptyActionLabel="Registrar ingreso"
          onEmptyAction={onNewIncome}
          onDeliver={onDeliverSingle}
          onReopen={() => {}}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </section>
    </div>
  );
}
