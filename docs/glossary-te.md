# Telugu glossary and style (draft for the native reviewer)

Written 21 Oct 2026 by the build team from the wording already in `apps/web/messages/te.ts`. **Every Telugu string in the app is a draft until a native reviewer has signed it off** (`npm run i18n:status` says how many are). This page is what the drafts follow, so the reviewer can change a term once and have it changed everywhere, instead of correcting string by string. If you disagree with a choice below, change the row: that is the most useful review you can give.

*What a reviewer should check, in order, and how to send the work back: `docs/runbooks/telugu-review.md`.*

## How the drafts are written
- **Respectful, plain, neighbourly.** "మీరు", verbs ending "-ండి" ("చెల్లించండి", "సరిచూడండి"), short sentences, everyday words. Not bookish ("చేయుము"), not slangy.
- **Say what happened and what to do next** (brand guide §4). No "Oops". No exclamation marks.
- **Common English words stay in Telugu script** when that is how people say them in Hyderabad: సొసైటీ, ఫ్లాట్, కమిటీ, ట్రెజరర్, ఫోటో, లాగ్ ఇన్. **Names and standards stay Latin:** Aangan (in running Telugu text: ఆంగన్), UPI, UTR, WhatsApp, QR, PDF, GSTIN.
- **Numbers, ₹ amounts and times** stay as the app shows them (1,23,456; ₹2,750; 6:30 pm). Months and dates come from the person's language setting, not from these strings.
- **Placeholders** such as `{flat}`, `{amount}`, `{date}` must stay exactly as written (a test checks this). Move them to where Telugu word order wants them.
- **One term per idea.** If a word below is wrong, fix it here and in `te.ts` together.

## Terms
| English | Telugu (draft) | Notes |
|---|---|---|
| society | సొసైటీ | |
| flat | ఫ్లాట్ | "Flat B-304" → "ఫ్లాట్ B-304" |
| block | బ్లాక్ | |
| resident | నివాసి (plural నివాసితులు) | |
| owner / tenant | యజమాని / అద్దెదారు | |
| committee | కమిటీ | |
| president / secretary / treasurer | ప్రెసిడెంట్ / సెక్రటరీ / ట్రెజరర్ | |
| staff | సిబ్బంది | a named person: "Suresh (plumber)" stays "Suresh (ప్లంబర్)" |
| complaint | ఫిర్యాదు (plural ఫిర్యాదులు) | |
| report a problem | సమస్యను తెలపండి | the main button |
| reported | ఫిర్యాదు చేశారు | tracker step |
| assigned | అప్పగించారు | tracker step |
| on the way | దారిలో ఉన్నారు | tracker step |
| fixed | సరిచేశారు | the same verb everywhere ("సరిచేయలేదు" for not fixed). Not "బాగుచేశారు" |
| you confirm | మీరు నిర్ధారించండి | tracker step |
| closed (a complaint) | మూసివేశారు | |
| overdue / past its time | గడువు దాటింది | "Overdue since 10 Oct" → "10 Oct నుండి గడువు దాటింది" |
| due date | గడువు తేదీ | |
| dues | బకాయిలు | |
| arrears | పాత బకాయిలు | |
| maintenance | మెయింటెనెన్స్ | |
| bill / invoice | బిల్లు | |
| receipt | రసీదు | |
| payment / to pay | చెల్లింపు / చెల్లించాల్సినది | |
| paid | చెల్లించారు | |
| advance (money held) | అడ్వాన్స్ | |
| notice | నోటీసు | |
| poll / vote | పోల్ / ఓటు | |
| document | పత్రం | |
| amenity | సౌకర్యం (plural సౌకర్యాలు) | clubhouse, gym, hall |
| booking / slot | బుకింగ్ / స్లాట్ | |
| inbox | ఇన్‌బాక్స్ | |
| account | ఖాతా | |
| log in / log out | లాగ్ ఇన్ / లాగ్ అవుట్ | |
| notification | నోటిఫికేషన్ | |
| photo | ఫోటో | |
| send / save / cancel | పంపండి / సేవ్ చేయండి / రద్దు చేయండి | |
| approve / reject | ఆమోదించండి / తిరస్కరించండి | |
| confirm / check | నిర్ధారించండి / సరిచూడండి | "check" in the sense of verify |
| expense | ఖర్చు | |
| fund | నిధి | |
| transparency | పారదర్శకత | |
| emergency | అత్యవసరం | |
| call | కాల్ చేయండి | |
| today / tomorrow / this month | ఈరోజు / రేపు / ఈ నెల | |
| join (a society) | చేరండి | |

## For the reviewer
You do not need to use this app or read code.
1. **Export** the strings as a spreadsheet: `npm run i18n:export` (the build team will send you the file). Each row has the key (leave as is), the English, the draft Telugu, and a notes column.
2. Fix the Telugu column. Where a whole phrase reads wrongly, rewrite it; where a term is wrong, say so in the notes and it will be changed everywhere through this glossary.
3. Send the file back. `npm run i18n:import` applies your changes and records, for every row you went through, that **you reviewed it, and when**. The status page then counts it as reviewed; the others stay "draft".
4. A second pass on the live screens (phone screenshots) catches what a spreadsheet can't: lines that are too long, awkward breaks, wrong order of numbers and words.

Reviewer: **not yet named** (milestone 7 needs this from the founder; ideally a resident of the first pilot society).
