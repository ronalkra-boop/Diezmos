export type TitheStatus = 'pending' | 'delivered';

export type RoundingStep = 1 | 500 | 1000 | 5000 | 10000;

export type DeliveryMethod = 'Efectivo' | 'Transferencia' | 'Sobre en iglesia' | 'Otro';

export type ReminderDay =
  | 'Domingo'
  | 'Sábado'
  | 'Viernes'
  | 'Miércoles'
  | 'Cualquier día';

export interface TitheEntry {
  id: string;
  concept: string;
  category: string;
  incomeAmount: number;
  date: string; // YYYY-MM-DD
  percentage: number; // e.g., 15, 10, 12, 12.5
  roundingStep: RoundingStep;
  // Pre-calculated / stored snapshots so historical records remain stable even if global defaults change
  exactTithe: number;
  roundedTithe: number;
  baseTenExact: number;
  baseTenRounded: number;
  manualOverrideAmount: number | null; // Optional manual override for final delivery amount
  status: TitheStatus;
  deliveredAt: string | null; // YYYY-MM-DD
  deliveryMethod: DeliveryMethod | null;
  notes: string;
  createdAt: string;
}

export interface AppSettings {
  defaultPercentage: number;
  roundingStep: RoundingStep;
  reminderDay: ReminderDay;
  overdueThresholdDays: number;
  churchName: string;
}

export type ActiveTab = 'resumen' | 'pendientes' | 'historial' | 'configuracion';

export interface DualCalculationResult {
  incomeAmount: number;
  chosenPercentage: number;
  roundingStep: RoundingStep;
  baseTenExact: number;
  baseTenRounded: number;
  baseTenRoundingDiff: number;
  chosenExact: number;
  chosenRounded: number;
  chosenRoundingDiff: number;
  finalToDeliver: number;
  extraOverTenPercent: number;
}
