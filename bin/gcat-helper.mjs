#!/usr/bin/env node
import { main } from '../dist/cli.js'
main().catch(() => {
  console.error('Unexpected helper error')
  process.exitCode = 1
})
