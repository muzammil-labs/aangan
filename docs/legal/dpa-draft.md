# Data processing terms between a society and Aangan (draft)

*A starting point for the lawyer, not legal advice and not ready to sign. Written in plain words so a committee can
follow it. It sits beside the pilot agreement (`docs/sales/pilot-agreement.md`). Under India's Digital Personal Data
Protection Act, 2023, the society decides why residents' data is used (the "Data Fiduciary"), and Aangan processes it
on the society's behalf (a "Data Processor"). **[VERIFY every clause with the lawyer, including the DPDP Rules'
timelines.]***

## 1. Roles
- The **society** (through its committee) decides what resident data is collected and why: running the society's
  money, complaints, notices and amenities.
- **Aangan** processes that data only to provide the app to the society and its residents, and for nothing else.

## 2. What Aangan processes
Residents' and committee members' names, email addresses, phone numbers where the society provides them, flat details,
membership and roles, dues, payments and receipts, complaints with photos and voice notes, notices, polls, bookings,
documents the committee uploads, and the society's accounts.

## 3. What Aangan promises
1. Use the data only to run the app for the society; never sell it, never use it for ads, never use residents' data
   to train AI models. (AI features stay off for a society until the AI provider is on a paid plan that doesn't
   train on the data.)
2. Keep each society's data separate from every other society's (enforced in the database and tested on every change).
3. Use only the service providers listed on the privacy page, each for its stated job, and tell the committee before
   adding one.
4. Protect the data: encrypted connections, access limited by role, encrypted nightly backups, an audit log of money
   and membership changes.
5. Tell the committee **without undue delay** if a breach affects the society's data, and help it meet its own duties
   (see `docs/runbooks/incident.md`).
6. Help the society answer residents who ask to see, correct or delete their data (much of it is self-service in the
   app's Account page).
7. On the society's request, and at the end of the service: hand over everything (the committee's "Download
   everything"), then delete the society's data within 30 days (encrypted backups age out within a further 30 days), except
   what the law requires to be kept, and say what that is and for how long (`docs/runbooks/society-deletion.md`).

## 4. What the society promises
1. Have a lawful reason to share residents' details with Aangan (for example, to run the society's dues and
   maintenance), and tell residents the society uses Aangan.
2. Import only details residents would expect the committee to hold, and keep them accurate.
3. Give committee roles only to people who need them, and remove them when they leave the committee.

## 5. Open points for the lawyer
- The exact DPDP Rules timelines for breach notification to the Board and to residents.
- Whether residents' consent is needed for any processing beyond running the society (we aim for none).
- Retention periods for financial records (receipts, ledger) under the applicable laws, and for audit logs.
- Data processed outside India: the database is in Mumbai, but email, hosting, AI, error reports and backups run
  on providers outside India. Is that acceptable as is, and what must residents be told?
