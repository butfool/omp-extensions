# Changelog

## [0.3.0] - 2026-12-22

- Render diagrams as SVG instead of PNG; labels use `<text>` (`htmlLabels: false`) so omp's resvg rasterizer draws them on terminals, while native hosts draw the SVG as vector. Cached PNGs are not reused.

## [0.2.0] - 2026-12-21

- Add a link directly under each rendered diagram that opens the cached PNG in the system image viewer (`open` on macOS, `xdg-open` on Linux), through the extension's `mermaid-image:` link scheme.

## [0.1.0] - 2026-12-21

- Replace closed mermaid fences in assistant replies with images rendered by the local mermaid-cli (`mmdc`), cached by source hash and redrawn in place once ready.
