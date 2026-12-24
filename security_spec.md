# Security Specification — LapisQC Studio

## 1. Data Invariants
1. Every `/projects/{projectId}` document belongs strictly to `ownerId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. Every subcollection document (`qcItems`, `storyPanels`, `playTestDays`) must match an existing parent `/projects/{projectId}` whose `ownerId == request.auth.uid`.
3. `ownerId`, `projectId`, and `createdAt` are immutable after creation.
4. Timestamps (`createdAt`, `updatedAt`) are strictly validated against `request.time`.
5. All IDs match `^[a-zA-Z0-9_\-]+$` and are bounded `<= 128` characters.
6. All strings have explicit `.size()` maximums synchronized with `firebase-blueprint.json`; all arrays are bounded (`testerNames.size() <= 30`, `howToSteps.size() <= 5`).
7. No shadow/extra fields are allowed on create (`hasOnly`) or update (`affectedKeys().hasOnly()`).
8. `allow list` strictly evaluates `resource.data.ownerId == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read on `/projects/p1`.
2. Spoofed `ownerId` creating `/projects/p2` as another UID.
3. Unverified email (`email_verified: false`) writing `/projects/p3`.
4. Shadow/ghost field injection (`isAdmin: true`) on project create.
5. Cross-user `list` query on `/projects` without owner filter.
6. Mutating immutable `ownerId` or `createdAt` on project update.
7. Oversized `targetUrl` (> 500 chars) on project create/update.
8. Invalid `id` poisoning path `/projects/bad$id!`.
9. Client-supplied fake timestamp `createdAt` != `request.time`.
10. Orphaned `qcItem` creation under non-existent parent project.
11. Cross-user read/update of another user's `/projects/p1/qcItems/q1`.
12. Oversized `testerNames` array (> 30 items) or invalid `dayNumber` (99) in `playTestDays`.
