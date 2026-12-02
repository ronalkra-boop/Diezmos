import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  AppSettings,
  DeliveryMethod,
  ReminderDay,
  RoundingStep,
  TitheEntry,
} from '../types';
import { DEFAULT_SETTINGS } from './storage';
import { getTodayIso } from './titheMath';

const TITHE_COLLECTION = 'titheEntries';
const SETTINGS_COLLECTION = 'userSettings';

const VALID_ROUNDING_STEPS = new Set<RoundingStep>([1, 500, 1000, 5000, 10000]);
const VALID_DELIVERY_METHODS = new Set<DeliveryMethod>([
  'Efectivo',
  'Transferencia',
  'Sobre en iglesia',
  'Otro',
]);
const VALID_REMINDER_DAYS = new Set<ReminderDay>([
  'Domingo',
  'Sábado',
  'Viernes',
  'Miércoles',
  'Cualquier día',
]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeDocId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (SAFE_ID_RE.test(cleaned)) return cleaned;
  return `diezmo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampString(value: string, maxLength: number, fallback = ''): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

function clampIsoDate(value: string): string {
  return ISO_DATE_RE.test(value) ? value : getTodayIso();
}

function clampRoundingStep(step: number): RoundingStep {
  return VALID_ROUNDING_STEPS.has(step as RoundingStep) ? (step as RoundingStep) : 1000;
}

function clampAmount(value: number, min = 0): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(1_000_000_000_000, Math.max(min, Math.round(value)));
}

function clampPercentage(value: number): number {
  if (!Number.isFinite(value)) return 15;
  return Math.min(100, Math.max(0.1, Math.round(value * 10) / 10));
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function subscribeToUserEntries(
  uid: string,
  onData: (entries: TitheEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, TITHE_COLLECTION), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: TitheEntry[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          concept: typeof d.concept === 'string' ? d.concept : '',
          category: typeof d.category === 'string' ? d.category : 'Otro ingreso',
          incomeAmount: typeof d.incomeAmount === 'number' ? d.incomeAmount : 0,
          date: typeof d.date === 'string' ? d.date : getTodayIso(),
          percentage: typeof d.percentage === 'number' ? d.percentage : 15,
          roundingStep: clampRoundingStep(Number(d.roundingStep)),
          exactTithe: typeof d.exactTithe === 'number' ? d.exactTithe : 0,
          roundedTithe: typeof d.roundedTithe === 'number' ? d.roundedTithe : 0,
          baseTenExact: typeof d.baseTenExact === 'number' ? d.baseTenExact : 0,
          baseTenRounded: typeof d.baseTenRounded === 'number' ? d.baseTenRounded : 0,
          manualOverrideAmount:
            typeof d.manualOverrideAmount === 'number' ? d.manualOverrideAmount : null,
          status: d.status === 'delivered' ? 'delivered' : 'pending',
          deliveredAt: typeof d.deliveredAt === 'string' ? d.deliveredAt : null,
          deliveryMethod: VALID_DELIVERY_METHODS.has(d.deliveryMethod)
            ? (d.deliveryMethod as DeliveryMethod)
            : null,
          notes: typeof d.notes === 'string' ? d.notes : '',
          createdAt: timestampToIso(d.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, TITHE_COLLECTION);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeToUserSettings(
  uid: string,
  onData: (settings: AppSettings | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `${SETTINGS_COLLECTION}/${uid}`;
  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        defaultPercentage: clampPercentage(
          typeof d.defaultPercentage === 'number'
            ? d.defaultPercentage
            : DEFAULT_SETTINGS.defaultPercentage
        ),
        roundingStep: clampRoundingStep(
          typeof d.roundingStep === 'number' ? d.roundingStep : DEFAULT_SETTINGS.roundingStep
        ),
        reminderDay: VALID_REMINDER_DAYS.has(d.reminderDay)
          ? (d.reminderDay as ReminderDay)
          : DEFAULT_SETTINGS.reminderDay,
        overdueThresholdDays:
          typeof d.overdueThresholdDays === 'number'
            ? Math.min(90, Math.max(1, Math.round(d.overdueThresholdDays)))
            : DEFAULT_SETTINGS.overdueThresholdDays,
        churchName: clampString(
          typeof d.churchName === 'string' ? d.churchName : '',
          100,
          DEFAULT_SETTINGS.churchName
        ),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

function buildCreatePayload(uid: string, entry: TitheEntry) {
  const isDelivered = entry.status === 'delivered';
  const safeMethod: DeliveryMethod | null = isDelivered
    ? entry.deliveryMethod && VALID_DELIVERY_METHODS.has(entry.deliveryMethod)
      ? entry.deliveryMethod
      : 'Sobre en iglesia'
    : null;
  const safeDeliveredAt = isDelivered ? clampIsoDate(entry.deliveredAt ?? entry.date) : null;

  return {
    ownerId: uid,
    concept: clampString(entry.concept, 160, 'Ingreso'),
    category: clampString(entry.category, 80, 'Otro ingreso'),
    incomeAmount: clampAmount(entry.incomeAmount, 1),
    date: clampIsoDate(entry.date),
    percentage: clampPercentage(entry.percentage),
    roundingStep: clampRoundingStep(entry.roundingStep),
    exactTithe: clampAmount(entry.exactTithe, 0),
    roundedTithe: clampAmount(entry.roundedTithe, 0),
    baseTenExact: clampAmount(entry.baseTenExact, 0),
    baseTenRounded: clampAmount(entry.baseTenRounded, 0),
    manualOverrideAmount:
      entry.manualOverrideAmount !== null && entry.manualOverrideAmount > 0
        ? clampAmount(entry.manualOverrideAmount, 1)
        : null,
    status: isDelivered ? 'delivered' : 'pending',
    deliveredAt: safeDeliveredAt,
    deliveryMethod: safeMethod,
    notes: clampString(entry.notes, 500, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function createTitheEntryInCloud(uid: string, entry: TitheEntry): Promise<void> {
  const safeId = sanitizeDocId(entry.id);
  const path = `${TITHE_COLLECTION}/${safeId}`;
  try {
    await setDoc(doc(db, TITHE_COLLECTION, safeId), buildCreatePayload(uid, entry));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTitheEntryDetailsInCloud(
  entryId: string,
  updates: Pick<
    TitheEntry,
    | 'concept'
    | 'category'
    | 'incomeAmount'
    | 'date'
    | 'percentage'
    | 'roundingStep'
    | 'exactTithe'
    | 'roundedTithe'
    | 'baseTenExact'
    | 'baseTenRounded'
    | 'manualOverrideAmount'
    | 'notes'
  >
): Promise<void> {
  const safeId = sanitizeDocId(entryId);
  const path = `${TITHE_COLLECTION}/${safeId}`;
  try {
    await updateDoc(doc(db, TITHE_COLLECTION, safeId), {
      concept: clampString(updates.concept, 160, 'Ingreso'),
      category: clampString(updates.category, 80, 'Otro ingreso'),
      incomeAmount: clampAmount(updates.incomeAmount, 1),
      date: clampIsoDate(updates.date),
      percentage: clampPercentage(updates.percentage),
      roundingStep: clampRoundingStep(updates.roundingStep),
      exactTithe: clampAmount(updates.exactTithe, 0),
      roundedTithe: clampAmount(updates.roundedTithe, 0),
      baseTenExact: clampAmount(updates.baseTenExact, 0),
      baseTenRounded: clampAmount(updates.baseTenRounded, 0),
      manualOverrideAmount:
        updates.manualOverrideAmount !== null && updates.manualOverrideAmount > 0
          ? clampAmount(updates.manualOverrideAmount, 1)
          : null,
      notes: clampString(updates.notes, 500, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markEntriesDeliveredInCloud(
  entriesToDeliver: TitheEntry[],
  deliveredAt: string,
  deliveryMethod: DeliveryMethod,
  note: string
): Promise<void> {
  const path = TITHE_COLLECTION;
  const safeDate = clampIsoDate(deliveredAt);
  const safeMethod = VALID_DELIVERY_METHODS.has(deliveryMethod)
    ? deliveryMethod
    : 'Sobre en iglesia';

  try {
    const batch = writeBatch(db);
    for (const item of entriesToDeliver) {
      const safeId = sanitizeDocId(item.id);
      const mergedNote = note
        ? item.notes
          ? `${item.notes} · ${note}`
          : note
        : item.notes;
      batch.update(doc(db, TITHE_COLLECTION, safeId), {
        status: 'delivered',
        deliveredAt: safeDate,
        deliveryMethod: safeMethod,
        notes: clampString(mergedNote, 500, ''),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenTitheEntryInCloud(entryId: string): Promise<void> {
  const safeId = sanitizeDocId(entryId);
  const path = `${TITHE_COLLECTION}/${safeId}`;
  try {
    await updateDoc(doc(db, TITHE_COLLECTION, safeId), {
      status: 'pending',
      deliveredAt: null,
      deliveryMethod: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTitheEntryInCloud(entryId: string): Promise<void> {
  const safeId = sanitizeDocId(entryId);
  const path = `${TITHE_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, TITHE_COLLECTION, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllUserEntriesInCloud(entryIds: string[]): Promise<void> {
  if (entryIds.length === 0) return;
  try {
    const chunkSize = 400;
    for (let i = 0; i < entryIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const rawId of entryIds.slice(i, i + chunkSize)) {
        batch.delete(doc(db, TITHE_COLLECTION, sanitizeDocId(rawId)));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, TITHE_COLLECTION);
  }
}

export async function saveUserSettingsInCloud(
  uid: string,
  settings: AppSettings,
  existsInCloud: boolean
): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${uid}`;
  const commonFields = {
    defaultPercentage: clampPercentage(settings.defaultPercentage),
    roundingStep: clampRoundingStep(settings.roundingStep),
    reminderDay: VALID_REMINDER_DAYS.has(settings.reminderDay)
      ? settings.reminderDay
      : 'Domingo',
    overdueThresholdDays: Math.min(90, Math.max(1, Math.round(settings.overdueThresholdDays))),
    churchName: clampString(settings.churchName, 100, 'Mi Iglesia'),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existsInCloud) {
      await updateDoc(doc(db, SETTINGS_COLLECTION, uid), commonFields);
    } else {
      await setDoc(doc(db, SETTINGS_COLLECTION, uid), {
        ownerId: uid,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function uploadEntriesBatchToCloud(
  uid: string,
  entries: TitheEntry[]
): Promise<number> {
  if (entries.length === 0) return 0;
  try {
    const chunkSize = 400;
    for (let i = 0; i < entries.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const entry of entries.slice(i, i + chunkSize)) {
        const safeId = sanitizeDocId(entry.id);
        batch.set(doc(db, TITHE_COLLECTION, safeId), buildCreatePayload(uid, entry));
      }
      await batch.commit();
    }
    return entries.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, TITHE_COLLECTION);
  }
}
