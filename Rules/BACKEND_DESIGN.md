# 5S Backend Architecture Design

**Status:** Initial SQL domain schema and workbook import committed on local development database (user-reported); read-only row-count reconciliation and assessment API verification pending  
**Date:** 2026-12-06  
**Target database:** Microsoft SQL Server (user-confirmed)  
**Repository development branch:** `main` (user instruction: all project changes are committed directly to `main`)

## 1. Purpose and boundaries

This document defines the backend responsibilities and data-domain requirements for migrating the 5S application from Google Apps Script/Google Sheets to a SQL Server-backed service.

This is a logical design for a NestJS backend. Node.js and NestJS are confirmed by the user. The development setup is local Frontend delivery through VS Code Live Server, with the NestJS API running as a separate Node.js process. The target production environment is Windows Server with IIS; IIS will serve/proxy HTTP(S) traffic and forward API requests to the NestJS process. SQL Server will also be installed locally on the developer's computer for the development environment. Exact IIS reverse-proxy configuration, process supervision, Windows-integrated connection identity/permissions and connection settings, remaining application table DDL, and deployed API URLs remain unconfirmed. The initial user/role DDL is present in the repository and the user reported executing it in `db5S`. A first NestJS scaffold is committed directly to `main`; the user has verified the local build, startup, SQL connectivity, and database-backed health endpoint. The user clarified that development SQL Server access will use Windows Authentication; a separate SQL Login is not required for local development. The Windows account running the NestJS process must be granted the required database permissions. Production service identity and permissions remain to be confirmed. The development database `db5S` was reported successfully created on the local SQL Server instance. The development SQL Server is Microsoft SQL Server 2022 RTM, Standard Edition, 64-bit, version `16.0.1000.6`, installed on Windows 10 Enterprise computer `ws-abolghandii-01`. It uses the default instance (`SERVERPROPERTY('InstanceName')` returned `NULL`); use `ws-abolghandii-01` as the server/instance connection name.

The existing Google Apps Script services remain the current backend until migration and cutover are explicitly approved. Do not combine or rename the existing Apps Script handlers: deployment/project boundaries are not documented.

## 2. Target logical architecture

### Development environment (confirmed)

- Serve the existing frontend locally with VS Code Live Server.
- Run the NestJS backend separately as a Node.js development process.
- The browser calls the backend API on its development address; configure NestJS CORS to allow only the actual Live Server origin used locally.
- Live Server serves static frontend files only; it does not host or execute the NestJS backend.

### Production environment (confirmed target)

- Deploy to Windows Server with IIS.
- IIS handles the frontend web site and acts as a reverse proxy for API requests to the NestJS service.
- NestJS remains a separate Node.js process/service; IIS does not execute NestJS itself.
- Exact URL layout, IIS modules/rules, process supervision, TLS termination, and service account permissions require implementation-time confirmation.


```text
Browser Frontend (HTML / CSS / JavaScript)
                 |
             HTTPS / REST
                 |
       Server-side Backend API
       |        |        |       |
     Auth    5S Domain  Reports  Audit
       |        |        |       |
       +--------+--------+-------+
                 |
             SQL Server
```

- The browser communicates only with the backend API.
- In local development, NestJS connects to SQL Server using Windows Integrated Authentication under the Windows identity running the Node.js process; do not embed SQL usernames or passwords in application configuration.
- SQL Server credentials and database connectivity remain server-side.
- Every protected operation is authenticated and authorized by the backend.
- The backend owns validation, score calculation, transaction boundaries, revision creation, and audit events.
- Notifications are an external integration; they must not determine whether an assessment transaction is committed.

## 3. Backend responsibility modules

1. **Authentication and user management:** registration, login, logout, current-user context, password hashing, account status, and profile data.
2. **Authorization:** server-side roles and permissions; never trust the browser's `localStorage.access`.
3. **Organizational structure:** main unit and evaluated area, with stable identifiers rather than display-name joins.
4. **Question bank:** location-specific questions, S1–S5 category, question number, text, weight, publication/version history, and authorized maintenance by System Administrator and 5S Manager.
5. **Visit scheduling:** visit start/end dates, main unit, area, creator/admin, and creation timestamp.
6. **Assessment:** assessment header, immutable question/weight snapshot, answers, comments, calculated category scores and total, and submission state.
7. **Assessment revisions:** corrections create a new revision linked to the prior/original assessment; never overwrite or delete the original.
8. **Reports:** personal report, unit/area reports, category breakdowns, date filtering, and aggregate statistics.
9. **Audit:** record actor, action, target, timestamp, and relevant before/after metadata for security-sensitive and administrative operations.
10. **Notifications:** queue and deliver messages independently from the core assessment transaction; secrets must be kept out of source control.

## 4. Confirmed business rules

- Every evaluated location has 32 questions in total, distributed across S1–S5.
- Each S category has a maximum contribution of 20 points; total assessment maximum is 100.
- The question weights within each S category sum to 20 for the applicable location/question set.
- Each answer score is an integer from 0 through 5.
- Question contribution = `weight × score ÷ 5`.
- Category score = sum of its question contributions; total score = sum of S1–S5.
- Each assessment must retain the exact question-bank version and weights used at submission.
- Historical assessments and their answers must remain unchanged after later question-bank edits.
- A correction is stored as a separate linked revision.

## 5. Source-data mapping discovered

### Current Google Sheets / workbook mapping

| Source sheet | Observed fields | Logical destination |
|---|---|---|
| `Users` (`5s-Users.xlsx`, separately supplied) | Historical inspection only: `نام`, `نام خانوادگی`, `شماره همراه`, `رمز عبور`, `تاریخ ثبت نام`, `سطح دسترسی` | User import explicitly canceled; do not seed `dbo.AppUsers` from this workbook |
| `question` | Main unit, area, question number, category, question text, weight | Question bank and versioned question sets |
| `visiting area` | Start date, end date, main unit, area, Admin, registration timestamp | Visit schedules |
| `grade` | Visit date, evaluation date, auditor, main unit, area, question number, category, question text, weight, score, comment, calculated contribution column | Assessment headers and answer details |
| `sum_grade` | Visit date, evaluation date, user, main unit, area, S1–S5, total | Assessment result projection/reporting; reconcile against detailed answers |

### Supplied workbook profile (5S-Question.xlsx)

The workbook was inspected on 2026-12-05. Counts below are non-header data records, based on populated business columns:

- `question`: 928 rows, representing 29 distinct main-unit/area pairs; every pair has 32 questions.
- In each inspected 32-question set, category distribution is S1=6, S2=8, S3=6, S4=6, S5=6; each category's weights sum to 20.
- `grade`: 6,080 detail rows.
- `sum_grade`: 190 summary rows.
- `visiting area`: 111 populated records.
- The `5S-Question.xlsx` workbook does not contain a `Users` sheet; user data was separately supplied in `5s-Users.xlsx` and inspected.
- The user workbook was inspected and found to contain 13 records. Eight password cells were numeric; leading-zero loss could not be ruled out. The user subsequently canceled importing users from this workbook. Do not run the retained user-import utility or use this workbook for authentication/seed data unless the user renews approval.
- Eleven phone cells are numeric 10-digit values. The source frontend requires 11 digits beginning `09`; the migration utility only prefixes the zero when the explicit command-line option is provided. Two phone cells are already text values.
- Blank access values are explicitly mapped to `Evaluator` by user confirmation. The other two records are `Admin`.
- The workbook has additional mostly empty columns. Import only verified business fields; do not infer meaning from blank headers or formula columns.

These counts describe the supplied workbook only; they do not prove that it is the complete or latest production dataset.

## 6. API capability groups (resource-level proposal)

The eventual API should expose capability groups for:
- authentication and current user;
- users, roles, and permissions;
- organizational units and evaluated areas;
- question sets and published question versions;
- visit schedules;
- assessment creation, answer submission, retrieval, and revision;
- personal and administrative reports;
- audit events.

Initial authentication routes are implemented as `POST /auth/login`, `GET /auth/me`, and `POST /auth/logout`. Login payload is `{ phoneNumber, password }`. The session token is opaque and stored only as a SHA-256 digest in `dbo.AppSessions`; the browser receives an HttpOnly, SameSite=Strict session cookie. These endpoints are an initial authentication slice, not a complete authorization system.

## 7. Transaction and data-integrity requirements

- Assessment submission must be atomic: header, answers, score results, and audit event either commit together or fail together.
- Validate the complete request before writing: ownership/permission, location, active question version, exactly the applicable 32 questions, allowed score range, category membership, and weight totals.
- Calculate scores on the server. Do not accept client-calculated totals as authoritative.
- Prevent duplicate submissions using a confirmed business/idempotency key. The current legacy replacement key and desired repeat-assessment behavior must be reviewed before defining uniqueness.
- A revision must reference the assessment it corrects and preserve its own question snapshot and answers.
- Reports should derive from authoritative assessment records; any stored summary must be reconciled with detailed answers.
- Use database constraints and transactions after the final SQL model is approved.

## 8. Security requirements

- Use a vetted password-hashing algorithm with unique salts; define a safe existing-account migration/reset process.
- Never store or return plaintext passwords.
- Enforce authorization on every protected API request, including report ownership and question maintenance.
- Treat all client input and imported spreadsheet values as untrusted; validate types, lengths, ranges, and payload size server-side.
- Apply login and sensitive-operation rate limiting. The user deferred login rate limiting for now; failed-attempt throttling is not implemented and SEC-008 remains OPEN.
- Use secure session/token handling appropriate to the confirmed hosting topology. The initial implementation uses a 32-byte random opaque token, stores only its SHA-256 digest in SQL Server, and sends the token in an HttpOnly, SameSite=Strict cookie without Max-Age/Expires; Secure is enabled in production. Logout revokes the database session. No inactivity timeout or automatic server-side expiry is configured. Browser session-restore may restore session cookies after restart, so browser closure cannot force a fresh login in every browser configuration.
- Restrict CORS to confirmed frontend origins; CORS is not an access-control mechanism.
- Avoid unsafe HTML rendering; use safe text output/encoding.
- Keep secrets in an appropriate server-side secret store, not Git.
- Audit authentication, permission changes, question-bank publication, assessment submission/revision, and administrative actions.
- Existing SEC-001 through SEC-009 findings remain open until evidence-based verification is recorded. Do not rotate the exposed Telegram/Bale credentials without renewed user authorization.

## 9. Migration and cutover plan

1. Confirm all source spreadsheets, sheet headers, data owners, Apps Script project/deployment boundaries, and source completeness.
2. Export a read-only migration snapshot and record source row counts/checksums.
3. Implement scoped SQL DDL and migration utilities only for confirmed domains. The initial `AppUsers`/`AppRoles` schema is present and the user reported executing it. User import from `5s-Users.xlsx` is canceled; do not run the retained import utility.
4. Import into staging tables; normalize values without discarding original source values needed for traceability.
5. Reconcile users, question sets, visits, detailed assessment rows, and summaries. Investigate duplicate/missing records.
6. Recalculate every assessment from detailed answers and its historical question/weight snapshot; compare with legacy summary values and document discrepancies.
7. Test authentication, authorization, score rules, revision preservation, reporting, concurrency, rate limiting, and audit.
8. Run a controlled pilot and obtain explicit cutover approval.
9. Keep the legacy source intact during the agreed rollback window. Define write-freeze, delta migration, rollback trigger, and data reconciliation before production cutover.
10. Disable/retire legacy endpoints only after explicit approval and verified migration.

## 10. Blocking decisions before implementation

The following must be confirmed; do not infer them:

1. **IIS deployment details:** exact site/domain and URL layout, reverse-proxy mechanism/modules, NestJS process supervision, TLS termination, and service identity/permissions.
2. **Local SQL Server details:** Windows Authentication is confirmed for local development; no separate SQL Login is needed for this setup. Grant the Windows account running NestJS only the required permissions on `db5S`. Production service identity/permissions and remaining connection settings are not yet confirmed. The user reported that `db5S` was successfully created. Confirmed environment: Microsoft SQL Server 2022 RTM Standard Edition, 64-bit, version `16.0.1000.6`, on Windows 10 Enterprise computer `ws-abolghandii-01`; default instance; server name `ws-abolghandii-01`. Do not put credentials in this document or Git.
3. **User migration:** import from `5s-Users.xlsx` is canceled by the user. Do not import those accounts unless approval is renewed. The exact role permission matrix remains open.
4. **Authorization model:** current role names, permission matrix, and who may administer users, visits, questions, assessments, corrections, and reports.
5. **Assessment identity/repeat policy:** whether the same user may submit more than one assessment for the same visit and location, and how concurrent/repeated submissions are distinguished.
6. **Date contract:** storage convention/time zone for timestamps and whether Jalali dates are display-only or must also be retained as source values.
7. **Notifications:** whether Telegram/Bale notifications remain in scope for the replacement backend and which authorized configuration mechanism will be used.

## 11. NestJS foundation committed to main

The following initial scaffold is now present under `backend/nestjs/`:

- NestJS 11 application bootstrap and TypeScript configuration.
- SQL Server connection pool using `mssql/msnodesqlv8` and Windows Integrated Authentication.
- Local ODBC driver configuration: `ODBC Driver 17 for SQL Server`.
- Database-backed `GET /health` diagnostic endpoint.
- Explicit-origin CORS, Helmet, and global DTO validation defaults.
- `.env.example` and `.gitignore` for local configuration and secret exclusion.

This is the initial backend foundation. The one-time ADMIN bootstrap source has been executed successfully by the user against local `db5S`. Initial login/session endpoints are source-committed, but the session-table migration is manual and has not been executed. Domain authorization guards, the full role/permission matrix, and 5S domain APIs are not implemented. The user has verified the existing local SQL health endpoint; the new authentication code has not yet been locally built or runtime-tested.

## 12. Verification status

- Repository and supplied workbooks (`5S-Question.xlsx`, `5s-Users.xlsx`) source inspection: performed.
- Logical architecture and migration requirements: documented as a proposal.
- Initial user/role DDL: user-reported as executed; independent database inspection not performed. The complete application schema is not created.
- NestJS backend foundation: committed directly to `main`; local installation, build, and SQL connectivity are not yet tested.
- Initial ADMIN bootstrap: user-confirmed successful execution against local `db5S`.
- Initial login/session API: source-committed; SQL migration and local runtime verification pending.
- Full role permission guards and 5S domain APIs: not implemented.
- SQL connectivity, authentication, integration, browser, migration, and production tests: not performed.
- No live deployment or cutover has been performed.


## 13. Local SQL connectivity diagnostic (2026-12-05)

- User-reported direct PowerShell ODBC test to `db5S` succeeded using Windows Integrated Authentication, `Encrypt=Yes`, and `TrustServerCertificate=Yes`.
- User-reported standalone Node.js test using `mssql/msnodesqlv8@6.3.0` and an explicit ODBC connection string succeeded.
- The previous NestJS structured configuration failed with ODBC error `-2146893019`, despite the direct connection-string test succeeding.
- The NestJS database service was updated on `main` to construct and pass an explicit ODBC connection string. The user pulled this update, built and started NestJS successfully, and confirmed `GET /health` returned `{ "status": "ok", "database": "connected" }`. Local NestJS-to-SQL Server connectivity is verified.
- `DB_TRUST_SERVER_CERTIFICATE=true` is a local-development workaround only. Production must validate a trusted SQL Server certificate.


## 14. Local NestJS-to-SQL Server connection verified (2026-12-05)

The user confirmed that after pulling the explicit ODBC connection-string implementation from `main`, the NestJS build and development server started successfully. The database-backed endpoint `GET http://127.0.0.1:3000/health` returned `{ "status": "ok", "database": "connected" }`. This verifies local development connectivity to `db5S` through Windows Integrated Authentication. It does not verify production service identity, production certificate trust, IIS reverse proxy, authentication/authorization, or the remaining 5S domain APIs.

## 15. Confirmed authentication behavior and initial ADMIN bootstrap (2026-12-05)

User-confirmed authentication behavior:

- Login username is the user's mobile number.
- Mobile number format is exactly 11 ASCII digits: `09XXXXXXXXX`.
- Minimum password length is 8 characters.
- Closing the browser requires fresh username/password entry.
- Inactivity alone must not expire an authenticated session.
- The session technology and storage mechanism remain undecided; implement only after the design is explicitly settled.

The initial ADMIN bootstrap source is now committed at `backend/nestjs/scripts/bootstrap-admin.cjs`. It collects the administrator's profile interactively, reads the password without echoing it, confirms it, hashes it with Argon2id, and inserts the first ADMIN through the existing Windows Integrated Authentication SQL connection. The operation uses a serializable SQL transaction and a transaction-owned exclusive `sp_getapplock`; it checks for an existing ADMIN while holding the lock and refuses repeat bootstrap attempts. It uses parameterized SQL for the insert. It does not import workbook users or execute migrations. The CLI refuses any target other than the confirmed local development server/database and requires the operator to type `db5S` as an additional target confirmation.

The CLI is source-committed but **not yet locally installed, built, or executed**. No account creation or SQL write has been performed by this change. Local build/runtime verification remains with the user.


## 16. Initial authentication and session implementation (2026-12-05)

### Routes

- `POST /auth/login` — accepts `phoneNumber` and `password`; validates the mobile-number format and minimum password length; verifies Argon2id and rejects inactive users.
- `GET /auth/me` — returns the current authenticated user's basic profile.
- `POST /auth/logout` — revokes the current server-side session and clears the browser cookie.

### Session model

- The API generates a cryptographically random 32-byte opaque token at login.
- The raw token is sent only in the `5s.sid` cookie; only a SHA-256 digest is stored in SQL Server.
- Cookie flags: HttpOnly, SameSite=Strict, no Max-Age/Expires, and Secure in production.
- Credentialed CORS is restricted to configured explicit frontend origins. Login/logout additionally require an exact allowed Origin header.
- Session records are stored in `dbo.AppSessions`; a session is rejected when revoked or when its user is inactive.
- There is no inactivity timeout or automatic server-side expiry. Browser session-restore functionality may restore session cookies after a browser restart; explicit logout guarantees server-side revocation.
- Frontend requests must use `credentials: 'include'`. Frontend integration is not yet implemented.

### Database and deferred controls

- Manual migration: `backend/sql/migrations/002_create_app_sessions.sql`. It has not been executed; review and apply it manually to local development `db5S` before testing these endpoints.
- The user declined login rate limiting for now. Failed-attempt throttling is intentionally deferred; SEC-008 remains OPEN.
- The initial API does not yet provide the complete role/permission authorization model or 5S domain endpoints.

### Verification

The source has been committed directly to `main`. Authentication build, SQL migration execution, endpoint tests, browser cookie tests, CSRF testing, and production HTTPS/IIS verification have not been performed. Do not describe authentication as runtime-verified until these checks are completed.

## 11. Workbook validation and first SQL implementation slice (2026-12-06)

The user confirmed that 5S-Question.xlsx is the complete/latest source workbook and authorized it as the migration basis. A fresh inspection of the supplied workbook found:

| Sheet | Data rows | Validation result |
|---|---:|---|
| question | 928 | 29 unit/area pairs; 32 unique questions per pair; S1–S5 weights total 20 in every category |
| visiting area | 118 | 111 complete unit/area rows and 7 date-only rows; all 118 are retained by the importer |
| grade | 6,080 | 190 groups, each with 32 unique question numbers; scores are in 0–5 |
| sum_grade | 190 | All 190 summaries reconcile against detailed answers within 0.01 |

One question set, میدا / آزمایشگاه متالورژی, has category counts S1=6, S2=6, S3=6, S4=6, S5=8 rather than the common distribution. Its 32-question count and every category's weight total of 20 are valid. The importer validates the confirmed totals and does not rewrite the distribution.

Seven visit rows have start/end dates but no unit, area, administrator, or registration timestamp. The import model retains them with null unit/area; it does not infer that they are global schedules. The current read API excludes these unassigned rows from active area schedules, matching the prior frontend's effective behavior.

Historical grade records are grouped by visit date, evaluation date, auditor name, unit, and area. Their question text and weights are stored on each answer as immutable snapshots. Historical auditor names remain plain-text snapshots; they are not mapped to AppUsers because legacy user import was canceled. The legacy sum_grade values are preserved on the assessment header for reconciliation.

### Committed implementation

- backend/sql/migrations/003_create_5s_domain_schema.sql: schema-only DDL for import batches, organizational units, areas, question-set versions, questions, visit schedules, assessments, and answer snapshots.
- backend/nestjs/scripts/import_5s_workbook.py: opt-in importer using openpyxl and pyodbc. It validates source headers, counts, dates, score ranges, question-set structure, detail/summary key equality, and score reconciliation. Default is dry-run. --apply is required for writes, the importer is hard-restricted to the confirmed local target ws-abolghandii-01/db5S, and the operator must type that exact target. Identical source files are detected by SHA-256 and not imported twice.
- backend/nestjs/src/assessment-data/: authenticated read API. GET /assessment-data?date=YYYY/MM/DD returns the latest published question set for each area and schedules active on that Jalali date. The route is protected by SessionAuthGuard.
- backend/nestjs/src/app.module.ts: registers the new module.

### Not yet performed

No migration 003 execution, workbook import, database write, NestJS build after this change, API runtime test, or frontend data-source switch has been performed. The frontend continues to use Google Sheets/Apps Script. The importer does not import users and does not disable or modify Google Apps Script. Proceed only after the user runs the dry-run and reviews its counts.


## 12. Assessment import uniqueness index correction (2026-12-06)

The initial migration 003 index attempted to enforce uniqueness on `(SourceImportBatchId, SourceGroupKey)`, where `SourceGroupKey` is `NVARCHAR(1000)`. This can produce a 2,016-byte key and exceeds SQL Server 2022's 1,700-byte nonclustered-index key limit.

The corrected unique index uses the actual assessment grouping dimensions already used by the importer:
`(SourceImportBatchId, VisitDateJalali, EvaluationDateJalali, AuditorNameSnapshot, UnitId, AreaId)`.
The declared maximum key width is 444 bytes. `SourceGroupKey` remains available as a source snapshot, but is no longer part of the index key. Migration 003 contains the corrected definition for fresh databases; databases where migration 003 was already applied must run manual migration 004, which checks for duplicate identities and replaces the index transactionally. Do not execute the workbook importer with `--apply` until migration 004 has been applied and verified on the target database.


## 14. SQL Server domain schema and workbook import execution (2026-12-06)

- The user confirmed that migrations `003_create_5s_domain_schema.sql` and `004_fix_assessment_import_unique_index.sql` were executed manually against local `ws-abolghandii-01/db5S`.
- The user verified the corrected filtered unique index `UX_Assessments_ImportBatch_Group`: unique and enabled, filtered to rows where `SourceImportBatchId` and `SourceGroupKey` are non-null.
- The user ran the workbook importer with `--apply`; it reported `Import committed` with ImportBatchId `65d6edf6-df5d-4ec0-b689-6dbbe504ccf0`.
- Workbook validation before commit reported 928 question rows across 29 sets, 118 visit rows (including 7 incomplete rows retained), 6,080 answer rows across 190 assessments, and 190 reconciled summary rows. The score reconciliation tolerance was 0.01.
- These are user-reported execution results. No post-import SQL count query or independent database inspection has yet been supplied. Persisted row counts and batch-level completeness remain to be verified.
- User import from `5s-Users.xlsx` remains canceled. Google Apps Script/Google Sheets remains active; no cutover or production deployment has occurred.
- Next: verify persisted rows by ImportBatchId using read-only SQL, then build/test the authenticated `GET /assessment-data?date=YYYY/MM/DD` API against the imported data. Frontend data-source changes remain blocked until API results are verified.

## 14. Stable identifiers and relational integrity

- Every entity table must have a stable, unique primary-key ID.
- All inter-table relationships must be based on primary-key/foreign-key IDs, never on mutable attributes such as username, mobile number, person's name, unit/area title, or other display text.
- New assessment records must reference the authenticated account through its immutable database user ID. Username and name snapshots are descriptive/audit fields only and must not be used to identify the evaluator or join records.
- Updating a username or profile attribute must not require migrating, relinking, or rewriting the user's historical records; the stable ID preserves those relationships.
- Enforce relationships with SQL Server foreign keys and suitable indexes. Do not rely on application-side text matching as a substitute for relational constraints.
- For legacy records where the owning entity cannot be established reliably, keep the foreign key nullable/unmapped until an explicit, verified mapping is supplied. Never manufacture an ID or infer a mapping from a potentially mutable text value.


## Assessment submission date — authoritative timezone

The backend, not the browser, owns the evaluation timestamp/date. For every initial assessment submission and every correction revision, NestJS must obtain the current instant and derive `EvaluationDateJalali` using the Persian calendar and the IANA timezone `Asia/Tehran`. Store the resulting Jalali date in `YYYY/MM/DD` with ASCII digits. Do not trust a client-provided evaluation date or rely on the operating-system timezone of either the API host or SQL Server. Recompute the date for each revision. This field is distinct from `VisitDateJalali`, which is the start date of the applicable visit-schedule window and participates in the logical assessment identity. Include automated tests for Tehran midnight and Jalali calendar boundaries.


## Assessment submission API — initial source implementation (2026-12-07)

- `GET /assessment-data` is session-protected and derives the current Jalali date on the server in `Asia/Tehran`. It returns stable UnitId, AreaId, QuestionSetId, QuestionId and VisitScheduleId values with the display labels.
- `POST /assessments` is session-protected. Request contract: `{ unitId, areaId, answers: [{ questionId, score, comment }] }`. The request intentionally contains no evaluator ID, visit date, or evaluation date; the server derives these from the authenticated user, the active schedule, and the Tehran clock.
- The active visit schedule is resolved by UnitId/AreaId and the current Tehran Jalali date. Its StartDateJalali is the logical visit-date key.
- The service validates the published 32-question set and each category's weight sum (20), calculates S1–S5 and total scores server-side, and persists the header plus answer snapshots in one SERIALIZABLE transaction.
- Revision root identity: EvaluatorUserId + UnitId + AreaId + VisitDateJalali. First submission creates revision 1; each subsequent submission for that root creates the next revision, links CorrectsAssessmentId to the immediately preceding revision, and retains all earlier answer rows. A different schedule start date creates another root.
- Manual migration 005 is required before running the new API against the database. It leaves EvaluatorUserId nullable for historical imported assessments and does not infer owners from AuditorNameSnapshot.
- **Implementation caveat:** the source implementation is not yet locally built or integration-tested. Confirm the migration, SQL locking/index behavior, API payload and timezone boundaries before any live submission. The frontend source no longer sends assessment answers to Apps Script, but visit-schedule administration and reporting remain on legacy workflows.
