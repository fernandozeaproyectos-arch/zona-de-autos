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
