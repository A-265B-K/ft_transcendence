# Bootstrap and lifecycle scripts

Run the [Makefile](../Makefile) commands from the repository root. Setup needs
Bash, GNU Make, Docker with Compose, and OpenSSL.

```bash
cp -n .env.example .env
cp -n .secret.example .secret
chmod 600 .secret
```

Fill in `.secret` before running `make init`. Set `HOSTNAME` in `.env`
and the `email alert`. Set `TELEGRAF_POSTGRES_PASSWORD` in
`.secret` for the monitoring login. The loader derives the DSN from that
password unless `TELEGRAF_POSTGRES_DSN` is supplied. Compose passes the DSN
to Telegraf as a secret.

| Command | Effect |
| --- | --- |
| `make init` | Provisions Vault, PostgreSQL roles, service tokens, and Grafana secret files. |
| `make dev` | Starts the development stack. |
| `make prod` | Builds and starts the stack with the WAF and waits for service readiness. |
| `make down` | Takes down either stack and retains volumes. |
| `make restart` | Takes down the stack and starts production. |
| `make fclean` | Removes Compose volumes and images, generated credentials, the bootstrap marker, and local backups. |
| `make reinit` | Runs the full cleanup followed by bootstrap. |

## What bootstrap does

1. [Bootstrap](bootstrap.sh) checks Docker, required files, and `.secret`
   permissions, then validates Compose and starts Vault.
2. [Vault helpers](vault_scripts/) initialize and unseal Vault as needed,
   enable KV v2, and store the SMTP and Grafana credentials.
3. [PostgreSQL helpers](postgres_scripts/) detect existing database state.
   For a new database, bootstrap generates passwords and passes the initial
   admin password through a temporary mode-`600` Compose secret file removed
   on exit. For existing data it loads the saved passwords from Vault.
   Bootstrap provisions separate application, backup, and Telegraf reader roles.
4. Vault helpers check the scoped service tokens. The
   [Grafana helper](grafana_scripts/grafana_write_secret_files.sh) writes
   the admin secret files. Bootstrap then creates `.bootstrap_complete`.

The [start scripts](makefile/) require the bootstrap marker, start and unseal
Vault, and regenerate Grafana's secret files before starting the stack. For
startup failures, check the script's last error, `docker exec vault vault status`,
and the relevant service logs. If a service token has expired, rerun
`make init` to refresh it. [Vault recovery](../vault/README.md)

## Where to look when a step fails

| File or directory | Responsibility |
| --- | --- |
| [common.sh](common.sh) | Shared logging and Docker, file, and initialization checks |
| [config.sh](config.sh) | Compose file names, Vault paths, token names, and database defaults |
| [load-env.sh](load-env.sh) | Sources the trusted local Bash file `.secret`, validates required settings, and exports the Telegraf DSN |
| [docker-compose-bootstrap.yaml](../docker-compose-bootstrap.yaml) | Supplies the initial PostgreSQL password secret on a fresh database |
| [vault_scripts/](vault_scripts/) | Vault status, initialization, unsealing, KV setup, and token provisioning |
| [postgres_scripts/](postgres_scripts/) | Database state detection and application, backup, and monitoring grants |
| [grafana_scripts/](grafana_scripts/) | Generates the files mounted as Grafana admin secrets |
| [makefile/](makefile/) | Stack startup, shutdown, restart, and cleanup |

Use the same Compose file as the running stack when checking status and logs.
For the production-like stack:

```bash
docker compose -f docker-compose.yaml ps
docker exec vault vault status
docker compose -f docker-compose.yaml logs --tail=100 backend postgres vault
```

For development, substitute `docker-compose-dev.yaml`. The Make scripts load
`.secret` before invoking Compose. A direct Compose command that needs those
variables may require sourcing `scripts/load-env.sh` first. Use
`docker compose config --quiet` to validate configuration without printing
resolved credentials.

### Interrupted setup

Bootstrap branches on whether the PostgreSQL data directory already exists.
A first run can initialize PostgreSQL before it writes the corresponding
credentials into Vault. If an interrupted run leaves a populated volume and
the next run reports missing database credentials, inspect which Vault records
were written and preserve the volume while you recover the matching credentials.
Use `make reinit` only when you intend to delete local data, generated secrets,
and local backups. `make cleanvolumes` also removes the PostgreSQL volume.

The app and backup role scripts currently run `psql` without `ON_ERROR_STOP`.
If role provisioning is reported as successful but a service cannot connect,
check its actual database login and grants.
