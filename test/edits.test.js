const test = require('node:test')
const assert = require('node:assert/strict')
const P = require('..')
function audio(...parts) {
  const ch = new Float32Array(parts.reduce((n, k) => n + Math.abs(k), 0))
  let i = 0
  for (const k of parts) {
    if (k > 0) ch.fill(0.3, i, i + k)
    i += Math.abs(k)
  }
  return ch
}
const detect = (ch) => P.detect(P.analyze([ch], 1000), { threshold: -40, min: 100, pad: 20 })
test('minimum pause and edge padding', () =>
  assert.deepEqual(detect(audio(200, -100, 150, -90, 70)), [[220, 280]]))
test('do not keep padding on outer boundaries', () =>
  assert.deepEqual(detect(audio(-200, 100, -200)), [
    [0, 180],
    [320, 500],
  ]))
test('all quiet has no false speech and cannot export WAV', () => {
  const ch = audio(-200)
  const p = P.plan(ch.length, 1000, detect(ch))
  assert.equal(p.frames, 0)
  assert.throws(() => P.edit([ch], p), /Every frame/)
  assert.throws(() => P.graph(p), /No audio/)
})
test('opposite phase stereo does not cancel', () => {
  const ch = audio(500),
    rev = ch.map((v) => -v)
  const a = P.analyze([ch, rev], 1000)
  assert.deepEqual(P.detect(a), [])
})
test('second channel protects quiet left', () => {
  assert.deepEqual(P.detect(P.analyze([audio(-900), audio(900)], 1000)), [])
})
test('no edits preserve exact samples', () => {
  const a = audio(600)
  assert.deepEqual(P.edit([a], P.plan(600, 1000, []))[0], a)
})
test('fades only touch inner cut boundaries', () => {
  const [out] = P.edit([audio(100)], P.plan(100, 1000, [[30, 60]]))
  assert.equal(out.length, 70)
  assert.ok(out[0] > 0.29 && out[69] > 0.29)
  assert.equal(out[29], 0)
  assert.equal(out[30], 0)
})
test('plan conserves frames for non-aligned sample rates', () => {
  for (const rate of [11025, 16000, 22050, 44100, 48000]) {
    const a = P.analyze([audio(1025, -rate, 1500, -rate)], rate)
    const plan = P.plan(a.length, rate, P.detect(a))
    assert.equal(plan.frames + plan.cuts.reduce((n, [a, b]) => n + b - a, 0), a.length)
  }
})
test('all exported times are nondecreasing', () => {
  const { channels, rate } = P.sample(),
    a = P.analyze(channels, rate)
  const p = P.plan(a.length, rate, P.detect(a))
  assert.equal(p.frames, 193560)
  assert.match(P.csv(p), /8.065000/)
  assert.match(P.graph(p), /concat=n=4:v=0:a=1/)
  assert.equal(P.labels(p).trim().split('\n').length, 4)
})
test('single interval ffmpeg graph connects directly', () => {
  const g = P.graph(P.plan(100, 1000, []))
  assert.match(g, /\[outa\]/)
  assert.doesNotMatch(g, /split|concat/)
})
test('rejects invalid intervals and settings', () => {
  assert.throws(
    () =>
      P.plan(40, 1000, [
        [3, 10],
        [9, 15],
      ]),
    /overlap/,
  )
  assert.throws(() => P.detect(P.analyze([audio(10)], 1000), { min: -1 }), /threshold/)
  assert.throws(() => P.analyze([new Float32Array([NaN])], 1000), /finite/)
})
test('stereo PCM round trip clips and interleaves', () => {
  const channels = [new Float32Array([-2, 0.1, 0.8]), new Float32Array([0.25, -0.5, 2])]
  const { channels: decoded, rate } = P.pcm(P.wav(channels, 44100))
  assert.equal(rate, 44100)
  assert.equal(decoded[0][0], -1)
  assert.equal(decoded[1][1], -0.5)
  assert.equal(decoded[1][2], 32767 / 32768)
  assert.ok(Math.abs(decoded[0][2] - 0.8) < 0.00005)
})
test('truncation and wrong encoding fail early', () => {
  const b = P.wav([audio(100)], 24000)
  assert.throws(() => P.pcm(b.slice(0, -2)), /Truncated/)
  b[20] = 3
  assert.throws(() => P.pcm(b), /16-bit/)
})
test('padding beyond available pause results in no cut', () => {
  const a = P.analyze([audio(100, -200, 100)], 1000)
  assert.deepEqual(P.detect(a, { min: 150, pad: 110 }), [])
})
test('CLI edit list fixture has identical times and CRLF separators', () => {
  const { channels, rate } = P.sample()
  const a = P.analyze(channels, rate)
  const actual = P.csv(P.plan(a.length, rate, P.detect(a)))
  assert.equal(actual, require('node:fs').readFileSync('examples/keep.csv', 'utf8'))
})
