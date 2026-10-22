-- 0031: the rest of the complaint and payment notifications can be read in the person's language (follows 0029).
-- 0029 recognised the English titles written by the complaint-status and payment-outcome functions. This adds the
-- ones the committee gets (new complaint, overdue, payment to confirm, marked fixed by staff) and the ones
-- supporters and reporters get (escalated, "N more residents are affected", updates on a complaint you joined).
-- Same rule as before: anything that doesn't match keeps its stored English, and people's own words (a complaint's
-- description, a committee note) stay as the body. Replaces the function from 0029 with a superset of its patterns.

create or replace function app.inbox_items_derive_msg() returns trigger
language plpgsql set search_path = ''
as $$
declare
  t text := new.title;
  body text := coalesce(new.body, '');
  m text[];
  b text[];
  v_key text;
  v_vars jsonb;
begin
  if new.msg is not null then return new; end if;

  if new.kind = 'ticket_update' then
    m := regexp_match(t, '^Complaint #(\d+): (.+) is on the way$');
    if m is not null then
      b := regexp_match(body, '^Arriving by (.+)\.$');
      v_key := 'inboxMsg.ticket.onTheWay';
      v_vars := jsonb_build_object('number', m[1], 'staff', m[2]) || case when b is not null then jsonb_build_object('time', b[1]) else '{}'::jsonb end;
    end if;
    if v_key is null then
      m := regexp_match(t, '^Complaint #(\d+): assigned to (.+)$');
      if m is not null then
        v_key := 'inboxMsg.ticket.assigned';
        v_vars := jsonb_build_object('number', m[1], 'staff', m[2]);
      end if;
    end if;
    if v_key is null then
      m := regexp_match(t, '^Complaint #(\d+): work started$');
      if m is not null then
        v_key := 'inboxMsg.ticket.started';
        v_vars := jsonb_build_object('number', m[1]);
      end if;
    end if;
    if v_key is null then
      m := regexp_match(t, '^Complaint #(\d+): marked fixed\. Please confirm$');
      if m is not null then
        b := regexp_match(body, '^(.+) says it''s done\.$');
        if b is not null then
          v_key := 'inboxMsg.ticket.fixedByStaff';
          v_vars := jsonb_build_object('number', m[1], 'staff', b[1]);
        else
          v_key := 'inboxMsg.ticket.fixed';
          v_vars := jsonb_build_object('number', m[1]);
        end if;
      end if;
    end if;
    if v_key is null then
      -- The committee's copy when staff mark a job done from their link.
      m := regexp_match(t, '^Complaint #(\d+) marked fixed by (.+)$');
      if m is not null then
        v_key := case when body = 'No after photo.' then 'inboxMsg.ticket.markedFixedNoPhoto' else 'inboxMsg.ticket.markedFixed' end;
        v_vars := jsonb_build_object('number', m[1], 'staff', m[2]);
      end if;
    end if;

  elsif new.kind = 'ticket_comment' then
    m := regexp_match(t, '^New reply on complaint #(\d+)$');
    if m is not null then
      v_key := 'inboxMsg.ticket.reply';
      v_vars := jsonb_build_object('number', m[1]);
    end if;

  elsif new.kind = 'ticket_new' then
    -- The body is the resident's own description: kept as written.
    m := regexp_match(t, '^New complaint #(\d+): (.+)$');
    if m is not null then
      v_key := 'inboxMsg.ticket.new';
      v_vars := jsonb_build_object('number', m[1], 'title', m[2]);
    end if;

  elsif new.kind = 'ticket_overdue' then
    m := regexp_match(t, '^Overdue: complaint #(\d+) (.+)$');
    if m is not null then
      b := regexp_match(body, '^It was due (.+)\. Assign someone or update the resident\.$');
      v_key := 'inboxMsg.ticket.overdue';
      v_vars := jsonb_build_object('number', m[1], 'title', m[2]) || case when b is not null then jsonb_build_object('due', b[1]) else '{}'::jsonb end;
    end if;

  elsif new.kind = 'ticket_escalated' then
    m := regexp_match(t, '^Complaint #(\d+) was escalated$');
    if m is not null then
      v_key := 'inboxMsg.ticket.escalated';
      v_vars := jsonb_build_object('number', m[1]);
    end if;

  elsif new.kind = 'ticket_supported' then
    m := regexp_match(t, '^Complaint #(\d+): (\d+) more residents? (?:is|are) affected$');
    if m is not null then
      v_key := 'inboxMsg.ticket.supported';
      v_vars := jsonb_build_object('number', m[1], 'count', m[2]::int);
    end if;

  elsif new.kind = 'ticket_supported_update' then
    -- "Complaint #N you joined: <what happened>"; the body is the staff or committee note, kept as written.
    m := regexp_match(t, '^Complaint #(\d+) you joined: (assigned to .+|work started|marked fixed|confirmed fixed|reopened|escalated to the committee|updated)$');
    if m is not null then
      if m[2] like 'assigned to %' then
        v_key := 'inboxMsg.ticket.joinedAssigned';
        v_vars := jsonb_build_object('number', m[1], 'staff', substr(m[2], length('assigned to ') + 1));
      else
        v_key := 'inboxMsg.ticket.joined' || case m[2]
          when 'work started' then 'Started'
          when 'marked fixed' then 'Fixed'
          when 'confirmed fixed' then 'Confirmed'
          when 'reopened' then 'Reopened'
          when 'escalated to the committee' then 'Escalated'
          else 'Updated' end;
        v_vars := jsonb_build_object('number', m[1]);
      end if;
    end if;

  elsif new.kind = 'payment_confirmed' then
    m := regexp_match(t, '^Payment received · receipt (.+)$');
    if m is not null then
      -- A UPI payment the treasurer confirmed, or a cash/cheque payment recorded at the office.
      v_key := case when body ~ '^Your \S+ payment has been recorded' then 'inboxMsg.payment.recorded' else 'inboxMsg.payment.confirmed' end;
      v_vars := jsonb_build_object('receipt', m[1]);
    end if;

  elsif new.kind = 'payment_rejected' then
    m := regexp_match(t, '^Payment not found: UTR (\d+)$');
    if m is not null then
      v_key := 'inboxMsg.payment.rejected';
      v_vars := jsonb_build_object('utr', m[1]);
    end if;

  elsif new.kind = 'payment_submitted' then
    m := regexp_match(t, '^Payment to confirm: (.+)$');
    if m is not null then
      b := regexp_match(body, '^UTR (\d+) · (₹[\d,.]+)$');
      v_key := 'inboxMsg.payment.toConfirm';
      v_vars := jsonb_build_object('ref', m[1]) || case when b is not null then jsonb_build_object('utr', b[1], 'amount_text', b[2]) else '{}'::jsonb end;
    end if;
  end if;

  if v_key is not null then
    new.msg := jsonb_build_object('key', v_key, 'vars', v_vars);
  end if;
  return new;
end
$$;
