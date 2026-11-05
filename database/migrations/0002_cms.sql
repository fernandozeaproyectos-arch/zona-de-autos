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
