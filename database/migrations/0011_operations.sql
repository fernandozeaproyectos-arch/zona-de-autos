CREATE TABLE editorial_ops_settings (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, settings jsonb NOT NULL,
 actor_id uuid REFERENCES cms_users(id), reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO editorial_ops_settings(settings,reason) VALUES ('{"timezone":"America/Bogota","dailyPublicationLimit":40,"publicationBatchSize":20,"dailyRssAttempts":5000,"rssJobsPerTick":5,"pollIntervalSeconds":60,"publicationMaxAttempts":3,"windowStart":"00:00","windowEnd":"00:00","weekdays":[1,2,3,4,5,6,7],"dailyBudgetMicros":0,"feedErrorAlertAfter":1,"staleFeedHours":6}','Configuración inicial: capacidad piloto, no cuota; trabajo IA pagado deshabilitado sin presupuesto/proveedor.');
CREATE TRIGGER editorial_ops_settings_immutable BEFORE UPDATE OR DELETE ON editorial_ops_settings FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_ops_control (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), settings_id bigint NOT NULL REFERENCES editorial_ops_settings(id),
 paused boolean NOT NULL DEFAULT false, lock_version integer NOT NULL DEFAULT 1,
 reason text NOT NULL DEFAULT 'Configuración inicial', actor_id uuid REFERENCES cms_users(id), updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO editorial_ops_control(settings_id) SELECT max(id) FROM editorial_ops_settings;
CREATE TABLE editorial_publication_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), article_id uuid NOT NULL, revision_id uuid NOT NULL,
 scheduled_at timestamptz NOT NULL, scheduled_by uuid NOT NULL REFERENCES cms_users(id),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','running','completed','failed','cancelled')),
 attempts integer NOT NULL DEFAULT 0, retry_baseline integer NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL, last_error text, queued_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 FOREIGN KEY(article_id,revision_id) REFERENCES cms_revisions(article_id,id), UNIQUE(article_id,revision_id,scheduled_at)
);
CREATE UNIQUE INDEX editorial_publication_active_idx ON editorial_publication_jobs(article_id) WHERE state IN ('pending','running');
CREATE INDEX editorial_publication_due_idx ON editorial_publication_jobs(available_at) WHERE state='pending';
CREATE TABLE editorial_publication_attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, job_id uuid NOT NULL REFERENCES editorial_publication_jobs(id), attempt integer NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('published','quality_blocked','retryable_error','failed')), error_code text,
 duration_ms integer NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), UNIQUE(job_id,attempt)
);
CREATE TRIGGER editorial_publication_attempts_immutable BEFORE UPDATE OR DELETE ON editorial_publication_attempts FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), article_id uuid NOT NULL, revision_id uuid NOT NULL UNIQUE,
 job_id uuid REFERENCES editorial_publication_jobs(id), actor_id uuid REFERENCES cms_users(id),
 origin text NOT NULL DEFAULT 'operation' CHECK(origin IN ('operation','observed_legacy')),
 settings_id bigint NOT NULL REFERENCES editorial_ops_settings(id), operation_day date NOT NULL,
 scheduled_at timestamptz, published_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(article_id,revision_id) REFERENCES cms_revisions(article_id,id)
);
-- Preserve deduplication for existing public snapshots without inventing a publisher identity.
INSERT INTO editorial_publications(article_id,revision_id,actor_id,settings_id,operation_day,published_at,origin)
 SELECT id,published_revision_id,NULL,(SELECT settings_id FROM editorial_ops_control),
 (published_at AT TIME ZONE 'America/Bogota')::date,published_at,'observed_legacy'
 FROM cms_articles WHERE published_revision_id IS NOT NULL AND published_at IS NOT NULL;
CREATE INDEX editorial_publications_time_idx ON editorial_publications(published_at);
CREATE TRIGGER editorial_publications_immutable BEFORE UPDATE OR DELETE ON editorial_publications FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_rss_dispatches (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, job_id uuid NOT NULL REFERENCES rss_jobs(id), attempt integer NOT NULL,
 operation_day date NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), UNIQUE(job_id,attempt)
);
CREATE TRIGGER editorial_rss_dispatches_immutable BEFORE UPDATE OR DELETE ON editorial_rss_dispatches FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_ops_worker_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 state text NOT NULL CHECK(state IN ('running','completed','paused','failed','busy')),
 counts jsonb NOT NULL DEFAULT '{}', error_code text, duration_ms integer
);
CREATE TABLE editorial_budget_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key text NOT NULL UNIQUE, article_id uuid REFERENCES cms_articles(id),
 estimated_micros bigint NOT NULL CHECK(estimated_micros BETWEEN 0 AND 1000000000000),
 state text NOT NULL CHECK(state IN ('reserved','settled','released')), created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
CREATE TABLE editorial_ai_usage (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservation_id uuid NOT NULL UNIQUE REFERENCES editorial_budget_reservations(id),
 receipt_key text NOT NULL UNIQUE, provider text NOT NULL, model text NOT NULL,
 input_tokens bigint NOT NULL CHECK(input_tokens BETWEEN 0 AND 100000000), output_tokens bigint NOT NULL CHECK(output_tokens BETWEEN 0 AND 100000000),
 cost_micros bigint NOT NULL CHECK(cost_micros BETWEEN 0 AND 1000000000000), latency_ms integer NOT NULL CHECK(latency_ms>=0),
 occurred_at timestamptz NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(), receipt_hash text NOT NULL
);
CREATE TRIGGER editorial_ai_usage_immutable BEFORE UPDATE OR DELETE ON editorial_ai_usage FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_budget_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, reservation_id uuid NOT NULL REFERENCES editorial_budget_reservations(id),
 kind text NOT NULL CHECK(kind IN ('reserved','released','settled')), details jsonb NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER editorial_budget_events_immutable BEFORE UPDATE OR DELETE ON editorial_budget_events FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_ops_alerts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alert_key text NOT NULL UNIQUE, severity text NOT NULL CHECK(severity IN ('info','warning','error')),
 message text NOT NULL, data jsonb NOT NULL, state text NOT NULL CHECK(state IN ('open','acknowledged','resolved')),
 event_key text NOT NULL, occurrences integer NOT NULL DEFAULT 1, lock_version integer NOT NULL DEFAULT 1,
 opened_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(),
 acknowledged_by uuid REFERENCES cms_users(id), acknowledged_at timestamptz
);
CREATE TABLE editorial_ops_alert_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, alert_id uuid NOT NULL REFERENCES editorial_ops_alerts(id),
 kind text NOT NULL, actor_id uuid REFERENCES cms_users(id), details jsonb NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER editorial_ops_alert_events_immutable BEFORE UPDATE OR DELETE ON editorial_ops_alert_events FOR EACH ROW EXECUTE FUNCTION cms_immutable();
REVOKE ALL ON editorial_ops_settings,editorial_ops_control,editorial_publication_jobs,editorial_publication_attempts,editorial_publications,editorial_rss_dispatches,editorial_ops_worker_runs,editorial_budget_reservations,editorial_ai_usage,editorial_budget_events,editorial_ops_alerts,editorial_ops_alert_events FROM PUBLIC;
