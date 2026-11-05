-- RSS ingestion is private and separate from editorial articles/publication.
CREATE TABLE rss_feeds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), url text NOT NULL UNIQUE, host text NOT NULL,
 medium text NOT NULL, kind text NOT NULL CHECK(kind IN ('official','specialist','other')),
 language text NOT NULL, country text NOT NULL, category_id uuid NOT NULL REFERENCES cms_terms(id),
 license text NOT NULL, authorization_note text NOT NULL DEFAULT '', authorized boolean NOT NULL DEFAULT false,
 allow_summaries boolean NOT NULL DEFAULT false, summary_limit integer NOT NULL DEFAULT 0 CHECK(summary_limit BETWEEN 0 AND 1000),
 trust integer NOT NULL DEFAULT 50 CHECK(trust BETWEEN 0 AND 100),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','active','paused','disabled')),
 frequency_minutes integer NOT NULL DEFAULT 30 CHECK(frequency_minutes BETWEEN 5 AND 1440), priority integer NOT NULL DEFAULT 50 CHECK(priority BETWEEN 0 AND 100),
 etag text, last_modified text, effective_url text, redirect_count integer NOT NULL DEFAULT 0,
 next_poll_at timestamptz NOT NULL DEFAULT now(), last_checked_at timestamptz, last_read_at timestamptz, last_success_at timestamptz,
 consecutive_errors integer NOT NULL DEFAULT 0, last_error_code text,
 lock_version integer NOT NULL DEFAULT 1, created_by uuid NOT NULL REFERENCES cms_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(state<>'active' OR (authorized AND length(trim(authorization_note))>0 AND length(trim(license))>0)),
 CHECK(NOT allow_summaries OR (authorized AND summary_limit>0))
);
CREATE INDEX rss_feeds_due_idx ON rss_feeds(priority DESC,next_poll_at) WHERE state='active';
CREATE TABLE rss_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), canonical_hash text NOT NULL UNIQUE,
 canonical_url text NOT NULL, title text NOT NULL, published_at timestamptz,
 first_seen_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE rss_feed_items (
 feed_id uuid NOT NULL REFERENCES rss_feeds(id), item_id uuid NOT NULL REFERENCES rss_items(id),
 external_key text NOT NULL, title text NOT NULL, reported_url text NOT NULL, feed_url text NOT NULL,
 published_at timestamptz, summary text NOT NULL DEFAULT '',
 first_seen_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(feed_id,item_id), UNIQUE(feed_id,external_key)
);
CREATE TABLE rss_item_urls (
 canonical_hash text PRIMARY KEY, item_id uuid NOT NULL REFERENCES rss_items(id), url text NOT NULL
);
CREATE TABLE rss_external_keys (
 feed_id uuid NOT NULL REFERENCES rss_feeds(id), key_hash text NOT NULL, item_id uuid NOT NULL REFERENCES rss_items(id), PRIMARY KEY(feed_id,key_hash)
);
CREATE TABLE rss_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), feed_id uuid NOT NULL REFERENCES rss_feeds(id), feed_version integer NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','running','completed','failed','cancelled')),
 available_at timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0,
 lease_token uuid, lease_expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz
);
CREATE UNIQUE INDEX rss_one_active_job ON rss_jobs(feed_id) WHERE state IN ('pending','running');
CREATE INDEX rss_jobs_available_idx ON rss_jobs(available_at) WHERE state='pending';
CREATE TABLE rss_host_limits (
 host text PRIMARY KEY, next_allowed_at timestamptz NOT NULL DEFAULT now(), lease_token uuid, lease_expires_at timestamptz
);
CREATE TABLE rss_runs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 feed_id uuid NOT NULL REFERENCES rss_feeds(id), job_id uuid NOT NULL REFERENCES rss_jobs(id),
 outcome text NOT NULL CHECK(outcome IN ('read','not_modified','redirect','error','cancelled')),
 attempt integer NOT NULL, request_url text NOT NULL, http_status integer, error_code text, entries_seen integer NOT NULL DEFAULT 0,
 added integer NOT NULL DEFAULT 0, updated integer NOT NULL DEFAULT 0, warnings integer NOT NULL DEFAULT 0,
 duration_ms integer NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), UNIQUE(job_id,attempt)
);
CREATE INDEX rss_runs_feed_idx ON rss_runs(feed_id,id DESC);
CREATE TRIGGER rss_runs_immutable BEFORE UPDATE OR DELETE ON rss_runs FOR EACH ROW EXECUTE FUNCTION cms_immutable();
REVOKE ALL ON rss_feeds,rss_items,rss_feed_items,rss_item_urls,rss_external_keys,rss_jobs,rss_host_limits,rss_runs FROM PUBLIC;
