import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  History,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import type { ActiveTab, AppSettings, DeliveryMethod, TitheEntry } from './types';
import {
  calculateDualTithe,
  formatDisplayDate,
  formatPercentage,
  formatPesos,
  getEffectiveDeliveryAmount,
  getTodayIso,
  summarizeEntries,
} from './utils/titheMath';
import {
  loadEntries,
  loadSettings,
  saveEntries,
  saveSettings,
} from './utils/storage';
import {
  IncomeCalculatorForm,
  type IncomeFormSubmission,
} from './components/IncomeCalculatorForm';
import { TitheLedgerTable } from './components/TitheLedgerTable';
import { DeliveryModal } from './components/DeliveryModal';
import { EntryModal } from './components/EntryModal';
import { NotificationCenter } from './components/NotificationCenter';
import { PendingView } from './components/PendingView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstall';

const TAB_LABELS: Record<ActiveTab, string> = {
  resumen: 'Resumen',
  pendientes: 'Pendientes',
  historial: 'Historial',
  configuracion: 'Configuración',
};

export default function App() {
  const [entries, setEntries] = useState<TitheEntry[]>(() => loadEntries());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeTab, setActiveTab] = useState<ActiveTab>('resumen');
  const [resumenFilter, setResumenFilter] = useState<'pending' | 'delivered' | 'all'>('pending');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [deliveryModalEntries, setDeliveryModalEntries] = useState<TitheEntry[] | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TitheEntry | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    saveEntries(entries);
  }, [entries]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const showFeedback = (msg: string) => {
    setFeedbackMessage(msg);
    window.setTimeout(() => {
      setFeedbackMessage((current) => (current === msg ? null : current));
    }, 3500);
  };

  const today = getTodayIso();

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [entries]);

  const pendingEntries = useMemo(
    () => sortedEntries.filter((entry) => entry.status === 'pending'),
    [sortedEntries]
  );

  const resumenEntries = useMemo(() => {
    if (resumenFilter === 'all') return sortedEntries;
    return sortedEntries.filter((entry) => entry.status === resumenFilter);
  }, [sortedEntries, resumenFilter]);

  const summary = useMemo(
    () => summarizeEntries(entries, today, settings.overdueThresholdDays),
    [entries, today, settings.overdueThresholdDays]
  );

  const handleAddEntry = (data: IncomeFormSubmission) => {
    const calc = calculateDualTithe(
      data.incomeAmount,
      data.percentage,
      data.roundingStep,
      data.manualOverrideAmount
    );

    const newEntry: TitheEntry = {
      id: `diezmo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      concept: data.concept,
      category: data.category,
      incomeAmount: calc.incomeAmount,
      date: data.date,
      percentage: calc.chosenPercentage,
      roundingStep: data.roundingStep,
      exactTithe: calc.chosenExact,
      roundedTithe: calc.chosenRounded,
      baseTenExact: calc.baseTenExact,
      baseTenRounded: calc.baseTenRounded,
      manualOverrideAmount: data.manualOverrideAmount,
      status: 'pending',
      deliveredAt: null,
      deliveryMethod: null,
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };

    setEntries((prev) => [newEntry, ...prev]);
    setCreateModalOpen(false);
    showFeedback(
      `Guardado como pendiente: ${data.concept} (${formatPesos(calc.finalToDeliver)} a entregar).`
    );
  };

  const handleUpdateEntry = (data: IncomeFormSubmission) => {
    if (!editingEntry) return;
    const calc = calculateDualTithe(
      data.incomeAmount,
      data.percentage,
      data.roundingStep,
      data.manualOverrideAmount
    );

    setEntries((prev) =>
      prev.map((item) =>
        item.id === editingEntry.id
          ? {
              ...item,
              concept: data.concept,
              category: data.category,
              incomeAmount: calc.incomeAmount,
              date: data.date,
              percentage: calc.chosenPercentage,
              roundingStep: data.roundingStep,
              exactTithe: calc.chosenExact,
              roundedTithe: calc.chosenRounded,
              baseTenExact: calc.baseTenExact,
              baseTenRounded: calc.baseTenRounded,
              manualOverrideAmount: data.manualOverrideAmount,
              notes: data.notes,
            }
          : item
      )
    );
    setEditingEntry(null);
    showFeedback(`Registro actualizado: ${data.concept}.`);
  };

  const handleConfirmDelivery = (payload: {
    entryIds: string[];
    deliveredAt: string;
    deliveryMethod: DeliveryMethod;
    note: string;
  }) => {
    const idSet = new Set(payload.entryIds);
    const totalDelivered = entries
      .filter((e) => idSet.has(e.id))
      .reduce((sum, item) => sum + getEffectiveDeliveryAmount(item), 0);

    setEntries((prev) =>
      prev.map((item) =>
        idSet.has(item.id)
          ? {
              ...item,
              status: 'delivered',
              deliveredAt: payload.deliveredAt,
              deliveryMethod: payload.deliveryMethod,
              notes: payload.note
                ? item.notes
                  ? `${item.notes} · ${payload.note}`
                  : payload.note
                : item.notes,
            }
          : item
      )
    );
    setDeliveryModalEntries(null);
    showFeedback(
      payload.entryIds.length > 1
        ? `Entrega registrada: ${payload.entryIds.length} diezmos por ${formatPesos(totalDelivered)}.`
        : `Entrega registrada por ${formatPesos(totalDelivered)}.`
    );
  };

  const handleReopenEntry = (entry: TitheEntry) => {
    setEntries((prev) =>
      prev.map((item) =>
        item.id === entry.id
          ? {
              ...item,
              status: 'pending',
              deliveredAt: null,
              deliveryMethod: null,
            }
          : item
      )
    );
    showFeedback(`'${entry.concept}' volvió al estado pendiente.`);
  };

  const handleDeleteEntry = (entryId: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== entryId));
    showFeedback('Registro eliminado.');
  };

  const handleClearAllData = () => {
    setEntries([]);
    showFeedback('Todos los registros fueron borrados.');
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
    { id: 'pendientes', label: 'Pendientes', icon: Clock, count: summary.pendingCount },
    { id: 'historial', label: 'Historial', icon: History, count: entries.length },
    { id: 'configuracion', label: 'Configuración', icon: Settings },
  ];

  const handleNavSelect = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 shrink-0">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Control de Diezmos
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Cerrar menú de navegación"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Navegación principal" className="flex-1 px-3 py-5 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-teal-50 text-teal-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-teal-800' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    item.id === 'pendientes' && item.count > 0
                      ? 'font-semibold text-amber-800'
                      : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-5 border-t border-slate-200 space-y-3 shrink-0">
        <div className="space-y-1">
          <div className="text-xs text-slate-500">Pendiente por entregar</div>
          <div
            data-testid="sidebar-pending-total"
            className="text-xl font-bold font-mono tabular-nums text-slate-900"
          >
            {formatPesos(summary.pendingDeliverTotal)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {formatPercentage(settings.defaultPercentage)} predeterminado · Redondeo{' '}
            {settings.roundingStep > 1 ? formatPesos(settings.roundingStep) : 'exacto'}
          </div>
        </div>
        <PWAInstallButton variant="sidebar" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Contextual breadcrumb on left, Notification + 1 Primary CTA on right */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Abrir menú de navegación"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center -ml-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
                Control de Diezmos
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300">
                /
              </span>
              <h1 className="font-semibold text-slate-900 whitespace-nowrap">
                {TAB_LABELS[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <NotificationCenter
              pendingEntries={pendingEntries}
              settings={settings}
              onDeliverSingle={(entry) => setDeliveryModalEntries([entry])}
              onDeliverAll={() => setDeliveryModalEntries(pendingEntries)}
              onViewPending={() => setActiveTab('pendientes')}
            />

            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              aria-label="Registrar ingreso"
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-800"
            >
              <Plus className="w-4 h-4" />
              <span className="sm:hidden">Ingreso</span>
              <span className="hidden sm:inline">Registrar ingreso</span>
            </button>
          </div>
        </header>

        <OfflineBanner />

        {/* Live status feedback */}
        {feedbackMessage && (
          <div
            role="status"
            aria-live="polite"
            className="bg-teal-900 text-white px-4 sm:px-6 lg:px-8 py-2.5 text-sm flex items-center justify-between gap-4"
          >
            <span>{feedbackMessage}</span>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              aria-label="Cerrar aviso"
              className="text-teal-200 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-5 pb-24 sm:py-8 lg:pb-8 max-w-[1280px] w-full mx-auto space-y-6">
          {activeTab === 'resumen' && (
            <>
              {/* Active Pending Reminder Bar (hairline all-around border, zero thick left border) */}
              {summary.pendingCount > 0 && (
                <section
                  aria-label="Recordatorio de diezmos pendientes"
                  className="rounded-xl border border-amber-300/80 bg-amber-50/70 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-amber-950">
                      Tienes {summary.pendingCount}{' '}
                      {summary.pendingCount === 1
                        ? 'diezmo pendiente'
                        : 'diezmos pendientes'}{' '}
                      por entregar en {settings.churchName}
                    </p>
                    <p className="text-xs text-amber-900/80 tabular-nums">
                      Total redondeado:{' '}
                      <strong className="font-mono text-amber-950">
                        {formatPesos(summary.pendingDeliverTotal)}
                      </strong>
                      {summary.oldestPendingDate && (
                        <>
                          {' '}
                          · Más antiguo: {formatDisplayDate(summary.oldestPendingDate)}
                        </>
                      )}
                      {summary.overdueCount > 0 && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="font-semibold text-red-800">
                            {summary.overdueCount} con más de {settings.overdueThresholdDays}{' '}
                            días
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab('pendientes')}
                      className="px-3.5 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Revisar pendientes
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryModalEntries(pendingEntries)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Marcar entrega
                    </button>
                  </div>
                </section>
              )}

              {/* 4-Column Flat KPI Strip (single elevation, hairline dividers, zero nested cards) */}
              <section
                aria-label="Indicadores principales"
                className="rounded-xl border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
              >
                <div className="p-5 space-y-1">
                  <div className="text-xs font-medium text-slate-500">
                    Pendiente por entregar
                  </div>
                  <div
                    data-testid="kpi-pending-total"
                    className="text-2xl font-bold font-mono tabular-nums text-teal-900"
                  >
                    {formatPesos(summary.pendingDeliverTotal)}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {summary.pendingCount}{' '}
                    {summary.pendingCount === 1 ? 'registro' : 'registros'} · Exacto{' '}
                    {formatPesos(summary.pendingExactTotal)}
                  </div>
                </div>

                <div className="p-5 space-y-1">
                  <div className="text-xs font-medium text-slate-500">
                    Diezmos entregados
                  </div>
                  <div
                    data-testid="kpi-delivered-total"
                    className="text-2xl font-bold font-mono tabular-nums text-slate-900"
                  >
                    {formatPesos(summary.deliveredTotal)}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {summary.deliveredCount}{' '}
                    {summary.deliveredCount === 1
                      ? 'entrega confirmada'
                      : 'entregas confirmadas'}
                  </div>
                </div>

                <div className="p-5 space-y-1">
                  <div className="text-xs font-medium text-slate-500">
                    Ingresos registrados
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {formatPesos(summary.totalIncome)}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {entries.length} {entries.length === 1 ? 'movimiento' : 'movimientos'} ·{' '}
                    {formatPercentage(settings.defaultPercentage)} base actual
                  </div>
                </div>

                <div className="p-5 space-y-1">
                  <div className="text-xs font-medium text-slate-500">
                    Pendiente en base 10% vs elegido
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-700">
                    {formatPesos(summary.pendingTenPercentTotal)}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {summary.pendingDeliverTotal >= summary.pendingTenPercentTotal
                      ? `+${formatPesos(
                          summary.pendingDeliverTotal - summary.pendingTenPercentTotal
                        )} adicional sobre el 10%`
                      : 'Calculado sobre ingresos pendientes'}
                  </div>
                </div>
              </section>

              {/* Main 2-Column Workspace: Calculator Form + Ledger */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section
                  aria-labelledby="calculator-heading"
                  className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="px-6 py-4 border-b border-slate-200">
                    <h2
                      id="calculator-heading"
                      className="text-base font-semibold text-slate-900"
                    >
                      Calcular y registrar ingreso
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Compara 10% y tu porcentaje elegido, con redondeo automático por encima.
                    </p>
                  </div>
                  <div className="p-5">
                    <IncomeCalculatorForm
                      settings={settings}
                      onSubmit={handleAddEntry}
                      compact
                    />
                  </div>
                </section>

                <section
                  aria-labelledby="ledger-heading"
                  className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2
                        id="ledger-heading"
                        className="text-base font-semibold text-slate-900"
                      >
                        Control de entregas
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Marca cada ingreso como entregado cuando lleves el diezmo a la iglesia.
                      </p>
                    </div>

                    <div
                      role="group"
                      aria-label="Filtrar tabla del resumen"
                      className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 self-start sm:self-auto"
                    >
                      {(
                        [
                          { id: 'pending', label: `Pendientes (${summary.pendingCount})` },
                          { id: 'delivered', label: `Entregados (${summary.deliveredCount})` },
                          { id: 'all', label: 'Todos' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setResumenFilter(tab.id)}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                            resumenFilter === tab.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <TitheLedgerTable
                    entries={resumenEntries}
                    overdueThresholdDays={settings.overdueThresholdDays}
                    compact
                    emptyTitle={
                      resumenFilter === 'pending'
                        ? 'No tienes diezmos pendientes'
                        : 'Sin movimientos en esta categoría'
                    }
                    emptyDescription={
                      resumenFilter === 'pending'
                        ? 'Cuando registres un nuevo ingreso en el formulario de la izquierda aparecerá aquí como pendiente.'
                        : 'Registra ingresos o cambia el filtro superior para ver tus registros.'
                    }
                    onDeliver={(entry) => setDeliveryModalEntries([entry])}
                    onReopen={handleReopenEntry}
                    onEdit={(entry) => setEditingEntry(entry)}
                    onDelete={handleDeleteEntry}
                  />

                  {resumenEntries.length > 0 && (
                    <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                      <span>
                        Mostrando {resumenEntries.length}{' '}
                        {resumenEntries.length === 1 ? 'registro' : 'registros'} · Base 10%:{' '}
                        <strong className="font-mono text-slate-800">
                          {formatPesos(
                            resumenEntries.reduce((s, item) => s + item.baseTenRounded, 0)
                          )}
                        </strong>
                      </span>
                      <span>
                        Total a entregar:{' '}
                        <strong className="font-mono text-teal-900">
                          {formatPesos(
                            resumenEntries.reduce(
                              (s, item) => s + getEffectiveDeliveryAmount(item),
                              0
                            )
                          )}
                        </strong>
                      </span>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {activeTab === 'pendientes' && (
            <PendingView
              pendingEntries={pendingEntries}
              settings={settings}
              onDeliverSingle={(entry) => setDeliveryModalEntries([entry])}
              onDeliverAll={() => setDeliveryModalEntries(pendingEntries)}
              onEdit={(entry) => setEditingEntry(entry)}
              onDelete={handleDeleteEntry}
              onNewIncome={() => setCreateModalOpen(true)}
            />
          )}

          {activeTab === 'historial' && (
            <HistoryView
              entries={sortedEntries}
              settings={settings}
              onDeliver={(entry) => setDeliveryModalEntries([entry])}
              onReopen={handleReopenEntry}
              onEdit={(entry) => setEditingEntry(entry)}
              onDelete={handleDeleteEntry}
              onNewIncome={() => setCreateModalOpen(true)}
            />
          )}

          {activeTab === 'configuracion' && (
            <SettingsView
              settings={settings}
              entries={entries}
              onSaveSettings={(next) => {
                setSettings(next);
                showFeedback('Configuración actualizada.');
              }}
              onClearAllData={handleClearAllData}
            />
          )}
        </main>

        {/* Mobile Bottom Tab Bar (thumb-zone navigation, total sticky height 112px / 844px = 13.3% <= 15%) */}
        <nav
          aria-label="Navegación móvil inferior"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-4 h-14">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const shortLabel = item.id === 'configuracion' ? 'Ajustes' : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    isActive ? 'text-teal-800 font-semibold' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                    {item.id === 'pendientes' && summary.pendingCount > 0 && (
                      <span className="ml-1 text-[10px] font-mono tabular-nums font-bold text-amber-800">
                        {summary.pendingCount}
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] leading-none whitespace-nowrap">
                    {shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Modals */}
      {deliveryModalEntries && deliveryModalEntries.length > 0 && (
        <DeliveryModal
          entries={deliveryModalEntries}
          churchName={settings.churchName}
          onConfirm={handleConfirmDelivery}
          onClose={() => setDeliveryModalEntries(null)}
        />
      )}

      {createModalOpen && (
        <EntryModal
          title="Registrar nuevo ingreso"
          settings={settings}
          onSubmit={handleAddEntry}
          onClose={() => setCreateModalOpen(false)}
        />
      )}

      {editingEntry && (
        <EntryModal
          title="Editar registro de diezmo"
          settings={settings}
          initialEntry={editingEntry}
          onSubmit={handleUpdateEntry}
          onClose={() => setEditingEntry(null)}
        />
      )}
    </div>
  );
}
