# omp-extensions

A collection of [omp](https://omp.sh) plugins by butfool, published as an omp marketplace. Every plugin lives in its own directory of this repository and carries its own `package.json` (`omp.extensions`), README, CHANGELOG and LICENSE.

## Plugins

| Plugin | Description |
| --- | --- |
| `omp-ipc-consent` | Ask the operator for consent on behalf of a script running inside the current omp session, over the same socket `pi-ipc-consent` uses. |
| `omp-mermaid-image` | Draw ```` ```mermaid ```` fences in omp replies as SVG images rendered by the local [mermaid-cli](https://github.com/mermaid-js/mermaid-cli) (`mmdc`), with a link to open the SVG in the system image viewer. |
| `omp-copy-resume` | Copy the `omp --resume <id>` resume command (with `--profile <name>` when a named profile is active) to the clipboard when an interactive omp session exits. |
| `omp-hide-provider-keys` | Remove `OPENAI_API_KEY` and `MINIMAX_*_API_KEY` from omp's process environment so the direct OpenAI and MiniMax providers stay unavailable. |

Each plugin's README lists its requirements and settings.

## Install

Add the marketplace once:

```bash
omp plugin marketplace add butfool/omp-extensions
```

Then install the plugins you want:

```bash
omp plugin install omp-ipc-consent@butfool-omp-extensions
omp plugin install omp-mermaid-image@butfool-omp-extensions
omp plugin install omp-copy-resume@butfool-omp-extensions
omp plugin install omp-hide-provider-keys@butfool-omp-extensions
```

`omp-mermaid-image` also needs the `extensionRenderers.assistantText` setting on:

```bash
omp config set extensionRenderers.assistantText true
```

## Local development

From a checkout of this repository, link a plugin directory directly instead of installing it from the marketplace:

```bash
omp plugin link ./omp-mermaid-image
```

Or load it for a single run:

```bash
omp --extension ./omp-mermaid-image
```

## Adding a plugin

1. Put the plugin in a new directory at the repository root, with its own `package.json` declaring `omp.extensions`.
2. Add an entry to `.omp-plugin/marketplace.json` with `"source": "./<directory>"`.
3. Bump that plugin's version and add a CHANGELOG entry when its behavior changes.
