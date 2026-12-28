begin;
alter table public.listing_media drop constraint if exists listing_media_bucket_check;
alter table public.listing_media add constraint listing_media_bucket_check check(bucket in ('uploads-temp','photos-private','photos-public'));
create table if not exists public.retired_media(object_key text primary key,bucket text not null,owner_id uuid not null,created_at timestamptz default now());
alter table public.retired_media enable row level security;
revoke all on public.retired_media from anon,authenticated;
grant all on public.retired_media to service_role;
create or replace function public.publish_replacement() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare photo jsonb; old_image public.listing_media;
begin
 if new.published_revision_id is not distinct from old.published_revision_id then return new; end if;
 select snapshot->'photo' into photo from public.listing_revisions where id=new.published_revision_id and listing_id=new.id and review_status='approved' and submitted_by=new.owner_profile_id;
 if photo is null then return new; end if;
 select * into strict old_image from public.listing_media where id=(photo->>'media_id')::uuid and listing_id=new.id for update;
 if not starts_with(photo->>'object_key','processed/'||new.owner_profile_id||'/'||new.id||'/') then raise exception 'Wrong image'; end if;
 insert into public.retired_media(object_key,bucket,owner_id) values(old_image.object_key,old_image.bucket,new.owner_profile_id) on conflict do nothing;
 update public.listing_media set object_key=photo->>'object_key',bucket='photos-private',perceptual_hash=photo->>'hash',size_bytes=(photo->>'size')::bigint,moderation_status='approved',revision_id=new.published_revision_id where id=old_image.id;
 return new;
end $$;
create or replace trigger publish_replacement before update of published_revision_id on public.listings for each row execute function public.publish_replacement();
create unique index if not exists unique_listing_alert on public.alerts(profile_id,link_path) where kind='saved_search';
create or replace function public.match_searches() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if new.status='active' and old.status<>'active' then
 insert into public.alerts(profile_id,kind,title,body,link_path)
 select distinct s.profile_id,'saved_search',new.title,new.public_location_label,'/listings/'||new.slug
 from public.saved_searches s join public.profiles p on p.id=s.profile_id
 where s.alerts_enabled and p.account_state='active' and p.notification_prefs->>'alerts'='true' and s.profile_id<>new.owner_profile_id
 and coalesce(s.filters->>'district','') in ('',new.district_id)
 and coalesce(s.filters->>'purpose','') in ('',new.listing_type)
 and position(lower(coalesce(s.filters->>'q','')) in lower(new.title||' '||new.public_location_label))>0
 and s.filters->>'version'='pb1'
 on conflict do nothing;
 end if;
 return new;
end $$;
create or replace trigger match_searches after update of status on public.listings for each row execute function public.match_searches();
commit;