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

Implemented in this foundation:

- NestJS application bootstrap.
- Explicit-origin CORS configuration.
- Helmet security headers.
- Global DTO validation defaults.
- SQL Server connection pool using Windows Integrated Authentication.
- Database-backed health endpoint.

Not implemented yet:

- Login, logout, session lifecycle, and password reset API.
- Role/permission matrix and authorization guards.

Implemented as source code (local execution not yet verified):
- One-time initial ADMIN bootstrap CLI. It accepts the first administrator's name, family name, and mobile number interactively; the password is hidden during entry.
- Mobile number is the login username and must match `09XXXXXXXXX` (11 digits).
- Password minimum length is 8 characters; it is stored as an Argon2id hash.
- The command uses a SQL transaction and an application lock, and refuses to create an ADMIN if one already exists.
- Application domain modules and remaining SQL schema.
- IIS reverse-proxy and Windows service configuration.

The Excel user-import utility is not part of this backend startup flow and must not be run. The user explicitly canceled migration of users from the workbook. The `AppUsers` and `AppRoles` tables remain the target authentication schema.

## Create the first ADMIN account

After configuring `.env` and installing dependencies, run this once from this directory:

```powershell
npm.cmd run admin:bootstrap
```

The command prompts for first name, last name, mobile number, password, and password confirmation. Password input is not echoed. The mobile number must be exactly 11 digits in the form `09XXXXXXXXX`. Passwords must contain at least 8 characters. The password is hashed with Argon2id before insertion.

The command uses Windows Integrated Authentication under the current PowerShell/Node.js Windows identity. That identity needs the necessary INSERT/SELECT permissions on `dbo.AppUsers` and SELECT permissions on `dbo.AppRoles`. The command does not execute the SQL migration and does not import users from Excel.

**Do not run this command against production.** Review the source and verify the configured database before running it. A successful run creates the first ADMIN; subsequent runs must be refused.

## Verification

The CLI source has been committed but has not yet been installed, built, or run against SQL Server. Run `npm.cmd install`, `npm.cmd run build`, and then the bootstrap command only after reviewing the target `.env` database. Do not report the bootstrap as successful until the command's result is confirmed.
