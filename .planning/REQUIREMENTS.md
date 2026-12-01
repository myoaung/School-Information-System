# Requirements: School Information System

**Defined:** 2026-11-06 (initialization recovery)
**Core Value:** Enterprise-ready, Myanmar-focused School Information System supporting complete daily school operations with role-specific workflows, bilingual support, and offline-first architecture.

**Sources:** `proposals/New-Requirement.md` (primary PRD), `proposals/New Requirement School.md` (detailed SIS spec), `proposals/New-Function-Requirement.md` (feature checklists), `spec.md` (original team spec, superseded where conflicting).

## v1 Requirements

Committed scope = PRD Delivery Priorities Phase 1 + Phase 2 + Acceptance Outcome. Checkbox = implemented AND verified.

### Authentication & Security

- [ ] **AUTH-01**: Users sign up with email and password (race-condition-safe registration)
- [ ] **AUTH-02**: Email verification required before account activation
- [ ] **AUTH-03**: Login issues JWT with expiry; session persists across refresh
- [ ] **AUTH-04**: Password reset via email link
- [ ] **AUTH-05**: Account lockout after repeated failed logins
- [ ] **AUTH-06**: Fine-grained RBAC — every API endpoint deny-by-default with role/permission check
- [ ] **AUTH-07**: JWT revocation (logout/invalidation) supported
- [ ] **AUTH-08**: Sensitive changes (grades, payments, admin actions, personnel) write audit log entries
- [ ] **AUTH-09**: Audit trail searchable by admin
- [ ] **AUTH-10**: Parents see only children linked to their account; students see only own records

### Academic Model & Classes

- [ ] **ACAD-01**: Academic year lifecycle (create, activate, close)
- [ ] **ACAD-02**: Curriculum defines subjects + weekly periods per grade per academic year (source of truth)
- [ ] **ACAD-03**: Class setup requires academic year, grade, section, homeroom teacher, room, capacity
- [ ] **ACAD-04**: Applying curriculum to class creates subject-teacher assignment list (no subject duplication)
- [ ] **ACAD-05**: Class readiness states: Draft → Incomplete → Ready for timetable → Active
- [ ] **ACAD-06**: Class cannot activate until all required subjects have assigned teachers
- [ ] **ACAD-07**: Teacher workload shown before new assignment approved; conflicting assignments prevented
- [ ] **ACAD-08**: Class detail workspace tabs: Overview, Curriculum & Teachers, Timetable, Students, Attendance, Assessments
- [ ] **ACAD-09**: Classes list shows year, grade, section, room, homeroom, capacity/enrollment, curriculum completion
- [ ] **ACAD-10**: Historical integrity — curriculum revisions never alter prior-year attendance, assessments, report cards, assignments

### Students

- [ ] **STUD-01**: Student lifecycle: applicant → approved → active → suspended/graduated/transferred/withdrawn → archived (state machine enforced)
- [ ] **STUD-02**: Admission/registration flow with seat limits per grade
- [ ] **STUD-03**: Student profiles: personal details, photo, blood type, allergies, emergency contacts, transport, homeroom
- [ ] **STUD-04**: Status history timeline visible to admin
- [ ] **STUD-05**: Student list filters, lifecycle summary widget on dashboard

### Attendance

- [ ] **ATT-01**: Manual attendance marking (present, absent, late, leave) by teacher
- [ ] **ATT-02**: One-click and bulk marking
- [ ] **ATT-03**: QR code attendance sessions (teacher generates token, student scans, 15-min expiry)
- [ ] **ATT-04**: Attendance correction requests/approval workflow
- [ ] **ATT-05**: Attendance reports and monthly trends (student, class, school-wide)
- [ ] **ATT-06**: Absent/late notifications pushed to parents

### Assessment & Reports

- [ ] **ASMT-01**: Assignments/homework: create, attach files, due dates, submissions, feedback, grades
- [ ] **ASMT-02**: Quizzes with auto-grading
- [ ] **ASMT-03**: Gradebook: enter marks, auto grade calculation, comments, adjustment history
- [ ] **ASMT-04**: Examination setup: schedule, question papers, mark entry, approval workflow, results release
- [ ] **ASMT-05**: Report cards with AI-generated narratives; teacher review/approve gate before release
- [ ] **ASMT-06**: Printable/exportable report cards and receipts
- [ ] **ASMT-07**: Grade release only after teacher/school approval (no premature visibility)

### Timetable

- [ ] **TIME-01**: Weekly timetable generated from subject-teacher assignments
- [ ] **TIME-02**: Conflict detection for teacher, class, and room
- [ ] **TIME-03**: Auto-generate (constraint solver) + apply workflow
- [ ] **TIME-04**: Schedule change alerts (substitutions, room changes, cancellations)

### Teacher Portal

- [ ] **TEAC-01**: Dashboard: today's classes, pending attendance, homework to review, grades due, messages
- [ ] **TEAC-02**: My timetable view (classes, subjects, rooms, periods)
- [ ] **TEAC-03**: Assigned students view with attendance summary + parent contacts
- [ ] **TEAC-04**: Lesson planning: weekly plans, curriculum progress, planned-vs-completed tracking
- [ ] **TEAC-05**: Class announcements + parent/student messaging (no private contact exposure)
- [ ] **TEAC-06**: Workload visibility before accepting further assignments
- [ ] **TEAC-07**: Employee self-service: own profile, contracts, leaves, training

### Parent Portal

- [ ] **PAR-01**: Today's child attendance, late/absence status, leave history, monthly trends
- [ ] **PAR-02**: Timetable, homework due, upcoming exams, calendar events, announcements
- [ ] **PAR-03**: Subject grades, report cards, GPA, teacher comments
- [ ] **PAR-04**: Outstanding fees, installments, due dates, payment history, downloadable receipts
- [ ] **PAR-05**: Messaging to teachers/admin, meeting requests, emergency notices
- [ ] **PAR-06**: Access to authorized records (report cards, receipts, certificates, policies)
- [ ] **PAR-07**: Proactive alerts: attendance, homework, fees, examinations, emergencies
- [ ] **PAR-08**: Child records strictly scoped to linked children

### Student Portal

- [ ] **STUP-01**: My day: today's timetable, homework, upcoming tests, events, announcements
- [ ] **STUP-02**: Personal attendance history + attendance error reporting
- [ ] **STUP-03**: Homework: instructions, attachments, submission, feedback, marks
- [ ] **STUP-04**: Learning materials: PDFs, videos, links, downloadable resources
- [ ] **STUP-05**: Progress: grades, report cards, comments, learning goals
- [ ] **STUP-06**: Exam timetable and released results
- [ ] **STUP-07**: Safe communication with assigned teachers (no private contact exposure)
- [ ] **STUP-08**: Profile + notification preferences

### Human Resources

- [ ] **HR-01**: Staff profiles: personal details, role, department, qualifications, documents, emergency contacts, employment status
- [ ] **HR-02**: Contracts: type, start/end dates, renewal reminders, salary terms, signed document storage
- [ ] **HR-03**: Recruitment: vacancy requests, candidate records, interview scheduling, offer/approval, onboarding checklists
- [ ] **HR-04**: Leave management: requests, approval workflow, leave calendar, substitute impact, payroll effects
- [ ] **HR-05**: Payroll: salary structures, allowances, deductions, tax/social-security fields, payslips, approval/audit history
- [ ] **HR-06**: Performance: goals, appraisals, observations, probation reviews, disciplinary/recognition records, development plans
- [ ] **HR-07**: Training: programs, staff assignments, completion tracking, certificates, expiry reminders
- [ ] **HR-08**: Workforce planning: workload, staffing gaps, vacancy reports, contract expirations, headcount by department
- [ ] **HR-09**: HR reporting: headcount, turnover, absence, leave, overtime, payroll summaries, expiring contracts
- [ ] **HR-10**: Approved teacher leave flags affected classes/periods needing substitute

### Finance

- [ ] **FIN-01**: Fee setup: types, amounts, year/grade/class applicability, due dates, installments, scholarships, sibling discounts, late fees, waivers
- [ ] **FIN-02**: Student billing: invoices, balances, payment plans, payment history, printable receipts
- [ ] **FIN-03**: Payment collection: cash, bank transfer, mobile wallet, online gateway; partial payments, refunds, reversals, receipt reprints
- [ ] **FIN-04**: Daily cash control: open/close sessions, collection summaries, handovers, deposit tracking, discrepancy alerts
- [ ] **FIN-05**: Accounts receivable: overdue lists, aging reports, reminders, collection notes, write-off
- [ ] **FIN-06**: Expenses & procurement: expense requests, approvals, purchase orders, suppliers, bills, reimbursements, petty cash, attachments
- [ ] **FIN-07**: Budgeting: annual/term budgets by department, actual-vs-budget, approval limits, variance alerts
- [ ] **FIN-08**: Accounting: chart of accounts, journal entries, ledger, bank reconciliation, period close, export
- [ ] **FIN-09**: Finance reports: daily collections, outstanding, income/expense, cash flow, collection by class, discounts, audit-ready
- [ ] **FIN-10**: Parent finance experience: invoices, reminders, receipts, installments, secure online-payment confirmation
- [ ] **FIN-11**: Segregated finance permissions (cashier ≠ fee-rule editor ≠ approver); no silent edits — corrections are reversal/adjustment transactions with audit trail

### Notifications & Communication

- [ ] **NOTF-01**: In-app notifications
- [ ] **NOTF-02**: Email integration (transactional: verification, alerts, reports)
- [ ] **NOTF-03**: SMS integration
- [ ] **NOTF-04**: Telegram integration (where configured)
- [ ] **NOTF-05**: Push notifications (PWA/web push)
- [ ] **NOTF-06**: Announcements with comments
- [ ] **NOTF-07**: Internal messaging between roles

### Operations

- [ ] **OPS-01**: Document management: categories, subcategories, versioning, upload/download, role-scoped visibility
- [ ] **OPS-02**: Library management: catalog, borrow/return
- [ ] **OPS-03**: Inventory management: issue/return, maintenance tracking
- [ ] **OPS-04**: AI chatbot (Claude API with regex fallback) for school queries
- [ ] **OPS-05**: Natural-language data queries via role-filtered query tools

### Administration & CTO

- [ ] **ADMN-01**: Single-school configuration: profile, branding, academic calendar, working hours, language, grading rules
- [ ] **ADMN-02**: User management: create/edit/deactivate users, role assignment, CSV/Excel import/export
- [ ] **ADMN-03**: Academic year and school settings administration
- [ ] **ADMN-04**: Data import/export procedures
- [ ] **ADMN-05**: Automated backups + documented restore/recovery procedure
- [ ] **ADMN-06**: Health checks, error tracking, monitoring/alerting
- [ ] **ADMN-07**: Quality gates: linting, unit/integration/E2E tests, CI on PRs, dependency scanning
- [ ] **ADMN-08**: Versioned/documented APIs, consistent validation/error responses, rate limiting
- [ ] **ADMN-09**: Offline readiness: local caching, queued mutations, conflict resolution, sync on reconnect (PWA)
- [ ] **ADMN-10**: Bilingual Myanmar/English UI
- [ ] **ADMN-11**: Mobile-friendly responsive design for all role portals

### AI Capabilities (PRD Phase 3 scope pulled into v1 where already built)

- [ ] **AI-01**: AI report-card narratives with teacher approval gate
- [ ] **AI-02**: Predictive analytics: at-risk student scoring, trends, intervention suggestions, alerts
- [ ] **AI-03**: AI timetable suggestions/quality analysis

## v2 Requirements

Deferred — tracked but not in current roadmap.

- **V2-01**: Parent/teacher native mobile applications
- **V2-02**: Multi-school / multi-campus operation with tenant isolation (PRD: explicitly out of scope for current release)
- **V2-03**: Grade-appropriate distinct student UIs (Grades 1–4 icon-led, 5–8, 9–12 career guidance)
- **V2-04**: Digital library access from student portal
- **V2-05**: Payment gateway live integration (provider selection pending)
- **V2-06**: QR attendance hardware/digital ID cards
- **V2-07**: Parent–teacher conference booking
- **V2-08**: Feature flags, release notes, feedback/support workflow (product governance)
- **V2-09**: Webhooks for external integrations
- **V2-10**: Seating plans, behavior/incident records, counseling referrals

## Out of Scope

| Feature | Reason |
|---------|--------|
| Multi-tenant isolation / multi-school admin | PRD explicitly excludes for current release; avoid assumptions blocking future support |
| Full LMS (per original `spec.md`) | Superseded by New-Requirement.md PRD, which requires gradebook/assignments/attendance — PRD wins |
| Kafka / Kubernetes / vector DB (per June proposal Parts) | Over-engineered for single-school deployment; SQLite/Supabase suffices |
| Telegram/SMS provider contracts | Provider selection listed as pre-implementation gap in PRD; implement behind abstraction, pick provider later |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01..10 | 5 (Security Hardening) | Pending audit |
| ACAD-01..10 | (pre-existing) | Pending audit |
| STUD-01..05 | (pre-existing) | Pending audit |
| ATT-01..06 | (pre-existing) | Pending audit |
| ASMT-01..07 | (pre-existing) | Pending audit |
| TIME-01..04 | (pre-existing) | Pending audit |
| TEAC-01..07 | 1 (HR Portal — self-service) | Pending audit |
| PAR-01..08 | (pre-existing) | Pending audit |
| STUP-01..08 | (pre-existing) | Pending audit |
| HR-01..10 | 1–2 (HR / Payroll) | Pending audit |
| FIN-01..11 | 2–3 (Finance) | Pending audit |
| NOTF-01..07 | 4 (Notifications) | Pending audit |
| OPS-01..05 | (pre-existing) | Pending audit |
| ADMN-01..11 | 5–6 (Ops/CTO) | Pending audit |
| AI-01..03 | (pre-existing) | Pending audit |
| V2-01..10 | — (v2) | Deferred |

**Coverage:**
- v1 requirements: 103 total
- Mapped to phases: 103
- Unmapped: 0 ✓

---
*Requirements defined: 2026-11-06 after initialization recovery*
*Last updated: 2026-11-06 — statuses pending codebase audit*
