# AGENTS.md

## 定位

这个扩展只提供一条通信通道：当前 omp 会话里的脚本提交标题、正文和选项，扩展弹出面板，把操作者选中的标签返回给这个脚本。

它不确保安全。同一用户下的进程可以不调用它、换掉 socket、忽略返回值，或在收到拒绝后用别的命令完成同一件事。不要把它写成权限系统，不要在扩展里持有凭证，不要由扩展代为执行请求，也不要加上签名、校验调用方身份或「模型无法伪造回执」之类的机制。

## 通道

- 每个会话一个 socket，路径由 `ctx.sessionManager.getSessionId()` 派生，落在 `~/.cache/pi-ipc-consent/`，和 pi-ipc-consent 用同一个路径。脚本侧使用 omp 注入的 `PI_SESSION_ID`，两边必须是同一个值。
- 请求和回执各一行 JSON，字段和 pi-ipc-consent 一致。脚本发完请求后保持连接，读到回执再关。不要半关闭写端：macOS 的 unix socket 上，`shutdown(SHUT_WR)` 会让本端的读也变成 EOF。
- 标题、正文、选项由调用方传入。回执的 `option` 是选中的标签；Esc、超时、非 TUI 模式、请求不合法，都是 `null`。不合法的请求也要把调用方带来的 `requestId` 原样回去。
- `payloadHash` 只原样回传，扩展不解释、不校验它对应的内容。
- 监听放在 `session_start` 和 `session_switch`，在 `session_shutdown` 关闭并删除 socket 文件。不要在扩展工厂里启动资源。
- 不要注册工具，不要经 `pi.events` 接收可编程的答案。选项只能来自面板上的按键。
