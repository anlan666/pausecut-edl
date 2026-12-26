'use strict'
const Pausecut = (() => {
  function check(channels, rate) {
    const length = channels[0]?.length
    if (
      !length ||
      !Number.isInteger(rate) ||
      rate < 1000 ||
      rate > 384000 ||
      channels.length > 2 ||
      channels.some((c) => c.length !== length)
    )
      throw Error('Choose nonempty mono or stereo audio.')
    return length
  }
  // RMS per 10 ms frame, maximum channel (opposing stereo phases cannot cancel).
  function analyze(channels, rate) {
    const length = check(channels, rate),
      hop = Math.round(rate * 0.01)
    const levels = new Float32Array(Math.ceil(length / hop)),
      peaks = new Float32Array(Math.min(1116, length))
    for (const ch of channels) {
      for (let start = 0, i = 0; start < length; start += hop, i++) {
        const end = Math.min(start + hop, length)
        let sum = 0
        for (let j = start; j < end; j++) {
          const v = ch[j]
          if (!Number.isFinite(v)) throw Error('Found a non-finite sample')
          sum += v * v
          const k = Math.floor((j * peaks.length) / length)
          if (Math.abs(v) > peaks[k]) peaks[k] = Math.abs(v)
        }
        levels[i] = Math.max(levels[i], Math.sqrt(sum / (end - start)))
      }
    }
    return { length, rate, hop, levels, peaks }
  }
  function detect({ length, rate, hop, levels }, { threshold = -38, min = 500, pad = 95 } = {}) {
    if (
      !Number.isFinite(threshold) ||
      threshold > 0 ||
      threshold < -100 ||
      !Number.isFinite(min) ||
      min <= 0 ||
      !Number.isFinite(pad) ||
      pad < 0
    )
      throw Error('Invalid threshold or duration')
    const gate = 10 ** (threshold / 20),
      minFrames = Math.round((rate * min) / 1000),
      padding = Math.round((rate * pad) / 1000)
    const cuts = []
    let start = null
    for (let i = 0; i <= levels.length; i++) {
      if (i < levels.length && levels[i] < gate) {
        if (start === null) start = i * hop
        continue
      }
      if (start === null) continue
      const end = Math.min(length, i * hop)
      if (end - start >= minFrames) {
        const lo = start === 0 ? 0 : start + padding,
          hi = end === length ? length : end - padding
        if (lo < hi) cuts.push([lo, hi])
      }
      start = null
    }
    return cuts
  }
  function plan(length, rate, cuts) {
    const keep = []
    let pos = 0,
      frames = 0
    const append = (a, b) => {
      if (a < b) {
        keep.push({ start: a, end: b, output: frames })
        frames += b - a
      }
    }
    for (const [a, b] of cuts) {
      if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < pos || b <= a || b > length)
        throw Error('Invalid or overlapping cuts')
      append(pos, a)
      pos = b
    }
    append(pos, length)
    return { length, rate, cuts, keep, frames, saved: length - frames }
  }
  function edit(channels, p, fadeMs = 4) {
    if (!p.frames)
      throw Error('Every frame is marked quiet. Restore a pause or lower the threshold.')
    if (check(channels, p.rate) !== p.length) throw Error('Audio and edit list lengths differ')
    return channels.map((ch) => {
      const result = new Float32Array(p.frames)
      for (const { start, end, output } of p.keep) {
        result.set(ch.subarray(start, end), output)
        const fade = Math.min(Math.floor((end - start) / 2), Math.round((p.rate * fadeMs) / 1000))
        for (let i = 0; i < fade; i++) {
          if (start > 0) result[output + i] *= i / fade
          if (end < p.length) result[output + end - start - 1 - i] *= i / fade
        }
      }
      return result
    })
  }
  function seconds(sample, rate) {
    return (sample / rate).toFixed(6)
  }
  function csv(p) {
    const lines = ['source_in_s,source_out_s,output_in_s,output_out_s']
    for (const k of p.keep)
      lines.push(
        [k.start, k.end, k.output, k.output + k.end - k.start]
          .map((v) => seconds(v, p.rate))
          .join(','),
      )
    return lines.join('\r\n') + '\r\n'
  }
  function labels(p) {
    return (
      p.cuts
        .map(([a, b], i) => [seconds(a, p.rate), seconds(b, p.rate), 'Pause ' + (i + 1)].join('\t'))
        .join('\n') + '\n'
    )
  }
  function graph(p) {
    const n = p.keep.length
    if (!n) throw Error('No audio to keep')
    if (n > 1000) throw Error('Over 1,000 kept ranges. Use WAV or CSV instead.')
    const branches = p.keep.map((_, i) => '[a' + i + ']').join('')
    const pieces = p.keep.map(
      ({ start, end }, i) =>
        `${n === 1 ? '[0:a:0]' : '[a' + i + ']'}atrim=start=${seconds(start, p.rate)}:end=${seconds(end, p.rate)},asetpts=PTS-STARTPTS${n === 1 ? '[outa]' : '[b' + i + ']'}`,
    )
    if (n > 1) {
      pieces.unshift(`[0:a:0]asplit=${n}${branches}`)
      pieces.push(p.keep.map((_, i) => '[b' + i + ']').join('') + `concat=n=${n}:v=0:a=1[outa]`)
    }
    return pieces.join(';\n') + '\n'
  }
  function wav(channels, rate) {
    const length = check(channels, rate),
      n = channels.length,
      bytes = length * 2 * n
    if (bytes > 4294967259) throw Error('WAV exceeds RIFF size limit')
    const arr = new Uint8Array(bytes + 44),
      view = new DataView(arr.buffer)
    const put = (offset, s) => arr.set(new TextEncoder().encode(s), offset)
    const u32 = (offset, x) => view.setUint32(offset, x, true),
      u16 = (offset, x) => view.setUint16(offset, x, true)
    put(0, 'RIFF')
    u32(4, bytes + 36)
    put(8, 'WAVEfmt ')
    u32(16, 16)
    u16(20, 1)
    u16(22, n)
    u32(24, rate)
    u32(28, rate * 2 * n)
    u16(32, 2 * n)
    u16(34, 16)
    put(36, 'data')
    u32(40, bytes)
    for (let frame = 0; frame < length; frame++)
      for (let c = 0; c < n; c++) {
        const x = Math.max(-1, Math.min(1, channels[c][frame]))
        view.setInt16(44 + 2 * (frame * n + c), Math.round(x * (x < 0 ? 32768 : 32767)), true)
      }
    return arr
  }
  function pcm(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const str = (i) => String.fromCharCode(...bytes.subarray(i, i + 4))
    const read = (i) => v.getUint32(i, true),
      short = (i) => v.getUint16(i, true)
    if (bytes.length < 44 || str(0) !== 'RIFF' || str(8) !== 'WAVE')
      throw Error('Expected a RIFF WAV')
    let n, rate, start, size
    const limit = read(4) + 8
    if (limit > bytes.length) throw Error('Truncated RIFF')
    for (let j = 12; j + 8 <= limit; ) {
      const id = str(j),
        len = read(j + 4)
      j += 8
      if (j + len > limit) throw Error('Truncated RIFF chunk')
      if (id === 'fmt ') {
        if (len < 16 || short(j) !== 1 || short(j + 14) !== 16)
          throw Error('CLI expects 16-bit PCM WAV')
        n = short(j + 2)
        rate = read(j + 4)
        if (![1, 2].includes(n) || short(j + 12) !== n * 2) throw Error('Expected mono or stereo')
      }
      if (id === 'data') {
        start = j
        size = len
      }
      j += len + (len % 2)
    }
    if (!n || !size || !rate || size % (2 * n)) throw Error('Invalid WAV format or frame count')
    const channels = Array.from({ length: n }, () => new Float32Array(size / (n * 2)))
    for (let c = 0; c < n; c++)
      for (let i = 0; i < channels[c].length; i++)
        channels[c][i] = v.getInt16(start + 2 * (i * n + c), true) / 32768
    return { channels, rate }
  }
  function sample() {
    const rate = 24000,
      ch = new Float32Array(rate * 12)
    let seed = 19,
      smooth = 0
    const ranges = [
      [0.2, 1.85],
      [2.65, 4.33],
      [5.47, 6.3],
      [6.54, 7.9],
      [9.65, 11.1],
    ]
    for (const [a, b] of ranges)
      for (let i = Math.round(a * rate); i < Math.round(b * rate); i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        smooth = 0.82 * smooth + 0.18 * (seed / 2147483648 - 1)
        const t = i / rate
        ch[i] =
          smooth *
          0.72 *
          (0.34 + 0.64 * Math.abs(Math.sin(14 * t))) *
          Math.min(1, (t - a) * 30, (b - t) * 30)
      }
    return { channels: [ch], rate }
  }
  function wave(analysis, plan) {
    const { length, peaks } = analysis
    const w = 1116
    let max = 0.03
    for (const y of peaks) max = Math.max(max, y)
    const paths = []
    for (let i = 0; i < peaks.length; i++) {
      const h = Math.max(0.7, (peaks[i] * 79) / max)
      paths.push(
        `M${((i * w) / peaks.length).toFixed(1)} ${(87 - h).toFixed(1)}v${(h * 2).toFixed(1)}`,
      )
    }
    const masks = plan.cuts
      .map(
        ([a, b]) =>
          `<rect x="${((w * a) / length).toFixed(2)}" y="4" width="${((w * (b - a)) / length).toFixed(2)}" height="164" fill="#ff7f74" opacity=".26"/><rect x="${((w * a) / length).toFixed(2)}" y="164" width="${((w * (b - a)) / length).toFixed(2)}" height="4" fill="#ff7f74"/>`,
      )
      .join('')
    const grid = Array.from(
      { length: 12 },
      (_, i) =>
        `<path d="M${(w / 12) * i} 0v174" stroke="#303746"/><text x="${(w * i) / 12 + 2}" y="191" font-size="13" fill="#bfc7db" font-family="monospace">${+(((length / plan.rate) * i) / 12).toFixed(2)}s</text>`,
    ).join('')
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1116 200" width="1116" height="200" role="img" aria-label="Source waveform with removed pauses highlighted" preserveAspectRatio="none"><rect width="1116" height="200" fill="#101522"/>${grid}<path d="${paths.join('')}" stroke="#ffd466" stroke-width="1.2"/>${masks}</svg>`
  }

  return { wave, analyze, detect, plan, edit, csv, labels, graph, wav, pcm, sample }
})()
if (typeof module !== 'undefined') module.exports = Pausecut
