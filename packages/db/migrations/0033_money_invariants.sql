-- 0033: money invariants, checked every night (remaining-work T4).
-- The books are built so these always hold; this function says so out loud, and the nightly job (api/jobs/money-check)
-- raises an alarm if one ever doesn't, before a resident notices. It returns one row per problem, nothing when all is
-- well. Read-only; service role only.
--   ledger_unbalanced        a society's ledger debits don't equal its credits
--   invoice_paid_mismatch    an invoice's paid amount isn't its payment allocations plus the advance applied to it
--   payment_split_mismatch   a payment isn't fully accounted for: allocations + arrears + advance held ≠ amount

create function public.money_invariants() returns table (society_id uuid, problem text, ref_id uuid, expected_paise bigint, actual_paise bigint)
language sql stable security definer set search_path = ''
as $$
  select le.society_id, 'ledger_unbalanced'::text, null::uuid, sum(le.debit_paise)::bigint, sum(le.credit_paise)::bigint
    from public.ledger_entries le
   group by le.society_id
  having sum(le.debit_paise) <> sum(le.credit_paise)

  union all

  select i.society_id, 'invoice_paid_mismatch', i.id, i.paid_paise::bigint,
         (coalesce((select sum(a.amount_paise) from public.payment_allocations a where a.invoice_id = i.id), 0)
        + coalesce((select sum(le.credit_paise) from public.ledger_entries le
                     where le.ref_type = 'advance_applied' and le.ref_id = i.id and le.account = 'dues_receivable'), 0))::bigint
    from public.invoices i
   where i.paid_paise <> coalesce((select sum(a.amount_paise) from public.payment_allocations a where a.invoice_id = i.id), 0)
                       + coalesce((select sum(le.credit_paise) from public.ledger_entries le
                                    where le.ref_type = 'advance_applied' and le.ref_id = i.id and le.account = 'dues_receivable'), 0)

  union all

  select p.society_id, 'payment_split_mismatch', p.id, p.amount_paise::bigint,
         (coalesce((select sum(a.amount_paise) from public.payment_allocations a where a.payment_id = p.id), 0) + p.advance_paise + coalesce(p.arrears_paise, 0))::bigint
    from public.payments p
   where p.amount_paise <> coalesce((select sum(a.amount_paise) from public.payment_allocations a where a.payment_id = p.id), 0) + p.advance_paise + coalesce(p.arrears_paise, 0);
$$;

revoke execute on function public.money_invariants() from public, anon, authenticated;
grant execute on function public.money_invariants() to service_role;
