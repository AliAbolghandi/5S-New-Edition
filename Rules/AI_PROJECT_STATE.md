# 5S AI Project State

**Last documentation update:** 2026-12-07  
**Repository:** `AliAbolghandi/5S-New-Edition`  
**Reference implementation:** current repository source; documentation changes are not evidence of deployed behavior.

## 1. Project summary

The repository contains a Persian, RTL 5S evaluation web application for Rohina Jonoub Steel Complex. The browser application is separated from Google Apps Script source code. The current data backend is Google Sheets accessed through Apps Script.

The user has selected Microsoft SQL Server and confirmed Node.js/NestJS, local Live Server development, and Windows Server/IIS production hosting. The user reported executing the initial `AppUsers`/`AppRoles` DDL in `db5S`. Importing users from `5s-Users.xlsx` was explicitly canceled; do not run the retained Excel import utility. A first NestJS backend foundation is committed directly to `main`. On the user's computer, dependencies are installed (`mssql@12.8.4`, `msnodesqlv8@6.3.0`), NestJS watch compilation reported zero TypeScript errors, and both direct ODBC and a standalone `mssql/msnodesqlv8` connection-string test successfully connected to `db5S`. The initial NestJS structured connection configuration still failed; the database service has now been changed to construct an explicit ODBC connection string. The updated NestJS service was pulled to the user's local working copy, built, and started successfully. The user confirmed `GET /health` returned `{ "status": "ok", "database": "connected" }`; local NestJS-to-SQL Server connectivity is verified. The current production backend remains Google Apps Script/Google Sheets.

## 2. Current repository structure

### Frontend pages

The following seven HTML pages are tracked under `frontend/`:

- `index.html` — login/entry page.
- `registration.html` — user registration.
- `5s_question.html` — 5S assessment and score submission.
- `adminstration.html` — administration interface.
- `factory_grade.html` — factory/unit report.
- `factory_area_grade.html` — area/unit chart/report.
- `personal_report.html` — personal assessment report.

Assets are organized under:

- `frontend/assets/css/`
- `frontend/assets/js/`
- `frontend/assets/images/`
- `frontend/assets/vendor/font/yekan/`
- `frontend/assets/vendor/jalalidatepicker/`

The repository also has root-level `index.html`, `manifest.json`, and `sw.js`.

### NestJS backend foundation (`backend/nestjs/`)

- NestJS 11 scaffold with TypeScript configuration and npm scripts.
- SQL Server connection through `mssql/msnodesqlv8` using Windows Integrated Authentication and an explicit ODBC connection string assembled from `.env` values.
- Confirmed local ODBC driver name: `ODBC Driver 17 for SQL Server`.
- Database-backed `GET /health` diagnostic endpoint.
- Explicit-origin CORS configuration, Helmet security headers, and global DTO validation defaults.
- `.env` is excluded by `.gitignore`; `.env.example` contains non-secret local configuration.
- Initial ADMIN bootstrap source exists and the user confirmed its successful execution against local `db5S`.
- Initial SQL-backed authentication endpoints and opaque server-side sessions are now source-committed: `POST /auth/login`, `GET /auth/me`, and `POST /auth/logout`. Role/permission authorization guards for domain APIs and 5S domain APIs remain unimplemented.
- Session migration `backend/sql/migrations/002_create_app_sessions.sql` is committed but has not been executed. Runtime and browser verification of authentication are pending.
- The user reported successful local installation and build of the authentication dependencies, including Argon2. The latest authentication code has not yet been pulled, built, or runtime-tested locally.

### Current backend source

Four Apps Script source files are tracked:

- `backend/google-apps-script/code_5s_Question.gs`
- `backend/google-apps-script/code_5s_user.gs`
- `backend/google-apps-script/VisitingArea.gs`
- `backend/google-apps-script/PersonalReport.gs`

The source uses Google Apps Script services such as `SpreadsheetApp`, `ContentService`, `LockService`, and `UrlFetchApp`. Spreadsheet IDs and web-app endpoint URLs are referenced by the source, but deployment ownership, project boundaries, and current deployment versions are not documented.

Several files define global `doPost` or `doGet` handlers. It is not established whether these files are deployed as separate Apps Script projects. Confirm the deployment mapping before combining or restructuring handlers.

## 3. Confirmed 5S assessment rules

The following are explicit user-confirmed business rules:

- Each evaluated area/location has **32 questions total**, distributed across S1 to S5.
- There are five S categories: S1, S2, S3, S4, and S5.
- Each S category contributes **20 points**, making the complete evaluation **100 points**.
- Each question has an independent weight. The sum of the weights for the questions in each S category is 20 for the applicable area/question set.
- Each question has six response scores: **0 through 5**.
- Weighted contribution of one question: `weight × selected score ÷ 5`.
- Each S score is the sum of its question contributions; the total is the sum of the five S scores.
- Questions are specific to their evaluated location.
- The system administrator and 5S manager are permitted to maintain questions.
- Existing calculation logic visible in source also uses `(score * weight) / 5`; preserve this behavior.

## 4. Historical assessments and repeated-submission policy

- Preserve imported/legacy assessment records and their stored answer/score snapshots; do not rewrite them as part of the authenticated submission workflow.
- The logical identity of a new authenticated assessment is `EvaluatorUserId + UnitId + AreaId + VisitDateJalali`, with `VisitDateJalali` taken from the active visit schedule's `StartDateJalali`.
- A repeat submission with the same four-part identity replaces the existing assessment in place. Old answers/scores and obsolete descendants for that identity are not retained.
- If any identity component differs, create a separate assessment.
- Replacement, header/score update, and insertion of all new answers must occur in one SERIALIZABLE transaction; failure must roll back completely.
- Preserve question-set versions and answer snapshots so imported historical results remain interpretable. Revision-related columns remain in the database schema for compatibility; the current API does not create revision history.

This is the current user-confirmed business rule (2026-12-07). SQL integration verification remains pending until the isolated test fixture is run.

## 5. Data and business logic visible in current source

- User registration writes name, family name, phone number, password, and a Jalali date to a Google Sheet named `Users`.
- Login reads phone and password from that sheet and compares the submitted password with the stored value.
- Assessment submission writes detailed rows to a sheet named `grade` and summary rows to `sum_grade`.
- Assessment summary categories in the inspected code are `S1` through `S5`.
- The weighted score contribution is calculated as `(score * weight) / 5`.
- Assessment submission uses `LockService` around replacement/insertion logic to reduce concurrent-write conflicts.
- The visiting-area script writes visit date range, factory, area, user, and timestamp fields to a sheet named `visiting area`.
- The personal report script reads a requested sheet (default `sum_grade`) and filters records by a caller-supplied user value.

These details describe the current source code, not independently verified spreadsheet contents or production data.

## 6. SQL Server migration direction and items not yet decided

### Confirmed

- Microsoft SQL Server is the target database.
- Development SQL Server: Microsoft SQL Server 2022 RTM, Standard Edition, 64-bit, version `16.0.1000.6`, installed on Windows 10 Enterprise computer `ws-abolghandii-01`; default instance is confirmed (`SERVERPROPERTY('InstanceName')` returned `NULL`), so the server/instance connection name is `ws-abolghandii-01`. A new development database named `db5S` has been created successfully. Windows Authentication is confirmed for local development; a separate SQL Login is not required. The Windows account running NestJS must receive the required permissions on `db5S`. Production service identity/permissions remain unconfirmed.
- The browser must not connect directly to SQL Server; a server-side API is required.
- Data migration must preserve location-specific question banks, schedules/visits, detailed answers, aggregate results, and historical assessments. Legacy user import from `5s-Users.xlsx` is canceled; target users will be managed through the new backend after account-creation rules are approved.
- Question-bank changes must be versioned so historical assessments remain reproducible.
- Matching authenticated repeat submissions replace the existing assessment in place; a changed identity component creates a separate assessment.
- The user workbook was inspected historically: 13 non-empty records, with 2 Admin and 11 Evaluator values confirmed. The user subsequently canceled import from this workbook; it is not an approved source for authentication or seed data.
- Historical inspection found numeric password and phone cells; do not use these details to perform a user import. The retained Excel migration utility must not be run unless the user renews approval.
- New accounts and initial administrator creation require a separately approved backend flow using vetted password hashing; plaintext passwords must never be stored.
- Authentication, authorization, server-side validation, rate limiting, and audit logging must be implemented in the target backend. The user deferred login rate limiting for now; SEC-008 remains open.

### Not yet confirmed — do not assume

- Exact IIS site/domain and URL layout, reverse-proxy configuration/modules, process supervision method, TLS termination, and service account permissions.
- Windows Authentication is confirmed for local development; a separate SQL Login is not required. The Windows account running NestJS must receive the required permissions on `db5S`. Production service identity/permissions and remaining connection settings are not yet confirmed. The computer, default instance, SQL Server 2022 RTM Standard Edition version `16.0.1000.6`, and development database `db5S` are confirmed; the user reported successful database creation.
- The initial session mechanism is now selected and source-committed: SQL-backed opaque sessions with an HttpOnly, SameSite=Strict browser-session cookie. The complete role/permission matrix remains unconfirmed. The two initial role codes `ADMIN` and `EVALUATOR` are confirmed; their complete permissions are not.
- Exact mapping of all current spreadsheet columns and formulas to SQL tables.
- Migration window, source freeze/cutover procedure, and rollback procedure.

The initial user/role DDL is a scoped first schema, not the complete application schema; the user reported executing it. The Excel user-import utility remains canceled and must not be run. Continue implementation only against confirmed source contracts; ask before inferring unresolved permissions, session behavior, date semantics, or assessment identity rules.

## 7. Security status

The findings listed in `Rules/SECURITY_CHANGELOG.md` remain open unless that file records evidence-based verification. No security remediation is claimed by this documentation update.

The user explicitly instructed that the exposed Telegram and Bale bot credentials do not need to be revoked or replaced. This instruction is recorded as a project decision; it does not technically mitigate the exposure. SEC-001 therefore remains **OPEN**. Do not rotate these credentials without renewed user authorization.

## 8. Confirmed gaps and defects requiring follow-up

| Item | Observed state | Required follow-up |
|---|---|---|
| Missing admin page | `adminstration.js` preloads `visiting_area.html`, which is not tracked | Confirm whether to restore, replace, or remove the tab reference |
| Missing chart page | `factory_area_grade.html` refers to `unit_chart.html`, which is not tracked | Confirm intended page and behavior |
| PWA icon path | Manifest references `icon-512-512.png`; tracked file is `icon-512-512png.png` | Correct the manifest path and validate the icon |
| Offline caching | Service worker precaches a limited app shell, not all page assets | Define offline requirements and test a complete cache strategy |
| Apps Script boundaries | Multiple files define global request handlers | Document each file's Apps Script project and deployment |
| Authentication/authorization | Client stores identity/access fields in localStorage; server-side authorization is not evident in reviewed endpoints | Design and implement server-enforced authentication and role checks |
| Data source configuration | Spreadsheet IDs and deployed web-app URLs are embedded in source | Move configuration/secrets appropriately without breaking existing deployments |
| SQL Server migration | Initial user/role DDL is user-reported as executed; Excel user import is canceled | Implement and test approved new-user creation and initial-admin bootstrap flows; do not import the 13 workbook accounts |
| Assessment resubmission | Matching evaluator/unit/area/visit-start-date replaces in place; changed identity creates a separate assessment | Verify replacement, distinct-key behavior, atomic rollback, and legacy-data isolation |

## 9. Verification status

The initial SQL user/role DDL is user-reported as executed. The Excel import utility was not run and is canceled by the user. The NestJS foundation is committed directly to `main`. Local dependency installation and watch-mode TypeScript compilation were completed by the user; compilation reported zero errors. Direct ODBC and standalone Node.js `mssql/msnodesqlv8` connection-string tests succeeded. The previous NestJS object-based connection attempt failed with `-2146893019`. The service was then changed on `main` to use an explicit ODBC connection string; this updated implementation and `/health` endpoint have not yet been retested.

- Repository source review: previously performed; re-check relevant source before implementation.
- SQL Server user/role DDL: **User-reported as executed; not independently inspected in this update**.
- Excel user import: **Canceled by user; not run**.
- NestJS dependencies: **Installed locally; `mssql@12.8.4` and `msnodesqlv8@6.3.0` confirmed**.
- NestJS watch compilation: **User-reported; zero TypeScript errors**.
- Direct ODBC test: **User-reported successful connection to `db5S` using Windows Authentication and `TrustServerCertificate=Yes`**.
- Standalone Node.js `mssql/msnodesqlv8` connection-string test: **User-reported successful connection**.
- Previous NestJS object-config connection: **Failed with ODBC code `-2146893019`**.
- Updated NestJS connection-string implementation: **Committed to `main`, pulled locally, built, and started successfully**.
- HTTP `/health`: **User-confirmed success: `{ "status": "ok", "database": "connected" }`**.
- Google Apps Script integration: **Not tested in this update**.
- Browser/end-to-end behavior: **Not tested in this update**.
- PWA/offline behavior: **Not tested in this update**.
- Security remediation: **Not implemented or verified in this update**.
- Live hosting/deployment: **Not verified in this update**.

## 10. Change log

- **2026-12-05:** Added the initial SQL Server user/role DDL and a one-time Excel import utility. The user reported executing the DDL and explicitly canceled importing users from `5s-Users.xlsx`; the import utility must not be run unless renewed approval is given. Added the first NestJS backend foundation directly to `main`. Node.js `v24.19.0`, npm `11.17.0`, and 64-bit ODBC Driver 17 were confirmed. No local NestJS runtime or SQL connection test has yet been performed.
- **2026-12-05:** Recorded confirmed assessment rules (32 questions per area, five S categories with 20 points each, six score choices 0–5, question-specific weights, and the weighted score formula); recorded the requirement to preserve original and corrected assessment revisions; confirmed SQL Server as the target database, Node.js/NestJS as the backend runtime/framework, local Live Server + separate NestJS development process, and Windows Server/IIS as the production target; recorded the development SQL Server computer `ws-abolghandii-01` with its default instance. SQL Server version and database name were subsequently confirmed; the user reported successful creation of `db5S`. Windows Authentication for local development was subsequently confirmed; production service identity and permissions remain open. Documented the user's instruction not to rotate Telegram/Bale credentials while keeping SEC-001 open. Documentation only; no application behavior changed.
- **2026-12-02:** Recorded repository state after frontend/backend folder separation and CSS/JavaScript extraction. Added explicit notes for missing page references, Apps Script deployment separation, PWA path/cache concerns, and security findings visible in the source.


## 11. Backend design progress (2026-12-05)

- User selected **Node.js** as the backend runtime and **NestJS** as its framework.
- User confirmed the development workflow: frontend through local VS Code Live Server, NestJS as a separate local process.
- User confirmed the production target: Windows Server with IIS; detailed IIS reverse-proxy and process-supervision settings remain open.
- User confirmed the development SQL Server is Microsoft SQL Server 2022 RTM Standard Edition, 64-bit, version `16.0.1000.6`, on Windows 10 Enterprise computer `ws-abolghandii-01`; the instance is the default instance (`InstanceName = NULL`). New development database `db5S` is confirmed (not yet created); Windows Authentication is confirmed for local development; production service identity and permissions remain open.
- Added `Rules/BACKEND_DESIGN.md` to `main` as the logical architecture and migration baseline for the SQL Server-backed Node.js API.
- The design maps current Google Sheets data domains to the target SQL Server backend and records the supplied workbook profile (29 location question sets × 32 questions; 6,080 detailed grade rows; 190 summary rows; 111 visit records).
- Exact IIS deployment configuration, production service identity/permissions, authoritative user export, authorization matrix, and repeat-assessment identity policy remain unconfirmed. The local SQL Server instance and new development database name `db5S` are confirmed.
- NestJS scaffold source was added directly to `main`; no local install, build, SQL connection, live endpoint, deployment, or data migration has been tested.
- Repository change policy: all project source and documentation changes must be committed directly to `main`; do not create feature branches or pull requests for routine project changes. Production deployment and database execution still require explicit approval.


## 12. SQL Server connection troubleshooting update (2026-12-05)

- The user confirmed the local `.env` file at `H:\5S_Project\backend\nestjs\.env` contains `DB_TRUST_SERVER_CERTIFICATE=true`; the earlier PowerShell output showing `false` was from before the later file modification.
- The user successfully connected to `db5S` using PowerShell ODBC with Windows Integrated Authentication, encryption enabled, and `TrustServerCertificate=Yes`.
- The user successfully connected using a standalone Node.js call to `mssql/msnodesqlv8` with an explicit ODBC connection string.
- The earlier NestJS configuration used separate `server`, `database`, `driver`, and `options` fields and failed with ODBC code `-2146893019`.
- `backend/nestjs/src/database/database.service.ts` was updated to build an explicit ODBC connection string, including the configured encryption and certificate-trust flags. This update is committed to `main`; it has not yet been run locally.
- Do not claim the NestJS SQL connection or `/health` endpoint is fixed until the user runs the updated code and confirms the result. The local development setting `DB_TRUST_SERVER_CERTIFICATE=true` is not approved for production; production must use a trusted SQL Server certificate.


## 13. NestJS SQL connectivity verified (2026-12-05)

- The user pulled the explicit ODBC connection-string implementation from `main` into the local working copy.
- The user ran the NestJS build and started the development server successfully.
- The user confirmed `GET http://127.0.0.1:3000/health` returned `{ "status": "ok", "database": "connected" }`.
- Local NestJS → SQL Server `db5S` connectivity using Windows Integrated Authentication is verified.
- This verification applies only to the user's local development environment. Production SQL connectivity, service identity, certificate trust, IIS reverse proxy, authentication, and domain APIs remain unverified or unimplemented.

## 15. Confirmed authentication decisions and initial ADMIN bootstrap (2026-12-05)

The following login requirements were explicitly confirmed by the user:

- The mobile number is the username used for login.
- The mobile number must contain exactly 11 ASCII digits in the format `09XXXXXXXXX`.
- The minimum password length is 8 characters.
- Closing the browser requires the user to enter the mobile number and password again.
- An inactive user session must not expire merely because of inactivity.
- The session implementation is an opaque random token in an HttpOnly, SameSite=Strict browser-session cookie, with only a SHA-256 token digest stored in SQL Server. There is no inactivity timeout or automatic server-side expiry. Browser session-restore features may restore session cookies after restart, so browser closure cannot be guaranteed to force reauthentication in every browser configuration. Logout revokes the server-side session.

A one-time initial ADMIN bootstrap CLI has now been added under `backend/nestjs/scripts/bootstrap-admin.cjs` and committed to `main`. It prompts for the administrator's first name, last name, mobile number, and a hidden password confirmation; hashes the password using Argon2id; uses the existing SQL Server Windows Integrated Authentication connection configuration; and performs the ADMIN-existence guard and insert inside a serializable transaction protected by a SQL Server application lock. It refuses to proceed if an ADMIN already exists. The command does not import users from Excel and does not execute the schema migration.

- Package dependency `argon2` and npm script `admin:bootstrap` have been added.
- The command was installed and executed by the user against local `db5S`; the user confirmed `Initial ADMIN account created successfully.`
- The user previously confirmed the local NestJS build/startup and database-backed `GET /health` result `{ "status": "ok", "database": "connected" }`; local SQL connectivity is verified. This does not verify the new CLI.
- The command is hard-restricted in source to `NODE_ENV=development`, server `ws-abolghandii-01`, and database `db5S`; it also requires the operator to type `db5S` before continuing. Production execution is not authorized.


## 16. Initial SQL-backed authentication and session implementation (2026-12-05)

- Added NestJS authentication endpoints: `POST /auth/login`, `GET /auth/me`, and `POST /auth/logout`.
- Login uses the confirmed 11-digit mobile number and minimum 8-character password rules, verifies Argon2id hashes, and rejects inactive users.
- A successful login creates a 32-byte cryptographically random opaque token. The raw token is placed in an HttpOnly `5s.sid` cookie; only its SHA-256 digest is stored in SQL Server.
- Cookie flags: HttpOnly, SameSite=Strict, no Max-Age/Expires, Secure in production. Credentialed CORS is restricted to configured explicit frontend origins. Login/logout validate the exact allowed Origin.
- Session records are stored in `dbo.AppSessions`; logout revokes the current token. The session guard checks the current account's active state.
- Added manual migration `backend/sql/migrations/002_create_app_sessions.sql`. It has not been run against SQL Server. Do not claim authentication works until the user applies the migration and runs local API tests.
- No inactivity timeout or automatic session expiration is implemented. Browser session-restore behavior can preserve session cookies across restarts; explicit logout is required for guaranteed server-side revocation.
- The user declined login rate limiting for now. It is intentionally deferred and SEC-008 remains OPEN.
- Local source, build, database, endpoint, cookie, CSRF, and production verification for this implementation are pending. The current Apps Script/Google Sheets backend remains the live backend; no cutover or deployment was performed.


## 17. Frontend SQL-backed login transition — first phase (2026-12-05)

- The user ran and confirmed local authentication API tests: login HTTP 201, current-session lookup HTTP 200, logout HTTP 201, and subsequent current-session lookup HTTP 401.
- Frontend login now uses NestJS `POST /auth/login`; the assessment page validates its session through `GET /auth/me` before loading Google Sheets assessment data; logout calls `POST /auth/logout`.
- Frontend identity display and ADMIN navigation use the current-user response rather than localStorage identity/role values. Assessment submission still sends the authenticated user's display name to the existing Apps Script endpoint.
- Frontend API base URL is fixed to `http://127.0.0.1:3000` for local Live Server. Production API routing, HTTPS, and IIS reverse proxy are not implemented.
- Google Sheets/Apps Script remains active for question data, visit schedules, assessment writes, and reports/admin features. No Google connection was removed and no data migration or cutover was performed.
- User must download the updated repository ZIP, replace local frontend files while preserving `.env`, and test login, page access, logout, and Google-backed assessment behavior.
- Verification: source changes only. Browser regression and production verification have not been performed. Legacy Apps Script endpoints do not validate the SQL Server session; this is not complete server-side authorization.


- **2026-12-05 browser follow-up:** the user reported `Cannot read properties of undefined (reading 'login')` from the login page, indicating that the shared `AuthClient` object was unavailable at runtime. A defensive initialization fallback is being added to both page entry scripts so auth calls remain defined even if the separate `auth.js` asset is not loaded. This does not establish why the browser failed to load or execute that asset; browser verification is still required.

## 18. SQL Server domain migration foundation — workbook import preparation (2026-12-06)

This section supersedes earlier statements in this file that described authentication migration 002, authentication runtime tests, and frontend login integration as pending.

### Confirmed current authentication and frontend state
- The user confirmed that migration 002_create_app_sessions.sql was executed manually against local db5S.
- The user tested the local auth endpoints: POST /auth/login returned HTTP 201, GET /auth/me returned HTTP 200 with the authenticated user, POST /auth/logout returned HTTP 201, and the next /auth/me returned HTTP 401.
- The user confirmed that the frontend login now succeeds after a hard refresh and that the assessment page opens and loads its current question data.
- The frontend still reads questions and visit schedules from Google Sheets and still submits assessments through Google Apps Script. Reports and administration also remain on the legacy source. No cutover has occurred.
- The fallback AuthClient initialization was committed in frontend/assets/js/index.js and frontend/assets/js/5s_question.js at commit 8aaff0fabbb41e4c83059af3c545f2a5dba0bcb8.

### Workbook inspection (2026-12-06)
The user confirmed that 5S-Question.xlsx is the complete and latest source workbook to use as the migration basis. The workbook contains these sheets and data-row counts:
- question: 928 rows, 29 unit/area pairs, 32 questions per pair.
- visiting area: 118 rows; 111 have unit and area, while 7 contain only start/end dates. The seven incomplete rows must be retained as source records; their business meaning is not inferred.
- grade: 6,080 answer rows grouped into 190 assessments of 32 unique question numbers each.
- sum_grade: 190 summary rows.
- Every question set has 32 unique questions and each S1–S5 category weight sum is 20. One question set (میدا / آزمایشگاه متالورژی) has a different category count distribution from the common pattern; it still has 32 questions and valid category weight totals. Do not normalize its distribution.
- All 190 summary records reconcile with the detailed answers using weight × score ÷ 5, with tolerance 0.01; no mismatch was found.
- Historical auditor names remain text snapshots. No records are imported from 5s-Users.xlsx; the user previously canceled that user import.

### SQL migration source committed
- backend/sql/migrations/003_create_5s_domain_schema.sql creates organizational units, evaluation areas, versioned question sets, questions, visit schedules, assessments, answer snapshots, and import-batch tracking. It is schema-only and has not been executed.
- backend/nestjs/scripts/import_5s_workbook.py validates the workbook and imports it using Windows Integrated Authentication via ODBC Driver 17. Dry-run is the default; database writes require --apply and an explicit typed database-name confirmation. It is idempotent for an identical workbook SHA-256. It is hard-restricted to ws-abolghandii-01/db5S and requires typing that exact target before writes. It preserves all seven incomplete schedule rows and stores historical question text/weight snapshots with assessment answers.
- The importer has not been run. No rows have been written to SQL Server by this migration work. The user must install openpyxl and pyodbc, run the dry-run, execute migration 003 manually in SSMS, then explicitly run the importer with --apply.

### First authenticated read API source committed
- GET /assessment-data?date=YYYY/MM/DD is registered in the NestJS application and protected by SessionAuthGuard.
- It returns the latest published question set per area and visit schedules active on the supplied Jalali date.
- This API has not been built or runtime-tested locally. The frontend has not yet been switched to it; the Google Sheets read path remains active until the SQL import and API tests are confirmed.

### Current verification and next work
- Workbook structural validation and score reconciliation were performed during source inspection.
- SQL DDL execution, importer dry-run on the user's machine, SQL import, NestJS build after the new module, API response tests, and frontend cutover are not yet verified.
- Next: user runs the importer in dry-run mode; inspect its output; then apply migration 003 and perform the approved import. After SQL row-count reconciliation and API tests, migrate the assessment page's question/schedule reads. Assessment writes, reports, and admin features remain later phases.
- Google Apps Script and Google Sheets must remain enabled until an explicit cutover decision.


## 19. Migration 003 execution and index-key correction (2026-12-06)

- The user executed `backend/sql/migrations/003_create_5s_domain_schema.sql` manually against local `db5S`. SQL Server displayed the warning that `UX_Assessments_ImportBatch_Group` could exceed the 1,700-byte nonclustered-index key limit. A subsequent read-only diagnostic confirmed that `dbo.Assessments`, `dbo.AssessmentImportBatches`, and the named index all exist; therefore, the migration was not fully rolled back.
- Root cause: the original unique index used `SourceImportBatchId` (16 bytes) and `SourceGroupKey NVARCHAR(1000)` (up to 2,000 bytes), for a maximum 2,016-byte key.
- Correction: define the unique key using `SourceImportBatchId`, `VisitDateJalali`, `EvaluationDateJalali`, `AuditorNameSnapshot`, `UnitId`, and `AreaId`. These are the exact grouping dimensions used by the importer, and their declared maximum key size is 444 bytes, below SQL Server's 1,700-byte limit. `SourceGroupKey` remains stored as the original grouping snapshot.
- Migration 003 is corrected for clean databases. New manual repair migration `backend/sql/migrations/004_fix_assessment_import_unique_index.sql` safely checks for duplicate assessment identities, then replaces the existing index inside a transaction. If duplicates exist, it throws before dropping the old index.
- **Current local database status:** migration 003 created the schema and oversized index. Migration 004 has not yet been executed. No workbook rows have been imported; do not run the importer with `--apply` until migration 004 succeeds and its index is verified.
- **Verification:** repository source review and the user's read-only object-existence diagnostic are complete. Migration 004 execution and post-repair index verification are pending.


## 20. SQL Server workbook import committed (2026-12-06)

This section supersedes the pending-import statements in sections 18 and 19.

- The user confirmed that manual migration `004_fix_assessment_import_unique_index.sql` completed successfully against local `ws-abolghandii-01/db5S`.
- The user verified that `UX_Assessments_ImportBatch_Group` exists, is unique (`is_unique = 1)), is enabled (`is_disabled = 0)), and has the expected filter: `SourceImportBatchId IS NOT NULL AND SourceGroupKey IS NOT NULL`.
- The user then ran `backend/nestjs/scripts/import_5s_workbook.py` with `--apply`. The importer reported **`Import committed`** and returned ImportBatchId `65d6edf6-df5d-4ec0-b689-6dbbe504ccf0`.
- The preceding validation output reported: 928 question rows across 29 question sets; 118 visit rows (7 without unit/area retained); 6,080 grade rows grouped into 190 assessments; 190 summary rows reconciled; all summary scores matched recalculation from details within 0.01.
- **Verification boundary:** the successful commit is user-reported. The importer output supplied so far does not include post-import SQL row counts, so the persisted counts have not yet been independently reconciled by read-only SQL queries. Do not claim row-count verification until those queries are run.
- The import does not import users from `5s-Users.xlsx`, does not disable Google Apps Script, and does not constitute application cutover. The frontend continues to use Google Sheets/Apps Script for assessment reads and writes until a separate, tested transition is approved.
- **Next:** perform read-only SQL reconciliation for this ImportBatchId (question sets/questions, visit schedules, assessment headers, and answer details), then build and test the NestJS assessment-data API against the imported database. Only after API response validation should the frontend read path be changed.


## 21. Assessment page read-path transition to SQL Server (2026-12-06)

- The user confirmed the local API test for `GET /assessment-data?date=1405/08/14`: HTTP 200, 928 questions, and 10 active visit schedules. This verifies the pre-transition API response against the imported local database for that test date.
- Updated `frontend/assets/js/5s_question.js` so the assessment page requests the current Jalali date from the authenticated NestJS `GET /assessment-data` endpoint with `credentials: "include"`. The frontend maps API question objects to the existing rendering structure and builds its allowed factory/area sets from the active visit rows.
- Removed the Google Sheets CSV read URLs and their fetch logic from the assessment page. The API now also returns the most recently imported visit-schedule row's start/end dates, ordered by the source workbook row number, preserving the previous page's use of the last populated schedule row for the assessment-date display and deadline check.
- Assessment submission remains unchanged and continues to POST to the existing Google Apps Script endpoint. Other legacy reports and administration paths remain unchanged. No Apps Script deployment was disabled and no production cutover occurred.
- **Required local verification:** download the latest `main` ZIP and replace the local project files while preserving `.env`; run `npm.cmd run build` and `npm.cmd run start:dev`; hard-refresh the frontend and test the current date's factories/areas/questions and one non-submitted navigation flow. Do not submit a live assessment until the user explicitly approves a write-path test.
- **Verification boundary:** repository source changes are committed. The earlier API test (928 questions/10 visits for 1405/08/14) predates the new `schedule` metadata property and does not verify the updated API build/runtime or the frontend integration. Browser integration is pending.
- **Security boundary:** the read API is protected by the existing SQL session guard. The legacy Apps Script assessment-write endpoint still does not validate that SQL session; this transition does not complete server-side authorization or close any SEC-001–SEC-009 finding.


## 22. Visiting-area page restored and updated (2026-12-06)

- The user restored `frontend/visiting_area.html` to the `main` branch. Its source is now present at the path already referenced by the administration dashboard iframe.
- Corrected the page's stale `./library/...` asset paths to the repository's actual local vendor locations under `frontend/assets/vendor/` for Yekan font CSS and JalaliDatePicker CSS/JavaScript. The referenced vendor files exist in the repository.
- Added the existing `frontend/assets/js/auth.js` client and changed page initialization to call `AuthClient.me()`. The page is displayed only when the current session is valid and `roleCode === 'ADMIN'`; unauthenticated users are redirected to the login page, and authenticated non-ADMIN users are redirected to the assessment page. Logout now revokes the SQL-backed session through `AuthClient.logout()`.
- Removed the page's use of localStorage for displayed identity and role checks. The user label is taken from the authenticated session response.
- **Important security limitation:** the visit-schedule form still posts to the existing Google Apps Script endpoint using the hidden-form/iframe mechanism. That legacy endpoint does not validate the SQL Server session or ADMIN role. The browser-side page gate is not server-side authorization and can be bypassed; this change does not secure the write endpoint and does not close SEC-001–SEC-009.
- **Verification:** GitHub source references and presence of all referenced local vendor files were checked. No browser runtime, datepicker interaction, iframe navigation, session-role test, or Apps Script submission was executed. Local browser verification remains required.

## 23. Stable ID-based identity rule (2026-12-07)

The user explicitly established this cross-project data-model rule:

- Every database table must have a stable, unique ID as its primary key.
- All relationships between tables must use primary-key/foreign-key IDs, not usernames, phone numbers, personal names, or other mutable/display fields.
- User ownership and assessment attribution must use the immutable user ID. Username/name snapshots may be kept for display or historical audit only.
- Changing a username or profile information must not break links to existing records or require transferring historical records to a new username.
- Legacy records whose owner cannot be mapped with certainty must remain unmapped until a verified mapping is provided; no guessed IDs or text-based identity inference is allowed.

This is an approved architecture rule. It is documentation-only at this stage; no SQL schema or application code was changed by recording it.


## Initial assessment submission proposal — 2026-12-07 (superseded)

The first proposal described corrections as retained revisions. The user subsequently clarified and confirmed the replacement rule recorded in **Assessment resubmission policy correction — 2026-12-07** below. That later rule is authoritative: matching submissions replace in place; a changed identity component creates a separate assessment.


## Assessment SQL write-path implementation — 2026-12-07

The first source implementation of assessment submission has now been added directly to `main`:

- `POST /assessments` is protected by `SessionAuthGuard`. Evaluator identity is derived only from the authenticated session's immutable `AppUsers.UserId`; the browser does not send an evaluator name, username, visit date, or evaluation date.
- The backend derives today's Jalali date using `Intl.DateTimeFormat` with the Persian calendar and IANA timezone `Asia/Tehran`. The same server-side date is used to load active schedules and to stamp each submission/revision.
- The frontend now loads question and schedule IDs from SQL Server and submits question IDs, scores, and comments to NestJS. The assessment page no longer posts assessment answers to its legacy Apps Script URL.
- The backend resolves the active schedule for the submitted UnitId/AreaId and derives the visit date from that schedule's start date. It checks the published question set, 32 unique answers, score range 0–5, and category weight totals of 20.
- Assessment header, score summaries, and all answer snapshots are written in one serializable SQL transaction. Re-submission for the same evaluator/unit/area/visit-start-date replaces the existing header and answer rows; it does not retain prior scores or create revision history. A different evaluator, unit, area, or visit-start-date creates a separate assessment.
- Migration `backend/sql/migrations/005_assessment_identity_and_revisions.sql` adds nullable evaluator ownership for legacy compatibility, self-referencing revision roots, answer-to-question IDs, score columns, foreign keys, and indexes. Legacy imported records remain unmapped; no name-based user mapping is attempted.

**User-reported verification (2026-12-07):** The user manually executed migration 005 successfully on local `ws-abolghandii-01/db5S` and verified all nine added columns, three active foreign keys, and four present/enabled indexes. After the latest replacement-policy source changes, the user ran `npm.cmd run build` successfully and `npm.cmd run test:assessment-date` with 2/2 tests passing. These are user-reported local results; they do not establish API runtime, SQL transaction, concurrency, or browser integration success.

**Remaining cutover boundary:** Assessment answer writes have been redirected in source to SQL Server, but other workflows (including visit-schedule management and reports) still use legacy Apps Script. No Apps Script deployment has been disabled. The user must not submit a real assessment until migration 005 is applied and the local build/integration checks are completed.

- The Tehran Jalali date formatter is shared by the read and write APIs in `src/common/tehran-date.util.ts`. Boundary test cases for Tehran midnight and Jalali New Year are included in `test/assessment-date.util.spec.ts`, with the `npm run test:assessment-date` script. These tests are committed but have not yet been executed in the user's backend environment.


## Assessment migration 005 — SQL Server batch compilation correction (2026-12-07)

- The user attempted to execute migration 005 and SQL Server returned error 207 (invalid column name) for `EvaluatorUserId`, `AssessmentRootId`, and `QuestionId` in the four new index definitions.
- The user then ran read-only diagnostics in the same database connection. Results: `@@TRANCOUNT = 0`, `XACT_STATE() = 0`, none of the migration 005 columns exist, none of its three foreign keys exist, and none of its four indexes exist. This confirms the failed migration left no partial schema changes and no open transaction.
- Root cause: SQL Server compiles the static `CREATE INDEX` statements in the batch before the preceding `ALTER TABLE ADD` statements make the new columns visible to that compilation.
- Correction committed: the four index-creation statements now execute through `sys.sp_executesql`, causing each index DDL statement to compile after the column additions. The existing transaction, idempotent existence checks, and foreign-key definitions are retained.
- **Verification update (2026-12-07):** The user subsequently reported that migration 005 executed successfully and verified its added columns, foreign keys, and indexes. The user also reported a successful backend build after the current replacement changes. API runtime, database integration, concurrency, rollback, and browser submission remain untested.


## Assessment resubmission policy correction — 2026-12-07

The user explicitly confirmed the authoritative repeat-submission rule:

- Logical identity is the authenticated `EvaluatorUserId` + `UnitId` + `AreaId` + active visit schedule `StartDateJalali`.
- When all four values match, a new submission **replaces** the existing assessment. The previous answer rows and any obsolete correction descendants are deleted, the existing assessment header is updated, and the 32 newly validated answer rows are inserted.
- Previous scores/answers for that same logical identity must not be retained as history. This is replacement, not revisioning or version history.
- If any identity component differs, create a separate assessment.
- Deletion, header update, and insertion must remain inside the same SERIALIZABLE SQL transaction. Any failure must roll back and preserve the pre-existing assessment unchanged.
- The evaluation date remains a server-derived Tehran Jalali date and is refreshed on each successful replacement; it is not part of the logical identity.
- An isolated synthetic fixture has been authorized and its setup/cleanup SQL scripts are committed under `backend/sql/test-fixtures/`. The fixture creates two evaluator accounts, two test units, three test areas, three published 32-question sets, and three broad-range test visit schedules. It is restricted in-script to machine `ws-abolghandii-01` and database `db5S`; it does not create assessment records. The user must generate and paste a local Argon2id test-password hash before manually executing the setup script.
- The fixture scripts have not been executed. Do not use real operational assessments as test fixtures. SQL integration verification remains blocked until the user runs the fixture and performs the documented tests.


## Isolated assessment replacement test fixture — 2026-12-07

- Added `backend/sql/test-fixtures/001_create_assessment_resubmission_fixture.sql` and `002_cleanup_assessment_resubmission_fixture.sql`.
- Setup is restricted to SQL Server machine `ws-abolghandii-01` and database `db5S`, checks migration 005 columns/foreign keys/index, requires an Argon2id password hash, and refuses to reuse existing test phone numbers or fixture markers.
- The fixture creates only synthetic test users, units, areas, question sets, questions, a dedicated import-batch marker, and active test schedules. It does not insert or modify operational assessments and does not import the users workbook.
- The cleanup script scopes deletion to the exact fixture batch/question sets and test users; it rolls back if assessment records outside the fixture are found.
- **Not executed:** the user must review the SQL, generate a temporary local Argon2id hash, execute the setup script manually, and share the output. Then test same-key replacement and different evaluator/unit/area/visit-date identities through the NestJS API. Finally run the cleanup script.
- **Local verification reported by user:** `npm.cmd run build` succeeded and `npm.cmd run test:assessment-date` passed 2/2 tests after the latest service/frontend changes. No API/SQL integration or browser test has yet been reported.


## Visit schedule SQL migration — source implementation added (2026-12-07)

- Added manual migration 006 to group existing visit rows by exact Jalali start/end date pair, preserve child VisitScheduleId values, add soft-active state, create an audit table, and add nullable Assessments.VisitScheduleId with a foreign key.
- Legacy assessments are deliberately left unmapped (VisitScheduleId NULL); no text/date-based assessment-to-schedule inference is performed.
- Added authenticated ADMIN-only NestJS endpoints for schedule catalog, listing, creation, and editing. Create and date-changing edits use SERIALIZABLE transactions plus a transaction-owned SQL application lock and a global inclusive overlap check.
- Exact legacy date pairs form one editable group. Existing overlapping legacy groups remain in the list. An edit that changes a group's date range is rejected if it overlaps any other active group. An area-only edit leaves the existing legacy date conflict unchanged and does not create a new date interval.
- Schedule child rows are soft-deactivated when removed; existing child IDs are retained. New rows use database IDs and nullable import metadata.
- The visiting-area page source now reads and writes through NestJS rather than Google Sheets CSV / Apps Script. Existing Apps Script source and deployments have not been disabled.
- Assessment data reads now filter inactive schedules. New assessment writes store the selected VisitScheduleId FK; editing a schedule does not update assessment date snapshots, assessment headers, or answer snapshots.
- Workbook inspection: 118 visiting-area rows collapse to 24 exact start/end date groups. The workbook contains legacy overlaps, including 1405/02/08–1405/06/01 overlapping 1405/02/22–1405/03/01, and 1405/07/22–1405/07/27 overlapping 1405/07/25–1405/07/27. Existing overlaps are retained and are not automatically repaired.
- **Not tested:** migration execution, SQL schema compatibility on db5S, NestJS compilation/runtime, API integration, concurrent write behavior, browser behavior, and end-to-end schedule/assessment history. The user must review and manually execute migration 006 before testing the new endpoints. No Google Apps Script deployment was changed.


## 15. Migration 006 SQL Server batch-compilation correction (2026-12-07)

- The first user execution of `006_visit_schedule_groups_and_assessment_fk.sql` reported SQL Server error 207 for newly-added columns `VisitGroupId`, `IsActive`, and `VisitScheduleId`.
- Root cause in source: SQL Server compiled statements in the same batch before the preceding `ALTER TABLE ... ADD` statements made those new columns available to later statements in that batch.
- The migration was corrected to execute statements that reference those newly-added columns through `sys.sp_executesql`, so they are compiled after the schema changes execute. This retains the single-batch transaction boundary; no `GO` separators were introduced.
- The correction is source-level only. The user must inspect the current database state and run the corrected migration only after confirming the prior attempt did not leave an open transaction or partial schema changes. Do not claim migration success until the user supplies successful execution and verification output.



## 16. Migration 006 GROUP BY correction (2026-12-07)

- The user's next manual execution reported SQL Server error 8120 in the legacy date-pair grouping INSERT: the outer SELECT applied MAX/MIN to values already aggregated by the inner query, while selecting the date columns without an outer GROUP BY.
- Corrected the outer SELECT to project the four already-aggregated columns directly from the inner grouped result. Grouping remains exactly by `StartDateJalali + EndDateJalali`; no legacy rows or assessment mappings are changed by this source correction.
- **Verification boundary:** committed source correction only. The user must verify transaction/database state and rerun the corrected migration; do not claim SQL migration success until confirmed.


## Authenticated page identity and latest active visit date (2026-12-08)

- The assessment-data response now includes each active schedule group's server-side `CreatedAtUtc` and `VisitGroupId`. The assessment page displays the end date of the most recently registered currently active visit group immediately after data loading, without requiring unit/area selection. Registration timestamp is the primary ordering key; group ID is the deterministic tie-breaker.
- When an area has more than one active schedule row, assessment selection uses that area's most recently registered active group.
- The personal report, factory report, area report, and administration pages now load the shared `auth.js` client and obtain the displayed user and UI role from `GET /auth/me`; the assessment page already used this source. These pages redirect to login when the session is invalid. The administration page also checks the server-returned ADMIN role before loading its initial iframe.
- The personal report continues to read its report rows from the existing Apps Script endpoint. Its user filter is populated from the authenticated session, but the Apps Script endpoint still accepts a caller-supplied name and is not session-authorized.
- **Verification boundary:** source changes only. Browser behavior, API response serialization of `CreatedAtUtc`, multiple-active-group ordering, and report ownership enforcement have not been independently tested in this update.


## SQL-backed reports and administrator-managed users (2026-12-08)

- Added authenticated NestJS report endpoints. Personal assessments are filtered only by the authenticated session's immutable `EvaluatorUserId`; legacy imported assessments without that owner ID are excluded from personal reports.
- Unit and area reports query SQL Server. Their score expressions fall back to legacy score columns when the newer score columns are null, preserving imported assessment reporting.
- Added ADMIN-only user list, role list, and account creation endpoints. Roles are read dynamically from `dbo.AppRoles`; role creation remains a database-administration task. Passwords are hashed with Argon2id.
- Added migration 007 for auditing administrator-created users. It must be manually applied before the user-creation endpoint can succeed.
- Added an administrator user-management page. Public self-registration is disabled. The inspected personal, factory-wide, and unit/area report frontends no longer read report data from Google Sheets or Apps Script.
- **Verification boundary:** source changes only. No local NestJS build, API/SQL integration test, browser test, or user acceptance test has been run. Migration 007 is not executed. Other Google Sheets dependencies may remain elsewhere in the repository.
