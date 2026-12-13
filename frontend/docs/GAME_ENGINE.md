# PixiJS Game Engine

## Structure and initialization

The React `GameCanvas` owns a `Game` instance through a ref. `Game` is the
imperative boundary around PixiJS: it creates the `Application`, loads game
textures and sounds, constructs `GameScene`, registers the frame callback, and
exposes methods used by React's socket handlers.

`Game.start(container, joinedData, socket)` initializes Pixi with
`resizeTo: container`, `autoDensity`, and the device-pixel ratio. It appends the
resulting canvas to the container, loads textures with `loadGameTextures`,
registers sound effects with `loadSounds`, constructs the scene, adds
`scene.world` to the stage, and starts the ticker. `Game.destroy()` removes the
ticker callback, destroys keyboard listeners and audio resources, clears
projectiles, and destroys the Pixi application.

## Frame update

For each Pixi ticker callback, `Game`:

1. advances local and remote weapon animation and remote hit-flash timers;
2. calls `GameScene.update()` with current input, screen size, and elapsed
   seconds.

`GameScene.update()` applies local input movement, emits movement state when the
local player moves or stops, updates footsteps, follows the player with the
camera, positions the tiled background, updates visible map tiles, advances
catapult animation/interpolation, and updates projectile sprites.

## World, map, and projection

The backend-provided `JoinedPayload.map` supplies map width/height, resource
spawns, castle zones, and obstacles. `GameScene` builds tree and rock obstacle
sprites, players, castles, and a `GameMap`. The map starts as grass and overlays
the server-provided wood/iron resource spawns.

The camera smoothly follows the local player, clamps its offset to map bounds,
and moves the world container. World objects use grid-coordinate sums for depth
ordering. The map is client-rendered from the `JoinedPayload`; updates such as
resource collection/spawn arrive through Socket.IO and change the visible map
state.

## Entities and animation

- **`Player`** stores the local grid position, movement direction, inventory,
  equipped weapon, and spectator state. It chooses directional two-frame walking
  textures and updates its isometric sprite position.
- **`RemotePlayer`** renders other players at positions received from
  `player_move`; it selects a facing/walking animation from the received
  position delta and toggles to a standing texture when movement stops.
- **`Castle`** displays one of four level textures, a health bar, and a level or
  destroyed label. Its level and health display are updated from server events.
- **`Catapult`** displays directional idle/moving/firing textures and a health
  bar. It interpolates between received positions for 250 ms, shows firing for
  450 ms, and fades a broken visual over 700 ms.
- **Weapons** share a base class and use four configured textures to animate
  attacks. Sword, axe, dagger, and spear are selected by weapon type.
- **Boulders/projectiles** are Pixi sprites moved between the start and target
  coordinates over the event-provided duration, with a visual arc.

## Input and movement synchronization

`Input` attaches `keydown`, `keyup`, and `blur` listeners to `window`, and
removes them when `Game.destroy()` calls `Input.destroy()`.

| Input   | Effect                                                                                                |
| ------- | ----------------------------------------------------------------------------------------------------- |
| W/A/S/D | Move the local player                                                                                 |
| Space   | Request `player_attack`; play the local weapon animation only when its acknowledgement has `ok: true` |
| R       | Emit `castleattack`                                                                                   |

`Player.update()` advances local movement immediately on the client (local
movement prediction). `GameScene` emits `player_move` while movement is changing
and emits a stop update when input ends. A received `player_move` matching the
local socket ID calls `correctLocalPlayer`; other players are updated from their
received positions.

## React HUD and interaction

`GameCanvas` reads an engine snapshot every 32 ms for resource inventory, castle
direction, and distance-based UI proximity. It separately updates HUD state from
socket events for player HP, opponents, armor, castle state, spectating, attack
readiness, and game completion.

The React overlay includes the HP bar and status icons, castle direction
pointer, resource inventory, fullscreen control, pause menu, death/spectating
message, and end-game screen. The forge is shown when the player is within seven
grid units of their own castle and the castle is alive. The engine provides
proximity checks; healing-range UI uses a ten-unit radius.

Forge actions emit Socket.IO requests. The UI displays affordability and
castle-level gates, while responses/events supply updated inventory, weapon,
armor, catapult, or castle presentation. Castle upgrade, armor, and catapult
purchase code has acknowledgement handling; attack/castle mechanics are
otherwise driven by server events.

The pause control stops the Pixi ticker and pauses audio. Resuming restarts
both. `Escape` opens the pause menu; the menu also handles Escape to resume.
Fullscreen is managed with the browser Fullscreen API.

## Audio and assets

`loadSounds` registers audio URLs discovered below the assets sound directory.
`AudioManager` plays background music and sound effects; positional effects
attenuate by grid distance from the local player. Pausing pauses active audio,
and game destruction stops/disposes its audio state.

`src/assets` is a Git submodule. `assetUrls.ts` discovers imported files with
Vite's `import.meta.glob`; missing image URLs are warned about and texture
loading falls back to `Texture.WHITE`. Initialize the assets submodule when
working with the actual game art and sound files.
