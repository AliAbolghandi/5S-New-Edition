# 5S AI Project State

**Last source review:** 2026-12-02  
**Repository:** `AliAbolghandi/5S-New-Edition`  
**Reference branch:** `main`  
**Purpose:** Record the state visible in the repository. This document is not a claim that the live application or deployments have been tested.

## 1. Project summary

The repository contains a Persian, RTL 5S evaluation web application for ROhina Jonoub Steel Complex. The browser application is separated from Google Apps Script source code.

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

### Backend source

Four Apps Script source files are tracked:

- `backend/google-apps-script/code_5s_Question.gs`
- `backend/google-apps-script/code_5s_user.gs`
- `backend/google-apps-script/VisitingArea.gs`
- `backend/google-apps-script/PersonalReport.gs`

The source uses Google Apps Script services such as `SpreadsheetApp`, `ContentService`, `LockService`, and `UrlFetchApp`. Spreadsheet IDs and web-app endpoint URLs are referenced by the source, but deployment ownership, project boundaries, and current deployment versions are not documented here.

**Important:** Several files define global `doPost` or `doGet` handlers. It is not established whether these files are deployed as separate Apps Script projects. Confirm the deployment mapping before combining or restructuring handlers.

## 3. Data and business logic visible in source

- User registration writes name, family name, phone number, password, and a Jalali date to a Google Sheet named `Users`.
- Login reads phone and password from that sheet and compares the submitted password with the stored value.
- Assessment submission writes detailed rows to a sheet named `grade` and summary rows to `sum_grade`.
- Assessment summary categories in the inspected code are `S1` through `S5`.
- The weighted score contribution is calculated as `(score * weight) / 5`.
- Assessment submission uses `LockService` around replacement/insertion logic to reduce concurrent-write conflicts.
- The visiting-area script writes visit date range, factory, area, user, and timestamp fields to a sheet named `visiting area`.
- The personal report script reads a requested sheet (default `sum_grade`) and filters records by a caller-supplied user value.

These details describe the current source code, not independently verified spreadsheet contents or production data.

## 4. Runtime and deployment state

- The frontend source references Google Apps Script web-app URLs directly from JavaScript.
- The repository README describes a root entry-point redirect to `frontend/index.html`.
- Apps Script source must be deployed separately; a GitHub commit does not deploy it.
- The repository source does not contain a Node.js server, SQL Server connection layer, SQL schema, or SQL migration scripts. The currently visible data backend is Google Sheets through Apps Script.
- The GitHub repository metadata observed during this review reported GitHub Pages as not enabled. Live hosting status should therefore be confirmed in repository settings and with an actual URL test before being described as active.
- No automated test suite or test configuration was found in the tracked tree during this review.
- No browser-based end-to-end test, live Apps Script integration test, or PWA offline test was run as part of this source review.

## 5. Confirmed gaps and defects requiring follow-up

| Item | Observed state | Required follow-up |
|---|---|---|
| Missing admin page | `adminstration.js` preloads `visiting_area.html`, which is not tracked | Confirm whether this page should be restored, replaced, or the tab reference removed |
| Missing chart page | `factory_area_grade.html` refers to `unit_chart.html`, which is not tracked | Confirm intended page and behavior |
| PWA icon path | Manifest references `icon-512-512.png`; tracked file is `icon-512-512png.png` | Correct the manifest path and validate the icon |
| Offline caching | Service worker precaches a limited app shell, not all page assets | Define offline requirements and test a complete cache strategy |
| Apps Script boundaries | Multiple files define global request handlers | Document each file's Apps Script project and deployment |
| Authentication/authorization | Client stores identity/access fields in localStorage; server-side authorization is not evident in the reviewed endpoints | Design and implement server-enforced authentication and role checks |
| Data source configuration | Spreadsheet IDs and deployed web-app URLs are embedded in source | Move configuration/secrets appropriately without breaking existing deployments |

## 6. Current priority order (recommended from observed risks)

1. Revoke and rotate exposed bot credentials, then remove credentials from tracked source and repository history as appropriate.
2. Replace plaintext password storage and comparison with a secure password-hashing and migration design.
3. Implement server-side authentication, authorization, and validation; do not trust browser localStorage for roles.
4. Review unauthenticated report and write endpoints, including ownership checks and rate limiting.
5. Fix the manifest icon path and verify PWA behavior.
6. Resolve the two missing page references and document Apps Script deployment boundaries.
7. Add repeatable static and integration tests.

This ordering is risk-based and does not imply that any item has already been completed.

## 7. Change log

- **2026-12-02:** Recorded repository state after frontend/backend folder separation and CSS/JavaScript extraction. Added explicit notes for missing page references, Apps Script deployment separation, PWA path/cache concerns, and security findings visible in the source.
