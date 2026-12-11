CREATE FUNCTION start_sticker_repair(p_pack uuid,p_sticker uuid,p_user uuid,p_instruction text)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE p sticker_packs; g generations; j uuid;
BEGIN
  SELECT * INTO STRICT p FROM sticker_packs WHERE id=p_pack FOR UPDATE;
  SELECT * INTO STRICT g FROM generations WHERE id=p.generation_id;
  IF p_user IS NULL OR p_user IS DISTINCT FROM g.user_id OR NOT p.ready OR p.style_preview_id IS NULL
    OR NOT EXISTS(SELECT FROM stickers WHERE id=p_sticker AND pack_id=p_pack) THEN RAISE EXCEPTION 'UNAVAILABLE'; END IF;
  SELECT id INTO j FROM generation_jobs WHERE repair_pack_id=p.id;
  IF FOUND THEN RAISE EXCEPTION 'REPAIR_USED'; END IF;
  PERFORM FROM sessions WHERE id=g.session_id FOR UPDATE;
  IF (SELECT generation_count>=max_generations FROM session_usage WHERE id=g.session_id) THEN RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED'; END IF;
  INSERT INTO generation_jobs(generation_id,preview_id,repair_pack_id,repair_sticker_id,repair_instruction)
    VALUES(g.id,p.style_preview_id,p.id,p_sticker,left(p_instruction,200)) RETURNING id INTO j;
  INSERT INTO generation_reservations(session_id,job_id,units) VALUES(g.session_id,j,1);
  RETURN j;
END $$;
REVOKE ALL ON FUNCTION start_sticker_repair FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION start_sticker_repair TO service_role;

CREATE FUNCTION finish_sticker_repair(p_job uuid,p_token uuid,p_success boolean) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  UPDATE generation_jobs SET status=CASE WHEN p_success THEN 'done' ELSE 'failed' END, lease_until=NULL
    WHERE id=p_job AND repair_pack_id IS NOT NULL AND status='running' AND lease_token=p_token;
  IF FOUND AND NOT p_success THEN DELETE FROM generation_reservations WHERE job_id=p_job; END IF;
END $$;
REVOKE ALL ON FUNCTION finish_sticker_repair FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION finish_sticker_repair TO service_role;
