-- Replace execute_select / execute_sql: correct parameter binding, service_role only.
-- Run once in the Supabase SQL Editor. Kept outside server/migrations on purpose:
-- migrate.js splits statements on ";" and would break the function bodies.
BEGIN;

DROP FUNCTION IF EXISTS public.execute_select(text);
DROP FUNCTION IF EXISTS public.execute_sql(text);
DROP FUNCTION IF EXISTS public.execute_select(text, jsonb);
DROP FUNCTION IF EXISTS public.execute_sql(text, jsonb);

-- Replace $1, $2 ... with safely quoted literals in ONE pass over the template.
-- Placeholders inside strings, identifiers and comments are left untouched,
-- and inserted values are never scanned again.
CREATE OR REPLACE FUNCTION public.bind_params(tmpl text, params jsonb)
RETURNS text LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  tok text;
  n int;
  result text := '';
BEGIN
  IF params IS NULL OR jsonb_array_length(params) = 0 THEN
    RETURN tmpl;
  END IF;
  FOR tok IN
    SELECT t.m[1]
    FROM regexp_matches(
      tmpl,
      $re$'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|/\*(?:[^*]|\*+[^*/])*\*+/|\$[0-9]+|[^'"$/-]+|.$re$,
      'g'
    ) WITH ORDINALITY AS t(m, ord)
    ORDER BY t.ord
  LOOP
    IF tok ~ '^\$[0-9]+$' THEN
      n := substr(tok, 2)::int;
      IF n < 1 OR n > jsonb_array_length(params) THEN
        RAISE EXCEPTION 'missing value for parameter %', tok;
      END IF;
      result := result || ' ' || quote_nullable(params ->> (n - 1)) || ' ';
    ELSE
      result := result || tok;
    END IF;
  END LOOP;
  RETURN result;
END;
$fn$;

CREATE FUNCTION public.execute_select(query text, params jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, pg_temp AS $fn$
DECLARE
  stmt text := regexp_replace(public.bind_params(query, params), ';\s*$', '');
  result jsonb;
BEGIN
  EXECUTE 'SELECT COALESCE(jsonb_agg(to_jsonb(q)), ''[]''::jsonb) FROM (' || stmt || E'\n) AS q'
    INTO result;
  RETURN result;
END;
$fn$;

CREATE FUNCTION public.execute_sql(query text, params jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, pg_temp AS $fn$
DECLARE
  stmt text := regexp_replace(public.bind_params(query, params), ';\s*$', '');
  -- query text without strings and comments, used only to detect RETURNING
  bare text := regexp_replace(query, $re$'(?:[^']|'')*'|--[^\n]*$re$, ' ', 'g');
  result jsonb;
  affected bigint;
BEGIN
  IF bare ~* '^\s*(insert|update|delete)\y' AND bare ~* '\yreturning\y' THEN
    EXECUTE 'WITH q AS (' || stmt || E'\n) SELECT COALESCE(jsonb_agg(to_jsonb(q)), ''[]''::jsonb) FROM q'
      INTO result;
    RETURN result;
  END IF;
  EXECUTE stmt;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'changes', affected);
END;
$fn$;

REVOKE ALL ON FUNCTION public.bind_params(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.execute_select(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.execute_sql(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bind_params(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.execute_select(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.execute_sql(text, jsonb) TO service_role;

COMMIT;

-- Tell the API layer to reload function signatures.
NOTIFY pgrst, 'reload schema';
