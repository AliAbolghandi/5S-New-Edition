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

- Login, logout, session/token lifecycle, or password reset.
- Initial ADMIN bootstrap command.
- Role/permission matrix and authorization guards.
- Application domain modules and remaining SQL schema.
- IIS reverse-proxy and Windows service configuration.

The Excel user-import utility is not part of this backend startup flow and must not be run. The user explicitly canceled migration of users from the workbook. The `AppUsers` and `AppRoles` tables remain the target authentication schema.

## Verification

This repository scaffold has not yet been installed or run on the development machine. Run the local setup and report the first build/runtime error, if any, before adding authentication or other domain behavior.
