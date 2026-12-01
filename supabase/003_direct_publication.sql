BEGIN;

-- A student can stage copies only for original files in their own folder.
-- The existing public read policy still requires a published database record.
CREATE OR REPLACE FUNCTION public.portfolio_own_copy(object_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT public.portfolio_can_upload()
       AND object_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/([1-9]|10)$'
       AND NOT EXISTS (
           SELECT 1 FROM public.portfolio_entries
           WHERE id::text = split_part(object_path, '/', 1) AND student_id <> auth.uid()
       )
       AND EXISTS (
           SELECT 1 FROM storage.objects
           WHERE bucket_id = 'itse-portfolio'
             AND name = auth.uid()::text || '/' || split_part(object_path, '/', 1) || '/' || split_part(object_path, '/', 3)
       );
$$;
REVOKE ALL ON FUNCTION public.portfolio_own_copy(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_own_copy(text) TO authenticated;

DROP POLICY IF EXISTS portfolio_stage_own_copy ON storage.objects;
CREATE POLICY portfolio_stage_own_copy ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'itse-portfolio-public' AND public.portfolio_own_copy(name));

DROP POLICY IF EXISTS portfolio_read_own_copy ON storage.objects;
CREATE POLICY portfolio_read_own_copy ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'itse-portfolio-public' AND public.portfolio_own_copy(name));

DROP POLICY IF EXISTS portfolio_remove_own_copy ON storage.objects;
CREATE POLICY portfolio_remove_own_copy ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'itse-portfolio-public' AND public.portfolio_own_copy(name)
       AND NOT public.portfolio_copy_is_public(name));

CREATE OR REPLACE FUNCTION public.portfolio_publish_owned(entry uuid, expected_revision integer, copy_revision uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT public.portfolio_can_upload() THEN
        RAISE EXCEPTION 'Student required' USING ERRCODE = '42501';
    END IF;

    PERFORM 1 FROM public.portfolio_entries
    WHERE id = entry AND student_id = auth.uid() AND status = 'pending' AND revision = expected_revision
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Evidence changed or access denied' USING ERRCODE = '40001';
    END IF;

    IF copy_revision IS NULL OR NOT EXISTS (SELECT 1 FROM public.portfolio_files WHERE entry_id = entry)
       OR EXISTS (
           SELECT 1 FROM public.portfolio_files AS files
           WHERE files.entry_id = entry AND NOT EXISTS (
               SELECT 1 FROM storage.objects AS copy
               JOIN storage.objects AS original ON original.bucket_id = 'itse-portfolio' AND original.name = files.path
               WHERE copy.bucket_id = 'itse-portfolio-public'
                 AND copy.name = entry::text || '/' || copy_revision::text || '/' || files.ordinal::text
                 AND copy.metadata->>'size' = original.metadata->>'size'
                 AND copy.metadata->>'mimetype' = original.metadata->>'mimetype'
           )
       )
    THEN
        RAISE EXCEPTION 'Missing publication copies' USING ERRCODE = '22023';
    END IF;

    UPDATE public.portfolio_entries
    SET status = 'approved', reason = NULL, publication = copy_revision, revision = revision + 1
    WHERE id = entry;
    RETURN entry;
END;
$$;
REVOKE ALL ON FUNCTION public.portfolio_publish_owned(uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_publish_owned(uuid, integer, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.portfolio_submit_direct(
    entry uuid, unit_id bigint, title text, description text, learning text, filenames text[], copy_revision uuid
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    PERFORM public.portfolio_publish(entry, unit_id, title, description, learning, filenames);
    RETURN public.portfolio_publish_owned(entry, 1, copy_revision);
END;
$$;
REVOKE ALL ON FUNCTION public.portfolio_submit_direct(uuid, bigint, text, text, text, text[], uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_submit_direct(uuid, bigint, text, text, text, text[], uuid)
    TO authenticated;

COMMIT;
