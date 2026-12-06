-- ----------------------------------------------------------------------------
-- 0012_allowlist_on_sign_in
--
-- Account creation is already restricted by enforce_email_allowlist_trigger
-- (0008). Sign-in updates auth.users.last_sign_in_at, so the same allow list
-- runs there too. A non-allow-listed email cannot complete sign-in.
-- ----------------------------------------------------------------------------

drop trigger if exists enforce_email_allowlist_on_signin on auth.users;
create trigger enforce_email_allowlist_on_signin
  before update of last_sign_in_at on auth.users
  for each row
  execute function public.enforce_email_allowlist();
