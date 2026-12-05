# 5S AI Project State

**Last documentation update:** 2026-12-05  
**Repository:** `AliAbolghandi/5S-New-Edition`  
**Reference implementation:** current repository source; documentation changes are not evidence of deployed behavior.

## 1. Project summary

The repository contains a Persian, RTL 5S evaluation web application for Rohina Jonoub Steel Complex. The browser application is separated from Google Apps Script source code. The current data backend is Google Sheets accessed through Apps Script.

The user has selected Microsoft SQL Server and confirmed Node.js/NestJS, local Live Server development, and Windows Server/IIS production hosting. An initial SQL Server user/role schema and one-time user migration utility have been added on branch `feature/user-auth-schema-migration`; they have not been executed or integration-tested. The current production backend remains Google Apps Script/Google Sheets.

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

## 4. Assessment history and correction policy

- Evaluation history must be retained.
- A correction to an existing assessment must be stored as a new revision/record linked to the original.
- The original assessment and its answers must not be overwritten or deleted.
- Each assessment must retain the exact question-bank/template version and weights used at the time of evaluation, so later edits do not alter historical scores.
- The SQL Server design must support audit trails for corrections and administrative changes.

These are approved business rules for the future data model. They are not yet implemented or tested in SQL Server.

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
- The migration must preserve users, location-specific question banks, schedules/visits, detailed answers, aggregate results, and historical assessments.
- Question-bank changes must be versioned so historical assessments remain reproducible.
- Corrected assessments must create retained revisions rather than overwrite prior records.
- User workbook `5s-Users.xlsx` was inspected: 13 non-empty records; 2 have `Admin`, and the 11 blank access values are confirmed by the user as `Evaluator`.
- The exact source columns are `نام`, `نام خانوادگی`, `شماره همراه`, `رمز عبور`, `تاریخ ثبت نام`, and `سطح دسترسی`.
- Eight password cells are numeric Excel cells. Their original leading-zero state cannot be determined from this workbook; the migration utility rejects numeric/blank password cells rather than silently changing credentials.
- Eleven phone cells are numeric 10-digit values, while two are text 11-digit values. The source frontend validates phone numbers as `09` plus nine digits. The migration utility requires the explicit `--restore-leading-zero-for-numeric-phones` option before restoring a leading zero to 10-digit numeric phone cells.
- The user confirmed that existing users must retain their current passwords. Passwords are to be hashed with Argon2id during migration, never stored in plaintext.
- Authentication, authorization, server-side validation, rate limiting, and audit logging must be implemented in the target backend.

### Not yet confirmed — do not assume

- Exact IIS site/domain and URL layout, reverse-proxy configuration/modules, process supervision method, TLS termination, and service account permissions.
- Windows Authentication is confirmed for local development; a separate SQL Login is not required. The Windows account running NestJS must receive the required permissions on `db5S`. Production service identity/permissions and remaining connection settings are not yet confirmed. The computer, default instance, SQL Server 2022 RTM Standard Edition version `16.0.1000.6`, and development database `db5S` are confirmed; the user reported successful database creation.
- Authentication/session mechanism and full role/permission matrix. The two initial role codes `ADMIN` and `EVALUATOR` are confirmed; their complete permissions are not.
- Exact mapping of all current spreadsheet columns and formulas to SQL tables.
- Migration window, source freeze/cutover procedure, and rollback procedure.

The initial user/role DDL is a scoped first migration, not the complete application schema. Do not treat it as executed. Continue implementation only against confirmed source contracts; ask before inferring unresolved permissions, session behavior, date semantics, or assessment identity rules.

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
| SQL Server migration | Initial user/role DDL and Excel migration utility exist on a feature branch; neither has been executed | Obtain a source workbook with password cells preserved as text, run the migration on the local SQL Server, and reconcile 13 accounts |
| Historical corrections | Business rule requires original and corrected assessments to remain | Implement revision-preserving schema and workflows; verify with tests |

## 9. Verification status

This branch adds an initial SQL user/role DDL script and a one-time migration utility. Neither has been executed against the user's SQL Server, and no application API or runtime integration has been tested.

- Repository source review: previously performed; re-check relevant source before implementation.
- SQL Server user/role DDL and user migration utility: **Added on `feature/user-auth-schema-migration`; not executed / not integration-tested**.
- Google Apps Script integration: **Not tested in this update**.
- Browser/end-to-end behavior: **Not tested in this update**.
- PWA/offline behavior: **Not tested in this update**.
- Security remediation: **Not implemented or verified in this update**.
- Live hosting/deployment: **Not verified in this update**.

## 10. Change log

- **2026-12-05:** Added an initial SQL Server user/role DDL and a one-time Excel-to-SQL migration utility on `feature/user-auth-schema-migration`. Confirmed 13 source users, role mapping (2 Admin, 11 Evaluator), password preservation requirement, and the numeric-password-cell limitation; the migration script refuses numeric passwords. The development database `db5S` was created. No SQL DDL execution, data import, backend authentication, or integration test has been performed.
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
- No application code, SQL schema, live endpoint, deployment, or migration was changed or tested.
- Repository change policy confirmed by user: commit project changes directly to `main`; do not leave requested completed changes only on a feature branch.
