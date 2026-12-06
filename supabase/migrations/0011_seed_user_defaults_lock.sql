-- ----------------------------------------------------------------------------
-- 0011_seed_user_defaults_lock
--
-- seed_user_defaults is security definer and used to be executable by anon for
-- any user id (Postgres grants EXECUTE to PUBLIC by default, and Supabase also
-- grants it to anon). Revoke that, and refuse any target other than auth.uid().
-- Existing migration files are left unchanged; this replaces the function.
-- ----------------------------------------------------------------------------

create or replace function public.seed_user_defaults(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'seed_user_defaults may only target the signed-in user'
      using errcode = '42501';
  end if;

  insert into work_streams (user_id, code, name, active, tracks_expenses, notes) values
    (p_user_id, 'phv',         'PHV / Private Hire',   true, true,  'Self-employed via operator. Upload weekly operator statements as evidence.'),
    (p_user_id, 'trade_plate', 'Trade Plate Driving',  true, false, 'Paid a wage; all running costs are on the operator''s company card.'),
    (p_user_id, 'design',      'Design Work',          true, true,  null),
    (p_user_id, 'freelance',   'Freelance',            true, true,  null),
    (p_user_id, 'other',       'Other Income',         true, true,  null)
  on conflict (user_id, code) do nothing;

  insert into accounts (user_id, name, account_type, provider, opening_balance, current_balance, active) values
    (p_user_id, 'Everyday Current Account', 'current',     'Monzo',      0, 0, true),
    (p_user_id, 'Business Current Account',  'current',     'Tide',       0, 0, true),
    (p_user_id, 'Savings',                   'savings',     'Chase',      0, 0, true),
    (p_user_id, 'Tax Pot',                   'tax_pot',     'Starling',   0, 0, true),
    (p_user_id, 'Cash',                      'cash',        null,         0, 0, true)
  on conflict do nothing;
end;
$$;

revoke execute on function public.seed_user_defaults(uuid) from PUBLIC;
revoke execute on function public.seed_user_defaults(uuid) from anon;
grant execute on function public.seed_user_defaults(uuid) to authenticated;

notify pgrst, 'reload schema';
