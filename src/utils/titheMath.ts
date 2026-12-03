import type {
  DualCalculationResult,
  RoundingStep,
  TitheEntry,
} from '../types';

export const PRESET_PERCENTAGES = [10, 12, 15, 20] as const;

export const ROUNDING_OPTIONS: { value: RoundingStep; label: string; example: string }[] = [
  { value: 1000, label: 'Siguiente $1.000', example: '$103.750 → $104.000' },
  { value: 500, label: 'Siguiente $500', example: '$103.750 → $104.000' },
  { value: 5000, label: 'Siguiente $5.000', example: '$103.750 → $105.000' },
  { value: 10000, label: 'Siguiente $10.000', example: '$103.750 → $110.000' },
  { value: 1, label: 'Sin redondeo (exacto)', example: '$103.750 → $103.750' },
];

export const INCOME_CATEGORIES = [
  'Salario / Nómina',
  'Trabajo independiente',
  'Negocio / Ventas',
  'Bono / Prima',
  'Arriendos / Inversiones',
  'Otro ingreso',
] as const;

export const MONEY_LOCATION_TAGS = [
  'Cuenta bancaria',
  'Efectivo',
  'Transferencia',
  'Pago en mano',
] as const;

export type MoneyLocationTag = (typeof MONEY_LOCATION_TAGS)[number];

export interface ParsedEntryNotes {
  locationTag: MoneyLocationTag | null;
  detailNote: string;
}

/**
 * Extracts an optional preset money-location tag and remaining observation text
 * from an entry's `notes` string while staying 100% compatible with plain notes.
 */
export function parseEntryNotes(rawNotes: string): ParsedEntryNotes {
  const trimmed = (rawNotes ?? '').trim();
  if (!trimmed) {
    return { locationTag: null, detailNote: '' };
  }

  for (const tag of MONEY_LOCATION_TAGS) {
    if (trimmed === tag) {
      return { locationTag: tag, detailNote: '' };
    }
    const prefix = `${tag} · `;
    if (trimmed.startsWith(prefix)) {
      return { locationTag: tag, detailNote: trimmed.slice(prefix.length).trim() };
    }
  }

  return { locationTag: null, detailNote: trimmed };
}

/**
 * Combines a selected money-location tag and optional free observation into a
 * clean human-readable `notes` string stored in localStorage / Firestore.
 */
export function composeEntryNotes(
  locationTag: MoneyLocationTag | null,
  detailNote: string
): string {
  const cleanDetail = detailNote.trim();
  if (locationTag && cleanDetail) {
    return `${locationTag} · ${cleanDetail}`;
  }
  if (locationTag) {
    return locationTag;
  }
  return cleanDetail;
}

/**
 * Rounds a positive peso amount UP to the next clean multiple of `step`.
 * If the amount is already an exact multiple of `step`, it remains unchanged.
 * Example: roundUpToStep(103750, 1000) === 104000
 * Example: roundUpToStep(104000, 1000) === 104000
 */
export function roundUpToStep(amount: number, step: RoundingStep): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  const integerAmount = Math.round(amount);
  if (step <= 1) {
    return integerAmount;
  }
  return Math.ceil(integerAmount / step) * step;
}

/**
 * Computes both the traditional 10% baseline and the user's chosen percentage
 * (e.g. 15% or 12%), each with exact integer peso value and upward-rounded value.
 */
export function calculateDualTithe(
  incomeAmount: number,
  chosenPercentage: number,
  roundingStep: RoundingStep = 1000,
  manualOverrideAmount: number | null = null
): DualCalculationResult {
  const safeIncome = Number.isFinite(incomeAmount) && incomeAmount > 0 ? Math.round(incomeAmount) : 0;
  const safePct =
    Number.isFinite(chosenPercentage) && chosenPercentage > 0
      ? Math.min(100, Math.max(0.1, chosenPercentage))
      : 10;

  const baseTenExact = Math.round(safeIncome * 0.1);
  const baseTenRounded = roundUpToStep(baseTenExact, roundingStep);
  const baseTenRoundingDiff = Math.max(0, baseTenRounded - baseTenExact);

  const chosenExact = Math.round((safeIncome * safePct) / 100);
  const chosenRounded = roundUpToStep(chosenExact, roundingStep);
  const chosenRoundingDiff = Math.max(0, chosenRounded - chosenExact);

  const hasValidOverride =
    manualOverrideAmount !== null &&
    Number.isFinite(manualOverrideAmount) &&
    manualOverrideAmount > 0;

  const finalToDeliver = hasValidOverride
    ? Math.round(manualOverrideAmount)
    : chosenRounded;

  const extraOverTenPercent = finalToDeliver - baseTenRounded;

  return {
    incomeAmount: safeIncome,
    chosenPercentage: safePct,
    roundingStep,
    baseTenExact,
    baseTenRounded,
    baseTenRoundingDiff,
    chosenExact,
    chosenRounded,
    chosenRoundingDiff,
    finalToDeliver,
    extraOverTenPercent,
  };
}

/**
 * Returns the effective amount to deliver for an entry (manual override if set, otherwise roundedTithe).
 */
export function getEffectiveDeliveryAmount(entry: TitheEntry): number {
  if (entry.manualOverrideAmount !== null && entry.manualOverrideAmount > 0) {
    return entry.manualOverrideAmount;
  }
  return entry.roundedTithe;
}

/**
 * Parses a user-entered peso string like "1.250.000", "$691.667", or "691667" into a clean integer.
 */
export function parsePesoInput(raw: string): number {
  const cleaned = raw.replace(/[^\d]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Formats an integer peso value using dot thousands separators (es-CO style): 104000 -> "$104.000".
 */
export function formatPesos(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-$${absFormatted}` : `$${absFormatted}`;
}

/**
 * Formats a plain number with dot thousands separators for inputs: 691667 -> "691.667".
 */
export function formatNumberWithDots(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formats a percentage cleanly: 15 -> "15%", 12.5 -> "12,5%".
 */
export function formatPercentage(pct: number): string {
  if (!Number.isFinite(pct)) return '0%';
  const fixed = Number.isInteger(pct) ? pct.toString() : pct.toFixed(1).replace('.', ',');
  return `${fixed}%`;
}

/**
 * Calculates whole days elapsed between an entry's ISO date (YYYY-MM-DD) and a reference date.
 */
export function getDaysPending(entryDate: string, referenceDate: string): number {
  const [y1, m1, d1] = entryDate.split('-').map(Number);
  const [y2, m2, d2] = referenceDate.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(0, Math.floor((t2 - t1) / (1000 * 60 * 60 * 24)));
}

export interface PortfolioSummary {
  totalIncome: number;
  pendingCount: number;
  pendingExactTotal: number;
  pendingDeliverTotal: number;
  pendingRoundingBonus: number;
  pendingTenPercentTotal: number;
  deliveredCount: number;
  deliveredTotal: number;
  overdueCount: number;
  oldestPendingDate: string | null;
}

export function summarizeEntries(
  entries: TitheEntry[],
  referenceDate: string,
  overdueThresholdDays = 7
): PortfolioSummary {
  let totalIncome = 0;
  let pendingCount = 0;
  let pendingExactTotal = 0;
  let pendingDeliverTotal = 0;
  let pendingTenPercentTotal = 0;
  let deliveredCount = 0;
  let deliveredTotal = 0;
  let overdueCount = 0;
  let oldestPendingDate: string | null = null;

  for (const entry of entries) {
    totalIncome += entry.incomeAmount;
    const effective = getEffectiveDeliveryAmount(entry);

    if (entry.status === 'pending') {
      pendingCount += 1;
      pendingExactTotal += entry.exactTithe;
      pendingDeliverTotal += effective;
      pendingTenPercentTotal += entry.baseTenRounded;

      if (getDaysPending(entry.date, referenceDate) >= overdueThresholdDays) {
        overdueCount += 1;
      }
      if (!oldestPendingDate || entry.date < oldestPendingDate) {
        oldestPendingDate = entry.date;
      }
    } else {
      deliveredCount += 1;
      deliveredTotal += effective;
    }
  }

  return {
    totalIncome,
    pendingCount,
    pendingExactTotal,
    pendingDeliverTotal,
    pendingRoundingBonus: Math.max(0, pendingDeliverTotal - pendingExactTotal),
    pendingTenPercentTotal,
    deliveredCount,
    deliveredTotal,
    overdueCount,
    oldestPendingDate,
  };
}

export function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return `${d} ${months[m - 1] ?? ''} ${y}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
