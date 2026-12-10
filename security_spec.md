# OpeningIQ Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/repertoires/{repertoireId}`, `/mastery/{openingId}`, `/sessions/{sessionId}`) is strictly owned by `userId`.
2. Unauthenticated users or users whose `email_verified != true` cannot read or write any user profile or subcollection data.
3. No user can read, list, create, update, or delete another user's profile, repertoire, mastery, or training sessions.
4. All document IDs (`userId`, `repertoireId`, `openingId`, `sessionId`) must match `^[a-zA-Z0-9_\-]+$` with max length 128.
5. `uid` / `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must strictly equal `request.time`.
6. Subcollection writes require parent `/users/{userId}` existence (Master Gate via `exists()`).
7. Training sessions under `/users/{userId}/sessions/{sessionId}` are append-only immutable logs (no updates allowed).

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-user profile read**: User B attempts `get` on `/users/userA`.
2. **Unverified email write**: Signed-in user with `email_verified: false` attempts `create` on `/users/userA`.
3. **Identity spoofing on create**: User A creates `/users/userA/repertoires/r1` with `ownerId: "userB"`.
4. **Shadow field injection**: User A updates `/users/userA` adding ghost field `isAdmin: true`.
5. **Immutable createdAt tampering**: User A updates `/users/userA` changing `createdAt`.
6. **Client-forged timestamp**: User A creates `/users/userA/sessions/s1` with client timestamp `createdAt != request.time`.
7. **ID poisoning**: User A creates `/users/userA/repertoires/../../etc/passwd` or 500-char ID.
8. **Oversized PGN DoW attack**: User A writes `pgn` with 50,000 characters (exceeding 2,000 limit).
9. **Unbounded array DoW attack**: User A writes `moves` with 100 entries (exceeding 60 limit).
10. **Invalid enum value**: User A writes `color: "purple"` or `mode: "hacked"`.
11. **Session mutation attack**: User A attempts `update` on immutable `/users/userA/sessions/s1`.
12. **Orphaned subcollection write**: User A attempts to create `/users/userA/repertoires/r1` when parent `/users/userA` does not exist.
