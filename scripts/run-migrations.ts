#!/usr/bin/env bun
import { spawnSync } from 'node:child_process'
const target = process.argv[2] ?? '--local'
if (!['--local', '--linked'].includes(target)) throw new Error('Choose --local or --linked')
const result = spawnSync('supabase', ['db', 'push', target, '--include-all'], { stdio: 'inherit' })
process.exit(result.status ?? 1)
