# Changelog

## [Unreleased] — Security Hardening Pass — 2026-08-14

### Fixed

**Critical**
- **SQL injection** in `server/data.js` — replaced manual string
  interpolation with parameterized (`$1`, `$2`) queries via RPC
  (migration `030_parameterized_queries.sql`). Fixed a `lastInsertRowid`
  regression introduced during the refactor by adding `RETURNING id` to
  INSERT statements.
- **Email verification tokens never expired** — tokens now expire after
  24 hours (migration `031_token_expiry.sql`); resend-verification
  endpoint is now rate-limited (3/hr per IP).

**High**
- **Notification crash** — fixed a column name mismatch
  (`read` → `is_read`) in `notificationService.js` that was crashing on
  every in-app notification.
- **Teacher ID race condition** — teacher ID generation now uses a
  retry loop with a UNIQUE constraint guard, matching the existing
  student ID generation pattern.
- **Default password policy** — accounts created with a default
  password (CSV import, admin-created accounts) now require a forced
  password change on first login (`must_change_password` flag,
  migration `032_must_change_password.sql`).
- **JWT revocation on password change** — added `password_changed_at`
  column (migration `033_password_changed_at.sql`); auth middleware now
  rejects tokens issued before a user's most recent password change,
  closing the gap where old sessions stayed valid after a password
  reset.
- **CSRF** — assessed and confirmed not applicable. Auth uses Bearer
  tokens in the `Authorization` header rather than cookies, so
  cross-origin requests cannot carry credentials automatically.

**Medium**
- **RBAC permission cache** now expires after 5 minutes instead of
  persisting indefinitely, so permission changes propagate without a
  server restart.
- **Student data export** — fixed a wrong column reference
  (`subject_id` → `course_id`).

### Migrations

Run against Supabase with:
```
node server/migrate.js
```
(Idempotent — safe to re-run. Uses `CREATE OR REPLACE` for functions.)

- `030_parameterized_queries.sql`
- `031_token_expiry.sql`
- `032_must_change_password.sql`
- `033_password_changed_at.sql`

### Tests

106/106 passing across 17 test files, including 3 new cases covering
JWT revocation behavior (old token rejected after password change, new
token accepted, no false-positive rejection for users who've never
changed their password).

### Known follow-ups (not in this pass)

- Full JWT blacklist / admin-triggered "kill session now" capability —
  deferred; the `password_changed_at` check covers the common
  real-world case (compromised account + password reset).
- PII retention policy / field-level encryption (audit finding M5) —
  out of scope for this pass.
