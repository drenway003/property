begin;
create unique index if not exists one_open_property_review on public.property_verifications(listing_id) where status in ('pending','under_review');
create or replace function public.property_decision(p_id uuid,p_staff uuid,p_status text,p_reason text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v public.property_verifications; l public.listings; actor uuid;
begin
 select profile_id into actor from public.staff_accounts where id=p_staff and active and revoked_at is null;
 if actor is null or p_status not in ('verified','rejected','info_required','revoked') or nullif(trim(p_reason),'') is null then return false; end if;
 select * into l from public.listings where id=(select listing_id from public.property_verifications where id=p_id) for update;
 select * into v from public.property_verifications where id=p_id for update;
 if not found or l.id is null or actor=l.owner_profile_id or l.status<>'active' or l.expires_at<=now()
 or l.district_id<>v.district_id or l.owner_profile_id<>v.requester_profile_id or l.published_revision_id is distinct from v.revision_id
 or (case when p_status='revoked' then v.status<>'verified' else v.status not in ('pending','under_review') end) then return false; end if;
 update public.property_verifications set status=p_status,decision_reason=p_reason,decided_by_staff=p_staff,decided_at=now(),updated_at=now(),checklist=jsonb_build_object('evidence_and_scope',p_status='verified') where id=p_id;
 update public.listings set property_verified=(p_status='verified'),property_verified_at=case when p_status='verified' then now() end where id=l.id;
 insert into public.audit_logs(actor_profile_id,actor_staff_id,action,object_type,object_id,district_id,reason)
 values(actor,p_staff,'property.'||p_status,'property_verification',p_id::text,l.district_id,p_reason);
 return true;
end $$;
revoke all on function public.property_decision(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.property_decision(uuid,uuid,text,text) to service_role;
create or replace function public.reset_property_review() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if old.status='active' and (new.status<>'active' or new.published_revision_id is distinct from old.published_revision_id) then
  new.property_verified:=false;
  new.property_verified_at:=null;
  update public.property_verifications set status='expired',updated_at=now() where listing_id=old.id and status in ('pending','under_review','verified');
 end if;
 return new;
end $$;
create or replace trigger reset_property_review before update of status,published_revision_id on public.listings for each row execute function public.reset_property_review();
commit;