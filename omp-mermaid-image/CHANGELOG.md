# Changelog

## [0.2.0] - 2026-12-21

- Add a link directly under each rendered diagram that opens the cached PNG in the system image viewer (`open` on macOS, `xdg-open` on Linux), through the extension's `mermaid-image:` link scheme.

## [0.1.0] - 2026-12-21

- Replace closed mermaid fences in assistant replies with images rendered by the local mermaid-cli (`mmdc`), cached by source hash and redrawn in place once ready.
