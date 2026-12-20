# Binaye — deployment guide: Vercel and Railway MySQL 8

The app runs on Vercel. Its database is a MySQL 8 service on Railway, reached over the internet with verified TLS. Commands are for PowerShell in the project folder.

What was tested, and how, is in `docs/FINAL_QA_REPORT.md`, section 14. Nothing has been deployed yet: the steps inside the Railway and Vercel dashboards follow their documentation, and button names may differ slightly.

**Costs:** check the current [Railway](https://docs.railway.com/reference/pricing/free-trial) and [Vercel](https://vercel.com/docs/plans/hobby) plans before you start. Railway's trial credit is limited, its services stop when it ends, and traffic through the public database address is billed.

## 1. Before you start

- [ ] The work is committed, merged into `main` and pushed. Vercel deploys from GitHub.
- [ ] `npm ci`, `npm run lint` and `npm run build` pass on that commit.
- [ ] MySQL 8 client installed. It comes with MySQL Server on Windows:

```powershell
$mysql = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe"
```

- [ ] Use a **new PowerShell window** for sections 3 and 4 and close it afterwards. The variables set there point to the cloud database and win over `.env.local`.

Generate three secrets and keep them in a password manager. Run this three times:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

| Secret | Used for |
|---|---|
| Application database password | `binaye_app`, section 4 |
| `AUTH_SECRET` | Vercel, section 5. Not the one from `.env.local` |
| Demo account password | Section 6 |

## 2. Railway: create the database

1. Create a project, then **+ New → Database → MySQL**.
2. Choose the region in the service settings. From Lebanon, **EU West (Amsterdam)** is a good choice.
3. Open **Settings → Source** and check the image. The project needs MySQL **8**; `mysql:8.4` is the supported release line.
   - Already `mysql:8.x`: keep it.
   - `mysql:9` or `latest`: change it to `mysql:8.4`. MySQL 8 can't open files created by 9, so also delete the new, still empty volume and attach a new one at `/var/lib/mysql`. Then deploy. **Do this only now, while there is no data.**
4. In **Deployments → Logs**, wait for `ready for connections` with version 8.
5. **Settings → Networking → TCP Proxy**, port `3306`. Note the address, for example `name.proxy.rlwy.net` and port `12345`. This is the **public** address; `mysql.railway.internal` works only inside Railway.
6. Note `MYSQL_ROOT_PASSWORD` from the **Variables** tab. Never put it in Vercel.

### Get the server's certificate authority

MySQL creates its own authority (`ca.pem`) on first start. Copy it through Railway's SSH, not from the database connection, so you can trust it:

```powershell
npm i -g @railway/cli
railway login
railway link          # choose the project and the MySQL service
railway ssh "cat /var/lib/mysql/ca.pem" | Set-Content -Encoding ascii railway-ca.pem
Get-Content railway-ca.pem
```

The first time, the CLI asks to register an SSH key. The result must contain one block from `-----BEGIN CERTIFICATE-----` to `-----END CERTIFICATE-----`. If the last command shows something else, run `railway ssh`, then `cat /var/lib/mysql/ca.pem`, and copy the block by hand.

A certificate is public, not secret. `*.pem` is ignored by Git anyway. The file changes only if the volume is deleted.

### Why `verify-ca`

Railway's proxy forwards the connection without touching TLS, so the app sees MySQL's own certificate. It names no host, so `verify-identity` refuses it. `verify-ca` accepts only a certificate signed by this server's own authority, which no other server has.

## 3. Create the tables

```powershell
$env:DB_HOST = "name.proxy.rlwy.net"
$env:DB_PORT = "12345"
$env:DB_NAME = "binaye"
$env:DB_USER = "root"
$env:DB_PASSWORD = Read-Host "Railway root password"
$env:DB_SSL = "verify-ca"
$env:DB_SSL_CA = Get-Content railway-ca.pem -Raw
npm run db:setup
```

**Check the first two lines before anything else.** They must show the Railway address and TLS:

```text
Database binaye on name.proxy.rlwy.net:12345 as root
Server 8.4.x, TLSv1.3, verify-ca
```

It creates the `binaye` database, applies migrations 001–011 and the roles, and ends with `Done.` Run it again: every line must say `skip` or `check`.

| Requirement | Why |
|---|---|
| MySQL 8.0.16 or newer, 8.x | `CHECK` constraints and the `utf8mb4_0900_ai_ci` collation. MariaDB doesn't have it |
| InnoDB, foreign keys, triggers | Migration 008 protects approved payments with six triggers |
| An administrator for the setup | With binary logging on, MySQL refuses triggers from other users (`ERROR 1419`). Railway's `root` is one, so no global setting has to change |

## 4. Create the application user

The app must not use `root`. `binaye_app` can read and change rows, but can't change tables, triggers or users.

```powershell
& $mysql --ssl-mode=VERIFY_CA --ssl-ca=railway-ca.pem -h $env:DB_HOST -P $env:DB_PORT -u root -p
```

```sql
CREATE USER 'binaye_app'@'%' IDENTIFIED BY '<application database password>' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE ON binaye.* TO 'binaye_app'@'%';
SHOW GRANTS FOR 'binaye_app'@'%';
EXIT;
```

Close this PowerShell window now.

## 5. Vercel: create the project

1. **Add New → Project**, import the GitHub repository. Vercel recognizes Next.js; keep the default build settings. The `start` script isn't used there.
2. Add the variables below for **Production** only, **before** the first deployment.
3. **Settings → Build and Deployment → Node.js Version:** 22.x, the version used in the tests. Vercel may propose a newer one.
4. **Settings → Functions → Function Region:** the one nearest to the database. For Amsterdam, Frankfurt (`fra1`). The default is in the USA.
5. Deploy. Changes to variables need a new deployment.

| Variable | Value | Type |
|---|---|---|
| `DB_HOST` | `name.proxy.rlwy.net` | Config |
| `DB_PORT` | The TCP proxy port, **not** 3306 | Config |
| `DB_NAME` | `binaye` | Config |
| `DB_USER` | `binaye_app` | Config |
| `DB_PASSWORD` | Application database password | **Secret** |
| `DB_SSL` | `verify-ca` | Config |
| `DB_SSL_CA` | The whole text of `railway-ca.pem`, with its line breaks | Config |
| `AUTH_SECRET` | The new secret | **Secret** |
| `DB_POOL_SIZE` | Leave out (5), see below | — |

**Don't set** `AUTH_TRUST_HOST`, `AUTH_URL` or `NEXTAUTH_URL`. Auth.js recognizes Vercel, uses the address of each request and marks cookies as secure.

**Preview deployments** are created for other branches. Without variables they can't reach a database, which is intended: they must never use the demo data. Give them a separate database if you need them.

### Connections

Every running instance has its own pool. On Vercel it holds at most 5 connections and closes idle ones after 5 seconds, using Vercel's own helper so that a paused instance doesn't keep them. MySQL allows 151 by default, about 30 busy instances. Check with:

```sql
SHOW VARIABLES LIKE 'max_connections';
SHOW GLOBAL STATUS LIKE 'Max_used_connections';
```

Don't put a transaction-level pooler such as ProxySQL in front: billing, payments and building approval use MySQL locks that belong to one connection.

## 6. Demo accounts for every role

Accounts are created through the app, so passwords are hashed and every step is audited. Use `example.com` addresses and the demo password, never a real person's data.

1. Sign up these five at `https://<your-app>.vercel.app/signup`, signing out in between:

| Account | Role |
|---|---|
| `platform@example.com` | Platform administrator |
| `admin@example.com` | Building administrator |
| `treasurer@example.com` | Treasurer |
| `resident@example.com` | Resident |
| `multi@example.com` | Treasurer and resident |

2. Make the first one platform administrator. This is the only step in the database. Connect as in section 4, with the address typed in, then:

```sql
USE binaye;
UPDATE users SET is_platform_admin = 1 WHERE email = 'platform@example.com';
SELECT email, is_platform_admin FROM users;
```

3. As `admin`: **New Building Request**. As `platform`: **Administration → Approve**. `admin` is now the building administrator and nine expense categories exist.
4. As `admin`, **Members**: add `treasurer` (Treasurer), `resident` (Resident) and `multi` (Treasurer and Resident).
5. As `admin`, **Apartments**: add three. **Owners & tenants**: assign `resident` to one and `multi` to another.
6. As `admin`, **Apartment shares**: create a version for the current month, total 100%, approve.
7. Continue with `docs/DEMO_CHECKLIST.md` for expenses, dues and payments.

After the fifth wrong password an account is locked for about 15 minutes.

## 7. Check the deployment

- [ ] `https://<your-app>.vercel.app/login` opens, with a padlock.
- [ ] `/api/buildings` without signing in answers 401.
- [ ] Sign in, refresh, sign out. The address stays on your domain.
- [ ] Open `/buildings/1/expenses` signed out: after signing in you land on that page.
- [ ] Each account sees only its own menu, and `resident` can't open `/buildings/1/expenses`.
- [ ] Financial Overview and a statement show the same balance.
- [ ] **Logs** in Vercel show no errors.

## 8. Later

**New migration:** back up, repeat section 3 with the new version, then deploy.

**Backup.** `backups/` is ignored by Git. Keep the files private, they contain personal data:

```powershell
New-Item -ItemType Directory -Force backups | Out-Null
$dump = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe"
& $dump --ssl-mode=VERIFY_CA --ssl-ca=railway-ca.pem -h name.proxy.rlwy.net -P 12345 -u root -p --single-transaction --triggers --set-gtid-purged=OFF --result-file=backups\binaye.sql binaye
```

**Rollback:** in Vercel, promote the previous deployment. Migrations 001–011 only add things, so an older version keeps working with them.

**Stop the costs:** delete the Railway project. This deletes the database.

## 9. Problems

| Message | Cause and fix |
|---|---|
| `DB_SSL must be set` | `DB_SSL` is missing. A remote database never connects without a choice |
| `DB_SSL_CA isn't a valid certificate` | Paste the whole block again, including the BEGIN and END lines |
| `HANDSHAKE_SSL_ERROR`, certificate refused | `DB_SSL_CA` belongs to another server or a deleted volume. Copy `ca.pem` again. With `verify-identity` on Railway: use `verify-ca` |
| `Access denied for user` | Wrong password, or section 4 was skipped. `binaye_app` is refused without TLS |
| `ECONNREFUSED` or `ETIMEDOUT` | Wrong port, TCP proxy missing, or the Railway service is stopped |
| `MissingSecret` in the logs | `AUTH_SECRET` is missing in the Production environment. Redeploy after adding it |
| `ERROR 1419` during setup | The setup was not run as `root` |
| `Too many connections` | Lower `DB_POOL_SIZE`, redeploy |
