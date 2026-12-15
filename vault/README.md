# Vault

Both Compose stacks run HashiCorp Vault 1.20.4 with file storage in the
`vault_data` volume, mounted at `/vault/data`. The Vault API and UI are
available at `https://127.0.0.1:8200` on the host. Services reach Vault at
`https://vault:8200` on the Compose secrets network. The [Vault listener](config/vault.hcl)
uses a local certificate valid for vault, localhost and 127.0.0.1.

## Local HTTPS

Install OpenSSL on the host. The Make targets for initialization and startup
run [ensure-tls.sh](../scripts/vault_scripts/ensure-tls.sh) before starting Vault.
For direct Compose use, first run `bash scripts/vault_scripts/ensure-tls.sh`.
The script creates a private directory at `vault/tls` and discards the CA
signing key after issuing the server certificate. Only Vault mounts the server
key. The backend trusts the public CA via `NODE_EXTRA_CA_CERTS`, and the Vault
CLI in Vault and backups uses `VAULT_CACERT`.

For an existing installation, run `make down` followed by `make prod` or
`make dev`. This preserves Vault data. To verify the listener from the host,
run `curl --cacert vault/tls/ca.crt https://127.0.0.1:8200/v1/sys/health`.
For browser access, trust only the public `vault/tls/ca.crt` in your local
browser profile.

The server certificate lasts 365 days. Check its expiration using
`openssl x509 -in vault/tls/server.crt -noout -enddate`. Before expiry, stop
the stack with `make down`, move `vault/tls` to a private location outside the
repository, then start the stack again. This generates a new CA and certificate.
Replace the old CA in any host clients that trusted it.

## Bootstrap and access

Run `make init` from the repository root. Bootstrap initializes Vault with
five unseal shares and a threshold of three, then mounts the KV v2 engine at
`app/`. It writes the root token and all shares to the same local
`.vault_secrets` file with mode `600`. The bootstrap uses the root token for
administration. Services use the following scoped credentials.

| KV record | Contents | Access |
| --- | --- | --- |
| `app/postgres` | PostgreSQL admin credentials and database | Bootstrap |
| `app/postgres-app` | Application role credentials and database | Backend read policy |
| `app/email` | Gmail SMTP credentials | Backend read policy |
| `app/backups` | Backup role credentials and database | Backup read policy |
| `app/grafana` | Grafana admin credentials | Grafana read policy used by the secret-file generator |

KV v2 API policies use paths such as `app/data/postgres-app`. Bootstrap reuses
working tokens or creates renewable replacements with a requested TTL of 8760
hours. The files are `tokens/.backend_vault_token`,
`tokens/.backups_vault_token`, and `tokens/.grafana_vault_token`. Bootstrap
sets the token directory to mode `700` and token files to `600`. Grafana
receives the generated `tokens/grafana/admin_user` and `admin_password`
files through Compose secrets.

## Startup and recovery

`make dev` and `make prod` start Vault and apply the first three saved shares
if it is sealed. Check initialization and seal state with
`docker exec vault vault status`. The Compose health check also accepts sealed
and uninitialized states because it checks listener readiness during bootstrap.

Keep `.secret`, `.vault_secrets`, and `tokens/` private. Keep a protected
backup of `.vault_secrets` alongside your recovery plan for the matching Vault
data. If a token stops working, rerun `make init` to check and replace invalid
tokens. If the unseal material is missing, restore the matching file before
trying to start the stack. `make reinit` deletes local volumes, generated
credentials, and backups before rebuilding. [Bootstrap and lifecycle](../scripts/README.md)

## Secret files and consumers

| File | Used by |
| --- | --- |
| `.secret` | Bootstrap and startup scripts. Copy the [example](../.secret.example) and set mode `600`. |
| `.vault_secrets` | Vault administration and unsealing. Keep the root token and shares protected along with the matching data volume. |
| `tokens/.backend_vault_token` | Backend, mounted at `/run/secrets/backend_vault_token`. |
| `tokens/.backups_vault_token` | Backup service, mounted at `/run/secrets/backups_vault_token`. |
| `tokens/.grafana_vault_token` | Host-side Grafana secret-file generator. |
| `tokens/grafana/admin_user` and `tokens/grafana/admin_password` | Grafana, mounted as separate Compose secrets. |

The backend [Vault client](../backend/srcs/security/vault/client.ts) uses
`VAULT_ADDR` and sends the mounted token in the `X-Vault-Token` header.
Its token is read at process startup. The
[backup script](../backups/backups.sh) likewise loads its token and database
credentials at startup. After replacing the files, restart the affected
consumers so they read the updated credentials.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Vault is healthy in Compose, but secret reads fail | Run `docker exec vault vault status` and check both `Initialized` and `Sealed`. A reachable listener can still be sealed. |
| Vault is sealed after a restart | Start through `make dev` or `make prod` so [vault-start.sh](../scripts/vault_scripts/vault-start.sh) loads the saved shares. It requires `.vault_secrets` to have mode `600`. |
| Vault returns a permission error | Check the consumer's token file and the exact KV v2 policy path. Bootstrap checks backend token reuse against `app/postgres-app`; check `app/email` separately if SMTP initialization fails. |
| Vault data exists but the unseal file is missing | Recover the matching shares from protected storage. A new initialization cannot reconstruct those shares. |
| Grafana credentials changed in Vault | Startup regenerates the mounted files. An existing Grafana database may still retain the original admin account and password. |

The initial Vault root token and all five unseal key shares are stored together in `.vault_secrets`. Anyone who gains access to this file has enough shares to unseal Vault and the root token needed for administrative access.

Bootstrap creates renewable service tokens. Renewal is manual. If a token expires, run `make init` to replace it, then restart the affected services so they load the new token.