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
