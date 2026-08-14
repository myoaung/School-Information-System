-- dialect: postgres
-- Security fix: Add parameterized query support to execute_select and execute_sql
-- Previous versions accepted raw SQL with interpolated values — SQL injection risk.
-- New versions accept $1, $2... placeholders and a params array for safe binding.

-- ─── Parameterized SELECT ─────────────────────────────────────────
-- Usage: SELECT * FROM users WHERE id = $1 AND role = $2
-- Params: [123, 'admin']
CREATE OR REPLACE FUNCTION execute_select(query TEXT, params JSONB DEFAULT '[]'::jsonb)
RETURNS SETOF JSONB AS $$
DECLARE
  i INT;
BEGIN
  -- If no params, execute directly (backward compatible)
  IF jsonb_array_length(params) = 0 THEN
    RETURN QUERY EXECUTE query;
  ELSE
    -- Use EXECUTE ... USING for safe parameter binding
    RETURN QUERY EXECUTE query USING VARIADIC array[
      SELECT jsonb_array_elements_text(params)
    ]::text[];
  END IF;
EXCEPTION WHEN OTHERS THEN
  RETURN QUERY SELECT jsonb_build_object('error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── Parameterized SQL Execution (for INSERT/UPDATE/DELETE) ───────
-- Usage: UPDATE users SET name = $1 WHERE id = $2
-- Params: ['John', 456]
-- Supports RETURNING clause: INSERT ... RETURNING id → returns [{"id": 123}]
CREATE OR REPLACE FUNCTION execute_sql(query TEXT, params JSONB DEFAULT '[]'::jsonb)
RETURNS JSONB AS $$
DECLARE
  result jsonb;
  upper_query text := upper(query);
BEGIN
  IF jsonb_array_length(params) = 0 THEN
    -- Check if query has RETURNING clause
    IF position('RETURNING' in upper_query) > 0 THEN
      EXECUTE query INTO result;
      RETURN result;
    ELSE
      EXECUTE query;
      RETURN '{"success": true}'::jsonb;
    END IF;
  ELSE
    IF position('RETURNING' in upper_query) > 0 THEN
      EXECUTE query USING VARIADIC array[
        SELECT jsonb_array_elements_text(params)
      ] INTO result;
      RETURN result;
    ELSE
      EXECUTE query USING VARIADIC array[
        SELECT jsonb_array_elements_text(params)
      ]::text[];
      RETURN '{"success": true}'::jsonb;
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
