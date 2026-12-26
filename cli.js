#!/usr/bin/env node
'use strict'
const fs = require('node:fs')
const { parseArgs } = require('node:util')
const P = require('./docs/core')
try {
  const { values: v, positionals: args } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean' },
      threshold: { type: 'string', default: '-38' },
      min: { type: 'string', default: '500' },
      pad: { type: 'string', default: '95' },
      format: { type: 'string', default: 'csv' },
    },
  })
  const help =
    'node cli.js input.wav [--threshold=-38] [--min 500] [--pad 95] [--format csv|labels|svg|ffmpeg|json|wav]'
  if (v.help) console.log(help)
  else {
    if (args.length !== 1) throw Error(help)
    const { channels, rate } = P.pcm(fs.readFileSync(args[0]))
    const a = P.analyze(channels, rate)
    const ranges = P.detect(a, {
      threshold: Number(v.threshold),
      min: Number(v.min),
      pad: Number(v.pad),
    })
    const plan = P.plan(a.length, rate, ranges)
    const out = {
      csv: () => P.csv(plan),
      labels: () => P.labels(plan),
      svg: () => P.wave(a, plan),
      json: () => JSON.stringify(plan, null, 2) + '\n',
      ffmpeg: () => P.graph(plan),
      wav: () => P.wav(P.edit(channels, plan), rate),
    }
    if (!Object.hasOwn(out, v.format)) throw Error(help)
    if (v.format === 'wav' && process.stdout.isTTY)
      throw Error('Redirect binary WAV to a new file.')
    process.stdout.write(out[v.format]())
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 2
}
