# omp-ipc-consent

A script running inside an omp session can ask the operator for consent and block until the answer comes back. The answer returns to the script, not to the model; the transcript also shows one display-only line with the answer, which is excluded from the model's context.

This is the omp build of [pi-ipc-consent](https://github.com/butfool/pi-ipc-consent). It binds the same socket and speaks the same request line, so a script written for the Pi extension works here without changes. omp injects `PI_SESSION_ID` into every command its shell tools run, the same way Pi does.

## How a script asks

The socket for the current session is:

```text
~/.cache/pi-ipc-consent/consent-$PI_SESSION_ID.sock
```

Send one JSON line and leave the connection open. The extension answers with one JSON line and closes the connection. Do not half-close the write side: on a macOS unix socket, `shutdown(SHUT_WR)` makes the local read return EOF before the answer arrives.

```json
{
  "requestId": "7f3a",
  "sessionId": "<PI_SESSION_ID>",
  "title": "Run production query",
  "message": "SELECT Id FROM corporation_info WHERE Id = 137\nsource: bj_esop_rds  basename: esop",
  "options": [
    { "label": "Run", "description": "Send this SQL to the production database" },
    { "label": "Refuse", "description": "Do not run it; the script exits" }
  ],
  "payloadHash": "sha256:<hex>"
}
```

```json
{"requestId": "7f3a", "option": "Run", "payloadHash": "sha256:<hex>"}
```

`title`, `message`, and `options` are the caller's. `options` holds 2 to 8 entries; each `label` is unique and at most 60 characters, and `description` is optional. `option` in the reply is the chosen label, or `null` when the operator presses Escape, the dialog times out after 120 seconds, or the request is rejected. A rejected request still carries the `requestId` the caller sent, with an empty `payloadHash`. `payloadHash` is echoed back unchanged on an accepted request, so the script can check that the consent covers the exact payload it is about to send. A connection that cannot be opened means no consent.

## What the operator sees

A panel in place of the composer, not a yes/no prompt. The first line says an external script is waiting and shows the seconds left. Under it is the project name and the first eight characters of the session id, then the caller's title, then the message, then the options with their descriptions. The selector keys move and confirm (`tui.select.up`, `tui.select.down`, `tui.select.confirm`, `tui.select.cancel`, so a remap applies), and the option's number chooses it directly. The hint line shows the keys currently bound.

The panel is drawn only in the TUI. In print, RPC, or ACP the reply is `option: null`. After the panel closes, the transcript shows the decision in full inside a rounded border, laid out like the panel: the title and answer (`外部脚本确认 · <title> → <option>`, or `未授权`), project, session and request id, working directory, the caller's message rendered as markdown, every option with the chosen one marked, and the payload hash. The row is display-only, saved with the session and never sent to the model. While the session is mid-turn, omp draws and saves it at the next turn boundary, so it can trail the script's own output.

## Install

```bash
omp plugin marketplace add butfool/omp-extensions
omp plugin install omp-ipc-consent@butfool-omp-extensions
```

From a checkout of [omp-extensions](https://github.com/butfool/omp-extensions), link the plugin directory instead:

```bash
omp plugin link ./omp-ipc-consent
```

Or load it for one run:

```bash
omp --extension ./omp-ipc-consent
```

## What it does not do

The extension holds no credentials and judges nothing about the request. It only asks and reports the answer. A process running as the same user can still act without asking; this extension makes the operator's consent reachable, it does not confine the model.
