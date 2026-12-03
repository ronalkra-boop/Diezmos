import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDualTithe,
  composeEntryNotes,
  formatNumberWithDots,
  formatPercentage,
  formatPesos,
  getDaysPending,
  parseEntryNotes,
  parsePesoInput,
  roundUpToStep,
  summarizeEntries,
} from './titheMath';
import type { TitheEntry } from '../types';

test('roundUpToStep rounds 103.750 up to 104.000 with step 1000', () => {
  assert.equal(roundUpToStep(103750, 1000), 104000);
  assert.equal(roundUpToStep(103001, 1000), 104000);
  assert.equal(roundUpToStep(104000, 1000), 104000);
  assert.equal(roundUpToStep(0, 1000), 0);
});

test('roundUpToStep supports 500, 5000, 10000 and exact (1)', () => {
  assert.equal(roundUpToStep(103250, 500), 103500);
  assert.equal(roundUpToStep(103750, 5000), 105000);
  assert.equal(roundUpToStep(103750, 10000), 110000);
  assert.equal(roundUpToStep(103750, 1), 103750);
});

test('calculateDualTithe computes both 10% and 15% with upward rounding on user example', () => {
  // Income 691.667 at 15% = 103.750 exact -> 104.000 rounded
  const res = calculateDualTithe(691667, 15, 1000);
  assert.equal(res.chosenExact, 103750);
  assert.equal(res.chosenRounded, 104000);
  assert.equal(res.chosenRoundingDiff, 250);
  assert.equal(res.finalToDeliver, 104000);

  // Baseline 10% = 69.167 exact -> 70.000 rounded
  assert.equal(res.baseTenExact, 69167);
  assert.equal(res.baseTenRounded, 70000);
  assert.equal(res.extraOverTenPercent, 34000);
});

test('calculateDualTithe supports custom percentages like 12% and manual override', () => {
  const custom12 = calculateDualTithe(850000, 12, 1000);
  assert.equal(custom12.chosenExact, 102000);
  assert.equal(custom12.chosenRounded, 102000);
  assert.equal(custom12.baseTenExact, 85000);
  assert.equal(custom12.baseTenRounded, 85000);

  const overridden = calculateDualTithe(691667, 15, 1000, 110000);
  assert.equal(overridden.chosenRounded, 104000);
  assert.equal(overridden.finalToDeliver, 110000);
});

test('peso parsing and formatting handle Colombian dot separators cleanly', () => {
  assert.equal(parsePesoInput('$1.250.000'), 1250000);
  assert.equal(parsePesoInput('691.667'), 691667);
  assert.equal(parsePesoInput(''), 0);
  assert.equal(formatPesos(104000), '$104.000');
  assert.equal(formatPesos(103750), '$103.750');
  assert.equal(formatNumberWithDots(691667), '691.667');
  assert.equal(formatPercentage(15), '15%');
  assert.equal(formatPercentage(12.5), '12,5%');
});

test('summarizeEntries aggregates pending, delivered, and overdue counts accurately', () => {
  const entries: TitheEntry[] = [
    {
      id: '1',
      concept: 'Honorarios',
      category: 'Trabajo independiente',
      incomeAmount: 691667,
      date: '2026-11-10',
      percentage: 15,
      roundingStep: 1000,
      exactTithe: 103750,
      roundedTithe: 104000,
      baseTenExact: 69167,
      baseTenRounded: 70000,
      manualOverrideAmount: null,
      status: 'pending',
      deliveredAt: null,
      deliveryMethod: null,
      notes: '',
      createdAt: '2026-11-10T10:00:00Z',
    },
    {
      id: '2',
      concept: 'Venta',
      category: 'Negocio / Ventas',
      incomeAmount: 500000,
      date: '2026-11-20',
      percentage: 12,
      roundingStep: 1000,
      exactTithe: 60000,
      roundedTithe: 60000,
      baseTenExact: 50000,
      baseTenRounded: 50000,
      manualOverrideAmount: 65000,
      status: 'pending',
      deliveredAt: null,
      deliveryMethod: null,
      notes: '',
      createdAt: '2026-11-20T10:00:00Z',
    },
    {
      id: '3',
      concept: 'Quincena',
      category: 'Salario / Nómina',
      incomeAmount: 1800000,
      date: '2026-11-01',
      percentage: 15,
      roundingStep: 1000,
      exactTithe: 270000,
      roundedTithe: 270000,
      baseTenExact: 180000,
      baseTenRounded: 180000,
      manualOverrideAmount: null,
      status: 'delivered',
      deliveredAt: '2026-11-08',
      deliveryMethod: 'Sobre en iglesia',
      notes: '',
      createdAt: '2026-11-01T10:00:00Z',
    },
  ];

  assert.equal(getDaysPending('2026-11-10', '2026-11-22'), 12);
  const summary = summarizeEntries(entries, '2026-11-22', 7);
  assert.equal(summary.totalIncome, 2991667);
  assert.equal(summary.pendingCount, 2);
  assert.equal(summary.pendingDeliverTotal, 169000); // 104000 + 65000 override
  assert.equal(summary.pendingExactTotal, 163750);
  assert.equal(summary.pendingTenPercentTotal, 120000);
  assert.equal(summary.deliveredCount, 1);
  assert.equal(summary.deliveredTotal, 270000);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.oldestPendingDate, '2026-11-10');
});

test('composeEntryNotes and parseEntryNotes round-trip money location tags cleanly', () => {
  assert.equal(composeEntryNotes('Cuenta bancaria', ''), 'Cuenta bancaria');
  assert.equal(
    composeEntryNotes('Transferencia', 'Bancolombia nómina'),
    'Transferencia · Bancolombia nómina'
  );
  assert.equal(composeEntryNotes(null, 'Sobre en casa'), 'Sobre en casa');
  assert.equal(composeEntryNotes(null, '   '), '');

  assert.deepEqual(parseEntryNotes('Efectivo'), {
    locationTag: 'Efectivo',
    detailNote: '',
  });
  assert.deepEqual(parseEntryNotes('Cuenta bancaria · Nequi'), {
    locationTag: 'Cuenta bancaria',
    detailNote: 'Nequi',
  });
  assert.deepEqual(parseEntryNotes('Pago en mano · Cliente directo'), {
    locationTag: 'Pago en mano',
    detailNote: 'Cliente directo',
  });
  assert.deepEqual(parseEntryNotes('Nota libre sin etiqueta'), {
    locationTag: null,
    detailNote: 'Nota libre sin etiqueta',
  });
  assert.deepEqual(parseEntryNotes(''), {
    locationTag: null,
    detailNote: '',
  });
});

