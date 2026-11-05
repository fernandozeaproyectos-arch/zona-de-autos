CREATE TABLE editorial_dictionary_imports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provenance jsonb NOT NULL, checksum text NOT NULL,
 row_count integer NOT NULL, created_by uuid NOT NULL REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER editorial_dictionary_imports_immutable BEFORE UPDATE OR DELETE ON editorial_dictionary_imports FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_glossary_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('term','guide')),
 record_key text NOT NULL, search_text text NOT NULL DEFAULT '', category text NOT NULL,
 region text NOT NULL, state text NOT NULL CHECK(state IN ('draft','pending_review','approved','archived')),
 lock_version integer NOT NULL DEFAULT 1, current_revision_id uuid, approved_revision_id uuid,
 created_by uuid REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,record_key)
);
CREATE TABLE editorial_glossary_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), record_id uuid NOT NULL REFERENCES editorial_glossary_records(id),
 revision_number integer NOT NULL, data jsonb NOT NULL, change_note text NOT NULL,
 import_id uuid REFERENCES editorial_dictionary_imports(id), created_by uuid REFERENCES cms_users(id), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(record_id,revision_number), UNIQUE(record_id,id)
);
ALTER TABLE editorial_glossary_records ADD CONSTRAINT glossary_current_fk FOREIGN KEY(id,current_revision_id) REFERENCES editorial_glossary_revisions(record_id,id);
ALTER TABLE editorial_glossary_records ADD CONSTRAINT glossary_approved_fk FOREIGN KEY(id,approved_revision_id) REFERENCES editorial_glossary_revisions(record_id,id);
CREATE TRIGGER editorial_glossary_revisions_immutable BEFORE UPDATE OR DELETE ON editorial_glossary_revisions FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE TABLE editorial_glossary_reviews (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, record_id uuid NOT NULL REFERENCES editorial_glossary_records(id),
 revision_id uuid NOT NULL, decision text NOT NULL CHECK(decision IN ('submit','approve','reject','archive')),
 reason text NOT NULL, actor_id uuid REFERENCES cms_users(id), reviewed_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(record_id,revision_id) REFERENCES editorial_glossary_revisions(record_id,id)
);
CREATE TRIGGER editorial_glossary_reviews_immutable BEFORE UPDATE OR DELETE ON editorial_glossary_reviews FOR EACH ROW EXECUTE FUNCTION cms_immutable();
CREATE INDEX editorial_glossary_filter_idx ON editorial_glossary_records(kind,category,region,state);
-- Original product policy, not imported terminology or a claim of external review.
DO $$ DECLARE r uuid; v uuid; BEGIN
 INSERT INTO editorial_glossary_records(kind,record_key,category,region,state) VALUES('guide','main','style','MX','approved') RETURNING id INTO r;
 INSERT INTO editorial_glossary_revisions(record_id,revision_number,data,change_note) VALUES(r,1,'{"title":"Guía editorial de ZonaDeAutos","region":"MX","sections":[{"heading":"Precisión y evidencia","rules":["Conservar cifras, unidades, nombres propios y términos técnicos.","No modificar citas literalmente atribuidas.","Distinguir evidencia verificada, atribución, opinión e incertidumbre."]},{"heading":"Variedad contextual","rules":["Elegir conectores según su función lógica, sin introducir causalidad.","Atribuir con verbos fieles al acto de habla; no aumentar certeza ni culpabilidad.","Explicar los tecnicismos sin reemplazarlos por conceptos distintos.","Usar regionalismos mexicanos solo cuando conserven el significado."]},{"heading":"Originalidad y derechos","rules":["El glosario no sirve para ocultar copia o eludir atribución.","Redactar con estructura propia a partir de evidencia permitida, sin parafrasear obras ajenas para disimular su origen.","Abstenerse ante duda semántica, falta de derechos o evidencia insuficiente."]}]}','Política original del producto creada en Fase 9; no certifica revisión de fuentes externas.') RETURNING id INTO v;
 UPDATE editorial_glossary_records SET current_revision_id=v,approved_revision_id=v WHERE id=r;
 INSERT INTO editorial_glossary_reviews(record_id,revision_id,decision,reason) VALUES(r,v,'approve','Guía inicial del producto; autoría original, sin importación ni validación externa.');
END $$;
REVOKE ALL ON editorial_dictionary_imports,editorial_glossary_records,editorial_glossary_revisions,editorial_glossary_reviews FROM PUBLIC;
