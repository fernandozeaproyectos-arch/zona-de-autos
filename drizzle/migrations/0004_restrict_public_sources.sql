DROP POLICY IF EXISTS public_sources ON public.sources;
CREATE POLICY public_sources ON public.sources FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.articles a WHERE a.source_id = sources.id AND a.status = 'published' AND a.image_path IS NOT NULL AND a.image_path <> ''));