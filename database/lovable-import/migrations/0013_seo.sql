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
