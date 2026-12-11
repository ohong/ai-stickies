ALTER TABLE sessions ADD COLUMN cleanup_claimed_at timestamptz;
ALTER TABLE generations ADD COLUMN captions text[] NOT NULL DEFAULT '{}';
ALTER TABLE sticker_packs ADD COLUMN ready boolean NOT NULL DEFAULT false;
UPDATE sticker_packs p SET ready = true FROM generations g
WHERE g.id = p.generation_id AND
  (SELECT array_agg(sequence_number ORDER BY sequence_number) FROM stickers WHERE pack_id=p.id) = ARRAY[1,2,3,4,5,6,7,8,9,10];
UPDATE sticker_packs SET is_public = false WHERE NOT ready;
UPDATE generations g SET user_id = s.user_id FROM sessions s
WHERE g.session_id = s.id AND g.user_id IS NULL AND s.user_id IS NOT NULL;

-- Old workers cannot resume their provider calls. Preserve complete packs and settle interrupted work before seeding usage.
DO $$
DECLARE g generations; finished int;
BEGIN
  FOR g IN SELECT * FROM generations WHERE status IN ('pending','processing') FOR UPDATE LOOP
    SELECT count(*) INTO finished FROM sticker_packs WHERE generation_id=g.id AND ready;
    IF g.pack_generation_started_at IS NOT NULL THEN
      PERFORM refund_pack_generation(g.id,greatest(g.pack_credit_cost-finished-g.pack_credits_refunded,0));
    ELSIF NOT EXISTS (SELECT FROM style_previews WHERE generation_id=g.id) THEN
      UPDATE sessions SET generation_count=greatest(generation_count-1,0) WHERE id=g.session_id;
    END IF;
    IF finished>0 OR (g.pack_generation_started_at IS NULL AND EXISTS(SELECT FROM style_previews WHERE generation_id=g.id)) THEN
      UPDATE generations SET status='completed',completed_at=now() WHERE id=g.id;
    ELSE
      UPDATE generations SET status='failed',completed_at=now() WHERE id=g.id;
    END IF;
  END LOOP;
END $$;

CREATE TABLE generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  generation_id uuid NOT NULL REFERENCES generations ON DELETE CASCADE,
  preview_id uuid REFERENCES style_previews ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  lease_until timestamptz, lease_token uuid,
  prompts jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE generation_jobs ADD COLUMN repair_pack_id uuid UNIQUE REFERENCES sticker_packs ON DELETE CASCADE,
  ADD COLUMN repair_sticker_id uuid REFERENCES stickers ON DELETE CASCADE,
  ADD COLUMN repair_instruction text,
  ADD CONSTRAINT complete_repair_target CHECK ((repair_pack_id IS NULL) = (repair_sticker_id IS NULL));

CREATE INDEX generation_jobs_due ON generation_jobs(status, lease_until);
CREATE TABLE image_submissions (
  job_id uuid NOT NULL REFERENCES generation_jobs ON DELETE CASCADE,
  slot text NOT NULL, attempt int NOT NULL CHECK (attempt BETWEEN 1 AND 2),
  task_id text, PRIMARY KEY(job_id, slot, attempt)
);
CREATE TABLE generation_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  job_id uuid UNIQUE REFERENCES generation_jobs ON DELETE CASCADE,
  units integer NOT NULL CHECK (units > 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX generation_reservations_window ON generation_reservations(session_id, created_at);
INSERT INTO generation_reservations(session_id, units, created_at)
SELECT g.session_id,1,g.created_at FROM generations g
WHERE g.session_id IS NOT NULL AND g.created_at>now()-interval '24 hours' AND
  (EXISTS (SELECT FROM style_previews WHERE generation_id=g.id)
   OR EXISTS (SELECT FROM sticker_packs WHERE generation_id=g.id AND ready))
UNION ALL
SELECT session_id,pack_credit_cost-pack_credits_refunded,pack_generation_started_at FROM generations
WHERE session_id IS NOT NULL AND pack_generation_started_at>now()-interval '24 hours'
  AND pack_credit_cost>pack_credits_refunded;

CREATE VIEW session_usage WITH (security_invoker = true) AS
SELECT s.id,s.user_id,s.created_at,s.last_active_at,s.max_generations,s.cleanup_claimed_at,
  coalesce(sum(r.units),0)::integer AS generation_count,
  min(r.created_at) + interval '24 hours' AS quota_resets_at
FROM sessions s LEFT JOIN generation_reservations r ON r.session_id = s.id AND r.created_at > now() - interval '24 hours'
GROUP BY s.id;

CREATE OR REPLACE FUNCTION merge_anonymous_session(p_session_id uuid,p_user_id uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE src sessions; dest uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
  SELECT * INTO src FROM sessions WHERE id=p_session_id FOR UPDATE;
  SELECT id INTO dest FROM sessions WHERE user_id=p_user_id ORDER BY last_active_at DESC LIMIT 1 FOR UPDATE;
  IF src.id IS NULL OR src.cleanup_claimed_at IS NOT NULL OR (src.user_id IS NOT NULL AND src.user_id <> p_user_id) THEN RETURN dest; END IF;
  IF src.user_id = p_user_id THEN RETURN src.id; END IF;
  -- Legacy pack generation could assign an owner before its session was linked.
  IF EXISTS (SELECT FROM generations WHERE session_id=src.id AND user_id<>p_user_id) THEN RETURN dest; END IF;
  dest := coalesce(dest,src.id);
  UPDATE sessions SET user_id=p_user_id,last_active_at=now() WHERE id=dest;
  UPDATE generations SET user_id=p_user_id,session_id=dest WHERE session_id=src.id;
  IF dest <> src.id THEN
    UPDATE uploads SET session_id=dest WHERE session_id=src.id;
    UPDATE generation_reservations SET session_id=dest WHERE session_id=src.id;
    DELETE FROM sessions WHERE id=src.id;
  END IF;
  RETURN dest;
END $$;

CREATE FUNCTION claim_expired_sessions(p_cutoff timestamptz) RETURNS SETOF uuid
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE candidates uuid[];
BEGIN
  SELECT array_agg(id) INTO candidates FROM (
    SELECT s.id FROM sessions s
    WHERE s.user_id IS NULL AND s.last_active_at<p_cutoff AND NOT EXISTS (
      SELECT FROM generations g WHERE g.session_id=s.id AND (
        g.user_id IS NOT NULL
        OR EXISTS (SELECT FROM sticker_packs p WHERE p.generation_id=g.id AND p.is_public)
        OR EXISTS (SELECT FROM generation_jobs j WHERE j.generation_id=g.id AND j.status IN ('queued','running'))
      )
    )
    ORDER BY s.last_active_at LIMIT 100 FOR UPDATE OF s SKIP LOCKED
  ) due;
  -- Read a fresh snapshot after locking sessions shared with publication and job creation.
  RETURN QUERY
  UPDATE sessions s SET cleanup_claimed_at=coalesce(s.cleanup_claimed_at,now())
  WHERE s.id=ANY(candidates) AND s.user_id IS NULL AND s.last_active_at<p_cutoff
    AND NOT EXISTS (
      SELECT FROM generations g WHERE g.session_id=s.id AND (
        g.user_id IS NOT NULL
        OR EXISTS (SELECT FROM sticker_packs p WHERE p.generation_id=g.id AND p.is_public)
        OR EXISTS (SELECT FROM generation_jobs j WHERE j.generation_id=g.id AND j.status IN ('queued','running'))
      )
    )
  RETURNING s.id;
END
$$;

CREATE FUNCTION start_sticker_jobs(p_generation uuid, p_session uuid, p_user uuid, p_styles uuid[],
  p_upload uuid DEFAULT NULL,p_language text DEFAULT 'en',p_style text DEFAULT NULL,p_context text DEFAULT NULL,p_captions text[] DEFAULT '{}')
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE s sessions; g generations; n int; j uuid; style uuid;
BEGIN
  SELECT * INTO s FROM sessions WHERE id=p_session AND cleanup_claimed_at IS NULL FOR UPDATE;
  IF NOT FOUND OR (s.user_id IS NOT NULL AND s.user_id IS DISTINCT FROM p_user) THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
  IF p_upload IS NOT NULL THEN
    IF NOT EXISTS(SELECT FROM uploads WHERE id=p_upload AND session_id=s.id) THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
    SELECT * INTO g FROM generations WHERE id=p_generation;
    IF FOUND THEN
      IF g.session_id=s.id AND g.upload_id=p_upload THEN RETURN g.id; END IF;
      RAISE EXCEPTION 'ACCESS_DENIED';
    END IF;
    INSERT INTO generations(id,session_id,user_id,upload_id,language,status,provider,style_description,personal_context,captions)
    VALUES(p_generation,s.id,s.user_id,p_upload,(jsonb_populate_record(NULL::generations,jsonb_build_object('language',p_language))).language,'processing','runway',p_style,p_context,p_captions);
    n:=1;
  ELSE
    SELECT * INTO STRICT g FROM generations WHERE id=p_generation FOR UPDATE;
    IF p_user IS NULL OR g.session_id<>s.id OR g.user_id IS DISTINCT FROM p_user THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
    IF g.status='processing' THEN RAISE EXCEPTION 'GENERATION_ALREADY_PROCESSING'; END IF;
    n:=cardinality(p_styles);
    IF n IS NULL OR n NOT BETWEEN 1 AND 5 OR n <> (SELECT count(*) FROM style_previews WHERE generation_id=g.id AND id=ANY(p_styles))
      THEN RAISE EXCEPTION 'INVALID_STYLES'; END IF;
    IF EXISTS(SELECT FROM sticker_packs WHERE generation_id=g.id AND ready AND style_preview_id=ANY(p_styles)) THEN RAISE EXCEPTION 'ALREADY_COMPLETED'; END IF;
    UPDATE profiles SET credit_balance=credit_balance-n WHERE id=p_user AND credit_balance>=n;
    IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_CREDITS'; END IF;
    UPDATE generations SET status='processing',completed_at=NULL,pack_generation_started_at=now(),
      pack_credit_cost=n,pack_credits_refunded=0 WHERE id=g.id;
  END IF;
  IF n + (SELECT generation_count FROM session_usage WHERE id=s.id)>s.max_generations THEN RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED'; END IF;
  FOREACH style IN ARRAY (CASE WHEN p_upload IS NULL THEN p_styles ELSE ARRAY[NULL::uuid] END) LOOP
    INSERT INTO generation_jobs(generation_id,preview_id) VALUES(p_generation,style) RETURNING id INTO j;
    INSERT INTO generation_reservations(session_id,job_id,units) VALUES(s.id,j,1);
  END LOOP;
  UPDATE sessions SET last_active_at=now() WHERE id=s.id;
  RETURN p_generation;
END $$;

CREATE FUNCTION claim_sticker_jobs(p_generation uuid DEFAULT NULL) RETURNS SETOF generation_jobs
LANGUAGE sql SET search_path=public AS $$
  UPDATE generation_jobs SET status='running', lease_until=now()+interval '6 minutes',lease_token=gen_random_uuid()
  WHERE id IN (SELECT id FROM generation_jobs WHERE (status='queued' OR (status='running' AND lease_until<now()))
    AND (p_generation IS NULL OR generation_id=p_generation) ORDER BY created_at LIMIT 5 FOR UPDATE SKIP LOCKED)
  RETURNING *
$$;

CREATE FUNCTION finish_sticker_job(p_job uuid,p_token uuid,p_success boolean) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE j generation_jobs; g generations;
BEGIN
  SELECT * INTO j FROM generation_jobs WHERE id=p_job;
  SELECT * INTO g FROM generations WHERE id=j.generation_id FOR UPDATE;
  UPDATE generation_jobs SET status=CASE WHEN p_success THEN 'done' ELSE 'failed' END,lease_until=NULL
    WHERE id=p_job AND status='running' AND lease_token=p_token;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT p_success THEN
    DELETE FROM generation_reservations WHERE job_id=p_job;
    IF j.preview_id IS NOT NULL THEN
      UPDATE profiles SET credit_balance=credit_balance+1 WHERE id=g.user_id;
      UPDATE generations SET pack_credits_refunded=pack_credits_refunded+1 WHERE id=g.id;
    END IF;
  ELSIF j.preview_id IS NOT NULL THEN
    UPDATE sticker_packs SET ready=true WHERE id=p_job;
  END IF;
  IF NOT EXISTS(SELECT FROM generation_jobs WHERE generation_id=g.id AND repair_pack_id IS NULL AND status IN ('queued','running')) THEN
    IF p_success OR (j.preview_id IS NOT NULL AND EXISTS(SELECT FROM sticker_packs WHERE generation_id=g.id AND ready)) THEN
      UPDATE generations SET status='completed',completed_at=now() WHERE id=g.id;
    ELSE
      UPDATE generations SET status='failed',completed_at=now() WHERE id=g.id;
    END IF;
  END IF;
END $$;

ALTER TABLE generation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE generation_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE style_previews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON generation_jobs, generation_reservations, image_submissions, session_usage FROM PUBLIC,anon,authenticated;
GRANT ALL ON generation_jobs,generation_reservations,image_submissions,session_usage TO service_role;
REVOKE ALL ON FUNCTION start_sticker_jobs(uuid,uuid,uuid,uuid[],uuid,text,text,text,text[]),claim_sticker_jobs(uuid),finish_sticker_job(uuid,uuid,boolean),claim_expired_sessions(timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION start_sticker_jobs(uuid,uuid,uuid,uuid[],uuid,text,text,text,text[]),claim_sticker_jobs(uuid),finish_sticker_job(uuid,uuid,boolean),claim_expired_sessions(timestamptz) TO service_role;
ALTER TABLE stickers ADD COLUMN artwork_path text;

CREATE TABLE pending_uploads (
  storage_path text PRIMARY KEY, expires_at timestamptz NOT NULL DEFAULT now()+interval '3 hours',
  cleaning boolean NOT NULL DEFAULT false
);
ALTER TABLE pending_uploads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pending_uploads FROM PUBLIC,anon,authenticated;
GRANT ALL ON pending_uploads TO service_role;
CREATE FUNCTION finish_pending_upload() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  PERFORM FROM sessions WHERE id=NEW.session_id AND cleanup_claimed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SESSION_EXPIRED'; END IF;
  PERFORM FROM pending_uploads WHERE storage_path=NEW.storage_path FOR UPDATE;
  IF FOUND AND EXISTS(SELECT FROM pending_uploads WHERE storage_path=NEW.storage_path AND (cleaning OR expires_at<now())) THEN
    RAISE EXCEPTION 'UPLOAD_EXPIRED';
  END IF;
  IF EXISTS(SELECT FROM uploads WHERE storage_path=NEW.storage_path AND session_id=NEW.session_id) THEN
    RAISE unique_violation USING MESSAGE='Upload is already complete';
  END IF;
  IF NOT EXISTS(SELECT FROM storage.objects WHERE bucket_id='uploads' AND name=NEW.storage_path) THEN
    RAISE EXCEPTION 'UPLOAD_UNAVAILABLE';
  END IF;
  UPDATE sessions SET last_active_at=now() WHERE id=NEW.session_id;
  DELETE FROM pending_uploads WHERE storage_path=NEW.storage_path;
  RETURN NEW;
END $$;
CREATE TRIGGER finalize_upload BEFORE INSERT ON uploads FOR EACH ROW EXECUTE FUNCTION finish_pending_upload();
REVOKE ALL ON FUNCTION finish_pending_upload() FROM PUBLIC,anon,authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('uploads','uploads',false,10485760,ARRAY['image/jpeg','image/png','image/webp']),
       ('stickers','stickers',false,10485760,ARRAY['image/png','application/zip'])
ON CONFLICT(id) DO NOTHING;

CREATE FUNCTION ensure_account_session(p_user uuid,p_limit int) RETURNS uuid
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE dest uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  SELECT id INTO dest FROM sessions WHERE user_id=p_user ORDER BY last_active_at DESC LIMIT 1;
  IF dest IS NULL THEN
    INSERT INTO sessions(user_id,max_generations) VALUES(p_user,p_limit) RETURNING id INTO dest;
  END IF;
  RETURN dest;
END $$;
REVOKE ALL ON FUNCTION ensure_account_session FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION ensure_account_session TO service_role;

CREATE FUNCTION claim_abandoned_uploads() RETURNS TABLE(storage_path text)
LANGUAGE sql SET search_path=public AS $$
  UPDATE pending_uploads p SET cleaning=true WHERE p.storage_path IN
    (SELECT u.storage_path FROM pending_uploads u WHERE u.expires_at<now()
     ORDER BY u.expires_at LIMIT 100 FOR UPDATE SKIP LOCKED) RETURNING p.storage_path
$$;
CREATE FUNCTION publish_ready_pack(p_pack uuid,p_session uuid,p_user uuid,p_slug text) RETURNS text
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE s sessions; g generations; p sticker_packs;
BEGIN
  SELECT gen.* INTO STRICT g FROM generations gen JOIN sticker_packs sp ON sp.generation_id=gen.id WHERE sp.id=p_pack;
  SELECT * INTO STRICT s FROM sessions WHERE id=g.session_id FOR UPDATE;
  SELECT * INTO STRICT g FROM generations WHERE id=g.id AND session_id=s.id;
  IF s.cleanup_claimed_at IS NOT NULL OR NOT ((g.user_id IS NOT NULL AND g.user_id IS NOT DISTINCT FROM p_user)
    OR (g.user_id IS NULL AND s.user_id IS NULL AND s.id IS NOT DISTINCT FROM p_session)) THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
  SELECT * INTO STRICT p FROM sticker_packs WHERE id=p_pack FOR UPDATE;
  IF NOT p.ready THEN RAISE EXCEPTION 'PACK_INCOMPLETE'; END IF;
  IF p.is_public THEN RETURN p.share_slug; END IF;
  UPDATE sticker_packs SET is_public=true,share_slug=p_slug WHERE id=p.id;
  RETURN p_slug;
END $$;
REVOKE ALL ON FUNCTION publish_ready_pack,claim_abandoned_uploads FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION publish_ready_pack,claim_abandoned_uploads TO service_role;
