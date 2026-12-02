# Security Specification — Control de Diezmos

## 1. Data Invariants
1. **Strict Ownership Isolation:** Every document in `/titheEntries/{entryId}` MUST store `ownerId == request.auth.uid`, and every document in `/userSettings/{userId}` MUST have `userId == request.auth.uid` and `ownerId == request.auth.uid`. No user may read, list, create, update, or delete another user's records.
2. **Verified Email Requirement:** All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps:** `ownerId` and `createdAt` can never change after creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Strict Schema & Bounds:** Every string enforces `.size()` bounds, IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), numeric amounts are strictly positive/bounded, enums are allowlisted, and shadow/ghost fields are rejected via `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)`.
5. **Action-Based State Transitions:** Updates on `/titheEntries/{entryId}` are restricted to explicit actions (`editDetails`, `markDelivered`, `reopenPending`) wrapped by `isValidTitheEntry(incoming())`.
6. **Zero PII Stored in Firestore:** Neither `/titheEntries` nor `/userSettings` stores email, phone, or physical address.

## 2. The "Dirty Dozen" Attack Payloads (Must All Be Denied)
1. **Unauthenticated Read/List:** Unauthenticated client attempts `get` or `list` on `/titheEntries`.
2. **Cross-User Read:** Authenticated user B attempts `get` on user A's `/titheEntries/{entryId}`.
3. **Unscoped List Query:** Authenticated user B queries `/titheEntries` without `where('ownerId', '==', uidB)`.
4. **Identity Spoofing on Create:** User B creates `/titheEntries/e1` with `ownerId: uidA`.
5. **Unverified Email Write:** Authenticated user with `email_verified: false` attempts to create a `TitheEntry`.
6. **Shadow / Ghost Field Injection on Create:** User A includes `isAdmin: true` or `extraField: 123` on create.
7. **Shadow Field Injection on Update:** User A attempts to add `isVerified: true` during an update.
8. **Immutable Field Tampering (`ownerId` / `createdAt`):** User A attempts to change `ownerId` or `createdAt` on an existing entry.
9. **Client-Spoofed Timestamp:** User A submits a past/future timestamp instead of `serverTimestamp()` (`request.time`).
10. **Path Variable Poisoning:** User A writes to `/titheEntries/invalid$id!with*spaces` or a 200-char document ID.
11. **Value Poisoning / Oversized String:** User A sets `concept` to a 500-char string (limit 160), `percentage: 250`, or `roundingStep: 999`.
12. **Invalid Status Transition / Incomplete Delivery:** User A sets `status: 'delivered'` while leaving `deliveredAt: null` or `deliveryMethod: null`.
