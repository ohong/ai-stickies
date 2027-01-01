#!/usr/bin/env bun
/**
 * Verify Supabase Setup
 *
 * Checks that all required infrastructure is in place:
 * - Database tables exist
 * - Storage buckets exist and are configured correctly
 * - Environment variables are set
 */

import { createClient } from '@supabase/supabase-js'
import { lookup } from 'node:dns/promises'
import { getImageProvider } from '../src/lib/ai/provider'
import { aiConfig, storageConfig } from '../src/lib/config'
import { configuredLiffId } from '../src/lib/line-liff'

const REQUIRED_ENV_VARS = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SECRET_KEY',
  'NEXT_PUBLIC_APP_URL',
  'CRON_SECRET',
]

// An old schema can have every original table but lack pack and budget enforcement.
const REQUIRED_COLUMNS = {
  profiles: 'id',
  sessions: 'id',
  session_usage: 'id,generation_count,max_generations,quota_resets_at',
  uploads: 'id',
  pending_uploads: 'storage_path,expires_at,cleaning',
  generations: 'id,captions,source_preview_id',
  style_previews: 'id',
  sticker_packs: 'id,sticker_count,ready',
  stickers: 'id,artwork_path',
  generation_jobs: 'id,product,sticker_count,redraws,redraw_restored,budget_resume_at,image_provider',
  sticker_pack_orders: 'id,product,amount,currency,checkout_locale,previous_session_id,refunded_at,image_provider',
  image_spend: 'job_id,reserved_usd,reported_usd',
  image_holds: 'owner_id,remaining',
}

const REQUIRED_BUCKETS = [
  { name: storageConfig.uploadBucket, public: false },
  { name: storageConfig.stickerBucket, public: false },
]

async function main() {
  console.log('Verifying AI Stickies Setup...\n')
  const payments = process.argv.includes('--payments')
  if (payments) REQUIRED_ENV_VARS.push('STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_SUPPORT_EMAIL')
  let failureCount = 0

  const fail = (message: string) => {
    failureCount += 1
    console.error(message)
  }

  // Check environment variables
  console.log('1. Checking environment variables...')
  const provider = getImageProvider()
  const providerVars = provider === 'nano-banana-3'
    ? ['FAL_API_KEY']
    : ['RUNWAY_IMAGE_ROUTER_ID', 'RUNWAY_IMAGE_ROUTER_SLUG']
  const missingVars = [...REQUIRED_ENV_VARS, ...providerVars].filter(v => !process.env[v]?.trim())
  if (provider === 'runway' && !aiConfig.runwayApiKey.trim())
    missingVars.push('RUNWAY_API_KEY or RUNWAYML_API_SECRET')

  if (missingVars.length > 0) {
    fail('Missing environment variables:')
    missingVars.forEach(v => console.error(`   - ${v}`))
    console.log('')
  } else {
    console.log('All environment variables set\n')
  }

  if (payments && !['link', 'code'].includes(process.env.NEXT_PUBLIC_EMAIL_SIGN_IN ?? '')) {
    fail('Enable email sign-in with NEXT_PUBLIC_EMAIL_SIGN_IN=link or code before accepting payments.')
  }
  if (process.argv.includes('--line') || process.env.NEXT_PUBLIC_LINE_LIFF_ID?.trim()) {
    const id = configuredLiffId()
    const origin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ?? ''
    const app = URL.canParse(origin) ? new URL(origin) : null
    const local = process.env.VERCEL_ENV !== 'production' && app &&
      ['localhost', '127.0.0.1'].includes(app.hostname) && app.protocol === 'http:'
    if (!id || (id === '1234567890-Fixture' && !local)) {
      fail('Set NEXT_PUBLIC_LINE_LIFF_ID to the LIFF app ID issued by LINE.')
    }
    if (!app || app.origin !== origin || (app.protocol !== 'https:' && !local)) {
      fail('Set NEXT_PUBLIC_APP_URL to the HTTPS origin of the LIFF endpoint.')
    } else {
      console.log('Expected LIFF endpoint', origin + '/line')
      console.log('Check Share target picker and delivery on a phone. This script cannot verify LINE settings.')
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SECRET_KEY
  let parsedSupabaseUrl: URL | null = null

  if (supabaseUrl) {
    try {
      parsedSupabaseUrl = new URL(supabaseUrl)
      console.log(`Supabase host: ${parsedSupabaseUrl.hostname}`)
      await lookup(parsedSupabaseUrl.hostname)
      console.log('Supabase host resolves\n')
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      fail(`Supabase URL is not reachable: ${detail}`)
      console.error('   Confirm NEXT_PUBLIC_SUPABASE_URL matches the Dashboard API URL and the Supabase project is active.')
      console.log('')
    }
  }

  if (!supabaseUrl || !supabaseKey || !parsedSupabaseUrl || failureCount > 0) {
    console.error('Cannot complete setup verification until required configuration is present')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, supabaseKey)

  // Check database tables
  console.log('2. Checking database tables...')

  for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
    try {
      const { error } = await supabase.from(table).select(columns).limit(0)

      if (error) {
        fail(`Table '${table}' error: ${error.message}`)
      } else {
        console.log(`Verified columns in '${table}'`)
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      fail(`Failed to check table '${table}': ${detail}`)
    }
  }
  const { data: budget, error: budgetError } = await supabase.from('image_budget')
    .select('free_usd,paid_usd,concurrent_requests').eq('singleton', true).single()
  if (budgetError) fail('Image budget unavailable: ' + budgetError.message)
  else if (payments && Number(budget.paid_usd) === 0) fail('Paid image generation is disabled by the daily budget.')
  console.log('')

  // Check storage buckets
  console.log('3. Checking storage buckets...')

  try {
    const { data: buckets, error } = await supabase.storage.listBuckets()

    if (error) {
      fail(`Failed to list buckets: ${error.message}`)
    } else {
      for (const required of REQUIRED_BUCKETS) {
        const bucket = buckets?.find(b => b.name === required.name)

        if (!bucket) {
          fail(`Bucket '${required.name}' missing`)
        } else {
          const publicMatch = bucket.public === required.public
          if (!publicMatch) {
            fail(`Bucket '${required.name}' exists but public=${bucket.public} (expected ${required.public})`)
          } else {
            console.log(`Bucket '${required.name}' configured correctly`)
          }
        }
      }
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    fail(`Failed to check storage buckets: ${detail}`)
  }
  console.log('')

  // Summary
  if (failureCount > 0) {
    console.error(`Setup verification failed with ${failureCount} issue(s).`)
    console.error('Fix the errors above, then rerun:')
    console.error('  bun scripts/verify-setup.ts', payments ? '--payments' : '', process.argv.includes('--line') ? '--line' : '')
    process.exit(1)
  }

  console.log('Summary: setup verification passed.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
