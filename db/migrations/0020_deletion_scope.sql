begin;
do $$
declare definition text;
begin
 select pg_get_functiondef('public.initiate_account_deletion(uuid,text,text,text)'::regprocedure) into definition;
 definition:=replace(definition,'AND status <> ''removed''','AND listings.status <> ''removed''');
 definition:=replace(definition,'AND status <> ''closed''','AND business_profiles.status <> ''closed''');
 execute definition;
end $$;
alter function public.initiate_account_deletion(uuid,text,text,text) set search_path=pg_catalog,public,pg_temp;
revoke all on function public.initiate_account_deletion(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.initiate_account_deletion(uuid,text,text,text) to service_role;
commit;