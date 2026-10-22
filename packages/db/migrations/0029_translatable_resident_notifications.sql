-- 0029: the notifications residents get most can be read in their language (milestone 7; follows 0026).
-- Complaint updates, replies and payment outcomes are written as English by several functions (0003, 0005, 0008,
-- 0017, 0019). Rather than rewrite each, a trigger recognises the fixed English titles those functions write and
-- attaches a message key with the values in it. The English stays as written, and is what shows when a title doesn't
-- match (for example if a function's wording changes later): nothing is ever lost, only untranslated.
-- Human words (a committee member's note, a reply) are never translated; they stay as the body.

create function app.inbox_items_derive_msg() returns trigger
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
    else
      m := regexp_match(t, '^Complaint #(\d+): assigned to (.+)$');
      if m is not null then
        v_key := 'inboxMsg.ticket.assigned';
        v_vars := jsonb_build_object('number', m[1], 'staff', m[2]);
      else
        m := regexp_match(t, '^Complaint #(\d+): work started$');
        if m is not null then
          v_key := 'inboxMsg.ticket.started';
          v_vars := jsonb_build_object('number', m[1]);
        else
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
      end if;
    end if;
  elsif new.kind = 'ticket_comment' then
    m := regexp_match(t, '^New reply on complaint #(\d+)$');
    if m is not null then
      v_key := 'inboxMsg.ticket.reply';
      v_vars := jsonb_build_object('number', m[1]);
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
  end if;

  if v_key is not null then
    new.msg := jsonb_build_object('key', v_key, 'vars', v_vars);
  end if;
  return new;
end
$$;

create trigger inbox_items_derive_msg before insert on public.inbox_items
  for each row execute function app.inbox_items_derive_msg();
