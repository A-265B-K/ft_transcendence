# NGINX WAF

`make prod` starts the `nginx_prod` gateway at
`https://localhost:8443` after [bootstrap](../../scripts/README.md).
The [Dockerfile](waf_prod.Dockerfile) pins the OWASP ModSecurity CRS image by
digest and copies in the built frontend. The image generates a self-signed
certificate for the local stack. The [NGINX template](default.conf.template)
allows TLS 1.2 and 1.3.

## Routing

| Request | Destination |
| --- | --- |
| `/api/`, `/verify-email`, `/setup-2fa`, `/verify-2fa` | Fastify backend |
| `/socket.io/` | Backend with WebSocket upgrades and HTTP long polling |
| `/privacy`, `/terms`, and SPA routes | React frontend |
| `/legal.css` | Static stylesheet |
| `https://monitoring.localhost:8443` | Grafana |
| `nginx_prod:3001/stub_status` | Internal NGINX exporter endpoint |

## Rules and audit logs

[Production Compose](../../docker-compose.yaml) sets ModSecurity to blocking
mode, CRS blocking paranoia level 1, an inbound anomaly threshold of 5, and
`RelevantOnly` audit logging. The development stack uses its own NGINX proxy.

The [override](modsecurity-override.conf.template) loads the
[Socket.IO exclusion](socketio-exclusions.conf) before CRS. It skips only
content-type rule `920420` for `POST` requests under `/socket.io/` with
`text/plain` and optional parameters. Socket.IO needs this content type for
legitimate polling requests. The rest of CRS still applies to those requests.

## Smoke checks

From the repository root with the production-like stack running:

```bash
docker compose -f docker-compose.yaml exec nginx_prod nginx -t
curl -ksS https://localhost:8443/api/ping
docker compose -f docker-compose.yaml logs --tail=100 nginx_prod
```

The ping should return `{"ok":true}`. Open the game in a browser and create and
join a room to check Socket.IO. Open Grafana's login page and look for
`nginx_up=1` in Prometheus to check monitoring. For blocked requests, look for
the matched rule IDs and interruption details in the ModSecurity audit entries.

## Configuration files

- [waf_prod.Dockerfile](waf_prod.Dockerfile) builds the frontend and installs
  the NGINX and ModSecurity templates in the pinned CRS image.
- [default.conf.template](default.conf.template) defines TLS, proxy headers,
  routing, and the internal status endpoint. The game server allows request
  bodies up to 10 MB.
- [modsecurity-override.conf.template](modsecurity-override.conf.template)
  includes the project-specific rule before CRS.
- [socketio-exclusions.conf](socketio-exclusions.conf) contains the polling
  exception. Leave rule `920420` active for other content types and routes.

## Verification checklist

Run these checks after changes to the image, routes, or rules. Earlier manual
checks recorded successful frontend, API, legal page, and multiplayer flows,
representative WAF blocks, and exporter metrics. Grafana dashboard use and the
full 2FA browser flow still needed end-to-end verification in that test run.

| Area | Check and expected result |
| --- | --- |
| Configuration | `nginx -t` succeeds and startup logs show CRS rules loaded. |
| Frontend | `/`, `/game-menu`, `/privacy`, and `/terms` return HTTP 200. |
| Request inspection | An approved security test fixture is blocked with HTTP 403. The audit entry records the matched detection rule and blocking decision. |
| Content types | A plain-text POST to an API route is blocked by the content-type policy. A legitimate Socket.IO polling POST succeeds during room creation or joining. An unsupported content type on the Socket.IO route is still blocked. |
| Account flows | Verify email from a test mailbox and complete setup and sign-in with TOTP in a browser. |
| Monitoring | Grafana's login page and dashboard assets load. Prometheus returns a sample with value `1` for `nginx_up`. |

For local diagnostics, the following commands accept the self-signed
development certificate. Once the stack is initialized, confirm the proxy
routes and Prometheus scrape directly.

```bash
curl -ksS -o /dev/null -w '%{http_code}\n' https://localhost:8443/privacy
curl -ksS -o /dev/null -w '%{http_code}\n' \
  --resolve monitoring.localhost:8443:127.0.0.1 \
  https://monitoring.localhost:8443/login
docker compose -f docker-compose.yaml exec prometheus \
  wget -qO- 'http://localhost:9090/api/v1/query?query=nginx_up'
```

With `RelevantOnly` logging, successful traffic may have no audit record.
For a failed Socket.IO request, compare the response with the WAF log.
HTTP 403 accompanied by rule `949110` indicates a CRS blocking decision.
An Engine.IO handshake error can come from the backend after the WAF allows
the request. Use a real game connection to verify successful polling.

The production template proxies `/setup-2fa` and `/verify-2fa` to Fastify.
The verification page requires a valid temporary auth cookie. For 2FA checks,
start from the account settings or sign-in flow so the browser has the
appropriate session or challenge.
