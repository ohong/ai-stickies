-- Service-only, single row so all instances serialize short admission decisions.
CREATE TABLE image_budget (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  free_usd numeric NOT NULL DEFAULT 5 CHECK (free_usd >= 0),
  paid_usd numeric NOT NULL DEFAULT 50 CHECK (paid_usd >= 0),
  concurrent_requests int NOT NULL DEFAULT 12 CHECK (concurrent_requests > 0)
);
INSERT INTO image_budget DEFAULT VALUES;
CREATE TABLE image_holds (
  owner_id uuid PRIMARY KEY,
  paid boolean NOT NULL,
  day date NOT NULL,
  remaining numeric NOT NULL CHECK (remaining >= 0),
  reserved_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX image_holds_day ON image_holds(day,paid);
-- Retain non-identifying totals even if cleanup cascades to image_submissions.
CREATE TABLE image_spend (
  job_id uuid NOT NULL,
  slot text NOT NULL,
  attempt int NOT NULL,
  paid boolean NOT NULL,
  provider text NOT NULL,
  reserved_usd numeric NOT NULL,
  reported_usd numeric CHECK (reported_usd >= 0),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  PRIMARY KEY(job_id,slot,attempt)
);
CREATE INDEX image_spend_time ON image_spend(submitted_at,paid);
ALTER TABLE image_budget ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_spend ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON image_budget,image_holds,image_spend FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON image_budget,image_holds,image_spend TO service_role;
GRANT INSERT,UPDATE ON image_holds,image_spend TO service_role;
ALTER TABLE generation_jobs ADD COLUMN budget_resume_at timestamptz;
GRANT UPDATE (budget_resume_at,image_provider) ON generation_jobs TO service_role;

CREATE FUNCTION image_allowance(p_owner uuid,p_paid boolean,p_amount numeric,p_hold boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE cap numeric; spent numeric; held numeric; today date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  SELECT CASE WHEN p_paid THEN paid_usd ELSE free_usd END INTO STRICT cap FROM image_budget FOR UPDATE;
  SELECT coalesce(sum(greatest(reserved_usd,reported_usd)),0) INTO spent FROM image_spend
    WHERE paid=p_paid AND submitted_at >= (today::timestamp AT TIME ZONE 'UTC');
  -- An abandoned checkout must never block a paid worker. Count holds only
  -- for new admissions, retiring unpaid holds after thirty minutes.
  SELECT coalesce(sum(h.remaining),0) INTO held FROM image_holds h
    LEFT JOIN sticker_pack_orders o ON o.id=h.owner_id AND h.paid
    WHERE p_hold AND h.paid=p_paid AND h.day=today AND h.owner_id<>p_owner
      AND (NOT h.paid OR (o.refunded_at IS NULL AND
        (o.paid_at IS NOT NULL OR h.reserved_at>now()-interval '30 minutes')));
  IF spent+held+p_amount>cap THEN RETURN false; END IF;
  IF p_hold THEN
    INSERT INTO image_holds(owner_id,paid,day,remaining) VALUES(p_owner,p_paid,today,p_amount)
      ON CONFLICT(owner_id) DO UPDATE SET day=today,remaining=p_amount,reserved_at=now();
  ELSE
    UPDATE image_holds SET remaining=greatest(remaining-p_amount,0)
      WHERE owner_id=p_owner AND day=today AND paid=p_paid;
  END IF;
  RETURN true;
END $$;

CREATE FUNCTION reserve_order_budget(p_order uuid,p_provider text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o sticker_pack_orders; provider text;
BEGIN
  SELECT * INTO STRICT o FROM sticker_pack_orders WHERE id=p_order AND paid_at IS NULL FOR UPDATE;
  provider := coalesce(o.image_provider,p_provider);
  IF provider IS NULL OR provider NOT IN ('runway','nano-banana-3') THEN RAISE EXCEPTION 'INVALID_PROVIDER'; END IF;
  PERFORM FROM image_budget FOR UPDATE;
  -- One unpaid hold per buyer. Existing Stripe sessions remain payable.
  DELETE FROM image_holds h USING sticker_pack_orders other
    WHERE other.user_id=o.user_id AND other.paid_at IS NULL AND other.id<>o.id AND h.owner_id=other.id;
  IF NOT image_allowance(o.id,true,(o.sticker_count+o.redraws)*
    CASE WHEN provider='runway' THEN 0.04 ELSE 0.25 END,true) THEN RETURN false; END IF;
  UPDATE sticker_pack_orders SET image_provider=provider WHERE id=o.id;
  RETURN true;
END $$;

CREATE FUNCTION public.reserve_sticker_pack_order(p_generation uuid, p_preview uuid, p_user uuid,
  p_product text, p_currency text, p_amount integer, p_expired_checkout text DEFAULT NULL,
  p_provider text DEFAULT 'runway', p_locale text DEFAULT 'en')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE order_row sticker_pack_orders;
BEGIN
  IF p_user IS NULL OR NOT EXISTS(
    SELECT FROM generations g
    JOIN sessions s ON s.id=g.session_id
    JOIN style_previews p ON p.generation_id=g.id
    WHERE g.id=p_generation AND p.id=p_preview AND g.user_id=p_user
      AND s.user_id=p_user AND s.cleanup_claimed_at IS NULL
  ) THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;

  SELECT * INTO order_row FROM sticker_pack_orders WHERE generation_id=p_generation AND preview_id=p_preview FOR UPDATE;
  IF FOUND THEN
    IF order_row.paid_at IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_PAID'; END IF;
    IF order_row.user_id IS DISTINCT FROM p_user THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
    -- Rotate terms only after Stripe confirms expiry or a terminal unpaid checkout.
    IF p_expired_checkout IS NOT NULL THEN
      IF order_row.stripe_session_id IS DISTINCT FROM p_expired_checkout OR p_product='legacy'
        THEN RAISE EXCEPTION 'CHECKOUT_MISMATCH'; END IF;
      UPDATE sticker_pack_orders SET previous_session_id=stripe_session_id, stripe_session_id=NULL,
        product=p_product, currency=p_currency, amount=p_amount, checkout_locale=p_locale,
        image_provider=NULL WHERE id=order_row.id RETURNING * INTO order_row;
    END IF;
  ELSE
    IF p_product IS NULL OR p_product='legacy' OR p_expired_checkout IS NOT NULL THEN
      RAISE EXCEPTION 'ORDER_NOT_FOUND';
    END IF;
    IF EXISTS (
      SELECT FROM sticker_packs WHERE generation_id=p_generation AND style_preview_id=p_preview AND ready
    ) OR EXISTS (
      SELECT FROM generation_jobs WHERE generation_id=p_generation AND preview_id=p_preview
        AND repair_pack_id IS NULL AND status IN ('queued','running')
    ) THEN RAISE EXCEPTION 'ALREADY_RUNNING'; END IF;

    INSERT INTO sticker_pack_orders(user_id,generation_id,preview_id,product,currency,amount,checkout_locale)
    VALUES(p_user,p_generation,p_preview,p_product,p_currency,p_amount,p_locale) ON CONFLICT (generation_id,preview_id) DO NOTHING;
    SELECT * INTO STRICT order_row FROM sticker_pack_orders WHERE generation_id=p_generation AND preview_id=p_preview FOR UPDATE;
    IF order_row.paid_at IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_PAID'; END IF;
  END IF;
  -- Admission failure rolls back a new order or a rotation before Stripe sees it.
  IF order_row.product <> 'legacy' AND order_row.stripe_session_id IS NULL THEN
    IF NOT reserve_order_budget(order_row.id,p_provider) THEN RAISE EXCEPTION 'DAILY_BUDGET'; END IF;
  END IF;
  RETURN order_row.id;
END $$;

REVOKE ALL ON FUNCTION public.reserve_sticker_pack_order FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_sticker_pack_order TO service_role;

CREATE FUNCTION reserve_image_attempt(p_job uuid,p_token uuid,p_slot text,p_attempt int,p_provider text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j generation_jobs; owner_key uuid; concurrency int; price numeric;
BEGIN
  SELECT * INTO STRICT j FROM generation_jobs WHERE id=p_job AND status='running'
    AND lease_token=p_token AND lease_until>now() FOR UPDATE;
  IF j.image_provider IS DISTINCT FROM p_provider OR p_provider NOT IN ('runway','nano-banana-3')
    OR (p_attempt<>1 AND (p_provider<>'runway' OR p_attempt<>2))
    OR (j.preview_id IS NULL AND p_slot<>'high')
    OR (j.repair_pack_id IS NOT NULL AND p_slot<>'repair')
    OR (j.preview_id IS NOT NULL AND j.repair_pack_id IS NULL AND p_slot NOT IN
      (SELECT n::text FROM generate_series(1,j.sticker_count) n))
    THEN RAISE EXCEPTION 'INVALID_IMAGE_SLOT'; END IF;
  IF EXISTS(SELECT FROM image_submissions WHERE job_id=p_job AND slot=p_slot AND attempt=p_attempt)
    THEN RETURN 'busy'; END IF;
  SELECT concurrent_requests INTO STRICT concurrency FROM image_budget FOR UPDATE;
  IF (SELECT count(*) FROM image_spend WHERE settled_at IS NULL AND submitted_at>now()-interval '30 minutes')>=concurrency
    THEN RETURN 'busy'; END IF;
  SELECT sticker_pack_order_id INTO owner_key FROM generation_jobs WHERE id=coalesce(j.repair_pack_id,j.id);
  price := CASE WHEN p_provider='runway' THEN 0.02 ELSE 0.25 END;
  IF NOT image_allowance(coalesce(owner_key,j.id),j.preview_id IS NOT NULL,price,false)
    THEN
      -- Compute the wake time in the same transaction as the decision. Other
      -- in-flight slots may finish polling after midnight.
      RETURN 'exhausted:' || extract(epoch FROM (now() AT TIME ZONE 'UTC')::date + interval '1 day')::bigint;
  END IF;
  INSERT INTO image_submissions(job_id,slot,attempt) VALUES(p_job,p_slot,p_attempt);
  INSERT INTO image_spend(job_id,slot,attempt,paid,provider,reserved_usd)
    VALUES(p_job,p_slot,p_attempt,j.preview_id IS NOT NULL,p_provider,price);
  RETURN 'reserved';
END $$;

-- Count only preview jobs, including previews merged from a guest session.
-- Older accounts may have several sessions or several previews in the window.
ALTER TABLE sessions ALTER COLUMN max_generations SET DEFAULT 1;
CREATE OR REPLACE VIEW session_usage WITH (security_invoker = true) AS
SELECT s.id,s.user_id,s.created_at,s.last_active_at,1 AS max_generations,s.cleanup_claimed_at,
  (usage.last_preview IS NOT NULL)::integer AS generation_count,
  usage.last_preview + interval '24 hours' AS quota_resets_at
FROM sessions s CROSS JOIN LATERAL (
  SELECT max(r.created_at) AS last_preview
  FROM sessions owner_session
  JOIN generation_reservations r ON r.session_id=owner_session.id
  JOIN generation_jobs j ON j.id=r.job_id
  WHERE (owner_session.id=s.id OR owner_session.user_id=s.user_id)
    AND j.preview_id IS NULL AND r.created_at>now()-interval '24 hours'
) usage;

DROP FUNCTION start_sticker_jobs(uuid,uuid,uuid,uuid[],uuid,text,text,text,text[]);
CREATE FUNCTION start_sticker_jobs(p_generation uuid,p_session uuid,p_user uuid,p_styles uuid[],
  p_upload uuid DEFAULT NULL,p_language text DEFAULT 'en',p_style text DEFAULT NULL,p_context text DEFAULT NULL,
  p_captions text[] DEFAULT '{}',p_provider text DEFAULT 'runway')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s sessions; g generations; j uuid;
BEGIN
  IF p_upload IS NULL THEN RAISE EXCEPTION 'PAYMENT_REQUIRED'; END IF;
  -- Use the same lock order as guest merge before checking account-wide quota.
  IF p_user IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text,0)); END IF;
  SELECT * INTO s FROM sessions WHERE id=p_session AND cleanup_claimed_at IS NULL FOR UPDATE;
  IF NOT FOUND OR s.user_id IS DISTINCT FROM p_user OR
    NOT EXISTS(SELECT FROM uploads WHERE id=p_upload AND session_id=s.id)
    THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
  SELECT * INTO g FROM generations WHERE id=p_generation;
  IF FOUND THEN
    IF g.session_id=s.id AND g.upload_id=p_upload THEN RETURN g.id; END IF;
    RAISE EXCEPTION 'ACCESS_DENIED';
  END IF;
  IF (SELECT generation_count FROM session_usage WHERE id=s.id)>0 THEN
    RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED';
  END IF;
  INSERT INTO generations(id,session_id,user_id,upload_id,language,status,provider,style_description,personal_context,captions)
    VALUES(p_generation,s.id,s.user_id,p_upload,(jsonb_populate_record(NULL::generations,jsonb_build_object('language',p_language))).language,
      'processing','runway',p_style,p_context,p_captions);
  INSERT INTO generation_jobs(generation_id,image_provider) VALUES(p_generation,p_provider) RETURNING id INTO j;
  IF NOT image_allowance(j,false,CASE WHEN p_provider='runway' THEN 0.04 ELSE 0.25 END,true)
    THEN RAISE EXCEPTION 'DAILY_BUDGET'; END IF;
  INSERT INTO generation_reservations(session_id,job_id,units) VALUES(s.id,j,1);
  UPDATE sessions SET last_active_at=now() WHERE id=s.id;
  RETURN p_generation;
END $$;

-- Both rows live in the same authenticated session and share its immutable
-- preview object. Storage cleanup is session-scoped.
ALTER TABLE generations ADD COLUMN source_preview_id uuid;
CREATE FUNCTION reuse_sticker_preview(p_generation uuid,p_source uuid,p_user uuid,p_language text,p_context text,p_captions text[])
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE src style_previews; g generations;
BEGIN
  -- The reuse limit covers all of the owner's sessions, like the preview quota.
  IF p_user IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text,0)); END IF;
  SELECT * INTO src FROM style_previews WHERE id=p_source;
  SELECT * INTO g FROM generations WHERE id=src.generation_id AND user_id=p_user;
  IF NOT FOUND OR NOT EXISTS(SELECT FROM sessions WHERE id=g.session_id AND user_id=p_user AND cleanup_claimed_at IS NULL FOR UPDATE)
    THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
  IF EXISTS(SELECT FROM generations WHERE id=p_generation AND user_id=p_user AND source_preview_id=p_source)
    THEN RETURN p_generation; END IF;
  IF (SELECT count(*) FROM generations WHERE user_id=p_user AND source_preview_id IS NOT NULL
    AND created_at>now()-interval '24 hours')>=10 THEN RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED'; END IF;
  INSERT INTO generations(id,session_id,user_id,upload_id,language,status,provider,style_description,personal_context,captions,completed_at,source_preview_id)
    VALUES(p_generation,g.session_id,p_user,g.upload_id,(jsonb_populate_record(NULL::generations,jsonb_build_object('language',p_language))).language,
      'completed',g.provider,g.style_description,p_context,p_captions,now(),p_source);
  INSERT INTO style_previews(generation_id,style_name,fidelity_level,preview_storage_path,description)
    VALUES(p_generation,src.style_name,src.fidelity_level,src.preview_storage_path,src.description);
  RETURN p_generation;
END $$;

REVOKE ALL ON FUNCTION image_allowance,reserve_order_budget,reserve_image_attempt,start_sticker_jobs,reuse_sticker_preview FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION reserve_image_attempt,start_sticker_jobs,reuse_sticker_preview TO service_role;

-- The job id doubles as the pack id. Freeze the entitlement for downstream
-- exports, including legacy packs that predate generation jobs.
ALTER TABLE sticker_packs ADD COLUMN sticker_count integer NOT NULL DEFAULT 10 CHECK (sticker_count IN (8,10,24));
UPDATE sticker_packs p SET sticker_count=j.sticker_count FROM generation_jobs j WHERE j.id=p.id;
CREATE FUNCTION set_pack_sticker_count() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  NEW.sticker_count := coalesce((SELECT sticker_count FROM generation_jobs WHERE id=NEW.id),10);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION set_pack_sticker_count FROM PUBLIC,anon,authenticated;
CREATE TRIGGER pack_entitlement BEFORE INSERT OR UPDATE OF sticker_count ON sticker_packs
  FOR EACH ROW EXECUTE FUNCTION set_pack_sticker_count();
