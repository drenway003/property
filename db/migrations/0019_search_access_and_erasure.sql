begin;
grant select,insert,update,delete on public.saved_searches to authenticated;
grant select on public.alerts to authenticated;
create or replace function public.finish_customer_purge(request_id uuid,owner_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 perform 1 from public.deletion_requests d where d.id=$1 and d.profile_id=$2 and d.status='purging' and d.due_at<=now() and d.access_revoked_at is not null for update;
 if not found or exists(select 1 from public.retention_exceptions where deletion_request_id=$1 and retain_until>now()) then return false; end if;
 perform 1 from public.profiles p where p.id=$2 and p.account_kind='customer' and p.account_state='deletion_in_progress' and not exists(select 1 from auth.users u where u.id=p.auth_user_id) for update;
 if not found or exists(select 1 from public.staff_accounts where profile_id=$2) then return false; end if;
 delete from public.support_tickets where profile_id=$2;
 delete from public.retired_media m where m.owner_id=$2;
 delete from public.listing_revisions where submitted_by=$2;
 delete from public.profiles where id=$2;
 update public.deletion_tasks set status='completed',completed_at=now(),updated_at=now() where deletion_request_id=$1;
 update public.outbox_jobs set status='completed',payload='{}'::jsonb,updated_at=now() where idempotency_key='del-'||$1::text;
 update public.deletion_requests set profile_id=null,optional_reason=null,status='completed',completed_at=now(),updated_at=now(),idempotency_key='erased-'||$1::text where id=$1;
 return true;
end $$;
revoke all on function public.finish_customer_purge(uuid,uuid) from public,anon,authenticated;
grant execute on function public.finish_customer_purge(uuid,uuid) to service_role;
commit;