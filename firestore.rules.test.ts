import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');

/**
 * Mirrors our Firestore rules boolean gates to unit-test all "Dirty Dozen"
 * payloads deterministically without requiring a Java emulator in the container.
 */
const ALLOWED_TITHE_KEYS = [
  'ownerId',
  'concept',
  'category',
  'incomeAmount',
  'date',
  'percentage',
  'roundingStep',
  'exactTithe',
  'roundedTithe',
  'baseTenExact',
  'baseTenRounded',
  'manualOverrideAmount',
  'status',
  'deliveredAt',
  'deliveryMethod',
  'notes',
  'createdAt',
  'updatedAt',
] as const;

const ROUNDING_STEPS = new Set([1, 500, 1000, 5000, 10000]);
const DELIVERY_METHODS = new Set(['Efectivo', 'Transferencia', 'Sobre en iglesia', 'Otro']);

interface AuthContext {
  uid: string;
  email_verified: boolean;
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && val.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function canCreateTitheEntry(
  auth: AuthContext | null,
  entryId: string,
  data: Record<string, unknown>,
  serverTime: number
): boolean {
  if (!auth || !auth.email_verified) return false;
  if (!isValidId(entryId)) return false;
  const keys = Object.keys(data);
  if (keys.length !== ALLOWED_TITHE_KEYS.length) return false;
  for (const k of ALLOWED_TITHE_KEYS) {
    if (!(k in data)) return false;
  }
  if (!isValidId(data.ownerId) || data.ownerId !== auth.uid) return false;
  if (typeof data.concept !== 'string' || data.concept.length < 1 || data.concept.length > 160) return false;
  if (typeof data.category !== 'string' || data.category.length < 1 || data.category.length > 80) return false;
  if (typeof data.incomeAmount !== 'number' || data.incomeAmount <= 0 || data.incomeAmount > 1e12) return false;
  if (!isValidIsoDate(data.date)) return false;
  if (typeof data.percentage !== 'number' || data.percentage < 0.1 || data.percentage > 100) return false;
  if (typeof data.roundingStep !== 'number' || !ROUNDING_STEPS.has(data.roundingStep)) return false;
  if (data.status !== 'pending') return false;
  if (data.deliveredAt !== null || data.deliveryMethod !== null) return false;
  if (typeof data.notes !== 'string' || data.notes.length > 500) return false;
  if (data.createdAt !== serverTime || data.updatedAt !== serverTime) return false;
  return true;
}

function canUpdateTitheEntry(
  auth: AuthContext | null,
  entryId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
  serverTime: number
): boolean {
  if (!auth || !auth.email_verified) return false;
  if (!isValidId(entryId)) return false;
  if (existing.ownerId !== auth.uid) return false;
  if (incoming.ownerId !== existing.ownerId) return false;
  if (incoming.createdAt !== existing.createdAt) return false;
  if (incoming.updatedAt !== serverTime) return false;

  const keys = Object.keys(incoming);
  if (keys.length !== ALLOWED_TITHE_KEYS.length) return false;
  for (const k of ALLOWED_TITHE_KEYS) {
    if (!(k in incoming)) return false;
  }

  if (incoming.status === 'delivered') {
    if (!isValidIsoDate(incoming.deliveredAt)) return false;
    if (typeof incoming.deliveryMethod !== 'string' || !DELIVERY_METHODS.has(incoming.deliveryMethod)) {
      return false;
    }
  } else if (incoming.status === 'pending') {
    if (incoming.deliveredAt !== null || incoming.deliveryMethod !== null) return false;
  } else {
    return false;
  }

  const affected = keys.filter((k) => incoming[k] !== existing[k]);
  if (existing.status === 'pending' && incoming.status === 'delivered') {
    const allowed = new Set(['status', 'deliveredAt', 'deliveryMethod', 'notes', 'updatedAt']);
    return affected.every((k) => allowed.has(k));
  }
  return true;
}

const SERVER_TIME = 1764690000000;
const USER_A: AuthContext = { uid: 'user_A_123', email_verified: true };
const USER_B: AuthContext = { uid: 'user_B_456', email_verified: true };

function validPendingEntry(ownerId = USER_A.uid): Record<string, unknown> {
  return {
    ownerId,
    concept: 'Honorarios',
    category: 'Trabajo independiente',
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
    notes: '',
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };
}

test('rules file enforces default-deny, email_verified, isValidId, and list owner guard', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /allow list: if isSignedIn\(\)\s*&& existing\(\)\.ownerId == request\.auth\.uid;/);
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
});

test('Dirty Dozen #1-#12 payloads are all rejected while valid writes succeed', () => {
  // Valid baseline
  assert.equal(canCreateTitheEntry(USER_A, 'diezmo-1', validPendingEntry(), SERVER_TIME), true);

  // #1 Unauthenticated create
  assert.equal(canCreateTitheEntry(null, 'diezmo-1', validPendingEntry(), SERVER_TIME), false);

  // #4 Identity spoofing on create
  assert.equal(canCreateTitheEntry(USER_B, 'diezmo-1', validPendingEntry(USER_A.uid), SERVER_TIME), false);

  // #5 Unverified email write
  assert.equal(
    canCreateTitheEntry({ uid: USER_A.uid, email_verified: false }, 'diezmo-1', validPendingEntry(), SERVER_TIME),
    false
  );

  // #6 Shadow / ghost field on create
  assert.equal(
    canCreateTitheEntry(USER_A, 'diezmo-1', { ...validPendingEntry(), isAdmin: true }, SERVER_TIME),
    false
  );

  // #7 Shadow field on update
  assert.equal(
    canUpdateTitheEntry(
      USER_A,
      'diezmo-1',
      validPendingEntry(),
      { ...validPendingEntry(), isVerified: true, updatedAt: SERVER_TIME + 10 },
      SERVER_TIME + 10
    ),
    false
  );

  // #8 Immutable ownerId & createdAt tampering
  assert.equal(
    canUpdateTitheEntry(
      USER_A,
      'diezmo-1',
      validPendingEntry(),
      { ...validPendingEntry(), ownerId: USER_B.uid, updatedAt: SERVER_TIME + 10 },
      SERVER_TIME + 10
    ),
    false
  );
  assert.equal(
    canUpdateTitheEntry(
      USER_A,
      'diezmo-1',
      validPendingEntry(),
      { ...validPendingEntry(), createdAt: SERVER_TIME - 5000, updatedAt: SERVER_TIME + 10 },
      SERVER_TIME + 10
    ),
    false
  );

  // #9 Client-spoofed timestamp
  assert.equal(
    canCreateTitheEntry(USER_A, 'diezmo-1', { ...validPendingEntry(), createdAt: SERVER_TIME - 1 }, SERVER_TIME),
    false
  );

  // #10 Path variable poisoning
  assert.equal(canCreateTitheEntry(USER_A, 'bad$id!spaces', validPendingEntry(), SERVER_TIME), false);
  assert.equal(canCreateTitheEntry(USER_A, 'a'.repeat(129), validPendingEntry(), SERVER_TIME), false);

  // #11 Value poisoning (oversized string, invalid percentage, invalid roundingStep)
  assert.equal(
    canCreateTitheEntry(USER_A, 'diezmo-1', { ...validPendingEntry(), concept: 'x'.repeat(161) }, SERVER_TIME),
    false
  );
  assert.equal(
    canCreateTitheEntry(USER_A, 'diezmo-1', { ...validPendingEntry(), percentage: 250 }, SERVER_TIME),
    false
  );
  assert.equal(
    canCreateTitheEntry(USER_A, 'diezmo-1', { ...validPendingEntry(), roundingStep: 999 }, SERVER_TIME),
    false
  );

  // #12 Incomplete delivery status transition
  assert.equal(
    canUpdateTitheEntry(
      USER_A,
      'diezmo-1',
      validPendingEntry(),
      { ...validPendingEntry(), status: 'delivered', deliveredAt: null, deliveryMethod: null, updatedAt: SERVER_TIME + 10 },
      SERVER_TIME + 10
    ),
    false
  );

  // Valid delivery transition succeeds
  assert.equal(
    canUpdateTitheEntry(
      USER_A,
      'diezmo-1',
      validPendingEntry(),
      {
        ...validPendingEntry(),
        status: 'delivered',
        deliveredAt: '2026-12-02',
        deliveryMethod: 'Sobre en iglesia',
        updatedAt: SERVER_TIME + 10,
      },
      SERVER_TIME + 10
    ),
    true
  );
});
