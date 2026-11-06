-- ZonaDeAutos: implemented database through prompts 1-18. No accounts, secrets or news fixtures.
-- PostgreSQL >=15 syntax; validated on 18.6. Import into a NEW staging database first.
-- Transactional, checksummed, rerunnable. Do not replace this with a browser-side Supabase client.
BEGIN;
SET LOCAL search_path = public, pg_catalog;
SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(731903826);
DO $zda_import$
DECLARE
 old_checksum text; fresh boolean := to_regclass('public.schema_migrations') IS NULL;
 object_name text; browser_role text; fn record;
BEGIN
 IF current_setting('server_version_num')::int < 150000 THEN RAISE EXCEPTION 'PostgreSQL >=15 required; validate target version in staging'; END IF;
 IF fresh AND EXISTS(SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=ANY(ARRAY['business_campaigns','business_control','business_leads','business_limits','cms_article_paths','cms_article_quality_context','cms_articles','cms_audit','cms_authors','cms_home_modules','cms_home_slots','cms_media','cms_quality_policies','cms_quality_reviews','cms_quality_runs','cms_revision_media','cms_revision_sources','cms_revision_terms','cms_revisions','cms_section_regeneration_requests','cms_sessions','cms_sources','cms_terms','cms_users','community_control','community_polls','community_rate','community_sessions','community_votes','editorial_ai_usage','editorial_budget_events','editorial_budget_reservations','editorial_dictionary_imports','editorial_event_members','editorial_event_policies','editorial_event_runs','editorial_event_scores','editorial_events','editorial_glossary_records','editorial_glossary_reviews','editorial_glossary_revisions','editorial_ops_alert_events','editorial_ops_alerts','editorial_ops_control','editorial_ops_settings','editorial_ops_worker_runs','editorial_publication_attempts','editorial_publication_jobs','editorial_publications','editorial_rss_dispatches','factual_cards','factual_claims','factual_sources','infrastructure_jobs','insights_events','insights_visitors','rss_external_keys','rss_feed_items','rss_feeds','rss_host_limits','rss_item_urls','rss_items','rss_jobs','rss_runs','vehicle_article_links','vehicle_entities','vehicle_records','vehicle_reviews','vehicle_revision_sources','vehicle_revisions','vehicle_source_revisions','vehicle_sources'])) THEN RAISE EXCEPTION 'Application tables exist without migration ledger: refusing overwrite'; END IF;
 CREATE TABLE IF NOT EXISTS public.schema_migrations(name text PRIMARY KEY,checksum text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now());
 fresh := NOT EXISTS(SELECT 1 FROM public.schema_migrations);
 IF EXISTS(SELECT 1 FROM public.schema_migrations WHERE name<>ALL(ARRAY['0001_infrastructure.sql','0002_cms.sql','0003_cms_integrity.sql','0004_magazine.sql','0005_rss.sql','0006_rss_normalization.sql','0007_events.sql','0008_fact_cards.sql','0009_glossary.sql','0010_quality_phase11.sql','0011_operations.sql','0012_vehicles.sql','0013_seo.sql','0014_tools.sql','0015_community.sql','0016_business.sql'])) THEN RAISE EXCEPTION 'Unrecognised migration ledger: use the matching application version'; END IF;

 -- 0001_infrastructure.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0001_infrastructure.sql';
 IF FOUND THEN
  IF old_checksum<>'eeba93246c57bd350e4724949ae34fb4dda3de4fb178cb027e3552d6fb62d5b0' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0001_infrastructure.sql'; END IF;
 ELSE
  EXECUTE $zda_m0001$
-- Additive infrastructure only. No editorial schema or production execution.
CREATE TABLE infrastructure_jobs (
  id uuid PRIMARY KEY,
  kind text NOT NULL,
  payload jsonb NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'running', 'completed', 'dead')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_expires_at timestamptz,
  lease_token uuid,
  worker_id text,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state = 'running') = (lease_token IS NOT NULL AND lease_expires_at IS NOT NULL))
);
CREATE INDEX infrastructure_jobs_available_idx
  ON infrastructure_jobs (available_at, created_at) WHERE state = 'pending';
REVOKE ALL ON infrastructure_jobs FROM PUBLIC;

$zda_m0001$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0001_infrastructure.sql','eeba93246c57bd350e4724949ae34fb4dda3de4fb178cb027e3552d6fb62d5b0');
 END IF;

 -- 0002_cms.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0002_cms.sql';
 IF FOUND THEN
  IF old_checksum<>'ecf5caa9a506f83c4386f3c64f10154095b447dc548b1b0ab16da1dc6940cf68' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0002_cms.sql'; END IF;
 ELSE
  EXECUTE $zda_m0002$
-- Additive editorial CMS. Never applied automatically at application startup.
CREATE TABLE cms_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  display_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('superadministrador','administrador','editor','redactor','colaborador')),
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cms_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES cms_users(id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cms_sessions_expiry_idx ON cms_sessions(expires_at);
CREATE TABLE cms_authors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES cms_users(id),
  name text NOT NULL,
  bio text NOT NULL DEFAULT ''
);
CREATE TABLE cms_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('category','tag')),
  name text NOT NULL,
  slug text NOT NULL,
  UNIQUE(kind,slug), UNIQUE(id,kind)
);
INSERT INTO cms_terms(kind,name,slug) VALUES
 ('category','Noticias','noticias'),('category','Nuevos modelos','nuevos-modelos'),
 ('category','Pruebas y comparativas','pruebas-y-comparativas'),('category','Tecnología','tecnologia'),
 ('category','Cultura','cultura'),('category','Guías','guias'),
 ('category','Estilo de vida','estilo-de-vida'),('category','Zona interactiva','zona-interactiva');
CREATE TABLE cms_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, url text NOT NULL CHECK (url LIKE 'https://%'),
  license text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES cms_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cms_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL CHECK (url LIKE 'https://%'),
  alt text NOT NULL, license text NOT NULL, attribution text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  created_by uuid NOT NULL REFERENCES cms_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cms_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES cms_users(id),
  slug text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','requires_verification','approved','scheduled','published','archived')),
  lock_version integer NOT NULL DEFAULT 1 CHECK (lock_version > 0),
  current_revision_id uuid,
  approved_revision_id uuid,
  published_revision_id uuid,
  scheduled_at timestamptz,
  scheduled_by uuid REFERENCES cms_users(id),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state = 'scheduled') = (scheduled_at IS NOT NULL AND scheduled_by IS NOT NULL))
);
CREATE TABLE cms_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES cms_articles(id),
  version integer NOT NULL CHECK (version > 0),
  author_id uuid NOT NULL REFERENCES cms_authors(id),
  category_id uuid NOT NULL REFERENCES cms_terms(id),
  document jsonb NOT NULL,
  created_by uuid NOT NULL REFERENCES cms_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(article_id,version), UNIQUE(article_id,id)
);
ALTER TABLE cms_articles ADD CONSTRAINT cms_current_revision_fk
 FOREIGN KEY(id,current_revision_id) REFERENCES cms_revisions(article_id,id);
ALTER TABLE cms_articles ADD CONSTRAINT cms_approved_revision_fk
 FOREIGN KEY(id,approved_revision_id) REFERENCES cms_revisions(article_id,id);
ALTER TABLE cms_articles ADD CONSTRAINT cms_published_revision_fk
 FOREIGN KEY(id,published_revision_id) REFERENCES cms_revisions(article_id,id);
CREATE TABLE cms_revision_terms (
 revision_id uuid NOT NULL REFERENCES cms_revisions(id),
 term_id uuid NOT NULL REFERENCES cms_terms(id), PRIMARY KEY(revision_id,term_id)
);
CREATE TABLE cms_revision_sources (
 revision_id uuid NOT NULL REFERENCES cms_revisions(id),
 source_id uuid NOT NULL REFERENCES cms_sources(id), PRIMARY KEY(revision_id,source_id)
);
CREATE TABLE cms_revision_media (
 revision_id uuid NOT NULL REFERENCES cms_revisions(id),
 media_id uuid NOT NULL REFERENCES cms_media(id), PRIMARY KEY(revision_id,media_id)
);
CREATE TABLE cms_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES cms_users(id),
 article_id uuid REFERENCES cms_articles(id),
 revision_id uuid REFERENCES cms_revisions(id),
 action text NOT NULL, details jsonb NOT NULL DEFAULT '{}',
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION cms_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Editorial history is immutable'; END $$;
CREATE TRIGGER cms_revision_immutable BEFORE UPDATE OR DELETE ON cms_revisions FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TRIGGER cms_audit_immutable BEFORE UPDATE OR DELETE ON cms_audit FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TRIGGER cms_revision_terms_immutable BEFORE UPDATE OR DELETE ON cms_revision_terms FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TRIGGER cms_revision_sources_immutable BEFORE UPDATE OR DELETE ON cms_revision_sources FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TRIGGER cms_revision_media_immutable BEFORE UPDATE OR DELETE ON cms_revision_media FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE INDEX cms_article_owner_idx ON cms_articles(owner_id,updated_at DESC);
CREATE INDEX cms_due_idx ON cms_articles(scheduled_at) WHERE state = 'scheduled';
CREATE INDEX cms_audit_article_idx ON cms_audit(article_id,id);
REVOKE ALL ON cms_users,cms_sessions,cms_authors,cms_terms,cms_sources,cms_media,cms_articles,cms_revisions,cms_revision_terms,cms_revision_sources,cms_revision_media,cms_audit FROM PUBLIC;

$zda_m0002$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0002_cms.sql','ecf5caa9a506f83c4386f3c64f10154095b447dc548b1b0ab16da1dc6940cf68');
 END IF;

 -- 0003_cms_integrity.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0003_cms_integrity.sql';
 IF FOUND THEN
  IF old_checksum<>'5e2df4bc6edfc5fe9546584f283504f55cccf551d94dde2f9f176392db809fdc' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0003_cms_integrity.sql'; END IF;
 ELSE
  EXECUTE $zda_m0003$
-- Additive integrity rules; keep previously applied migrations immutable.
ALTER TABLE cms_articles ADD CONSTRAINT cms_schedule_pair_check
 CHECK ((scheduled_at IS NULL) = (scheduled_by IS NULL));
ALTER TABLE cms_articles ADD CONSTRAINT cms_approved_current_check
 CHECK (state NOT IN ('approved','scheduled','published') OR
   (approved_revision_id IS NOT NULL AND current_revision_id IS NOT NULL AND approved_revision_id=current_revision_id));
ALTER TABLE cms_articles ADD CONSTRAINT cms_publication_current_check
 CHECK (state <> 'published' OR
   (published_revision_id IS NOT NULL AND published_revision_id=current_revision_id));
ALTER TABLE cms_articles ADD CONSTRAINT cms_archive_visibility_check
 CHECK (state <> 'archived' OR published_revision_id IS NULL);
ALTER TABLE cms_revisions ADD COLUMN category_kind text NOT NULL DEFAULT 'category' CHECK (category_kind='category');
ALTER TABLE cms_revisions ADD CONSTRAINT cms_revision_category_kind_fk
 FOREIGN KEY(category_id,category_kind) REFERENCES cms_terms(id,kind);
ALTER TABLE cms_revision_terms ADD COLUMN term_kind text NOT NULL DEFAULT 'tag' CHECK (term_kind='tag');
ALTER TABLE cms_revision_terms ADD CONSTRAINT cms_revision_tag_kind_fk
 FOREIGN KEY(term_id,term_kind) REFERENCES cms_terms(id,kind);

$zda_m0003$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0003_cms_integrity.sql','5e2df4bc6edfc5fe9546584f283504f55cccf551d94dde2f9f176392db809fdc');
 END IF;

 -- 0004_magazine.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0004_magazine.sql';
 IF FOUND THEN
  IF old_checksum<>'0f0a804a701b5719c51d844e22beaa996faa37805ce4958c2b6f4765830c8635' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0004_magazine.sql'; END IF;
 ELSE
  EXECUTE $zda_m0004$
-- Compatible extension: public paths, homepage controls and licensed external videos.
ALTER TABLE cms_media DROP CONSTRAINT cms_media_mime_type_check;
ALTER TABLE cms_media ADD CONSTRAINT cms_media_mime_type_check
 CHECK (mime_type IN ('image/jpeg','image/png','image/webp','video/mp4','video/webm'));
ALTER TABLE cms_media ADD COLUMN captions_url text;
ALTER TABLE cms_media ADD CONSTRAINT cms_media_captions_url_check CHECK(captions_url IS NULL OR captions_url LIKE 'https://%');
ALTER TABLE cms_media ADD CONSTRAINT cms_video_captions_check CHECK(mime_type NOT LIKE 'video/%' OR captions_url IS NOT NULL);
ALTER TABLE cms_articles ADD COLUMN published_slug text;
UPDATE cms_articles a SET published_slug=r.document->>'slug'
 FROM cms_revisions r WHERE r.id=a.published_revision_id;
CREATE UNIQUE INDEX cms_published_slug_unique ON cms_articles(published_slug) WHERE published_slug IS NOT NULL;
CREATE INDEX cms_publication_date_idx ON cms_articles(published_at DESC,id DESC) WHERE published_revision_id IS NOT NULL;
CREATE TABLE cms_article_paths (
 slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 article_id uuid NOT NULL REFERENCES cms_articles(id)
);
INSERT INTO cms_article_paths(slug,article_id)
 SELECT published_slug,id FROM cms_articles WHERE published_slug IS NOT NULL;
CREATE TRIGGER cms_article_paths_immutable BEFORE UPDATE OR DELETE ON cms_article_paths FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE FUNCTION cms_sync_public_path() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE path text; owner uuid;
BEGIN
 IF NEW.published_revision_id IS NULL THEN NEW.published_slug=NULL; RETURN NEW; END IF;
 SELECT document->>'slug' INTO path FROM cms_revisions WHERE id=NEW.published_revision_id AND article_id=NEW.id;
 IF path IS NULL THEN RAISE EXCEPTION 'Missing published revision'; END IF;
 INSERT INTO cms_article_paths(slug,article_id) VALUES(path,NEW.id) ON CONFLICT(slug) DO NOTHING;
 SELECT article_id INTO owner FROM cms_article_paths WHERE slug=path;
 IF owner<>NEW.id THEN RAISE EXCEPTION 'Public slug already reserved' USING ERRCODE='23505'; END IF;
 NEW.published_slug=path; RETURN NEW;
END $$;
CREATE TRIGGER cms_article_public_path BEFORE INSERT OR UPDATE OF published_revision_id ON cms_articles FOR EACH ROW EXECUTE FUNCTION cms_sync_public_path();
CREATE TABLE cms_home_modules (
 id text PRIMARY KEY CHECK (id IN ('hero','latest','selection','launches','technology','stories','comparisons','guides','videos','ia')),
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 90),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=240),
 position integer NOT NULL CHECK (position BETWEEN 0 AND 100),
 enabled boolean NOT NULL DEFAULT true,
 mode text NOT NULL CHECK (mode IN ('automatic','manual')),
 lock_version integer NOT NULL DEFAULT 1,
 CHECK (id<>'selection' OR mode='manual')
);
CREATE TABLE cms_home_slots (
 module_id text NOT NULL REFERENCES cms_home_modules(id),
 position integer NOT NULL CHECK (position BETWEEN 0 AND 7),
 article_id uuid NOT NULL REFERENCES cms_articles(id),
 PRIMARY KEY(module_id,position), UNIQUE(module_id,article_id)
);
INSERT INTO cms_home_modules(id,title,description,position,mode) VALUES
 ('hero','En portada','Una mirada al mundo del automóvil.',0,'manual'),
 ('latest','Últimas noticias','Actualidad con contexto y fuentes verificadas.',1,'automatic'),
 ('selection','Selección editorial','Historias elegidas por nuestro equipo. Sin rankings de popularidad inventados.',2,'manual'),
 ('launches','Lanzamientos','Nuevos modelos y novedades de la industria.',3,'automatic'),
 ('technology','Tecnología','Las ideas que transforman la movilidad.',4,'automatic'),
 ('stories','Historias sorprendentes','Personas, cultura y experiencias más allá del asfalto.',5,'automatic'),
 ('comparisons','Comparativas','Diferencias, contexto y criterios para decidir.',6,'automatic'),
 ('guides','Guías','Respuestas prácticas para disfrutar el camino.',7,'automatic'),
 ('videos','Videos','Contenido audiovisual publicado por el equipo editorial.',8,'automatic'),
 ('ia','Zona IA','Conoce el espacio que estamos preparando para tus preguntas sobre autos.',9,'manual');
REVOKE ALL ON cms_article_paths,cms_home_modules,cms_home_slots FROM PUBLIC;

$zda_m0004$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0004_magazine.sql','0f0a804a701b5719c51d844e22beaa996faa37805ce4958c2b6f4765830c8635');
 END IF;

 -- 0005_rss.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0005_rss.sql';
 IF FOUND THEN
  IF old_checksum<>'40ffc4774f3416b8b1b15beae0605f692ca6958630429b1b71f662abb0371e6c' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0005_rss.sql'; END IF;
 ELSE
  EXECUTE $zda_m0005$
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

$zda_m0005$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0005_rss.sql','40ffc4774f3416b8b1b15beae0605f692ca6958630429b1b71f662abb0371e6c');
 END IF;

 -- 0006_rss_normalization.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0006_rss_normalization.sql';
 IF FOUND THEN
  IF old_checksum<>'810df1adebb59f2fb1724a27e6052f834e72de88b14910944d5afbe4514b3116' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0006_rss_normalization.sql'; END IF;
 ELSE
  EXECUTE $zda_m0006$
-- Nullable until the next authorized 200 response; never invent provenance for older rows.
ALTER TABLE rss_feed_items ADD COLUMN normalization jsonb;
ALTER TABLE rss_feed_items ADD COLUMN normalized_at timestamptz;
ALTER TABLE rss_feeds ADD COLUMN normalizer_version text;
ALTER TABLE rss_feed_items ADD CONSTRAINT rss_normalization_object CHECK(normalization IS NULL OR (jsonb_typeof(normalization)='object' AND normalization->>'version' IS NOT NULL));

$zda_m0006$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0006_rss_normalization.sql','810df1adebb59f2fb1724a27e6052f834e72de88b14910944d5afbe4514b3116');
 END IF;

 -- 0007_events.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0007_events.sql';
 IF FOUND THEN
  IF old_checksum<>'ca2c2bf7d772f69fad83dad88ddf9417da8e639a20203b7a96cc4340487cf795' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0007_events.sql'; END IF;
 ELSE
  EXECUTE $zda_m0007$
-- Editorial grouping never creates or publishes articles; no source text copied.
CREATE TABLE editorial_event_policies (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, settings jsonb NOT NULL,
 created_by uuid REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO editorial_event_policies(settings) VALUES ('{"weights":{"mexico":30,"novelty":20,"impact":20,"reliability":20,"diversity":10},"similarityThreshold":0.78,"windowHours":72,"republicationDays":30,"prioritizeAt":65,"discardBelow":25}');
CREATE TRIGGER editorial_event_policies_immutable BEFORE UPDATE OR DELETE ON editorial_event_policies FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), anchor_item_id uuid NOT NULL REFERENCES rss_items(id),
 manual_decision text CHECK(manual_decision IN ('prioritized','review','discarded')),
 decision_reason text, lock_version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE editorial_event_members (
 item_id uuid PRIMARY KEY REFERENCES rss_items(id), event_id uuid NOT NULL REFERENCES editorial_events(id),
 manual_lock boolean NOT NULL DEFAULT false, relation text NOT NULL CHECK(relation IN ('new','related','republication','update','manual')),
 fingerprint text NOT NULL, evidence jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX editorial_event_members_event_idx ON editorial_event_members(event_id);
CREATE TABLE editorial_event_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), policy_id bigint NOT NULL REFERENCES editorial_event_policies(id),
 algorithm text NOT NULL, input_hash text NOT NULL, evaluated_at timestamptz NOT NULL, item_count integer NOT NULL, eligible_count integer NOT NULL,
 created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER editorial_event_runs_immutable BEFORE UPDATE OR DELETE ON editorial_event_runs FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_event_scores (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, event_id uuid NOT NULL REFERENCES editorial_events(id),
 run_id uuid NOT NULL REFERENCES editorial_event_runs(id), result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(event_id,run_id)
);
CREATE INDEX editorial_event_scores_latest_idx ON editorial_event_scores(event_id,id DESC);
CREATE TRIGGER editorial_event_scores_immutable BEFORE UPDATE OR DELETE ON editorial_event_scores FOR EACH ROW EXECUTE FUNCTION cms_immutable();
REVOKE ALL ON editorial_event_policies,editorial_events,editorial_event_members,editorial_event_runs,editorial_event_scores FROM PUBLIC;

$zda_m0007$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0007_events.sql','ca2c2bf7d772f69fad83dad88ddf9417da8e639a20203b7a96cc4340487cf795');
 END IF;

 -- 0008_fact_cards.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0008_fact_cards.sql';
 IF FOUND THEN
  IF old_checksum<>'6714f5cdc2691927b3912fc7e4a5848f2bd36a3e589d16b9e63d27a38fe714c4' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0008_fact_cards.sql'; END IF;
 ELSE
  EXECUTE $zda_m0008$
-- Factual evidence is private and separate from prose/publication.
CREATE TABLE factual_cards (
 event_id uuid PRIMARY KEY REFERENCES editorial_events(id), lock_version integer NOT NULL DEFAULT 1,
 gaps jsonb NOT NULL DEFAULT '[]', sensitive_review_hash text, sensitive_review_reason text,
 sensitive_review_by uuid REFERENCES cms_users(id), sensitive_review_at timestamptz,
 created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE factual_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES factual_cards(event_id),
 kind text NOT NULL CHECK(kind IN ('rss','document')), feed_id uuid REFERENCES rss_feeds(id), item_id uuid REFERENCES rss_items(id),
 data jsonb NOT NULL, created_by uuid NOT NULL REFERENCES cms_users(id), updated_by uuid NOT NULL REFERENCES cms_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='rss' AND feed_id IS NOT NULL AND item_id IS NOT NULL) OR (kind='document' AND feed_id IS NULL AND item_id IS NULL)),
 UNIQUE(event_id,feed_id,item_id)
);
CREATE INDEX factual_sources_event_idx ON factual_sources(event_id);
CREATE UNIQUE INDEX factual_document_url_idx ON factual_sources(event_id,(data->>'url')) WHERE kind='document';
CREATE TABLE factual_claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES factual_cards(event_id), data jsonb NOT NULL,
 review text NOT NULL DEFAULT 'pending' CHECK(review IN ('pending','verified','rejected')),
 reviewed_hash text, review_reason text, reviewed_by uuid REFERENCES cms_users(id), reviewed_at timestamptz,
 created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX factual_claims_event_idx ON factual_claims(event_id);
REVOKE ALL ON factual_cards,factual_sources,factual_claims FROM PUBLIC;

$zda_m0008$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0008_fact_cards.sql','6714f5cdc2691927b3912fc7e4a5848f2bd36a3e589d16b9e63d27a38fe714c4');
 END IF;

 -- 0009_glossary.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0009_glossary.sql';
 IF FOUND THEN
  IF old_checksum<>'2d2946738c9b96566429dadd6e82a762c10642872fdd7388ca23b71a760a66ea' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0009_glossary.sql'; END IF;
 ELSE
  EXECUTE $zda_m0009$
CREATE TABLE editorial_dictionary_imports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provenance jsonb NOT NULL, checksum text NOT NULL,
 row_count integer NOT NULL, created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER editorial_dictionary_imports_immutable BEFORE UPDATE OR DELETE ON editorial_dictionary_imports FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_glossary_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('term','guide')),
 record_key text NOT NULL, search_text text NOT NULL DEFAULT '', category text NOT NULL,
 region text NOT NULL, state text NOT NULL CHECK(state IN ('draft','pending_review','approved','archived')),
 lock_version integer NOT NULL DEFAULT 1, current_revision_id uuid, approved_revision_id uuid,
 created_by uuid REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,record_key)
);
CREATE TABLE editorial_glossary_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), record_id uuid NOT NULL REFERENCES editorial_glossary_records(id),
 revision_number integer NOT NULL, data jsonb NOT NULL, change_note text NOT NULL,
 import_id uuid REFERENCES editorial_dictionary_imports(id), created_by uuid REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(record_id,revision_number), UNIQUE(record_id,id)
);
ALTER TABLE editorial_glossary_records ADD CONSTRAINT glossary_current_fk FOREIGN KEY(id,current_revision_id) REFERENCES editorial_glossary_revisions(record_id,id);
ALTER TABLE editorial_glossary_records ADD CONSTRAINT glossary_approved_fk FOREIGN KEY(id,approved_revision_id) REFERENCES editorial_glossary_revisions(record_id,id);
CREATE TRIGGER editorial_glossary_revisions_immutable BEFORE UPDATE OR DELETE ON editorial_glossary_revisions FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_glossary_reviews (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, record_id uuid NOT NULL REFERENCES editorial_glossary_records(id),
 revision_id uuid NOT NULL, decision text NOT NULL CHECK(decision IN ('submit','approve','reject','archive')),
 reason text NOT NULL, actor_id uuid REFERENCES cms_users(id), reviewed_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(record_id,revision_id) REFERENCES editorial_glossary_revisions(record_id,id)
);
CREATE TRIGGER editorial_glossary_reviews_immutable BEFORE UPDATE OR DELETE ON editorial_glossary_reviews FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE INDEX editorial_glossary_filter_idx ON editorial_glossary_records(kind,category,region,state);
-- Original product policy, not imported terminology or a claim of external review.
DO $$ DECLARE r uuid; v uuid; BEGIN
 INSERT INTO editorial_glossary_records(kind,record_key,category,region,state) VALUES('guide','main','style','MX','approved') RETURNING id INTO r;
 INSERT INTO editorial_glossary_revisions(record_id,revision_number,data,change_note) VALUES(r,1,'{"title":"Guía editorial de ZonaDeAutos","region":"MX","sections":[{"heading":"Precisión y evidencia","rules":["Conservar cifras, unidades, nombres propios y términos técnicos.","No modificar citas literalmente atribuidas.","Distinguir evidencia verificada, atribución, opinión e incertidumbre."]},{"heading":"Variedad contextual","rules":["Elegir conectores según su función lógica, sin introducir causalidad.","Atribuir con verbos fieles al acto de habla; no aumentar certeza ni culpabilidad.","Explicar los tecnicismos sin reemplazarlos por conceptos distintos.","Usar regionalismos mexicanos solo cuando conserven el significado."]},{"heading":"Originalidad y derechos","rules":["El glosario no sirve para ocultar copia o eludir atribución.","Redactar con estructura propia a partir de evidencia permitida, sin parafrasear obras ajenas para disimular su origen.","Abstenerse ante duda semántica, falta de derechos o evidencia insuficiente."]}]}','Política original del producto creada en Fase 9; no certifica revisión de fuentes externas.') RETURNING id INTO v;
 UPDATE editorial_glossary_records SET current_revision_id=v,approved_revision_id=v WHERE id=r;
 INSERT INTO editorial_glossary_reviews(record_id,revision_id,decision,reason) VALUES(r,v,'approve','Guía inicial del producto; autoría original, sin importación ni validación externa.');
END $$;
REVOKE ALL ON editorial_dictionary_imports,editorial_glossary_records,editorial_glossary_revisions,editorial_glossary_reviews FROM PUBLIC;

$zda_m0009$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0009_glossary.sql','2d2946738c9b96566429dadd6e82a762c10642872fdd7388ca23b71a760a66ea');
 END IF;

 -- 0010_quality_phase11.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0010_quality_phase11.sql';
 IF FOUND THEN
  IF old_checksum<>'148fb0eda8486509abd6f18aca2e9c274c72cc9b4981f90f15bd2a31af507125' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0010_quality_phase11.sql'; END IF;
 ELSE
  EXECUTE $zda_m0010$
-- Prompt 11; Prompt 10 was not executed. Additive quality checks for future approvals.
CREATE TABLE cms_quality_policies (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, settings jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO cms_quality_policies(settings) VALUES ('{"verificationBelow":85,"duplicateMinWords":60,"similarityAlert":0.8,"overlapAlert":0.65}');
CREATE TRIGGER cms_quality_policies_immutable BEFORE UPDATE OR DELETE ON cms_quality_policies FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE cms_article_quality_context (
 article_id uuid PRIMARY KEY REFERENCES cms_articles(id), event_id uuid REFERENCES editorial_events(id),
 updated_by uuid NOT NULL REFERENCES cms_users(id), reason text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cms_quality_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), article_id uuid NOT NULL, revision_id uuid NOT NULL,
 policy_id bigint NOT NULL REFERENCES cms_quality_policies(id), input_hash text NOT NULL, result jsonb NOT NULL,
 created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(article_id,revision_id) REFERENCES cms_revisions(article_id,id)
);
CREATE INDEX cms_quality_runs_article_idx ON cms_quality_runs(article_id,created_at DESC);
CREATE TRIGGER cms_quality_runs_immutable BEFORE UPDATE OR DELETE ON cms_quality_runs FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE cms_quality_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES cms_quality_runs(id),
 actor_id uuid NOT NULL REFERENCES cms_users(id), decision text NOT NULL CHECK(decision IN ('approve','reject')),
 reason text NOT NULL, acknowledged_alerts jsonb NOT NULL, checklist jsonb NOT NULL,
 high_risk_approved boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cms_quality_reviews_run_idx ON cms_quality_reviews(run_id,created_at DESC);
CREATE TRIGGER cms_quality_reviews_immutable BEFORE UPDATE OR DELETE ON cms_quality_reviews FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE cms_section_regeneration_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), article_id uuid NOT NULL, revision_id uuid NOT NULL,
 section_index integer NOT NULL CHECK(section_index>=0), instructions text NOT NULL,
 state text NOT NULL DEFAULT 'blocked' CHECK(state='blocked'), reason text NOT NULL DEFAULT 'PROVIDER_NOT_CONFIGURED',
 actor_id uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(article_id,revision_id) REFERENCES cms_revisions(article_id,id)
);
CREATE TRIGGER cms_section_requests_immutable BEFORE UPDATE OR DELETE ON cms_section_regeneration_requests FOR EACH ROW EXECUTE FUNCTION cms_immutable();
REVOKE ALL ON cms_quality_policies,cms_article_quality_context,cms_quality_runs,cms_quality_reviews,cms_section_regeneration_requests FROM PUBLIC;

$zda_m0010$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0010_quality_phase11.sql','148fb0eda8486509abd6f18aca2e9c274c72cc9b4981f90f15bd2a31af507125');
 END IF;

 -- 0011_operations.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0011_operations.sql';
 IF FOUND THEN
  IF old_checksum<>'5772c7fbf076b731655ea3f6c42fd4be5fe219cad9991a12be02213d3f709a5a' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0011_operations.sql'; END IF;
 ELSE
  EXECUTE $zda_m0011$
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

$zda_m0011$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0011_operations.sql','5772c7fbf076b731655ea3f6c42fd4be5fe219cad9991a12be02213d3f709a5a');
 END IF;

 -- 0012_vehicles.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0012_vehicles.sql';
 IF FOUND THEN
  IF old_checksum<>'b5b18a3da9a2921c05f9b86107875e5921579d2501eb8f7dc89114bf478e03cc' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0012_vehicles.sql'; END IF;
 ELSE
  EXECUTE $zda_m0012$
-- Prompt 14. Additive catalog; intentionally no manufacturer/vehicle/price seeds.
CREATE TABLE vehicle_entities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('brand','model','generation','variant')),
 parent_id uuid REFERENCES vehicle_entities(id), slug text NOT NULL CHECK(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug)<=100),
 owner_id uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='brand')=(parent_id IS NULL)), UNIQUE NULLS NOT DISTINCT(parent_id,slug)
);
CREATE FUNCTION vehicle_validate_identity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_kind text;
BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Vehicle identity is immutable'; END IF;
 IF NEW.parent_id IS NOT NULL THEN
  SELECT kind INTO parent_kind FROM vehicle_entities WHERE id=NEW.parent_id;
  IF parent_kind IS DISTINCT FROM (CASE NEW.kind WHEN 'model' THEN 'brand' WHEN 'generation' THEN 'model' WHEN 'variant' THEN 'generation' END)
  THEN RAISE EXCEPTION 'Invalid vehicle hierarchy' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER vehicle_identity_guard BEFORE INSERT OR UPDATE ON vehicle_entities FOR EACH ROW EXECUTE FUNCTION vehicle_validate_identity();
CREATE TABLE vehicle_source_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 data jsonb NOT NULL, created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(source_id,version), UNIQUE(source_id,id)
);
CREATE TABLE vehicle_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), current_revision_id uuid, lock_version integer NOT NULL DEFAULT 1,
 FOREIGN KEY(id,current_revision_id) REFERENCES vehicle_source_revisions(source_id,id) DEFERRABLE INITIALLY DEFERRED
);
ALTER TABLE vehicle_source_revisions ADD FOREIGN KEY(source_id) REFERENCES vehicle_sources(id) DEFERRABLE INITIALLY DEFERRED;
CREATE TRIGGER vehicle_source_revisions_immutable BEFORE UPDATE OR DELETE ON vehicle_source_revisions FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE vehicle_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_id uuid NOT NULL REFERENCES vehicle_entities(id), version integer NOT NULL CHECK(version>0),
 document jsonb NOT NULL, change_summary text NOT NULL, created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(entity_id,version), UNIQUE(entity_id,id)
);
CREATE TRIGGER vehicle_revisions_immutable BEFORE UPDATE OR DELETE ON vehicle_revisions FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE vehicle_records (
 entity_id uuid PRIMARY KEY REFERENCES vehicle_entities(id), current_revision_id uuid, published_revision_id uuid,
 lock_version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(entity_id,current_revision_id) REFERENCES vehicle_revisions(entity_id,id),
 FOREIGN KEY(entity_id,published_revision_id) REFERENCES vehicle_revisions(entity_id,id)
);
CREATE TABLE vehicle_revision_sources (
 revision_id uuid NOT NULL REFERENCES vehicle_revisions(id), source_revision_id uuid NOT NULL REFERENCES vehicle_source_revisions(id),
 PRIMARY KEY(revision_id,source_revision_id)
);
CREATE TRIGGER vehicle_revision_sources_immutable BEFORE UPDATE OR DELETE ON vehicle_revision_sources FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE vehicle_reviews (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, entity_id uuid NOT NULL REFERENCES vehicle_entities(id),
 revision_id uuid NOT NULL, actor_id uuid NOT NULL REFERENCES cms_users(id),
 decision text NOT NULL CHECK(decision IN ('publish','reject','withdraw')), reason text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(entity_id,revision_id) REFERENCES vehicle_revisions(entity_id,id)
);
CREATE TRIGGER vehicle_reviews_immutable BEFORE UPDATE OR DELETE ON vehicle_reviews FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE vehicle_article_links (
 revision_id uuid NOT NULL REFERENCES cms_revisions(id), entity_id uuid NOT NULL REFERENCES vehicle_entities(id),
 PRIMARY KEY(revision_id,entity_id)
);
CREATE INDEX vehicle_article_links_entity_idx ON vehicle_article_links(entity_id,revision_id);
CREATE TRIGGER vehicle_article_links_immutable BEFORE UPDATE OR DELETE ON vehicle_article_links FOR EACH ROW EXECUTE FUNCTION cms_immutable();
REVOKE ALL ON vehicle_entities,vehicle_sources,vehicle_source_revisions,vehicle_revisions,vehicle_records,vehicle_revision_sources,vehicle_reviews,vehicle_article_links FROM PUBLIC;

$zda_m0012$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0012_vehicles.sql','b5b18a3da9a2921c05f9b86107875e5921579d2501eb8f7dc89114bf478e03cc');
 END IF;

 -- 0013_seo.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0013_seo.sql';
 IF FOUND THEN
  IF old_checksum<>'bac79188d91546bf0a995b4522978724b075557b9c478df3321b494fdfc1adb8' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0013_seo.sql'; END IF;
 ELSE
  EXECUTE $zda_m0013$
-- Additive SEO/media metadata. No content, provider, hostname or indexing seed.
ALTER TABLE cms_articles ADD COLUMN first_published_at timestamptz;
-- Legacy history may be incomplete: preserve the known public date, never guess an earlier date.
UPDATE cms_articles SET first_published_at=published_at WHERE published_at IS NOT NULL;
DO $$ BEGIN
 IF to_regclass('editorial_publications') IS NOT NULL THEN
  EXECUTE 'UPDATE cms_articles a SET first_published_at=LEAST(a.first_published_at,p.first_date) FROM (SELECT article_id,min(published_at) AS first_date FROM editorial_publications GROUP BY article_id) p WHERE p.article_id=a.id';
 END IF;
END $$;
CREATE FUNCTION cms_keep_first_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.first_published_at IS NOT NULL THEN NEW.first_published_at=OLD.first_published_at;
 ELSIF NEW.published_revision_id IS NOT NULL THEN NEW.first_published_at=NEW.published_at;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cms_first_publication_guard BEFORE INSERT OR UPDATE ON cms_articles FOR EACH ROW EXECUTE FUNCTION cms_keep_first_publication();
ALTER TABLE cms_media ADD COLUMN width integer CHECK(width BETWEEN 1 AND 16000);
ALTER TABLE cms_media ADD COLUMN height integer CHECK(height BETWEEN 1 AND 16000);
ALTER TABLE cms_media ADD CONSTRAINT cms_media_dimensions_pair CHECK((width IS NULL)=(height IS NULL));
ALTER TABLE cms_media ADD COLUMN responsive_variants jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(responsive_variants)='array' AND jsonb_array_length(responsive_variants)<=8);

$zda_m0013$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0013_seo.sql','bac79188d91546bf0a995b4522978724b075557b9c478df3321b494fdfc1adb8');
 END IF;

 -- 0014_tools.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0014_tools.sql';
 IF FOUND THEN
  IF old_checksum<>'0b92e12175010a52737cb16530a267209646b5ecabefe14473869ff5be5d4ae0' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0014_tools.sql'; END IF;
 ELSE
  EXECUTE $zda_m0014$
-- Additive Spanish search over immutable article revisions; no sample data/providers.
CREATE FUNCTION editorial_article_search_text(doc jsonb) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT concat_ws(' ',doc->>'title',doc->>'excerpt',doc->>'updateNote',(doc->'keyPoints')::text,doc->'sponsor'->>'name',
  (SELECT string_agg(CASE b->>'type'
   WHEN 'paragraph' THEN b->>'text' WHEN 'heading' THEN b->>'text'
   WHEN 'quote' THEN concat_ws(' ',b->>'text',b->>'attribution')
   WHEN 'step' THEN concat_ws(' ',b->>'title',b->>'text')
   WHEN 'qa' THEN concat_ws(' ',b->>'question',b->>'answer')
   WHEN 'list' THEN (b->'items')::text
   WHEN 'ranking' THEN concat_ws(' ',jsonb_path_query_array(b,'$.items[*].title')::text,jsonb_path_query_array(b,'$.items[*].text')::text)
   WHEN 'comparison' THEN concat_ws(' ',b->>'caption',(b->'columns')::text,(b->'rows')::text)
   ELSE '' END,' ') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(doc->'blocks')='array' THEN doc->'blocks' ELSE '[]'::jsonb END) b))
$$;
CREATE INDEX cms_revision_search_spanish_idx ON cms_revisions USING gin(to_tsvector('spanish',editorial_article_search_text(document)));

$zda_m0014$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0014_tools.sql','0b92e12175010a52737cb16530a267209646b5ecabefe14473869ff5be5d4ae0');
 END IF;

 -- 0015_community.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0015_community.sql';
 IF FOUND THEN
  IF old_checksum<>'716de25b89465dcb780ff2ca50e49527c844f5822da3188c4366f9632c7590fd' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0015_community.sql'; END IF;
 ELSE
  EXECUTE $zda_m0015$
-- Additive, empty community registries. No external provider or sample content.
CREATE TABLE community_control (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 paused boolean NOT NULL DEFAULT false,
 daily_limit integer NOT NULL DEFAULT 1000 CHECK(daily_limit BETWEEN 10 AND 10000),
 advisor_per_minute integer NOT NULL DEFAULT 6 CHECK(advisor_per_minute BETWEEN 1 AND 20),
 lock_version integer NOT NULL DEFAULT 1
);
INSERT INTO community_control(singleton) VALUES(true);
CREATE TABLE community_sessions (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days'
);
CREATE INDEX community_sessions_expiry_idx ON community_sessions(expires_at);
CREATE TABLE community_rate (
 scope text NOT NULL,
 bucket timestamptz NOT NULL,
 used integer NOT NULL CHECK(used>0),
 PRIMARY KEY(scope,bucket)
);
CREATE TABLE community_polls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 question text NOT NULL CHECK(length(question) BETWEEN 5 AND 240),
 choices jsonb NOT NULL CHECK(jsonb_typeof(choices)='array' AND jsonb_array_length(choices) BETWEEN 2 AND 6),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','active','closed')),
 created_by uuid NOT NULL REFERENCES cms_users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE community_votes (
 poll_id uuid NOT NULL REFERENCES community_polls(id),
 session_hash text NOT NULL REFERENCES community_sessions(token_hash) ON DELETE CASCADE,
 choice integer NOT NULL CHECK(choice BETWEEN 0 AND 5),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(poll_id,session_hash)
);
CREATE FUNCTION community_poll_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.question,NEW.choices,NEW.starts_at,NEW.ends_at,NEW.created_by,NEW.created_at)
  IS DISTINCT FROM (OLD.question,OLD.choices,OLD.starts_at,OLD.ends_at,OLD.created_by,OLD.created_at)
 THEN RAISE EXCEPTION 'Poll definition is immutable; create a new poll'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER community_poll_definition BEFORE UPDATE ON community_polls FOR EACH ROW EXECUTE FUNCTION community_poll_immutable();
REVOKE ALL ON community_control,community_sessions,community_rate,community_polls,community_votes FROM PUBLIC;
ALTER TABLE cms_media DROP CONSTRAINT cms_media_mime_type_check;
ALTER TABLE cms_media ADD CONSTRAINT cms_media_mime_type_check
 CHECK(mime_type IN ('image/jpeg','image/png','image/webp','video/mp4','video/webm','video/youtube','video/vimeo'));
CREATE INDEX community_polls_open_idx ON community_polls(state,starts_at DESC,id);

$zda_m0015$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0015_community.sql','716de25b89465dcb780ff2ca50e49527c844f5822da3188c4366f9632c7590fd');
 END IF;

 -- 0016_business.sql
 SELECT checksum INTO old_checksum FROM public.schema_migrations WHERE name='0016_business.sql';
 IF FOUND THEN
  IF old_checksum<>'70731c2000661ed43f5bb96f12abd0881f08829cc1f261c296bc2a736b786117' THEN RAISE EXCEPTION 'Migration checksum mismatch: 0016_business.sql'; END IF;
 ELSE
  EXECUTE $zda_m0016$
-- First-party, consent-based measurement and commerce. No providers or sample leads.
CREATE TABLE business_control (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 analytics_paused boolean NOT NULL DEFAULT false,
 daily_limit integer NOT NULL DEFAULT 5000 CHECK(daily_limit BETWEEN 10 AND 50000),
 commercial_enabled boolean NOT NULL DEFAULT false,
 controller_name text NOT NULL DEFAULT '',
 privacy_contact text NOT NULL DEFAULT '',
 commercial_notice text NOT NULL DEFAULT '',
 retention_days integer NOT NULL DEFAULT 30 CHECK(retention_days BETWEEN 1 AND 90),
 lock_version integer NOT NULL DEFAULT 1
);
INSERT INTO business_control(singleton) VALUES(true);
CREATE TABLE insights_visitors (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 consent_version integer NOT NULL CHECK(consent_version=1),
 consented_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days'
);
CREATE INDEX insights_expiry_idx ON insights_visitors(expires_at);
CREATE TABLE insights_events (
 id uuid PRIMARY KEY,
 visitor_hash text NOT NULL REFERENCES insights_visitors(token_hash) ON DELETE CASCADE,
 event text NOT NULL CHECK(event IN ('page_view','tool_submit','advisor_query','poll_vote','favorite_change','commercial_submit','affiliate_click','ad_click','video_consent')),
 page text NOT NULL CHECK(page IN ('home','articles','article','vehicles','vehicle','section','search','comparison','calculators','advisor','community','commercial','privacy')),
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX insights_events_date_idx ON insights_events(occurred_at);
CREATE TABLE business_limits (
 scope text NOT NULL,bucket timestamptz NOT NULL,used integer NOT NULL CHECK(used>0),PRIMARY KEY(scope,bucket)
);
CREATE TABLE business_campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slot text NOT NULL CHECK(slot IN ('home-banner','article-footer')),
 sponsor text NOT NULL CHECK(length(sponsor) BETWEEN 1 AND 100),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 body text NOT NULL CHECK(length(body)<=160),
 url text NOT NULL,
 starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','active','closed')),
 created_by uuid NOT NULL REFERENCES cms_users(id),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_campaigns_slot_idx ON business_campaigns(slot,state,starts_at);
CREATE TABLE business_leads (
 id uuid PRIMARY KEY,
 erasure_hash text NOT NULL CHECK(erasure_hash ~ '^[a-f0-9]{64}$'),
 payload_hash text NOT NULL,
 name text NOT NULL,email text NOT NULL,company text NOT NULL,message text NOT NULL,
 consented_at timestamptz NOT NULL DEFAULT now(),
 notice_version integer NOT NULL,
 notice_snapshot jsonb NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE INDEX business_leads_expiry_idx ON business_leads(expires_at);
REVOKE ALL ON business_control,insights_visitors,insights_events,business_limits,business_campaigns,business_leads FROM PUBLIC;
ALTER TABLE business_control ADD CONSTRAINT business_commercial_notice_required CHECK(NOT commercial_enabled OR (length(trim(controller_name))>=3 AND privacy_contact LIKE '%@%' AND length(trim(commercial_notice))>=40));
CREATE FUNCTION business_campaign_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.slot,NEW.sponsor,NEW.title,NEW.body,NEW.url,NEW.starts_at,NEW.ends_at,NEW.created_by,NEW.created_at)
  IS DISTINCT FROM (OLD.slot,OLD.sponsor,OLD.title,OLD.body,OLD.url,OLD.starts_at,OLD.ends_at,OLD.created_by,OLD.created_at)
 THEN RAISE EXCEPTION 'Campaign definition is immutable; close and create another'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER business_campaign_definition BEFORE UPDATE ON business_campaigns FOR EACH ROW EXECUTE FUNCTION business_campaign_immutable();

$zda_m0016$;
  INSERT INTO public.schema_migrations(name,checksum) VALUES('0016_business.sql','70731c2000661ed43f5bb96f12abd0881f08829cc1f261c296bc2a736b786117');
 END IF;

 -- Harden ONLY application objects; preserve unrelated provider schemas and tables.
 FOREACH object_name IN ARRAY ARRAY['business_campaigns','business_control','business_leads','business_limits','cms_article_paths','cms_article_quality_context','cms_articles','cms_audit','cms_authors','cms_home_modules','cms_home_slots','cms_media','cms_quality_policies','cms_quality_reviews','cms_quality_runs','cms_revision_media','cms_revision_sources','cms_revision_terms','cms_revisions','cms_section_regeneration_requests','cms_sessions','cms_sources','cms_terms','cms_users','community_control','community_polls','community_rate','community_sessions','community_votes','editorial_ai_usage','editorial_budget_events','editorial_budget_reservations','editorial_dictionary_imports','editorial_event_members','editorial_event_policies','editorial_event_runs','editorial_event_scores','editorial_events','editorial_glossary_records','editorial_glossary_reviews','editorial_glossary_revisions','editorial_ops_alert_events','editorial_ops_alerts','editorial_ops_control','editorial_ops_settings','editorial_ops_worker_runs','editorial_publication_attempts','editorial_publication_jobs','editorial_publications','editorial_rss_dispatches','factual_cards','factual_claims','factual_sources','infrastructure_jobs','insights_events','insights_visitors','rss_external_keys','rss_feed_items','rss_feeds','rss_host_limits','rss_item_urls','rss_items','rss_jobs','rss_runs','schema_migrations','vehicle_article_links','vehicle_entities','vehicle_records','vehicle_reviews','vehicle_revision_sources','vehicle_revisions','vehicle_source_revisions','vehicle_sources'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',object_name);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC',object_name);
  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I',object_name,browser_role); END IF;
  END LOOP;
 END LOOP;
 FOR fn IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='S' AND EXISTS(SELECT 1 FROM pg_depend d JOIN pg_class t ON t.oid=d.refobjid WHERE d.objid=c.oid AND t.relname=ANY(ARRAY['business_campaigns','business_control','business_leads','business_limits','cms_article_paths','cms_article_quality_context','cms_articles','cms_audit','cms_authors','cms_home_modules','cms_home_slots','cms_media','cms_quality_policies','cms_quality_reviews','cms_quality_runs','cms_revision_media','cms_revision_sources','cms_revision_terms','cms_revisions','cms_section_regeneration_requests','cms_sessions','cms_sources','cms_terms','cms_users','community_control','community_polls','community_rate','community_sessions','community_votes','editorial_ai_usage','editorial_budget_events','editorial_budget_reservations','editorial_dictionary_imports','editorial_event_members','editorial_event_policies','editorial_event_runs','editorial_event_scores','editorial_events','editorial_glossary_records','editorial_glossary_reviews','editorial_glossary_revisions','editorial_ops_alert_events','editorial_ops_alerts','editorial_ops_control','editorial_ops_settings','editorial_ops_worker_runs','editorial_publication_attempts','editorial_publication_jobs','editorial_publications','editorial_rss_dispatches','factual_cards','factual_claims','factual_sources','infrastructure_jobs','insights_events','insights_visitors','rss_external_keys','rss_feed_items','rss_feeds','rss_host_limits','rss_item_urls','rss_items','rss_jobs','rss_runs','schema_migrations','vehicle_article_links','vehicle_entities','vehicle_records','vehicle_reviews','vehicle_revision_sources','vehicle_revisions','vehicle_source_revisions','vehicle_sources']) AND d.deptype IN ('a','i')) LOOP
  EXECUTE format('REVOKE ALL ON SEQUENCE public.%I FROM PUBLIC',fn.relname);
  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN EXECUTE format('REVOKE ALL ON SEQUENCE public.%I FROM %I',fn.relname,browser_role); END IF;
  END LOOP;
 END LOOP;
 FOR fn IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY(ARRAY['business_campaign_immutable','cms_immutable','cms_keep_first_publication','cms_sync_public_path','community_poll_immutable','editorial_article_search_text','vehicle_validate_identity']) LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I',fn.signature,browser_role); END IF;
  END LOOP;
 END LOOP;
 -- Safe first import only. Re-import never resets live configuration.
 IF fresh THEN
  UPDATE public.editorial_ops_control SET paused=true,reason='Initial import: waiting for operator approval';
  UPDATE public.community_control SET paused=true;
  UPDATE public.business_control SET analytics_paused=true,commercial_enabled=false;
 END IF;
END
$zda_import$;
COMMIT;
