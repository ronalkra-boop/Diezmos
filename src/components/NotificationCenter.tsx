import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, Clock } from 'lucide-react';
import type { AppSettings, TitheEntry } from '../types';
import {
  formatDisplayDate,
  formatPercentage,
  formatPesos,
  getDaysPending,
  getEffectiveDeliveryAmount,
  getTodayIso,
} from '../utils/titheMath';

interface NotificationCenterProps {
  pendingEntries: TitheEntry[];
  settings: AppSettings;
  onDeliverSingle: (entry: TitheEntry) => void;
  onDeliverAll: () => void;
  onViewPending: () => void;
}

export function NotificationCenter({
  pendingEntries,
  settings,
  onDeliverSingle,
  onDeliverAll,
  onViewPending,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [browserNotice, setBrowserNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const today = getTodayIso();
  const totalPending = pendingEntries.reduce(
    (sum, item) => sum + getEffectiveDeliveryAmount(item),
    0
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleRequestBrowserReminder = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotice('Este navegador no admite alertas externas; los recordatorios siempre estarán visibles aquí.');
      return;
    }
    try {
      const permission = await window.Notification.requestPermission();
      if (permission === 'granted') {
        new window.Notification('Control de Diezmos', {
          body:
            pendingEntries.length > 0
              ? `Tienes ${pendingEntries.length} diezmo(s) pendiente(s) por ${formatPesos(totalPending)} para entregar.`
              : 'Estás al día con todos tus diezmos.',
        });
        setBrowserNotice('Recordatorio de prueba enviado correctamente.');
      } else {
        setBrowserNotice('Permiso no concedido; mantendremos tus alertas activas dentro de la aplicación.');
      }
    } catch {
      setBrowserNotice('Los recordatorios están activos dentro de la aplicación.');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={
          pendingEntries.length > 0
            ? `Recordatorios: ${pendingEntries.length} diezmos pendientes`
            : 'Recordatorios: sin diezmos pendientes'
        }
        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
      >
        <Bell className="w-4 h-4 text-slate-600" />
        <span className="hidden sm:inline">Recordatorios</span>
        {pendingEntries.length > 0 && (
          <span className="font-mono tabular-nums text-xs font-semibold text-amber-800">
            ({pendingEntries.length})
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Centro de recordatorios de diezmos"
          className="absolute right-0 mt-2 w-[340px] sm:w-[380px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-lg z-40"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Recordatorios de entrega
              </h3>
              <p className="text-xs text-slate-500">
                Día preferido: {settings.reminderDay} · {settings.churchName}
              </p>
            </div>
            {pendingEntries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onViewPending();
                }}
                className="text-xs font-medium text-teal-800 hover:text-teal-950 underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                Ver todos
              </button>
            )}
          </div>

          {pendingEntries.length === 0 ? (
            <div className="px-4 py-8 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto" />
              <p className="text-sm font-medium text-slate-900">
                Sin diezmos pendientes
              </p>
              <p className="text-xs text-slate-500">
                Todos los ingresos registrados ya fueron entregados.
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200/70 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-amber-900">
                  Pendiente acumulado ({pendingEntries.length})
                </span>
                <span className="text-sm font-bold font-mono tabular-nums text-amber-950">
                  {formatPesos(totalPending)}
                </span>
              </div>

              <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {pendingEntries.map((item) => {
                  const days = getDaysPending(item.date, today);
                  const isOverdue = days >= settings.overdueThresholdDays;
                  return (
                    <li key={item.id} className="px-4 py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {item.concept}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>{formatDisplayDate(item.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatPercentage(item.percentage)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              isOverdue ? 'text-red-700' : 'text-amber-800'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {days === 0
                              ? 'Hoy'
                              : days === 1
                              ? 'Hace 1 día'
                              : `Hace ${days} días`}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                          {formatPesos(getEffectiveDeliveryAmount(item))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            onDeliverSingle(item);
                          }}
                          className="text-xs font-semibold text-teal-800 hover:text-teal-950 underline underline-offset-2 cursor-pointer"
                        >
                          Entregar
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/70 rounded-b-xl">
                <button
                  type="button"
                  onClick={handleRequestBrowserReminder}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Probar alerta del navegador
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onDeliverAll();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-800 rounded-md hover:bg-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Entregar todos
                </button>
              </div>
              {browserNotice && (
                <p className="px-4 py-2 text-xs text-slate-600 border-t border-slate-200 bg-white rounded-b-xl">
                  {browserNotice}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
