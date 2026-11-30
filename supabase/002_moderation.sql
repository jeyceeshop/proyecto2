BEGIN;

ALTER TABLE public.portfolio_profiles ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'student'
    CHECK (role IN ('student', 'coordinator'));
-- Existing publications used their original files. Return them to review so
-- approval can create separate copies and revoke access to the originals.
ALTER TABLE public.portfolio_entries ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected'));
ALTER TABLE public.portfolio_entries ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE public.portfolio_entries ADD COLUMN IF NOT EXISTS publication uuid;
ALTER TABLE public.portfolio_entries ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;
ALTER TABLE public.portfolio_units ADD COLUMN IF NOT EXISTS selectable boolean NOT NULL DEFAULT false;

INSERT INTO public.portfolio_units(subject, unit, selectable)
SELECT subject, unit, true
FROM unnest(ARRAY['Matemática', 'Redacción de Informe', 'Inglés', 'Habilidades Digitales']) AS s(subject)
CROSS JOIN unnest(ARRAY['Unidad I', 'Unidad II', 'Unidad III', 'Unidad IV', 'Unidad V']) AS u(unit)
ON CONFLICT (subject, unit) DO UPDATE SET selectable = true;

CREATE OR REPLACE FUNCTION public.portfolio_can_upload()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (SELECT 1 FROM public.portfolio_profiles WHERE id = auth.uid() AND role = 'student');
$$;

CREATE OR REPLACE FUNCTION public.portfolio_is_coordinator()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (SELECT 1 FROM public.portfolio_profiles WHERE id = auth.uid() AND role = 'coordinator');
$$;
REVOKE ALL ON FUNCTION public.portfolio_is_coordinator() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_is_coordinator() TO authenticated;

UPDATE storage.buckets
SET public = false, file_size_limit = 50000000,
    allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
WHERE id = 'itse-portfolio';

DROP POLICY IF EXISTS portfolio_read_published ON storage.objects;
DROP POLICY IF EXISTS portfolio_read_own_upload ON storage.objects;
CREATE POLICY portfolio_read_own_upload ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'itse-portfolio' AND
       (split_part(name, '/', 1) = (SELECT auth.uid())::text OR (SELECT public.portfolio_is_coordinator())));

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('itse-portfolio-public', 'itse-portfolio-public', false, 50000000)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit;

CREATE OR REPLACE FUNCTION public.portfolio_copy_is_public(object_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.portfolio_entries AS entries JOIN public.portfolio_files AS files ON files.entry_id = entries.id
        WHERE entries.id::text = split_part(object_path,'/',1)
          AND entries.id::text || '/' || entries.publication::text || '/' || files.ordinal::text = object_path
          AND entries.status = 'approved'
    );
$$;
REVOKE ALL ON FUNCTION public.portfolio_copy_is_public(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_copy_is_public(text) TO anon, authenticated;

DROP POLICY IF EXISTS portfolio_read_public_copy ON storage.objects;
CREATE POLICY portfolio_read_public_copy ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'itse-portfolio-public' AND public.portfolio_copy_is_public(name));

DROP POLICY IF EXISTS portfolio_coordinate_copies ON storage.objects;
CREATE POLICY portfolio_coordinate_copies ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'itse-portfolio-public' AND (SELECT public.portfolio_is_coordinator()));

DROP POLICY IF EXISTS portfolio_create_copy ON storage.objects;
CREATE POLICY portfolio_create_copy ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'itse-portfolio-public' AND (SELECT public.portfolio_is_coordinator()));

DROP POLICY IF EXISTS portfolio_remove_copy ON storage.objects;
CREATE POLICY portfolio_remove_copy ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'itse-portfolio-public' AND (SELECT public.portfolio_is_coordinator())
       AND NOT public.portfolio_copy_is_public(name));

DROP FUNCTION IF EXISTS public.portfolio_feed(boolean);
CREATE OR REPLACE FUNCTION public.portfolio_feed(mine boolean DEFAULT false, review boolean DEFAULT false)
RETURNS TABLE(id uuid, title text, description text, learning text, author text, author_id uuid,
              subject text, unit text, unit_id bigint, created_at timestamptz, status text, reason text,
              revision integer, files jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT entries.id, entries.title, entries.description, entries.learning, profiles.display_name,
           CASE WHEN review THEN entries.student_id END,
           units.subject, units.unit, units.id, entries.created_at, entries.status,
           CASE WHEN mine OR review THEN entries.reason END, entries.revision,
           coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'path', CASE WHEN mine OR review THEN files.path
                        ELSE entries.id::text || '/' || entries.publication::text || '/' || files.ordinal::text END,
                    'ordinal', files.ordinal, 'filename', files.filename, 'mime', files.mime) ORDER BY files.ordinal)
                FROM public.portfolio_files AS files WHERE files.entry_id = entries.id), '[]'::jsonb)
    FROM public.portfolio_entries AS entries
    JOIN public.portfolio_profiles AS profiles ON profiles.id = entries.student_id
    JOIN public.portfolio_units AS units ON units.id = entries.unit_id
    WHERE (review AND public.portfolio_is_coordinator())
       OR (NOT review AND mine AND entries.student_id = auth.uid())
       OR (NOT review AND NOT mine AND entries.status = 'approved' AND entries.publication IS NOT NULL)
    ORDER BY entries.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.portfolio_feed(boolean, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_feed(boolean, boolean) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.portfolio_edit(entry uuid, new_unit bigint, new_title text,
    new_description text, new_learning text, expected_revision integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT public.portfolio_can_upload() THEN RAISE EXCEPTION 'Student required' USING ERRCODE = '42501'; END IF;
    IF coalesce(char_length(trim(new_title)),0) NOT BETWEEN 1 AND 160
       OR coalesce(char_length(trim(new_description)),0) NOT BETWEEN 1 AND 2000
       OR coalesce(char_length(trim(new_learning)),0) NOT BETWEEN 1 AND 2000
       OR NOT EXISTS (SELECT 1 FROM public.portfolio_units WHERE id = new_unit AND selectable)
    THEN RAISE EXCEPTION 'Invalid evidence fields' USING ERRCODE = '22023'; END IF;
    UPDATE public.portfolio_entries SET unit_id = new_unit, title = trim(new_title),
        description = trim(new_description), learning = trim(new_learning), status = 'pending', reason = NULL,
        revision = revision + 1
    WHERE id = entry AND student_id = auth.uid() AND status IN ('pending','rejected') AND revision = expected_revision;
    IF NOT FOUND THEN RAISE EXCEPTION 'Evidence changed or access denied' USING ERRCODE = '40001'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.portfolio_edit(uuid, bigint, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_edit(uuid, bigint, text, text, text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.portfolio_delete_pending(entry uuid, expected_revision integer)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE object_paths text[];
BEGIN
    IF NOT public.portfolio_can_upload() THEN RAISE EXCEPTION 'Student required' USING ERRCODE = '42501'; END IF;
    PERFORM 1 FROM public.portfolio_entries
        WHERE id = entry AND student_id = auth.uid() AND status = 'pending' AND revision = expected_revision FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Evidence changed or access denied' USING ERRCODE = '40001'; END IF;
    WITH removed AS (DELETE FROM public.portfolio_files WHERE entry_id = entry RETURNING path)
        SELECT array_agg(path) INTO object_paths FROM removed;
    DELETE FROM public.portfolio_entries WHERE id = entry;
    RETURN coalesce(object_paths, ARRAY[]::text[]);
END;
$$;
REVOKE ALL ON FUNCTION public.portfolio_delete_pending(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_delete_pending(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.portfolio_review(entry uuid, decision text, review_reason text,
    copy_revision uuid, expected_revision integer)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE current_entry public.portfolio_entries%ROWTYPE;
DECLARE paths text[];
BEGIN
    IF NOT public.portfolio_is_coordinator() THEN RAISE EXCEPTION 'Coordinator required' USING ERRCODE = '42501'; END IF;
    SELECT * INTO current_entry FROM public.portfolio_entries WHERE id = entry AND revision = expected_revision FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Evidence has changed' USING ERRCODE = '40001'; END IF;
    IF decision = 'approve' AND current_entry.status = 'pending' THEN
        IF copy_revision IS NULL OR NOT EXISTS (SELECT 1 FROM public.portfolio_files WHERE entry_id = entry)
            OR EXISTS (
                SELECT 1 FROM public.portfolio_files files
                WHERE files.entry_id = entry AND NOT EXISTS (
                    SELECT 1 FROM storage.objects AS copy
                    JOIN storage.objects AS original ON original.bucket_id = 'itse-portfolio' AND original.name = files.path
                    WHERE copy.bucket_id = 'itse-portfolio-public'
                      AND copy.name = entry::text || '/' || copy_revision::text || '/' || files.ordinal::text
                      AND copy.metadata->>'size' = original.metadata->>'size'
                      AND copy.metadata->>'mimetype' = original.metadata->>'mimetype'
                )
            )
        THEN RAISE EXCEPTION 'Missing publication copies' USING ERRCODE = '22023'; END IF;
        UPDATE public.portfolio_entries SET status = 'approved', reason = NULL, publication = copy_revision,
            revision = revision + 1 WHERE id = entry;
    ELSIF decision = 'reject' AND current_entry.status = 'pending' THEN
        IF coalesce(char_length(trim(review_reason)),0) NOT BETWEEN 1 AND 1000
        THEN RAISE EXCEPTION 'A rejection reason is required' USING ERRCODE = '22023'; END IF;
        UPDATE public.portfolio_entries SET status = 'rejected', reason = trim(review_reason),
            revision = revision + 1 WHERE id = entry;
    ELSIF decision = 'withdraw' AND current_entry.status = 'approved' THEN
        SELECT array_agg(entry::text || '/' || current_entry.publication::text || '/' || files.ordinal::text)
        INTO paths FROM public.portfolio_files files WHERE files.entry_id = entry;
        UPDATE public.portfolio_entries SET status = 'pending', reason = NULL, publication = NULL,
            revision = revision + 1 WHERE id = entry;
    ELSE RAISE EXCEPTION 'Decision is no longer valid' USING ERRCODE = '40001'; END IF;
    RETURN coalesce(paths, ARRAY[]::text[]);
END;
$$;
REVOKE ALL ON FUNCTION public.portfolio_review(uuid, text, text, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_review(uuid, text, text, uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.portfolio_publish(
    entry uuid, unit_id bigint, title text, description text, learning text, filenames text[]
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    author uuid := auth.uid();
    file_count integer := coalesce(cardinality(filenames), 0);
    actual_count integer;
    total_bytes bigint;
    valid_sizes boolean;
    folder text := author::text || '/' || entry::text || '/';
BEGIN
    IF NOT public.portfolio_can_upload() THEN
        RAISE EXCEPTION 'Portfolio account required' USING ERRCODE = '42501';
    END IF;
    IF entry IS NULL OR file_count NOT BETWEEN 1 AND 10
       OR coalesce(char_length(trim(title)), 0) NOT BETWEEN 1 AND 160
       OR coalesce(char_length(trim(description)), 0) NOT BETWEEN 1 AND 2000
       OR coalesce(char_length(trim(learning)), 0) NOT BETWEEN 1 AND 2000
       OR EXISTS (SELECT 1 FROM unnest(filenames) AS file(name)
                  WHERE coalesce(char_length(name), 0) NOT BETWEEN 1 AND 200)
    THEN
        RAISE EXCEPTION 'Invalid portfolio entry' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.portfolio_units AS units WHERE units.id = portfolio_publish.unit_id AND units.selectable) THEN
        RAISE EXCEPTION 'Unknown unit' USING ERRCODE = '22023';
    END IF;
    WITH selected_files AS (
        SELECT objects.metadata
        FROM storage.objects AS objects
        JOIN generate_series(1, file_count) AS slots(slot) ON objects.name = folder || slots.slot::text
        WHERE objects.bucket_id = 'itse-portfolio'
        FOR UPDATE OF objects
    )
    SELECT count(*), coalesce(sum((metadata->>'size')::bigint), 0),
           bool_and(coalesce((metadata->>'size')::bigint BETWEEN 1 AND 50000000
               AND metadata->>'mimetype' IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp'), false))
    INTO actual_count, total_bytes, valid_sizes
    FROM selected_files;
    IF actual_count <> file_count OR NOT valid_sizes OR total_bytes > 100000000 THEN
        RAISE EXCEPTION 'Missing files or invalid upload size' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.portfolio_entries (id, student_id, unit_id, title, description, learning, status)
    VALUES (entry, author, unit_id, trim(title), trim(description), trim(learning), 'pending');

    INSERT INTO public.portfolio_files (entry_id, ordinal, path, filename, mime)
    SELECT entry, slots.slot, objects.name, filenames[slots.slot],
           CASE WHEN objects.metadata->>'mimetype' IN ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')
                THEN objects.metadata->>'mimetype' ELSE 'application/octet-stream' END
    FROM storage.objects AS objects
    JOIN generate_series(1, file_count) AS slots(slot) ON objects.name = folder || slots.slot::text
    WHERE objects.bucket_id = 'itse-portfolio';
    RETURN entry;
END;
$$;
REVOKE ALL ON FUNCTION public.portfolio_publish(uuid, bigint, text, text, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_publish(uuid, bigint, text, text, text, text[]) TO authenticated;

COMMIT;
