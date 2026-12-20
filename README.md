# Binaye — Building Management System

Binaye helps residential buildings manage shared expenses, monthly dues, payments and apartment statements.
Building administrators, treasurers, owners and tenants each see what their role allows.
This project is developed as part of the **TechTalks Internship Program**.

**Status:** final sprint (Sprint 4). See [docs/FINAL_QA_REPORT.md](docs/FINAL_QA_REPORT.md) for test results and open points,
and [docs/DEMO_CHECKLIST.md](docs/DEMO_CHECKLIST.md) for the presentation.

## 1. Features

- Email and password accounts, with server-side sessions that can be revoked
- Building creation requests, reviewed by a platform administrator, with duplicate detection
- Building members with one or more roles, activation and deactivation
- Apartments, owners and tenants, with full assignment history, ending and cancellation
- Versioned apartment shares that must total exactly 100%
- Shared expenses with categories, approval, rejection and linked corrections
- Monthly dues split to the cent, issued once, with supplemental runs for later changes
- Cash payments with FIFO or manual allocation, approval and full reversal
- Apartment statements, building financial dashboard and a private resident portal
- Audit records for financial and membership changes

## 2. Roles

A member can hold several roles in a building and gets the permissions of **all** of them.

| Action | Building Admin | Treasurer | Resident |
|---|---|---|---|
| Members, apartments, owners and tenants | Manage | — | — |
| Apartment shares | Create and approve | View approved | — |
| Expenses | Approve\*, reject, manage categories | Record, edit pending, correct | — |
| Monthly dues | Issue or reject drafts | Preview and create drafts | — |
| Payments | Approve\* or reject | Record, request reversals | — |
| Financial dashboard and all statements | View | View | — |
| Own apartment balance and statement | With the Resident role | With the Resident role | View |

\* Nobody approves an expense, correction or payment they recorded while another active building administrator can do it.
If there is no other, they must give a reason, which is kept in the audit history. Editing a pending expense counts as recording it.

**Platform administrators** review building requests. They have no access to a building unless they are also a member of it.

## 3. Main workflow

1. A user signs up and submits a building request. A platform administrator approves it; the requester becomes Building Admin and the default expense categories are created.
2. The administrator adds members by the email of their account, creates apartments, and assigns owners and tenants.
3. The administrator approves a share version that totals 100%.
4. The treasurer records expenses; the administrator approves them.
5. The treasurer previews a month and creates a dues draft; the administrator issues it. Issued dues are final.
6. The treasurer records payments; the administrator approves them. Mistakes are corrected with a linked reversal.
7. Residents follow their own balance and statement under **My Apartment**.

Money is stored and calculated in integer cents. Corrections are separate signed entries. They can't bring an expense, together with its approved corrections, below zero; this is checked when a correction is created, edited and approved.
A net credit from corrections lowers the balance of the apartments and never receives cash.
Details: [monthly dues](docs/BIN-17-monthly-dues.md), [payments](docs/BIN-18-payment-management.md).

## 4. Tech stack

Next.js 16 (App Router, Route Handlers), React 19, TypeScript, Tailwind CSS, MySQL 8 with mysql2, Auth.js (NextAuth v5), bcryptjs, Zod, ESLint and the Node.js test runner.

## 5. Getting started

Requirements: Node.js 22.7 or newer, MySQL 8 with its `mysql` command-line client, and an internet connection for the build (fonts are downloaded from Google Fonts).

```bash
git clone https://github.com/jihadyaghi/techtalks-binaye-.git
cd techtalks-binaye-
npm ci
```

Copy `.env.example` to `.env.local` and fill it in. Never commit `.env.local`.

| Variable | Meaning |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `AUTH_SECRET` | Encrypts session cookies. Generate it with `npx auth secret` |
| `AUTH_TRUST_HOST` | `true` to serve other computers outside Vercel, behind a proxy that sets `Host`. Without it, `npm start` serves this computer only |
| `DB_SSL`, `DB_SSL_CA` | Verified TLS for a database on another computer. Not needed locally |
| `DB_POOL_SIZE` | Optional. Connections per server instance: 10, or 5 on Vercel |
| `MYSQL_CLI` | Optional path to the `mysql` client for `npm run db:setup` |

```bash
npm run db:setup   # create or upgrade the database
npm run dev        # development, http://localhost:3000
npm run build      # production build
npm start          # run the production build
```

To deploy with Vercel and Railway, follow [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).

The first platform administrator is set in the database, after signing up in the app:

```sql
UPDATE users SET is_platform_admin = 1 WHERE email = 'admin@example.com';
```

### Database setup and migrations

`npm run db:setup` applies the files in `database/migrations` in order and can be repeated safely. Back up an existing database first.

- A migration is skipped when everything it creates exists.
- A half-applied migration stops the setup and names what is missing. The one exception is 008 with only its triggers missing: the setup creates them.
- 011 runs every time. It only adds default categories to buildings that have none.
- `ERROR 1419` in 008 means binary logging is on and the database user may not create triggers. Run the setup once as a MySQL administrator.
- Never change a migration that has been applied. Add a new file, and list what it creates in `scripts/db-setup.mjs`.

Expenses recorded before the correction limit may already be below zero. This read-only check lists them and changes nothing:

```bash
mysql -u <user> -p <database> < database/checks/expense_net_below_zero.sql
```

In PowerShell: `Get-Content database/checks/expense_net_below_zero.sql | mysql -u <user> -p <database>`

## 6. Tests and checks

```bash
npm run test:shares        npm run test:dues          npm run test:payments      npm run test:statements
npm run test:financial     npm run test:memberships   npm run test:assignments   npm run test:expenses
npm run test:database
npx tsc --noEmit           npm run lint               npm run build
```

Database suites **delete and recreate** the database in `TEST_DB_NAME`, and refuse names that don't end in `_test`. Run them one at a time:

| Command | `TEST_DB_NAME` |
|---|---|
| `npm run test:payments:db` | `binaye_payments_test` |
| `npm run test:financial:db` | `binaye_financial_test` |
| `npm run test:memberships:db` | `binaye_membership_test` |
| `npm run test:assignments:db` | `binaye_assignment_test` |
| `npm run test:migrations:db` | `binaye_preservation_test` |
| `npm run test:expenses:db` | `binaye_expenses_test` |
| `npm run test:setup:db` | `binaye_setup_test` |

For the TLS test in the last suite, also set `TEST_DB_SSL_CA_FILE` to the `ca.pem` in the MySQL data directory. Without it, that test is skipped.

PowerShell example:

```powershell
$env:TEST_DB_HOST="127.0.0.1"; $env:TEST_DB_USER="root"; $env:TEST_DB_PASSWORD="<password>"
$env:MYSQL_CLI="C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe"
$env:TEST_DB_NAME="binaye_expenses_test"; npm run test:expenses:db
```

Without `TEST_DB_HOST` the database suites are skipped, not passed.

## 7. Project structure

```text
database/checks/       Read-only data checks
database/migrations/   SQL migrations, applied in order by scripts/db-setup.mjs
docs/                  Feature notes, QA report, demo checklist
src/app/               Pages, layouts and API routes
src/components/        Interface components by feature
src/lib/               Business rules, permissions and database access by feature
tests/                 Unit and database tests
```

## 8. Authentication

Email and password sign-in built on **Auth.js (NextAuth v5)** with sessions stored in MySQL.

### How it works
- **Login** (`login()` in `src/app/actions/auth.ts`): checks the email and bcrypt password hash in `users`. Wrong email and wrong password get the same error. Inactive users (`is_active = 0`) can't log in. After 5 failed attempts an email is locked for 15 minutes. One address can attempt at most 20 sign-ups per hour. Both limits live in the memory of one server.
- **Sessions**: each login creates a row in `auth_sessions` (stored as a SHA-256 hash of a random token, valid 7 days). The browser holds only an encrypted, httpOnly cookie. Every server request checks the row still exists, hasn't expired and the user is still active.
- **Logout** (`logout()`): deletes the `auth_sessions` row and clears the cookie, so an old cookie can't be reused.
- **Route protection**: `src/proxy.ts` blocks every route except `/`, `/login`, `/signup` and `/api/auth/*` for signed-out users (pages redirect to `/login`, API routes return 401).

### Protecting your own pages and APIs
The proxy is only a quick cookie check. Always check the user in server code before reading private data:

```ts
import { requireUser, getCurrentUser } from "@/lib/dal";

// Server Component or Server Action: redirects to /login if signed out
const user = await requireUser(); // { id, name, email, isPlatformAdmin }

// Route Handler: return 401 yourself
const user = await getCurrentUser();
if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
```

See `src/app/api/me/route.ts` for an example.

## 9. Known limitations

- Payments are cash only, and reversals are always for the full amount.
- There is no email verification, password reset or invitation email. Members need an account before they can be added.
- Sign-in and sign-up limits are kept in memory, so they reset on restart and aren't shared between servers.
- Amounts in one building use one currency.

## 10. GitHub workflow

To keep our code organized and avoid conflicts, every team member must work on a separate Git branch for their assigned Jira task.
**Important: Do not push code directly to the `main` branch.**
### Step 1: Switch to main
Before starting a new task, open the project terminal and run:

```bash
git switch main
```
### Step 2: Pull the Latest Changes
Always get the latest updates from GitHub before creating a new branch.
```bash
git pull origin main
```
### Step 3: Create Your Feature Branch
Create a branch based on your assigned Jira task.

```bash
git switch -c feature/BIN-XX-short-name
```

### Step 4: Open a pull request
After pushing your branch:
1. Open the Binaye repository on GitHub.
2. Select your feature branch.
3. Click **Compare & pull request** (or open the Pull requests tab).
4. Set the base branch to `main`.
5. Add a clear title and description.
6. Link or mention your Jira task.
7. Request a code review from the team.

**Do not merge your own Pull Request before the agreed team review.**

## 11. Team members
| Name | Sprint 1 Responsibility |
|---|---|
| Jihad Ahmad Yaghi | Team Leader — Database |
| Ahmad Zaher Shaaban | Dashboard |
| Jaafar Mustafa Diab | Login Frontend |
| Othman Elias Nsair | Authentication Backend |

**Integration and Testing:** All team members.

---

**TechTalks Internship — Binaye Project**