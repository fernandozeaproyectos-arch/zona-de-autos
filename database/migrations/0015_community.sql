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
