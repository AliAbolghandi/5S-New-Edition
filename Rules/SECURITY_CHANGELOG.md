# 5S Security Changelog

**Last reviewed:** 2026-12-02  
**Scope:** Static review of the tracked repository source on `main`. No live penetration test, Apps Script permission audit, Google Sheet sharing audit, or production configuration audit has been performed.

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
- **Required action:**
  1. Revoke/rotate the affected bot credentials with the providers immediately.
  2. Store replacement credentials in Google Apps Script Script Properties or another approved secret store.
  3. Read secrets at runtime; do not commit them or print them in logs.
  4. Remove exposed values from current source and assess repository history. History cleanup does not replace credential rotation.
- **Verification:** Confirm old credentials are revoked, replacement credentials are absent from Git history/current source, and message delivery works through the secret store.

### SEC-002 — Plaintext password storage and comparison

- **Severity:** Critical
- **Status:** OPEN
- **Evidence:** `code_5s_user.gs` appends the submitted password directly to the `Users` sheet and compares the submitted value directly with the stored value during login.
- **Risk:** A spreadsheet disclosure or privileged access exposes reusable user passwords.
- **Required action:** Design a migration to a vetted password-hashing algorithm with unique salts and appropriate work factors. Do not implement a custom cryptographic scheme. Plan how existing accounts will be migrated or forced to reset passwords.
- **Verification:** Confirm no plaintext passwords are stored or returned, and test registration, login, reset/migration, and incorrect-password behavior.

### SEC-003 — Client-side identity and role data are trusted by the UI

- **Severity:** High
- **Status:** OPEN
- **Evidence:** Frontend scripts read and write `name`, `family`, `phone`, and `access` in `localStorage`. UI logic uses the stored `access` value to show administrative navigation. The reviewed login response in `code_5s_user.gs` returns name, family, and phone, but does not visibly return an `access` field.
- **Risk:** Browser storage can be edited by the user and is not proof of identity or authorization. UI-only role checks can be bypassed.
- **Required action:** Implement server-enforced identity and permission checks for every protected read/write operation. Define the authoritative role source and session/token lifecycle before changing the client.
- **Verification:** Attempt protected operations with modified localStorage and without a valid authenticated session; the server must reject unauthorized requests.

### SEC-004 — Report endpoint accepts caller-supplied user identity

- **Severity:** High
- **Status:** OPEN
- **Evidence:** `PersonalReport.gs` accepts a `user` query parameter and filters report rows using that value. No authentication or authorization check is visible in this handler.
- **Risk:** A caller may request another user's report by changing the query parameter, depending on deployment access settings and spreadsheet permissions.
- **Required action:** Derive the user identity from a verified server-side session and enforce ownership/role authorization. Review Apps Script deployment access and spreadsheet sharing.
- **Verification:** Test anonymous requests and attempts to request another user's records; unauthorized access must be denied.

### SEC-005 — Wildcard CORS on write/report-related endpoints

- **Severity:** High
- **Status:** OPEN
- **Evidence:** `VisitingArea.gs` sets `Access-Control-Allow-Origin: *`; `code_5s_Question.gs` also returns a wildcard origin header.
- **Risk:** Any website can make browser-originated requests to these endpoints. CORS is not authentication and does not prevent non-browser clients from calling a public endpoint.
- **Required action:** Define the exact allowed frontend origins and restrict CORS where supported. Independently enforce authentication, authorization, request validation, and abuse controls.
- **Verification:** Confirm approved origins work and unapproved browser origins cannot read protected responses; verify direct unauthenticated requests are still rejected.

### SEC-006 — Untrusted data is interpolated into HTML

- **Severity:** High
- **Status:** OPEN
- **Evidence:** Frontend scripts build markup with `innerHTML` and interpolate values from spreadsheet/API data. Examples include question/category text in `5s_question.js`, report values in `factory_grade.js`, and report fields in `personal_report.js`.
- **Risk:** If spreadsheet or API values contain HTML/JavaScript payloads, the browser may execute injected markup or script (DOM-based XSS).
- **Required action:** Replace unsafe interpolation with DOM APIs and `textContent` for text fields. If rich HTML is genuinely required, use a vetted sanitizer and explicit allowlist.
- **Verification:** Test representative fields with harmless HTML/script payload strings and confirm they render as text without execution.

### SEC-007 — Server-side validation is incomplete or permissive

- **Severity:** High
- **Status:** OPEN
- **Evidence:** `code_5s_Question.gs` records warnings for invalid score/weight values but continues processing. `VisitingArea.gs` accepts and maps incoming payload fields without a complete schema, authorization, or range check visible in the handler.
- **Risk:** Malformed or unauthorized data may be written to Google Sheets and affect reports or business decisions.
- **Required action:** Define request schemas and enforce required fields, types, allowed ranges, maximum payload size, allowed actions, and record ownership on the server before writes.
- **Verification:** Test missing, malformed, out-of-range, oversized, and unauthorized payloads; invalid requests must be rejected without partial writes.

### SEC-008 — No visible login rate limiting or abuse control

- **Severity:** Medium
- **Status:** OPEN
- **Evidence:** The reviewed login handler iterates through user rows and compares credentials; no rate-limit, lockout, or abuse-control mechanism is visible in that handler.
- **Risk:** Publicly reachable login endpoints may be exposed to password guessing and automated abuse.
- **Required action:** Design rate limiting and monitoring appropriate to Apps Script deployment constraints. Avoid permanent lockouts that enable denial of service.
- **Verification:** Confirm repeated failed attempts are throttled and recorded without exposing account existence unnecessarily.

### SEC-009 — PII and role-like values persist in localStorage

- **Severity:** Medium
- **Status:** OPEN
- **Evidence:** Frontend code stores name, family name, phone number, and an `access` value in localStorage.
- **Risk:** Values persist across browser sessions and are accessible to same-origin JavaScript, including injected scripts. They can also be modified by the user.
- **Required action:** Minimize stored personal data. Store only opaque session material when required, with appropriate expiry and server-side validation. Never store passwords or treat localStorage role values as authoritative.
- **Verification:** Inspect browser storage after login/logout and verify sensitive values are not retained unnecessarily and server authorization does not depend on editable values.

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

## Changelog

- **2026-12-02:** Initial source-based security review. Recorded hard-coded bot credentials, plaintext passwords, client-side role state, caller-supplied report identity, wildcard CORS, unsafe HTML interpolation, permissive server validation, missing visible login rate limiting, and localStorage persistence. No remediation is claimed by this entry.
