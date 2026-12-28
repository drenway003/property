begin;
create or replace function public.detach_draft_photo(p_listing uuid,p_owner uuid,p_position integer,p_total integer)
returns integer language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare item public.listings; ids uuid[]; ord integer[]; removed integer; image public.listing_media;
begin
 select * into strict item from public.listings where id=p_listing and owner_profile_id=p_owner and status in ('draft','rejected','expired') for update;
 select array_agg(id order by sort_order,created_at) into ids from public.listing_media where listing_id=p_listing and exif_stripped and moderation_status in ('pending','approved');
 if cardinality(ids) is distinct from p_total or p_total not between 1 and 15 or p_position not between 0 and p_total-1 then raise exception 'Refresh gallery'; end if;
 select array_agg(coalesce((item.attributes->'photo_order'->>n)::int,n) order by n) into ord from generate_series(0,p_total-1)n;
 removed:=ord[p_position+1];
 select * into strict image from public.listing_media where id=ids[removed+1] and listing_id=p_listing for update;
 if not starts_with(image.object_key,'processed/'||p_owner||'/'||p_listing||'/') then raise exception 'Invalid image'; end if;
 insert into public.retired_media(object_key,bucket,owner_id) values(image.object_key,image.bucket,p_owner);
 delete from public.listing_media where id=image.id;
 update public.listing_media m set sort_order=u.n-1,is_cover=(u.n=1)
 from unnest(array_remove(ids,image.id)) with ordinality u(id,n) where m.id=u.id;
 select coalesce(array_agg(case when v>removed then v-1 else v end order by n),'{}'::int[]) into ord from unnest(ord) with ordinality t(v,n) where v<>removed;
 update public.listings set attributes=coalesce(attributes,'{}'::jsonb)||jsonb_build_object('photo_order',ord,'photo_count',p_total-1),updated_at=now() where id=p_listing;
 return p_total-1;
end $$;
revoke all on function public.detach_draft_photo(uuid,uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.detach_draft_photo(uuid,uuid,integer,integer) to service_role;
commit;
