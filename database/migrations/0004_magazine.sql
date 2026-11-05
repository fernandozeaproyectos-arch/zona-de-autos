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
