# Backend security

Fastify handles account authentication and Socket.IO authenticates game
connections. The backend uses parameterized PostgreSQL queries in its
[user](repository/userRepository.ts) and
[session](repository/sessionRepository.ts) repositories.

## Account and session flows

| Flow                                | Controls                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registration and email verification | Registration checks password length and complexity and hashes passwords with bcrypt (cost 12). The emailed verification token is stored as a SHA-256 hash and expires after 24 hours. Successful verification clears the token and creates a session.                                                   |
| Sign-in                             | Sign-in checks the bcrypt hash and requires a verified email address. Five failed password checks lock the account for five minutes.                                                                                                                                                                    |
| Two-factor authentication           | Setting up or disabling TOTP requires a valid session and the account password. Setup becomes active after a valid authenticator code. Login with 2FA issues a five-minute challenge that locks after five invalid codes. A valid code consumes the challenge and creates a session in one transaction. |
| Password reset                      | The emailed reset token is stored as a SHA-256 hash and expires after five minutes. A successful reset updates the bcrypt hash and clears the token.                                                                                                                                                    |
| Sessions and sockets                | PostgreSQL stores SHA-256 hashes of random session and 2FA challenge tokens. Sessions expire after one day. Cookies use `HttpOnly`, `Secure`, and `SameSite=Strict`. Logout deletes the current session and clears its cookie. Socket.IO checks the session at connection time.                         |

Fastify applies per-route rate limits. Registration allows 3 requests per 10
minutes and sign-in allows 5 per minute, keyed by normalized email. TOTP setup
and disable each allow 5 per 15 minutes, setup confirmation allows 5 per 5
minutes, and login verification allows 5 per minute. Those limits use the
session or challenge cookie. A missing identity falls back to the request IP.
Authentication and rate-limit events are recorded in the backend logs.
[Route handlers](../server/)

## Deployment and current limits

The [Vault client](vault/client.ts) uses a mounted token to read the application
database and Gmail SMTP credentials. In Compose, use the HTTPS gateway on port
8443 so the browser sends secure cookies. Set `HOSTNAME` in `.env` to the host
users can reach in verification and reset links.
[Vault setup](../../../vault/README.md)

TOTP secrets are stored as plaintext in PostgreSQL. Password reset leaves
existing sessions active. Password reset currently uses separate queries for
token lookup, password update, and token deletion. Email verification also
checks and consumes the token in separate operations.

## Where the flows live

| Entry point                                                                                       | Implementation                                                                                           |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`, `POST /api/auth/signin`                                                | [Account routes](../server/auth.ts), [registration](auth/registration.ts), and [sign-in](auth/signin.ts) |
| `GET /verify-email`                                                                               | [Email verification](../server/emailVerification.ts)                                                     |
| `POST /api/auth/password-reset/request`, `POST /api/auth/password-reset`                          | [Reset routes](../server/passwordReset.ts) and [SMTP delivery](auth/passwordReset.ts)                    |
| `GET /api/auth/me`, `POST /api/auth/logout`                                                       | [Account routes](../server/auth.ts) and [session lookup](session/session.ts)                             |
| `/api/auth/2fa/status`, `/setup`, `/confirm`, `/disable`, and `/verify` under the same 2FA prefix | [2FA routes](../server/twoFactor.ts) and [TOTP helpers](2FA/twoFA.ts)                                    |
| Socket.IO handshake                                                                               | [Socket authentication](../server/sockets.ts)                                                            |

## Manual verification

Use a test account and a mailbox you control. Start the stack through
[bootstrap](../../../scripts/README.md) and open the application over HTTPS.

1. Register and check that password sign-in requires email verification. Follow
   the email link and confirm that the browser reaches the game menu with an
   authenticated session. Reopening the link should return an error.
2. Sign out and confirm that `/api/auth/me` and a new Socket.IO connection
   require authentication.
3. Sign back in, open the account's 2FA settings, re-enter the password, and
   confirm setup with an authenticator code. Sign out and check that the next
   login requires both the password and a valid code. Use the same settings to
   verify that disabling 2FA requires the password.
4. Request a password reset and complete it from the emailed link. Confirm that
   the old password and the used link are rejected. The current backend leaves
   sessions opened before the reset active.

If account mail is missing, check your spams, the backend logs, the SMTP
credentials in Vault, and the host in the generated link. Registration can
return HTTP 201 even when email delivery fails.
