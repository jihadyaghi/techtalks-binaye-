# Binaye — Building Management System
Binaye is a web-based platform designed to help residential building committees and treasurers manage shared building expenses, calculate apartment contributions, and track payments efficiently.
This project is developed as part of the **TechTalks Internship Program**.

## 1. Project Status
**Current Phase:** Sprint 2 — Building, apartment and share management
The Next.js project has been initialized, the GitHub repository is ready for team collaboration, and Sprint 1 implementation has officially started.
### Sprint 1 — Authentication & User Access
Our first sprint focuses on implementing a secure authentication system.
**Sprint Goal:**
Implement a complete authentication flow that allows users to log in, access a protected dashboard, and log out securely.
**Current Tasks:**
- MySQL database setup and authentication schema
- Responsive login page
- Authentication backend
- Protected dashboard layout
- Integration and testing
All tasks are managed through Jira.

## 2. Tech Stack
| Technology | Purpose |
|---|---|
| Next.js | Full-stack React framework |
| React | User interface |
| TypeScript | Type-safe development |
| Tailwind CSS | Styling |
| ESLint | Code quality |
| MySQL | Relational database |
| npm | Package management |
| Auth.js (NextAuth v5) | Authentication (email + password) |
| mysql2 | MySQL driver |
| bcryptjs | Password hashing |
| Zod | Input validation |

## Authentication

Email/password sign-in built on **Auth.js (NextAuth v5)** with sessions stored in MySQL.

### Setup
1. Run `database/migrations/001_initial_auth_schema.sql` and `database/seeds/001_default_roles.sql` on your MySQL database.
2. `npm install`, then `npm run setup`. This creates `.env.local` from `.env.example` with a random `AUTH_SECRET` and `AUTH_TRUST_HOST=true` (it also runs automatically before `npm run dev`, `build` and `start`, and never overwrites values you set). Never commit `.env.local`.
3. Open `.env.local` and set `DB_USER`, `DB_PASSWORD` and `DB_NAME` to your MySQL database.
4. `npm run dev`. Create an account at `/signup`.

**If sign-in fails**, the login page tells you why in development:
- "Can't connect to MySQL": MySQL isn't running, or `DB_HOST`/`DB_PORT` are wrong.
- "MySQL refused the login": wrong `DB_USER`/`DB_PASSWORD`.
- "The database tables are missing": run the migrations.
- `MissingSecret` / `UntrustedHost` in the terminal: run `npm run setup`.

### How it works
- **Login** (`login()` in `src/app/actions/auth.ts`): checks the email and bcrypt password hash in `users`. Wrong email and wrong password get the same error. Inactive users (`is_active = 0`) can't log in. After 5 failed attempts an email is locked for 15 minutes.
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

## Sprint 2 — Apartments, owners & tenants, and contribution shares

### Database setup (run in this order)
1. `database/migrations/001_initial_auth_schema.sql`
2. `database/seeds/001_default_roles.sql`
3. `database/migrations/002_apartments.sql` — apartments
4. `database/migrations/003_apartment_assignments.sql` — owners & tenants (BIN-12)
5. `database/migrations/005_share_management.sql` — contribution shares and audit log
6. Optional demo data: create `admin@binaye.test`, `treasurer@binaye.test` and `resident@binaye.test` at `/signup`, then run `database/seeds/002_demo_building.sql`.

### Pages
| Page | Route | Who |
|---|---|---|
| Your buildings | `/dashboard` | everyone signed in |
| Apartment list | `/buildings/[buildingId]/apartments` | Building Admin, Treasurer |
| Add apartment | `/buildings/[buildingId]/apartments/new` | Building Admin |
| Apartment details | `/buildings/[buildingId]/apartments/[apartmentId]` | Building Admin, Treasurer |
| Edit apartment | `/buildings/[buildingId]/apartments/[apartmentId]/edit` | Building Admin |
| Owners & tenants | `/apartments/[apartmentId]/residents` | building members (Admins manage) |
| Apartment shares | `/buildings/[buildingId]/shares` | Building Admin (edit/approve), Treasurer (view approved) |

Residents can't see the building's apartment list yet (it waits for apartment-level access). Platform admins get no automatic access to buildings.

### Apartment API
All responses use `{ success: true, data }` or `{ success: false, error: { message, code, fieldErrors? } }`. IDs are strings.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/buildings/:buildingId/apartments` | sorted by floor, then number |
| POST | `/api/buildings/:buildingId/apartments` | `{ apartmentNumber, floorNumber?, occupancyStatus?, status? }` → 201 |
| GET | `/api/buildings/:buildingId/apartments/:apartmentId` | |
| PATCH | `/api/buildings/:buildingId/apartments/:apartmentId` | any of the same fields |

Errors: 401 signed out, 403 no permission, 404 not found, 409 duplicate apartment number in the building, 422 invalid fields.
The building always comes from the URL, never from the request body. There is no delete: set the financial status to `ARCHIVED`.

### Apartment fields
- `apartmentNumber`: required, trimmed, up to 20 characters, unique per building (case-insensitive).
- `floorNumber`: optional whole number from -10 to 200 (0 = ground floor, negative = basement).
- `occupancyStatus`: `VACANT` | `OWNER_OCCUPIED` | `TENANT_OCCUPIED`.
- `status` (financial status): `ACTIVE` | `INACTIVE` | `ARCHIVED`. Only `ACTIVE` apartments are included in new share versions.

The values live in `src/lib/apartments/constants.ts` and match the database enums.

### Share API
See `/api/buildings/:buildingId/share-versions` (list, create), `.../:versionId` (view, change month), `.../:versionId/items` (save shares), `.../:versionId/approve`, and `/api/buildings/:buildingId/shares/applicable?month=YYYY-MM`. An approved version must total exactly 100.0000%, approved versions are read-only, and a building can't have two approved versions for the same month.

## 3. Getting Started
### Step 1: Clone the Repository
Open your terminal and run:
```bash
git clone https://github.com/jihadyaghi/techtalks-binaye-.git
```
### Step 2: Navigate to the Project
```bash
cd techtalks-binaye-
```
### Step 3: Install Dependencies
```bash
npm install
```
### Step 4: Start the Development Server
```bash
npm run dev
```
### Step 5: Open the Application
Open your browser and visit:
http://localhost:3000
The Next.js application should now be running locally.

## 4. Project Structure
The project uses the Next.js App Router.

```text
techtalks-binaye-/
├── public/                 # Static assets
├── src/
│   └── app/                # Pages, layouts, and styles
├── package.json            # Dependencies and scripts
├── package-lock.json       # Dependency lockfile
├── tsconfig.json           # TypeScript configuration
├── next.config.ts          # Next.js configuration
├── .gitignore              # Ignored files
└── README.md               # Project instructions
```

## 5. GitHub Collaboration & Branching Workflow
To keep our code organized and avoid conflicts, every team member must work on a separate Git branch for their assigned Jira task.
**Important: Do not push code directly to the `main` branch.**
### Step 1: Switch to Main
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
**Sprint 1 Branch Names:**

| Jira Task | Developer | Branch Name |
|---|---|---|
| BIN-2 — Database | Jihad | `feature/auth-database` |
| BIN-3 — Login Page | Jaafar | `feature/login-page` |
| BIN-4 — Authentication Backend | Othman | `feature/auth-backend` |
| BIN-5 — Dashboard | Ahmad | `feature/dashboard` |
For example, Jaafar should run:
```bash
git switch -c feature/login-page
```
This creates a new branch and switches to it automatically.
### Step 4: Work on Your Task
Implement your assigned feature in your own branch.
You can check your current branch using:
```bash
git branch --show-current
```
Make sure you are not working directly on `main`.

#### Step 6: Push Your Branch to GitHub
Push your changes using:

```bash
git push -u origin feature/BIN-3-login-page
```
Replace the branch name with your own branch.
For future pushes on the same branch, you can normally use:
```bash
git push
```
### Step 7: Create a Pull Request
After pushing your branch:
1. Open the Binaye repository on GitHub.
2. Select your feature branch.
3. Click **Compare & pull request** (or open the Pull requests tab).
4. Set the base branch to `main`.
5. Add a clear title and description.
6. Link or mention your Jira task.
7. Request a code review from the team.

**Do not merge your own Pull Request before the agreed team review.**
### Step 8: After Your Pull Request Is Merged
Switch back to the main branch:
```bash
git switch main
```
Pull the latest changes:
```bash
git pull origin main
```
Now you can create a new branch for your next assigned task.

## 6. Team Members
| Name | Sprint 1 Responsibility |
|---|---|
| Jihad Ahmad Yaghi | Team Leader — Database |
| Ahmad Zaher Shaaban | Dashboard |
| Jaafar Mustafa Diab | Login Frontend |
| Othman Elias Nsair | Authentication Backend |

**Integration and Testing:** All team members.

---

**TechTalks Internship — Binaye Project**
