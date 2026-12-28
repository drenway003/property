begin;
create table if not exists public.request_limits (
  fingerprint text primary key check (length(fingerprint)=64),
  used integer not null,
  reset_at timestamptz not null
);
alter table public.request_limits enable row level security;
revoke all on public.request_limits from public, anon, authenticated;
create index if not exists request_limits_reset on public.request_limits(reset_at);

create or replace function public.consume_request_limit(p_key text,p_max integer,p_ms integer)
returns integer language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare t timestamptz := clock_timestamp(); deadline timestamptz;
begin
  if p_max not between 1 and 100000 or p_ms not between 1 and 86400000 or p_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid bucket';
  end if;
  insert into public.request_limits as r(fingerprint,used,reset_at)
    values(p_key,1,t+p_ms*interval '1 millisecond')
    on conflict (fingerprint) do update
    set used=case when r.reset_at<=t then 1 else r.used+1 end,
        reset_at=case when r.reset_at<=t then excluded.reset_at else r.reset_at end
    where r.reset_at<=t or r.used<p_max
    returning reset_at into deadline;
  if found then return 0; end if;
  select reset_at into deadline from public.request_limits where fingerprint=p_key;
  return greatest(1,ceil(extract(epoch from deadline-t))::integer);
end $$;
revoke all on function public.consume_request_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.consume_request_limit(text,integer,integer) to service_role;

create index if not exists active_listing_expiry on public.listings(expires_at) where status='active';
create or replace function public.run_listing_maintenance() returns integer
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare changed integer;
begin
  delete from public.request_limits where reset_at<=now();
  with batch as (
    select id from public.listings where status='active' and expires_at<=now()
    order by expires_at limit 1000 for update skip locked
  )
  update public.listings set status='expired',updated_at=now() where id in (select id from batch);
  get diagnostics changed=row_count;
  update public.listing_revisions r set review_status='superseded'
    from public.listings l where r.listing_id=l.id and r.review_status='pending' and r.snapshot ? 'base'
    and (l.status<>'active' or (r.snapshot->>'base')::timestamptz<>l.updated_at);
  return changed;
end $$;
revoke all on function public.run_listing_maintenance() from public,anon,authenticated;
grant execute on function public.run_listing_maintenance() to service_role;
do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
   perform cron.schedule('pb-listing-maintenance','*/5 * * * *','select public.run_listing_maintenance()');
 end if;
end $$;
commit;
