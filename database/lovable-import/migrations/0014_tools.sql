-- Additive Spanish search over immutable article revisions; no sample data/providers.
CREATE FUNCTION editorial_article_search_text(doc jsonb) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT concat_ws(' ',doc->>'title',doc->>'excerpt',doc->>'updateNote',(doc->'keyPoints')::text,doc->'sponsor'->>'name',
  (SELECT string_agg(CASE b->>'type'
   WHEN 'paragraph' THEN b->>'text' WHEN 'heading' THEN b->>'text'
   WHEN 'quote' THEN concat_ws(' ',b->>'text',b->>'attribution')
   WHEN 'step' THEN concat_ws(' ',b->>'title',b->>'text')
   WHEN 'qa' THEN concat_ws(' ',b->>'question',b->>'answer')
   WHEN 'list' THEN (b->'items')::text
   WHEN 'ranking' THEN concat_ws(' ',jsonb_path_query_array(b,'$.items[*].title')::text,jsonb_path_query_array(b,'$.items[*].text')::text)
   WHEN 'comparison' THEN concat_ws(' ',b->>'caption',(b->'columns')::text,(b->'rows')::text)
   ELSE '' END,' ') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(doc->'blocks')='array' THEN doc->'blocks' ELSE '[]'::jsonb END) b))
$$;
CREATE INDEX cms_revision_search_spanish_idx ON cms_revisions USING gin(to_tsvector('spanish',editorial_article_search_text(document)));
