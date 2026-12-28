select cron.schedule('property-book-expire-v1','*/5 * * * *',$job$update public.listings set status='expired',updated_at=now() where status='active' and expires_at<=now()$job$);
