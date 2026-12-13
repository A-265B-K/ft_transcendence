# Frontend Architecture

## Runtime layers

```mermaid
flowchart LR
    Browser[Browser] --> Main[main.tsx]
    Main --> App[App and AppContent]
    App --> Router[BrowserRouter and Routes]
    Router --> Pages[Route screens]
    Pages --> HTTP[Same-origin fetch]
    Pages --> Socket[socket.ts singleton]
    Socket <--> Backend[Socket.IO backend]
    Pages --> Canvas[GameCanvas]
    Canvas --> Facade[Game]
    Facade --> Pixi[Pixi Application and ticker]
    Pixi --> Scene[GameScene]
    Scene --> World[Map, camera, and entities]
```

`main.tsx` imports global CSS and the i18next setup, then mounts `App` into
`#root`. `App` provides `BrowserRouter`; `AppContent` declares routes and
coordinates cross-route session and room state.

## React ownership and component responsibilities

| Component/module                                     | Responsibility                                                                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppContent`                                         | Checks the HTTP session, tracks user and `JoinedPayload`, handles server health, route changes, room restoration, logout, and leaving a room |
| Authentication/settings pages                        | Own their form and request state and call the relevant HTTP endpoints                                                                        |
| `CreateRoom`, `JoinRoom`, `Room`                     | Use Socket.IO for room creation, room discovery/join, lobby updates, and game start                                                          |
| `GameCanvas`                                         | Creates/destroys `Game`, binds game socket events, maintains HUD state, and renders the React overlay                                        |
| `Forgemenu`, `Inventory`, `GamePauseMenu`, `Endgame` | Render focused HUD/action UI and call callbacks supplied by `GameCanvas`                                                                     |
| `socket.ts`                                          | Creates and manages the shared Socket.IO client connection                                                                                   |

React's built-in hooks (`useState`, `useEffect`, `useRef`, and `useCallback`)
are used where component-local state or lifecycle is needed. Forms and
route-specific UI state remain in their page component; `AppContent` only holds
the user, room/game payload, loading, and room-restore state shared across
routes.

## State ownership

| State/data                                       | Owner and synchronization                                                                    |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Session user                                     | `AppContent`; initially loaded from `GET /api/auth/me`                                       |
| Room/game payload                                | `AppContent`; populated by `joined` and `gamestart` flows                                    |
| Restore room ID                                  | `localStorage.gameRoomId`; used as a hint to emit `join_room` after session restoration      |
| Form and lobby view state                        | Individual route components                                                                  |
| HUD values                                       | React state in `GameCanvas`, updated from socket events or engine snapshots                  |
| Player positions, map tiles, sprites, animations | Pixi game objects and `GameScene`                                                            |
| Resource inventory in the engine                 | Game `Inventory`; synchronized from server event/ack data and exposed to React as a snapshot |

## Application and room lifecycle

1. `AppContent` calls `GET /api/auth/me` with credentials and stores the
   returned user when the session is valid.
2. Authenticated users create a room, join by ID/code, or select a listed room.
   The room response provides a `JoinedPayload`.
3. If the route changes into `/game` after a reload and no payload is present,
   `AppContent` reads `gameRoomId`, connects, waits for `connect` if necessary,
   and emits `join_room`. A failed restore clears the stored room ID.
4. `Room` listens for `gamestart`, combines the updated players/map with the
   current payload, then calls the route callback to enter `/game`.
5. `GameCanvas` starts the Pixi engine and owns the mounted game's event
   handlers and HUD.
6. On leaving the room route, `AppContent` emits `leave_room`, clears the room
   ID and joined payload, and ends restore state. The explicit game-leave action
   also destroys the engine, disconnects the socket, clears the room ID, and
   navigates to the game menu.

`AppContent` polls `GET /api/ping` while a user is authenticated or while the
disconnected screen is active. Three consecutive failed checks while in the app
clear the user/game state, disconnect Socket.IO, and navigate to
`/disconnected`; a successful check on that route navigates back to `/`.

## Game lifecycle and React boundary

When `joinedData` is available and no winner has been received, `GameCanvas`'s
effect creates a `Game` and calls `game.start(container, joinedData, socket)`.
The game initializes a Pixi `Application` sized to the game container, loads
textures/sounds, creates `GameScene`, adds its world to the stage, and registers
the ticker callback.

The effect subscribes to named socket handlers and starts the HUD snapshot
interval. Its cleanup removes those handlers, clears the interval, clears the
game ref, and calls `game.destroy()`. When `game_end` sets the winner, the
effect cleans up and `GameCanvas` renders `Endgame`.

The Pixi canvas is appended to a React-owned `div`; React does not render
sprites. React handles the overlay (health, inventory, castle pointer, proximity
actions, pause/death UI, and end-game screen). The `Game` facade bridges the two
systems through explicit methods such as `syncInventory`, `updateRemotePlayer`,
`spawnCatapult`, and `updateCastleHealth`.

## HTTP and real-time boundaries

HTTP calls use relative URLs and browser credentials for session-based
authentication. They are made in `AppContent` and in the page that owns each
form; there is no shared API client.

Room and game traffic uses the singleton in `src/socket.ts`, created with
Socket.IO's default `io()` options. `GameCanvas` translates game events into
both React HUD updates and calls to `Game`. See
[Multiplayer and Socket.IO](./MULTIPLAYER.md) for events and payloads.
