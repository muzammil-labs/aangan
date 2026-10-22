# Deleting a society's data when it leaves

*What the pilot agreement (promise 6) and the data-processing draft (§3.7) commit to, and how the founder carries it
out. There is no button for this in the app on purpose: it is rare, final, and done by the founder.*

## The promise
- The committee asks in writing (email to the grievance contact on the privacy page, or a letter from the president).
- Aangan hands over the full export first, then deletes the society's data **within 30 days** of the request.
- The nightly encrypted backups are kept for 30 days (`.github/workflows/backup.yml`), so copies inside them age out
  within **a further 30 days**. Nobody restores a deleted society from a backup.
- Anything the law requires Aangan to keep is kept only as long as required, and the committee is told what and how
  long. **[VERIFY with the lawyer: retention for receipts, ledger and audit records.]**

## Steps
1. **Confirm the request is real.** It must come from the president or secretary named in the society's committee;
   reply in writing with the date it was received. The 30 days start then.
2. **Hand over the export.** A committee member downloads it (Committee → Your society's data → Download everything),
   or the founder sends it. Send the photos and documents as files if they ask.
3. **Dry run.** From a laptop with the production keys in `apps/web/.env.local` (the society's id is the last part of
   its "Pilot review" link on `/admin`): `npm run db:erase-society -- <society-id> "<exact society name>"`. It prints how many rows, files and
   logins would go, and changes nothing. Take a backup first (the "Nightly backup" workflow).
4. **Erase.** The same command with `--erase` at the end. It first saves the list (file paths, login ids, row counts;
   no names) to `erase-report-<society-id>.json`, then in one transaction the database removes the society and every
   row under it (migrations 0038 and 0039, `platform_erase_society`; it needs the exact name, and is for the service
   role only), and keeps a note with no personal data in `platform_erasures`. Then the script deletes the stored photos
   and documents, and the logins of people who belonged to no other society (any record in another society, even an
   old one, keeps the login; platform admins in `PLATFORM_ADMIN_EMAILS` are never removed). A network error or refusal
   in that last part never loses the list: what is left is printed and saved, and
   `npm run db:erase-society -- --resume erase-report-<society-id>.json` does just that part again. Keep the file
   until the script says "Done", then delete it.
   **Never delete by hand:** the ledger refuses deletes and most tables refuse to lose their society, on purpose.
5. **Confirm in writing** to the committee: the date the data was deleted, the date the last backup holding it
   expires, and anything kept by law.
6. **Log it** below.

## Log
| Society | Request received | Export sent | Deleted | Backups expire | Kept by law |
|---|---|---|---|---|---|
| | | | | | |
