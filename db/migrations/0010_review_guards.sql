alter table public.platform_settings add column if not exists require_nic boolean not null default false, add column if not exists boost_enabled boolean not null default false;
create or replace function public.guard_listing_submission() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare p profiles%rowtype; limits platform_settings%rowtype; allowance integer;
begin
 if new.status not in ('pending_review','active') then return new; end if;
 if tg_op='UPDATE' and old.status=new.status then return new; end if;
 select * into strict p from profiles where id=new.owner_profile_id and account_state='active' for update;
 select * into strict limits from platform_settings where id=1;
 if not exists(select 1 from categories where id=new.category_id and enabled and new.listing_type=any(listing_types)) or not exists(select 1 from districts where id=new.district_id and enabled) then raise exception 'Category or district unavailable'; end if;
 if limits.require_nic and (p.user_verification_status not in ('pending','under_review','verified') or
    (new.status='active' and (p.user_verification_status<>'verified' or p.user_verified_until<=now()))) then
   raise exception 'Identity review required';
 end if;
 if (select count(*) from listing_media where listing_id=new.id and exif_stripped and moderation_status in ('approved','pending')) not between 3 and 15 then
   raise exception 'Add 3 to 15 processed photos';
 end if;
 allowance:=case when p.business_status='approved' then limits.free_business_quota else limits.free_personal_quota end;
 if limits.platform_mode='FREE' and (select count(*) from listings where owner_profile_id=p.id and id<>new.id and status in ('active','pending_review'))>=allowance then
   raise exception 'You have reached your listing limit.';
 end if;
 if new.status='active' then new.expires_at:=now()+make_interval(days=>limits.listing_expiry_days); end if;
 return new;
end $$;
drop trigger if exists guard_listing_submission on public.listings;
create trigger guard_listing_submission before insert or update of status on public.listings
for each row execute function public.guard_listing_submission();

create or replace function public.guard_photo_count() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 perform 1 from listings where id=new.listing_id for update;
 if (select count(*) from listing_media where listing_id=new.listing_id and moderation_status<>'purged')>=15 or
 exists(select 1 from listing_media where listing_id=new.listing_id and moderation_status<>'purged' and perceptual_hash=new.perceptual_hash)
 then raise exception 'Duplicate or too many photos'; end if;
 return new;
end $$;
drop trigger if exists guard_photo_count on public.listing_media;
create trigger guard_photo_count before insert on public.listing_media for each row execute function public.guard_photo_count();
