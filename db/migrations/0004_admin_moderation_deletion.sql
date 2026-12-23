-- Property Book — 0004_admin_moderation_deletion.sql
-- Reports, moderation cases, appeals, support tickets,
-- genuine account deletion workflow, tasks, retention exceptions & backup replay ledger.

CREATE TABLE IF NOT EXISTS public.reports (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type       text NOT NULL CHECK (target_type IN ('listing', 'advertiser')),
  target_id         uuid NOT NULL,
  district_id       text REFERENCES public.districts(id),
  reporter_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporter_hash     text,
  reason            text NOT NULL CHECK (reason IN ('scam', 'wrong_price', 'duplicate', 'sold_rented', 'abusive', 'unsafe', 'other')),
  details           text,
  credible          boolean NOT NULL DEFAULT true,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'upheld', 'dismissed')),
  reviewed_by_staff uuid REFERENCES public.staff_accounts(id),
  resolution_note   text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz
);

CREATE TABLE IF NOT EXISTS public.appeals (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  object_type       text NOT NULL,
  object_id         uuid NOT NULL,
  original_staff_id uuid REFERENCES public.staff_accounts(id),
  assigned_staff_id uuid REFERENCES public.staff_accounts(id),
  reason            text NOT NULL,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'upheld', 'rejected')),
  decision_note     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz,
  CHECK (assigned_staff_id IS NULL OR assigned_staff_id <> original_staff_id)
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  category          text NOT NULL,
  subject           text NOT NULL,
  body              text NOT NULL,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_user', 'resolved', 'closed')),
  assigned_staff_id uuid REFERENCES public.staff_accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Genuine permanent account deletion ledger (launch-blocking requirement)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.deletion_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code      text NOT NULL UNIQUE DEFAULT ('DEL-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8))),
  profile_id        uuid, -- Nullable once hard-purged; kept as tombstone reference only
  source            text NOT NULL CHECK (source IN ('in_app', 'web_public', 'admin_assisted')),
  optional_reason   text,
  status            text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'verified', 'access_revoked', 'purging', 'completed', 'exception_review')),
  idempotency_key   text UNIQUE,
  due_at            timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  access_revoked_at timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.deletion_tasks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deletion_request_id uuid NOT NULL REFERENCES public.deletion_requests(id) ON DELETE CASCADE,
  task_name         text NOT NULL, -- e.g. unpublish_listings, revoke_sessions, purge_r2_media, purge_identity, cancel_billing
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'skipped')),
  attempts          integer NOT NULL DEFAULT 0,
  last_error        text,
  completed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (deletion_request_id, task_name)
);

CREATE TABLE IF NOT EXISTS public.retention_exceptions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deletion_request_id uuid NOT NULL REFERENCES public.deletion_requests(id) ON DELETE CASCADE,
  category          text NOT NULL CHECK (category IN ('invoice_statutory', 'legal_hold', 'fraud_prevention_marker')),
  legal_basis       text NOT NULL,
  owner_role        text NOT NULL,
  retain_until      timestamptz NOT NULL,
  storage_ref       text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Atomic account deletion initiation RPC
CREATE OR REPLACE FUNCTION public.initiate_account_deletion(
  p_profile_id uuid,
  p_source text,
  p_reason text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
) RETURNS TABLE(request_id uuid, receipt_code text, status text, due_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_req public.deletion_requests%ROWTYPE;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_req FROM public.deletion_requests WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN QUERY SELECT v_req.id, v_req.receipt_code, v_req.status, v_req.due_at;
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.deletion_requests (profile_id, source, optional_reason, status, idempotency_key, access_revoked_at)
  VALUES (p_profile_id, p_source, p_reason, 'access_revoked', p_idempotency_key, now())
  RETURNING * INTO v_req;

  -- Immediately revoke access, unpublish listings & business, revoke sessions
  UPDATE public.profiles SET account_state = 'deletion_in_progress', updated_at = now() WHERE id = p_profile_id;
  UPDATE public.user_sessions SET revoked_at = now() WHERE profile_id = p_profile_id AND revoked_at IS NULL;
  UPDATE public.listings SET status = 'removed', qr_public_phone_opt_in = false, updated_at = now() WHERE owner_profile_id = p_profile_id AND status <> 'removed';
  UPDATE public.business_profiles SET status = 'closed', updated_at = now() WHERE owner_profile_id = p_profile_id AND status <> 'closed';

  -- Queue idempotent purge worker tasks
  INSERT INTO public.deletion_tasks (deletion_request_id, task_name) VALUES
    (v_req.id, 'invalidate_caches_and_qr'),
    (v_req.id, 'stop_notifications_and_alerts'),
    (v_req.id, 'cancel_future_billing_if_any'),
    (v_req.id, 'purge_listing_media'),
    (v_req.id, 'purge_private_documents'),
    (v_req.id, 'purge_identity_and_profile'),
    (v_req.id, 'purge_auth_user')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.outbox_jobs (job_type, idempotency_key, payload)
  VALUES ('account.deletion.purge', 'del-' || v_req.id::text, jsonb_build_object('deletion_request_id', v_req.id, 'profile_id', p_profile_id))
  ON CONFLICT DO NOTHING;

  RETURN QUERY SELECT v_req.id, v_req.receipt_code, v_req.status, v_req.due_at;
END;
$$;
