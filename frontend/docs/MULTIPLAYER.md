# Multiplayer and HTTP Communication

## Socket connection

`src/socket.ts` holds one lazily created Socket.IO client. `connectSocket()`
creates it with `io()` (no explicit URL, namespace, transport, or reconnection
configuration) and returns the same instance thereafter. `getSocket()` returns
the existing instance, and `disconnectSocket()` removes all listeners,
disconnects it, and clears the singleton.

HTTP requests use relative `fetch` URLs. Cookie-backed calls pass
`credentials: 'include'`; the frontend does not store a bearer token. Socket
traffic is separate from HTTP session requests and is used for room membership
and game updates.

## Room and restore flow

```mermaid
sequenceDiagram
    participant UI as React page
    participant Socket as socket.ts singleton
    participant Server as Backend
    UI->>Socket: connectSocket()
    UI->>Server: create_room / join_room / join_room_code
    Server-->>UI: joined(JoinedPayload)
    UI->>UI: store joinedData and gameRoomId
    UI->>Server: game_start
    Server-->>UI: gamestart with players and map
    UI->>UI: render GameCanvas
```

`CreateRoom` emits `create_room`; `JoinRoom` emits `get_rooms`, `join_room`, or
`join_room_code`. The room screen listens for lobby updates and `gamestart`. The
starting screen records `gameRoomId` in local storage.

On a reload at `/game`, `AppContent` first restores the HTTP session. If the
user is authenticated and there is a stored room ID, it connects and emits
`join_room` (waiting for `connect` if needed). A `joined` event restores the
payload; `join_error` clears the stale room ID. Leaving the room route clears
the stored ID and joined state.

## Client-to-server events

These are the event names and payloads emitted by the frontend:

| Event            | Caller                           | Payload / acknowledgement                                                  |
| ---------------- | -------------------------------- | -------------------------------------------------------------------------- |
| `get_rooms`      | `JoinRoom`                       | No payload                                                                 |
| `create_room`    | `CreateRoom`                     | `{ name }`                                                                 |
| `join_room`      | `AppContent`, `JoinRoom`, `Room` | `{ roomId }`                                                               |
| `join_room_code` | `JoinRoom`                       | `{ code }`                                                                 |
| `game_start`     | `Room`                           | No payload                                                                 |
| `leave_room`     | `AppContent`, `GameCanvas`       | No payload                                                                 |
| `player_move`    | `GameScene`                      | `{ x, y, moving }`                                                         |
| `player_attack`  | `GameScene`                      | `{ direction }`; acknowledgement `{ ok }` gates the local attack animation |
| `castleattack`   | `GameScene`                      | No payload                                                                 |
| `upgrade_castle` | `GameCanvas`                     | `{}`; five-second acknowledgement timeout                                  |
| `craftweapon`    | `Forgemenu`                      | `{ weapon }`; success response includes weapon and inventory               |
| `equiparmor`     | `Forgemenu`                      | `{}`; five-second acknowledgement timeout                                  |
| `new_catapult`   | `Forgemenu`                      | `{ targetUserId }`; success response includes inventory                    |

## Server-to-client events used by the frontend

The table lists the payload fields read by frontend handlers. It is not a
replacement for the backend's full event contract.

| Event                             | Frontend reads                                                 |
| --------------------------------- | -------------------------------------------------------------- |
| `joined`                          | `JoinedPayload` (`roomId`, `player`, `players`, `map`, `room`) |
| `join_error`                      | `{ message }`                                                  |
| `rooms_list`                      | Array of room summaries                                        |
| `room_update`                     | `roomId`, `playerCount`, `maxPlayers`, `hostId`                |
| `gamestart`                       | `roomId`, `players`, `map`                                     |
| `player_joined`, `player_left`    | Player data                                                    |
| `player_move`                     | `socketId`, `x`, `y`, `moving`                                 |
| `player_hp`                       | `socketId`, `hp`, `reason`                                     |
| `player_died`, `player_respawned` | `{ player }`                                                   |
| `player_attacked`                 | `socketId`, `direction`                                        |
| `player_weapon_equipped`          | `socketId`, `weapon`                                           |
| `can_attack`                      | `{ ready }`                                                    |
| `resource_collected`              | `x`, `y`, `type`                                               |
| `inventory_updated`               | `playerId`, `inventory` (`wood`, `iron`)                       |
| `resource_spawned`                | `x`, `y`, `type`                                               |
| `castlelvlupdate`                 | `socketId`, `level`                                            |
| `armor`                           | `{ armor }`                                                    |
| `castle_attack_started`           | `socketId`, `start`, `target`, `durationMs`                    |
| `catapult_attack`                 | `start`, `target`, `durationMs`                                |
| `castle_damaged`                  | `playerSlot`, `health`, `level`                                |
| `catapult_spawn`                  | `catapultId`, `position`                                       |
| `catapult_move`                   | `catapultId`, `position`                                       |
| `catapult_fire`                   | `catapultId`, `direction`                                      |
| `catapult_damaged`                | `catapultId`, `health`, `maxHealth`                            |
| `catapult_broken`                 | `catapultId`                                                   |
| `boulderready`                    | `{ ready }`                                                    |
| `game_end`                        | Optional `winnerid`                                            |

`GameCanvas` registers its game handlers for the mounted game and removes those
same handlers in the effect cleanup. `Room` similarly removes its lobby
listeners on unmount/dependency change. Some room actions use one-shot listeners
for their responses.

## Frontend HTTP endpoints

`fetch` calls are made from `AppContent` and the page that owns each form:

| Endpoint                                | Use                               |
| --------------------------------------- | --------------------------------- |
| `GET /api/auth/me`                      | Restore/check the current session |
| `GET /api/ping`                         | Backend health check              |
| `POST /api/auth/register`               | Registration                      |
| `POST /api/auth/signin`                 | Sign-in                           |
| `POST /api/auth/logout`                 | Logout                            |
| `POST /api/auth/password-reset/request` | Request password reset            |
| `POST /api/auth/password-reset`         | Submit password reset             |
| `GET /api/auth/2fa/status`              | Read 2FA status                   |
| `POST /api/auth/2fa/setup`              | Start 2FA setup                   |
| `POST /api/auth/2fa/confirm`            | Confirm 2FA setup                 |
| `POST /api/auth/2fa/disable`            | Disable 2FA                       |
| `POST /api/auth/2fa/verify`             | Verify login-time 2FA             |

`vite.config.ts` proxies `/api`, `/verify-email`, and `/setup-2fa` to the
backend in development. The frontend calls `io()` without a URL, so Socket.IO
uses the page origin and default path; the Vite config does not define a
Socket.IO proxy entry.
