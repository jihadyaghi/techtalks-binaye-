# Binaye — final QA report

Date: 20 December 2026 · Branch: `feature/dashboard-financial-overview` (on top of `c2ffffe`) · Changes are not committed yet.

## 1. Result

| Purpose | Verdict |
|---|---|
| Internship demo | **CONDITIONALLY READY**: no known defect blocks it. Complete the three steps below first |
| Production with real users | **NOT READY**: see sections 9 and 13 |

Every check in sections 5, 6, 12 and 14 was run again on 20 December 2026 on the final code, in an isolated environment: Linux, Node.js 22, MySQL 8.0.46 and 8.4.8, Chromium. Reported by the team lead from the project computer before the deployment preparation: production build, migrations 001–011 on `binaye_dev` and their repetition, sign-in with `npm start`, and the check of older expense data in section 8.

Before the demo, on the project computer:

1. Run `npm ci` (there is a new package), `npm run lint` and `npm run build`.
2. Commit, then follow `docs/DEPLOYMENT_GUIDE.md`, or start locally with `npm start`.

## 2. Problems confirmed and fixed

| # | Problem | Root cause | Fix |
|---|---|---|---|
| 1 | Creating a custom expense category failed | The insert used `created_by`, which the table lacked | Migration 010 (already written, uncommitted) verified; the creator is stored |
| 2 | A member with Admin and Treasurer roles couldn't record expenses | Only the strongest role counted | Expense permissions are the union of all active roles, in API, pages and buttons |
| 3 | A member with management and Resident roles couldn't open the resident portal | Same cause, in pages and navigation | All roles are used; **My Apartment** appears in the menu |
| 4 | Opening the categories list wrote to the database, with a second list of defaults | `ensureDefaultCategories` ran in a GET | Reads never write; one list; migration 011 covers older buildings without defaults |
| 5 | Payment form read `12,50` as 1,250.00 | All commas were removed before parsing | Commas are accepted only as complete thousands groups |
| 6 | Expense form accepted `12x34` in the browser | `\.` in a JavaScript string became `.` | The form uses the API's own validation and shows its message |
| 7 | One net-negative first run for a month made every affected statement, for any period containing it, fail with error 500 | The statement ledger refuses negative `DUE` entries, while the dues rules allow credits | Negative dues are shown as credit adjustments, as documented in BIN-17 and BIN-18 |
| 8 | `created_at` and `reviewed_at` could differ by 2–3 hours | `CURRENT_TIMESTAMP` used the MySQL server's time zone, but was read as UTC | Every database connection runs in UTC |
| 9 | Expense pagination ignored the status filter | The total was counted without it | The total follows every filter; the summary cards say what they count |
| 10 | Expense access skipped the "building is approved" check | Separate role query | All financial modules share one role query |
| 11 | A role removed during a waiting request still worked for that request | Permission was checked only before the lock | Expenses and dues check again under the building lock |
| 12 | A half-applied migration was reported as applied | The setup checked one table per migration | Every created object is checked. Migration 008 without its triggers is repaired; anything else stops with a list |
| 13 | Expense audit records went to a separate, unused table; category changes had none | Leftover table in migration 006 | All are written to `audit_logs`. Old records stay in `audit_log` |
| 14 | Issuing dues didn't take the finance lock that BIN-18 asks for | Never implemented | It now shares the lock with payment approvals |
| 15 | Saving a pending expense left the old edit form open | The page navigated to itself | Returns to the updated details |
| 16 | With `npm start`, signing in or up returned to the login page without any message | Auth.js refuses all requests in production until the host is trusted, and `.env.local` has no such setting. `npm run dev` hides it | `npm start` now uses `scripts/start.mjs`. Without `AUTH_TRUST_HOST` or `AUTH_URL` it serves this computer only, where trusting the host is safe. It refuses to open another address unconfigured |
| 17 | The expense form refused `1,250.75` without saying why, while the payment form accepts it | Two parsers with different rules | The message now says that commas aren't allowed. The rules are unchanged |
| 18 | About ten people opening dashboards, statements or **My Apartment** at once could freeze the whole app until a restart | These requests took a database connection, then needed a second one to check the session. With the pool full, all waited for each other | The session is checked first. 40 simultaneous requests: none answered before, all answered after, even with a pool of one |
| 19 | Behind a proxy on another server, signing in could lead to the start page instead of the requested one | The redirect contained the server's internal address | It contains only the path |

Interface fixes: duplicate header on expense pages; owners and tenants page had no navigation (now inside the building, the old address redirects); apartment details link to the statement; stale answers while searching expenses; double submission; unhandled network errors in expenses; phone overflow on Monthly dues; misleading labels for activity and pending approvals; header and sign-out on My Buildings and My Requests; Google button, demo notice, "Coming Soon", "later sprint" text and default Next.js title removed.

Checked and already correct: membership rules, last administrator protection, assignment rules and cancellation, eligible residents list, share rules, largest-remainder rounding, payment allocation, reversals, idempotency, resident privacy, parameterized SQL, safe login redirects.

## 3. Security

Added: security headers (no framing, no MIME sniffing, limited referrer, basic content policy), a limit of 20 sign-ups per hour per address, bounded memory for login limits, and a password limit in bytes (bcrypt ignores everything after byte 72). Error responses contain no database details. `npm audit`: 0 vulnerabilities. No secret is tracked by Git; `.env.local` is ignored and was never committed.

## 4. Database

- `010_expense_category_creator.sql`: nullable `created_by`, index and foreign key.
- `011_default_expense_categories.sql`: adds the nine defaults only to buildings with no default category. It never updates, merges or deletes, and can be repeated.

Verified: fresh install, repeat, upgrade of a populated 009 database (schema identical to a fresh one, data kept), repair of 008, refusal of partial 008 and 010. Also tested as a database user without the SUPER privilege, where 008 stops with `ERROR 1419` and the next run completes it.

## 5. Automated tests

| Suite | Passed | | Suite (real MySQL) | Passed |
|---|---|---|---|---|
| shares | 29 | | payments | 32 |
| dues | 13 | | financial | 22 |
| payments | 28 | | memberships | 29 |
| statements | 46 | | assignments | 18 |
| financial | 97 | | migration 009 preservation | 1 |
| memberships | 95 | | expenses (new) | 37 |
| assignments | 207 | | setup script (new) | 5 |
| expenses (new) | 22 | | | |
| database settings (new) | 8 | | | |
| **Total** | **545** | | **Total** | **144** |

689 passed, 0 failed, 0 skipped, on the final version. The 144 database tests also pass on MySQL 8.4.8. Before the changes the same commands gave 512 and 102. On 19 December the new tests were also checked against deliberately broken code: they fail without the statement fix, the UTC setting, the limit check on approval, or the transaction isolation level. Before the two decisions were added, all suites also passed with MySQL set to +02:00; that run was not repeated.

Section 8 is covered by 7 new unit tests and 16 new database tests: sole and multiple administrators, inactive memberships and accounts, missing and short reasons, corrections, edited entries, an administrator added while an approval waits, the exact zero limit, several corrections, edits, five simultaneous approvals, credits on paid dues, and older data.

TypeScript (application and tests), ESLint, `git diff --check` and the production build pass. `npm audit`: 0 vulnerabilities. The isolated environment can't reach Google Fonts, so its build replaced only the font download, through an environment variable outside the project. On a fresh clone, build once before `npx tsc --noEmit`, because Next.js generates some of the types.

## 6. Browser tests

| Run | Database | Passed | Failed | Skipped |
|---|---|---|---|---|
| Regression: both decisions in section 8 and the main workflows | `binaye_final_qa_test`, created empty | 129 | 0 | 0 |
| Final functional test: section 12 | `binaye_final_qa_test`, created empty | 454 | 0 | 0 |
| Regression as on Vercel: section 14 | MySQL 8.4.8 with TLS, pool of one | 129 | 0 | 0 |
| Final functional test as on Vercel: section 14 | MySQL 8.4.8 with TLS, default pool | 454 | 0 | 0 |

The first two ran against the production build started with `npm start`, without `AUTH_TRUST_HOST`. The main workflows were done through the pages; permission checks and some setup steps called the API from the signed-in browser. The browser scripts are not part of the project. No page logged a browser error or an unexpected API error.

Not covered: Firefox and Safari, real phones, screen readers, and load testing beyond problem 18.

## 7. Changed files

- **Database:** `database/migrations/010`, `011`, `database/checks` (new), `scripts/db-setup.mjs`
- **Expenses:** `src/lib/expenses/*` (new `policy.ts`), `src/app/components/expenses/*`, expense pages, approve route
- **Finance:** `src/lib/payments/money.ts`, `src/lib/statements/repository.ts`, `src/lib/dues/{permissions,service}.ts`, `src/lib/db.ts`, `src/lib/audit.ts`
- **Roles and navigation:** `src/lib/buildings/{access,categories}.ts`, `BuildingShell.tsx`, resident page, dashboard layout, new residents page
- **Accounts and security:** `src/lib/auth/{rate-limit,validation}.ts`, `src/app/actions/auth.ts`, `src/auth.config.ts`, `next.config.ts`, login, signup and onboarding
- **Deployment:** `src/lib/database/connection-config.mjs` (new), `src/lib/db.ts`, `scripts/db-setup.mjs`, `@vercel/functions` in `package.json`
- **Connection use:** `src/lib/financial/*`, `src/lib/statements/{permissions,service}.ts`
- **Start:** `scripts/start.mjs` (new) and the `start` command in `package.json`
- **Tests:** `tests/database` (new), `tests/expenses`, `tests/expense-integration`, `tests/setup`, additions in `tests/payments`
- **Documents:** `README.md`, this report, `docs/DEMO_CHECKLIST.md`, `docs/DEPLOYMENT_GUIDE.md`, `.env.example`, `docs/qa-evidence`

## 8. Business decisions

Both open questions were decided by the team lead on 19 December 2026 and are implemented.

### Decision 01 — approving your own expense

- Nobody approves an expense or correction they recorded while another active administrator, with an active account, can do it (`SELF_APPROVAL_NOT_ALLOWED`, 403).
- If there is no other, they need a reason of 5 to 2,000 characters (`SELF_APPROVAL_REASON_REQUIRED`, 400).
- The audit record holds the approver, who recorded and edited the entry, `selfApproval` and the reason.
- The check runs inside the approval transaction, under the building lock that membership changes also take.
- **Interpretation:** editing a pending entry counts as recording it. Otherwise an administrator with both roles could raise the amount of someone else's expense and approve it. If every administrator is involved, each may approve with a reason, so no entry gets stuck.
- Rejecting your own entry stays possible, as for payments.

### Decision 02 — correction limit

- Original amount + approved corrections can't go below zero (`CORRECTION_EXCEEDS_EXPENSE`, 409). Exactly zero is allowed.
- Checked under the building lock when a correction is created, edited and approved. Pending and rejected corrections don't count. A correction refused at approval stays pending and can be edited or rejected.
- Positive corrections are never refused, also on older expenses that are already below zero.
- Negative dues, credits and signed adjustments work as before. Correcting an expense that was billed and paid gives a supplemental credit that matches in payments, statement and balance.
- **Older data:** nothing is changed automatically. `database/checks/expense_net_below_zero.sql` lists violations and is read-only. It was tested on test data; the project database was not accessed, so its result there is **unknown until you run it**.

Other choices: expense dates and billing months are limited to 2000–2099, the dashboard's range; new audit records use `audit_logs` without moving old ones; the "Join a building" card explains how to be added.

## 9. Known limitations and production hardening

- Creation times stored before this change are not rewritten. Building requests, memberships, apartments and share versions from before it can show 2–3 hours later than they happened. Financial dates and amounts are unaffected.
- Edits made to a still-pending expense before this version were logged in the old `audit_log` table, so they don't count as "recorded" in decision 01. The person who created it always counts.
- The first resident statement shows the apartment's earlier balance as one amount, without details, by existing design.
- Sign-up still says when an email is already registered. Hiding it needs email verification.
- Before production: shared rate limits, email verification and password reset, a script content policy with nonces, HTTPS with HSTS, backups and monitoring, a database user with limited rights, and continuous integration.
- `tests/fixtures/dependency-migrations` and the sample SVG files in `public` are no longer used and can be deleted.

## 10. Commits and merge order

PowerShell, in the project folder:

```powershell
git add .gitignore database scripts src/lib/database src/lib/db.ts package.json package-lock.json tests/database tests/setup
git commit -m "feat(db): add verified TLS, serverless pool limits and safer migrations"

git add src tests next.config.ts
git commit -m "fix: enforce expense rules and member roles, and prevent connection pool deadlocks"

git add README.md .env.example docs/DEMO_CHECKLIST.md docs/DEPLOYMENT_GUIDE.md docs/FINAL_QA_REPORT.md
$shots = "01-login 07-admin-requests 11-my-buildings 15-members 24-assignments 28-shares-approved 32-self-approval-blocked 36-dues-issued 38-correction-limit 40-payment-review 45-reversal-form 47-dashboard 49-statement 51-resident-portal 60-phone-admin-financial 60-phone-resident-resident 60-tablet-admin-financial 62-resident-denied-expenses" -split " "
git add ($shots | ForEach-Object { "docs/qa-evidence/$_.jpg" })
git commit -m "docs: add deployment guide, QA report, demo checklist and selected screenshots"
```

`git status` then shows only `docs/qa-evidence/`, with the 54 screenshots that stay on this computer. Merge `feature/dashboard-financial-overview` into `integration/sprint-04`, build and test there, and merge that into `main`. The feature branch already contains all of `integration/sprint-04`, so no conflicts are expected.

## 11. Integration incident, 20 December 2026

**Symptom:** `npx tsc --noEmit` reported 17 errors in 9 files.

**Cause:** an older ZIP ("Step 35") was extracted over the finished work. Its expense code used one role per user and the old three-argument approval, so it no longer matched the other files. It also used a second component folder, `src/components/expenses`.

| File | Effect | Action |
|---|---|---|
| `src/lib/expenses/service.ts` | Both decisions in section 8, the correction limit and the `audit_logs` records were gone | Restored |
| `src/lib/expenses/permissions.ts`, `page-context.ts` | Role union and the approved-building check were replaced | Restored |
| Expense details and new expense pages | Passed the old properties | Restored |
| `src/lib/payments/money.ts` | Older version of the strict money parser. It compiled, so TypeScript did not report it | Restored |
| `src/components/expenses/` (3 files) | Obsolete duplicates with broken imports; nothing imports them | Removed |

The only component folder for expenses is `src/app/components/expenses`.

**How the extent was confirmed:** the compiler cache from the failing run holds a hash of every TypeScript file it read. Compared with the last verified version, exactly the files above differed and 278 matched. Migrations 006–011, the setup script, `package.json`, the lock file and the documents were compared directly and matched. The ZIP's versions were read before they were replaced and held no feature missing from the current code. No type check was relaxed and no `any` or `@ts-ignore` was added.

**Prevention:** commit finished work before extracting an archive over it, and don't extract that ZIP again.

Afterwards all 347 project files on the project computer were compared with the verified version: no difference, and `npx tsc --noEmit` passed there.

## 12. Final functional test, 20 December 2026

Of the 72 screenshots taken, 18 are in the repository, in `docs/qa-evidence`. They contain test accounts only.

### Pages

Each page was opened at 1440, 820 and 390 pixels wide, with every role that may use it. Checked: one title, one header, no overflow or cut text, no unnamed button or field, no leftover "Loading", no browser or API error, and every internal link opens.

| Area | Pages |
|---|---|
| Public (desktop only) | `/` (opens the sign-in page), `/login`, `/signup` |
| Account | `/onboarding`, `/dashboard` (opens My Buildings), My Buildings, new request, My Requests, request details |
| Platform admin | Building requests, request review |
| Building | Financial Overview, Members, Apartment shares |
| Apartments | List, new, details, edit, owners & tenants, statement; the old `/apartments/<id>/residents` address redirects |
| Expenses, dues | Expenses, new, details; Monthly dues, run details |
| Payments | Payments, new, details, reversal |
| Resident | My Apartment, own statement |

### Features

| Module | Tested |
|---|---|
| Authentication | Sign-up and login validation, duplicate email, wrong password, lock after five failures, no redirect to other sites, protected pages, a copied cookie is useless after sign-out |
| Buildings | Request, rejection with reason, correction and resubmission, approval, duplicate warning, two buildings, selection |
| Apartments | Create, edit, details, list, duplicate number, owner and tenant, end, cancel, history |
| Members | Add, unregistered email, change roles, several roles, deactivate, activate, last administrator |
| Shares | Draft, 105% refused, approval, second version for a later month, approved version can't change |
| Expenses | Default and custom categories, disable, create, edit, approve, reject, self-approval and its reason, positive and negative corrections, zero limit, audit |
| Dues | Preview, nothing to bill, draft, reject, issue, no second billing, supplemental and credit runs |
| Payments | Full and partial, oldest first, manual, approve, reject, reversal, second reversal refused, credit, filters |
| Dashboard, statements | Every total, month filter, date filter, reversed dates, opening and closing balance, running balance line by line |
| Resident portal | Own apartment only, no names or emails of others |

### Financial consistency

Four apartments, two months, two share versions, eight approved expenses and corrections, five issued runs, four approved payments, one rejected, one pending and one reversal. The expected amounts were calculated separately from the application:

| Apartment | Issued dues | Net payments | Balance |
|---|---|---|---|
| 1A | $764.14 | $0.00 (paid, then reversed) | $764.14 |
| 1B | $692.32 | $100.00 | $592.32 |
| 2A | $525.67 | $50.00 | $475.67 |
| 2B | $453.86 | $469.96 | −$16.10 (credit) |
| **Total** | **$2,435.99** | **$619.96** | **$1,816.03** |

The dashboard (administrator and treasurer), balances table, statements, outstanding dues and resident portal all show these amounts. They were compared twice, after the workflow and at the end.

### Permissions

Each role was refused the pages and data it may not use: resident, treasurer, administrator without the treasurer role, platform administrator without membership, outsider, inactive member and signed-out visitor. Records of one building can't be opened through another building. Addresses that don't exist give a clear message.

### Loading and error states

Thirteen pages were opened with slow answers and with the API unreachable. Each shows a loading state, then an error message.

## 13. Deployment review: Vercel and Railway MySQL 8

Nothing was deployed and no cloud service was created. The steps and all settings are in `docs/DEPLOYMENT_GUIDE.md`.

| Earlier blocker | Now |
|---|---|
| No TLS setting for MySQL | Done: `DB_SSL` and `DB_SSL_CA`, for the app and the setup script. A remote database is refused without a choice, and no setting skips verification |
| Triggers, foreign keys, MySQL 8 | Migrations 001–011 tested on 8.0.46 and 8.4.8. Railway may offer version 9; the guide says how to choose 8 |
| Migrations don't run on Vercel | By design. The guide runs them from this computer over TLS |

**Still open:** creating the two services, entering the secrets, and the checks in section 7 of the guide. Login and sign-up limits are kept in the memory of each instance, so they are weaker on Vercel.

## 14. Deployment preparation, 20 December 2026

| Subject | Tested | Result |
|---|---|---|
| TLS | A separate MySQL that accepts only TLS, with binary logging and its own certificate authority, like a hosted one | TLS 1.3 in the app and the setup |
| Refused connections | No `DB_SSL`, wrong authority, wrong host name, TLS switched off, broken certificate | All refused with a clear message |
| Local use | No TLS settings | Unchanged |
| Migrations | Fresh install and repetition, MySQL 8.0.46 and 8.4.8 | Passed |
| Privileges | Setup as administrator; the app with `SELECT`, `INSERT`, `UPDATE`, `DELETE` only | Passed. `DROP TABLE` is refused. A setup user without `SUPER` gets `ERROR 1419` with an explanation |
| Vercel build | `vercel build` with Vercel's own tool, without an account, fonts replaced | Passed. All functions run on Node.js 22 |
| Auth.js | Production build with Vercel's environment marker, behind an HTTPS proxy, without `scripts/start.mjs`, `AUTH_TRUST_HOST` or `AUTH_URL` | Sign-up, sign-in and sign-out work; cookies are `Secure`. A missing `AUTH_SECRET` is reported in the log |
| Connection pool | Browser regression with one connection; 40 simultaneous requests; idle connections | Passed; 5 open connections went to 0 within 9 seconds |

This imitates the two services; it doesn't replace the check after the real deployment. `@vercel/functions` is new: Vercel recommends it so that paused instances give their database connections back.
