create or replace function public.my_follows() returns table(slug text)
language sql stable security definer set search_path=public,pg_temp as $$
 select p.public_slug from follows f join profiles p on p.id=f.advertiser_profile_id
 join public_profiles_view v on v.public_slug=p.public_slug
 where f.follower_profile_id=current_profile_id()
$$;
create or replace function public.change_follow(slug text, enabled boolean) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_id uuid:=current_profile_id(); target uuid;
begin
 select p.id into strict target from profiles p join public_profiles_view v on v.public_slug=p.public_slug where p.public_slug=slug;
 if enabled then insert into follows(follower_profile_id,advertiser_profile_id) values(owner_id,target) on conflict do nothing;
 else delete from follows where follower_profile_id=owner_id and advertiser_profile_id=target; end if;
end $$;
revoke all on function public.my_follows(),public.change_follow(text,boolean) from public,anon;
grant execute on function public.my_follows(),public.change_follow(text,boolean) to authenticated;
