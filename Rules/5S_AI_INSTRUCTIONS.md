# 5S AI Development Instructions

**Project:** 5S Evaluation System — Rohina Jonoub Steel Complex  
**Last verified against repository:** 2026-12-05  
**Status:** Based on the current repository source and confirmed project decisions. Re-check the repository before every implementation task.

## 1. Mandatory working rules

1. Read this file, `Rules/AI_PROJECT_STATE.md`, `Rules/SECURITY_CHANGELOG.md`, and `Rules/Answer_Skill.md` before making project changes.
2. Treat the current repository source as the implementation truth. A requirement, remembered discussion, or comment is not proof that a feature works.
3. Do not guess missing requirements, data schemas, spreadsheet columns, deployment mappings, permissions, credentials, or runtime behavior. Ask one precise question when missing information blocks safe implementation.
4. Inspect the complete relevant HTML, CSS, JavaScript, and Apps Script code before editing. Trace callers and consumers so existing behavior is not unintentionally broken.
5. Make all repository changes directly on the `main` branch, as explicitly instructed by the user. Do not create feature branches or pull requests for routine project changes. This instruction supersedes earlier branch-based workflow notes. GitHub changes do not authorize production deployment or database execution; those still require explicit approval.
6. Do not report a change as tested unless the corresponding test was actually run. Distinguish source inspection from browser, Apps Script, integration, and production verification.
7. Update `AI_PROJECT_STATE.md` when architecture, behavior, dependencies, deployment, or known limitations materially change. Update `SECURITY_CHANGELOG.md` whenever a security finding is discovered, mitigated, or verified closed.
8. Keep responses concise, direct, and in Persian unless the user requests another language. Follow `Rules/Answer_Skill.md`.

## 2. Current and target architecture

### Current implementation

- The repository currently contains a browser frontend and Google Apps Script source under `backend/google-apps-script/`.
- The current application reads and writes Google Sheets through Apps Script.
- A first NestJS backend foundation now exists under `backend/nestjs/` on `main`, including SQL Server Windows Integrated Authentication configuration and a database-backed `/health` endpoint. It has not yet been installed, built, or run on the user's machine; this is not a completed replacement backend.
- Multiple Apps Script files contain global handler names such as `doPost` and `doGet`. The repository does not establish which files belong to separate deployed Apps Script projects. Do not combine these files or rename handlers until deployment boundaries are confirmed.
- Frontend Apps Script endpoint URLs are embedded in JavaScript. Do not invent replacement URLs or deployment IDs.

### Confirmed target direction

- The user has explicitly selected **Microsoft SQL Server** as the target database.
- SQL Server migration is a planned architecture change, not an already implemented or tested feature.
- The browser must communicate with SQL Server through a server-side API. Never expose database credentials or connect directly to SQL Server from browser code.
- The user has confirmed Node.js with NestJS, local frontend delivery through VS Code Live Server, and a Windows Server/IIS production target with IIS reverse-proxying to a separate NestJS process. Exact IIS rules, process supervision, production service identity, and API routes remain open.
- Development SQL Server is SQL Server 2022 Standard on `ws-abolghandii-01`, default instance, database `db5S` (created). Local SQL connectivity uses Windows Authentication; no SQL Login is required. Node.js `v24.19.0`, npm `11.17.0`, and 64-bit `ODBC Driver 17 for SQL Server` are confirmed. Do not put credentials in source control.
- The initial `AppUsers`/`AppRoles` SQL DDL and Excel import utility are present in the repository. The user reported executing the DDL and explicitly canceled importing users from `5s-Users.xlsx`; never run that import unless the user renews approval.
- Before implementation, prepare a migration design that maps the existing Sheets data and workflows to SQL Server, including validation, reconciliation, cutover, and rollback.

## 3. Confirmed assessment business rules

These rules were explicitly confirmed by the user and must be preserved:

- Each evaluated area/location has **32 questions in total**, distributed across the five S categories.
- There are five categories: S1, S2, S3, S4, and S5.
- Each category contributes **20 points**; the complete assessment is out of **100 points**.
- Each question has its own weight. The weights of all questions within each S category must sum to 20 for the applicable area/question set.
- Each question response has six score options: **0, 1, 2, 3, 4, and 5**.
- A question's weighted contribution is calculated as:
  `question contribution = question weight × selected score ÷ 5`.
- Category score is the sum of its question contributions. Overall score is the sum of the five category scores.
- Questions are location-specific. The system administrator and 5S manager may maintain the question bank.
- Preserve the existing Persian RTL interface, Yekan font, Jalali date presentation, and existing data semantics unless the user approves a change.

### Historical assessments and repeated submissions

- Preserve imported/legacy assessment records and their answer/score snapshots; do not rewrite them during the new API workflow.
- For authenticated submissions, the logical identity is `EvaluatorUserId + UnitId + AreaId + VisitDateJalali`, where the visit date is the active schedule's `StartDateJalali`.
- If all four identity values match, replace the existing assessment in place: remove its prior answer rows, update its header/scores, and insert the newly validated answers in one SERIALIZABLE transaction. Do not retain the old answers, scores, or correction descendants for that same identity.
- If any identity value differs, create a separate assessment.
- Preserve the question-set/version and question/weight snapshots needed to interpret historical imported records. Revision-related database columns remain for schema compatibility; the current submission service does not create revisions.

## 4. File and code organization

### Frontend

- Keep page markup in `frontend/*.html`.
- Keep page-specific styles in `frontend/assets/css/`.
- Keep page-specific JavaScript in `frontend/assets/js/`.
- Keep images and icons in `frontend/assets/images/`.
- Keep third-party libraries and fonts in `frontend/assets/vendor/`.
- New page styles and scripts must be external files. Do not add new large inline CSS or JavaScript blocks.
- Use relative paths that work from the page's actual location under `frontend/`.
- Preserve the existing Persian RTL presentation, Yekan font usage, responsive behavior, and established visual language unless the user requests a redesign.
- Do not rename existing files or change public page URLs without checking all inbound links, iframe references, manifest paths, and service-worker entries.

### Google Apps Script during migration

- Keep existing Apps Script source under `backend/google-apps-script/` until the replacement backend is implemented and migration/cutover is explicitly approved.
- A source file in this repository is not proof that it is deployed.
- A GitHub commit does not deploy or update a Google Apps Script deployment. Deployment must be handled separately and only when authorized.
- Do not disable the current backend as part of preparatory SQL Server documentation work.

## 5. Existing application behavior and data safeguards

- Application language: Persian.
- Layout direction: RTL.
- Application name: «ارزیابی 5S مجتمع فولاد روهینا جنوب».
- PWA metadata is in the root `manifest.json`; the root service worker is `sw.js`.
- Existing browser storage keys include `name`, `family`, `phone`, and `access`. Treat these as untrusted client-side values, not authentication proof.
- Preserve Jalali date handling and existing spreadsheet column order until the data contract is verified and a migration is planned.
- Do not silently discard existing users, evaluations, answers, reports, visit schedules, or historical data during migration.

## 6. Security requirements

- Never commit API tokens, bot tokens, passwords, private keys, session secrets, or other credentials. Use an appropriate secret store.
- Never store plaintext passwords. Use a vetted password-hashing mechanism with per-user salts and a documented migration/reset plan; do not invent custom cryptography.
- Enforce authentication, authorization, input validation, and rate limits on the server side. Hiding buttons or checking `localStorage` in the browser is not access control.
- The authoritative role/permission source must be server-side. Do not treat the browser's `access` value as authoritative.
- Treat all browser input, query parameters, spreadsheet cells, and external responses as untrusted.
- Avoid inserting untrusted values into `innerHTML`. Prefer `textContent`, safe DOM construction, and context-appropriate output encoding.
- Restrict CORS to known origins when the deployment model permits it. CORS is not authentication.
- Return generic client-facing errors; do not expose stack traces, internal IDs, credentials, or raw exception objects.
- Minimize personal data in browser storage, logs, and API responses.
- Validate all writes on the server, including types, ranges, required fields, allowed actions, ownership, and payload size.
- Preserve auditability for sensitive administrative actions and question-bank changes.
- The user has instructed that the currently identified Telegram and Bale bot credentials do not need to be revoked or replaced. Do not rotate them without renewed authorization. This instruction does **not** establish that the exposed credentials are safe or resolve finding SEC-001; keep that finding open until its risk is independently resolved and verified.

## 7. Known unresolved repository issues

These issues were recorded by source-tree inspection and must not be silently hidden or “fixed” by inventing files:

- `frontend/adminstration.html` references `visiting_area.html`, but that page is absent from the repository.
- `frontend/factory_area_grade.html` references `unit_chart.html`, but that page is absent from the repository.
- `manifest.json` references `frontend/assets/images/icon-512-512.png`, while the tracked image is named `icon-512-512png.png`. Verify and correct this path as a dedicated change.
- `sw.js` currently precaches only a small app shell; it does not precache all page CSS, JavaScript, and vendor dependencies. Do not claim full offline operation without testing and a deliberate cache strategy.
- The exact Apps Script deployment/project mapping is not documented.
- Repository source inspection does not establish successful live hosting, Apps Script deployment, or end-to-end operation.

## 8. Required verification before closing a task

For every change, report exactly what was checked:

1. Static checks: changed paths, references, syntax, and relevant source consistency.
2. Browser checks: page load, navigation, console errors, and responsive layout, only when a browser test was actually run.
3. Integration checks: API request/response and data-source behavior, only when actually tested against the intended deployment.
4. PWA checks: manifest/icon validity, service-worker installation/update, and offline behavior, only when actually tested.
5. Security checks: validation, authorization, secret handling, injection risks, and regression impact relevant to the change.
6. Migration checks: source/target row counts, data reconciliation, score recalculation, legacy imported-history preservation, replacement semantics, and rollback readiness, when migration is implemented.

If a check could not be run, mark it **Not tested** and state what is needed. Never convert an untested item into a success claim.

## 9. Stable identity and relational integrity

1. Every database table must have a stable, unique primary-key ID appropriate to its entity.
2. Relationships between tables must use primary-key/foreign-key IDs. Never use usernames, phone numbers, names, titles, labels, or other mutable/display values as relational keys.
3. A user's identity in business records must be stored through the immutable user ID (for example, `AppUsers.UserId`), not through the login username or a name snapshot. Display-name snapshots may be retained for historical presentation, but must not determine ownership or relationships.
4. Changing a username, phone number, name, or other editable attribute must not require transferring or rewriting related records. Existing foreign-key relationships must remain valid.
5. Enforce referential integrity with SQL Server constraints and appropriate indexes. Do not infer identity by matching text fields.
6. Legacy records without a reliable entity ID must remain explicitly unmapped/null until a verified mapping is provided; never guess or fabricate IDs.


## 10. Assessment date and Iran timezone

- The assessment/evaluation date (`EvaluationDateJalali`) must be generated exclusively by the NestJS backend at the time of each successful submission or correction.
- The authoritative timezone is the IANA timezone `Asia/Tehran`. Never derive this date from the browser clock, a client-supplied timestamp, the SQL Server host's local timezone, or the backend host's local timezone.
- Convert the current instant to the Persian/Jalali calendar in `Asia/Tehran`, and persist the date in the established `YYYY/MM/DD` format using ASCII digits.
- Recalculate the evaluation date for every successful new submission or replacement. The visit date (`VisitDateJalali`) remains a separate business key and must not be replaced by the evaluation date.
- Use a timezone-aware implementation and test instants around midnight in Tehran, including year/month boundaries. Do not mark the behavior verified until those tests have run.


## Assessment resubmission and replacement rule (user-confirmed 2026-12-07)

The only logical identity for an authenticated assessment is the combination of:

`EvaluatorUserId + UnitId + AreaId + VisitDateJalali`

Here `VisitDateJalali` is the active visit schedule's `StartDateJalali`, not the current evaluation date.

- If all four values match an existing non-legacy assessment, replace that assessment in place: remove its old `AssessmentAnswers`, remove any obsolete correction descendants if present, update the existing assessment header and calculated S1–S5/total scores, then insert the newly validated answers.
- Do not retain old answers, old scores, or revision history for a repeated submission with the same four-part identity.
- If any one of the four values differs, create a separate assessment.
- Perform replacement and insertion in one SERIALIZABLE transaction. A failed operation must roll back completely so the prior valid assessment remains intact.
- Never use a real operational assessment as a test fixture. If no isolated test user/schedule/database is available, mark SQL integration testing as blocked and ask for an authorized safe test fixture.
- Do not describe replacement as a correction revision, and do not display a revision number in the assessment UI.
