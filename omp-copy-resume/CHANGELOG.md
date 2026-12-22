# Changelog

## [0.1.0] - 2026-12-22

First release.

- Copy the `omp --resume <id>` resume command (with `--profile <name>` when a named profile is active) to the clipboard when an interactive omp session exits.
- Leave the clipboard untouched for ephemeral runs, sessions never written to disk, non-interactive modes and subagent sessions.
