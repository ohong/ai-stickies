CREATE TABLE public.sticker_pack_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  generation_id uuid NOT NULL REFERENCES public.generations(id) ON DELETE CASCADE,
  preview_id uuid NOT NULL REFERENCES public.style_previews(id) ON DELETE CASCADE,
  stripe_session_id text UNIQUE,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (generation_id, preview_id),
  CHECK (paid_at IS NULL OR stripe_session_id IS NOT NULL)
);

ALTER TABLE public.sticker_pack_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sticker_pack_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.sticker_pack_orders TO service_role;

ALTER TABLE public.generation_jobs
  ADD COLUMN sticker_pack_order_id uuid UNIQUE REFERENCES public.sticker_pack_orders(id) ON DELETE CASCADE,
  ADD COLUMN retry_started_at timestamptz,
  ADD COLUMN requires_support boolean NOT NULL DEFAULT false;

-- Keep historical balances and purchases for existing records. New accounts receive no credits.
ALTER TABLE public.profiles ALTER COLUMN credit_balance SET DEFAULT 0;
UPDATE public.credit_packs SET is_active=false WHERE is_active;
REVOKE EXECUTE ON FUNCTION public.start_pack_generation(uuid,uuid,uuid,integer),
  public.refund_pack_generation(uuid,integer),
  public.complete_purchase(uuid),
  public.deduct_credits(uuid,integer),
  public.add_credits(uuid,integer)
FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.start_sticker_jobs(
  p_generation uuid, p_session uuid, p_user uuid, p_styles uuid[],
  p_upload uuid DEFAULT NULL, p_language text DEFAULT 'en', p_style text DEFAULT NULL,
  p_context text DEFAULT NULL, p_captions text[] DEFAULT '{}'
)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE s sessions; g generations; j uuid;
BEGIN
  IF p_upload IS NULL THEN RAISE EXCEPTION 'PAYMENT_REQUIRED'; END IF;
  SELECT * INTO s FROM sessions WHERE id=p_session AND cleanup_claimed_at IS NULL FOR UPDATE;
  IF NOT FOUND OR s.user_id IS DISTINCT FROM p_user THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
  IF NOT EXISTS(SELECT FROM uploads WHERE id=p_upload AND session_id=s.id) THEN
    RAISE EXCEPTION 'ACCESS_DENIED';
  END IF;
  SELECT * INTO g FROM generations WHERE id=p_generation;
  IF FOUND THEN
    IF g.session_id=s.id AND g.upload_id=p_upload THEN RETURN g.id; END IF;
    RAISE EXCEPTION 'ACCESS_DENIED';
  END IF;
  IF 1 + (SELECT generation_count FROM session_usage WHERE id=s.id)>s.max_generations THEN
    RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED';
  END IF;
  INSERT INTO generations(id,session_id,user_id,upload_id,language,status,provider,style_description,personal_context,captions)
  VALUES(p_generation,s.id,s.user_id,p_upload,(jsonb_populate_record(NULL::generations,jsonb_build_object('language',p_language))).language,'processing','runway',p_style,p_context,p_captions);
  INSERT INTO generation_jobs(generation_id) VALUES(p_generation) RETURNING id INTO j;
  INSERT INTO generation_reservations(session_id,job_id,units) VALUES(s.id,j,1);
  UPDATE sessions SET last_active_at=now() WHERE id=s.id;
  RETURN p_generation;
END $$;

CREATE FUNCTION public.reserve_sticker_pack_order(p_generation uuid, p_preview uuid, p_user uuid)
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

  SELECT * INTO order_row FROM sticker_pack_orders WHERE generation_id=p_generation AND preview_id=p_preview;
  IF FOUND THEN
    IF order_row.paid_at IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_PAID'; END IF;
    RETURN order_row.id;
  END IF;
  IF EXISTS (
    SELECT FROM sticker_packs WHERE generation_id=p_generation AND style_preview_id=p_preview AND ready
  ) OR EXISTS (
    SELECT FROM generation_jobs WHERE generation_id=p_generation AND preview_id=p_preview
      AND repair_pack_id IS NULL AND status IN ('queued','running')
  ) THEN RAISE EXCEPTION 'ALREADY_RUNNING'; END IF;

  INSERT INTO sticker_pack_orders(user_id,generation_id,preview_id)
  VALUES(p_user,p_generation,p_preview) ON CONFLICT (generation_id,preview_id) DO NOTHING;
  SELECT * INTO STRICT order_row FROM sticker_pack_orders WHERE generation_id=p_generation AND preview_id=p_preview;
  IF order_row.paid_at IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_PAID'; END IF;
  RETURN order_row.id;
END $$;

CREATE FUNCTION public.bind_sticker_pack_checkout(p_order uuid, p_checkout text, p_previous_checkout text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE order_row sticker_pack_orders;
BEGIN
  SELECT * INTO order_row FROM sticker_pack_orders WHERE id=p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF p_checkout IS NULL OR p_checkout='' THEN RAISE EXCEPTION 'CHECKOUT_MISMATCH'; END IF;
  IF order_row.stripe_session_id=p_checkout THEN RETURN; END IF;
  IF order_row.paid_at IS NOT NULL OR order_row.stripe_session_id IS DISTINCT FROM p_previous_checkout THEN
    RAISE EXCEPTION 'CHECKOUT_MISMATCH';
  END IF;
  UPDATE sticker_pack_orders SET stripe_session_id=p_checkout WHERE id=p_order;
END $$;

CREATE FUNCTION public.fulfill_sticker_pack_order(p_order uuid, p_checkout text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE order_row sticker_pack_orders;
BEGIN
  SELECT * INTO order_row FROM sticker_pack_orders WHERE id=p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF p_checkout IS NULL OR p_checkout='' OR
    (order_row.stripe_session_id IS NOT NULL AND order_row.stripe_session_id<>p_checkout)
  THEN RAISE EXCEPTION 'CHECKOUT_MISMATCH'; END IF;
  IF order_row.paid_at IS NOT NULL THEN RETURN order_row.generation_id; END IF;

  UPDATE sticker_pack_orders SET stripe_session_id=p_checkout, paid_at=now() WHERE id=p_order;
  UPDATE generations SET status='processing',completed_at=NULL,
    pack_generation_started_at=now() WHERE id=order_row.generation_id;
  INSERT INTO generation_jobs(generation_id,preview_id,sticker_pack_order_id)
  VALUES(order_row.generation_id,order_row.preview_id,order_row.id);
  RETURN order_row.generation_id;
END $$;

CREATE FUNCTION public.retry_sticker_pack_order(p_generation uuid, p_preview uuid, p_user uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE order_row sticker_pack_orders; job generation_jobs;
BEGIN
  SELECT * INTO order_row FROM sticker_pack_orders
  WHERE generation_id=p_generation AND preview_id=p_preview AND user_id=p_user FOR UPDATE;
  IF NOT FOUND OR order_row.paid_at IS NULL THEN RAISE EXCEPTION 'PAYMENT_REQUIRED'; END IF;

  -- Lock generations before jobs, matching the worker's completion lock order.
  PERFORM FROM generations WHERE id=p_generation AND user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ACCESS_DENIED'; END IF;
  SELECT * INTO STRICT job FROM generation_jobs WHERE sticker_pack_order_id=order_row.id FOR UPDATE;
  IF job.status IN ('done','queued','running') THEN RETURN p_generation; END IF;
  IF job.requires_support OR job.retry_started_at IS NOT NULL THEN RAISE EXCEPTION 'RETRY_EXHAUSTED'; END IF;

  UPDATE generation_jobs SET status='queued',lease_until=NULL,lease_token=NULL,retry_started_at=now()
  WHERE id=job.id;
  UPDATE generations SET status='processing',completed_at=NULL WHERE id=p_generation;
  RETURN p_generation;
END $$;

DROP FUNCTION public.finish_sticker_job(uuid,uuid,boolean);
CREATE FUNCTION public.finish_sticker_job(
  p_job uuid, p_token uuid, p_success boolean, p_requires_support boolean DEFAULT false
)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE j generation_jobs; g generations;
BEGIN
  SELECT * INTO j FROM generation_jobs WHERE id=p_job;
  SELECT * INTO g FROM generations WHERE id=j.generation_id FOR UPDATE;
  IF p_success AND j.sticker_pack_order_id IS NOT NULL THEN
    p_success := coalesce((
      SELECT array_agg(sequence_number ORDER BY sequence_number)=ARRAY[1,2,3,4,5,6,7,8,9,10]
      FROM stickers WHERE pack_id=p_job
    ), false);
  END IF;
  UPDATE generation_jobs SET status=CASE WHEN p_success THEN 'done' ELSE 'failed' END,
    lease_until=NULL, requires_support=NOT p_success AND p_requires_support
    WHERE id=p_job AND status='running' AND lease_token=p_token;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT p_success THEN
    DELETE FROM generation_reservations WHERE job_id=p_job;
    IF j.preview_id IS NOT NULL AND j.sticker_pack_order_id IS NULL THEN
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

REVOKE ALL ON FUNCTION public.reserve_sticker_pack_order(uuid,uuid,uuid),
  public.bind_sticker_pack_checkout(uuid,text,text), public.fulfill_sticker_pack_order(uuid,text),
  public.retry_sticker_pack_order(uuid,uuid,uuid), public.finish_sticker_job(uuid,uuid,boolean,boolean)
FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_sticker_pack_order(uuid,uuid,uuid),
  public.bind_sticker_pack_checkout(uuid,text,text), public.fulfill_sticker_pack_order(uuid,text),
  public.retry_sticker_pack_order(uuid,uuid,uuid), public.finish_sticker_job(uuid,uuid,boolean,boolean)
TO service_role;
