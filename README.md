*This project has been created as part of the 42 curriculum by alkuijte, eklymova, dbank & vsoulas*

# Description
The final 42 Core project allows for a lot of freedom. We decided to create a live multiplayer game. Survival Game is a medieval PvP game with nostalgic 2.5D graphics. It has fast paced matches with 2 to 4 players where the goal is to gather resources, defend your castle and release a siege engine on your opponent.

The goal of this project was to develop a full-stack web application with a team to teach us about front-end development, teamwork and a work environment close to the real world.

### Key features
- Real-time multiplayer matches for 2 to 4 players in the browser
- An isometric 2.5D world rendered with PixiJS, with obstacles, resources and a castle per player
- Gathering wood and iron, crafting weapons at the forge and upgrading your castle
- Castles that heal, give armor and eventually launch boulders at your opponents
- Catapults that can be bought and sent towards an enemy castle
- A spectator mode for eliminated players
- Accounts with email verification, password reset and optional two-factor authentication
- Available in English, French, Dutch, Russian and Ukrainian
- A hardened infrastructure with a WAF, HashiCorp Vault, monitoring and backups

## Instructions
To run Survival Game you must run Linux or macOS. There are a few dependencies that are required:
- GNU Make
- Docker
- Docker Compose
- OpenSSL

You can download these using your systems package manager, or if you are using Nix as a package manager run ````nix-shell```` in the directory.

Once all prerequisites have been installed a ````.secret```` file should be created. An example is provided in ````.secret.example````. This shows which fields are required:

| Variable | Description |
| --- | --- |
| `POSTGRES_USER` | Name of the PostgreSQL admin user |
| `POSTGRES_DB` | Name of the database |
| `GRAFANA_ADMIN_USER` | Username for the Grafana dashboard |
| `GRAFANA_ADMIN_PASSWORD` | Password for the Grafana dashboard |
| `EMAIL_USER` | Gmail address used to send verification and password reset emails |
| `EMAIL_PASSWORD` | App password for that Gmail address |
| `alert_email` | Address that receives Grafana alerts (defaults to `EMAIL_USER`) |
| `TELEGRAF_POSTGRES_PASSWORD` | Password for the read-only database user used by Telegraf |

The ````.secret```` file should only be readable by you (````chmod 600 .secret````).

A ````.env```` file is also needed. Copy ````.env.example```` to ````.env````. ````HOSTNAME```` is used in the links of the verification emails, so on the school network it should be set to the hostname of the machine.

Run: ````make init````

This sets up Vault, creates the database users and generates all the tokens the services need. It only has to be done once.

Once it has completed run: ````make````

It may take a while (especially on first startup). If everything has gone correctly you will see: Game reachable at https://localhost:8443/

The Grafana dashboards can be found at https://monitoring.localhost:8443/

Other useful commands:

| Command | Description |
| --- | --- |
| `make dev` | Starts the development stack with live reloading of the frontend and backend |
| `make down` | Stops all containers |
| `make restart` | Restarts the stack |
| `make reinit` | Removes everything and runs the bootstrap again |
| `make fclean` | Removes all containers, images and volumes |

The game textures and sounds live in a separate private repository that is included as a git submodule (````frontend/src/assets````). The game will still launch without them, but it won't look or sound like much.

More details on the setup can be found in [scripts/README.md](scripts/README.md), [vault/README.md](vault/README.md), [nginx/waf/README.md](nginx/waf/README.md) and [backend/srcs/security/README.md](backend/srcs/security/README.md).

## Resources
Extensive use was made of the TypeScript documentation, StackOverflow, documentation for Docker, Docker Compose, and much more.

- [TypeScript documentation](https://www.typescriptlang.org/docs/)
- [React documentation](https://react.dev/)
- [PixiJS documentation](https://pixijs.com/8.x/guides)
- [Fastify documentation](https://fastify.dev/docs/latest/)
- [Socket.IO documentation](https://socket.io/docs/v4/)
- [PostgreSQL documentation](https://www.postgresql.org/docs/)
- [Docker documentation](https://docs.docker.com/)
- [HashiCorp Vault documentation](https://developer.hashicorp.com/vault/docs)
- [HashiCorp Vault explained](https://youtu.be/klyAhaklGNU?si=vyRZcIhL9UwvGhwg)
- [OWASP ModSecurity Core Rule Set](https://coreruleset.org/docs/)
- [Prometheus documentation](https://prometheus.io/docs/)
- [Grafana documentation](https://grafana.com/docs/grafana/latest/)
- [i18next documentation](https://www.i18next.com/)


## AI usage

vsoulas: I used AI to generate a security roadmap, which I used to guide my implementation and set milestones, including the migration of application secrets to HashiCorp Vault. I also used AI for code review and help with Bash syntax and sed regular expressions.

alkuijte: used AI for writing unit tests, explaining TypeScript specific syntax and occassional debugging. Furthermore it assisted in the migration of the original JavaScript backend to TypeScript.

dbank: I used AI to explain unfamiliar concepts during development, explaining typescript syntax and debugging.

## Team Information

| Member | Role(s) | Responsibilities |
| --- | --- | --- |
| alkuijte | PM | Ensured the team got together at reasonable intervals, discussed how things were progressing & ensured that team members stayed involved with all the code by requiring code to be reviewed before being merged into main. |
| eklymova | PO | Initiated the project team, brought the team members together, coordinated project planning, helped define project goals and scope, and facilitated task distribution and team communication. |
| dbank | PL | Led the setup of Docker, CI and monitoring. Reviewed and merged pull requests and worked on combat, crafting and castle upgrades across the frontend and backend. |
| vsoulas | [Developer] | Focused on application security, including HashiCorp Vault integration, secure bootstrap scripts, and WAF configuration |

## Project Management
During most of the project we had biweekly meetings. Partly online and partly in person. For communication in between meetings we either used a shared Slack channel, private Slack messages or GitHub issues. When an issue was raised on GitHub someone would be assigned to it. Once done a Pull Request was made. A minimum of one review done on the code. If no changes were requested it would get merged into the main branch. Task distribution mostly went according to desire. All of us had particular interests and none overlapped too much. Later on as parts of the project were finished or if features required tight integration these lines blurred a bit (eg, a feature requiring both code in the frontend & backend) but ultimately we didn't stray too far from what we originally set out to do.

Every push runs a GitHub Actions pipeline. It checks types, linting and formatting for both the frontend and the backend, then bootstraps and starts the whole stack to make sure everything still comes up.

Tools used:
- **GitHub Issues & Pull Requests** for tasks and code review
- **GitHub Actions** for CI
- **Slack** for communication

## Technical Stack

### Frontend
- **React** with **TypeScript** for the menus, account pages and lobby
- **PixiJS** for rendering the game itself
- **React Router** for navigation between pages
- **i18next / react-i18next** for translations
- **Tailwind CSS** for styling
- **Socket.IO client** for real-time communication with the server
- **Vite** as the build tool. In production the frontend is compiled to static files and served by Nginx.

### Backend
- **Node.js** with **TypeScript**
- **Fastify** for the HTTP API, with `@fastify/cookie`, `@fastify/static` and `@fastify/rate-limit`
- **Socket.IO** for all game and lobby events. The server is authoritative: clients only send what they want to do, the server decides what actually happens.
- **bcrypt** for hashing passwords
- **otplib** and **qrcode** for two-factor authentication
- **nodemailer** for verification and password reset emails
- **pg** for talking to PostgreSQL

### Database
PostgreSQL stores user accounts, sessions, and completed games. We chose it because it is open source and supports the data integrity and access controls the application needs. Its constraints enforce unique accounts and link sessions to users, while transactions keep multi-step operations such as 2FA sign-in consistent. Separate database roles limit what the backend, backup service, and monitoring can access.

### Infrastructure
- **Docker & Docker Compose** to run every service in its own container
- **Nginx** as reverse proxy with **ModSecurity** and the **OWASP Core Rule Set** as WAF
- **HashiCorp Vault** for storing credentials. Every service gets a token that can only read the secrets it needs.
- **Prometheus**, **Telegraf**, **node-exporter** and **nginx-prometheus-exporter** for collecting metrics
- **Grafana** for dashboards and email alerts
- A backup container that backs up the database, Prometheus and Grafana volumes

### Justification

- **React & Fastify:** React was chosen over frameworks such as Angular and Vue because its component-based architecture makes it easy to build reusable UI elements and manage complex application state. Its flexibility also allowed us to integrate PixiJS into the game interface. Fastify was chosen over alternatives such as Express because it offers better performance through a lightweight architecture, built-in schema-based validation, and a plugin system that makes backend services easier to organize.

- **PixiJS:** PixiJS was chosen over alternatives such as Phaser and HTML5 Canvas because it provides low-level control over 2D rendering while using WebGL for hardware-accelerated graphics. This gave us the flexibility to build our own game mechanics, rendering system, camera, and multiplayer visuals without relying on a full game engine. Compared with using Canvas directly, PixiJS also provides a more convenient API for managing large numbers of visual objects.

- **Socket.IO:** Socket.IO was chosen over plain WebSockets because it provides features such as automatic reconnection, event-based communication, room management, and broadcasting. These features simplify real-time multiplayer communication and reduce the amount of infrastructure we need to implement ourselves.

- **PostgreSQL:** PostgreSQL was chosen over NoSQL databases such as MongoDB because our application contains structured relational data, including users, sessions, and game-related records. Its relational model, transactions, and data integrity constraints make it suitable for managing this information consistently.

- **TypeScript:** TypeScript was chosen over plain JavaScript because static typing helps catch errors during development, improves code navigation and autocomplete, and makes collaboration easier across a team working on a shared codebase.

- **Docker & Docker Compose:** Docker was chosen over running services directly on individual machines because containers provide consistent environments across development and deployment. Docker Compose simplifies managing multiple services, including the frontend, backend, and database.

- **Nginx:** Nginx was chosen over exposing each service separately because it provides a single entry point, reverse proxying, and centralized routing. It also integrates with our security configuration and helps manage incoming traffic.

## Database Schema

```
┌──────────────────────────────────────────────────┐
│ users                                            │
├──────────────────────────────────────────────────┤
│ id                               UUID  PK        │
│ username                         TEXT  UNIQUE    │
│ email                            TEXT  UNIQUE    │
│ email_verified                   BOOLEAN         │
│ verification_token_hash          TEXT            │
│ verification_expires_at          TIMESTAMPTZ     │
│ password_hash                    TEXT            │
│ failed_login_attempts            INTEGER         │
│ login_locked_until               TIMESTAMPTZ     │
│ password_verification_token_hash TEXT            │
│ password_verification_token_hash_expires_at      │
│                                  TIMESTAMPTZ     │
│ enabled_2fa                      BOOLEAN         │
│ totp_secret                      TEXT            │
│ created_at                       TIMESTAMPTZ     │
│ updated_at                       TIMESTAMPTZ     │
└──────────────────────────────────────────────────┘
                         │ 1
                         │
                         │ n
┌──────────────────────────────────────────────────┐
│ session_                                         │
├──────────────────────────────────────────────────┤
│ session_id_hash                  TEXT            │
│ user_id                          UUID  FK        │
│ expires_at                       TIMESTAMPTZ     │
│ temporary_auth_hash              TEXT            │
│ temporary_auth_expires_at        TIMESTAMPTZ     │
│ temporary_auth_failed_attempts   INTEGER         │
└──────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────┐
│ completedgames                                   │
├──────────────────────────────────────────────────┤
│ gameid                           UUID  PK        │
│ winner                           TEXT            │
└──────────────────────────────────────────────────┘
```

- **users** holds the account data. Passwords and all tokens are stored as hashes, never in plain text. `failed_login_attempts` and `login_locked_until` are used to temporarily lock an account after too many failed logins.
- **session_** holds the active sessions of a user. Only a SHA-256 hash of the session cookie is stored. The `temporary_auth_*` fields are used during the two-factor login step. Sessions are deleted when their user is deleted (`ON DELETE CASCADE`).
- **completedgames** keeps track of finished matches and their winner. It is used for the statistics and alerts in Grafana.

The schema can be found in [postgres/init/01_schema.sql](postgres/init/01_schema.sql). Rooms and matches in progress are only kept in memory on the server.

## Features List

| Feature | Description | Worked on by |
| --- | --- | --- |
| Registration & login | Accounts with hashed passwords and session cookies | vsoulas, eklymova |
| Email verification | A link is sent by email that has to be opened before the account can be used | vsoulas |
| Password reset | Reset your password through a link sent by email | vsoulas, eklymova |
| Two-factor authentication | Enable 2FA by scanning a QR code with an authenticator app, and manage it from the settings page | vsoulas, eklymova |
| Rate limiting & account lockout | Limits on requests and a temporary lock after too many failed logins | vsoulas |
| Lobby | Create a room, see the list of open rooms and join one. The host starts the game once there are at least two players | eklymova, dbank, alkuijte |
| Reconnecting | Players who briefly lose connection are put back in their room instead of being kicked | alkuijte, dbank |
| Map generation | The server generates a map with castles, spawn points, obstacles and resources. The size depends on the amount of players | alkuijte, eklymova, flima |
| Game rendering | Isometric 2.5D world with sprites, animations, username and HP bars above players | eklymova, dbank, alkuijte |
| Server-authoritative movement | The server validates every move, handles collisions and corrects clients that try to cheat (rubber banding) | flima, alkuijte, dbank |
| Resources | Wood and iron can be gathered on the map and respawn after a while | flima, alkuijte, dbank |
| Combat & weapons | Sword, dagger, spear and axe, each with their own animation and cooldown. Hits are detected on the server | dbank |
| Forge | Craft weapons with your resources. Which weapons are available depends on your castle level | dbank, eklymova |
| Castle upgrades | Upgrading your castle unlocks healing near your castle (level 2), armor (level 3) and launching boulders (level 4). A castle loses a level when destroyed | dbank, alkuijte |
| Catapults | Buy a catapult, select a target and it moves towards the enemy castle and attacks it | dbank, alkuijte |
| Respawning | Players respawn after dying as long as their castle still stands. Respawning costs the castle a level | alkuijte, eklymova |
| Win condition | The last player standing wins, and everyone sees the end screen | alkuijte, dbank |
| Spectator mode | Eliminated players keep watching the match as a ghost | eklymova, vsoulas |
| Pause menu | Leave the game, see the controls and toggle fullscreen | eklymova |
| Sound | Background music and positional sound effects for footsteps, gathering, hits and the trebuchet | alkuijte |
| Translations | English, French, Dutch, Russian and Ukrainian. The selected language is remembered | eklymova, vsoulas |
| Privacy policy & terms of service | Legal pages accessible from the site | dbank, eklymova |
| Secrets management | Vault stores all credentials and is set up by the bootstrap script | vsoulas |
| WAF | Nginx with ModSecurity filters all incoming requests | vsoulas, dbank |
| Monitoring & alerts | Grafana dashboards for active rooms, completed games, registered users and system health, with email alerts | dbank |
| Backups | A container that backs up the database and monitoring data | dbank, vsoulas |
| CI | Type checks, linting, formatting and a full startup of the stack on every push | dbank, alkuijte |

## Modules

| Module                                 | Level | Points |
| -------------------------------------- | ----- | -----: |
| Frontend and backend frameworks        | Major |      2 |
| Real-time features                     | Major |      2 |
| Complete web-based game                | Major |      2 |
| Remote players                         | Major |      2 |
| Multiplayer for more than two players  | Major |      2 |
| Hardened WAF and HashiCorp Vault       | Major |      2 |
| Monitoring with Prometheus and Grafana | Major |      2 |
| Two-factor authentication              | Minor |      1 |
| Spectator mode                         | Minor |      1 |
| Multiple languages                     | Minor |      1 |

**Total claimed: 17 points** (7 Major × 2 + 3 Minor × 1).

### Module justifications

- **Frontend and backend frameworks.** React manages account screens and lobbies. Fastify handles HTTP routes for accounts, sessions, and game status.
  *Worked on by: everyone.*

- **Real-time features.** Socket.IO sends events to the clients in a room so players see lobby changes and gameplay updates without refreshing.
  *Worked on by: eklymova, dbank, alkuijte.*

- **Complete web-based game.** Players gather resources, craft equipment, defend castles, and attack opponents in a live browser match. The server determines the winner and records the result.
  *Worked on by: dbank, alkuijte, eklymova.*

- **Remote players.** Players on separate computers can play in the same room. The team can demonstrate remote play and reconnection during a match.
  *Worked on by: alkuijte, dbank.*

- **Multiplayer for more than two players.** A room supports up to four players. Each has a spawn position and castle, and the server applies the same movement and combat rules to all participants.
  *Worked on by: eklymova, alkuijte, dbank.*

- **Hardened WAF and HashiCorp Vault.** NGINX uses ModSecurity and the OWASP Core Rule Set to filter incoming requests. Vault stores credentials and grants services scoped access to the secrets they need.
  *Worked on by: vsoulas.*

- **Monitoring with Prometheus and Grafana.** Prometheus collects metrics from Telegraf and exporters. Grafana dashboards and alerts help the team track active rooms, completed games, and service health.
  *Worked on by: dbank.*

- **Two-factor authentication.** Players can enroll an authenticator app by scanning a QR code. Subsequent logins require a time-based code in addition to the password.
  *Worked on by: vsoulas (backend), eklymova (frontend).*

- **Spectator mode.** Eliminated players can continue watching the ongoing match and see live updates while the remaining players compete.
  *Worked on by: eklymova.*

- **Multiple languages.** Players can switch between English, French, Dutch, Russian, and Ukrainian. i18next supplies the translations, and the browser remembers the selected language across visits.
  *Worked on by: eklymova, vsoulas.*

We picked these modules because we wanted to make a real-time multiplayer game, and because one of us wants to go into cybersecurity. From there it all kind of fell into place.

## Individual Contributions

### alkuijte
- Converted the early backend from JavaScript to TypeScript, including the map generator
- Map generation fixes: castle placement, boundaries, spawn points close to the centre and resource offsets
- Rubber banding and collision for server-authoritative movement
- Win condition logic, respawning and castle destruction
- Catapult movement and damage
- Reconnecting to a room after a disconnect, and removing the old join-by-code system
- The sound engine: music, positional sound, footsteps, gathering, hit and trebuchet sounds
- Moving the assets to a submodule and making sure the game still runs when they are missing
- Unit tests, CI updates and a `shell.nix` for local development
- Challenges: ensuring that catapult pathfinding adequately responds when another obstacle is in the way. This was achieved by using A* pathfinding that recomputed when a catapult got stuck.

### eklymova
- Set up the React frontend and the connection to the backend
- Rendering multiple players, castles, the inventory and HP bars
- The lobby: creating rooms, the room list and joining rooms
- Migrating the navigation to React Router
- Pause menu with controls and fullscreen, fixing resizing
- Spectator mode
- Translations to Dutch, Russian and Ukrainian, and remembering the selected language
- Frontend pages for settings and two-factor authentication
- Scaling the map size to the amount of players
- Frontend documentation
- Challenges: Rendering multiple players, castles, health bars and inventory required keeping the visual state consistent with updates received from the server. Another challenge was implementing spectator mode, where eliminated players had to continue receiving and displaying updates from an ongoing match. I also had to handle different screen sizes and fullscreen resizing without breaking the game layout.

### dbank
- The Docker setup, the Makefile and the CI pipeline
- Nginx as reverse proxy, the legal pages and serving the frontend as static files
- Monitoring: Prometheus, Telegraf, exporters, Grafana dashboards and email alerts
- The backup container
- Weapons, their animations, attacks and hit detection
- The forge and crafting
- Castle upgrades, healing, armor and launching boulders
- Buying and targeting catapults
- Game start by the host, host handover, room cleanup and end of game detection
- Storing completed games in the database
- Splitting the backend into smaller files
- One challenge was showing active rooms and completed games on the same Grafana dashboard. The backend keeps rooms in memory, while PostgreSQL stores match results. I replaced our custom exporter with Telegraf and configured it to read the room count from `/stats` and the completed game count from the `monitoring.game_counts` view.

### vsoulas
- The users table and database access in the backend
- Registration, login and session cookies, with hashed sessions and tokens
- Email verification and password reset
- Two-factor authentication
- Rate limiting and temporary account lockout
- HashiCorp Vault and the bootstrap scripts
- The WAF with ModSecurity
- Separate Docker networks for better isolation
- French translation and the ghost sprite for spectators
- Documentation for security, scripts, WAF and Vault
- Challenges: Coordinating startup across Vault, PostgreSQL, and the services that depend on them. On the first run, make init uses docker-compose-bootstrap.yaml to pass a generated admin password to PostgreSQL, then stores that password in Vault. On later bootstrap runs, the scripts unseal Vault if needed and retrieve the existing credentials before continuing.

## Credits
- flima was part of the team earlier in the project, but is no longer on it. His work covered map generation, server-authoritative movement, collisions, resources and the inventory.
- Music was composed by Waterflame

## Known limitations

### Security

- Password resets leave existing sessions active until they expire or are revoked by logout.
- TOTP secrets are stored in plaintext in PostgreSQL. Access to the database or its backups can expose them.
- The local Vault setup stores the root token and all five unseal keys together in `.vault_secrets`. Service tokens are renewed or replaced manually.