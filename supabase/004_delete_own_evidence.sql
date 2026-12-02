BEGIN;

CREATE OR REPLACE FUNCTION public.portfolio_delete_owned(entry uuid, expected_revision integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    current_entry public.portfolio_entries%ROWTYPE;
    originals text[];
    copies text[];
BEGIN
    IF NOT public.portfolio_can_upload() THEN
        RAISE EXCEPTION 'Student required' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO current_entry FROM public.portfolio_entries
    WHERE id = entry AND student_id = auth.uid() AND revision = expected_revision
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Evidence changed or access denied' USING ERRCODE = '40001';
    END IF;

    WITH removed AS (
        DELETE FROM public.portfolio_files WHERE entry_id = entry RETURNING path, ordinal
    )
    SELECT array_agg(path), array_agg(entry::text || '/' || current_entry.publication::text || '/' || ordinal::text)
    INTO originals, copies FROM removed;

    DELETE FROM public.portfolio_entries WHERE id = entry;
    RETURN jsonb_build_object(
        'originals', coalesce(originals, ARRAY[]::text[]),
        'copies', CASE WHEN current_entry.publication IS NULL THEN ARRAY[]::text[] ELSE coalesce(copies, ARRAY[]::text[]) END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.portfolio_delete_owned(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_delete_owned(uuid, integer) TO authenticated;

COMMIT;
