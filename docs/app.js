'use strict'
const $ = (selector, root = document) => root.querySelector(selector)
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const metric = (title, value) => `<div><small>${esc(say(title))}</small><b>${esc(value)}</b></div>`
function notice(message = '', bad = false) {
  const banner = $('#notice')
  banner.textContent = say(message)
  banner.classList.toggle('bad', bad)
}
function save(name, data, mime = 'application/json') {
  const href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}
function pick(id, accept, handler, multiple = false) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.multiple = multiple
  input.hidden = true
  document.body.append(input)
  $(id).onclick = () => input.click()
  input.onchange = async () => {
    const files = Array.from(input.files)
    input.value = ''
    if (!files.length) return
    try {
      await handler(multiple ? files : files[0])
    } catch (error) {
      notice(error.message, true)
    }
  }
}
function drop(zone, handler, multiple = false) {
  const target = $(zone)
  target.addEventListener('dragover', (e) => {
    e.preventDefault()
    target.classList.add('drag')
  })
  target.addEventListener('dragleave', () => target.classList.remove('drag'))
  target.addEventListener('drop', async (e) => {
    e.preventDefault()
    target.classList.remove('drag')
    const files = Array.from(e.dataTransfer.files)
    if (!files.length) return
    try {
      await handler(multiple ? files : files[0])
    } catch (error) {
      notice(error.message, true)
    }
  })
}

let audio,
  analysis,
  cuts,
  plan,
  restored,
  ctx,
  player,
  revision = 0,
  limit = 60
const seconds = (frames) => (frames / audio.rate).toFixed(3) + ' s'
function use(data, name) {
  const next = Pausecut.analyze(data.channels, data.rate)
  stop()
  audio = data
  analysis = next
  $('#file').textContent = name
  $('#time').textContent = data.channels.length + ' ch · ' + data.rate + ' Hz'
  notice()
  detect()
}
function detect() {
  stop()
  restored = new Set()
  limit = 60
  const threshold = Number($('#threshold').value),
    min = Number($('#min').value),
    pad = Number($('#pad').value)
  $('#db').textContent = threshold + ' dBFS'
  $('#ms').textContent = min + ' ms'
  $('#padding').textContent = pad + ' ms'
  cuts = Pausecut.detect(analysis, { threshold, min, pad })
  update()
}
function update() {
  stop()
  plan = Pausecut.plan(
    analysis.length,
    audio.rate,
    cuts.filter((_, i) => !restored.has(i)),
  )
  drawPlan()
}
function drawPlan() {
  $('#metrics').innerHTML = [
    ['Original', seconds(plan.length)],
    ['Edited', seconds(plan.frames)],
    ['Removed', seconds(plan.saved)],
    ['Shorter', +((plan.saved / plan.length) * 100).toFixed(1) + '%'],
  ]
    .map((x) => metric(...x))
    .join('')
  $('#wave').innerHTML = Pausecut.wave(analysis, plan)
  $('#cueList').innerHTML =
    cuts
      .slice(0, limit)
      .map(
        ([a, b], i) =>
          `<div class="bar"><label><input type="checkbox" data-i="${i}" ${restored.has(i) ? '' : 'checked'}>${seconds(a)} – ${seconds(b)}</label><button data-play="${i}">${say('Listen')}</button></div>`,
      )
      .join('') ||
    `<small>${say('No pauses detected. Adjust the threshold or minimum length.')}</small>`
  $('#more').hidden = cuts.length <= limit
  $('#all').disabled = !cuts.length
  $('#all').textContent = plan.cuts.length ? say('Restore all') : say('Cut all')
  for (const id of ['#wav', '#ffmpeg', '#preview']) $(id).disabled = !plan.frames
  if (!plan.frames)
    notice('All audio would be removed. Restore a pause or lower the threshold.', true)
  else notice()
}
function stop() {
  if (player) {
    player.onended = null
    player.stop()
    player.disconnect()
    player = null
  }
  $('#halt').disabled = true
  for (const id of ['#raw', '#preview']) $(id).setAttribute('aria-pressed', 'false')
}
async function play(source, start = 0, end = analysis.length, button) {
  try {
    stop()
    ctx ??= new AudioContext()
    await ctx.resume()
    stop()
    const channels =
      source === 'edited'
        ? Pausecut.edit(audio.channels, plan)
        : audio.channels.map((c) => c.subarray(start, end))
    const buffer = ctx.createBuffer(channels.length, channels[0].length, audio.rate)
    channels.forEach((ch, i) => buffer.copyToChannel(ch, i))
    player = ctx.createBufferSource()
    player.buffer = buffer
    player.connect(ctx.destination)
    player.onended = () => {
      player = null
      stop()
    }
    $('#halt').disabled = false
    if (button) $(button).setAttribute('aria-pressed', 'true')
    player.start()
  } catch (e) {
    notice(e.message, true)
  }
}
async function load(file) {
  const ticket = ++revision
  if (file.size > 120 * 1024 * 1024)
    throw Error('Please choose a file under 120 MiB, or use the WAV CLI.')
  stop()
  notice('Decoding audio in this tab…')
  ctx ??= new AudioContext()
  const buf = await ctx.decodeAudioData(await file.arrayBuffer())
  if (ticket !== revision) return
  if (buf.numberOfChannels > 2 || buf.length * buf.numberOfChannels > 65000000)
    throw Error('Use mono/stereo audio under 65 million decoded samples total, or use the CLI.')
  use(
    {
      rate: buf.sampleRate,
      channels: Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)),
    },
    file.name,
  )
}
$('#cueList').onchange = (e) => {
  const i = Number(e.target.dataset.i)
  if (e.target.checked) restored.delete(i)
  else restored.add(i)
  update()
  const toggle = $('#cueList input[data-i="' + i + '"]')
  if (toggle) toggle.focus({ preventScroll: true })
}
$('#cueList').onclick = (e) => {
  if (e.target.dataset.play === undefined) return
  const [a, b] = cuts[Number(e.target.dataset.play)],
    margin = Math.round(audio.rate * 0.45)
  play('source', Math.max(0, a - margin), Math.min(analysis.length, b + margin))
}
$('#all').onclick = () => {
  restored = plan.cuts.length ? new Set(cuts.map((_, i) => i)) : new Set()
  update()
}
$('#more').onclick = () => {
  limit += 100
  update()
}
$('#raw').onclick = () => play('original', 0, analysis.length, '#raw')
$('#preview').onclick = () => play('edited', 0, analysis.length, '#preview')
$('#halt').onclick = stop
$('#controls').oninput = detect
for (const [id, file, type, build] of [
  [
    '#wav',
    'edited.wav',
    'audio/wav',
    () => Pausecut.wav(Pausecut.edit(audio.channels, plan), audio.rate),
  ],
  ['#labels', 'pauses.txt', 'text/plain', () => Pausecut.labels(plan)],
  ['#ffmpeg', 'cuts.ffgraph', 'text/plain', () => Pausecut.graph(plan)],
  ['#csv', 'keep.csv', 'text/csv', () => Pausecut.csv(plan)],
])
  $(id).onclick = () => {
    try {
      save(file, build(), type)
    } catch (e) {
      notice(e.message, true)
    }
  }
pick('#open', 'audio/*', load)
drop('main', load)
$('#demo').onclick = () => {
  revision++
  use(Pausecut.sample(), say('Synthetic noise bursts · 12 s'))
}
$('#demo').click()

LocaleUI.onChange(drawPlan)
