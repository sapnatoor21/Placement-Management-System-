# Implementation status — Placement Management System

This archive extends the prior implementation with the requested pending-work modules. It contains source code and configuration templates only; it does not contain a populated production database or private provider credentials.

## Added in this update

## Latest requested changes — 21 Nov 2026

- Student registration no longer asks for or sends a verification OTP. Successful registration creates a verified student account and signs the student in immediately.
- Course/program and class/semester fields include an `Other — Write your own` option in student registration, student profile and admin student provisioning.
- Added an admin provisioning script: configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env`, then run `npm run seed:admin` from `server/`.
- Removed the Nexa AI floating assistant and its knowledge-base navigation/module from the user interface and API routing.
- Removed Opportunities and placement-drive previews from the public home page.


### Student skills and forms
- Three separately stored and editable lists: Technical Skills, Programming Languages, and Professional / Soft Skills.
- Enter submits the nearest form consistently; Shift+Enter and multiline textareas remain multiline.


### Resume Studio
- Drag-and-drop ordering of resume sections, font-size and accent-colour controls, four templates, saved versions, restore, duplicate, delete, and share/revoke endpoints with view/download permission metadata.
- PDF output currently uses the browser's A4 print dialog (`Print / Save PDF`) with print CSS. It is not a server-generated PDF file and does not yet provide a guaranteed identical export across browsers.
- Resume share endpoint returns the saved resume data to a bearer-link holder until revoked/expired. The current share page is a JSON API response, not a polished public resume viewer. Treat the link as confidential.

### Personal private cloud
- Student-owned file vault, Cloudinary authenticated/raw uploads (25 MB per file), version snapshots, restore, signed short-lived download links, expiring share tokens, revocation, and deletion of stored versions.
- Cloudinary credentials are required. Actual provider-side authenticated delivery and access behaviour must be verified in the owner's Cloudinary account before production use.
- Storage capacity is governed by the configured Cloudinary plan; no unlimited storage is promised.

### Reminders and weekly reports
- Student reminder CRUD and email delivery when reminders become due.
- Weekly preparation summary email on Mondays after 09:00 server-local time, including saved task, aptitude and mock-interview counts.
- Requires email delivery configuration. Scheduler runs in the API process; keep the server online and use one API instance to avoid duplicate scheduling across replicas.

### Assessment banks
- Added 30 authored practice questions each for DBMS, OOP and DSA (90 total), with answer explanations.
- Run `npm run seed:question-banks` from `server/` after configuring MongoDB. The script inserts missing questions and preserves existing records.

## Configuration

Copy `server/.env.example` to `server/.env` and set your own values. Never place `.env` in a shared ZIP or commit it.

Required for basic API: `MONGODB_URI`, `JWT_SECRET`.

Optional service integrations:
- Gemini: `AI_API_KEY`, `AI_API_URL`, `AI_MODEL`, `AI_EMBEDDING_MODEL`.
- Web search: `TAVILY_API_KEY`.
- Cloud file storage: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and a publicly reachable `SERVER_PUBLIC_URL` for share links.
- Email: Mailjet SMTP credentials (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`).
- Student registration is direct (no registration OTP); sign-in supports email/password and optional email OTP.
- Code execution: Judge0 credentials.

## Setup

From the project root:

```bash
npm install
npm --prefix client install
npm --prefix server install
```

Copy `server/.env.example` to `server/.env`, fill the required credentials, then run:

```bash
npm run check:server
npm run dev
```

In a separate terminal, seed the new assessment banks:

```bash
cd server
npm run seed:question-banks
```

Back up MongoDB before running any migration or seeding script on a production database.

## Verification performed in this build environment

- `node --check` passed for all backend JavaScript files.
- Backend syntax-check script passed for 70 JavaScript files.
- TypeScript transpile diagnostics parsed all 50 frontend JS/JSX files with zero syntax errors.
- The 90-question seed script passed JavaScript syntax validation.
- The ZIP archive is checked after creation.

## Not certified / requires the owner's environment

- No live MongoDB, Gemini embeddings/generation, Tavily, Cloudinary authenticated delivery, Mailjet SMTP or Judge0 credentials were available for real account testing.
- A full frontend production build and browser-level UI test were not completed in this environment.
- Resume PDF output is browser print-to-PDF, not a server-generated PDF export. Resume sharing has secure token ownership/revocation/expiry controls but needs a dedicated public viewer and a real PDF export pipeline for a polished recruiter-facing experience.
- Cloudinary delivery configuration, share permissions, expiry and revocation must be tested with the owner's Cloudinary account before production.
- Scheduler runs in-process and needs a continuously running single API instance; use a durable job queue/cron service for multi-instance production deployments.
- AI quality, source relevance, privacy boundaries and provider quotas require acceptance testing with the configured accounts.

No live placements, student scores, employer vacancies or external service successes are fabricated in this archive.

## Follow-up validation
- Rewrote the Private Cloud page to remove the invalid `await` placement reported by Vite in the earlier archive.
- `npm run check:all` passed in the build workspace: 70 backend JavaScript files and 50 frontend JavaScript/JSX files.
- Checked 52 frontend source files for unresolved relative imports: zero unresolved local imports.
- A full Vite production build and real browser acceptance test remain unverified in this Linux workspace because the provided dependency archive contains Windows-only Rolldown native binaries. Run `npm install` on the target Windows machine and `npm run build` there to verify its platform-specific build.
- Third-party live integration tests still require the owner's valid service credentials and active accounts.

## Enquiry and shortlist email update (18 Nov 2026)

- Public enquiries now persist in MongoDB collection `enquiries` through `POST /api/public/enquiries`.
- Admin manages submissions at `Admin Dashboard -> Official Enquiries`; API access is restricted to the admin role.
- Admin/recruiter status updates to Shortlisted or Selected attempt an email to the student's registered address using the shared configured email service, in addition to the in-app notification.
- Homepage opportunities and placement-drive preview were removed; the home page focuses on KMV information, success stories, career resources and campus notices.
- Syntax checks passed, but production build, live database, provider delivery and full responsive browser QA still require testing in the user's configured environment.

## Additional update — 18 Nov 2026

### Implemented in source
- Gemini configuration remains available for AI-assisted career guidance, skill-gap analysis and interview feedback.
- Configurable real email sending through Mailjet-compatible SMTP; student registration now creates an active, verified account without an email OTP.
- Student registration OTP UI and backend requirement were removed; optional Email OTP sign-in and password-reset OTP remain.
- Admin and Recruiter Email Center, recipient permission filtering, individual delivery attempts and MongoDB email history.
- Admin enquiry email reply, automatic Replied status on successful delivery, reply history and optional new-enquiry email notification.
- Public Notices route/page, homepage verified Placement Highlights, About page redesign, interactive OpenStreetMap footer, Admin-editable footer contact and map settings.
- Baseline responsive safety rules.

### Still requires owner credentials or live acceptance tests
- Set `AI_API_KEY` in `server/.env` if using AI-assisted career preparation features.
- Configure Mailjet SMTP with an activated sender in `server/.env` and test login/password-reset/status/enquiry/staff emails in recipient inboxes.
- No SMS configuration is required. Verify that mobile number is only used as a contact field.
- Connect MongoDB and test enquiry persistence, email logs, website settings, notices, resources, success stories and all role permissions.
- Run a production Vite build and desktop/tablet/mobile browser QA on the target machine.
- Authentic local campus image assets have not been embedded because a verified downloadable source/licence was not available in this build. The About page links to KMV's official Placement Cell gallery.
- Full end-to-end testing of every Student, Admin and Recruiter module remains pending.
