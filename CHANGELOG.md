# Changelog

## 0.1.2 — 2026-12-01

- The Chinese README is now `README.md`, so GitHub and npm show it first; the English
  text moved to `README.en.md`.

## 0.1.1 — 2026-11-30

- The Turn frame is now **one continuous rounded box per Turn**, measured from its first
  visible row to its last. The previous per-row slices broke the side lines wherever the
  flow left space between regions (a folded process group, an answer step, a steering
  note).
- Default frame ink is `#80ac89`, and the turn gap defaults to 50 with a 0–100 slider.
- Removed the steering/reply accent colour and its mark switch: with one frame per Turn
  there is no per-row emphasis left to tune.
- The diagnostics line is a collapsible *Diagnostics* row in Settings instead of always
  visible text.
- A completed Turn's process control ("已完成，用时 …") is now measured like any other
  row, so it sits inside its Turn instead of floating between two frames.

## 0.1.0 — 2026-11-29

- First release.
- Frames each real Turn in the Chat view with a rounded box per row run.
- Adds narrowing outline rails: level 2 inside a folded process group, level 3 for
  nested tool subcalls.
- Settings page: enable switch, frame colour, accent colour, strength slider, three
  level switches, input mark, reset.
