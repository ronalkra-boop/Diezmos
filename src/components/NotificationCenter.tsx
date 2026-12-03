import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CheckCircle2, Clock, Volume2, VolumeX } from 'lucide-react';
import type { AppSettings, TitheEntry } from '../types';
import {
  formatDisplayDate,
  formatPercentage,
  formatPesos,
  getDaysPending,
  getEffectiveDeliveryAmount,
  getTodayIso,
  parseEntryNotes,
} from '../utils/titheMath';
import {
  getNotificationPermission,
  playNotificationSound,
  type NotificationPrefs,
} from '../utils/notifications';

interface NotificationCenterProps {
  pendingEntries: TitheEntry[];
  settings: AppSettings;
  notificationPrefs: NotificationPrefs;
  onEnableNotifications: () => Promise<{ ok: boolean; message: string }>;
  onTestNotification: () => Promise<{ ok: boolean; message: string }>;
  onUpdateNotificationPrefs: (next: Partial<NotificationPrefs>) => void;
  onDeliverSingle: (entry: TitheEntry) => void;
  onDeliverAll: () => void;
  onViewPending: () => void;
}

export function NotificationCenter({
  pendingEntries,
  settings,
  notificationPrefs,
  onEnableNotifications,
  onTestNotification,
  onUpdateNotificationPrefs,
  onDeliverSingle,
  onDeliverAll,
  onViewPending,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const today = getTodayIso();
  const totalPending = pendingEntries.reduce(
    (sum, item) => sum + getEffectiveDeliveryAmount(item),
    0
  );

  const permission = getNotificationPermission();
  const systemNotificationsActive = permission === 'granted' && notificationPrefs.enabled;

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

  const handleActivate = async () => {
    setBusy(true);
    try {
      const res = await onEnableNotifications();
      setStatusNotice(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setBusy(true);
    try {
      const res = await onTestNotification();
      setStatusNotice(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSound = () => {
    const nextSound = !notificationPrefs.soundEnabled;
    onUpdateNotificationPrefs({ soundEnabled: nextSound });
    if (nextSound) {
      playNotificationSound(notificationPrefs.soundTone);
      setStatusNotice('Sonido de notificación activado.');
    } else {
      setStatusNotice('Sonido silenciado en este equipo.');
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
        {systemNotificationsActive ? (
          <BellRing className="w-4 h-4 text-teal-800" />
        ) : (
          <Bell className="w-4 h-4 text-slate-600" />
        )}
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
          className="absolute right-0 mt-2 w-[340px] sm:w-[390px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-lg z-40"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Recordatorios de entrega
              </h3>
              <p className="text-xs text-slate-500">
                {settings.reminderDay} · {notificationPrefs.reminderTime} · {settings.churchName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSound}
                aria-label={
                  notificationPrefs.soundEnabled
                    ? 'Silenciar sonido de notificación'
                    : 'Activar sonido de notificación'
                }
                title={
                  notificationPrefs.soundEnabled ? 'Sonido activado' : 'Sonido silenciado'
                }
                className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                {notificationPrefs.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-teal-800" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
              </button>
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
          </div>

          {/* System notification status & Android/PC activation bar */}
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="text-xs text-slate-600 min-w-0">
              {systemNotificationsActive ? (
                <span className="font-medium text-teal-800">
                  Notificaciones activas en este dispositivo
                </span>
              ) : permission === 'denied' ? (
                <span className="text-red-700 font-medium">
                  Permiso bloqueado en el navegador
                </span>
              ) : (
                <span>Activa alertas con sonido para Android y PC</span>
              )}
            </div>
            {systemNotificationsActive ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTest()}
                className="px-2.5 py-1.5 text-xs font-semibold text-teal-900 bg-white border border-teal-200 rounded-md hover:bg-teal-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                Probar alerta
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleActivate()}
                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                Activar alertas
              </button>
            )}
          </div>

          {pendingEntries.length === 0 ? (
            <div className="px-4 py-7 text-center space-y-2">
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

              <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {pendingEntries.map((item) => {
                  const days = getDaysPending(item.date, today);
                  const isOverdue = days >= settings.overdueThresholdDays;
                  const { locationTag, detailNote } = parseEntryNotes(item.notes);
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
                        {(locationTag || detailNote) && (
                          <p className="text-xs text-slate-500 truncate">
                            {locationTag && (
                              <span className="font-medium text-teal-800">{locationTag}</span>
                            )}
                            {locationTag && detailNote && <span aria-hidden="true"> · </span>}
                            {detailNote && <span>{detailNote}</span>}
                          </p>
                        )}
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
                  onClick={() => playNotificationSound(notificationPrefs.soundTone)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Probar sonido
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
            </>
          )}

          {statusNotice && (
            <p className="px-4 py-2.5 text-xs text-slate-600 border-t border-slate-200 bg-white rounded-b-xl">
              {statusNotice}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
