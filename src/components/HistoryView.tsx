import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { AppSettings, TitheEntry } from '../types';
import { formatPesos, getEffectiveDeliveryAmount } from '../utils/titheMath';
import { TitheLedgerTable } from './TitheLedgerTable';

type StatusFilter = 'all' | 'pending' | 'delivered';

interface HistoryViewProps {
  entries: TitheEntry[];
  settings: AppSettings;
  onDeliver: (entry: TitheEntry) => void;
  onReopen: (entry: TitheEntry) => void;
  onEdit: (entry: TitheEntry) => void;
  onDelete: (entryId: string) => void;
  onNewIncome: () => void;
}

export function HistoryView({
  entries,
  settings,
  onDeliver,
  onReopen,
  onEdit,
  onDelete,
  onNewIncome,
}: HistoryViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.concept.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q)
      );
    });
  }, [entries, statusFilter, searchQuery]);

  const filteredIncomeTotal = useMemo(
    () => filteredEntries.reduce((sum, item) => sum + item.incomeAmount, 0),
    [filteredEntries]
  );

  const filteredTitheTotal = useMemo(
    () => filteredEntries.reduce((sum, item) => sum + getEffectiveDeliveryAmount(item), 0),
    [filteredEntries]
  );

  const filteredBaseTenTotal = useMemo(
    () => filteredEntries.reduce((sum, item) => sum + item.baseTenRounded, 0),
    [filteredEntries]
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Filtrar historial por estado"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 self-start"
          >
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'pending', label: 'Pendientes' },
                { id: 'delivered', label: 'Entregados' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              aria-hidden="true"
              className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            />
            <label htmlFor="history-search" className="sr-only">
              Buscar por concepto o categoría
            </label>
            <input
              id="history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por concepto o categoría..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-600 tabular-nums">
          <span>
            Registros: <strong className="text-slate-900">{filteredEntries.length}</strong>
          </span>
          <span>
            Ingresos:{' '}
            <strong className="font-mono text-slate-900">
              {formatPesos(filteredIncomeTotal)}
            </strong>
          </span>
          <span>
            Base 10%:{' '}
            <strong className="font-mono text-slate-700">
              {formatPesos(filteredBaseTenTotal)}
            </strong>
          </span>
          <span>
            Total diezmo redondeado:{' '}
            <strong className="font-mono text-teal-900">
              {formatPesos(filteredTitheTotal)}
            </strong>
          </span>
        </div>

        <TitheLedgerTable
          entries={filteredEntries}
          overdueThresholdDays={settings.overdueThresholdDays}
          emptyTitle={
            searchQuery.trim()
              ? 'No se encontraron registros con esa búsqueda'
              : 'No hay registros en esta vista'
          }
          emptyDescription={
            searchQuery.trim()
              ? 'Intenta con otro término o limpia el filtro de estado.'
              : 'Registra tu primer ingreso para calcular automáticamente tu diezmo.'
          }
          emptyActionLabel={!searchQuery.trim() ? 'Registrar ingreso' : undefined}
          onEmptyAction={!searchQuery.trim() ? onNewIncome : undefined}
          onDeliver={onDeliver}
          onReopen={onReopen}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
