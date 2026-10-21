import type { SupabaseClient } from "@supabase/supabase-js";

// The Today screens (migration 0023): one RPC per screen. Shapes mirror what the functions return.

export type TodayPoll = { id: string; question: string; closes_at: string; flats_voted: number; flats_total: number };
export type TodayTicket = {
  id: string;
  number: number;
  title: string;
  status: string;
  sla_due_at: string | null;
  eta_at: string | null;
  created_at: string;
  staff_name: string | null;
  fixed_by_staff: boolean;
};
export type ResidentToday = {
  polls: TodayPoll[];
  tickets: TodayTicket[];
  open_tickets: number;
  month: { billed_paise: number; collected_paise: number; fixed: number; spent_paise: number };
  notice: { id: string; title: string; pinned: boolean; created_at: string; read: boolean } | null;
};

/** A committee queue: how many wait, and the first few. `null` means the caller's role doesn't act on it. */
export type Queue<T> = { total: number; items: T[] } | null;
export type CommitteeToday = {
  payments: Queue<{ id: string; utr: string; amount_paise: number; paid_on: string; flat: string }>;
  expenses: Queue<{ id: string; description: string; vendor: string | null; amount_paise: number }>;
  overdue_tickets: Queue<{ id: string; number: number; title: string; flat: string | null }>;
  joins: Queue<{ id: string; name: string; relation: string; flat: string | null }>;
  month: {
    billed_paise: number;
    collected_paise: number;
    overdue_flats: number | null;
    fixed: number;
    fixed_on_time: number;
    notice_read_percent: number | null;
  };
  setup: { units: number; rules: number; invoices: number; residents: number; notices: number; baselines: number; upi_set: boolean };
};

export async function getResidentToday(supabase: SupabaseClient, societyId: string): Promise<ResidentToday> {
  const { data, error } = await supabase.rpc("resident_today", { p_society: societyId });
  if (error || !data) throw new Error(`resident_today failed: ${error?.message ?? "no data"}`);
  return data as ResidentToday;
}

export async function getCommitteeToday(supabase: SupabaseClient, societyId: string): Promise<CommitteeToday> {
  const { data, error } = await supabase.rpc("committee_today", { p_society: societyId });
  if (error || !data) throw new Error(`committee_today failed: ${error?.message ?? "no data"}`);
  return data as CommitteeToday;
}

/** Whole-number percentage of `part` in `whole`; 0 when there is no whole. */
export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
