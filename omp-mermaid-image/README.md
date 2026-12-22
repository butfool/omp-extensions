# omp-mermaid-image

Draws ```` ```mermaid ```` fences in omp assistant replies as SVG images rendered by the local [mermaid-cli](https://github.com/mermaid-js/mermaid-cli) (`mmdc`) instead of the built-in ASCII diagrams. The change is display only: the session, `/export` and the model context keep the mermaid source.

## Requirements

- `mmdc` on `PATH` (`npm install -g @mermaid-js/mermaid-cli`), or set `OMP_MERMAID_IMAGE_MMDC` to the executable's path.
- omp 19.6.0 or newer.
- The `extensionRenderers.assistantText` setting on (default off):

  ```bash
  omp config set extensionRenderers.assistantText true
  ```

  Or enable **Tools → Extensions → Extension Reply Renderers** in the settings UI.
- Inline images on: `tui.renderEmbeds` (default on), `terminal.showImages` (default on), and a terminal that draws images. Where the terminal cannot draw a figure the embed shows as a one-row note naming the file.
- To open the link under an image: in fullscreen mode (`tui.screen = fullscreen`) a click works directly because omp tracks drags there; in inline mode enable `tui.mouse`, or use the default `app.links.hint` binding (`Alt+O`) followed by the letter tag. The link is drawn only while link picking is available.

## Install

```bash
omp plugin marketplace add butfool/omp-extensions
omp plugin install omp-mermaid-image@butfool-omp-extensions
```

From a checkout of [omp-extensions](https://github.com/butfool/omp-extensions), link the plugin directory instead:

```bash
omp plugin link ./omp-mermaid-image
```

Or load it for one run:

```bash
omp --extension ./omp-mermaid-image
```

## How it works

- An assistant text renderer replaces each closed ```` ```mermaid ```` / `~~~mermaid` fence with `<img src="…" alt="mermaid diagram">` once its SVG exists in the cache; omp draws the embed inline (vector on native hosts, rasterized by its built-in resvg on terminals).
- The renderer is synchronous and runs on every streaming update, so a block still streaming is left as written. When the reply settles, `mmdc` runs in the background (`-i -` on stdin, `-b white --no-font-embed -q`, plus a config with `htmlLabels: false` so labels stay `<text>` elements rather than `<foreignObject>`, which resvg cannot draw); once the SVG is cached, `ctx.ui.rerenderMessage` redraws that reply and the fence turns into the image. Until then the fence draws as the built-in ASCII diagram (or as source when `tui.renderMermaid` is off).
- SVGs are cached by the SHA-256 of the mermaid source in `$XDG_CACHE_HOME/omp-mermaid-image` (default `~/.cache/omp-mermaid-image`). Delete that directory to force a re-render.
- At most two `mmdc` processes run at once. A conversion that fails or takes over 60 seconds leaves that diagram as written, shows a warning once, and is not retried for the rest of the session.
- Under each image an `[Open in image viewer]` link opens the cached SVG with the platform's default application (`open` on macOS, `xdg-open` on Linux), so the diagram can be zoomed outside the terminal. The link uses the extension's own `mermaid-image:open/<hash>` scheme: the URL is validated strictly against the cache key, and a missing file reports a warning instead of opening anything.

## Limits

- Interactive mode only; the renderer runs only while `extensionRenderers.assistantText` is on.
- Only closed mermaid fences in assistant text are converted. Mermaid in tool results, custom messages, and `ask` forms is untouched.
- Each new diagram spawns Chromium through `mmdc`, which takes roughly one to two seconds before the image replaces the fence.
- The image itself is not clickable: omp's `<img>` embeds have no click action in the transcript, so the open link is a separate line directly under the image.
- The link is drawn only where link picking is available (plain terminal with `extensionRenderers.assistantText` on); Tern's native view draws claimed links but does not route their clicks back.
