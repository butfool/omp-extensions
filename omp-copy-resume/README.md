# omp-copy-resume

Copies the `omp --resume <id>` resume command to the clipboard when an interactive omp session exits.

## What it solves

omp ends an interactive run with:

```text
Resume this session with
omp --resume 1f2c0a7e-...
```

That line arrives after the terminal is handed back, when the transcript has already scrolled away. This extension puts the same command on the clipboard during shutdown, so the next run can be started by pasting it.

## Requirements

- omp 19.6.0 or newer.

## Install

```bash
omp plugin marketplace add butfool/omp-extensions
omp plugin install omp-copy-resume@butfool-omp-extensions
```

From a checkout of [omp-extensions](https://github.com/butfool/omp-extensions), link the plugin directory instead:

```bash
omp plugin link ./omp-copy-resume
```

Or load it for one run:

```bash
omp --extension ./omp-copy-resume
```

## Behaviour

- Copies on quit in interactive mode (TUI), for a session that was already written to disk.
- The copied text is identical to the command omp prints at exit: `omp --resume <id>`, prefixed with `--profile <name>` when a named profile is active.
- Ephemeral runs (`--no-session`), runs that never wrote a turn, non-interactive modes (print, JSON, RPC, ACP) and subagent sessions leave the clipboard untouched.
- Prints a dim `Resume command copied to clipboard` line on stderr during shutdown (a fullscreen TUI's final screen restore may clear it before it is seen).

Clipboard writes go through omp's own `copyToClipboard`: the native pasteboard plus OSC 52 in a terminal.

## How it works

- The `session_shutdown` handler runs when omp disposes the session at exit. Session switches (`/new`, `/resume`, `/branch`) emit `session_switch` / `session_branch` instead, so they do not trigger a copy. The handler still gates on `ctx.mode === "tui"` and `ctx.agent.kind === "main"`, because the same factory is rebound to subagent sessions and print/JSON/RPC teardown also emits `session_shutdown`.
- The session must be materialized on disk (`sessionManager.isSessionOnDisk()`): omp allocates a session file path lazily, and a `--resume <id>` hint for a session with no assistant message would find nothing.
- The command comes from omp's own `resumeCommand()` in `@oh-my-pi/pi-coding-agent/utils/resume-command`, the same helper the exit hint uses, so the `--profile` prefix and command wording cannot drift from the host.

## Limits

- Interactive mode only.
- A crash or `SIGKILL` does not reach `session_shutdown`, so nothing is copied.
- Quitting before the first assistant message leaves no session on disk, so nothing is copied.
