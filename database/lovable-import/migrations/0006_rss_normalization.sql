-- Nullable until the next authorized 200 response; never invent provenance for older rows.
ALTER TABLE rss_feed_items ADD COLUMN normalization jsonb;
ALTER TABLE rss_feed_items ADD COLUMN normalized_at timestamptz;
ALTER TABLE rss_feeds ADD COLUMN normalizer_version text;
ALTER TABLE rss_feed_items ADD CONSTRAINT rss_normalization_object CHECK(normalization IS NULL OR (jsonb_typeof(normalization)='object' AND normalization->>'version' IS NOT NULL));
