-- ===========================================================================
-- Property Book — DEV/LOCAL ONLY password setter for existing Supabase Auth users
-- WARNING: NEVER run this in production! Password "123456789" is intentionally weak
-- and requested strictly for local/staging testing. Users can change it in /settings.
-- ===========================================================================

UPDATE auth.users
SET encrypted_password = crypt('123456789', gen_salt('bf')),
    updated_at = now();

-- Note: After running this in Supabase SQL Editor for dev testing,
-- sign in at /auth with any user's mobile number (e.g. 0770000101) or staff email
-- and password "123456789". Change passwords anytime in /settings -> Change password.
