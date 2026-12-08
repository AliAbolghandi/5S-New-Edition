# 5S Security Changelog

**Last reviewed:** 2026-12-06  
**Scope:** Static review of tracked repository source and user-confirmed project decisions. No live penetration test, Apps Script permission audit, Google Sheet sharing audit, or production configuration audit has been performed.

## Status definitions

- **OPEN:** Finding is present in the inspected source and has not been verified as mitigated.
- **IN PROGRESS:** A remediation is being implemented but has not been verified complete.
- **VERIFIED FIXED:** The change and its relevant behavior have been checked with evidence. A code edit alone is not sufficient.

## Open findings

### SEC-001 — Bot credentials committed in source

- **Severity:** Critical
- **Status:** OPEN
- **Evidence:** `backend/google-apps-script/code_5s_Question.gs` contains hard-coded Telegram and Bale bot credential values in source.
- **Risk:** Anyone able to read the repository can retrieve these credentials and potentially use the associated bots.
- **User decision (2026-12-05):** The user explicitly instructed that these bot credentials do not need to be revoked or replaced. Do not revoke or rotate them without renewed user authorization.
- **Security assessment:** This user decision is not a technical mitigation and does not prove that the credentials are safe. The finding remains OPEN. Do not describe the exposure as resolved.
- **Required follow-up:** Revisit the risk and agree on an authorized remediation path. Never copy credential values into documentation, logs, issues, or responses.
- **Verification:** Not performed. No provider-side credential status or repository-history audit was performed in this update.

### SEC-002 — Plaintext password storage and comparison

- **Severity:** Critical
- **Status:** OPEN
- **Evidence:** `code_5s_user.gs` appends the submitted password directly to the `Users` sheet and compares the submitted value directly with the stored value during login.
- **Risk:** A spreadsheet disclosure or privileged access exposes reusable user passwords.
- **Required action:** Design a migration to a vetted password-hashing algorithm with unique salts and appropriate work factors. Do not implement a custom cryptographic scheme. Plan how existing accounts will be migrated or forced to reset passwords.
- **Target architecture note:** The user has selected SQL Server as the target database. Password hashing and authentication must be implemented in the server-side backend, not in browser code or by storing plaintext in SQL Server.
- **Migration evidence (2026-12-05):** The separately supplied `5s-Users.xlsx` contains 13 user records; eight password cells are numeric Excel cells. Their original leading-zero state cannot be established from the workbook. The migration utility on `feature/user-auth-schema-migration` rejects numeric/blank password cells and does not import them. This is a safeguard, not a remediation of the current Apps Script plaintext-password exposure.
- **Verification:** Not performed. Confirm no plaintext passwords are stored or returned, and test registration, login, reset/migration, and incorrect-password behavior.

### SEC-003 — Client-side identity and role data are trusted by the UI

- **Severity:** High
- **Status:** OPEN
- **Evidence:** Frontend scripts read and write `name`, `family`, `phone`, and `access` in `localStorage`. UI logic uses the stored `access` value to show administrative navigation. The reviewed login response in `code_5s_user.gs` returns name, family, and phone, but does not visibly return an `access` field.
- **Risk:** Browser storage can be edited by the user and is not proof of identity or authorization. UI-only role checks can be bypassed.
- **Required action:** Implement server-enforced identity and permission checks for every protected read/write operation. Define the authoritative role source and session/token lifecycle before changing the client.
- **Target architecture note:** The authoritative identity and permission checks must reside in the SQL Server-backed API. The browser's `access` value must not be authoritative.
- **Verification:** Not performed. Attempt protected operations with modified localStorage and without a valid authenticated session; the server must reject unauthorized requests.

### SEC-004 — Report endpoint accepts caller-supplied user identity

- **Severity:** High
- **Status:** OPEN
- **Evidence:** `PersonalReport.gs` accepts a `user` query parameter and filters report rows using that value. No authentication or authorization check is visible in this handler.
- **Risk:** A caller may request another user's report by changing the query parameter, depending on deployment access settings and spreadsheet permissions.
- **Required action:** Derive the user identity from a verified server-side session and enforce ownership/role authorization. Review Apps Script deployment access and spreadsheet sharing.
- **Target architecture note:** The replacement API must derive the current user from a verified server-side authentication context and enforce report ownership/permissions.
- **Verification:** Not performed. Test anonymous requests and attempts to request another user's records; unauthorized access must be denied.

### SEC-005 — Wildcard CORS on write/report-related endpoints

- **Severity:** High
- **Status:** OPEN
- **Evidence:** `VisitingArea.gs` sets `Access-Control-Allow-Origin: *`; `code_5s_Question.gs` also returns a wildcard origin header.
- **Risk:** Any website can make browser-originated requests to these endpoints. CORS is not authentication and does not prevent non-browser clients from calling a public endpoint.
- **Required action:** Define the exact allowed frontend origins and restrict CORS where supported. Independently enforce authentication, authorization, request validation, and abuse controls.
- **Target architecture note:** Define the allowed origins for the replacement API based on the confirmed hosting topology. Do not use CORS as an authorization control.
- **Verification:** Not performed. Confirm approved origins work and unapproved browser origins cannot read protected responses; verify direct unauthenticated requests are still rejected.

### SEC-006 — Untrusted data is interpolated into HTML

- **Severity:** High
- **Status:** OPEN
- **Evidence:** Frontend scripts build markup with `innerHTML` and interpolate values from spreadsheet/API data. Examples include question/category text in `5s_question.js`, report values in `factory_grade.js`, and report fields in `personal_report.js`.
- **Risk:** If spreadsheet or API values contain HTML/JavaScript payloads, the browser may execute injected markup or script (DOM-based XSS).
- **Required action:** Replace unsafe interpolation with DOM APIs and `textContent` for text fields. If rich HTML is genuinely required, use a vetted sanitizer and explicit allowlist.
- **Verification:** Not performed. Test representative fields with harmless HTML/script payload strings and confirm they render as text without execution.

### SEC-007 — Server-side validation is incomplete or permissive

- **Severity:** High
- **Status:** OPEN
- **Evidence:** `code_5s_Question.gs` records warnings for invalid score/weight values but continues processing. `VisitingArea.gs` accepts and maps incoming payload fields without a complete schema, authorization, or range check visible in the handler.
- **Risk:** Malformed or unauthorized data may be written to Google Sheets and affect reports or business decisions.
- **Required action:** Define request schemas and enforce required fields, types, allowed ranges, maximum payload size, allowed actions, and record ownership on the server before writes.
- **Target architecture note:** The replacement API must validate all input server-side. Assessment scores are limited to the confirmed values 0–5; enforce the confirmed question-weight and category-total business rules at the appropriate publication/submission boundaries.
- **Verification:** Not performed. Test missing, malformed, out-of-range, oversized, and unauthorized payloads; invalid requests must be rejected without partial writes.

### SEC-008 — No visible login rate limiting or abuse control

- **Severity:** Medium
- **Status:** OPEN
- **Evidence:** The reviewed login handler iterates through user rows and compares credentials; no rate-limit, lockout, or abuse-control mechanism is visible in that handler.
- **Risk:** Publicly reachable login endpoints may be exposed to password guessing and automated abuse.
- **Required action:** Design rate limiting and monitoring appropriate to the selected backend/hosting environment. Avoid permanent lockouts that enable denial of service.
- **Target architecture note:** Rate limiting must be enforced by the server-side authentication API.
- **Verification:** Not performed. Confirm repeated failed attempts are throttled and recorded without exposing account existence unnecessarily.

### SEC-009 — PII and role-like values persist in localStorage

- **Severity:** Medium
- **Status:** OPEN
- **Evidence:** Frontend code stores name, family name, phone number, and an `access` value in localStorage.
- **Risk:** Values persist across browser sessions and are accessible to same-origin JavaScript, including injected scripts. They can also be modified by the user.
- **Required action:** Minimize stored personal data. Store only opaque session material when required, with appropriate expiry and server-side validation. Never store passwords or treat localStorage role values as authoritative.
- **Target architecture note:** Define a secure session lifecycle for the replacement API and remove unnecessary personal/role data from browser storage.
- **Verification:** Not performed. Inspect browser storage after login/logout and verify sensitive values are not retained unnecessarily and server authorization does not depend on editable values.

## Confirmed security implementation scope for the SQL Server migration

The user has directed that security work be aligned with the final SQL Server-backed architecture. The following are requirements for the target implementation, not completed remediations:

1. Server-side authentication and authorization on every protected API operation.
2. Vetted password hashing and a safe migration/reset plan for existing accounts.
3. Server-side input/schema/range/ownership validation.
4. Rate limiting and abuse monitoring for authentication and sensitive endpoints.
5. Removal of trust in browser-stored identity and role values.
6. Safe DOM rendering and prevention of injection/XSS.
7. Restricted CORS based on the confirmed deployment topology.
8. Audit logging for security-sensitive actions and administrative/question-bank changes.
9. Secure handling of credentials and application secrets.

No item above is marked fixed by this documentation update.
### Additional confirmed authentication requirements (2026-12-05)

- The login identifier is the user's mobile number, exactly 11 ASCII digits in the format `09XXXXXXXXX`.
- The minimum password length is 8 characters.
- Closing the browser must require a fresh login; inactivity alone must not expire the session. The underlying session mechanism remains to be designed.
- The one-time initial ADMIN bootstrap CLI is source-committed. It uses Argon2id, hidden password entry and confirmation, a serializable transaction, an exclusive transaction-owned SQL application lock, and an ADMIN-existence check. The user confirmed that it ran successfully and created the initial ADMIN in local `db5S`. Independent database inspection has not been performed. The command is restricted to the confirmed local development target and requires typing `db5S` to continue.
- These decisions and the bootstrap source do not resolve the existing Apps Script plaintext-password exposure. SEC-002 remains OPEN. No existing SEC finding is closed by this change.


## Review limitations and pending checks

The following have not been verified and must not be described as secure:

- Google Apps Script deployment access settings and execution identity.
- Google Sheets sharing permissions and access by collaborators.
- Whether the Apps Script files are separate deployed projects or share a single global namespace.
- Production secrets and Script Properties configuration.
- HTTPS/custom-domain configuration and hosting headers.
- Live endpoint exposure, authentication, rate limiting, and actual exploitability.
- Dependency vulnerability status for the vendored Jalali date picker and font assets.
- Browser CSP, security headers, and complete PWA behavior.
- SQL Server backend security, because the backend has not yet been implemented.

## Changelog

- **2026-12-05:** Recorded the user's confirmed login identifier and mobile-number format (`09` plus nine digits), minimum password length of 8 characters, browser-close reauthentication requirement, and no inactivity-based session expiry. Added the one-time Argon2id initial ADMIN bootstrap CLI to `main`; it has not been run or verified. SEC-001 through SEC-009 remain OPEN.

- **2026-12-05:** Added an initial NestJS backend foundation directly to `main` with Helmet security headers, explicit-origin CORS configuration, and global DTO validation defaults. These are baseline controls only; they do not resolve or close any of SEC-001 through SEC-009. The backend has not been locally built or runtime-tested. All existing findings remain OPEN.
- **2026-12-05:** Recorded the numeric-password-cell limitation found in `5s-Users.xlsx` and the strict migration guard added on `feature/user-auth-schema-migration`. SEC-002 remains OPEN; no account migration or authentication remediation has been executed or verified.
- **2026-12-05:** Recorded the user's explicit decision not to revoke/replace the Telegram and Bale bot credentials; SEC-001 remains OPEN because the source exposure is not technically mitigated or verified. Recorded SQL Server as the target architecture and the agreed security implementation scope. No security remediation is claimed.
- **2026-12-02:** Initial source-based security review. Recorded hard-coded bot credentials, plaintext passwords, client-side role state, caller-supplied report identity, wildcard CORS, unsafe HTML interpolation, permissive server validation, missing visible login rate limiting, and localStorage persistence. No remediation was claimed by this entry.


## Authentication/session implementation update (2026-12-05)

- Added the initial NestJS authentication endpoints: `POST /auth/login`, `GET /auth/me`, and `POST /auth/logout`.
- Login accepts the confirmed mobile-number format and minimum 8-character password, verifies the stored Argon2id hash, and rejects inactive users with a generic credential error.
- Successful login creates a cryptographically random opaque session token. Only its SHA-256 digest is stored in SQL Server (`dbo.AppSessions`); the raw token is returned only as an HttpOnly cookie named `5s.sid`.
- Cookie settings: `HttpOnly`, `SameSite=Strict`, no `Max-Age` or `Expires`, and `Secure` in production. Credentialed CORS remains restricted to explicit configured origins. Login/logout also validate the exact allowed `Origin`.
- Logout revokes the matching server-side session. Session authentication checks revocation and current account activation on every request.
- No inactivity timeout or automatic server-side session expiry is implemented, per user decision.
- Browser session cookies can be restored by browser session-restore features. Therefore, requiring a new login after every browser restart cannot be guaranteed solely by a session cookie across all browser configurations. Explicit logout revokes the server-side session.
- Added manual SQL migration `backend/sql/migrations/002_create_app_sessions.sql`. It has **not** been executed. The NestJS endpoints cannot operate until the migration is reviewed and applied to the intended database.
- The user declined login rate limiting for now. No failed-attempt throttling is implemented; SEC-008 remains OPEN. This deferral is not a security mitigation.
- No existing SEC finding is closed by this implementation. Runtime, integration, browser, CSRF, and production verification remain pending.


- **2026-12-05 follow-up:** The user confirmed successful execution of the initial ADMIN bootstrap CLI: `Initial ADMIN account created successfully.` This supersedes the earlier pre-execution status above. The created account has not been independently inspected in SQL Server.


## Frontend SQL-backed login transition — first phase (2026-12-05)

- Frontend login now uses NestJS `POST /auth/login` and no longer sends login credentials to the legacy Google Apps Script login handler.
- The assessment page calls `GET /auth/me` before loading assessment data, uses the returned user profile for display, and calls `POST /auth/logout` on logout.
- The login and assessment-page path no longer writes or reads localStorage identity/role fields. The session token remains in the HttpOnly cookie and is not exposed to JavaScript.
- **Important limitation:** question bank, visit schedule, assessment submission, and reporting still use Google Sheets/Apps Script. Those Apps Script endpoints do not validate the SQL Server session. This change does not provide server-side authorization for those legacy operations and does not close any existing SEC finding.
- **Verification:** API login/session/logout sequence was confirmed by the user independently. Frontend source integration has not yet been browser-tested. Do not mark the frontend integration or any security finding VERIFIED FIXED until browser and endpoint tests are completed.


- **2026-12-05 frontend runtime follow-up:** the user reported that `window.AuthClient` was undefined when login was clicked. A defensive fallback is being added to the login and assessment entry scripts. This is a client-side availability fix only; confirm the asset-loading cause and test in the browser before considering the integration verified.

- 2026-12-06 — SQL workbook migration foundation: Added a local-only importer for the confirmed 5S workbook. It defaults to validation-only dry-run, requires an explicit --apply switch and typed confirmation of the fixed local target ws-abolghandii-01/db5S before writes, uses Windows Integrated Authentication and parameterized SQL statements, records the source SHA-256 for duplicate-import prevention, and runs data inserts in one transaction. It does not import user credentials, expose SQL credentials, change Google Apps Script, or execute automatically. The new authenticated assessment-data read route uses the existing server-side SessionAuthGuard. These are source-level controls only; the importer, schema, API build, and runtime behavior have not yet been tested on the user's machine. SEC-001 through SEC-009 remain OPEN; no finding is closed by this change.


## SQL-backed assessment read path — limited security update (2026-12-06)

- The assessment page now reads questions and active visit schedules from the NestJS `GET /assessment-data` endpoint, which uses the existing `SessionAuthGuard` and credentialed session cookie.
- This replaces the browser's direct public Google Sheets CSV reads for these two datasets in the assessment page only.
- Assessment submission still targets the legacy Google Apps Script endpoint, which does not validate the SQL Server session. Therefore, this change does not establish authenticated write authorization and does not close SEC-001 through SEC-009.
- The API/frontend source transition is committed, but the updated backend build and browser integration have not yet been verified after this change.


## Visiting-area page session gate — limited frontend control (2026-12-06)

- Restored the visiting-area page's use of the SQL-backed session client: it calls `GET /auth/me` and displays the page only for a valid session whose returned role code is `ADMIN`. Logout calls the server-side session-revocation endpoint.
- Removed the page's reliance on editable localStorage identity and role values for its welcome label and access decision.
- This is a frontend route/UI gate, not a substitute for backend authorization. The visit-schedule form still submits directly to the legacy Google Apps Script endpoint, which does not validate the SQL session or ADMIN role. Direct requests to that endpoint may bypass the page gate.
- No existing security finding is closed. In particular, SEC-003, SEC-005, and SEC-007 remain OPEN until server-side authorization, origin controls, and request validation are implemented and verified for the write endpoint.
- Verification is source-only: vendor path references and presence of the referenced files were checked in the repository. Browser/session-role tests and endpoint authorization tests have not been performed.


## SQL Server assessment write API — implementation added, verification pending (2026-12-07)

- Added authenticated `POST /assessments`; the API obtains evaluator identity from the validated session, not from caller-supplied identity fields.
- The DTO rejects extra properties and validates the unit/area IDs, 32-answer array, score bounds, question ID shape, and comment length. The service independently verifies question membership and the published set's 32-question/category-weight structure against SQL Server.
- Assessment writes use parameterized SQL in one SERIALIZABLE transaction. The new migration adds foreign keys and filtered/unique indexes for immutable evaluator ownership and revision-chain integrity.
- The assessment page's answer submission source now targets the NestJS API; the old Apps Script assessment-write URL has been removed from this page's submission code. This does not disable Apps Script deployments or migrate other workflows.
- Evaluation date is generated server-side with the Persian calendar in `Asia/Tehran`; client-provided dates are not accepted as authoritative.
- **Verification boundary:** source changes only. Migration 005 has not been executed; NestJS build/runtime, API validation, unauthorized requests, concurrent duplicate submissions, rollback behavior, timezone boundary tests, and browser submission have not been tested. Therefore no SEC finding is marked VERIFIED FIXED. SEC-007 remains OPEN pending runtime/security verification, and other findings remain open.

- A shared `Asia/Tehran` Jalali date utility and automated boundary test source were added. The test command is `npm run test:assessment-date`; it has not yet been executed. A local Node Intl smoke check confirmed the expected Tehran-midnight conversion, but this is not a substitute for running the committed test file under the project's toolchain.


## Visit schedule API — source implementation added (2026-12-07)

- Added server-side session authentication and explicit ADMIN role enforcement for all visit-schedule API routes; frontend visibility checks are not the authorization boundary.
- Added DTO validation for Jalali date shape, required area arrays, nested integer IDs, duplicate area rejection, and server-side UnitId/AreaId relationship validation against SQL Server.
- Schedule writes use parameterized SQL, SERIALIZABLE transactions, a transaction-owned exclusive application lock, and a global inclusive date-overlap check to serialize concurrent writes.
- Added an audit record for schedule creation and edits. Removed the visiting-area page's Google Apps Script hidden-form write path and Google Sheets CSV read path; it now uses the authenticated NestJS API.
- Legacy assessments remain unmapped (nullable FK) rather than being joined by mutable names or guessed dates. New assessment submissions persist VisitScheduleId by FK.
- **Verification boundary:** source-only. Migration 006 has not been executed; no NestJS build, API authorization test, SQL overlap/concurrency test, browser test, or penetration test has been run. SEC-001 through SEC-009 remain OPEN; no finding is marked VERIFIED FIXED.


## Authenticated identity display and active visit ordering — source update (2026-12-08)

- The assessment page now receives visit-group registration timestamps from the authenticated SQL-backed assessment-data API and selects the latest active group by `CreatedAtUtc DESC, VisitGroupId DESC` for its initial end-date display. Area-specific selection also chooses the latest registered active group for that unit/area.
- Report and administration pages now obtain display identity and role from `GET /auth/me` rather than editable `localStorage` values. The administration page checks the returned ADMIN role before loading its initial iframe.
- This is a frontend identity-display improvement, not a complete authorization remediation. The personal report still calls the legacy Apps Script report endpoint with a name query parameter; that endpoint does not derive ownership from the SQL session. SEC-003, SEC-004, and SEC-009 remain OPEN, and no security finding is marked VERIFIED FIXED.
- **Verification:** source inspection only. Browser/session-expiry behavior, API serialization, report ownership isolation, and role-bypass attempts have not been tested in this update.


## SQL-backed reporting and administrator-only account creation — source update (2026-12-08)

- The personal report now calls an authenticated SQL-backed endpoint. Ownership is derived from the session's `EvaluatorUserId`; no name or phone-number matching is used. Legacy records without evaluator identity are excluded.
- Report endpoints require a valid session. Administrator user listing, role listing, and account creation additionally require the server-side ADMIN role.
- User creation accepts only an existing `AppRoles.RoleCode`, hashes passwords with Argon2id, and writes an audit event. Migration 007 is required before account creation is operational.
- The public registration page no longer posts user data to Google Apps Script. The inspected personal and factory report scripts no longer call Google Sheets CSV or Apps Script report endpoints.
- Report values are rendered with DOM text nodes/textContent rather than interpolated report HTML.
- **Verification:** source review only. API authorization, role-bypass, SQL uniqueness/race, XSS, migration, browser, and end-to-end tests have not been run. Remaining Apps Script exposures have not been reviewed in full; SEC-001/SEC-002 and any other legacy findings remain open until independently verified.
