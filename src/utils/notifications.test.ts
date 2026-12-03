import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPendingReminderBody,
  shouldTriggerScheduledReminder,
} from './notifications';
import type { TitheEntry } from '../types';

test('shouldTriggerScheduledReminder fires on matching day at or after reminder time', () => {
  // 2026-12-06 is a Sunday (day 0)
  const sundayMorning = new Date(2026, 11, 6, 9, 15);
  assert.equal(
    shouldTriggerScheduledReminder({
      enabled: true,
      pendingCount: 2,
      overdueCount: 0,
      reminderDay: 'Domingo',
      reminderTime: '09:00',
      lastNotifiedDate: null,
      now: sundayMorning,
    }),
    true
  );

  // Before reminder time should NOT fire
  const sundayEarly = new Date(2026, 11, 6, 8, 30);
  assert.equal(
    shouldTriggerScheduledReminder({
      enabled: true,
      pendingCount: 2,
      overdueCount: 0,
      reminderDay: 'Domingo',
      reminderTime: '09:00',
      lastNotifiedDate: null,
      now: sundayEarly,
    }),
    false
  );

  // Already notified today should NOT fire again
  assert.equal(
    shouldTriggerScheduledReminder({
      enabled: true,
      pendingCount: 2,
      overdueCount: 0,
      reminderDay: 'Domingo',
      reminderTime: '09:00',
      lastNotifiedDate: '2026-12-06',
      now: sundayMorning,
    }),
    false
  );
});

test('shouldTriggerScheduledReminder fires on non-matching day if overdue or Cualquier día', () => {
  // 2026-12-02 is a Wednesday (day 3)
  const wednesdayMorning = new Date(2026, 11, 2, 10, 0);

  // Non-matching day with no overdue -> false
  assert.equal(
    shouldTriggerScheduledReminder({
      enabled: true,
      pendingCount: 1,
      overdueCount: 0,
      reminderDay: 'Domingo',
      reminderTime: '09:00',
      lastNotifiedDate: null,
      now: wednesdayMorning,
    }),
    false
  );

  // Overdue entry -> true even on Wednesday
  assert.equal(
    shouldTriggerScheduledReminder({
      enabled: true,
      pendingCount: 1,
      overdueCount: 1,
      reminderDay: 'Domingo',
      reminderTime: '09:00',
      lastNotifiedDate: null,
      now: wednesdayMorning,
    }),
    true
  );

  // Cualquier día -> true
  assert.equal(
    shouldTriggerScheduledReminder({
      enabled: true,
      pendingCount: 1,
      overdueCount: 0,
      reminderDay: 'Cualquier día',
      reminderTime: '09:00',
      lastNotifiedDate: null,
      now: wednesdayMorning,
    }),
    true
  );
});

test('buildPendingReminderBody includes pending total and money location breakdown', () => {
  const sampleEntries: TitheEntry[] = [
    {
      id: 'e1',
      concept: 'Salario',
      category: 'Salario / Nómina',
      incomeAmount: 691667,
      date: '2026-12-02',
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
      notes: 'Cuenta bancaria · Bancolombia',
      createdAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'e2',
      concept: 'Consultoría',
      category: 'Trabajo independiente',
      incomeAmount: 300000,
      date: '2026-12-02',
      percentage: 15,
      roundingStep: 1000,
      exactTithe: 45000,
      roundedTithe: 45000,
      baseTenExact: 30000,
      baseTenRounded: 30000,
      manualOverrideAmount: null,
      status: 'pending',
      deliveredAt: null,
      deliveryMethod: null,
      notes: 'Efectivo',
      createdAt: '2026-12-02T11:00:00Z',
    },
  ];

  const body = buildPendingReminderBody(sampleEntries, 'Iglesia Central');
  assert.ok(body.includes('2 diezmos pendientes'));
  assert.ok(body.includes('$149.000'));
  assert.ok(body.includes('Iglesia Central'));
  assert.ok(body.includes('Cuenta bancaria $104.000'));
  assert.ok(body.includes('Efectivo $45.000'));
});
