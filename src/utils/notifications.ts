import type { ReminderDay, TitheEntry } from '../types';
import {
  MONEY_LOCATION_TAGS,
  formatPesos,
  getEffectiveDeliveryAmount,
  parseEntryNotes,
} from './titheMath';

export type NotificationSoundTone = 'chime' | 'alarm';

export interface NotificationPrefs {
  enabled: boolean;
  soundEnabled: boolean;
  soundTone: NotificationSoundTone;
  reminderTime: string; // HH:MM (24h)
  lastNotifiedDate: string | null; // YYYY-MM-DD
}

const NOTIF_PREFS_KEY = 'control_diezmos_notifications_v1';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  soundEnabled: true,
  soundTone: 'chime',
  reminderTime: '09:00',
  lastNotifiedDate: null,
};

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const raw = window.localStorage.getItem(NOTIF_PREFS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_NOTIFICATION_PREFS;
    return {
      enabled: Boolean(parsed.enabled),
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_NOTIFICATION_PREFS.soundEnabled,
      soundTone: parsed.soundTone === 'alarm' ? 'alarm' : 'chime',
      reminderTime:
        typeof parsed.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.reminderTime)
          ? parsed.reminderTime
          : DEFAULT_NOTIFICATION_PREFS.reminderTime,
      lastNotifiedDate:
        typeof parsed.lastNotifiedDate === 'string' ? parsed.lastNotifiedDate : null,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    window.localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private browsing quota errors
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

/**
 * Synthesizes a clear notification chime or alarm using Web Audio API.
 * Works offline on both Android Chrome and Desktop browsers with zero external audio files.
 */
export function playNotificationSound(tone: NotificationSoundTone = 'chime'): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;

    const scheduleNote = (
      freq: number,
      startOffset: number,
      duration: number,
      peakGain: number,
      type: OscillatorType
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (tone === 'alarm') {
      // Clear rhythmic double-pulse reminder alarm (A5 -> E6, repeated twice)
      scheduleNote(880, 0.0, 0.16, 0.24, 'triangle');
      scheduleNote(1318.5, 0.14, 0.22, 0.26, 'triangle');
      scheduleNote(880, 0.45, 0.16, 0.24, 'triangle');
      scheduleNote(1318.5, 0.59, 0.28, 0.26, 'triangle');
      window.setTimeout(() => void ctx.close().catch(() => {}), 1100);
    } else {
      // Calm, bright 3-note bell chime (C5 -> E5 -> G5)
      scheduleNote(523.25, 0.0, 0.28, 0.2, 'sine');
      scheduleNote(659.25, 0.12, 0.32, 0.22, 'sine');
      scheduleNote(783.99, 0.25, 0.45, 0.2, 'sine');
      window.setTimeout(() => void ctx.close().catch(() => {}), 900);
    }

    return true;
  } catch {
    return false;
  }
}

export interface SendNotificationResult {
  ok: boolean;
  via: 'service-worker' | 'window' | 'sound-only' | 'blocked';
  message: string;
}

export function buildPendingReminderBody(
  pendingEntries: TitheEntry[],
  churchName: string
): string {
  if (pendingEntries.length === 0) {
    return `Estás al día con todos tus diezmos para ${churchName || 'la iglesia'}.`;
  }

  const totalPending = pendingEntries.reduce(
    (sum, item) => sum + getEffectiveDeliveryAmount(item),
    0
  );

  const locationSummary = MONEY_LOCATION_TAGS.map((tag) => {
    const sum = pendingEntries.reduce((acc, item) => {
      const { locationTag } = parseEntryNotes(item.notes);
      return locationTag === tag ? acc + getEffectiveDeliveryAmount(item) : acc;
    }, 0);
    return sum > 0 ? `${tag} ${formatPesos(sum)}` : null;
  })
    .filter(Boolean)
    .join(' · ');

  const countLabel =
    pendingEntries.length === 1
      ? 'Tienes 1 diezmo pendiente'
      : `Tienes ${pendingEntries.length} diezmos pendientes`;

  const base = `${countLabel} por ${formatPesos(totalPending)} para entregar en ${
    churchName || 'la iglesia'
  }.`;

  return locationSummary ? `${base} (${locationSummary})` : base;
}

/**
 * Displays a real system notification on Android (via ServiceWorkerRegistration.showNotification)
 * and Desktop (via SW or Window Notification fallback), plus optional chime/alarm sound.
 */
export async function sendTitheNotification(options: {
  title: string;
  body: string;
  playSound: boolean;
  soundTone: NotificationSoundTone;
}): Promise<SendNotificationResult> {
  if (options.playSound) {
    playNotificationSound(options.soundTone);
  }

  if (!isNotificationSupported()) {
    return {
      ok: options.playSound,
      via: 'sound-only',
      message:
        'Este navegador no admite notificaciones del sistema; el aviso sonoro y los recordatorios en pantalla siguen activos.',
    };
  }

  if (window.Notification.permission !== 'granted') {
    return {
      ok: false,
      via: 'blocked',
      message: 'Debes conceder permiso de notificaciones en tu celular o navegador.',
    };
  }

  const notificationOptions: NotificationOptions & {
    vibrate?: number[];
    renotify?: boolean;
  } = {
    body: options.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'control-diezmos-recordatorio',
    renotify: true,
    silent: false,
    vibrate: [180, 90, 180],
    data: { url: '/' },
  };

  // Android Chrome & installed PWAs REQUIRE ServiceWorkerRegistration.showNotification()
  if ('serviceWorker' in navigator) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2000)),
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(options.title, notificationOptions);
        return {
          ok: true,
          via: 'service-worker',
          message: 'Notificación enviada a la barra del sistema.',
        };
      }
    } catch {
      // Fall through to window.Notification on desktop browsers
    }
  }

  try {
    const notif = new window.Notification(options.title, {
      body: options.body,
      icon: '/pwa-192x192.png',
      tag: 'control-diezmos-recordatorio',
      silent: false,
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return {
      ok: true,
      via: 'window',
      message: 'Notificación enviada al sistema.',
    };
  } catch {
    return {
      ok: options.playSound,
      via: 'sound-only',
      message:
        'Instala la app en Android desde Chrome (o recarga la página) para activar las notificaciones en la barra superior.',
    };
  }
}

/**
 * Syncs the home-screen app icon badge count on supported Android/Desktop PWAs.
 */
export function updateAppBadge(pendingCount: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (count?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (pendingCount > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(pendingCount).catch(() => {});
    } else if (pendingCount === 0 && typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Ignore unsupported environments
  }
}

const REMINDER_DAY_TO_JS_DAY: Record<Exclude<ReminderDay, 'Cualquier día'>, number> = {
  Domingo: 0,
  Miércoles: 3,
  Viernes: 5,
  Sábado: 6,
};

/**
 * Pure check deciding whether a scheduled reminder should fire right now.
 */
export function shouldTriggerScheduledReminder(params: {
  enabled: boolean;
  pendingCount: number;
  overdueCount: number;
  reminderDay: ReminderDay;
  reminderTime: string;
  lastNotifiedDate: string | null;
  now: Date;
}): boolean {
  if (!params.enabled || params.pendingCount <= 0) return false;

  const y = params.now.getFullYear();
  const m = String(params.now.getMonth() + 1).padStart(2, '0');
  const d = String(params.now.getDate()).padStart(2, '0');
  const todayIso = `${y}-${m}-${d}`;

  if (params.lastNotifiedDate === todayIso) {
    return false;
  }

  const [targetHourStr, targetMinStr] = params.reminderTime.split(':');
  const targetHour = Number.parseInt(targetHourStr ?? '9', 10);
  const targetMin = Number.parseInt(targetMinStr ?? '0', 10);
  const currentMinutes = params.now.getHours() * 60 + params.now.getMinutes();
  const targetMinutes =
    (Number.isFinite(targetHour) ? targetHour : 9) * 60 +
    (Number.isFinite(targetMin) ? targetMin : 0);

  if (currentMinutes < targetMinutes) {
    return false;
  }

  // Always remind if any tithe is overdue, or if today matches the user's preferred delivery day
  if (params.overdueCount > 0) {
    return true;
  }

  if (params.reminderDay === 'Cualquier día') {
    return true;
  }

  return params.now.getDay() === REMINDER_DAY_TO_JS_DAY[params.reminderDay];
}
