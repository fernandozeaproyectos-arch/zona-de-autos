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
