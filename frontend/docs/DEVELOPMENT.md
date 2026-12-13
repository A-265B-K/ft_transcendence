# Frontend Development

## Local commands

Run from `frontend/`:

| Command                | Description                         |
| ---------------------- | ----------------------------------- |
| `npm ci`               | Install dependencies.               |
| `npm run dev`          | Starts the Vite development server. |
| `npm run typecheck`    | Checks TypeScript types.            |
| `npm run build`        | Builds the frontend for production. |
| `npm run format:check` | Checks code formatting.             |

Game art and sound files are provided through the `frontend/src/assets`
submodule. Initialize it with `git submodule update --init frontend/src/assets`.

## TypeScript and lint conventions

`tsconfig.app.json` uses bundler resolution, React JSX, `noEmit`,
`noUnusedLocals`, `noUnusedParameters`, and `noFallthroughCasesInSwitch`.
`tsconfig.node.json` covers `vite.config.ts`. `npm run build` uses the
TypeScript project references before Vite.

ESLint is configured in `eslint.config.js`; Prettier is invoked by package
scripts, with no separate Prettier config file tracked under `frontend/`.

## Troubleshooting

- If `/api` requests fail, run the backend and confirm the Vite proxy target
  `backend:3000` is reachable from the running frontend.
- If the app enters `/disconnected`, inspect the backend health endpoint
  `/api/ping`; three consecutive failures trigger the transition.
- If a game canvas is empty, inspect texture loading and confirm the route has a
  complete `JoinedPayload`.
- If socket handlers duplicate, check that the owning page's effect cleanup runs
  and that all code uses the singleton from `src/socket.ts`.
- The runtime registers English, Dutch, French, Russian, and Ukrainian in
  `src/i18n/index.ts`; `LanguageSwitcher` exposes those same four choices.
- If an image or sound is missing, check that `frontend/src/assets` is
  initialized and that the file path matches the asset loader's glob.
