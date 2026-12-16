# Zimba Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unspecified paths under `/databases/{database}/documents` are rejected for read and write.
2. **PII Isolation**: User email addresses are never stored inside Firestore documents; `/users/{userId}` and its subcollections (`liked`, `history`, `queue`) are strictly restricted to the authenticated owner (`request.auth.uid == userId`).
3. **Verified Writes**: Every write requires `request.auth != null && request.auth.token.email_verified == true`.
4. **Master Gate on Playlists**: Tracks in `/playlists/{playlistId}/tracks/{itemId}` validate parent `/playlists/{playlistId}` via `get()`; reading requires owner or `isPublic == true`, adding requires owner or `isCollaborative == true`, and deleting requires owner or `addedBy == request.auth.uid`.
5. **Immutable Audit Fields & Server Timestamps**: `uid`, `ownerId`, `createdAt`, `addedBy`, and `addedAt` cannot be modified after creation. Every timestamp on create/update must equal `request.time`.
6. **Strict Schema & Bounds**: Every document enforces exact allowed keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly` on update), `.size()` limits on every string and array, bounded profile metadata (`age` `0` or `13..120`, `zodiacSign <= 24`, `bio <= 280`), and ID regex `^[a-zA-Z0-9_\-]+$` (<= 128 chars) on single-document operations.
7. **No Blanket List Queries**: Every `allow list` rule evaluates `resource.data` or owner path binding (`userId == request.auth.uid`, `resource.data.isPublic == true`, or `resource.data.ownerId == request.auth.uid`).

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)

1. **Identity Spoofing on Profile Create** (`users/victim`): `{ "uid": "victim", "displayName": "Hacker", ... }`
2. **Shadow Field Injection on Profile** (`users/alice`): `{ ..., "isAdmin": true }`
3. **Unverified Email Write** (`chatMessages/m1` with `email_verified: false`): `{ "uid": "alice", "text": "hi", ... }`
4. **PII / Profile Cross-Read** (`GET users/bob` by `alice`): Denied because `alice != bob`.
5. **Blanket Unfiltered Playlist List** (`LIST playlists` without `where` by `alice`): Denied when any private playlist exists because `allow list` checks `ownerId == uid || isPublic == true`.
6. **ID Poisoning** (`users/alice/liked/` + 200-char ID or `../bad`): Denied by `isValidId()`.
7. **Oversized Chat Payload** (`chatMessages/m2`): `{ "text": "<401+ chars>", ... }`
8. **Backdated Timestamp** (`chatMessages/m3`): `{ ..., "createdAt": "2020-01-01T00:00:00Z" }`
9. **Immutable Owner Transfer** (`UPDATE playlists/p1`): `{ "ownerId": "eve", "updatedAt": request.time }`
10. **Non-Owner Track Injection into Private Playlist** (`CREATE playlists/privateP/tracks/t1` by `eve`): Denied by parent Master Gate.
11. **Chat Message Tampering** (`UPDATE chatMessages/m1` by author): Denied because chat messages are immutable (`allow update: if false`).
12. **Value Poisoning on Playlist Update** (`UPDATE playlists/p1`): `{ "trackCount": "nine", "updatedAt": request.time }` or `eqBands` array of wrong size/type.
