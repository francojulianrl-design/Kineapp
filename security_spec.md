# KineAxis Firestore Security Specification

## 1. Data Invariants

1. **Master Gate Ownership**: Every subcollection document (`exercises`, `evolutions`, `evaluations`, `workoutLogs`, `reminders`) under `/patients/{patientId}` validates access by fetching its parent `/patients/{patientId}` document via `get()`. Only the owning `kinesiologistId`, the linked patient (`patientUid == request.auth.uid` or verified `patientEmail == request.auth.token.email`), or a verified bootstrapped admin may read; only the owning `kinesiologistId` (or admin) may write clinical records (`exercises`, `evolutions`, `evaluations`).
2. **Patient Write Boundaries**: A linked patient may ONLY:
   - Link their `patientUid` once on `/patients/{patientId}` when their verified email matches `patientEmail`.
   - Create `workoutLogs` under their own `patientId` with `authorUid == request.auth.uid`.
   - Create or toggle/update `reminders` under their own `patientId`.
   - Never modify `kinesiologistId`, `diagnosis`, `exercises`, `evolutions`, or `evaluations`.
3. **PII Isolation**: `/users/{userId}` and `/patients/{patientId}` strictly forbid blanket `isSignedIn()` reads. `allow list` explicitly evaluates `resource.data`.
4. **Validation Blueprints & Temporal Integrity**: Every write validates required/allowed keys, strict string `.size()`, numeric ranges (EVA 0-10, Daniels 0-5, ROM 0-360, functionalScore 0-100), regex IDs (`^[a-zA-Z0-9_\-]+$`), immutable fields (`kinesiologistId`, `patientId`, `createdAt`), and `request.time` server timestamps.
5. **Verified Identity**: All writes mandate `request.auth.token.email_verified == true`.

## 2. The Dirty Dozen Payloads (Must Return PERMISSION_DENIED)

1. **Self-Assigned Kinesiologist Role Escalation**: Updating `/users/{uid}` to change `role` from `"patient"` to `"kinesiologist"`.
2. **Unverified Email Admin Spoof**: Attempting read/write with `email == "francojulianrl@gmail.com"` when `email_verified == false`.
3. **Cross-Patient PII Read**: Authenticated Patient B attempting `get` on Patient A's `/patients/{patientA}`.
4. **Shadow Field Injection on Patient Create**: Creating `/patients/{id}` with an extra undocumented field `isAdminApproved: true`.
5. **Owner Spoofing on Patient Create**: Creating `/patients/{id}` with `kinesiologistId` set to another user's UID.
6. **Patient Altering Clinical Diagnosis**: Linked patient attempting `update` on `/patients/{id}` modifying `diagnosis` or `phase`.
7. **Patient Creating Clinical Evaluation**: Linked patient attempting `create` on `/patients/{id}/evaluations/{evalId}`.
8. **Patient Mutating Prescribed Exercise**: Linked patient attempting `update` on `/patients/{id}/exercises/{exId}` changing `sets` or `tips`.
9. **ID Poisoning**: Creating a document with `{patientId}` containing spaces, slashes, or 200+ characters.
10. **Value Poisoning (Out-of-Range EVA)**: Creating `/patients/{id}/workoutLogs/{logId}` with `painEva: 99` or `notes` exceeding 300 characters.
11. **Client Timestamp Forgery**: Creating a workout log with a backdated client timestamp instead of `request.time`.
12. **Unbounded Array in Reminders**: Creating `/patients/{id}/reminders/{remId}` with `days` containing 15 elements or non-string entries.
