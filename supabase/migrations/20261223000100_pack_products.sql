-- Existing rows retain their original ten stickers and single redraw.
ALTER TABLE public.sticker_pack_orders
  ADD COLUMN product text NOT NULL DEFAULT 'legacy' CHECK (product IN ('legacy','personal','animated','deluxe')),
  ADD COLUMN sticker_count integer GENERATED ALWAYS AS
    (CASE product WHEN 'legacy' THEN 10 WHEN 'deluxe' THEN 24 ELSE 8 END) STORED,
  ADD COLUMN redraws integer GENERATED ALWAYS AS
    (CASE product WHEN 'animated' THEN 2 WHEN 'deluxe' THEN 3 ELSE 1 END) STORED,
  ADD COLUMN amount integer NOT NULL DEFAULT 999,
  ADD COLUMN currency text NOT NULL DEFAULT 'usd',
  ADD COLUMN previous_session_id text,
  ADD COLUMN checkout_locale text NOT NULL DEFAULT 'en' CHECK (checkout_locale IN ('en','ja','zh-TW','th')),
  ADD COLUMN image_provider text CHECK (image_provider IN ('runway','nano-banana-3')),
  ADD COLUMN refunded_at timestamptz CHECK (refunded_at IS NULL OR paid_at IS NOT NULL),
  ADD CONSTRAINT pack_price CHECK (
    (product, currency, amount) IN (
      ('legacy','usd',999),
      ('personal','usd',399), ('personal','jpy',500), ('personal','twd',9900),
      ('animated','usd',699), ('animated','jpy',900), ('animated','twd',17900),
      ('deluxe','usd',999), ('deluxe','jpy',1480), ('deluxe','twd',24900)
    )
  );

ALTER TABLE public.generation_jobs
  ADD COLUMN product text NOT NULL DEFAULT 'legacy' CHECK (product IN ('legacy','personal','animated','deluxe')),
  ADD COLUMN sticker_count integer GENERATED ALWAYS AS
    (CASE product WHEN 'legacy' THEN 10 WHEN 'deluxe' THEN 24 ELSE 8 END) STORED,
  ADD COLUMN redraws integer GENERATED ALWAYS AS
    (CASE product WHEN 'animated' THEN 2 WHEN 'deluxe' THEN 3 ELSE 1 END) STORED,
  ADD COLUMN redraw_restored boolean NOT NULL DEFAULT false,
  DROP CONSTRAINT generation_jobs_repair_pack_id_key;

CREATE INDEX repairs_by_pack ON public.generation_jobs(repair_pack_id) WHERE repair_pack_id IS NOT NULL;

-- Only the reservation and fulfillment functions may write purchase terms.
REVOKE INSERT, UPDATE, DELETE ON public.sticker_pack_orders FROM service_role;
REVOKE UPDATE ON public.generation_jobs FROM service_role;
GRANT UPDATE (status, lease_until, lease_token, prompts, requires_support, retry_started_at, redraw_restored)
  ON public.generation_jobs TO service_role;

DROP FUNCTION public.reserve_sticker_pack_order(uuid,uuid,uuid);
DROP FUNCTION public.fulfill_sticker_pack_order(uuid,text);

CREATE FUNCTION public.fulfill_sticker_pack_order(p_order uuid, p_checkout text, p_product text, p_currency text, p_amount integer, p_refunded boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE order_row sticker_pack_orders;
BEGIN
  SELECT * INTO order_row FROM sticker_pack_orders WHERE id=p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF (order_row.product,order_row.currency,order_row.amount) IS DISTINCT FROM (p_product,p_currency,p_amount)
    THEN RAISE EXCEPTION 'PRICE_MISMATCH'; END IF;
  IF order_row.product<>'legacy' AND order_row.stripe_session_id IS NULL THEN RAISE EXCEPTION 'CHECKOUT_MISMATCH'; END IF;
  IF p_checkout IS NULL OR p_checkout='' OR
    (order_row.stripe_session_id IS NOT NULL AND order_row.stripe_session_id<>p_checkout)
  THEN RAISE EXCEPTION 'CHECKOUT_MISMATCH'; END IF;
  -- A refund can precede the completion event. Neither replay may revive the order.
  IF order_row.refunded_at IS NOT NULL THEN RETURN NULL; END IF;
  IF p_refunded THEN
    UPDATE sticker_pack_orders SET paid_at=coalesce(paid_at,now()), refunded_at=now(),
      stripe_session_id=p_checkout WHERE id=p_order;
    -- Match worker and repair lock ordering. Invalidate leases before a stale
    -- completion can publish the pack or claim another image slot.
    PERFORM FROM generations WHERE id=order_row.generation_id FOR UPDATE;
    UPDATE sticker_packs SET ready=false, is_public=false
      WHERE id=(SELECT id FROM generation_jobs WHERE sticker_pack_order_id=p_order);
    UPDATE generation_jobs SET status='failed',requires_support=true,lease_token=NULL,lease_until=NULL
      WHERE sticker_pack_order_id=p_order OR
        (repair_pack_id=(SELECT id FROM generation_jobs WHERE sticker_pack_order_id=p_order)
          AND status IN ('queued','running'));
    UPDATE generations SET status='completed', completed_at=now()
      WHERE id=order_row.generation_id AND status='processing'
        AND NOT EXISTS(SELECT FROM generation_jobs WHERE generation_id=order_row.generation_id
          AND repair_pack_id IS NULL AND status IN ('queued','running'));
    RETURN NULL;
  END IF;
  IF order_row.paid_at IS NOT NULL THEN RETURN order_row.generation_id; END IF;

  UPDATE sticker_pack_orders SET stripe_session_id=p_checkout, paid_at=now() WHERE id=p_order;
  UPDATE generations SET status='processing',completed_at=NULL,
    pack_generation_started_at=now() WHERE id=order_row.generation_id;
  INSERT INTO generation_jobs(generation_id,preview_id,sticker_pack_order_id,product,image_provider)
  VALUES(order_row.generation_id,order_row.preview_id,order_row.id,order_row.product,order_row.image_provider);
  RETURN order_row.generation_id;
END $$;

CREATE OR REPLACE FUNCTION public.retry_sticker_pack_order(p_generation uuid, p_preview uuid, p_user uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE order_row sticker_pack_orders; job generation_jobs;
BEGIN
  SELECT * INTO order_row FROM sticker_pack_orders
  WHERE generation_id=p_generation AND preview_id=p_preview AND user_id=p_user FOR UPDATE;
  IF NOT FOUND OR order_row.paid_at IS NULL OR order_row.refunded_at IS NOT NULL THEN RAISE EXCEPTION 'PAYMENT_REQUIRED'; END IF;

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

CREATE OR REPLACE FUNCTION public.finish_sticker_job(
  p_job uuid, p_token uuid, p_success boolean, p_requires_support boolean DEFAULT false
)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE j generation_jobs; g generations;
BEGIN
  SELECT * INTO j FROM generation_jobs WHERE id=p_job;
  SELECT * INTO g FROM generations WHERE id=j.generation_id FOR UPDATE;
  IF p_success AND j.sticker_pack_order_id IS NOT NULL THEN
    p_success := coalesce((
      SELECT array_agg(sequence_number ORDER BY sequence_number)=ARRAY(SELECT generate_series(1,j.sticker_count))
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

-- The submission reservation is written before contacting the image provider.
-- An absent task ID alone does not prove a request was never sent.
CREATE OR REPLACE FUNCTION finish_sticker_repair(p_job uuid,p_token uuid,p_success boolean) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  UPDATE generation_jobs SET status=CASE WHEN p_success THEN 'done' ELSE 'failed' END,
    lease_until=NULL,
    redraw_restored=NOT p_success AND NOT EXISTS (SELECT FROM image_submissions WHERE job_id=p_job)
    WHERE id=p_job AND repair_pack_id IS NOT NULL AND status='running' AND lease_token=p_token;
  IF FOUND AND NOT p_success THEN DELETE FROM generation_reservations WHERE job_id=p_job; END IF;
END $$;

CREATE OR REPLACE FUNCTION start_sticker_repair(p_pack uuid,p_sticker uuid,p_user uuid,p_instruction text)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE p sticker_packs; g generations; j uuid; original generation_jobs;
BEGIN
  SELECT * INTO STRICT p FROM sticker_packs WHERE id=p_pack FOR UPDATE;
  SELECT * INTO STRICT g FROM generations WHERE id=p.generation_id;
  IF p_user IS NULL OR p_user IS DISTINCT FROM g.user_id OR NOT p.ready OR p.style_preview_id IS NULL
    OR NOT EXISTS(SELECT FROM stickers WHERE id=p_sticker AND pack_id=p_pack) THEN RAISE EXCEPTION 'UNAVAILABLE'; END IF;
  SELECT * INTO original FROM generation_jobs WHERE id=p.id;
  IF (SELECT count(*) FROM generation_jobs WHERE repair_pack_id=p.id AND NOT redraw_restored) >= coalesce(original.redraws,1)
    OR EXISTS(SELECT FROM generation_jobs WHERE repair_pack_id=p.id AND status IN ('queued','running'))
    THEN RAISE EXCEPTION 'REPAIR_USED'; END IF;
  INSERT INTO generation_jobs(generation_id,preview_id,repair_pack_id,repair_sticker_id,repair_instruction,product,image_provider)
    VALUES(g.id,p.style_preview_id,p.id,p_sticker,left(p_instruction,200),coalesce(original.product,'legacy'),original.image_provider)
    RETURNING id INTO j;
  RETURN j;
END $$;

REVOKE ALL ON FUNCTION public.fulfill_sticker_pack_order(uuid,text,text,text,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_sticker_pack_order(uuid,text,text,text,integer,boolean) TO service_role;
