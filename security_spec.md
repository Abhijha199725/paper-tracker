# Security Specification — StudyPilot AI

## 1. Data Invariants
1. Every document lives under `/users/{userId}` (or one of its 9 subcollections) and carries `ownerId == request.auth.uid`.
2. Users must be authenticated (`request.auth != null`) with a verified email (`request.auth.token.email_verified == true`) for all writes.
3. No user may read, list, create, update, or delete any document under another user's `{userId}` path (strict PII isolation).
4. Document IDs on single-document operations must satisfy `isValidId(id)`: alphanumeric, `_`, `-`, length 1..128.
5. All string fields enforce explicit `.size()` bounds matching `firebase-blueprint.json`.
6. All bounded array fields enforce `.size() <= MAX`.
7. `ownerId` and `createdAt` are immutable on update.
8. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
9. All update rules validate `isValid[Entity](incoming())` first and restrict modified fields with `incoming().diff(existing()).affectedKeys().hasOnly([...])`.
10. Completed `PracticeTest` documents (`status == 'completed'`) are locked against further modification (terminal state).

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-user profile read**: User B attempts `GET /users/userA` -> `PERMISSION_DENIED`.
2. **Identity spoofing on create**: User A creates `/users/userA/chapters/ch1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
3. **Shadow field injection**: User A updates `/users/userA` adding `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Unverified email write**: User A with `email_verified: false` attempts to create a chapter -> `PERMISSION_DENIED`.
5. **ID poisoning**: User A creates `/users/userA/tasks/<1500 char junk id>` -> `PERMISSION_DENIED`.
6. **Timestamp spoofing**: User A creates an assessment with client timestamp `createdAt: 2020-01-01` -> `PERMISSION_DENIED`.
7. **Owner reassignment on update**: User A updates `/users/userA/journal/j1` setting `ownerId: "userB"` -> `PERMISSION_DENIED`.
8. **Type poisoning on whitelisted field**: User A updates `/users/userA/chapters/ch1` setting `completionPercent: "hundred"` -> `PERMISSION_DENIED`.
9. **Oversized string DoW**: User A creates `/users/userA/journal/j1` with `studied` length 50,000 -> `PERMISSION_DENIED`.
10. **Terminal state bypass**: User A updates `/users/userA/tests/t1` when existing `status == 'completed'` to inflate `marksObtained` -> `PERMISSION_DENIED`.
11. **Unbounded array injection**: User A creates `/users/userA/chapters/ch1` with 200 topics -> `PERMISSION_DENIED`.
12. **Unscoped list query**: User B attempts `LIST /users/userA/assessments` -> `PERMISSION_DENIED`.

## 3. Red Team Verification Checklist
- Default-deny catch-all at top of rules: YES.
- `isValidId` applied on `get`, `create`, `update`, `delete` (omitted on `list`): YES.
- `allow list` explicitly checks `isOwner(userId) && resource.data.ownerId == request.auth.uid`: YES.
- No `incoming()` inside `read`/`delete`: YES.
- Strict `hasAll` + `hasOnly` on every `create`: YES.
- `affectedKeys().hasOnly` on every `update`: YES.
- Strict `request.time` timestamp validation: YES.
- Zero blanket `isSignedIn()` reads: YES.
