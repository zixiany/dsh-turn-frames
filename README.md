# dsh-turn-frames

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)

A DeepSeek Harness (DSH) plugin that frames each **real Turn** in the Chat view, so it
is obvious at a glance where one Turn starts and ends when the transcript is a long
mix of replies, reasoning, tool calls, steering notes and question replies.

[中文说明](README.zh.md)

## Features

- **One continuous frame per Turn.** The first and last row of a Turn get rounded
  corners, every row in between contributes its side edges, and Turns are separated by
  a small gap. Rows stay siblings in the DOM, so scrolling and folding never break the
  box.
- **Narrowing outline rails.** A folded process group draws a second, lighter rail
  inside the Turn; tool subcalls draw a third. Each level is narrower and fainter, so
  the transcript reads like an outline instead of a wall of text.
- **Steering and replies set apart.** User steering notes and question replies keep the
  Turn box but gain dashed block edges and an accent tick, so inserted input no longer
  looks like assistant output.
- **Adjustable in Settings.** Settings → *Turn frames*: enable switch, frame colour,
  accent colour, strength slider, turn-gap slider (0–100), three independent level
  switches and the input mark. A collapsible *Diagnostics* line reports what the plugin
  currently sees.
- **Theme-safe.** Every colour is a plain `rgba()` of the plugin's own ink, mixed at
  paint time; no theme token, `color-mix()` or custom property stands between the
  setting and the pixels.

## Install

In DeepSeek Harness, open **Plugins → Add plugin** and enter one of:

- **The package name** — `dsh-turn-frames`, or `dsh-turn-frames@0.1.0` to pin a version.
- **The repository** — `github:zixiany/dsh-turn-frames`, or
  `https://github.com/zixiany/dsh-turn-frames`.
- **A local directory** — clone or copy this directory to disk, then choose it in the
  same dialog.

Reload the page once if the frames do not appear immediately. No build step and no npm
dependencies.

## How it works

- Every Chat row wrapper already carries `data-chat-turn`, and so does a folded process
  group, so "which Turn is this row in" needs no extra data.
- CSS cannot compare one row's attribute with the next row's, so a small
  `MutationObserver` marks the first, last and solo row of each Turn run. The frame box
  itself is a real child element painted with inline styles; the nested rails are
  generated stylesheet rules.
- Several conversation columns can stay mounted at once, so the transcript is chosen by
  counting the rows that actually render a box — not by document order.
- Nested rails come from real DOM nesting: `[data-step-process] [data-step-process-content]`
  for level 2 and `[data-tool] [data-tool]` for level 3, which matches at every depth.
- The Chat list is not windowed, so every row exists and no measurement or overlay is
  involved. That is why the frame does not jitter while scrolling.

## Data and privacy

- Frame settings are presentation-only: never written to a session log, never sent to a
  model provider. No network requests, no telemetry.
- The host writes exactly one JSON file (`config.json` in this package, override with
  the row's `storePath` config) and never deletes anything else.

## Limitations

- Depends on two host attributes (`data-chat-flow`, `data-chat-turn`) and on the nested
  DOM of process groups and tool subcalls. A DSH release that renames them makes the
  frames silently stop instead of breaking the view.
- Rows with no Turn information — for example a local submission echo that is still
  being sent, or the running status row — stay outside the frame.
- Level 3 needs tool subcalls to be nested in the DOM; if a release flattens them, that
  rail simply does not appear.
- Chat only. The Trajectory ledger and the composer are separate surfaces.

## Development

```
package.json        bundle manifest (dsh.bundle.patch + dsh.client)
cordis.patch.yml    the row this bundle inserts
index.js            host half: the settings route
client.js           client half: Turn marking, frame stylesheet, settings page
locale/*.json       Plugin Manager display metadata
docs/DETAIL.md      longer notes (Chinese)
```

`client.js` is plain JavaScript handed to the DSH module loader; there is no bundler.

## License

GPL-3.0-or-later. Copyright (C) 2026 zixiany. See [LICENSE](LICENSE).
