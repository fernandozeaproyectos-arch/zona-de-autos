-- Additive integrity rules; keep previously applied migrations immutable.
ALTER TABLE cms_articles ADD CONSTRAINT cms_schedule_pair_check
 CHECK ((scheduled_at IS NULL) = (scheduled_by IS NULL));
ALTER TABLE cms_articles ADD CONSTRAINT cms_approved_current_check
 CHECK (state NOT IN ('approved','scheduled','published') OR
   (approved_revision_id IS NOT NULL AND current_revision_id IS NOT NULL AND approved_revision_id=current_revision_id));
ALTER TABLE cms_articles ADD CONSTRAINT cms_publication_current_check
 CHECK (state <> 'published' OR
   (published_revision_id IS NOT NULL AND published_revision_id=current_revision_id));
ALTER TABLE cms_articles ADD CONSTRAINT cms_archive_visibility_check
 CHECK (state <> 'archived' OR published_revision_id IS NULL);
ALTER TABLE cms_revisions ADD COLUMN category_kind text NOT NULL DEFAULT 'category' CHECK (category_kind='category');
ALTER TABLE cms_revisions ADD CONSTRAINT cms_revision_category_kind_fk
 FOREIGN KEY(category_id,category_kind) REFERENCES cms_terms(id,kind);
ALTER TABLE cms_revision_terms ADD COLUMN term_kind text NOT NULL DEFAULT 'tag' CHECK (term_kind='tag');
ALTER TABLE cms_revision_terms ADD CONSTRAINT cms_revision_tag_kind_fk
 FOREIGN KEY(term_id,term_kind) REFERENCES cms_terms(id,kind);
