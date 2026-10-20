// Expense categories as the committee and residents see them. Keys match the check constraint in migration 0007.
export const EXPENSE_CATEGORIES = [
  { key: "electricity", label: "Electricity (common areas)" },
  { key: "water", label: "Water and tankers" },
  { key: "security", label: "Security" },
  { key: "housekeeping", label: "Housekeeping" },
  { key: "lift_amc", label: "Lift and equipment AMC" },
  { key: "repairs", label: "Repairs and maintenance" },
  { key: "garden", label: "Garden" },
  { key: "insurance", label: "Insurance" },
  { key: "salaries", label: "Staff salaries" },
  { key: "events", label: "Events and festivals" },
  { key: "legal", label: "Legal and audit" },
  { key: "other", label: "Other" },
] as const;

export const EXPENSE_KEYS: readonly string[] = EXPENSE_CATEGORIES.map((c) => c.key);

export const expenseLabel = (key: string) => EXPENSE_CATEGORIES.find((c) => c.key === key)?.label ?? "Other";
