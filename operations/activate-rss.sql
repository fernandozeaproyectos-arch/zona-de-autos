-- MANUAL ONLY, AFTER EXPLICIT PRODUCTION AUTHORIZATION AND DEPLOYMENT CHECKS.
-- Prerequisites: pg_cron, pg_net, Vault, existing claim/release_portal_ingestion RPCs.
-- Provision in Vault (without printing values):
-- zona_rss_origin = https://zonadeautos.com
-- zona_rss_cron_token = the existing server LOVABLE_CRON_SECRET
-- This file is deliberately outside drizzle/migrations: git sync must not activate it.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='zona_rss_origin')
     OR NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='zona_rss_cron_token') THEN
    RAISE EXCEPTION 'Provision RSS origin and cron token in Vault first';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.dispatch_zona_rss() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE origin text; token text; request_id bigint;
BEGIN
  IF (now() AT TIME ZONE 'America/Bogota')::time < time '08:00'
     OR (now() AT TIME ZONE 'America/Bogota')::time >= time '20:01' THEN RETURN NULL; END IF;
  SELECT decrypted_secret INTO STRICT origin FROM vault.decrypted_secrets WHERE name='zona_rss_origin';
  SELECT decrypted_secret INTO STRICT token FROM vault.decrypted_secrets WHERE name='zona_rss_cron_token';
  IF origin <> 'https://zonadeautos.com' OR length(token)<32 THEN RAISE EXCEPTION 'Invalid RSS configuration'; END IF;
  SELECT net.http_post(
    url:=origin||'/api/public/ingest',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),
    body:='{}'::jsonb,timeout_milliseconds:=120000
  ) INTO request_id;
  RETURN request_id;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_zona_rss() FROM PUBLIC,anon,authenticated;
-- Replace matching old ingestion schedules rather than creating competing jobs.
DO $$ DECLARE job record; BEGIN
  FOR job IN SELECT jobid FROM cron.job WHERE jobname='zona-rss-30m' OR command LIKE '%/api/public/ingest%' LOOP
    PERFORM cron.unschedule(job.jobid);
  END LOOP;
END $$;
SELECT cron.schedule('zona-rss-30m','*/30 * * * *','SELECT public.dispatch_zona_rss()');
COMMIT;
-- Verification (does not expose the Vault token):
-- SELECT jobname,schedule,active FROM cron.job WHERE jobname='zona-rss-30m';
-- SELECT status,return_message,start_time FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
-- HTTP 200: completed/skipped; 207: partial source errors; 503: configuration/backend failure.
-- SELECT id,status_code,created FROM net._http_response ORDER BY created DESC LIMIT 10;
-- Disable: SELECT cron.unschedule('zona-rss-30m'); then set NEWS_RSS_ENABLED=false.
