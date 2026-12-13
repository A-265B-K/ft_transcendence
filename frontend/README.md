# Frontend

The frontend is a React single-page application with route-level UI and an
imperative PixiJS game renderer. React owns navigation, forms, menus, and the
game HUD. The game subsystem owns its Pixi application, world objects, input,
and per-frame rendering. HTTP `fetch` calls handle authentication and health
checks; a shared Socket.IO client handles room and game events.

## Technology

| Technology                | Use                                            |
| ------------------------- | ---------------------------------------------- |
| React 19 and TypeScript 6 | UI components, local state, and typed payloads |
| React Router DOM 7        | Browser routes and navigation                  |
| PixiJS 8                  | Game canvas, sprites, containers, and ticker   |
| Socket.IO Client 4        | Room and real-time game communication          |
| i18next and react-i18next | UI translations                                |
| Vite 8 and Tailwind CSS 4 | Development/build tooling and utility styling  |

Components use React's built-in hooks and keep UI state locally; `AppContent`
owns the cross-route session and room state.

## Source layout

```text
src/
├── App.tsx                 # Router, session, health check, and room restoration
├── main.tsx                # React entry point, CSS, and i18n initialization
├── socket.ts               # Shared Socket.IO connection
├── components/             # Forge, inventory, and language switcher UI
├── pages/                  # Authentication, settings, lobby, and game screens
├── game/
│   ├── Game.ts             # Pixi lifecycle and facade for GameScene
│   ├── scenes/GameScene.ts # World construction, updates, and game actions
│   ├── entities/           # Players, castles, catapults, inventory, weapons
│   ├── systems/            # Input, camera, and audio
│   ├── world/              # Map, tile types/resources, and isometric projection
│   └── assets/             # Texture and sound loading / URL lookup
├── i18n/                   # i18next setup and locale objects
└── types/game.ts           # Shared room, player, map, and game payload types
```

`src/assets` is a Git submodule used by the game asset URL and texture loaders.

## Routes and important components

`App` wraps `AppContent` in `BrowserRouter`. `AppContent` defines these screens:

| Route                                                                           | Screen                                |
| ------------------------------------------------------------------------------- | ------------------------------------- |
| `/`                                                                             | Main menu                             |
| `/signup`, `/login`                                                             | Registration and sign-in              |
| `/forgot-password`, `/reset-password`                                           | Password recovery                     |
| `/game-menu`                                                                    | Authenticated game menu               |
| `/game-menu/create-room`, `/game-menu/join-room`                                | Create or find a room                 |
| `/game-menu/room/:roomId`                                                       | Room lobby                            |
| `/game`                                                                         | Active or restored game               |
| `/settings`, `/settings/password-reset`, `/settings/2fa`, `/settings/2fa/setup` | Account settings                      |
| `/verify-2fa`                                                                   | Login-time second-factor verification |
| `/disconnected`                                                                 | Backend unavailable screen            |

Unauthenticated access to protected routes redirects to `/login`; unmatched
routes redirect to `/`.

Important UI responsibilities:

- `AppContent` checks `/api/auth/me`, monitors `/api/ping`, routes users, and
  stores the authenticated user and current `JoinedPayload`.
- `CreateRoom`, `JoinRoom`, and `Room` use the shared socket to create/join a
  room, list rooms, update lobby state, and start a game.
- `GameCanvas` owns the game screen lifecycle, socket event handlers, HUD state,
  fullscreen and pause controls, and the React overlay around the Pixi canvas.
- `Forgemenu` submits crafting, armor, catapult, and castle-upgrade requests.
  `Inventory` displays resource counts supplied by the game screen.
- Authentication and settings pages make their own HTTP requests; there is no
  shared HTTP service layer.

## State and lifecycle

`AppContent` uses built-in `useState`, `useRef`, and `useEffect` for session,
room, and route lifecycle state. Pages keep form/lobby state locally.
`GameCanvas` stores `Game` in a ref, uses React state for HUD values, and
periodically reads inventory, castle direction, and proximity snapshots from the
engine. There are no custom hooks or Context providers.

When `/game` has a `JoinedPayload`, `GameCanvas` creates `Game`, starts Pixi,
and subscribes to game events. On cleanup it removes its named socket handlers,
clears the HUD polling interval, and destroys the game. The engine is
independent of React rendering; UI changes do not render game sprites.

See the focused guides:

- [Architecture and state ownership](./docs/ARCHITECTURE.md)
- [PixiJS game engine](./docs/GAME_ENGINE.md)
- [Socket.IO and HTTP communication](./docs/MULTIPLAYER.md)
- [Development and troubleshooting](./docs/DEVELOPMENT.md)

## HTTP API

## 6. Game Architecture

The game uses a logical map (`MAP_SIZE`), 64x32 isometric tiles, and client-side
projection:

```ts
export function isoX(x: number, y: number) {
    return (x - y) * (tileWidth / 2);
}
```

`GameMap` starts with grass, applies server-provided wood/iron spawn points, and
maintains a pool of 3,500 sprites. Each frame it computes the visible grid from
camera bounds and only positions visible tiles. `GameScene` creates the map,
local player, remote players, and one castle per server castle zone.

- **Initialization:** `GameCanvas` creates `Game`; `Game.start()` initializes
  Pixi with `resizeTo: window`, high-DPI density, and device-pixel resolution.
- **Player:** `Player` stores grid coordinates, inventory, direction, armor, and
  weapon. WASD movement is locally predicted and clamped to the map.
  `RemotePlayer` renders server positions and chooses walking direction from
  position deltas.
- **Input:** `Input` listens on `window`; W/A/S/D move, F requests player
  attack, and R emits a castle attack. Blur clears stuck keys. E is queued by
  the input class but is not consumed by `GameScene` in the current frontend.
- **Camera:** `Camera` smoothly follows the local player, clamps to map bounds,
  and moves the Pixi world container.
- **Rendering and animation:** `AnimatedSprite` handles two-frame directional
  player animations. Depth is approximated with `zIndex = gridX + gridY`.
  Weapons have four directional textures and per-weapon attack animation.
- **Castles:** `Castle` displays levels 1–4, health bars, and a destroyed
  texture. The backend-provided level and health are authoritative; the frontend
  changes only the visual representation.
- **Resources/inventory:** `GameMap` displays grass, wood, and iron. Resource
  collection removes a tile and synchronizes wood/iron from the server. React
  `Inventory` displays engine snapshots.
- **Forge and upgrades:** `Forgemenu` emits `craftweapon`, `equiparmor`,
  `new_catapult`, and `upgrade_castle` through the socket. Recipes and
  availability are enforced in the UI, while the backend returns the
  authoritative inventory/result.
- **Catapults:** `Catapult` interpolates movement for 250 ms, shows health, uses
  directional idle/moving/firing textures, fades broken catapults, and is
  removed after its broken animation.
- **Projectiles:** castle and catapult attack events create boulders that move
  linearly between grid points with a parabolic visual arc. The frontend does
  not calculate hit results.
- **HUD:** `GameCanvas` overlays HP, healing/armor indicators, castle pointer,
  inventory, forge, opponents, pause menu, and winner state over the Pixi
  canvas.

Mechanics not represented in these files should not be inferred as frontend
features. In particular, collision, damage calculation, resource authority, and
win determination are backend responsibilities.

## 7. Multiplayer and Socket Communication

[`src/socket.ts`](./src/socket.ts) lazily creates one `io()` connection and
returns it to all pages. `disconnectSocket()` removes listeners, disconnects,
and clears the singleton. No custom reconnection policy is configured; Socket.IO
client defaults apply. `GameCanvas` answers `poll` acknowledgements.

### Client-to-server events

| Event            | Sent by                           | Payload/result                               |
| ---------------- | --------------------------------- | -------------------------------------------- |
| `get_rooms`      | `JoinRoom`                        | No payload                                   |
| `create_room`    | `CreateRoom`                      | `{ name }`                                   |
| `join_room`      | `App` restore, `Room`, `JoinRoom` | `{ roomId }`                                 |
| `join_room_code` | `JoinRoom`                        | `{ code }`                                   |
| `game_start`     | `Room`                            | No payload                                   |
| `leave_room`     | room/game/endgame flows           | No payload                                   |
| `player_move`    | `GameScene`                       | `{ x, y, moving }`                           |
| `player_attack`  | `GameScene`                       | `{ direction }`, ack `{ ok }`                |
| `castleattack`   | `GameScene`                       | No payload                                   |
| `upgrade_castle` | `GameCanvas`                      | `{}`, ack `UpgradeCastleResult`              |
| `craftweapon`    | `Forgemenu`                       | `{ weapon }`, ack success/failed result      |
| `equiparmor`     | `Forgemenu`                       | `{}`, timeout-wrapped ack                    |
| `new_catapult`   | `Forgemenu`                       | `{ targetUserId }`, ack `{ ok, inventory? }` |

### Server-to-client events

| Event                           | Payload consumed by frontend                            |
| ------------------------------- | ------------------------------------------------------- |
| `connect`                       | Socket.IO connection; logged by `socket.ts`             |
| `joined`                        | `JoinedPayload`: room, local player, map, all players   |
| `join_error`                    | `{ message }`                                           |
| `rooms_list`                    | `LobbyRoom[]`                                           |
| `room_update`                   | Room/lobby data handled by `Room`                       |
| `gamestart`                     | Joined game data handled by `Room`                      |
| `player_joined` / `player_left` | `PlayerData`                                            |
| `player_move`                   | `{ socketId, x, y, moving }`                            |
| `player_hp`                     | `{ socketId, hp, reason }`                              |
| `player_died`                   | `{ player: PlayerData }`                                |
| `player_attacked`               | `{ socketId, direction }`                               |
| `player_weapon_equipped`        | `{ socketId, weapon }`                                  |
| `resource_collected`            | `{ x, y, playerId, inventory: { wood, iron } }`         |
| `resource_spawned`              | `{ x, y, type: 'wood' \| 'iron' }`                      |
| `castle_update`                 | `{ socketId, level }`                                   |
| `castle_attack_started`         | `{ socketId, start, target, durationMs }`               |
| `castle_damaged`                | `{ playerSlot, health, level }`                         |
| `catapult_spawn`                | `{ catapultId, position }`                              |
| `catapult_move`                 | `{ catapultId, position }`                              |
| `catapult_fire`                 | `{ catapultId, direction }`                             |
| `catapult_damaged`              | `{ catapultId, health, maxHealth }`                     |
| `catapult_broken`               | `{ catapultId }`                                        |
| `catapult_attack`               | `{ start, target, durationMs }`                         |
| `armor`                         | `{ armor: boolean }`                                    |
| `game_end`                      | `{ winnerid }`                                          |
| `poll`                          | callback acknowledgement; frontend replies with `ack()` |

`GameCanvas` registers all game handlers on mount and removes the exact same
handlers on cleanup. Local movement is predicted immediately; a `player_move`
event whose `socketId` matches the local socket corrects the local position,
while other IDs update `RemotePlayer`.

## 8. State Management

Top-level React state in `AppContent` contains `loading`, `user`, `joinedData`,
and `restoringGame`. Page components keep form and screen state locally.
`GameCanvas` keeps HUD state locally and stores the imperative `Game` in a ref.

The Pixi side owns positions, animation, map tiles, castles, catapults, weapons,
and the engine inventory. React reads snapshots through
`getInventorySnapshot()`, `getCastlePointerSnapshot()`, and
`isPlayerNearCastle()`. Server events update both sides where necessary.
Server-authoritative values are never permanently trusted from local prediction:
movement corrections, inventory acknowledgements, castle updates, HP events, and
game-end events come from Socket.IO.

## 9. Internationalization

`src/i18n/index.ts` registers `en`, `nl`, `ru`, and `uk`, reads the selected
language from `localStorage.language`, and falls back to English. Components use
`useTranslation()` or the imported `t` helper:

```tsx
const { t } = useTranslation();
return <button>{t('openForge')}</button>;
```

Add a string to all four `src/i18n/locales/*.ts` translation objects, then use
the same key in a component. `LanguageSwitcher` calls `i18n.changeLanguage()`
and persists the selected language. Interpolation is used for keys such as
`requiresCastleLevel` with `{ level }`.

## 10. Styling and UI

Styling is Tailwind utility classes directly in TSX. Tailwind is enabled by
`@tailwindcss/vite` in `vite.config.ts`; `index.css` contains the global
stylesheet entry. Reusable UI patterns include dark translucent panels, rounded
cards, amber primary actions, red error/status states, responsive `min-h-screen`
layouts, and absolute overlays over the game canvas.

The game HUD uses pointer-events selectively: decorative overlays are
non-interactive while inventory, forge, and pause controls explicitly restore
pointer events. No separate CSS component library or responsive breakpoint
configuration is present.

## 11. API and Backend Integration

### HTTP

The frontend uses relative `fetch` URLs, so the browser talks to the same
origin. The Vite development proxy sends `/api`, `/verify-email`, and
`/setup-2fa` to `https://backend:3000`. Authenticated requests that need the
session cookie use `credentials: 'include'`; the frontend does not manage bearer
tokens.

HTTP endpoints referenced in `src` are:

```text
GET  /api/auth/me
GET  /api/ping
POST /api/auth/register
POST /api/auth/signin
POST /api/auth/logout
POST /api/auth/password-reset/request
POST /api/auth/password-reset
GET  /api/auth/2fa/status
POST /api/auth/2fa/setup
POST /api/auth/2fa/confirm
POST /api/auth/2fa/disable
POST /api/auth/2fa/verify
```

## Development

From `frontend/`, install dependencies and use the scripts in `package.json`:

```bash
npm ci
```

For Docker setup, proxy behavior, and troubleshooting, see
[Development](./docs/DEVELOPMENT.md).

## Internationalization

The frontend container runs Vite on `0.0.0.0` and the compose healthcheck
expects port 5173. See [DEVELOPMENT.md](./docs/DEVELOPMENT.md) for the exact
configuration and troubleshooting notes.

## 13. Environment Variables

No frontend environment variables are read. There are no `VITE_*`,
`import.meta.env`, or `process.env` references under `frontend/src`, and no
`.env` file is tracked in `frontend/`.

The development backend target is hard-coded as `https://backend:3000` in
`vite.config.ts`. This is a Docker/service-network setting, not a configurable
frontend environment variable.

## 14. Build and Production

`npm run build` runs `tsc -b` and then `vite build`. Vite bundles imported
TypeScript/React modules and image assets into `dist/`. `npm run preview` serves
the generated build locally. The checked-in frontend Dockerfile is a development
image: it installs dependencies and starts Vite, rather than building or serving
`dist/`.

Production deployment is integrated at the repository level through the
`nginx_prod` service in `docker-compose.yaml`; no production Nginx configuration
is located under `frontend/`. The frontend itself uses relative HTTP and
Socket.IO URLs, so the reverse proxy must expose the application and forward
API/WebSocket traffic to the corresponding services.

## 15. Testing and Code Quality

There is no configured test runner or test directory in `frontend`. Available
quality commands are:

- `npm run typecheck` — TypeScript without emitting files;
- `npm run build` — project-reference type build followed by Vite build;
- `npm run lint` — ESLint;
- `npm run format:check` — Prettier verification.

TypeScript enables strict unused-local/unused-parameter checks, bundler module
resolution, React JSX transform, and no emit. ESLint ignores `dist` and uses the
React Hooks and React Refresh plugins. Components use typed props files where a
page needs a callback contract; game payloads are centralized in
`types/game.ts`.

## 16. Troubleshooting

| Symptom                             | Likely cause and remedy                                                                                                                                                    |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API requests fail in development    | Start the backend and use the Vite dev server or `docker-compose-dev.yaml`; the proxy target is `backend:3000`.                                                            |
| Browser shows `/disconnected`       | `GET /api/ping` failed three consecutive times. Check backend health, proxy routing, and container networking.                                                             |
| Game does not restore after refresh | `gameRoomId` is only a room hint. The session must restore through `/api/auth/me`, then Socket.IO must successfully emit `join_room`.                                      |
| Socket events appear duplicated     | Ensure the page unmounted cleanly; `GameCanvas` and room pages remove listeners in their effect cleanup. Avoid creating ad-hoc sockets instead of using `connectSocket()`. |
| Canvas is blank                     | Check texture loading and that `GameCanvas` has a `JoinedPayload`; `Game.start()` appends the Pixi canvas only after `Application.init()`.                                 |
| Controls remain stuck               | Refocus the page; `Input` clears keys on `window.blur`. WASD moves, F attacks, and R launches the castle attack.                                                           |
| Changes are not reflected in Docker | The dev compose mounts `./frontend` at `/workspace/app`; rebuild if dependencies or the image command changed.                                                             |
| TypeScript fails on unused code     | `tsconfig.app.json` enables `noUnusedLocals` and `noUnusedParameters`; remove unused imports/parameters or wire them into the implementation.                              |
| A translation is missing            | Add the key to `en.ts`, `nl.ts`, `ru.ts`, and `uk.ts`; English is only the runtime fallback.                                                                               |

## Verification Notes

The documentation was checked against the tracked frontend source, package
scripts, Vite configuration, Dockerfile, and repository Docker Compose files. No
frontend tests, frontend environment variables, implemented email verification
screen, React context provider, or HTTP client abstraction were found.
