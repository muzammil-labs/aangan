# Backups and restore

Aangan's free tier has no provider backups, so a GitHub Actions job backs up the database every night and proves the backup restores. Costs ₹0. Spec: [database.md §10](../specs/database.md).

## How it works

`.github/workflows/backup.yml` runs at 02:00 IST (and on demand from the Actions tab):

1. **Counts** the rows of every table (`packages/db/backup/counts.sql`).
2. **Dumps** the data of the `public` and `app` schemas, a schema-only copy for reference, and `auth.users` (id and email only) with `pg_dump`/`psql` from the `postgres:17` image.
3. **Encrypts** everything into one `aangan-<date>.tar.gz.gpg` file (AES-256, your passphrase) and uploads it as an artifact kept for 30 days. The plain files are deleted.
4. **Restore test:** decrypts that file and rebuilds the database in a throwaway Postgres: Supabase shim → every migration → `prepare-restore.sql` (empties the tables and sets aside `NOT VALID` rules, which `COPY` would otherwise check against rows from before the rule) → `auth.users` → `pg_restore --data-only` → `finish-restore.sql` (puts those rules back, still `NOT VALID`) → `verify-restore.sql`. The job fails if a ledger doesn't balance, an invoice's paid amount differs from the payments allocated to it, a payment isn't fully allocated or held as advance, a row lost its parent, or a table that had rows came back empty. So every night also proves the society books are internally consistent.

Until the two secrets below exist the job just prints a notice and passes. A failed scheduled run emails you (GitHub notifies whoever last edited the schedule).

## One-time setup (5 minutes, part of the end-of-build setup)

1. **Database URL:** Supabase → your project → **Connect** → *Session pooler* URI (port 5432), with the database password filled in.
2. **Passphrase:** make a long random one, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. **Store it in your password manager.** Without it the backups can't be opened, by anyone, including you.
3. GitHub → `muzammil-labs/aangan` → **Settings → Secrets and variables → Actions → New repository secret**:
   - `BACKUP_DATABASE_URL` = the URL from step 1
   - `BACKUP_PASSPHRASE` = the passphrase from step 2
4. **Actions → Nightly backup → Run workflow.** It should finish green in a few minutes with one artifact.

If Supabase moves the project to a newer Postgres major version, change `PG_IMAGE` and the service image in the workflow to match.

## Restoring for real

Only after deciding that the live data is lost or corrupted. Restoring into the **live** project would wipe it: `prepare-restore.sql` empties every table.

1. Download the artifact (Actions → the run → *Artifacts*) and decrypt it:
   ```bash
   gpg -d aangan-<date>.tar.gz.gpg | tar -xzf -
   ```
2. Create a **new** Supabase project (Mumbai), put its token in `apps/web/.env.local`, and run `npm run setup:supabase`. That applies every migration and the auth settings.
3. Users must exist before their profiles. Recreate them with the same ids by importing `backup/auth-users.csv` with the Supabase admin API (`auth.admin.createUser({ id, email, email_confirm: true })`). They sign in again with an email code or Google; nobody has a password to reset.
4. With the new project's session-pooler URL as `DATABASE_URL`:
   ```bash
   psql "$DATABASE_URL" -f packages/db/backup/prepare-restore.sql
   pg_restore --dbname="$DATABASE_URL" --data-only --disable-triggers --single-transaction backup/data.dump
   psql "$DATABASE_URL" -f packages/db/backup/finish-restore.sql
   psql "$DATABASE_URL" -f packages/db/backup/verify-restore.sql
   ```
   On Supabase, `--disable-triggers` needs the `postgres` role. If it's refused, run `set session_replication_role = replica;` in the same session instead.
5. Point the app at the new project (Netlify env vars), and check one society's dues and receipts against the last known figures.
