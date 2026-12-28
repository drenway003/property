-- Only server-mediated actions are allowed. Lock the actor and the version before changing shared settings.
create or replace function public.apply_staff_control(actor uuid, op text, target text, flag boolean, version_seen integer, note text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare a staff_accounts%rowtype; previous jsonb; person uuid; current_version integer;
begin
 select * into strict a from staff_accounts where id=actor and active and revoked_at is null for share;
 if a.staff_role not in ('super_admin','central_admin') or length(trim(coalesce(note,'')))<3 or flag is null then raise exception 'Not allowed'; end if;
 if op='customer' then
   person:=target::uuid;
   if exists(select 1 from staff_accounts where profile_id=person) then raise exception 'Staff account'; end if;
   select jsonb_build_object('state',account_state) into strict previous from profiles where id=person and account_state in ('active','suspended') for update;
   update profiles set account_state=case when flag then 'active' else 'suspended' end,updated_at=now() where id=person;
   if not flag then
     update listings set status='paused',updated_at=now() where owner_profile_id=person and status in ('active','pending_review');
     update user_sessions set revoked_at=now() where profile_id=person and revoked_at is null;
   end if;
 else
   if a.staff_role<>'super_admin' then raise exception 'Super admin required'; end if;
   select config_version into strict current_version from platform_settings where id=1 for update;
   if version_seen is distinct from current_version then raise exception 'Refresh settings'; end if;
   if op='category' then
     select jsonb_build_object('enabled',enabled) into strict previous from categories where id=target for update;
     update categories set enabled=flag where id=target;
   elsif op='district' then
     select jsonb_build_object('enabled',enabled) into strict previous from districts where id=target for update;
     update districts set enabled=flag where id=target;
   elsif op in ('require_nic','boost_enabled') then
     select jsonb_build_object('require_nic',require_nic,'boost_enabled',boost_enabled) into previous from platform_settings where id=1;
     if op='require_nic' then update platform_settings set require_nic=flag where id=1;
     else update platform_settings set boost_enabled=flag where id=1; end if;
   else raise exception 'Unknown control'; end if;
   update platform_settings set config_version=config_version+1,updated_at=now(),updated_by=actor where id=1;
 end if;
 insert into audit_logs(actor_profile_id,actor_staff_id,action,object_type,object_id,reason,old_values,new_values)
 values(a.profile_id,a.id,'control.'||op,op,target,note,previous,jsonb_build_object('enabled',flag));
end $$;
revoke all on function public.apply_staff_control(uuid,text,text,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.apply_staff_control(uuid,text,text,boolean,integer,text) to service_role;

-- Owners cannot grant badges or bypass the moderation API.
revoke insert,update,delete on public.listings,public.profiles,public.user_identities,public.business_profiles,public.staff_accounts,public.admin_permissions,public.admin_districts,public.platform_settings,public.categories,public.districts from anon,authenticated;
