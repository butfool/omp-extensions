# Changelog

## [0.7.0] - 2026-12-30

- The request line requires `app`: the calling application names itself (non-empty, at most 60 characters), and the panel and the transcript row show it (`请求来自 <app> · …`, `外部脚本确认 · <app> · <title> → <option>`), so the operator can tell which application is asking. The value is the caller's own claim and is not verified; a request without it is rejected.

## [0.6.0] - 2026-12-22

- The request line accepts an optional `timeoutSeconds`: omit it for the 120-second default, pass `-1` to wait without a time limit (the panel shows `不限时` and starts no countdown), or a positive integer number of seconds. Other values are rejected as an invalid request.

## [0.5.2] - 2026-12-22

- The consent transcript row now collapses to a single summary line (`外部脚本确认 · <title> → <option>`, or `未授权`). Press `ctrl+o` (`app.tools.expand`) to expand it into the full framed record.

## [0.5.1] - 2026-12-22

- Concurrent consent requests now show their panels one at a time in FIFO order. omp's `ctx.ui.custom` does not queue (a second view replaces the first), so the replaced panel used to leave its promise unsettled and its OSC 7501 `blocked` hold leaked, leaving the session stuck as "Needs you" after approval. A dropped panel and a session switch now settle the request with no answer and release the hold.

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
