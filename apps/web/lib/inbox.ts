/**
 * Inbox kinds that ask something of the person (confirm a payment, look at a new or late complaint, vote, pay).
 * Only these raise the badge; everything else is still listed in the inbox, without the nag.
 */
export const ACTION_KINDS = [
  "payment_submitted",
  "payment_rejected",
  "ticket_new",
  "ticket_reopened",
  "ticket_overdue",
  "poll",
  "dues_due_soon",
  "dues_overdue",
] as const;
