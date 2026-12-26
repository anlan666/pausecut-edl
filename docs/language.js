function say(english, translated) {
  return LocaleUI.text(english, translated)
}

const LocaleUI = (() => {
  // Capture the original interface before app.js reads files or builds tables.
  // Never search through transcripts, file names, imported rows or editor text.
  const labels = {
    'Local processing · No uploads': '本机处理 · 文件不上传',
    Documentation: '使用说明',
    'Report an issue': '反馈问题',
    Demo: '演示',
    'How much silence can you cut?': '这段录音能剪掉多少停顿？',
    'Find quiet passages, bring back intentional pauses and listen before exporting. Work with local mono or stereo audio.':
      '找出安静片段，保留有意的停顿，试听后再导出。支持本地单声道或立体声音频。',
    'Open audio': '打开音频',
    '▶ Original': '▶ 试听原声',
    '▶ Hear edit': '▶ 试听剪辑',
    Stop: '停止',
    'Coral regions will be removed. Waveform shows the source.':
      '珊瑚色区域将被剪掉。波形显示的是原始录音。',
    Detection: '检测设置',
    'Quiet below': '静音阈值',
    'Minimum pause': '最短停顿',
    'Keep each edge': '两端各保留',
    'Changing detection resets manual choices. Listen to soft words and breaths before applying cuts.':
      '修改检测参数会重置手动选择。剪辑前请试听轻声和呼吸。',
    'Proposed cuts': '建议剪掉的片段',
    'Restore all': '全部保留',
    'More pauses': '更多停顿',
    Export: '导出',
    'Edited WAV': '剪辑后 WAV',
    'CSV edit list': 'CSV 剪辑表',
    'Audacity labels': 'Audacity 标签',
    'FFmpeg graph': 'FFmpeg 滤镜',
    'WAV includes 4 ms edge fades. CSV and FFmpeg use straight cuts. Source stays unchanged.':
      'WAV 在剪辑边界做 4 毫秒淡入淡出。CSV 和 FFmpeg 直接切断。原始文件保持不变。',
    'Working with longer recordings': '长录音的处理方式',
    'This tab decodes the entire file into memory. For longer recordings, use the Node CLI on 16-bit PCM WAV. The FFmpeg graph targets the first audio stream only and emits':
      '网页会把完整音频解码到内存。较长录音可用命令行处理 16 位 PCM WAV。FFmpeg 滤镜只使用第一条音轨，输出为',
    '. Instructions are in the README.': '。操作方法见 README。',
    'Pausecut · MIT · No telemetry': 'Pausecut · MIT · 无遥测',
    Original: '原始时长',
    Edited: '剪辑后',
    Removed: '已移除',
    Shorter: '缩短比例',
    Listen: '试听',
    'No pauses detected. Adjust the threshold or minimum length.':
      '没有发现停顿，可调整阈值或最短时长。',
    'Cut all': '全部剪掉',
    'All audio would be removed. Restore a pause or lower the threshold.':
      '当前设置会移除全部音频，请还原一段停顿或降低阈值。',
    'Please choose a file under 120 MiB, or use the WAV CLI.':
      '请选择不超过 120 MiB 的文件，或使用 WAV 命令行工具。',
    'Decoding audio in this tab…': '正在本机解码音频…',
    'Use mono/stereo audio under 65 million decoded samples total, or use the CLI.':
      '请选择单声道或双声道音频，解码后采样点总数不超过 6500 万个，或使用命令行工具。',
    'Synthetic noise bursts · 12 s': '合成噪声 · 12 秒',
  }
  const toggle = document.getElementById('language')
  const url = new URL(location.href)
  const preference = url.searchParams.get('lang')
  let chinese =
    preference === 'zh' || (!preference && navigator.language?.toLowerCase().startsWith('zh'))
  const text = (en, zh) => (chinese ? (zh ?? (Object.hasOwn(labels, en) ? labels[en] : en)) : en)
  const slots = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (node.parentElement.closest('script,textarea,style,code,pre,noscript,svg')) continue
    const original = node.data
    const key = original.trim().replace(/\s+/g, ' ')
    if (!Object.hasOwn(labels, key)) continue
    // Preserve whitespace around inline code, labels and buttons.
    const zh =
      original.slice(0, original.indexOf(original.trim())) +
      labels[key] +
      original.slice(original.trimEnd().length)
    const target = node
    slots.push(() => {
      if (target.isConnected) target.data = chinese ? zh : original
    })
  }
  for (const el of document.querySelectorAll('[placeholder],[aria-label]')) {
    for (const attr of ['placeholder', 'aria-label']) {
      const original = el.getAttribute(attr)
      if (original && Object.hasOwn(labels, original))
        slots.push(() => el.setAttribute(attr, text(original)))
    }
  }
  function apply() {
    document.documentElement.lang = chinese ? 'zh-CN' : 'en'
    toggle.textContent = chinese ? 'English' : '中文'
    toggle.lang = chinese ? 'en' : 'zh-CN'
    for (const change of slots) change()
  }
  let refresh = () => {}
  toggle.onclick = () => {
    chinese = !chinese
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      url.searchParams.set('lang', chinese ? 'zh' : 'en')
      try {
        history.replaceState(null, '', url)
      } catch {}
    }
    apply()
    refresh()
  }
  apply()
  return {
    text,
    onChange(handler) {
      refresh = handler
    },
  }
})()
