# 5S NestJS Backend

Initial backend foundation for the 5S Evaluation System.

## Runtime

- Node.js 24+
- NestJS 11
- SQL Server 2022
- Windows Integrated Authentication through `mssql/msnodesqlv8`
- ODBC Driver 17 for SQL Server (confirmed on the current development machine)

## Local setup

Run these commands from this directory in PowerShell:

```powershell
Copy-Item .env.example .env
npm.cmd install
npm.cmd run start:dev
```

Before starting the API, edit `.env` and replace `FRONTEND_ORIGINS` with the exact origin displayed by VS Code Live Server. Do not use `*`.

The API listens on `127.0.0.1:3000` by default. The initial diagnostic endpoint is:

```
GET http://127.0.0.1:3000/health
```

A successful response confirms that the API process connected to the configured SQL Server and executed a simple query. It does not verify authentication, authorization, or business workflows.

## SQL Server identity and permissions

The API uses the Windows identity of the account running the Node.js process. It does not use a SQL username/password. Grant that Windows account only the database permissions required by the backend on `db5S`. Do not add credentials to `.env` or source control.

If the connection fails, provide the complete error text with any sensitive paths or identity details redacted. Do not enable `DB_TRUST_SERVER_CERTIFICATE=true` as a blind workaround; first inspect the SQL Server certificate configuration.

## Current scope

Implemented:
- NestJS application bootstrap.
- Explicit-origin CORS configuration.
- Helmet security headers.
- Global DTO validation defaults.
- SQL Server connection pool using Windows Integrated Authentication.
- Database-backed health endpoint.
- One-time initial ADMIN bootstrap CLI source (local execution not yet verified).

Not implemented:
- Login, logout, session lifecycle, and password reset API.
- Role/permission matrix and authorization guards.
- Application domain modules and remaining SQL schema.
- IIS reverse-proxy and Windows service configuration.
The Excel user-import utility is not part of this backend startup flow and must not be run. The user explicitly canceled migration of users from the workbook. The `AppUsers` and `AppRoles` tables remain the target authentication schema.

## Create the first ADMIN account

After configuring `.env` and installing dependencies, run this once from this directory:

```powershell
npm.cmd run admin:bootstrap
```

The command is restricted in code to `NODE_ENV=development`, server `ws-abolghandii-01`, and database `db5S`. It also asks you to type `db5S` to confirm the target. It then prompts for first name, last name, mobile number, password, and password confirmation. Password input is not echoed. The mobile number must be exactly 11 digits in the form `09XXXXXXXXX`. Passwords must contain at least 8 characters. The password is hashed with Argon2id before insertion.

The command uses Windows Integrated Authentication under the current PowerShell/Node.js Windows identity. That identity needs the necessary INSERT/SELECT permissions on `dbo.AppUsers` and SELECT permissions on `dbo.AppRoles`. The command does not execute the SQL migration and does not import users from Excel.

**Do not run this command against production.** Review the source and verify the configured database before running it. A successful run creates the first ADMIN; subsequent runs must be refused.

## Verification

The CLI source has been committed but has not yet been installed, built, or run against SQL Server. Run `npm.cmd install`, `npm.cmd run build`, and then the bootstrap command only after reviewing the target `.env` database. Do not report the bootstrap as successful until the command's result is confirmed.


## Authentication and browser sessions

The NestJS API now contains the initial SQL-backed authentication endpoints:

- `POST /auth/login` — JSON body: `{ "phoneNumber": "09XXXXXXXXX", "password": "..." }`.
- `GET /auth/me` — returns the authenticated user's basic profile.
- `POST /auth/logout` — revokes the current server-side session.

Before using these endpoints, review and manually execute `backend/sql/migrations/002_create_app_sessions.sql` against the local development database `db5S`. The application and bootstrap command do not execute this migration automatically. The Windows identity running NestJS needs the required SELECT/INSERT/UPDATE permissions on `dbo.AppUsers`, `dbo.AppRoles`, and `dbo.AppSessions`.

A successful login sets an opaque random session token in the `5s.sid` cookie. The browser cookie is HttpOnly, SameSite=Strict, has no Max-Age/Expires attribute, and is Secure in production. Only a SHA-256 digest of the token is stored in SQL Server. Logout revokes the database session. Session lookup rejects revoked sessions and inactive users. There is no inactivity timeout or automatic server-side expiry in this initial implementation.

The cookie is a browser-session cookie, but browsers with session-restore functionality may restore it after restart. Therefore, a fresh login after closing the browser is best-effort browser behavior, not an absolute guarantee across all browser configurations. The user must sign out to guarantee immediate server-side revocation.

Browser requests must use `credentials: 'include'`. CORS allows credentials only from the configured explicit `FRONTEND_ORIGINS`. Login and logout also require an exact allowed `Origin` header. The frontend integration has not yet been implemented.

**Deferred by user:** login rate limiting / failed-attempt throttling is not included at this stage. Security finding SEC-008 remains OPEN.

**Not yet verified:** SQL migration execution, endpoint runtime behavior, browser cookie behavior, login/logout integration, and production HTTPS/IIS configuration.
