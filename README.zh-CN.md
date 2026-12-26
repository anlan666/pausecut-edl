# Pausecut · 播客停顿剪辑

[在线体验](https://anlan666.github.io/pausecut-edl/?lang=zh) · [English](README.md) · [剪辑表示例](examples/keep.csv)

页面右上角可切换中英文。文中的英文按钮名对应英文界面。

拖入访谈或口播音频，查看珊瑚色标记的静音区间。用 **Listen** 连同前后各 450 毫秒试听，取消勾选即可保留某次停顿。对比原音与剪辑结果后，导出 WAV、CSV、Audacity 标签或 FFmpeg 音频滤镜图。示例是合成噪声，试听前请调低音量。

![静音区间示意](media/wave.svg)

默认按每 10 毫秒的均方根音量判断，采用较响声道，低于 −38 dBFS 至少 500 毫秒才考虑移除。靠近有声片段的每侧保留 95 毫秒。更改滑块会重置手工选择。音量小的词和有意停顿需要人工复核。

解压[源码](https://github.com/anlan666/pausecut-edl/archive/refs/heads/main.zip)后可离线打开 `docs/index.html`。网页会在内存解码，文件上限 120 MiB，所有声道合计不超过 6500 万个采样点。浏览器可能重采样。建议先用短片测试。

命令行使用 Node.js 20+，读取 16 位 PCM 单声道或双声道 WAV。以下命令在仓库根目录运行，确保输出文件名尚未使用。

```sh
node examples/make-demo.js
node cli.js pauses.wav --format wav > edit.wav
node cli.js pauses.wav --format ffmpeg > cuts.ffgraph
node --test
```

示例从 12 秒缩短到 8.065 秒。WAV 带最多 4 毫秒的切口淡入淡出，FFmpeg 与 CSV 使用直接剪切。滤镜图只处理第一条音轨，要求时间从零开始，最多支持 1000 段保留片段。完整命令见[英文版](README.md)。

<!-- portable -->

## 打包为单个网页

在仓库根目录用 Node.js 20 或更新版本运行下面的命令。生成的 `pausecut-edl.html` 自带脚本、样式、图标和 MIT 许可证。可以复制到另一台机器离线使用，外部文档链接仍需要联网。

```sh
node scripts/standalone.js > pausecut-edl.html
node --test
```

<!-- related -->

## 相关工具

[用 Subpin 剪辑后分段校正字幕时间](https://github.com/anlan666/subpin) · [浏览全部十款工具](https://anlan666.github.io/anlan3422/?lang=zh)
