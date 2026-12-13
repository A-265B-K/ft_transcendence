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

The frontend uses same-origin, relative `fetch` URLs. Requests with
`credentials: 'include'` use the browser session cookie. The endpoints
referenced by the frontend are:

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

The i18next registry and language selector currently enable English, Dutch,
French, Russian, and Ukrainian. The selected language is stored as
`localStorage` `language`, with English as the fallback.
`src/i18n/locales/fr.ts` exists but is not registered in `src/i18n/index.ts` or
offered by `LanguageSwitcher`; it also exports an `en`-named object, so the
intended French locale wiring is unclear.
