// English, the source catalog. Every user-facing string on a translated screen lives here; other languages are
// partial copies of this shape and fall back to English key by key (lib/i18n.ts). Voice: docs/brand-guidelines.md §4.

export const en = {
  language: {
    label: "Language",
    names: { en: "English", te: "తెలుగు", hi: "हिन्दी", ur: "اردو" },
  },
  shell: {
    skip: "Skip to main content",
    home: "Aangan home",
    reportProblem: "Report a problem",
    inbox: "Inbox",
    inboxUnread: "Inbox, {count} unread",
    flat: "Flat {flat}",
    moneyNote: "Money goes straight to your society. Aangan never holds it.",
    waiting: "waiting",
    accountMenu: "Account menu for {name}",
    yourAccount: "Your account",
    darkMode: "Dark mode",
    logOut: "Log out",
  },
  nav: {
    main: "Main",
    home: "Home",
    complaints: "Complaints",
    dues: "Dues",
    duesReceipts: "Dues & receipts",
    transparency: "Transparency",
    notices: "Notices",
    polls: "Polls",
    documents: "Documents",
    amenities: "Amenities",
    inbox: "Inbox",
    committee: "Committee",
    overview: "Overview",
    payments: "Payments",
    collections: "Collections",
    expenses: "Expenses",
    billing: "Billing",
    members: "Members",
    flats: "Flats",
    staff: "Staff",
    activity: "Activity",
    admin: "Admin",
    groupMyFlat: "My flat",
    groupCommittee: "Committee",
    groupPlatform: "Platform",
  },
};

export type Messages = typeof en;
