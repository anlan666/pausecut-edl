# Pausecut

**Trim pauses in an interview without committing to a hard cut.** Mark quiet ranges, audition each with context, restore the breath you want to keep, then export audio or an edit list.

[Try the waveform editor](https://anlan666.github.io/pausecut-edl/) · [中文指南](README.zh-CN.md) · [Sample edit list](examples/keep.csv) · [MIT](LICENSE)

![Synthetic audio waveform with four quiet spans marked in coral](media/wave.svg)

The built-in noise fixture goes from **12.000 s to 8.065 s** with four cuts. No microphone permission or upload. Turn your volume down before listening to the example.

## Edit locally

Extract the [source ZIP](https://github.com/anlan666/pausecut-edl/archive/refs/heads/main.zip) and open `docs/index.html`. Drop mono or stereo audio that your browser can decode.

1. Adjust the quiet threshold, minimum pause and edge padding. Each slider change resets individual overrides.
2. Choose **Listen** to hear a proposed removal with 450 ms of surrounding audio. Uncheck it to keep that pause.
3. Compare **Original** and **Hear edit**. Download the WAV, a kept-range CSV, Audacity labels for the removed ranges or an FFmpeg graph. Only exported files are new.

Detection uses 10 ms RMS windows and the louder channel. Defaults are −38 dBFS, at least 500 ms of quiet, and 95 ms retained against each audible edge. This is amplitude detection. Soft speech, room noise, intentional beats and breaths need a human pass.

## Reproduce the edit

Use Node.js 20+ with no dependencies. The CLI reads uncompressed 16-bit PCM WAV, one or two channels. The demo generator refuses to overwrite `pauses.wav`.

```sh
node examples/make-demo.js
node cli.js pauses.wav --format csv
node cli.js pauses.wav --format wav > edit.wav
node cli.js pauses.wav --format svg > pauses.svg
node cli.js pauses.wav --threshold=-38 --min 500 --pad 95 --format ffmpeg > cuts.ffgraph
node --test
```

Optional rendering with a recent FFmpeg build that supports loading filter graphs from a file.

```sh
ffmpeg -i pauses.wav -/filter_complex cuts.ffgraph -map '[outa]' output.wav
```

The [filter graph](https://ffmpeg.org/ffmpeg-filters.html) uses the first audio stream, resets timestamps on each retained interval and concatenates them. It assumes zero-based audio and supports at most 1,000 kept intervals. FFmpeg and CSV contain straight cuts. The WAV export uses short edge fades of up to 4 ms without changing length. The included example yields 193,560 frames at 24 kHz either way. `--format labels` emits a tab-delimited label track. `--format json` emits zero-based sample indices with exclusive ends.

**Limits.** Audio is decoded in memory. The web editor accepts files up to 120 MiB, caps decoded audio at 65 million channel samples and may resample to the browser audio context rate. Large compressed files can exhaust memory before this check. Start with a short clip. Video tracks are not edited.

Use the [test suite](test) and synthetic arrays for detection changes. Avoid sharing private recordings.

<!-- portable -->

## Carry a single HTML file

Open the demo in [English](https://anlan666.github.io/pausecut-edl/?lang=en) or [简体中文](https://anlan666.github.io/pausecut-edl/?lang=zh). Switch languages from the header. With Node.js 20+ you can also turn a reviewed checkout into one self-contained file. Keep it on a USB drive or use it on a machine without internet access.

```sh
node scripts/standalone.js > pausecut-edl.html
node --test
```

Open `pausecut-edl.html` in a modern desktop browser. Each script, the stylesheet, the icon and the MIT license are included. The builder reads the checked-in files only. It has no access to a browser session. Documentation links still need a network connection.

<!-- related -->

## Related tools

Use [Subpin](https://github.com/anlan666/subpin) to adjust subtitle timing after a media edit. [Browse all ten demos](https://anlan666.github.io/anlan3422/).
