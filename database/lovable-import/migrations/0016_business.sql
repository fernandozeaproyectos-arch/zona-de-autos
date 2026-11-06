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
