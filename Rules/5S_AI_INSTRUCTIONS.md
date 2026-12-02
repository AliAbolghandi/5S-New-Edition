# 5S AI Development Instructions

**Project:** 5S Evaluation System — ROhina Jonoub Steel Complex  
**Last verified against repository:** 2026-12-02  
**Status:** Based on the current `main` source tree. Re-check the repository before every implementation task.

## 1. Mandatory working rules

1. Read this file, `Rules/AI_PROJECT_STATE.md`, `Rules/SECURITY_CHANGELOG.md`, and the root `Answer_Skill.md` before making project changes.
2. Treat the current repository source as the implementation truth. A requirement, remembered discussion, README statement, or comment is not proof that a feature works.
3. Do not guess missing requirements, data schemas, spreadsheet columns, deployment mappings, permissions, credentials, or runtime behavior. Ask one precise question when the missing information blocks safe implementation.
4. Inspect the complete relevant HTML, CSS, JavaScript, and Apps Script code before editing. Trace callers and consumers so that existing behavior is not unintentionally broken.
5. Work on a dedicated branch for changes. Do not commit directly to `main` unless the user explicitly requests it. Do not merge or deploy without explicit authorization.
6. Do not report a change as tested unless the corresponding test was actually run. Distinguish source inspection from browser, Apps Script, integration, and production verification.
7. Update `AI_PROJECT_STATE.md` when architecture, behavior, dependencies, deployment, or known limitations materially change. Update `SECURITY_CHANGELOG.md` whenever a security finding is discovered, mitigated, or verified closed.

## 2. Verified architecture

The current repository is organized as:

- `frontend/`: browser application (HTML, CSS, JavaScript, images, fonts, and vendor assets).
- `backend/google-apps-script/`: Google Apps Script source files.
- Root `index.html`, `manifest.json`, and `sw.js`: entry-point and PWA-related files.
- `Rules/`: project instructions, state, and security records.

The source currently uses Google Apps Script and Google Sheets. **Do not introduce SQL Server, Node.js, a REST server, or another backend based on assumption.** No SQL Server schema, connection configuration, or Node.js backend is present in the inspected repository. If the intended architecture has changed, obtain the user's explicit direction and document the migration plan before implementation.

The Apps Script files contain multiple global handler names (including `doPost` and `doGet`). The repository does not establish which files belong to separate deployed Apps Script projects. Do not combine these files into one Apps Script project or rename handlers until the deployment/project mapping is confirmed.

## 3. File and code organization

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

### Google Apps Script

- Keep Apps Script source under `backend/google-apps-script/`.
- Keep deployment configuration and script-project boundaries explicit. A source file in this repository is not proof that it is deployed.
- Frontend Apps Script endpoint URLs are currently embedded in JavaScript. Do not invent replacement URLs. If endpoint configuration is refactored, preserve the current deployment mapping and obtain any missing IDs/URLs from the user or verified deployment information.
- A GitHub commit does not deploy or update a Google Apps Script deployment. Deployment must be handled separately and only when authorized.

## 4. Existing application behavior to preserve

- Application language: Persian.
- Layout direction: RTL.
- Application name: «ارزیابی 5S مجتمع فولاد روهینا جنوب».
- PWA metadata is in the root `manifest.json`; the root service worker is `sw.js`.
- The current score calculation in the question submission source is weighted as `(score * weight) / 5`, accumulated for category totals and the overall total. Do not change the formula without an explicit business requirement.
- Existing browser storage keys include `name`, `family`, `phone`, and `access`. Treat these as untrusted client-side values, not authentication proof.
- Preserve Jalali date handling and existing spreadsheet column order unless the data contract is verified and a migration is planned.

## 5. Known unresolved repository issues

These are confirmed by source-tree inspection and must not be silently hidden or “fixed” by inventing files:

- `frontend/adminstration.html` references `visiting_area.html`, but that page is absent from the repository.
- `frontend/factory_area_grade.html` references `unit_chart.html`, but that page is absent from the repository.
- `manifest.json` references `frontend/assets/images/icon-512-512.png`, while the tracked image is named `icon-512-512png.png`. Verify and correct this path as a dedicated change.
- `sw.js` currently precaches only a small app shell; it does not precache all page CSS, JavaScript, and vendor dependencies. Do not claim full offline operation without testing and a deliberate cache strategy.
- The exact Apps Script deployment/project mapping is not documented.
- Repository source inspection does not establish successful live GitHub Pages hosting, Apps Script deployment, or end-to-end operation.

## 6. Security requirements for all future changes

- Never commit API tokens, bot tokens, passwords, private keys, session secrets, or other credentials. Use an appropriate secret store such as Apps Script Script Properties for Apps Script secrets.
- Do not copy secrets into documentation, logs, examples, commits, issues, or responses. If a credential was committed, treat it as compromised: revoke/rotate it at the provider, then remove it from source and history as appropriate. Deleting it from the latest file alone does not invalidate it.
- Never store plaintext passwords. Use a vetted password-hashing mechanism with per-user salts and a migration plan; do not invent a custom hash.
- Enforce authentication, authorization, input validation, and rate limits on the server side. Hiding buttons or checking `localStorage` in the browser is not access control.
- Treat all browser input, query parameters, spreadsheet cells, and external responses as untrusted.
- Avoid inserting untrusted values into `innerHTML`. Prefer `textContent`, safe DOM construction, and context-appropriate output encoding.
- Restrict CORS to known origins when the deployment model permits it. CORS is not authentication.
- Return generic client-facing errors; do not expose stack traces, internal IDs, credentials, or raw exception objects.
- Minimize personal data in browser storage, logs, and API responses. Do not assume localStorage is private or tamper-resistant.
- Validate all writes on the server, including types, ranges, required fields, allowed actions, and ownership.
- Preserve auditability for sensitive administrative actions when a server-side audit mechanism exists or is introduced.

## 7. Required verification before closing a task

For every change, report exactly what was checked:

1. Static checks: changed paths, references, syntax, and relevant source consistency.
2. Browser checks: page load, navigation, console errors, and responsive layout, when a browser test was actually run.
3. Integration checks: Apps Script request/response and Google Sheets behavior, when actually tested against the intended deployment.
4. PWA checks: manifest/icon validity, service-worker installation/update, and offline behavior, when actually tested.
5. Security checks: validation, authorization, secret handling, injection risks, and regression impact relevant to the change.

If a check could not be run, mark it **Not tested** and state what is needed. Never convert an untested item into a success claim.
