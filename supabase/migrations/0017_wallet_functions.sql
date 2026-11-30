-- ============================================================================
-- 0017_wallet_functions.sql
-- Atomic money operations for the wallet (Batch C):
--   * redeem_card(code_hash)  → credit wallet + ledger row + flip card, atomically
--   * wallet_debit(...)       → spend balance on a course/subscription, atomically
-- Codes are never stored raw: the app stores sha256(code) as code_hash and
-- passes the same hash here. Convention: credits are positive amounts, debits
-- negative; transactions.balance_after holds the running balance.
-- ============================================================================

begin;

-- Redeem a top-up card into the caller's wallet. Returns JSON {ok, amount, balance} | {ok:false, error}.
create or replace function public.redeem_card(p_code_hash text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user        uuid := auth.uid();
  v_card        record;
  v_wallet_id   uuid;
  v_new_balance numeric;
  v_txn_id      uuid;
begin
  if v_user is null then
    return json_build_object('ok', false, 'error', 'Not signed in.');
  end if;

  -- Find and lock the card by its hashed code.
  select * into v_card from public.mecary_cards
   where code_hash = p_code_hash
   for update;

  if not found then
    return json_build_object('ok', false, 'error', 'Invalid code.');
  end if;

  if v_card.status = 'redeemed' then
    return json_build_object('ok', false, 'error', 'This card has already been redeemed.');
  end if;

  if v_card.status <> 'active' then
    return json_build_object('ok', false, 'error', 'This card is not active.');
  end if;

  if v_card.expires_at is not null and v_card.expires_at < now() then
    update public.mecary_cards set status = 'expired', updated_at = now() where id = v_card.id;
    return json_build_object('ok', false, 'error', 'This card has expired.');
  end if;

  -- Ensure the caller has a wallet (every user should already have one).
  select id into v_wallet_id from public.wallets where user_id = v_user for update;
  if v_wallet_id is null then
    insert into public.wallets (user_id, balance, currency, status)
    values (v_user, 0, 'DZD', 'active')
    returning id into v_wallet_id;
  end if;

  -- Credit the wallet.
  update public.wallets
     set balance = balance + v_card.face_value, updated_at = now()
   where id = v_wallet_id
   returning balance into v_new_balance;

  -- Write the ledger row.
  insert into public.transactions
    (wallet_id, type, status, amount, balance_after, reference_type, reference_id, description, created_by)
  values
    (v_wallet_id, 'card_redeem', 'completed', v_card.face_value, v_new_balance,
     'mecary_card', v_card.id, 'Card redemption', v_user)
  returning id into v_txn_id;

  -- Flip the card to redeemed.
  update public.mecary_cards
     set status = 'redeemed', redeemed_by = v_user, redeemed_at = now(),
         redemption_txn_id = v_txn_id, updated_at = now()
   where id = v_card.id;

  return json_build_object('ok', true, 'amount', v_card.face_value, 'balance', v_new_balance);
end;
$$;

-- Spend wallet balance. Returns {ok, balance, txn_id} | {ok:false, error}.
create or replace function public.wallet_debit(
  p_amount   numeric,
  p_type     txn_type,
  p_ref_type text,
  p_ref_id   uuid,
  p_desc     text
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user        uuid := auth.uid();
  v_wallet_id   uuid;
  v_balance     numeric;
  v_new_balance numeric;
  v_txn_id      uuid;
begin
  if v_user is null then
    return json_build_object('ok', false, 'error', 'Not signed in.');
  end if;
  if p_amount is null or p_amount <= 0 then
    return json_build_object('ok', false, 'error', 'Invalid amount.');
  end if;

  select id, balance into v_wallet_id, v_balance
    from public.wallets where user_id = v_user for update;
  if v_wallet_id is null then
    return json_build_object('ok', false, 'error', 'No wallet found.');
  end if;
  if v_balance < p_amount then
    return json_build_object('ok', false, 'error', 'Insufficient balance.');
  end if;

  update public.wallets
     set balance = balance - p_amount, updated_at = now()
   where id = v_wallet_id
   returning balance into v_new_balance;

  insert into public.transactions
    (wallet_id, type, status, amount, balance_after, reference_type, reference_id, description, created_by)
  values
    (v_wallet_id, p_type, 'completed', -p_amount, v_new_balance, p_ref_type, p_ref_id, p_desc, v_user)
  returning id into v_txn_id;

  return json_build_object('ok', true, 'balance', v_new_balance, 'txn_id', v_txn_id);
end;
$$;

grant execute on function public.redeem_card(text) to authenticated;
grant execute on function public.wallet_debit(numeric, txn_type, text, uuid, text) to authenticated;

commit;
