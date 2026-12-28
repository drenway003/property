-- This service-only transaction receives an HMAC, never a raw document number.
create or replace function public.submit_enrolment(person uuid, district text, details jsonb)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
declare p profiles%rowtype;
begin
  select * into strict p from profiles where id=person and account_state='active' for update;
  if not exists(select 1 from districts where id=district and enabled) then raise exception 'district unavailable'; end if;
  if details->>'kind'='identity' and p.user_verification_status in ('not_requested','info_required','expired') then
    insert into user_identities(profile_id,legal_full_name,nic_hmac_fingerprint,nic_format,nic_masked,dob)
    values(person,details->>'name',details->>'digest',details->>'format',details->>'mask',(details->>'birth')::date)
    on conflict(profile_id) do update set legal_full_name=excluded.legal_full_name,nic_hmac_fingerprint=excluded.nic_hmac_fingerprint,
      nic_format=excluded.nic_format,nic_masked=excluded.nic_masked,dob=excluded.dob,updated_at=now();
    insert into user_verifications(profile_id,assigned_district_id) values(person,district);
    update profiles set user_verification_status='pending', advertiser_category=details->>'category' where id=person;
  elsif details->>'kind'='business' and p.business_status in ('none','draft','info_required') then
    insert into business_profiles(owner_profile_id,business_type,trading_name,registration_no_normalized,district_id,status)
    values(person,details->>'type',details->>'name',details->>'registration',district,'submitted')
    on conflict(owner_profile_id) do update set business_type=excluded.business_type,trading_name=excluded.trading_name,
      registration_no_normalized=excluded.registration_no_normalized,district_id=excluded.district_id,status='submitted',updated_at=now();
    update profiles set business_status='submitted' where id=person;
  else raise exception 'enrolment unavailable';
  end if;
end $$;
revoke all on function public.submit_enrolment(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.submit_enrolment(uuid,text,jsonb) to service_role;
