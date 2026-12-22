import { SQL } from 'bun'

function fixtureDatabase() {
  const url = new URL(process.env.LOCAL_FIXTURE_DB_URL)
  if (url.hostname !== '127.0.0.1' || url.port !== '55342' || url.search) {
    throw new Error('Expected the local release fixture database')
  }
  return new SQL(url.href)
}

// A checkout refused for lack of capacity must leave the original choice recoverable.
export async function verifyCheckoutBudget(preview) {
  const sql = fixtureDatabase()
  const rollback = new Error('Checkout budget checks complete')
  try {
    await sql.begin(async tx => {
      await tx`UPDATE image_budget SET paid_usd = 0.40`
      await tx`UPDATE image_spend SET submitted_at = now() - interval '2 days'`
      await tx`UPDATE image_holds SET day = current_date - 2`
      await tx`SELECT set_config('fixture.preview', ${preview}, true)`
      await tx`SET LOCAL ROLE service_role`
      await tx`
        DO $$
        DECLARE
          p uuid := current_setting('fixture.preview')::uuid; g uuid; u uuid; original uuid;
          another uuid := gen_random_uuid(); other_preview uuid; replacement uuid;
        BEGIN
          SELECT g1.id, g1.user_id INTO STRICT g, u FROM style_previews sp
            JOIN generations g1 ON g1.id=sp.generation_id WHERE sp.id=p;
          BEGIN
            PERFORM reserve_sticker_pack_order(g,p,u,'deluxe','usd',999);
            RAISE EXCEPTION 'Over-budget checkout admitted';
          EXCEPTION WHEN raise_exception THEN
            IF SQLERRM <> 'DAILY_BUDGET' THEN RAISE; END IF;
          END;
          IF EXISTS(SELECT FROM sticker_pack_orders WHERE preview_id=p) THEN
            RAISE EXCEPTION 'A refused checkout locked the product choice';
          END IF;
          original := reserve_sticker_pack_order(g,p,u,'personal','usd',399);
          PERFORM bind_sticker_pack_checkout(original,'cs_test_budget');
          BEGIN
            PERFORM reserve_sticker_pack_order(g,p,u,'deluxe','usd',999,'cs_test_budget');
            RAISE EXCEPTION 'Over-budget replacement admitted';
          EXCEPTION WHEN raise_exception THEN
            IF SQLERRM <> 'DAILY_BUDGET' THEN RAISE; END IF;
          END;
          IF NOT EXISTS(SELECT FROM sticker_pack_orders o JOIN image_holds h ON h.owner_id=o.id
             WHERE o.id=original AND o.product='personal' AND o.stripe_session_id='cs_test_budget'
               AND h.remaining=0.36) THEN RAISE EXCEPTION 'Lost the checkout after failed replacement'; END IF;
          PERFORM reuse_sticker_preview(another,p,u,'en','[theme:family]',ARRAY['Morning']);
          SELECT id INTO STRICT other_preview FROM style_previews WHERE generation_id=another;
          replacement := reserve_sticker_pack_order(another,other_preview,u,'personal','usd',399);
          IF EXISTS(SELECT FROM image_holds WHERE owner_id=original) OR
            NOT EXISTS(SELECT FROM image_holds WHERE owner_id=replacement AND remaining=0.36)
            THEN RAISE EXCEPTION 'Unpaid holds stacked for the same buyer'; END IF;
        END $$`
      throw rollback
    })
  } catch (error) {
    if (error !== rollback) throw error
  } finally {
    await sql.close()
  }
}

// Simulate a pending purchase made before the catalog migration, without adding
// a production API that could create new purchases on the old terms.
export async function seedLegacyOrder(user, generation, preview) {
  const sql = fixtureDatabase()
  try {
    const [order] = await sql`
      INSERT INTO public.sticker_pack_orders(user_id, generation_id, preview_id)
      VALUES (${user}, ${generation}, ${preview})
      RETURNING id, product, sticker_count, redraws, currency, amount`
    if (order.product !== 'legacy' || order.sticker_count !== 10 || order.redraws !== 1 ||
        order.currency !== 'usd' || order.amount !== 999) throw new Error('Legacy purchase terms changed')
    return order.id
  } finally {
    await sql.close()
  }
}
