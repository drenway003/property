create extension if not exists pg_cron;
select cron.schedule('pb-listing-maintenance','*/5 * * * *','select public.run_listing_maintenance()');
