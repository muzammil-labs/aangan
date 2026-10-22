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
3. **Delete.** Run the deletion function for that society on production (next-steps plan **E8**: a service-role-only
   database function, tested in PGlite and rehearsed on staging, that removes the society and everything under it,
   including stored photos and documents, and writes a platform audit record). **Until E8 is built, do not delete by
   hand:** the ledger refuses deletes and most tables refuse to lose their society, on purpose.
4. **Remove the people.** Accounts whose only membership was in that society are deleted with their sign-in; people
   who also belong to another society keep their accounts, minus this society.
5. **Confirm in writing** to the committee: the date the data was deleted, the date the last backup holding it
   expires, and anything kept by law.
6. **Log it** below.

## Log
| Society | Request received | Export sent | Deleted | Backups expire | Kept by law |
|---|---|---|---|---|---|
| | | | | | |
