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
