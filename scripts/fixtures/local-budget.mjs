import { SQL } from 'bun'

// Only the disposable CI database. Roll back even when every assertion passes.
export async function verifyImageBudget(paths) {
  const url = new URL(process.env.LOCAL_FIXTURE_DB_URL)
  if (url.hostname !== '127.0.0.1' || url.port !== '55342' || url.search)
    throw new Error('Expected the local release fixture database')
  const sql = new SQL(url.href)
  const rollback = new Error('Budget checks complete')
  try {
    await sql.begin(async tx => {
      await tx`UPDATE image_budget SET free_usd = 0.25, paid_usd = 0, concurrent_requests = 1`
      await tx`UPDATE image_spend SET submitted_at = now() - interval '2 days'`
      await tx`UPDATE image_holds SET day = current_date - 2`
      await tx`SELECT set_config('fixture.photo', ${paths[0]}, true), set_config('fixture.other_photo', ${paths[1]}, true)`
      await tx`SET LOCAL ROLE service_role`
      await tx`
        DO $$
        DECLARE
          s uuid; other_session uuid; other_photo uuid; photo uuid; g uuid := gen_random_uuid(); denied uuid := gen_random_uuid();
          j generation_jobs; new_lease generation_jobs; paid generation_jobs; decision text;
        BEGIN
          IF has_function_privilege('authenticated','reserve_image_attempt(uuid,uuid,text,integer,text)','EXECUTE')
            OR has_function_privilege('anon','reuse_sticker_preview(uuid,uuid,uuid,text,text,text[])','EXECUTE')
            THEN RAISE EXCEPTION 'Unprivileged budget access'; END IF;
          INSERT INTO sessions(max_generations) VALUES(10) RETURNING id INTO s;
          INSERT INTO uploads(session_id,storage_path,mime_type,size_bytes)
            VALUES(s,current_setting('fixture.photo'),'image/png',1) RETURNING id INTO photo;
          PERFORM start_sticker_jobs(g,s,NULL,'{}',photo,p_provider=>'nano-banana-3');
          PERFORM start_sticker_jobs(g,s,NULL,'{}',photo,p_provider=>'nano-banana-3');
          IF (SELECT count(*) FROM generation_jobs WHERE generation_id=g) <> 1
            THEN RAISE EXCEPTION 'Duplicate preview reservation'; END IF;
          BEGIN
            PERFORM start_sticker_jobs(denied,s,NULL,'{}',photo,p_provider=>'nano-banana-3');
            RAISE EXCEPTION 'Accepted two free portraits in a legacy session';
          EXCEPTION WHEN raise_exception THEN
            IF SQLERRM <> 'RATE_LIMIT_EXCEEDED' THEN RAISE; END IF;
          END;
          INSERT INTO sessions DEFAULT VALUES RETURNING id INTO other_session;
          INSERT INTO uploads(session_id,storage_path,mime_type,size_bytes)
            VALUES(other_session,current_setting('fixture.other_photo'),'image/png',1) RETURNING id INTO other_photo;
          BEGIN
            PERFORM start_sticker_jobs(denied,other_session,NULL,'{}',other_photo,p_provider=>'nano-banana-3');
            RAISE EXCEPTION 'Accepted an over-budget preview';
          EXCEPTION WHEN raise_exception THEN
            IF SQLERRM <> 'DAILY_BUDGET' THEN RAISE; END IF;
          END;
          IF EXISTS(SELECT FROM generations WHERE id=denied) OR
            (SELECT generation_count FROM session_usage WHERE id=other_session) <> 0 OR
            (SELECT max_generations FROM session_usage WHERE id=s) <> 1 OR
            (SELECT generation_count FROM session_usage WHERE id=s) <> 1
            THEN RAISE EXCEPTION 'Denied preview consumed quota'; END IF;
          SELECT * INTO STRICT j FROM claim_sticker_jobs(g);
          UPDATE generation_jobs SET lease_until=now()-interval '1 second' WHERE id=j.id;
          SELECT * INTO STRICT new_lease FROM claim_sticker_jobs(g);
          BEGIN
            PERFORM reserve_image_attempt(j.id,j.lease_token,'high',1,'nano-banana-3');
            RAISE EXCEPTION 'Stale worker was admitted';
          EXCEPTION WHEN no_data_found THEN NULL;
          END;
          IF reserve_image_attempt(j.id,new_lease.lease_token,'high',1,'nano-banana-3') <> 'reserved'
            THEN RAISE EXCEPTION 'Missing preview reservation'; END IF;
          IF reserve_image_attempt(j.id,new_lease.lease_token,'high',1,'nano-banana-3') <> 'busy'
            THEN RAISE EXCEPTION 'Preview submission replay'; END IF;
          INSERT INTO style_previews(generation_id,style_name,fidelity_level,preview_storage_path)
            VALUES(g,'Fixture','high','fixture');
          INSERT INTO generation_jobs(generation_id,preview_id,image_provider,product)
            SELECT g,id,'runway','deluxe' FROM style_previews WHERE generation_id=g;
          SELECT * INTO STRICT paid FROM claim_sticker_jobs(g);
          IF reserve_image_attempt(paid.id,paid.lease_token,'24',1,'runway') <> 'busy'
            THEN RAISE EXCEPTION 'Concurrency guard failed'; END IF;
          UPDATE image_spend SET settled_at=now(),reported_usd=0.08 WHERE job_id=j.id;
          decision := reserve_image_attempt(paid.id,paid.lease_token,'24',1,'runway');
          IF decision NOT LIKE 'exhausted:%' OR EXISTS(SELECT FROM image_submissions WHERE job_id=paid.id)
            THEN RAISE EXCEPTION 'Exhausted paid job crossed the submission boundary'; END IF;
          UPDATE generation_jobs SET lease_until=to_timestamp(split_part(decision,':',2)::bigint),
            budget_resume_at=to_timestamp(split_part(decision,':',2)::bigint) WHERE id=paid.id;
          IF EXISTS(SELECT FROM claim_sticker_jobs(g)) THEN RAISE EXCEPTION 'Early budget pickup'; END IF;
          UPDATE generation_jobs SET lease_until=now()-interval '1 second',
            budget_resume_at=now()-interval '1 second' WHERE id=paid.id;
          SELECT * INTO STRICT new_lease FROM claim_sticker_jobs(g);
          IF new_lease.id <> paid.id OR new_lease.lease_token = paid.lease_token
            THEN RAISE EXCEPTION 'Budget reset did not renew lease'; END IF;
          INSERT INTO sticker_packs(id,generation_id,style_name) VALUES(paid.id,g,'Deluxe');
          IF (SELECT sticker_count FROM sticker_packs WHERE id=paid.id) <> 24
            THEN RAISE EXCEPTION 'Incorrect Deluxe entitlement'; END IF;
          DELETE FROM sessions WHERE id=s;
          IF (SELECT count(*) FROM image_spend WHERE job_id=j.id) <> 1
            THEN RAISE EXCEPTION 'Session cleanup erased spend'; END IF;
        END $$`
      throw rollback
    })
  } catch (error) {
    if (error !== rollback) throw error
  } finally {
    await sql.close()
  }
}
