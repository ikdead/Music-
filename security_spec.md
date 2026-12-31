# Security Specification — Lyra (easy money) Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`liked`, `saved`, `blocked`, `playlists`, `playlists/{playlistId}/tracks`, `history`) belongs strictly to `userId` and is unreadable/unwritable by any other user or unauthenticated client.
2. PII (`email`) is stored exclusively inside `/users/{userId}` which restricts `get` and `list` to `isOwner(userId)` (no blanket signed-in reads).
3. All document IDs (`userId`, `trackId`, `playlistId`, `eventId`) match `^[a-zA-Z0-9_\-]+$` with length `1..128` (`1..80` for playlists, `1..64` for tracks).
4. Every string has an explicit `.size()` bound; no base64 image blobs or unbounded arrays are permitted in Firestore.
5. `ownerId`, `uid`, `id`, and `createdAt` are immutable on updates; timestamps must match `request.time`.
6. Write operations require `request.auth.token.email_verified == true` (standard Google Sign-In satisfies this).
7. A playlist track document requires its parent playlist document to exist and belong to `request.auth.uid` (Master Gate).

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/alice`.
2. Authenticated `bob` reading `/users/alice` (PII leak).
3. Authenticated `bob` listing `/users/alice/liked`.
4. `alice` creating `/users/alice` with `uid: "bob"` (identity spoofing).
5. `alice` creating `/users/alice` with shadow field `isAdmin: true` (ghost field).
6. `alice` creating `/users/alice` with `email_verified: false` (unverified token).
7. `alice` updating `/users/alice` modifying immutable `createdAt`.
8. `alice` creating `/users/alice/liked/bad$id!` (ID poisoning).
9. `alice` creating `/users/alice/liked/abc` with 500-char `title` (size overflow).
10. `alice` creating `/users/alice/playlists/pl1/tracks/t1` when parent `/users/alice/playlists/pl1` does not exist (orphaned child).
11. `alice` creating `/users/alice/liked/abc` with client-forged `createdAt` (`!= request.time`).
12. `alice` updating `/users/alice/playlists/pl1` with `trackCount: "999"` (value/type poisoning).
