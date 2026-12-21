# Changelog

## [0.5.0] - 2026-12-21

- After the panel closes, the transcript shows the decision in full inside a rounded border, laid out like the panel: title and answer, project, session and request id, working directory, the caller's message as markdown, every option with the chosen one marked, and the payload hash. The row is display-only and never sent to the model.

## [0.4.0] - 2026-12-16

- The panel holds an OSC 7501 `blocked` record (`kind=permission`, the panel title as `msg`) while it waits, so terminals and agent inboxes that read the protocol (herdr panes, Rex) show the agent blocked on the user instead of working. `ctx.ui.custom` gets no such hold from omp itself (can1357/oh-my-pi#15107); the extension borrows the host's `holdBlockedStatus` and releases it when the panel closes, which restores whatever the run is doing then.

## [0.3.0] - 2026-12-16

- The message is rendered as markdown through pi-tui (`renderMarkdown`), so a caller that puts its statement in a ```sql fence gets the transcript's own syntax highlighting; long code lines wrap at the panel width.

## [0.2.0] - 2026-12-16

- The message area is as tall as the terminal allows instead of a fixed 12 rows, so a long SQL is shown whole on a normal screen.
- A message taller than the panel scrolls with `tui.select.pageUp`/`pageDown`; the title row shows the visible slice (`3–14/40`), and the hint names those keys only while there is something to scroll.
- On a terminal too short for the full frame the panel drops its divider and blank rows rather than squeezing the message under four rows.

## [0.1.0] - 2026-12-15

- Ask the operator for consent over the per-session unix socket that pi-ipc-consent uses, so a script written for a Pi session blocks on the operator's answer inside omp without changes.
- The panel follows the session's selector keybindings, and a request that fails validation still returns the caller's request id.
