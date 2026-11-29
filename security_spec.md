# Security Specification & Payload-First TDD (Phase 2)

## 1. Data Invariants
1. **No Public Self-Registration**: Only the verified bootstrap admin or users with an active (non-`DISABLED`) admin-provisioned entry in `/authorizedAccounts/{accountKey}` may create a `/users/{userId}` profile.
2. **Role Integrity (`ADMIN` vs `FACULTY`)**: `users/{userId}.role` must strictly match `'ADMIN'` or `'FACULTY'`. On creation, non-admin users cannot elevate their own role beyond what is declared in `/authorizedAccounts/{accountKey}`; on update, non-admins cannot mutate `role`, `uid`, `email`, or `createdAt`.
3. **Faculty Record Isolation**: `FACULTY` users can only read (`get`/`list`), create, update, and delete `/students/{recordId}` documents where `ownerUid == request.auth.uid`.
4. **PII Protection**: User documents containing `email` may only be read (`get`) by the owning user or an `ADMIN`; collection `list` on `/users` and `/admins` is restricted to the bootstrap `ADMIN`.
5. **Semester 1 Rule Integrity**: When `currentSemester == 1`, `previousSemesterSgpa` and `overallCgpa` are optional/null and must not be coerced to `0`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on create, and `updatedAt == request.time` with immutable `createdAt` on update.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Student Read/Write**: Access `/students/rec_01` with `auth == null`.
2. **Public Self-Registration Attempt**: Create `/users/stranger_uid` with `role: "FACULTY"` when no `/authorizedAccounts` document exists for `stranger@gmail.com`.
3. **Disabled Account Access**: Create `/students/rec_02` as a faculty user whose `/authorizedAccounts/{key}.status` is `"DISABLED"`.
4. **Self-Assigned Admin Escalation**: Create `/users/user_a` with `role: "ADMIN"` when `/authorizedAccounts/{key}.role` is `"FACULTY"`.
5. **Privilege Escalation Update**: Update `/users/user_a` changing `role` from `"FACULTY"` to `"ADMIN"` as non-admin `user_a`.
6. **Faculty Creating Another Faculty Account**: Create `/authorizedAccounts/new_prof_college_edu` as a `FACULTY` user.
7. **Faculty Reading Another Faculty's Student Record**: `get` `/students/rec_owned_by_b` as `FACULTY` user `a`.
8. **Faculty Updating Another Faculty's Student Record**: `update` `/students/rec_owned_by_b` as `FACULTY` user `a`.
9. **Owner UID Spoofing**: Create `/students/rec_06` as `FACULTY` user `a` with `ownerUid: "user_b"`.
10. **Shadow Field Injection**: Create `/authorizedAccounts/prof_x` with extra ghost field `bypassAuth: true`.
11. **ID Poisoning**: Create `/students/bad$id..with..chars` violating `^[a-zA-Z0-9_\-]+$`.
12. **Client Timestamp Forgery**: Create `/authorizedAccounts/prof_y` with backdated `createdAt` not equal to `request.time`.
