#!/usr/bin/env node

'use strict'

import { spawn } from 'node:child_process'
import process from 'node:process'

spawn('ssh',
  [
    // accept-new: trust a host the first time, verify it afterwards. The
    // previous 'no' disabled host key checking for every clone (#47).
    '-o', 'StrictHostKeyChecking=accept-new',
  ]
    .concat(process.argv.slice(2)),
  { stdio: 'inherit' })
