BEGIN;

CREATE TABLE IF NOT EXISTS public.portfolio_profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id),
    display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 160)
);
CREATE TABLE IF NOT EXISTS public.portfolio_units (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject text NOT NULL CHECK (char_length(trim(subject)) BETWEEN 1 AND 160),
    unit text NOT NULL CHECK (char_length(trim(unit)) BETWEEN 1 AND 160),
    UNIQUE (subject, unit)
);
CREATE TABLE IF NOT EXISTS public.portfolio_entries (
    id uuid PRIMARY KEY,
    student_id uuid NOT NULL REFERENCES public.portfolio_profiles(id),
    unit_id bigint NOT NULL REFERENCES public.portfolio_units(id),
    title text NOT NULL,
    description text NOT NULL,
    learning text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.portfolio_files (
    entry_id uuid NOT NULL REFERENCES public.portfolio_entries(id),
    ordinal smallint NOT NULL,
    path text NOT NULL UNIQUE,
    filename text NOT NULL,
    mime text NOT NULL,
    PRIMARY KEY (entry_id, ordinal)
);

ALTER TABLE public.portfolio_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portfolio_profiles, public.portfolio_units,
    public.portfolio_entries, public.portfolio_files FROM anon, authenticated;

GRANT SELECT ON public.portfolio_units TO anon, authenticated;
DROP POLICY IF EXISTS portfolio_catalog ON public.portfolio_units;
CREATE POLICY portfolio_catalog ON public.portfolio_units FOR SELECT TO anon, authenticated USING (true);

GRANT SELECT ON public.portfolio_profiles TO authenticated;
DROP POLICY IF EXISTS portfolio_own_profile ON public.portfolio_profiles;
CREATE POLICY portfolio_own_profile ON public.portfolio_profiles FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('itse-portfolio', 'itse-portfolio', false, 50000000)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit;

-- These helpers expose only whether the current user can upload and whether a
-- private storage object belongs to a published entry.
CREATE OR REPLACE FUNCTION public.portfolio_can_upload()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (SELECT 1 FROM public.portfolio_profiles WHERE id = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.portfolio_can_upload() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_can_upload() TO authenticated;

CREATE OR REPLACE FUNCTION public.portfolio_is_published(object_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (SELECT 1 FROM public.portfolio_files WHERE path = object_path);
$$;
REVOKE ALL ON FUNCTION public.portfolio_is_published(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_is_published(text) TO anon, authenticated;

DROP POLICY IF EXISTS portfolio_insert_upload ON storage.objects;
CREATE POLICY portfolio_insert_upload ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'itse-portfolio' AND split_part(name, '/', 1) = (SELECT auth.uid())::text
            AND (SELECT public.portfolio_can_upload()));

DROP POLICY IF EXISTS portfolio_read_published ON storage.objects;
CREATE POLICY portfolio_read_published ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'itse-portfolio' AND public.portfolio_is_published(name));

DROP POLICY IF EXISTS portfolio_read_own_upload ON storage.objects;
CREATE POLICY portfolio_read_own_upload ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'itse-portfolio' AND split_part(name, '/', 1) = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS portfolio_remove_own_draft ON storage.objects;
CREATE POLICY portfolio_remove_own_draft ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'itse-portfolio' AND split_part(name, '/', 1) = (SELECT auth.uid())::text
       AND NOT public.portfolio_is_published(name));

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
    IF NOT EXISTS (SELECT 1 FROM public.portfolio_units AS units WHERE units.id = portfolio_publish.unit_id) THEN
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
           bool_and(coalesce((metadata->>'size')::bigint BETWEEN 1 AND 50000000, false))
    INTO actual_count, total_bytes, valid_sizes
    FROM selected_files;
    IF actual_count <> file_count OR NOT valid_sizes OR total_bytes > 100000000 THEN
        RAISE EXCEPTION 'Missing files or invalid upload size' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.portfolio_entries (id, student_id, unit_id, title, description, learning)
    VALUES (entry, author, unit_id, trim(title), trim(description), trim(learning));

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

CREATE OR REPLACE FUNCTION public.portfolio_feed(mine boolean DEFAULT false)
RETURNS TABLE(id uuid, title text, description text, learning text, author text, subject text, unit text, files jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT entries.id, entries.title, entries.description, entries.learning, profiles.display_name,
           units.subject, units.unit, coalesce(
               (SELECT jsonb_agg(jsonb_build_object('path', files.path, 'filename', files.filename, 'mime', files.mime)
                                 ORDER BY files.ordinal)
                FROM public.portfolio_files AS files WHERE files.entry_id = entries.id), '[]'::jsonb)
    FROM public.portfolio_entries AS entries
    JOIN public.portfolio_profiles AS profiles ON profiles.id = entries.student_id
    JOIN public.portfolio_units AS units ON units.id = entries.unit_id
    WHERE NOT coalesce(mine, false) OR entries.student_id = auth.uid()
    ORDER BY entries.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.portfolio_feed(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_feed(boolean) TO anon, authenticated;

COMMIT;
