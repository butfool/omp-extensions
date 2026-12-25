# omp-hide-provider-keys

Hides the direct OpenAI and MiniMax API providers from omp by removing their API keys from the process environment.

## What it solves

When `OPENAI_API_KEY` or `MINIMAX_*_API_KEY` is exported in the parent shell, omp discovers the direct providers automatically. This extension deletes those variables while omp loads, so the providers are unavailable in omp without changing the environment for the parent shell or other applications.

## Requirements

- omp 19.6.0 or newer.

## Install

```bash
omp plugin marketplace add butfool/omp-extensions
omp plugin install omp-hide-provider-keys@butfool-omp-extensions
```

From a checkout of [omp-extensions](https://github.com/butfool/omp-extensions), link the plugin directory instead:

```bash
omp plugin link ./omp-hide-provider-keys
```

Or load it for one run:

```bash
omp --extension ./omp-hide-provider-keys
```

## Behaviour

- Deletes `OPENAI_API_KEY`, `MINIMAX_API_KEY`, `MINIMAX_CN_API_KEY`, `MINIMAX_CODE_API_KEY` and `MINIMAX_CODE_CN_API_KEY` from `process.env` when the plugin is loaded.
- Does not touch the parent shell environment or any other application.

## Configured providers

Model providers configured in omp's own settings (for example custom OpenAI-compatible providers with their own keys) are unaffected; only the direct providers that read these environment variables are hidden.
