# Binaye — Building Management System
Binaye is a web-based platform designed to help residential building committees and treasurers manage shared building expenses, calculate apartment contributions, and track payments efficiently.
This project is developed as part of the **TechTalks Internship Program**.

## 1. Project Status
**Current Phase:** Sprint 1 — Implementation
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
Additional backend and authentication libraries will be documented once finalized by the team.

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