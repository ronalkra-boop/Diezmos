import React, { useId, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { BellRing, Download, Trash2, Upload, Volume2 } from 'lucide-react';
import type { AppSettings, ReminderDay, RoundingStep, TitheEntry } from '../types';
import {
  PRESET_PERCENTAGES,
  ROUNDING_OPTIONS,
  formatPercentage,
  formatPesos,
  roundUpToStep,
} from '../utils/titheMath';
import {
  getNotificationPermission,
  playNotificationSound,
  type NotificationPrefs,
  type NotificationSoundTone,
} from '../utils/notifications';
import { PWAInstallButton } from './PWAInstall';
import { CloudSyncCard } from './CloudSyncPanel';

const REMINDER_DAYS: ReminderDay[] = [
  'Domingo',
  'Sábado',
  'Viernes',
  'Miércoles',
  'Cualquier día',
];

interface SettingsViewProps {
  settings: AppSettings;
  entries: TitheEntry[];
  authUser: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  notificationPrefs: NotificationPrefs;
  onEnableNotifications: () => Promise<{ ok: boolean; message: string }>;
  onTestNotification: () => Promise<{ ok: boolean; message: string }>;
  onUpdateNotificationPrefs: (next: Partial<NotificationPrefs>) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSaveSettings: (next: AppSettings) => void;
  onImportEntries: (imported: TitheEntry[]) => void;
  onClearAllData: () => void;
}

export function SettingsView({
  settings,
  entries,
  authUser,
  authReady,
  authBusy,
  authError,
  notificationPrefs,
  onEnableNotifications,
  onTestNotification,
  onUpdateNotificationPrefs,
  onSignIn,
  onSignOut,
  onSaveSettings,
  onImportEntries,
  onClearAllData,
}: SettingsViewProps) {
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [percentageInput, setPercentageInput] = useState(String(settings.defaultPercentage));
  const [roundingStep, setRoundingStep] = useState<RoundingStep>(settings.roundingStep);
  const [reminderDay, setReminderDay] = useState<ReminderDay>(settings.reminderDay);
  const [overdueDays, setOverdueDays] = useState(String(settings.overdueThresholdDays));
  const [churchName, setChurchName] = useState(settings.churchName);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [notifBusy, setNotifBusy] = useState(false);

  const notifPermission = getNotificationPermission();
  const notifActive = notifPermission === 'granted' && notificationPrefs.enabled;

  const sampleRounded = roundUpToStep(103750, roundingStep);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Number.parseFloat(percentageInput.replace(',', '.'));
    const days = Number.parseInt(overdueDays, 10);

    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      setErrorMsg('El porcentaje predeterminado debe estar entre 0,1% y 100%.');
      return;
    }
    if (!Number.isFinite(days) || days < 1 || days > 90) {
      setErrorMsg('Los días para aviso de atraso deben estar entre 1 y 90.');
      return;
    }

    setErrorMsg(null);
    onSaveSettings({
      defaultPercentage: Math.round(pct * 10) / 10,
      roundingStep,
      reminderDay,
      overdueThresholdDays: days,
      churchName: churchName.trim() || 'Mi Iglesia',
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2500);
  };

  const handleExportJson = () => {
    const payload = {
      app: 'Control de Diezmos',
      exportedAt: new Date().toISOString(),
      settings,
      entries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `control-de-diezmos-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.entries)
        ? parsed.entries
        : null;
      if (!list || list.length === 0) {
        setImportError('El archivo no contiene registros válidos para importar.');
        return;
      }
      setImportError(null);
      onImportEntries(list as TitheEntry[]);
    } catch {
      setImportError('No se pudo leer el archivo JSON. Verifica que sea un respaldo válido.');
    }
  };

  const parsedPct = Number.parseFloat(percentageInput.replace(',', '.'));

  return (
    <div className="max-w-3xl space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200"
      >
        <div className="p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Porcentaje predeterminado
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Se aplicará automáticamente a cada nuevo ingreso, aunque siempre podrás editarlo manualmente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Porcentajes predeterminados sugeridos"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
            >
              {PRESET_PERCENTAGES.map((preset) => {
                const isSelected = Number.isFinite(parsedPct) && Math.abs(parsedPct - preset) < 0.01;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPercentageInput(String(preset))}
                    className={`px-3.5 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-teal-800 text-white'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    {preset}%
                  </button>
                );
              })}
            </div>

            <div className="relative w-36">
              <label htmlFor={`${formId}-pct`} className="sr-only">
                Porcentaje personalizado predeterminado
              </label>
              <input
                id={`${formId}-pct`}
                type="text"
                inputMode="decimal"
                value={percentageInput}
                onChange={(e) => setPercentageInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-8 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-500"
              >
                %
              </span>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Redondeo por encima
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Ajusta el diezmo calculado al siguiente valor entero limpio para facilitar la entrega.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ROUNDING_OPTIONS.map((opt) => {
              const selected = roundingStep === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRoundingStep(opt.value)}
                  className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                    selected
                      ? 'border-teal-800 bg-teal-50/60'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">{opt.label}</div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                    Ej. {opt.example}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700 tabular-nums">
            Vista previa con un diezmo exacto de <span className="font-mono font-semibold">$103.750</span>: entregarías{' '}
            <span className="font-mono font-bold text-teal-900">{formatPesos(sampleRounded)}</span>{' '}
            {sampleRounded > 103750
              ? `(+${formatPesos(sampleRounded - 103750)} por redondeo por encima).`
              : '(sin redondeo).'}
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Recordatorios e iglesia
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Define el día habitual de entrega y cuándo resaltar un diezmo pendiente como atrasado.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor={`${formId}-church`}
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Nombre de la iglesia
              </label>
              <input
                id={`${formId}-church`}
                type="text"
                value={churchName}
                onChange={(e) => setChurchName(e.target.value)}
                placeholder="Mi Iglesia"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-day`}
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Día habitual de entrega
              </label>
              <select
                id={`${formId}-day`}
                value={reminderDay}
                onChange={(e) => setReminderDay(e.target.value as ReminderDay)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {REMINDER_DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${formId}-overdue`}
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Alerta de atraso (días)
              </label>
              <input
                id={`${formId}-overdue`}
                type="number"
                min={1}
                max={90}
                value={overdueDays}
                onChange={(e) => setOverdueDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 rounded-b-xl">
          <div className="text-xs text-slate-600">
            {savedFeedback ? (
              <span className="font-semibold text-emerald-800">
                Preferencias guardadas ({formatPercentage(Number.parseFloat(percentageInput.replace(',', '.')) || settings.defaultPercentage)} predeterminado).
              </span>
            ) : (
              <span>Los registros ya guardados conservan su porcentaje original.</span>
            )}
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Guardar configuración
          </button>
        </div>
      </form>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Notificaciones y sonido (Android y PC)
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Recibe avisos en la barra de notificaciones de Android y en tu computador con sonido de campana o alarma cuando tengas diezmos pendientes.
            </p>
          </div>
          <div className="shrink-0">
            {notifActive ? (
              <button
                type="button"
                onClick={() => {
                  onUpdateNotificationPrefs({ enabled: false });
                  setNotifFeedback('Notificaciones pausadas en este dispositivo.');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Pausar alertas
              </button>
            ) : (
              <button
                type="button"
                disabled={notifBusy}
                onClick={async () => {
                  setNotifBusy(true);
                  try {
                    const res = await onEnableNotifications();
                    setNotifFeedback(res.message);
                  } finally {
                    setNotifBusy(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <BellRing className="w-4 h-4" />
                Activar notificaciones
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label
              htmlFor={`${formId}-notif-time`}
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Hora del recordatorio
            </label>
            <input
              id={`${formId}-notif-time`}
              type="time"
              value={notificationPrefs.reminderTime}
              onChange={(e) => onUpdateNotificationPrefs({ reminderTime: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          <div>
            <label
              htmlFor={`${formId}-notif-tone`}
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Tono de aviso
            </label>
            <select
              id={`${formId}-notif-tone`}
              value={notificationPrefs.soundTone}
              onChange={(e) =>
                onUpdateNotificationPrefs({
                  soundTone: e.target.value as NotificationSoundTone,
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              <option value="chime">Campana suave</option>
              <option value="alarm">Alarma doble</option>
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer py-2 select-none">
              <input
                type="checkbox"
                checked={notificationPrefs.soundEnabled}
                onChange={(e) =>
                  onUpdateNotificationPrefs({ soundEnabled: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-teal-800 focus:ring-teal-700"
              />
              Reproducir sonido
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const played = playNotificationSound(notificationPrefs.soundTone);
              setNotifFeedback(
                played
                  ? `Sonido "${
                      notificationPrefs.soundTone === 'alarm'
                        ? 'Alarma doble'
                        : 'Campana suave'
                    }" reproducido.`
                  : 'No se pudo reproducir audio en este navegador.'
              );
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4" />
            Probar sonido
          </button>

          <button
            type="button"
            disabled={notifBusy}
            onClick={async () => {
              setNotifBusy(true);
              try {
                const res = await onTestNotification();
                setNotifFeedback(res.message);
              } finally {
                setNotifBusy(false);
              }
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <BellRing className="w-4 h-4" />
            Enviar notificación de prueba
          </button>
        </div>

        {notifFeedback && (
          <p className="text-xs font-medium text-teal-800">{notifFeedback}</p>
        )}

        <p className="text-xs text-slate-500">
          Estado en este dispositivo:{' '}
          <strong className="text-slate-700">
            {notifActive
              ? 'Activas'
              : notifPermission === 'denied'
              ? 'Bloqueadas en ajustes del navegador'
              : notifPermission === 'unsupported'
              ? 'No compatible en este navegador'
              : 'Pendientes de activar'}
          </strong>
          . En Android funcionan a través de la app instalada (PWA) cuando la abres o permanece en segundo plano; las alertas se configuran por dispositivo.
        </p>
      </section>

      <CloudSyncCard
        user={authUser}
        authReady={authReady}
        syncing={authBusy}
        authError={authError}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
        variant="settings"
      />

      <section className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Usar e instalar en tu celular
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Descárgala en la pantalla de inicio de Android o iPhone para abrirla como app y usarla incluso sin internet.
          </p>
        </div>

        <div className="shrink-0">
          <PWAInstallButton variant="inline" />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Respaldo y datos</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {authUser
                ? 'Tus registros se guardan en Firebase. También puedes exportar o importar una copia en JSON.'
                : 'Tus registros se guardan en este navegador. Inicia sesión con Google para sincronizar en la nube o usa respaldo JSON.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
              aria-label="Seleccionar archivo JSON de respaldo"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              Importar JSON
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Exportar respaldo
            </button>

            {entries.length > 0 &&
              (confirmReset ? (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllData();
                      setConfirmReset(false);
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer whitespace-nowrap"
                  >
                    Sí, borrar todo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 hover:border-red-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  Borrar registros
                </button>
              ))}
          </div>
        </div>

        {importError && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {importError}
          </p>
        )}
      </section>
    </div>
  );
}
