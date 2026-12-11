-- Include files written before a worker could commit their metadata.
CREATE FUNCTION claimed_session_objects(p_sessions uuid[],p_bucket text)
RETURNS TABLE(path text) LANGUAGE sql STABLE SET search_path=public AS $$
  WITH claimed AS (
    SELECT id FROM sessions WHERE id=ANY(p_sessions) AND cleanup_claimed_at IS NOT NULL AND user_id IS NULL
  ), gens AS (
    SELECT id FROM generations WHERE session_id IN (SELECT id FROM claimed)
  ), packs AS (
    SELECT id,zip_storage_path,marketplace_zip_path FROM sticker_packs WHERE generation_id IN (SELECT id FROM gens)
  ), known AS (
    SELECT storage_path FROM uploads WHERE p_bucket='uploads' AND session_id IN (SELECT id FROM claimed)
    UNION ALL SELECT preview_storage_path FROM style_previews WHERE p_bucket='stickers' AND generation_id IN (SELECT id FROM gens)
    UNION ALL SELECT zip_storage_path FROM packs WHERE p_bucket='stickers'
    UNION ALL SELECT marketplace_zip_path FROM packs WHERE p_bucket='stickers'
    UNION ALL SELECT storage_path FROM stickers WHERE p_bucket='stickers' AND pack_id IN (SELECT id FROM packs)
    UNION ALL SELECT artwork_path FROM stickers WHERE p_bucket='stickers' AND pack_id IN (SELECT id FROM packs)
  )
  SELECT o.name FROM storage.objects o WHERE o.bucket_id=p_bucket AND (
    split_part(o.name,'/',1) IN (SELECT id::text FROM claimed)
    OR (p_bucket='stickers' AND split_part(o.name,'/',1) IN (SELECT id::text FROM gens))
    OR o.name IN (SELECT storage_path FROM known)
  ) ORDER BY o.name LIMIT 100
$$;
REVOKE ALL ON FUNCTION claimed_session_objects FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION claimed_session_objects TO service_role;
